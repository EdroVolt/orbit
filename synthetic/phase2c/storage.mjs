// Synthetic-only. No application imports, caller-supplied paths or dispatch.
import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { legacyTag, reconcile, report } from "./reconcile.mjs";
import { z } from "zod";

const sql = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const [core, ...services] = sql("fixture.sql").split("-- optional");
const steps = [...core.split("-- step"), sql("storage.sql")];
const owned = new WeakSet();

export function fixture(version = 0, optional = []) {
  return create(":memory:", version, optional);
}

// Only a fresh, private temporary directory can be used for reopen tests.
export function restartFixture() {
  const root = mkdtempSync(join(tmpdir(), "orbit-b2-"));
  const path = join(root, "synthetic.sqlite");
  let db;
  try {
    db = create(path, 6, "all");
    return {
      get db() {
        return db;
      },
      restart() {
        db.close();
        db = new DatabaseSync(path, { enableForeignKeyConstraints: true });
        owned.add(db);
      },
      close() {
        if (db.isOpen) db.close();
        rmSync(root, { recursive: true, force: true, maxRetries: 4 });
      },
    };
  } catch (error) {
    if (db?.isOpen) db.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 4 });
    throw error;
  }
}
function create(path, version, optional) {
  if (!Number.isInteger(version) || version < 0 || version > 6)
    throw Error("Unsupported fixture");
  const db = new DatabaseSync(path, {
    enableForeignKeyConstraints: true,
  });
  owned.add(db);
  for (const step of steps.slice(0, version)) db.exec(step);
  for (const service of services) {
    const name = service.match(/CREATE TABLE (\w+)/)[1];
    if (optional === "all" || optional.includes(name)) db.exec(service);
  }
  return db;
}

