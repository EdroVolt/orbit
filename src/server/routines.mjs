import { weeklyRows, registerWeekly } from "./weekly.ts";
import { readTravel, expireTravel } from "./travel.ts";
import { routineClock } from "../shared/travel.ts";
import { zoned } from "../shared/time.ts";
import { readExceptions } from "./exceptions.ts";
import { readTime, readSchedule } from "./workspaceTime.ts";
// Recurring tasks, quiet hours, and SQLite snapshots.
import { z } from "zod";
import { quietHoursSchema, routineRuleSchema } from "../shared/contracts.ts";
import { join } from "node:path";
import { backup } from "node:sqlite";
import { readdirSync, unlinkSync, renameSync, rmSync } from "node:fs";
export function quiet({ start, end }, date, zone) {
  const time = zone
    ? zoned(+date, zone).toPlainTime().toString({ smallestUnit: "minute" })
    : date.toTimeString().slice(0, 5);
  return start > end
    ? time >= start || time < end
    : time >= start && time < end;
}
export function snapshots(dir) {
  return readdirSync(dir)
    .filter((n) => /^orbit-auto-\d{4}-\d\d-\d\d\.db$/.test(n))
    .sort()
    .reverse();
}
function diagnostic(action, error) {
  const sqlite = {
    5: "SQLITE_BUSY",
    6: "SQLITE_LOCKED",
    8: "SQLITE_READONLY",
    10: "SQLITE_IOERR",
    13: "SQLITE_FULL",
  };
  if (error?.code === "ERR_SQLITE_ERROR" && Number.isInteger(error.errcode)) {
    console.warn(action, sqlite[error.errcode & 255] ?? "ERR_SQLITE_ERROR");
    return;
  }
  const code = [
    "SQLITE_BUSY",
    "SQLITE_LOCKED",
    "SQLITE_FULL",
    "SQLITE_IOERR",
    "SQLITE_READONLY",
    "EACCES",
    "EPERM",
    "EBUSY",
    "ENOSPC",
    "ENOENT",
    "ERR_SQLITE_ERROR",
  ].includes(error?.code)
    ? error.code
    : "UNKNOWN";
  console.warn(action, code);
}
export function routines(
  api,
  db,
  dir,
  save,
  copy = backup,
  remove = unlinkSync,
) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS preferences(name TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS routines(id TEXT PRIMARY KEY,data TEXT NOT NULL,last TEXT)",
  );
  const read = (name, fallback) =>
    JSON.parse(
      db.prepare("SELECT value FROM preferences WHERE name=?").get(name)
        ?.value ?? "null",
    ) ?? fallback;
  const put = (name, value) =>
    db
      .prepare("INSERT OR REPLACE INTO preferences VALUES(?,?)")
      .run(name, JSON.stringify(value));
  const hours = () => read("quiet", { start: "00:00", end: "00:00" });
  const list = () =>
    db
      .prepare("SELECT * FROM routines")
      .all()
      .flatMap((r) => {
        try {
          const rule = routineRuleSchema.parse(JSON.parse(r.data));
          return [{ ...rule, id: r.id, last: r.last }];
        } catch {
          console.warn(
            "Skipped invalid routine",
            z.string().uuid().safeParse(r.id).success ? r.id : "unknown ID",
          );
          return [];
        }
      });
  let backupError = false,
    retentionError = false,
    pruneAfter = 0;
  function latest() {
    try {
      return backupError ? "Snapshot failed" : snapshots(dir)[0] || "Pending";
    } catch {
      return "Snapshot unavailable";
    }
  }
  registerWeekly(api, db);
  api.get("/plan", (req, res) =>
    res.json({
      time: readTime(db),
      weekly: weeklyRows(db),
      travel: readTravel(db),
      schedule: readSchedule(db),
      exceptions: readExceptions(db),
      hours: hours(),
      rules: list(),
      health: read("health", {}),
      backup: latest(),
      retentionError,
    }),
  );
  api.post("/quiet", (req, res) => {
    const parsed = quietHoursSchema.safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    put("quiet", parsed.data);
    res.json(true);
  });
  api.post("/rules", (req, res) => {
    const parsed = routineRuleSchema.safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    db.prepare("INSERT INTO routines(id,data) VALUES(?,?)").run(
      crypto.randomUUID(),
      JSON.stringify(parsed.data),
    );
    res.json(true);
  });
  api.delete("/rules/:id", (req, res) => {
    db.prepare("DELETE FROM routines WHERE id=?").run(req.params.id);
    res.json(true);
  });
  let writing = false,
    retry = 0;
  async function snapshot(day, now) {
    if (writing || +now < retry) return;
    writing = true;
    const temp = join(dir, "orbit-auto-" + crypto.randomUUID() + ".tmp");
    try {
      if (!snapshots(dir).includes("orbit-auto-" + day + ".db")) {
        await copy(db, temp);
        renameSync(temp, join(dir, "orbit-auto-" + day + ".db"));
      }
      backupError = false;
      if (+now >= pruneAfter) {
        let failure;
        try {
          for (const old of snapshots(dir).slice(7)) {
            try {
              remove(join(dir, old));
            } catch (e) {
              failure ??= e ?? new Error("Removal failed");
            }
          }
        } catch (e) {
          failure = e ?? new Error("Listing failed");
        }
        retentionError = failure !== undefined;
        if (retentionError) {
          diagnostic("Snapshot retention failed", failure);
          pruneAfter = +now + 3600000;
        } else pruneAfter = 0;
      }
    } catch (e) {
      diagnostic("Snapshot failed", e);
      backupError = true;
      retry = +now + 3600000;
      try {
        rmSync(temp, { force: true });
      } catch {
        console.warn("Snapshot cleanup failed");
      }
    } finally {
      writing = false;
    }
  }
  let warnedTravel = false;
  function tick(now = new Date()) {
    expireTravel(db, +now);
    const travel = readTravel(db, +now);
    const snapshotDay = new Date(+now - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
    if (!travel) {
      if (!warnedTravel)
        console.warn(
          "Travel settings invalid. Routines and push paused pending recovery.",
        );
      warnedTravel = true;
      return snapshot(snapshotDay, now);
    }
    warnedTravel = false;
    const { trip } = travel;
    let rules = [];
    try {
      rules = list();
    } catch {
      console.warn("Routine list failed");
    }
    for (const r of rules) {
      const { day, weekday, due } = trip?.routineIds.includes(r.id)
        ? routineClock(+now, r.time, trip.zone)
        : {
            day: snapshotDay,
            weekday: now.getDay(),
            due: new Date(snapshotDay + "T" + r.time),
          };
      if (
        (r.last && r.last >= day) ||
        (r.days === "Monday" && weekday !== 1) ||
        (r.days === "Weekdays" && [0, 6].includes(weekday))
      )
        continue;

      if (due > now) continue;
      try {
        db.exec("BEGIN IMMEDIATE");
        if (
          db
            .prepare(
              "UPDATE routines SET last=? WHERE id=? AND (last IS NULL OR last<?)",
            )
            .run(day, r.id, day).changes
        ) {
          const stamp = now.toISOString();
          save({
            kind: "task",
            id: crypto.randomUUID(),
            title: r.title,
            due: due.toISOString(),
            created: stamp,
            updated: stamp,
            notes: "",
            project: "",
            source: "Routine",
            done: false,
            priority: "Normal",
          });
        }
        db.exec("COMMIT");
      } catch (e) {
        if (db.isTransaction) db.exec("ROLLBACK");
        diagnostic("Recurring task failed, retrying on the next scan", e);
      }
    }
    return snapshot(snapshotDay, now);
  }
  return {
    tick,
    hours,
    isQuiet(now = new Date()) {
      const travel = readTravel(db, +now);
      if (!travel) return true;
      const { trip } = travel;
      return quiet(hours(), now, trip?.quiet ? trip.zone : undefined);
    },
    record(status) {
      const health = read("health", {});
      for (const [name, v] of Object.entries(status)) {
        const checked = new Date().toISOString();
        health[name] = {
          checked,
          success: v.startsWith("Synced") ? checked : health[name]?.success,
        };
      }
      put("health", health);
      return status;
    },
  };
}
