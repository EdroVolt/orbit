import { generateRequestDetails } from "web-push";
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createECDH } from "node:crypto";
import { setupPush } from "./push.mjs";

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
  await s.tick();
  assert.equal(sent.length, 1);
  s.stop();
  const restarted = setupPush(routes, db, send);
  await restarted.tick();
  restarted.stop();
  assert.equal(sent.length, 1);
  db.close();
});
