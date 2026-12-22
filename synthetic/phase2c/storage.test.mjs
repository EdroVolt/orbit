import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "../../src/server/db/migrations.mjs";
import { fixture, upgrade, rename, remove } from "./storage.mjs";

const now = Date.parse("2027-01-07T13:00:00Z");
const due = "2027-01-07T14:30:00.123+02:00";
const tables =
  "items imports embeddings gmail_sync privacy_state item_privacy inbox_links activity preferences routines vapid devices reminders".split(
    " ",
  );
const children =
  "task_time task_alert alert_occurrence alert_delivery scheduling_gate retired_task migration_hold".split(
    " ",
  );
function snapshot(db, names) {
  return Object.fromEntries(
    names.map((n) => [
      n,
      db.prepare("SELECT * FROM " + n + " ORDER BY rowid").all(),
    ]),
  );
}
const version = (db) => db.prepare("PRAGMA user_version").get().user_version;
function open(t, ...args) {
  const db = fixture(...args);
  t.after(() => db.close());
  return db;
}
function put(db, id, values) {
  db.prepare("INSERT INTO items VALUES(?,?)").run(
    id,
    JSON.stringify({
      id,
      kind: "task",
      title: "Synthetic",
      project: "p",
      ...values,
    }),
  );
}
function seed(t) {
  const db = open(t, 6, "all");
  put(db, "timed", { due });
  put(db, "archive", { due, archived: true });
  put(db, "done", { due, done: true });
  put(db, "expired", { due: "2027-01-07T12:00:00Z" });
  put(db, "future", { due: "2027-01-08T13:00:00Z" });
  put(db, "blank", { due: "" });
  put(db, "none", {});
  put(db, "inbox", { kind: "message", due });
  db.exec(`INSERT INTO imports VALUES('seed');
 INSERT INTO embeddings VALUES('hash',x'01',1);
 INSERT INTO gmail_sync(account,scope,legacy) VALUES('fake','test',0);
 INSERT INTO activity(session) VALUES('session');
 INSERT INTO preferences VALUES('weeklyReviews','{}'),('workspaceTime','{"zone":"Africa/Cairo"}');
 INSERT INTO routines VALUES('rule','{}','day');
 INSERT INTO vapid VALUES(1,'{}');
 INSERT INTO devices VALUES('phone','{}'),('desktop','{}');
 INSERT INTO reminders VALUES('phone','synthetic');
 INSERT INTO item_privacy VALUES('timed',1,'strong',0,NULL);
 INSERT INTO inbox_links VALUES('req','fixture','timed','inbox');`);
  return db;
}

test("B01 fresh, empty, older, optional and main schema upgrades", (t) => {
  for (let v = 0; v <= 6; v++) {
    const db = open(t, v, v % 2 ? ["devices", "preferences"] : []);
    if (v > 0 && v < 6) put(db, "old", { due });
    upgrade(db, now);
    assert.equal(version(db), 7);
    assert.equal(
      db.prepare("SELECT count(*) n FROM task_time").get().n,
      v > 0 && v < 6 ? 1 : 0,
    );
    assert.equal(
      db.prepare("SELECT dispatch_held FROM scheduling_gate").get()
        .dispatch_held,
      1,
    );
    if (v > 0 && v < 4)
      assert.equal(
        db.prepare("SELECT ready FROM privacy_state").get().ready,
        0,
      );
  }
  const db = open(t);
  assert.equal(migrate(db), 3);
  upgrade(db, now);
  assert.equal(version(db), 7);
});
test("B01 rejects unsupported inputs and incompatible targets before publishing", (t) => {
  for (const change of [
    "PRAGMA user_version=8",
    "PRAGMA user_version=7",
    "DROP TABLE imports",
    "DROP INDEX idx_items_active",
    "ALTER TABLE items ADD COLUMN unexpected TEXT",
    "CREATE TABLE devices(wrong TEXT)",
    "DELETE FROM privacy_state",
  ]) {
    const db = open(t, 6);
    db.exec(change);
    const before = version(db);
    assert.throws(() => upgrade(db, now), /Unexpected|Missing/);
    assert.equal(version(db), before);
    assert.equal(
      db.prepare("SELECT name FROM sqlite_schema WHERE name='task_time'").get(),
      undefined,
    );
  }
  const db = open(t, 6);
  upgrade(db, now);
  put(db, "unscheduled", {});
  assert.throws(() => upgrade(db, now), /inventory/);
  db.exec("DROP INDEX one_pending");
  assert.throws(() => upgrade(db, now), /schema/);
  const external = new DatabaseSync(":memory:");
  t.after(() => external.close());
  assert.throws(() => upgrade(external, now), /isolated/);
});
test("B02 seven task schedules, five rules, no message schedule and unchanged sources", (t) => {
  const db = seed(t);
  const before = snapshot(db, tables);
  assert.equal(Object.values(before).filter((rows) => rows.length).length, 13);
  upgrade(db, now);
  assert.deepEqual(snapshot(db, tables), before);
  const after = snapshot(db, children);
  assert.equal(after.task_time.length, 7);
  assert.ok(!after.task_time.some((row) => row.task_id === "inbox"));
  assert.equal(after.task_alert.length, 5);
  assert.equal(after.alert_occurrence.length, 5);
  assert.deepEqual(
    after.alert_delivery.map((r) => r.status),
    ["unknown", "unknown"],
  );
  upgrade(db, now + 1000);
  assert.deepEqual(snapshot(db, children), after);
  assert.deepEqual(snapshot(db, tables), before);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});
