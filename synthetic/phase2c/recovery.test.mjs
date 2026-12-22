import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync, backup } from "node:sqlite";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import { SCHEMA_VERSION, migrate } from "../../src/server/db/migrations.mjs";
import { Worker } from "node:worker_threads";
import { once } from "node:events";
import { restartFixture, upgrade } from "./storage.mjs";
import { subscription } from "./reconcile.mjs";
import {
  holdForRestore,
  verify,
  claim,
  controls,
  checkVersion,
} from "./recovery.mjs";

const now = Date.parse("2027-01-07T13:00:00Z");
const cli = fileURLToPath(
  new URL("../../src/cli/restore.mjs", import.meta.url),
);
function setup(t) {
  const file = restartFixture();
  const root = mkdtempSync(join(tmpdir(), "orbit-b3-"));
  t.after(() => {
    file.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const db = file.db;
  db.exec(`PRAGMA journal_mode=WAL;
 PRAGMA wal_autocheckpoint=0;
 INSERT INTO devices VALUES('phone','{}');
 INSERT INTO vapid VALUES(1,'{}');
 INSERT INTO reminders VALUES('phone','prior');
 INSERT INTO item_privacy VALUES('active',1,'strong',0,NULL);
 INSERT INTO inbox_links VALUES('request','fingerprint','active','message');`);
  const write = db.prepare("INSERT INTO items VALUES(?,?)");
  function seed(id, ms, extra = {}) {
    write.run(
      id,
      JSON.stringify({
        kind: "task",
        id,
        title: "Synthetic",
        due: ms ? new Date(ms).toISOString() : "",
        ...extra,
      }),
    );
  }
  seed("active", now - 60000);
  seed("reserved", now - 5000);
  seed("future", now + 60000);
  seed("archived", now - 2000, { archived: true });
  seed("done", now - 2000, { done: true });
  seed("expired", now - 3600000);
  seed("blank");
  seed("message", null, { kind: "message" });
  return { db, root, seed };
}
function snapshot(db) {
  const names = db
    .prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name")
    .all();
  return Object.fromEntries(
    names.map(({ name }) => [
      name,
      db.prepare("SELECT * FROM " + name + " ORDER BY rowid").all(),
    ]),
  );
}
function run(...args) {
  return execFileSync(process.execPath, [cli, ...args], {
    encoding: "utf8",
    env: { SystemRoot: process.env.SystemRoot },
    stdio: "pipe",
  });
}
async function publish(source, root, version, later = [], reset = false) {
  const copy = join(root, "stage-" + version + ".db"),
    target = join(root, "restore-" + version);
  await backup(source, copy);
  const stage = new DatabaseSync(copy);
  try {
    assert.deepEqual(snapshot(stage), snapshot(source));
    assert.equal(
      stage.prepare("PRAGMA user_version").get().user_version,
      version,
    );
    holdForRestore(stage, version, now, later);
    verify(stage, version);
  } finally {
    stage.close();
  }
  const checked = JSON.parse(run("--verify", copy));
  assert.equal(checked.ok, true);
  assert.equal(
    checked.itemsCount,
    source.prepare("SELECT count(*) n FROM items").get().n,
  );
  run(...(reset ? ["--clear-reminders"] : []), copy, target);
  return join(target, "orbit.db");
}
test("B07 independent WAL snapshots preserve every logical row at v6 and v7", async (t) => {
  const { db, root, seed } = setup(t);
  db.exec("BEGIN");
  for (let i = 0; i < 3000; i++) seed("extra-" + i, now + 100000 + i);
  db.exec("UPDATE privacy_state SET ready=0; COMMIT");
  for (const version of [6, 7]) {
    if (version === 7) upgrade(db, now);
    verify(db, version);
    assert.equal(db.prepare("PRAGMA journal_mode").get().journal_mode, "wal");
    assert.ok(statSync(db.location() + "-wal").size > 32);
    const original = snapshot(db);
    const path = await publish(db, root, version);
    const restored = new DatabaseSync(path, { readOnly: true });
    try {
      verify(restored, version);
      const copy = snapshot(restored);
      assert.equal(
        copy.items.filter((r) => JSON.parse(r.data).kind === "task").length,
        3007,
      );
      assert.equal(
        copy.items.filter((r) => JSON.parse(r.data).kind === "message").length,
        1,
      );
      if (version === 7) {
        assert.equal(copy.task_time.length, 3007);
        assert.equal(copy.task_alert.length, 3006);
        // Restore deliberately holds elapsed work, converts reservations and records a recovery hold.
        const expected = snapshot(db);
        for (const row of expected.alert_occurrence)
          if (row.status === "pending" && row.fire_ms <= now)
            row.status = "held";
        expected.migration_hold.push(
          Object.assign(Object.create(null), {
            subscription_key: "*",
            reason: "restored",
          }),
        );
        for (const table of Object.keys(expected))
          assert.deepEqual(copy[table], expected[table], table);
      } else assert.deepEqual(copy, original);
      assert.deepEqual(snapshot(db), original);
    } finally {
      restored.close();
    }
  }
});

function ready(db) {
  db.exec("DELETE FROM reminders");
  upgrade(db, now);
  db.exec(
    "UPDATE scheduling_gate SET dispatch_held=0; UPDATE privacy_state SET ready=1",
  );
}
test("B08 real CLI reset preserves later evidence and prevents replay to a replacement", async (t) => {
  const { db, root } = setup(t);
  ready(db);
  db.exec("INSERT INTO reminders VALUES('phone','old')");
  const insert = db.prepare("INSERT INTO alert_delivery VALUES(?,?,?,?,?)");
  insert.run(
    "first:reserved",
    subscription("phone"),
    "reserved",
    "pending",
    now - 1,
  );
  const before = snapshot(db);
  assert.deepEqual(controls(db, false), { assistant: true, scanner: true });
  const older = join(root, "older.db");
  await backup(db, older);
  insert.run("first:active", subscription("phone"), "submitted", "later", now);
  const later = db
    .prepare(
      "SELECT d.*,o.fire_ms FROM alert_delivery d JOIN alert_occurrence o USING(occurrence_id) WHERE d.status='submitted'",
    )
    .all();
  const source = new DatabaseSync(older, { readOnly: true });
  let path;
  try {
    path = await publish(source, root, 7, later, true);
    assert.deepEqual(snapshot(source), before);
  } finally {
    source.close();
  }
  const restored = new DatabaseSync(path);
  try {
    verify(restored, 7);
    assert.deepEqual(controls(restored, false), {
      scanner: false,
      assistant: false,
    });
    const copy = snapshot(restored);
    assert.equal(copy.scheduling_gate[0].dispatch_held, 1);
    for (const name of ["devices", "vapid", "reminders"])
      assert.equal(copy[name].length, 0);
    assert.deepEqual(copy.alert_delivery.map((r) => r.status).sort(), [
      "submitted",
      "unknown",
    ]);
    assert.deepEqual(copy.item_privacy, before.item_privacy);
    assert.deepEqual(copy.inbox_links, before.inbox_links);
    restored.exec("INSERT INTO devices VALUES('replacement','{}')");
    assert.equal(claim(restored, "replacement", now), 0);
    // Simulate owner review exclusively on the disposable restored copy.
    restored.exec("UPDATE scheduling_gate SET dispatch_held=0");
    assert.equal(claim(restored, "replacement", now), 0);
    restored.exec("DELETE FROM migration_hold");
    assert.equal(claim(restored, "replacement", now), 0);
    assert.equal(claim(restored, "replacement", now + 60000), 1);
    assert.equal(
      restored
        .prepare(
          "SELECT occurrence_id FROM alert_delivery WHERE subscription_key=?",
        )
        .get(subscription("replacement")).occurrence_id,
      "first:future",
    );
  } finally {
    restored.close();
  }
});
test("B08 inconsistent later evidence or a missing gate prevents publication", async (t) => {
  for (const corrupt of [false, true]) {
    const { db, root } = setup(t);
    ready(db);
    if (corrupt) db.exec("DELETE FROM scheduling_gate");
    await assert.rejects(
      publish(db, root, 7, [
        { occurrence_id: "first:active", fire_ms: now + 123 },
      ]),
      corrupt ? /hold/ : /Unmatched/,
    );
    assert.equal(existsSync(join(root, "restore-7", "orbit.db")), false);
  }
});

test("B09 incompatible scanner fails before any write and controls are independent", (t) => {
  const { db } = setup(t);
  ready(db);
  const before = snapshot(db);
  const readOnly = new DatabaseSync(db.location(), { readOnly: true });
  try {
    const writes = db.prepare("SELECT total_changes() n").get().n;
    for (const supported of [SCHEMA_VERSION, 6, 8])
      assert.throws(() => {
        checkVersion(readOnly, supported);
        migrate(db);
        db.exec("INSERT INTO imports VALUES('downgrade')");
      }, /Incompatible/);
    assert.equal(db.prepare("SELECT total_changes() n").get().n, writes);
  } finally {
    readOnly.close();
  }
  assert.deepEqual(snapshot(db), before);
  for (const maintenance of [true, false])
    for (const privacy of [0, 1])
      for (const held of [0, 1]) {
        db.prepare("UPDATE privacy_state SET ready=?").run(privacy);
        db.prepare("UPDATE scheduling_gate SET dispatch_held=?").run(held);
        assert.deepEqual(controls(db, maintenance), {
          scanner: !maintenance && !held,
          assistant: !maintenance && !!privacy,
        });
        if (maintenance || held)
          assert.equal(claim(db, "phone", now, maintenance), 0);
      }
  db.exec("PRAGMA user_version=8");
  assert.throws(() => claim(db, "phone", now), /Incompatible/);
  assert.deepEqual(snapshot(db).alert_delivery, []);
});
test("B09 simultaneous scanners elect one owner and a restart cannot replay", async (t) => {
  const { db } = setup(t);
  ready(db);
  const barrier = new SharedArrayBuffer(8),
    state = new Int32Array(barrier);
  const workers = [1, 2].map(
    () =>
      new Worker(new URL("./scanner-worker.mjs", import.meta.url), {
        workerData: { barrier, now, path: db.location() },
      }),
  );
  const exits = workers.map(
    (w) => new Promise((resolve) => w.once("exit", resolve)),
  );
  function release(i) {
    Atomics.store(state, i, 1);
    Atomics.notify(state, i);
  }
  try {
    const started = await Promise.all(workers.map((w) => once(w, "message")));
    assert.deepEqual(started, [["ready"], ["ready"]]);
    const replies = workers.map((w) => once(w, "message"));
    release(0);
    const result = (await Promise.all(replies)).flat();
    assert.equal(result.filter((r) => r.owner).length, 1);
    assert.deepEqual(result.map((r) => r.count).sort(), [0, 2]);
  } finally {
    release(0);
    release(1);
    assert.deepEqual(await Promise.all(exits), [0, 0]);
  }
  assert.equal(claim(db, "phone", now), 0);
  assert.equal(snapshot(db).alert_delivery.length, 2);
});
