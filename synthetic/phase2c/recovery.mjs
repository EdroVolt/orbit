// Fixture-only recovery policies. No service entry points or provider calls.
import { validateSchema } from "./storage.mjs";
import { subscription } from "./reconcile.mjs";

export function verify(db, version) {
  if (
    ![6, 7].includes(version) ||
    db.prepare("PRAGMA user_version").get().user_version !== version
  )
    throw Error("Unsupported snapshot version");
  validateSchema(db, version);
  if (
    db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
    db.prepare("PRAGMA foreign_key_check").get()
  )
    throw Error("Invalid snapshot");
  if (
    db.prepare("SELECT ready FROM privacy_state WHERE singleton=1").get()
      ?.ready !== 0
  )
    throw Error("Privacy review required");
}

// Only run against the disposable private staging copy. Any error prevents publication.
export function holdForRestore(db, version, cutoff, later = []) {
  if (!Number.isSafeInteger(cutoff)) throw Error("Invalid recovery clock");
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec("UPDATE privacy_state SET ready=0 WHERE singleton=1");
    if (version === 7) {
      db.exec("UPDATE scheduling_gate SET dispatch_held=1 WHERE singleton=1");
      verify(db, version);
      const merge = db.prepare(`INSERT INTO alert_delivery
 (occurrence_id,subscription_key,status,attempt_id,updated_ms)
 VALUES(?,?,?,?,?) ON CONFLICT(occurrence_id,subscription_key) DO UPDATE SET
 status=excluded.status,attempt_id=excluded.attempt_id,updated_ms=excluded.updated_ms
 WHERE alert_delivery.status!='submitted' AND
 (excluded.status='submitted' OR excluded.updated_ms>=alert_delivery.updated_ms)`);
      const find = db.prepare(
        "SELECT fire_ms FROM alert_occurrence WHERE occurrence_id=?",
      );
      for (const row of later) {
        if (find.get(row.occurrence_id)?.fire_ms !== row.fire_ms)
          throw Error("Unmatched later receipt");
        merge.run(
          row.occurrence_id,
          row.subscription_key,
          row.status,
          row.attempt_id,
          row.updated_ms,
        );
      }
      // A reservation left behind by the old process may already have reached a provider.
      db.exec(
        "UPDATE alert_delivery SET status='unknown' WHERE status='reserved'",
      );
      // Block replay even for a brand-new endpoint with no local receipt.
      db.prepare(
        `UPDATE alert_occurrence SET status='held' WHERE status='pending'
 AND (fire_ms<=? OR EXISTS(SELECT 1 FROM alert_delivery d
 WHERE d.occurrence_id=alert_occurrence.occurrence_id))`,
      ).run(cutoff);
      db.exec("INSERT OR IGNORE INTO migration_hold VALUES('*','restored')");
    } else if (later.length)
      throw Error("Cannot apply receipts to legacy snapshot");
    verify(db, version);
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

export function checkVersion(db, supported) {
  if (
    supported !== 7 ||
    db.prepare("PRAGMA user_version").get().user_version !== supported
  )
    throw Error("Incompatible scanner");
}

// Maintenance stops all activity. Privacy readiness controls assistant access only.
export function controls(db, maintenance) {
  checkVersion(db, 7);
  return {
    assistant:
      !maintenance &&
      db.prepare("SELECT ready FROM privacy_state WHERE singleton=1").get()
        ?.ready === 1,
    scanner:
      !maintenance &&
      db
        .prepare("SELECT dispatch_held FROM scheduling_gate WHERE singleton=1")
        .get()?.dispatch_held === 0 &&
      !db.prepare("SELECT 1 FROM migration_hold LIMIT 1").get(),
  };
}

// A durable mock reservation is the only observable effect. Never send a push.
export function claim(db, device, now, maintenance = false) {
  checkVersion(db, 7);
  db.exec("BEGIN IMMEDIATE");
  try {
    let count = 0;
    if (controls(db, maintenance).scanner) {
      const key = subscription(device);
      count = db
        .prepare(
          `INSERT INTO alert_delivery
 SELECT o.occurrence_id,?,'reserved','synthetic-attempt',?
 FROM alert_occurrence o JOIN task_alert a USING(alert_id)
 JOIN items i ON i.id=a.task_id
 WHERE o.status='pending' AND a.retired=0 AND o.fire_ms<=? AND o.expires_ms>?
 AND COALESCE(json_extract(i.data,'$.done'),0)=0
 AND COALESCE(json_extract(i.data,'$.archived'),0)=0
 AND EXISTS(SELECT 1 FROM devices WHERE endpoint=?)
 AND NOT EXISTS(SELECT 1 FROM alert_delivery d WHERE d.occurrence_id=o.occurrence_id AND d.subscription_key=?)`,
        )
        .run(key, now, now, now, device, key).changes;
    }
    db.exec("COMMIT");
    return count;
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}