test("B03 exact offset, expiry boundary and inactive states", (t) => {
  const db = seed(t);
  upgrade(db, now);
  const rows = db
    .prepare(
      `SELECT task_id,deadline_ms,fire_ms,expires_ms,status,anchor,minutes_before,origin
 FROM task_time LEFT JOIN task_alert USING(task_id) LEFT JOIN alert_occurrence USING(alert_id)`,
    )
    .all();
  const states = Object.fromEntries(rows.map((r) => [r.task_id, r.status]));
  assert.deepEqual(states, {
    blank: null,
    none: null,
    expired: "expired",
    timed: "pending",
    future: "pending",
    archive: "held",
    done: "cancelled",
  });
  for (const row of rows) {
    if (!row.status) {
      assert.equal(row.deadline_ms, null);
      continue;
    }
    const expected =
      { future: "2027-01-08T13:00:00Z", expired: "2027-01-07T12:00:00Z" }[
        row.task_id
      ] ?? "2027-01-07T12:30:00.123Z";
    assert.equal(row.deadline_ms, Date.parse(expected));
    assert.equal(row.fire_ms, row.deadline_ms);
    assert.equal(row.expires_ms, row.fire_ms + 3600000);
    assert.deepEqual(
      [row.anchor, row.minutes_before, row.origin],
      ["deadline", 0, "legacy"],
    );
  }
});
test("B03 malformed input never becomes a guessed instant", (t) => {
  for (const value of [
    "2027-02-30T00:00:00Z",
    "2027-01-06T10:00:00",
    "2027-01-06T10:00:00.0001Z",
    null,
  ]) {
    const db = open(t, 6);
    put(db, "bad", { due: value });
    assert.throws(() => upgrade(db, now), /Invalid legacy/);
    assert.equal(version(db), 6);
  }
});
test("B06 in-place UPSERT preserves schedule, reminder history and links", (t) => {
  const db = seed(t);
  upgrade(db, now);
  db.exec(`INSERT INTO alert_delivery VALUES('first:timed','phone','submitted',NULL,1);
 UPDATE task_time SET plan_day='2027-01-03' WHERE task_id='timed'`);
  const related = [...children, "item_privacy", "inbox_links"];
  const before = snapshot(db, related);
  const item = () =>
    db.prepare("SELECT rowid,data FROM items WHERE id='timed'").get();
  const old = item();
  rename(db, "timed", "Changed");
  assert.equal(item().rowid, old.rowid);
  assert.deepEqual(JSON.parse(item().data), {
    ...JSON.parse(old.data),
    title: "Changed",
  });
  assert.deepEqual(snapshot(db, related), before);
  for (const invalid of [
    "DELETE FROM items WHERE id='timed'",
    "UPDATE task_time SET plan_day='2027-02-30'",
    "UPDATE task_time SET plan_ms=1 WHERE task_id='timed'",
    "INSERT INTO task_time(task_id) VALUES('inbox')",
    "INSERT INTO task_alert VALUES('a','missing','deadline',NULL,0,'manual',0)",
    "UPDATE task_alert SET fixed_ms=2",
    "UPDATE alert_occurrence SET expires_ms=fire_ms+1",
  ])
    assert.throws(() => db.exec(invalid), /constraint|Expected task/);
  assert.deepEqual(snapshot(db, related), before);
  db.exec("PRAGMA foreign_keys=OFF");
  assert.throws(() => rename(db, "timed", "Invalid"), /foreign keys/);
  assert.throws(() => remove(db, "timed"), /foreign keys/);
});
test("B06 deletion rolls back on failure and retires the ID on success", (t) => {
  const db = seed(t);
  upgrade(db, now);
  db.exec(`INSERT INTO alert_delivery VALUES('first:timed','phone','submitted',NULL,1);
 CREATE TEMP TRIGGER stop_delete BEFORE DELETE ON items BEGIN SELECT RAISE(ABORT,'stop'); END;`);
  const before = snapshot(db, [...tables, ...children]);
  assert.throws(() => remove(db, "timed"), /stop/);
  assert.deepEqual(snapshot(db, [...tables, ...children]), before);
  db.exec("DROP TRIGGER stop_delete");
  remove(db, "timed");
  const after = snapshot(db, [...tables, ...children]);
  for (const name of [
    "items",
    "task_time",
    "task_alert",
    "alert_occurrence",
    "item_privacy",
    "inbox_links",
  ])
    assert.equal(after[name].length, before[name].length - 1);
  assert.deepEqual(
    after.items,
    before.items.filter((r) => r.id !== "timed"),
  );
  assert.deepEqual(
    after.alert_delivery,
    before.alert_delivery.filter((r) => r.occurrence_id !== "first:timed"),
  );
  assert.deepEqual(after.reminders, before.reminders);
  assert.throws(() => put(db, "timed", {}), /Retired/);
  assert.throws(() => rename(db, "timed", "Revive"), /Missing/);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
});
