import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../src/cli/import.mjs", import.meta.url));

function makeDb(t) {
  const dir = mkdtempSync(join(tmpdir(), "orbit-import-"));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  const db = new DatabaseSync(join(dir, "orbit.db"));
  db.exec(
    "CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT NOT NULL);CREATE TABLE imports(id TEXT PRIMARY KEY)",
  );
  db.close();
  return dir;
}

function runImport(dir, input, extraEnv = {}) {
  return spawnSync(process.execPath, [script], {
    input,
    encoding: "utf8",
    env: {
      ORBIT_DATA: dir,
      SystemRoot: process.env.SystemRoot || "",
      ...extraEnv,
    },
  });
}

test("import.mjs deduplicates valid batches with BOM and normalizes subjects", (t) => {
  const dir = makeDb(t);
  const payload = [
    {
      source: "Gmail",
      key: "m-1",
      title: "  Quarterly review  ",
      notes: "Alice",
      url: "https://mail.google.com/mail/#all/m-1",
    },
    {
      source: "Outlook",
      key: "o-1",
      title: "   ",
      url: "https://outlook.office.com/mail/id/o-1",
    },
    {
      source: "Teams",
      key: "t-1",
      title: "Standup note",
      url: "https://teams.microsoft.com/l/message/1",
    },
    {
      source: "Slack",
      key: "s-1",
      title: "Build green",
      url: "https://app.slack.com/client/T1/C1",
    },
    {
      source: "Calendar",
      key: "c-1",
      title: "Design sync",
      url: "https://calendar.google.com/calendar/event?eid=1",
    },
  ];
  const first = runImport(dir, "\uFEFF" + JSON.stringify(payload));
  assert.equal(first.status, 0, first.stderr);
  assert.deepEqual(JSON.parse(first.stdout), { received: 5, added: 5 });

  const second = runImport(dir, JSON.stringify(payload));
  assert.equal(second.status, 0, second.stderr);
  assert.deepEqual(JSON.parse(second.stdout), { received: 5, added: 0 });

  const db = new DatabaseSync(join(dir, "orbit.db"), { readOnly: true });
  try {
    const rows = db
      .prepare("SELECT data FROM items")
      .all()
      .map((r) => JSON.parse(r.data));
    assert.equal(rows.length, 5);
    assert.ok(rows.some((r) => r.title === "(No subject)"));
    assert.ok(rows.some((r) => r.title === "Quarterly review"));
  } finally {
    db.close();
  }
});

test("import.mjs rejects untrusted link hosts and rolls back the batch", (t) => {
  const dir = makeDb(t);
  const badBatch = [
    {
      source: "Gmail",
      key: "ok-1",
      title: "Legit mail",
      url: "https://mail.google.com/mail/#all/ok-1",
    },
    {
      source: "Gmail",
      key: "bad-1",
      title: "Phish",
      url: "https://evil.example/mail",
    },
  ];
  const res = runImport(dir, JSON.stringify(badBatch));
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /Unexpected link host/);

  const db = new DatabaseSync(join(dir, "orbit.db"), { readOnly: true });
  try {
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM items").get().n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM imports").get().n, 0);
  } finally {
    db.close();
  }
});
