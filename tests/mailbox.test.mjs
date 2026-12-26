import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "../src/server/db/migrations.mjs";
import { mailbox } from "../src/server/mailbox.ts";
test("large mailbox keeps totals across pages, caps previews and filters before paging", (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  migrate(db);
  const insert = db.prepare("INSERT INTO items VALUES(?,?)");
  for (let i = 0; i < 40001; i++) {
    const id = String(i);
    insert.run(
      id,
      JSON.stringify({
        id,
        kind: "message",
        source: i % 2 ? "Calendar" : "Mail",
        title: i === 1 ? "Urgent" : "Update",
        notes: i === 0 ? "Needle" : "",
        created: "2026-01-01T00:00:00Z",
      }),
    );
  }
  const summary = mailbox(db);
  assert.equal(summary.rows.length, 4);
  assert.equal(summary.rows[0].id, "1");
  assert.equal(summary.counts.Action, 1);
  const input = { filter: "Inbox", source: "", term: "", page: 1 };
  const first = mailbox(db, input);
  assert.equal(first.rows.length, 50);
  assert.equal(first.total, 40001);
  const last = mailbox(db, { ...input, page: 999 });
  assert.equal(last.page, 801);
  assert.deepEqual(
    last.rows.map((x) => x.id),
    ["0"],
  );
  const match = mailbox(db, {
    ...input,
    term: "NEEDLE",
    source: "Mail",
    page: 2,
  });
  assert.equal(match.page, 1);
  assert.equal(match.counts.FYI, 1);
  assert.equal(match.rows[0].id, "0");
  assert.equal(mailbox(db, { ...input, filter: "Archived" }).total, 0);
});
