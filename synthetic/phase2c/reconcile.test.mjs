import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { fixture, restartFixture, upgrade } from "./storage.mjs";

const now = Date.parse("2027-01-07T13:00:00Z");
const raw = "2027-01-07T14:30:00.123+02:00";
const utc = "2027-01-07T12:30:00.123Z";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const key = (device) => hash("subscription:" + device);
function put(db, id, due, extra = {}) {
  db.prepare("INSERT INTO items VALUES(?,?)").run(
    id,
    JSON.stringify({ kind: "task", id, due, ...extra }),
  );
}
function receipt(db, device, id, due) {
  db.prepare("INSERT INTO reminders VALUES(?,?)").run(
    device,
    hash(JSON.stringify([id, due])),
  );
}
function setup(t) {
  const db = fixture(6, "all");
  t.after(() => db.close());
  populate(db);
  return db;
}
function populate(db) {
  db.exec("INSERT INTO devices VALUES('phone','{}'),('desktop','{}')");
  put(db, "a", raw);
  put(db, "b", "2027-01-08T13:00:00Z");
  put(db, "archive", "2027-01-09T14:00:00Z", { archived: true });
  put(db, "untimed", "");
  receipt(db, "phone", "a", raw);
  receipt(db, "desktop", "archive", "2027-01-09T14:00:00Z");
}
function snapshot(db) {
  const schema = db.prepare("SELECT * FROM sqlite_schema ORDER BY name").all();
  const tables = schema
    .filter((x) => x.type === "table")
    .map(({ name }) => name);
  return {
    schema,
    version: db.prepare("PRAGMA user_version").get().user_version,
    tables: Object.fromEntries(
      tables.map((name) => [
        name,
        db.prepare("SELECT * FROM " + name + " ORDER BY rowid").all(),
      ]),
    ),
  };
}
const delivery = (db, id, device) =>
  db
    .prepare(
      "SELECT * FROM alert_delivery WHERE occurrence_id=? AND subscription_key=?",
    )
    .get("first:" + id, key(device));
