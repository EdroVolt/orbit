import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { semantic } from "../src/server/semantic.mjs";

function makeApi() {
  let handler;
  const api = {
    post(path, fn) {
      if (path === "/related") handler = fn;
    },
  };
  const call = async (body, res = {}) => {
    let statusCode = 200;
    let payload;
    let jsonCalls = 0;
    const req = { body, destroyed: false };
    Object.assign(res, {
      destroyed: res.destroyed ?? false,
      closed: res.closed ?? false,
      sendStatus(code) {
        statusCode = code;
        return this;
      },
      json(value) {
        jsonCalls++;
        payload = value;
        return this;
      },
    });
    await handler(req, res);
    return { statusCode, payload, jsonCalls, res };
  };
  return { api, call };
}

test("semantic morning ranking pre-filters active items before LIMIT 300 and validates inputs", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT NOT NULL)");
  db.prepare("INSERT INTO items VALUES(?,?)").run(
    "active-old",
    JSON.stringify({
      id: "active-old",
      kind: "task",
      title: "Urgent launch blocker",
      notes: "Fix release",
      done: false,
      archived: false,
    }),
  );
  for (let i = 0; i < 310; i++) {
    db.prepare("INSERT INTO items VALUES(?,?)").run(
      "closed-" + i,
      JSON.stringify({
        id: "closed-" + i,
        kind: i % 2 === 0 ? "task" : "message",
        title: "Urgent launch blocker " + i,
        notes: "",
        done: i % 2 === 0,
        archived: i % 2 !== 0,
      }),
    );
  }
  const embedder = async (input) => {
    const vector = (text) =>
      text.includes("Urgent")
        ? Float32Array.from([1, 0])
        : Float32Array.from([0, 1]);
    if (Array.isArray(input)) return input.map((t) => ({ data: vector(t) }));
    return { data: vector(input) };
  };
  const { api, call } = makeApi();
  semantic(api, db, "/fake-model-home", async () => embedder);
  assert.equal((await call({ query: "   " })).statusCode, 400);
  const res = await call({ query: "Urgent", morning: true });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.payload, ["active-old"]);
  db.close();
});

test("semantic returns 404 without model home, 503 on load failure and refreshes true LRU order", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT NOT NULL)");

  const disabled = makeApi();
  semantic(disabled.api, db, "");
  assert.equal((await disabled.call({ query: "hello" })).statusCode, 404);

  const broken = makeApi();
  semantic(broken.api, db, "/missing", async () => {
    throw Error("missing");
  });
  assert.equal((await broken.call({ query: "hello" })).statusCode, 503);

  const calls = [];
  const encoder = async (input) => {
    if (Array.isArray(input)) {
      calls.push(...input);
      return input.map(() => ({ data: Float32Array.from([1, 0]) }));
    }
    return { data: Float32Array.from([1, 0]) };
  };
  const live = makeApi();
  semantic(live.api, db, "/fake", async () => encoder);

  const insert = (id, title) =>
    db
      .prepare("INSERT INTO items VALUES(?,?)")
      .run(id, JSON.stringify({ id, kind: "task", title, notes: "" }));

  // Insert keep-hot LAST so ORDER BY rowid DESC reads and caches it FIRST (oldest slot).
  for (let i = 0; i < 299; i++) insert("b1-" + i, "Batch1 " + i);
  insert("keep-hot", "Hot item");
  await live.call({ query: "Hot" });
  assert.equal(calls.filter((t) => t.includes("Hot item")).length, 1);

  // Batch 2 refreshes keep-hot to MRU while filling cache to 599 entries.
  db.exec("DELETE FROM items WHERE id LIKE 'b1-%'");
  for (let i = 0; i < 299; i++) insert("b2-" + i, "Batch2 " + i);
  await live.call({ query: "Hot" });

  // Batch 3 & 4 overflow both the 600-entry RAM cache and 1000-entry SQLite table.
  db.exec("DELETE FROM items WHERE id LIKE 'b2-%'");
  for (let i = 0; i < 299; i++) insert("b3-" + i, "Batch3 " + i);
  await live.call({ query: "Hot" });

  db.exec("DELETE FROM items WHERE id LIKE 'b3-%'");
  for (let i = 0; i < 299; i++) insert("b4-" + i, "Batch4 " + i);
  await live.call({ query: "Hot" });

  assert.equal(calls.filter((t) => t.includes("Hot item")).length, 1);

  db.exec("DELETE FROM items WHERE id LIKE 'b4-%'");
  insert("b1-298", "Batch1 298");
  await live.call({ query: "Batch1" });
  assert.equal(calls.filter((t) => t.includes("Batch1 298")).length, 2);
  db.close();
});

test("semantic returns 429 when busy and skips res.json when response closes mid-request", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT NOT NULL)");
  db.prepare("INSERT INTO items VALUES(?,?)").run(
    "t1",
    JSON.stringify({ id: "t1", kind: "task", title: "Alpha", notes: "" }),
  );
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  let batchStarted;
  const started = new Promise((resolve) => {
    batchStarted = resolve;
  });
  const encoder = async (input) => {
    if (Array.isArray(input)) {
      batchStarted();
      await gate;
      return input.map(() => ({ data: Float32Array.from([1, 0]) }));
    }
    return { data: Float32Array.from([1, 0]) };
  };
  const { api, call } = makeApi();
  semantic(api, db, "/fake", async () => encoder);

  const resState = { closed: false };
  const first = call({ query: "Alpha" }, resState);
  await started;
  assert.equal((await call({ query: "Concurrent" })).statusCode, 429);
  resState.closed = true;
  release();
  const firstResult = await first;
  assert.equal(firstResult.jsonCalls, 0);

  // Busy lock is released cleanly after closed-response early return.
  const followUp = await call({ query: "Alpha" });
  assert.equal(followUp.statusCode, 200);
  assert.deepEqual(followUp.payload, ["t1"]);
  db.close();
});

test("semantic persists embeddings in SQLite so restarts avoid re-embedding", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT NOT NULL)");
  db.prepare("INSERT INTO items VALUES(?,?)").run(
    "p1",
    JSON.stringify({
      id: "p1",
      kind: "task",
      title: "Persisted item",
      notes: "",
    }),
  );
  let batchCalls = 0;
  const encoder = async (input) => {
    if (Array.isArray(input)) {
      batchCalls++;
      return input.map(() => ({ data: Float32Array.from([1, 0]) }));
    }
    return { data: Float32Array.from([1, 0]) };
  };

  const first = makeApi();
  semantic(first.api, db, "/fake", async () => encoder);
  assert.deepEqual((await first.call({ query: "Persisted" })).payload, ["p1"]);
  assert.equal(batchCalls, 1);

  // Fresh semantic instance (empty RAM cache) reuses SQLite embeddings.
  const restarted = makeApi();
  semantic(restarted.api, db, "/fake", async () => encoder);
  assert.deepEqual((await restarted.call({ query: "Persisted" })).payload, [
    "p1",
  ]);
  assert.equal(batchCalls, 1);
  db.close();
});

test("root semantic.mjs shim preserves the documented model installation CLI", () => {
  const shim = fileURLToPath(new URL("../semantic.mjs", import.meta.url));
  const env = { ...process.env };
  delete env.ORBIT_MODEL_HOME;
  const result = spawnSync(process.execPath, [shim], { env, encoding: "utf8" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Set ORBIT_MODEL_HOME/);
});
