import { generateRequestDetails } from "web-push";
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createECDH } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { setupPush } from "../src/server/push.mjs";

test("Only one due reminder per subscription, even after restart", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT)");
  const now = Date.now();
  for (const [id, kind, done, delay] of [
    ["a", "task", false, -500],
    ["b", "task", true, -500],
    ["c", "task", false, 60000],
    ["d", "decision", false, -500],
    ["e", "task", false, -7200000],
  ]) {
    db.prepare("INSERT INTO items VALUES(?,?)").run(
      id,
      JSON.stringify({ kind, done, due: new Date(now + delay).toISOString() }),
    );
  }
  const routes = {
    post(_, fn) {
      this.add = fn;
    },
    get() {},
    delete() {},
  };
  const res = {
    status(code) {
      this.code = code;
      return this;
    },
    json(value) {
      this.value = value;
    },
  };
  const sent = [];
  const send = async (sub, tag, options) => {
    await generateRequestDetails(sub, tag, options);
    sent.push(tag);
  };
  let muted = true;
  let scans = 0;
  const s = setupPush(routes, db, send, () => muted || ++scans === 2);
  const keys = {
    auth: randomBytes(16).toString("base64url"),
    p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
  };
  routes.add({ body: { endpoint: "https://localhost/test", keys } }, res);
  assert.equal(res.code, 400);
  routes.add(
    { body: { endpoint: "https://fcm.googleapis.com/test", keys } },
    res,
  );
  assert.ok(res.value.ok);
  await s.tick();
  assert.equal(sent.length, 0);
  muted = false;
  await s.tick();
  assert.equal(sent.length, 0);
  const pending = s.tick();
  assert.equal(s.tick(), pending);
  assert.equal(s.stop(), pending);
  await pending;
  assert.equal(sent.length, 1);
  const restarted = setupPush(routes, db, send);
  await restarted.tick();
  restarted.stop();
  assert.equal(sent.length, 1);
  db.close();
});

test("Service worker notificationclick focuses hash-routed Orbit windows", async () => {
  const listeners = new Map();
  let focused = 0;
  let opened = null;
  const windows = [
    {
      url: "https://orbit.test/offline.html",
      focus: async () => {
        focused += 10;
      },
    },
    {
      url: "https://orbit.test/#tasks",
      focus: async () => {
        focused++;
      },
    },
  ];
  const sandbox = {
    URL,
    self: {
      location: { origin: "https://orbit.test" },
      registration: { scope: "https://orbit.test/" },
      addEventListener: (name, fn) => listeners.set(name, fn),
    },
    clients: {
      matchAll: async () => windows,
      openWindow: async (url) => {
        opened = url;
      },
    },
  };
  runInNewContext(
    readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"),
    sandbox,
  );
  let closed = false;
  let pending;
  listeners.get("notificationclick")({
    notification: {
      close: () => {
        closed = true;
      },
    },
    waitUntil: (p) => {
      pending = p;
    },
  });
  await pending;
  assert.equal(closed, true);
  assert.equal(focused, 1);
  assert.equal(opened, null);

  windows.splice(1, 1);
  listeners.get("notificationclick")({
    notification: { close: () => {} },
    waitUntil: (p) => {
      pending = p;
    },
  });
  await pending;
  assert.equal(focused, 1);
  assert.equal(opened, "/");
  let notification;
  sandbox.self.registration.showNotification = async (title, options) => {
    notification = { title, ...options };
  };
  const tag = "review-" + "a".repeat(64);
  listeners.get("push")({
    data: { text: () => tag },
    waitUntil: (p) => {
      pending = p;
    },
  });
  await pending;
  assert.equal(notification.title, "Orbit");
  assert.equal(notification.body, "Open Orbit to review your week.");
  listeners.get("notificationclick")({
    notification: { tag, close() {} },
    waitUntil: (p) => {
      pending = p;
    },
  });
  await pending;
  assert.equal(opened, "/#/insights");
});

test("setupPush migrates legacy SQLite VAPID privateKey into OS keyring and preserves access across restores", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE vapid (id INTEGER PRIMARY KEY, keys TEXT)");
  db.prepare("INSERT INTO vapid VALUES(1, ?)").run(
    JSON.stringify({ publicKey: "PUB-LEGACY", privateKey: "PRIV-LEGACY" }),
  );
  const keyring = new Map();
  const secretStore = {
    get: (pub) => keyring.get(pub) ?? null,
    set: (pub, value) => {
      keyring.set(pub, value);
    },
  };
  let publishedKey;
  const app = {
    get(_path, handler) {
      handler({}, { json: (v) => (publishedKey = v.key) });
    },
    post() {},
    delete() {},
  };

  const first = setupPush(
    app,
    db,
    async () => {},
    () => false,
    "C:\\orbit-data-old",
    secretStore,
  );
  first.stop();
  assert.equal(keyring.get("PUB-LEGACY"), "PRIV-LEGACY");
  assert.equal(publishedKey, "PUB-LEGACY");
  const row = JSON.parse(
    db.prepare("SELECT keys FROM vapid WHERE id=1").get().keys,
  );
  assert.equal(row.publicKey, "PUB-LEGACY");
  assert.equal(row.privateKey, undefined);

  // Restoring the migrated DB to a different directory on the same machine still resolves the same keyring secret.
  const second = setupPush(
    app,
    db,
    async () => {},
    () => false,
    "C:\\orbit-data-restored",
    secretStore,
  );
  second.stop();
  assert.equal(publishedKey, "PUB-LEGACY");

  // If the OS keyring is locked/throws on restart, preserve existing VAPID identity instead of overwriting it.
  let setCalls = 0;
  let locked = true;
  const flakyStore = {
    get: (pub) => {
      if (locked) throw new Error("keyring locked");
      return keyring.get(pub) ?? null;
    },
    set: (pub, value) => {
      setCalls++;
      keyring.set(pub, value);
    },
  };
  let deliveredWith = null;
  db.exec("CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,data TEXT)");
  db.prepare("INSERT INTO items VALUES(?,?)").run(
    "t1",
    JSON.stringify({
      kind: "task",
      done: false,
      due: new Date(Date.now() - 1000).toISOString(),
    }),
  );
  db.prepare("INSERT OR REPLACE INTO devices VALUES(?,?)").run(
    "https://fcm.googleapis.com/k",
    JSON.stringify({ endpoint: "https://fcm.googleapis.com/k", keys: {} }),
  );
  const lockedRun = setupPush(
    app,
    db,
    async (_sub, _tag, options) => {
      deliveredWith = options.vapidDetails;
    },
    () => false,
    "C:\\orbit-data-restored",
    flakyStore,
  );
  assert.equal(publishedKey, "PUB-LEGACY");
  assert.equal(setCalls, 0);
  await lockedRun.tick();
  assert.equal(deliveredWith, null);

  // Once the keyring unlocks, delivery resumes automatically with the original keypair.
  locked = false;
  await lockedRun.tick();
  lockedRun.stop();
  assert.equal(deliveredWith?.publicKey, "PUB-LEGACY");
  assert.equal(deliveredWith?.privateKey, "PRIV-LEGACY");
  assert.equal(setCalls, 0);
  db.close();
});