test("B04 matches raw due per endpoint, preserves unmatched history and suppresses replay", (t) => {
  const db = setup(t);
  receipt(db, "desktop", "a", utc);
  const history = snapshot(db).tables.reminders;
  const report = upgrade(db, now);
  assert.equal(delivery(db, "a", "phone").status, "submitted");
  assert.equal(delivery(db, "a", "desktop").status, "unknown");
  assert.equal(delivery(db, "b", "desktop"), undefined);
  assert.equal(report.held, 1);
  assert.deepEqual(
    report.holds.map((h) => h.reason),
    ["unmatched"],
  );
  assert.deepEqual(report.devices, [
    { key: key("desktop"), submitted: 1, unknown: 1 },
    { key: key("phone"), submitted: 1, unknown: 0 },
  ]);
  const before = snapshot(db);
  assert.deepEqual(before.tables.reminders, history);
  assert.equal(before.tables.task_time[0].deadline_ms, Date.parse(utc));
  assert.deepEqual(upgrade(db, now + 7200000), report);
  assert.deepEqual(snapshot(db), before);
});
test("B04 key changes, restored subscriptions, incomplete evidence and detached endpoints stay held", (t) => {
  for (const evidence of [
    { changedKeys: ["desktop"] },
    { restored: ["desktop"] },
    { ledgerIncomplete: true },
  ]) {
    const db = setup(t);
    receipt(db, "gone", "a", raw);
    const report = upgrade(db, now, evidence);
    assert.equal(report.held, 1);
    assert.equal(delivery(db, "a", "desktop").status, "unknown");
    assert.equal(delivery(db, "a", "phone").status, "submitted");
    assert.equal(delivery(db, "a", "gone").status, "submitted");
    assert.ok(
      report.holds.some(
        (h) => h.subscription_key === key("gone") && h.reason === "inactive",
      ),
    );
    assert.ok(
      report.holds.some((h) =>
        ["ledger", "changed", "restored"].includes(h.reason),
      ),
    );
  }
});
test("B05 invalid due rolls back all DDL, version and data, correction matches clean run", (t) => {
  const db = setup(t),
    clean = setup(t);
  const original = snapshot(db);
  db.exec(
    "UPDATE items SET data=json_set(data,'$.due','2027-02-30T12:00:00Z') WHERE id='b'",
  );
  const invalid = snapshot(db);
  assert.throws(() => upgrade(db, now), /Invalid legacy/);
  assert.equal(db.isTransaction, false);
  assert.deepEqual(snapshot(db), invalid);
  db.prepare("UPDATE items SET data=? WHERE id='b'").run(
    original.tables.items.find((x) => x.id === "b").data,
  );
  assert.deepEqual(upgrade(db, now), upgrade(clean, now));
  assert.deepEqual(snapshot(db), snapshot(clean));
});
test("B05 interrupt during backfill and after one device receipt, retry with stable IDs", (t) => {
  for (const failAt of [
    "INSERT INTO task_alert",
    "INSERT INTO alert_delivery",
  ]) {
    const db = setup(t),
      clean = setup(t);
    const before = snapshot(db);
    const prepare = db.prepare.bind(db);
    let calls = 0;
    const stub = t.mock.method(db, "prepare", (sql) => {
      const stmt = prepare(sql);
      if (!sql.startsWith(failAt)) return stmt;
      return {
        run(...args) {
          if (++calls === 2) throw Error("Interrupted");
          return stmt.run(...args);
        },
      };
    });
    assert.throws(() => upgrade(db, now), /Interrupted/);
    stub.mock.restore();
    assert.equal(calls, 2);
    assert.equal(db.isTransaction, false);
    assert.deepEqual(snapshot(db), before);
    const report = upgrade(db, now);
    assert.deepEqual(report, upgrade(clean, now));
    assert.deepEqual(upgrade(db, now + 1), report);
    assert.deepEqual(snapshot(db), snapshot(clean));
  }
});
test("B10 quiet cutover accounts for tasks, rules, device history and no invented send times", (t) => {
  const db = setup(t);
  const clock = now + 3600000;
  const report = upgrade(db, clock);
  assert.deepEqual(report, {
    tasks: 4,
    rules: 3,
    occurrences: 3,
    archived: 1,
    overlap: 0,
    held: 1,
    holds: [],
    devices: [
      { key: key("desktop"), submitted: 1, unknown: 0 },
      { key: key("phone"), submitted: 1, unknown: 0 },
    ],
  });
  for (const row of snapshot(db).tables.alert_delivery) {
    assert.equal(row.updated_ms, clock);
    assert.equal(row.attempt_id, null);
    assert.equal(row.status, "submitted");
  }
  assert.equal(
    db
      .prepare(
        "SELECT status FROM alert_occurrence WHERE occurrence_id='first:a'",
      )
      .get().status,
    "expired",
  );
});
test("B10 in-flight and missing ledger holds survive closing and reopening SQLite", (t) => {
  for (const missing of [false, true]) {
    const file = restartFixture();
    t.after(() => file.close());
    populate(file.db);
    if (missing) file.db.exec("DROP TABLE reminders");
    const report = upgrade(file.db, now, {
      inFlight: [{ endpoint: "desktop", task: "a" }],
    });
    assert.equal(report.held, 1);
    assert.equal(report.overlap, 1);
    assert.equal(report.archived, 1);
    assert.equal(
      report.holds.some((h) => h.reason === "ledger"),
      missing,
    );
    assert.ok(report.holds.some((h) => h.reason === "inflight"));
    assert.equal(delivery(file.db, "a", "desktop").status, "unknown");
    assert.equal(
      delivery(file.db, "a", "phone").status,
      missing ? "unknown" : "submitted",
    );
    const before = snapshot(file.db);
    file.restart();
    assert.deepEqual(upgrade(file.db, now + 86400000), report);
    assert.deepEqual(snapshot(file.db), before);
    assert.equal(
      file.db
        .prepare(
          "SELECT status FROM alert_occurrence WHERE occurrence_id='first:archive'",
        )
        .get().status,
      "held",
    );
    if (!missing)
      assert.equal(delivery(file.db, "archive", "desktop").status, "submitted");
  }
});
