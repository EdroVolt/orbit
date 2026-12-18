import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrate, SCHEMA_VERSION } from "../src/server/db/migrations.mjs";

test("migrate upgrades a v0 legacy database idempotently, preserves rows, and enables indexed queries", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());

  db.exec(
    "CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT NOT NULL);CREATE TABLE imports(id TEXT PRIMARY KEY)",
  );
  db.prepare("INSERT INTO items VALUES(?,?)").run(
    "legacy-task",
    JSON.stringify({
      id: "legacy-task",
      kind: "task",
      project: "p1",
      title: "Preserve me",
      done: false,
      archived: false,
    }),
  );

  assert.equal(db.prepare("PRAGMA user_version").get().user_version, 0);
  assert.equal(migrate(db), SCHEMA_VERSION);
  assert.equal(migrate(db), SCHEMA_VERSION);

  const row = db
    .prepare("SELECT data FROM items WHERE id=?")
    .get("legacy-task");
  assert.equal(JSON.parse(row.data).title, "Preserve me");

  const plan = db
    .prepare(
      "EXPLAIN QUERY PLAN SELECT id FROM items WHERE json_extract(data, '$.project')=?",
    )
    .all("p1")
    .map((r) => r.detail)
    .join(" ");
  assert.match(plan, /idx_items_project/);

  const table = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='embeddings'",
    )
    .get();
  assert.equal(table?.name, "embeddings");
});
