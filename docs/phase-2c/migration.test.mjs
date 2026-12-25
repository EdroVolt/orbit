// Experiment only. No external paths, production imports, providers or dispatch.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync, backup } from "node:sqlite";
import { createHash } from "node:crypto";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { z } from "zod";
const source = readFileSync(new URL("./fixture.sql", import.meta.url), "utf8");
const proposal = readFileSync(
  new URL("./proposal.sql", import.meta.url),
  "utf8",
);
const now = Date.parse("2027-01-07T13:00Z"),
  due = "2027-01-07T15:00:00+02:00";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const tag = (id, value) => hash(JSON.stringify([id, value]));
const key = (endpoint) => hash("subscription:" + endpoint);
const tables = [
  "items",
  "imports",
  "embeddings",
  "gmail_sync",
  "activity",
  "preferences",
  "routines",
  "vapid",
  "devices",
  "reminders",
  "privacy_state",
  "item_privacy",
  "inbox_links",
];
const extra = [
  "task_time",
  "task_alert",
  "alert_occurrence",
  "alert_delivery",
  "scheduling_gate",
];
const contents = (db, names = tables) =>
  names.map((name) =>
    db.prepare("SELECT * FROM " + name + " ORDER BY rowid").all(),
  );
const version = (db) => db.prepare("PRAGMA user_version").get().user_version;
function lab(t) {
  const root = mkdtempSync(join(tmpdir(), "orbit-design-"));
  const dbs = [];
  const connect = (name) => {
    const db = new DatabaseSync(join(root, name), {
      enableForeignKeyConstraints: true,
    });
    dbs.push(db);
    return db;
  };
  t.after(() => {
    for (const db of dbs) if (db.isOpen) db.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 4 });
  });
  const db = connect("fixture");
  db.exec("PRAGMA journal_mode=WAL;" + source);
  db.exec(`INSERT INTO imports VALUES('seed');
 INSERT INTO embeddings VALUES('hash',x'01',1);
 INSERT INTO gmail_sync(account,scope,legacy) VALUES('fake','test',0);
 INSERT INTO activity(session) VALUES('session');
 INSERT INTO preferences VALUES('weeklyReviews','{}'),('workspaceTime','{"zone":"Africa/Cairo"}');
 INSERT INTO routines VALUES('rule','{}','day');
 INSERT INTO vapid VALUES(1,'{}');
 INSERT INTO devices VALUES('phone','{}'),('desktop','{}');
 UPDATE privacy_state SET ready=0;
 INSERT INTO item_privacy VALUES('timed',1,'strong',0,NULL);
 INSERT INTO inbox_links VALUES('req','fixture','timed','inbox');`);
  const put = (id, value) =>
    db
      .prepare("INSERT INTO items VALUES(?,?)")
      .run(
        id,
        JSON.stringify({ id, kind: "task", title: "Synthetic", ...value }),
      );
  put("timed", { due });
  put("done", { due, done: true });
  put("archive", { due, archived: true });
  put("blank", { due: "" });
  put("none", {});
  put("inbox", { kind: "message" });
  put("expired", { due: "2027-01-07T12:00:00Z" });
  put("future", { due: "2027-01-08T13:00:00Z" });
  db.prepare(
    "INSERT INTO reminders VALUES('phone',?),('old-device','unmatched')",
  ).run(tag("timed", due));
  return { db, connect, root, put };
}
function validate(db) {
  assert.equal(
    db.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(
    db.prepare("SELECT count(*) n FROM task_time").get().n,
    db
      .prepare(
        "SELECT count(*) n FROM items WHERE json_extract(data,'$.kind')='task'",
      )
      .get().n,
  );
  assert.equal(db.prepare("SELECT count(*) n FROM scheduling_gate").get().n, 1);
}
function simulate(db, interrupt = false) {
  db.exec("BEGIN IMMEDIATE");
  try {
    if (version(db) === 7) {
      validate(db);
      db.exec("COMMIT");
      return;
    }
    assert.equal(version(db), 6);
    const before = contents(db);
    db.exec(proposal);
    db.prepare("INSERT INTO scheduling_gate VALUES(1,1,?)").run(now);
    const time = db.prepare(
      "INSERT INTO task_time(task_id,deadline_ms) VALUES(?,?)",
    );
    const rule = db.prepare(
      "INSERT INTO task_alert(alert_id,task_id,anchor,minutes_before,origin) VALUES(?,?,'deadline',0,'legacy')",
    );
    const occurrence = db.prepare(
      "INSERT INTO alert_occurrence(occurrence_id,alert_id,fire_ms,expires_ms,status) VALUES(?,?,?,?,?)",
    );
    const receipt = db.prepare(
      "INSERT INTO alert_delivery VALUES(?,?,'submitted',NULL,?)",
    );
    const tags = new Map();
    const matched = new Set();
    for (const row of db.prepare("SELECT endpoint,tag FROM reminders").all()) {
      if (!tags.has(row.tag)) tags.set(row.tag, []);
      tags.get(row.tag).push(row.endpoint);
    }
    for (const { id, data } of db.prepare("SELECT id,data FROM items").all()) {
      const task = JSON.parse(data);
      if (task.kind !== "task") continue;
      const raw = task.due === undefined ? "" : task.due;
      if (raw !== "") z.iso.datetime({ offset: true }).parse(raw);
      const ms = raw === "" ? null : Date.parse(raw);
      if (ms !== null && !Number.isSafeInteger(ms))
        throw Error("Invalid instant");
      time.run(id, ms);
      if (ms === null) continue;
      // Compact fixture IDs only. Real IDs must never be reused after deletion.
      const a = "a-" + id,
        o = "o-" + id;
      rule.run(a, id);
      occurrence.run(
        o,
        a,
        ms,
        ms + 3600000,
        task.done
          ? "cancelled"
          : task.archived
            ? "held"
            : ms + 3600000 <= now
              ? "expired"
              : "pending",
      );
      const oldTag = tag(id, raw);
      matched.add(oldTag);
      for (const endpoint of tags.get(oldTag) ?? [])
        receipt.run(o, key(endpoint), now);
      if (interrupt) throw Error("Simulated interruption");
    }
    // An unmatched digest cannot prove a negative in the one-hour overlap.
    const uncertain = new Set();
    for (const [oldTag, endpoints] of tags) {
      if (matched.has(oldTag)) continue;
      for (const endpoint of endpoints) uncertain.add(endpoint);
    }
    for (const endpoint of uncertain)
      db.prepare(
        `INSERT INTO alert_delivery
 SELECT occurrence_id,?,'unknown',NULL,? FROM alert_occurrence
 WHERE status='pending' AND fire_ms<=? AND expires_ms>?
 ON CONFLICT(occurrence_id,subscription_key) DO NOTHING`,
      ).run(key(endpoint), now, now, now);
    assert.deepEqual(contents(db), before);
    validate(db);
    db.exec("PRAGMA user_version=7;COMMIT");
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
  }
}
test("upgrade preserves all 13 old tables and original-offset receipts across rerun", (t) => {
  const { db } = lab(t);
  const before = contents(db);
  simulate(db);
  const after = contents(db, extra);
  simulate(db);
  assert.deepEqual(contents(db), before);
  assert.deepEqual(contents(db, extra), after);
  assert.deepEqual(
    after.map((rows) => rows.length),
    [7, 5, 5, 2, 1],
  );
  assert.equal(after[0].find((r) => r.task_id === "timed").deadline_ms, now);
  assert.equal(after[3][0].subscription_key, key("phone"));
  assert.equal(after[3][1].status, "unknown");
  assert.equal(after[4][0].dispatch_held, 1);
  assert.deepEqual(
    Object.fromEntries(after[2].map((r) => [r.occurrence_id, r.status])),
    {
      "o-done": "cancelled",
      "o-archive": "held",
      "o-expired": "expired",
      "o-timed": "pending",
      "o-future": "pending",
    },
  );
  assert.notEqual(tag("timed", due), tag("timed", new Date(now).toISOString()));
});
test("interruption, invalid dates and unsupported versions stop before publication", (t) => {
  const { db, put } = lab(t);
  const before = contents(db);
  assert.throws(() => simulate(db, true), /interruption/);
  assert.deepEqual(contents(db), before);
  put("bad", { due: "2027-02-30T00:00:00Z" });
  assert.throws(() => simulate(db));
  assert.equal(version(db), 6);
  assert.equal(
    db
      .prepare("SELECT count(*) n FROM sqlite_schema WHERE name='task_time'")
      .get().n,
    0,
  );
  db.exec("DELETE FROM items WHERE id='bad';PRAGMA user_version=8");
  assert.throws(() => simulate(db));
  assert.equal(version(db), 8);
  db.exec("PRAGMA user_version=6");
  simulate(db);
  assert.equal(version(db), 7);
});
test("old title replacement retains the plan, stale saves and invalid structures fail", (t) => {
  const { db } = lab(t);
  simulate(db);
  const update = db.prepare(
    "UPDATE task_time SET plan_day='2027-01-07',revision=revision+1 WHERE task_id='timed' AND revision=?",
  );
  assert.equal(update.run(0).changes, 1);
  db.exec(
    "INSERT OR REPLACE INTO items SELECT id,json_set(data,'$.title','Changed') FROM items WHERE id='timed'",
  );
  assert.equal(update.run(0).changes, 0);
  assert.equal(
    db.prepare("SELECT plan_day FROM task_time WHERE task_id='timed'").get()
      .plan_day,
    "2027-01-07",
  );
  assert.throws(
    () => db.exec("UPDATE task_time SET plan_ms=1 WHERE task_id='timed'"),
    /CHECK/,
  );
  assert.throws(
    () =>
      db.exec(
        "UPDATE task_time SET plan_day='2027-02-30' WHERE task_id='timed'",
      ),
    /CHECK/,
  );
  assert.throws(
    () => db.exec("DELETE FROM items WHERE id='timed'"),
    /FOREIGN KEY/,
  );
  assert.throws(
    () =>
      db.exec(
        "INSERT INTO task_alert VALUES('bad','timed','fixed',NULL,0,'manual',0)",
      ),
    /CHECK/,
  );
  validate(db);
});
test("two connections honor dispatch hold, per-device receipts and shared snooze", (t) => {
  const { db, connect } = lab(t);
  simulate(db);
  const second = connect("fixture");
  function reserve(connection, device) {
    return connection
      .prepare(
        `INSERT INTO alert_delivery
 SELECT o.occurrence_id,?,'reserved','attempt',? FROM alert_occurrence o,scheduling_gate g
 WHERE g.dispatch_held=0 AND o.status='pending' AND o.fire_ms<=? AND o.expires_ms>?
 ON CONFLICT(occurrence_id,subscription_key) DO NOTHING`,
      )
      .run(key(device), now, now, now).changes;
  }
  assert.equal(reserve(db, "desktop"), 0);
  db.exec("UPDATE scheduling_gate SET dispatch_held=0");
  assert.equal(reserve(second, "phone"), 0);
  assert.equal(reserve(second, "old-device"), 0);
  assert.equal(reserve(db, "desktop"), 1);
  assert.equal(reserve(second, "desktop"), 0);
  db.exec(`BEGIN IMMEDIATE;
 UPDATE alert_occurrence SET status='superseded' WHERE occurrence_id='o-timed';
 INSERT INTO alert_occurrence VALUES('snooze','a-timed',${now + 900000},${now + 4500000},'o-timed','pending');
 COMMIT`);
  assert.equal(reserve(second, "third"), 0);
  assert.throws(
    () =>
      second.exec(
        `INSERT INTO alert_occurrence VALUES('again','a-timed',${now + 1},${now + 2},'o-timed','pending')`,
      ),
    /UNIQUE/,
  );
  assert.equal(db.prepare("SELECT count(*) n FROM alert_delivery").get().n, 3);
});
test("WAL snapshots support isolated v6 rollback and held v7 restore at scale", async (t) => {
  const { db, put, connect, root } = lab(t);
  db.exec("BEGIN");
  for (let i = 0; i < 3000; i++) put("extra-" + i, { due, title: "مهمة" });
  db.exec("COMMIT");
  const initial = contents(db);
  await backup(db, join(root, "before"));
  simulate(db);
  const migrated = contents(db, extra);
  assert.equal(migrated[0].length, 3007);
  db.exec(
    "UPDATE scheduling_gate SET dispatch_held=0;UPDATE privacy_state SET ready=1",
  );
  await backup(db, join(root, "after"));
  const restored = connect("after");
  restored.exec(
    "BEGIN;UPDATE scheduling_gate SET dispatch_held=1;UPDATE privacy_state SET ready=0;COMMIT",
  );
  assert.deepEqual(contents(restored), initial);
  assert.deepEqual(contents(restored, extra), migrated);
  validate(restored);
  const original = connect("before");
  assert.equal(version(original), 6);
  assert.deepEqual(contents(original), initial);
  assert.equal(
    original.prepare("PRAGMA integrity_check").get().integrity_check,
    "ok",
  );
});
test("equivalent offset with only an unmatched earlier tag stays uncertain through retries", (t) => {
  const { db } = lab(t);
  db.prepare("UPDATE reminders SET tag=? WHERE endpoint='phone'").run(
    tag("timed", new Date(now).toISOString()),
  );
  simulate(db);
  const rows = db
    .prepare(
      "SELECT occurrence_id,status FROM alert_delivery WHERE subscription_key=?",
    )
    .all(key("phone"));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].occurrence_id, "o-timed");
  assert.equal(rows[0].status, "unknown");
  simulate(db);
  assert.equal(
    db
      .prepare("SELECT count(*) n FROM alert_delivery WHERE status='submitted'")
      .get().n,
    0,
  );
});
