import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { rehearse, reconcile } from "../src/cli/rehearse.mjs";
import { privacyReady } from "../src/server/privacy.ts";
import { createItemStore } from "../src/server/store.ts";
import { migrate } from "../src/server/db/migrations.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "orbit-private-fixture-"));
  const file = join(dir, "source.db");
  const target = join(dir, "release");
  const db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  migrate(db);
  db.exec(`DROP TABLE item_privacy; DROP TABLE privacy_state; DROP TABLE inbox_links; PRAGMA user_version=3;
 CREATE TABLE activity(session TEXT PRIMARY KEY,source TEXT,project TEXT,first TEXT,last TEXT,phase TEXT);
 CREATE TABLE preferences(name TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE routines(id TEXT PRIMARY KEY,data TEXT NOT NULL,last TEXT);
 CREATE TABLE devices(endpoint TEXT PRIMARY KEY,sub TEXT);
 CREATE TABLE reminders(endpoint TEXT,tag TEXT,PRIMARY KEY(endpoint,tag));
 CREATE TABLE vapid(id INTEGER PRIMARY KEY,keys TEXT);
 PRAGMA journal_mode=WAL;
 INSERT INTO reminders VALUES('synthetic','delivered');
 INSERT INTO imports VALUES('synthetic');
 INSERT INTO embeddings VALUES('fixture',X'FF00',1);
 INSERT INTO devices VALUES('synthetic','{}');
 INSERT INTO gmail_sync(account,scope,legacy) VALUES('fake','fixture',0);`);
  const { save } = createItemStore(db);
  save({ id: "p", kind: "project", title: "example" });
  save({
    id: "a",
    kind: "task",
    title: "sensitive fixture",
    project: "p",
    due: "2026-01-02",
    done: true,
    source: "Gmail",
    url: "https://mail.google.com/mail/#all/demo",
  });
  save({
    id: "b",
    kind: "task",
    title: "test",
    source: "Slack",
    archived: true,
  });
  save({ id: "c", kind: "task", title: "normal" });
  return { dir, file, target, db };
}
function run(...args) {
  return spawnSync(process.execPath, ["src/cli/rehearse.mjs", ...args], {
    encoding: "utf8",
    env: { NODE_NO_WARNINGS: "1" },
  });
}
test("offline rehearsal includes WAL, restores delivery history and leaves source and snapshot at v3", (t) => {
  const { file, target, db } = fixture(t);
  const result = run(file, target);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report, {
    status: "rehearsal passed",
    from: 3,
    to: 6,
    strong: 1,
    moderate: 1,
    counts: {
      activity: 0,
      devices: 1,
      embeddings: 1,
      gmail_sync: 1,
      imports: 1,
      items: 4,
      preferences: 0,
      reminders: 1,
      routines: 0,
      vapid: 0,
    },
  });
  assert.equal(result.stderr, "");
  const snapshot = new DatabaseSync(join(target, "pre-phase-1.db"), {
    readOnly: true,
  });
  const copy = new DatabaseSync(join(target, "rehearsal", "orbit.db"));
  try {
    for (const original of [db, snapshot]) {
      assert.equal(
        original.prepare("PRAGMA user_version").get().user_version,
        3,
      );
      assert.deepEqual(reconcile(original, copy), report.counts);
    }
    assert.equal(privacyReady(copy), false);
    copy.exec("UPDATE reminders SET tag='changed'");
    assert.throws(() => reconcile(db, copy), /Release check failed/);
  } finally {
    snapshot.close();
    copy.close();
  }
});
test("rejects existing destinations, malformed identities and unexpected schema", async (t) => {
  const { file, target, db, dir } = fixture(t);
  assert.equal((await rehearse(file, dir)).status, "stop");
  db.exec("UPDATE items SET data='{}' WHERE id='a'");
  assert.equal((await rehearse(file, target)).status, "stop");
  db.exec("DELETE FROM items; DROP TABLE reminders");
  assert.equal((await rehearse(file, target)).status, "stop");
});
test("CLI stops without leaking paths, SQL or data and has no default database", (t) => {
  const { dir, target } = fixture(t);
  const damaged = join(dir, "sensitive.db");
  writeFileSync(damaged, "synthetic invalid file");
  for (const result of [run(), run(damaged, target)]) {
    assert.equal(result.status, 1);
    assert.equal(result.stderr, "");
    assert.match(
      result.stdout,
      /^\{"status":"stop","stage":"(inputs|source)"\}\s*$/,
    );
  }
  assert.equal(readFileSync(damaged, "utf8"), "synthetic invalid file");
});
