import { z } from "zod";
import { join } from "node:path";
import { backup } from "node:sqlite";
import { readdirSync, unlinkSync, renameSync, rmSync } from "node:fs";
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const routine = z.object({
  title: z.string().trim().min(1).max(200),
  time: clock,
  days: z.enum(["Daily", "Weekdays", "Monday"]),
});
export function quiet({ start, end }, date) {
  const time = date.toTimeString().slice(0, 5);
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
export function routines(api, db, dir, save, copy = backup) {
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
      .map((r) => ({ ...JSON.parse(r.data), id: r.id, last: r.last }));
  let backupError = false;
  function latest() {
    try {
      return backupError ? "Snapshot failed" : snapshots(dir)[0] || "Pending";
    } catch {
      return "Snapshot unavailable";
    }
  }
  api.get("/plan", (req, res) =>
    res.json({
      hours: hours(),
      rules: list(),
      health: read("health", {}),
      backup: latest(),
    }),
  );
  api.post("/quiet", (req, res) => {
    const parsed = z.object({ start: clock, end: clock }).safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    put("quiet", parsed.data);
    res.json(true);
  });
  api.post("/rules", (req, res) => {
    const parsed = routine.safeParse(req.body);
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
      for (const old of snapshots(dir).slice(7)) unlinkSync(join(dir, old));
      backupError = false;
    } catch {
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
  function tick(now = new Date()) {
    const day = new Date(+now - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
    let rules = [];
    try {
      rules = list();
    } catch {
      console.warn("Routine list failed");
    }
    for (const r of rules) {
      if (
        (r.last && r.last >= day) ||
        (r.days === "Monday" && now.getDay() !== 1) ||
        (r.days === "Weekdays" && [0, 6].includes(now.getDay()))
      )
        continue;
      const due = new Date(day + "T" + r.time);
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
      } catch {
        if (db.isTransaction) db.exec("ROLLBACK");
        console.warn("Recurring task failed, retrying on the next scan");
      }
    }
    return snapshot(day, now);
  }
  return {
    tick,
    hours,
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
