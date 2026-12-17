import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { semantic } from "./semantic.mjs";

function makeApi() {
  let handler;
  const api = {
    post(path, fn) {
      if (path === "/related") handler = fn;
    },
  };
  const call = async (body) => {
    let statusCode = 200;
    let payload;
    const req = { body, destroyed: false };
    const res = {
      destroyed: false,
      sendStatus(code) {
        statusCode = code;
        return this;
      },
      json(value) {
        payload = value;
        return this;
      },
    };
    await handler(req, res);
    return { statusCode, payload };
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

test("semantic returns 404 without model home, 503 on load failure and refreshes LRU order", async () => {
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

  insert("keep-hot", "Hot item");
  for (let i = 0; i < 299; i++) insert("b1-" + i, "Batch1 " + i);
  await live.call({ query: "Hot" });
  assert.equal(calls.filter((t) => t.includes("Hot item")).length, 1);

  db.exec("DELETE FROM items WHERE id LIKE 'b1-%'");
  for (let i = 0; i < 299; i++) insert("b2-" + i, "Batch2 " + i);
  await live.call({ query: "Hot" });

  db.exec("DELETE FROM items WHERE id LIKE 'b2-%'");
  for (let i = 0; i < 299; i++) insert("b3-" + i, "Batch3 " + i);
  await live.call({ query: "Hot" });

  assert.equal(calls.filter((t) => t.includes("Hot item")).length, 1);

  db.exec("DELETE FROM items WHERE id LIKE 'b3-%'");
  insert("b1-298", "Batch1 298");
  await live.call({ query: "Batch1" });
  assert.equal(calls.filter((t) => t.includes("Batch1 298")).length, 2);
  db.close();
});