function transaction(db, fn) {
  if (
    !owned.has(db) ||
    db.isTransaction ||
    db.prepare("PRAGMA foreign_keys").get().foreign_keys !== 1
  )
    throw Error("Expected isolated database with foreign keys");
  db.exec("BEGIN IMMEDIATE");
  try {
    fn();
    if (
      db.prepare("PRAGMA foreign_key_check").get() ||
      db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok"
    )
      throw Error("Integrity failure");
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

const inventory = (db) =>
  db
    .prepare("SELECT type,name,sql FROM sqlite_schema ORDER BY type,name")
    .all()
    .map(({ type, name, sql }) => [
      type,
      name,
      sql?.replace(/\s+/g, " ").trim(),
    ]);
export function validateSchema(db, version) {
  if (!Number.isInteger(version) || version < 0 || version > 7)
    throw Error("Unexpected version");
  const actual = inventory(db);
  const expected = fixture(
    Math.min(version, 6),
    actual.filter(([type]) => type === "table").map(([, name]) => name),
  );
  try {
    if (version === 7) expected.exec(steps[6]);
    if (JSON.stringify(inventory(expected)) !== JSON.stringify(actual))
      throw Error("Unexpected schema");
    if (
      version >= 4 &&
      !db.prepare("SELECT 1 FROM privacy_state WHERE singleton=1").get()
    )
      throw Error("Missing privacy state");
    if (
      version === 7 &&
      !db
        .prepare(
          "SELECT 1 FROM scheduling_gate WHERE singleton=1 AND dispatch_held=1",
        )
        .get()
    )
      throw Error("Expected dispatch hold");
    if (version === 7) {
      const mismatch = db
        .prepare(
          `SELECT 1 FROM items i LEFT JOIN task_time s ON i.id=s.task_id
 WHERE (json_extract(i.data,'$.kind') IS 'task') != (s.task_id IS NOT NULL)
 OR EXISTS(SELECT 1 FROM retired_task r WHERE r.task_id=i.id) LIMIT 1`,
        )
        .get();
      if (mismatch) throw Error("Task inventory mismatch");
    }
  } finally {
    expected.close();
  }
}

// Permit redundant trailing zeros, never discard nonzero sub-millisecond data.
const due = z.iso.datetime({ offset: true }).refine((value) => {
  const ms = Date.parse(value);
  return (
    Number.isFinite(ms) &&
    !value.startsWith("0000") &&
    !/\.\d{3}\d*[1-9]/.test(value) &&
    new Date(ms).getUTCFullYear() >= 1 &&
    new Date(ms).getUTCFullYear() <= 9999
  );
});
const legacy = z.object({ kind: z.string().min(1), id: z.string().optional() });
const task = legacy.extend({
  kind: z.literal("task"),
  due: z.union([due, z.literal("")]).optional(),
  done: z.boolean().optional(),
  archived: z.boolean().optional(),
});

function backfill(db, now, evidence) {
  const tags = new Map();
  db.prepare("INSERT INTO scheduling_gate VALUES(1,1,?)").run(now);
  const schedule = db.prepare(
    "INSERT INTO task_time(task_id,deadline_ms) VALUES(?,?)",
  );
  const rule = db.prepare(
    "INSERT INTO task_alert(alert_id,task_id,anchor,minutes_before,origin) VALUES(?,?,'deadline',0,'legacy')",
  );
  const occurrence = db.prepare(
    "INSERT INTO alert_occurrence(occurrence_id,alert_id,fire_ms,expires_ms,status) VALUES(?,?,?,?,?)",
  );
  for (const { id, data } of db
    .prepare("SELECT id,data FROM items")
    .iterate()) {
    const raw = JSON.parse(data),
      item = legacy.safeParse(raw);
    if (
      !id ||
      !item.success ||
      (item.data.id !== undefined && item.data.id !== id)
    )
      throw Error("Invalid item");
    if (item.data.kind !== "task") continue;
    const parsed = task.safeParse(raw);
    if (!parsed.success) throw Error("Invalid legacy task");
    const t = parsed.data;
    if (t.due) tags.set(id, legacyTag(id, t.due));
    const ms = t.due ? Date.parse(t.due) : null;
    schedule.run(id, ms);
    if (ms === null) continue;
    const expires = ms + 3600000;
    const status = t.done
      ? "cancelled"
      : t.archived
        ? "held"
        : expires <= now
          ? "expired"
          : "pending";
    const alert = "legacy:" + id;
    rule.run(alert, id);
    occurrence.run("first:" + id, alert, ms, expires, status);
  }
  const exists = (name) =>
    !!db
      .prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?")
      .get(name);
  const ledger = exists("reminders");
  const { deliveries, holds } = reconcile({
    now,
    tags,
    options: evidence,
    ledger,
    endpoints: exists("devices")
      ? db.prepare("SELECT endpoint FROM devices").all()
      : [],
    historyRows: ledger
      ? db.prepare("SELECT endpoint,tag FROM reminders").all()
      : [],
    rows: db
      .prepare(
        `SELECT task_id,occurrence_id,fire_ms,expires_ms,status
 FROM alert_occurrence JOIN task_alert USING(alert_id)`,
      )
      .all(),
  });
  const record = db.prepare(
    "INSERT INTO alert_delivery(occurrence_id,subscription_key,status,updated_ms) VALUES(?,?,?,?)",
  );
  const issue = db.prepare(
    "INSERT INTO migration_hold(subscription_key,reason) VALUES(?,?)",
  );
  for (const hold of holds) issue.run(...hold);
  for (const delivery of deliveries) record.run(...delivery);
}

export function upgrade(db, now, evidence = {}) {
  if (!Number.isSafeInteger(now)) throw Error("Expected synthetic clock");
  let result;
  transaction(db, () => {
    const version = db.prepare("PRAGMA user_version").get().user_version;
    validateSchema(db, version);
    if (version !== 7) {
      for (const step of steps.slice(version)) db.exec(step);
      backfill(db, now, evidence);
      validateSchema(db, 7);
    }
    result = report(db);
  });
  return result;
}

function taskData(db, id) {
  const row = db
    .prepare(
      "SELECT data FROM items JOIN task_time ON items.id=task_id WHERE items.id=?",
    )
    .get(id);
  if (!row || JSON.parse(row.data).kind !== "task") throw Error("Missing task");
  return row.data;
}

export function rename(db, id, title) {
  transaction(db, () => {
    const data = taskData(db, id);
    db.prepare(
      `INSERT INTO items(id,data) VALUES(?,json_set(?,'$.title',?))
 ON CONFLICT(id) DO UPDATE SET data=excluded.data`,
    ).run(id, data, z.string().trim().min(1).max(500).parse(title));
  });
}

export function remove(db, id) {
  transaction(db, () => {
    taskData(db, id);
    db.prepare("INSERT INTO retired_task VALUES(?)").run(id);
    db.prepare(
      `DELETE FROM alert_delivery WHERE occurrence_id IN
 (SELECT occurrence_id FROM alert_occurrence JOIN task_alert USING(alert_id) WHERE task_id=?)`,
    ).run(id);
    db.prepare(
      "DELETE FROM alert_occurrence WHERE alert_id IN (SELECT alert_id FROM task_alert WHERE task_id=?)",
    ).run(id);
    db.prepare("DELETE FROM task_alert WHERE task_id=?").run(id);
    db.prepare("DELETE FROM task_time WHERE task_id=?").run(id);
    db.prepare("DELETE FROM inbox_links WHERE task=?").run(id);
    db.prepare("DELETE FROM item_privacy WHERE id=?").run(id);
    db.prepare("DELETE FROM items WHERE id=?").run(id);
  });
}
