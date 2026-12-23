import test from "node:test";
import assert from "node:assert/strict";
import {
  copyFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "../../src/server/db/migrations.mjs";
import { upgrade } from "./storage.mjs";
import { startupFixture } from "./startup.mjs";

const start = { operation: "start", state: "normal" };
const approve = { approved: true, exclusive: true, state: "normal" };
function sample(t, version = 7) {
  const f = startupFixture();
  t.after(() => f.workspace.close());
  if (version === 7) upgrade(f.workspace.db, 1000);
  return f;
}

function image(path) {
  return readdirSync(dirname(path)).map((name) => [
    name,
    readFileSync(dirname(path) + "/" + name),
  ]);
}

const entries = [
  "initialize",
  "server",
  "assistant",
  "import",
  "sync",
  "task",
  "routine",
  "weekly",
  "backup",
  "restore",
  "maintenance",
  "migration",
  "provider",
];
function attempt(f, expected, options = {}) {
  const before = image(f.path);
  const calls = [];
  const db = f.workspace.db;
  const changes = () =>
    db.isOpen
      ? db
          .prepare(
            "SELECT total_changes() AS n, (SELECT user_version FROM pragma_user_version) AS v",
          )
          .get()
      : null;
  const previous = changes();
  const result = f.launch({ ...start, ...options }, () => {
    for (const entry of entries) calls.push(entry);
  });
  assert.equal(result.decision, expected);
  assert.deepEqual(calls, expected === "check-ownership" ? entries : []);
  assert.deepEqual(changes(), previous);
  assert.deepEqual(image(f.path), before);
  assert.deepEqual(
    Object.keys(result).sort(),
    "version" in result ? ["decision", "supported", "version"] : ["decision"],
  );
  return result;
}

test("DP01 only healthy workspaces reach the simulated ownership gate", (t) => {
  const f = sample(t);
  attempt(f, "check-ownership");
  for (const state of ["interrupted", "recovering"])
    attempt(f, "recovery-only", { state });
  for (const state of [null, undefined, "unknown"])
    attempt(f, "verify-state", { state });
  attempt(f, "unsupported", { operation: "other" });
  f.workspace.db.exec("INSERT INTO migration_hold VALUES('*','restored')");
  attempt(f, "recovery-only");
  const older = sample(t, 6);
  older.workspace.db.exec("UPDATE privacy_state SET ready=0");
  attempt(older, "recovery-only");
});

test("DP02 v3 initializer attempts DDL on v7, guarded launch refuses it", (t) => {
  const f = sample(t);
  copyFileSync(f.path, f.snapshot);
  const copy = new DatabaseSync(f.snapshot, { readOnly: true });
  try {
    const writes = [];
    assert.equal(
      migrate({
        exec: (sql) => writes.push(sql),
        prepare: (sql) => copy.prepare(sql),
      }),
      7,
    );
    assert.match(writes[0], /CREATE TABLE IF NOT EXISTS items/);
  } finally {
    copy.close();
  }
  assert.deepEqual(attempt(f, "update-required", { supported: 3 }), {
    decision: "update-required",
    version: 7,
    supported: 3,
  });
});

test("DP03 version, schema, hold and integrity failures stop startup", (t) => {
  for (const [sql, reason] of [
    ["PRAGMA user_version=0", "unsupported"],
    ["PRAGMA user_version=8", "update-required"],
    ["DROP TABLE imports", "repair-required"],
    ["ALTER TABLE imports RENAME COLUMN id TO confidential", "repair-required"],
    [
      "DROP INDEX ready_alerts; CREATE INDEX ready_alerts ON alert_occurrence(alert_id)",
      "repair-required",
    ],
    ["UPDATE scheduling_gate SET dispatch_held=0", "repair-required"],
    [
      "PRAGMA ignore_check_constraints=ON; UPDATE privacy_state SET ready=9",
      "repair-required",
    ],
    [
      "PRAGMA foreign_keys=OFF; INSERT INTO alert_occurrence VALUES('a','orphan',0,3600000,NULL,'held')",
      "repair-required",
    ],
  ]) {
    const f = sample(t);
    f.workspace.db.exec(sql);
    attempt(f, reason);
  }
  const f = sample(t);
  f.workspace.db.exec("PRAGMA journal_mode=WAL");
  f.workspace.db.close();
  attempt(f, "repair-required");
  writeFileSync(f.path, "confidential corrupt database");
  attempt(f, "repair-required");
});

test("DP04 missing, empty, wrong, existing and explicit fresh destinations", (t) => {
  const f = sample(t);
  const fresh = { operation: "new", confirmed: true };
  attempt(f, "verify-destination", fresh);
  f.workspace.db.exec("PRAGMA application_id=0");
  attempt(f, "locate-workspace");
  f.workspace.db.close();
  writeFileSync(f.path, "");
  attempt(f, "locate-workspace");
  attempt(f, "verify-destination", fresh);
  unlinkSync(f.path);
  attempt(f, "locate-workspace");
  attempt(f, "verify-destination", { operation: "new" });
  attempt(f, "initialize-only", fresh);
  assert.equal(existsSync(f.path), false);
  writeFileSync(f.path + "-wal", "unresolved");
  attempt(f, "verify-state", fresh);
});

test("DP05 require approval, exclusive access, matching backup and reinspection", (t) => {
  const f = sample(t, 6);
  attempt(f, "migration-required");
  let writes = 0;
  const run = () => {
    writes++;
    upgrade(f.workspace.db, 1000);
  };
  for (const key of ["approved", "exclusive", "state"])
    assert.equal(
      f.rehearseUpgrade({ ...approve, [key]: false }, run).decision,
      "upgrade-blocked",
    );
  assert.equal(f.rehearseUpgrade(approve, run).decision, "verify-backup");
  copyFileSync(f.path, f.snapshot);
  f.workspace.db.exec("INSERT INTO imports VALUES('later')");
  assert.equal(f.rehearseUpgrade(approve, run).decision, "verify-backup");
  assert.equal(writes, 0);
  copyFileSync(f.path, f.snapshot);
  assert.equal(
    f.rehearseUpgrade(approve, () => {}).decision,
    "migration-required",
  );
  assert.equal(f.rehearseUpgrade(approve, run).decision, "check-ownership");
  assert.equal(writes, 1);
  const failed = sample(t, 6);
  copyFileSync(failed.path, failed.snapshot);
  assert.throws(
    () =>
      failed.rehearseUpgrade(approve, () => {
        throw Error("interrupted");
      }),
    /interrupted/,
  );
  attempt(failed, "recovery-only");
  attempt(f, "check-ownership");
});

test("DP11 compatible rollback, matching pre-edit recovery and preservation of later edits", (t) => {
  let f = sample(t, 6);
  const rollback = { operation: "rollback", supported: 6 };
  copyFileSync(f.path, f.snapshot);
  assert.equal(
    f.rehearseUpgrade(approve, () => upgrade(f.workspace.db, 1000)).decision,
    "check-ownership",
  );
  attempt(f, "update-required", rollback);
  f.workspace.db.close();
  assert.equal(f.checkSnapshot(6).decision, "check-ownership");
  copyFileSync(f.snapshot, f.path);
  attempt(f, "check-ownership", rollback);
  f = sample(t);
  f.workspace.db.exec(
    'INSERT INTO items VALUES(\'edit\',\'{"kind":"note","title":"later"}\')',
  );
  attempt(f, "update-required", rollback);
  attempt(f, "check-ownership", { operation: "rollback" });
  assert.equal(
    f.workspace.db
      .prepare(
        "SELECT json_extract(data,'$.title') AS title FROM items WHERE id='edit'",
      )
      .get().title,
    "later",
  );
});
