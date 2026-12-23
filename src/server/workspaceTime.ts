import { readLedger, saveLedger } from "./reviewLedger.ts";
import { registerTravel } from "./travel.ts";
import { registerExceptions } from "./exceptions.ts";
import { scheduleSchema } from "../shared/scheduleSchema.ts";
import { regular } from "../shared/schedule.ts";
import type { DatabaseSync } from "node:sqlite";
import type { Router } from "express";
import { z } from "zod";
import { defaults } from "../shared/time.ts";

const zones = new Set(["UTC", ...Intl.supportedValuesOf("timeZone")]);
const settings = z.strictObject({
  zone: z.string().refine((value) => zones.has(value)),
  display: z.enum(["device", "workspace"]),
  secondary: z.boolean(),
  weekStart: z.number().int().min(0).max(6),
  revision: z.number().int().nonnegative(),
});
export function readTime(db: DatabaseSync) {
  const row = db
    .prepare("SELECT value FROM preferences WHERE name='workspaceTime'")
    .get();
  return row ? settings.parse(JSON.parse(String(row.value))) : defaults;
}

export function weeklyEnabledAt(db: DatabaseSync) {
  return Number(
    db
      .prepare("SELECT value FROM preferences WHERE name='weeklyEnabledAt'")
      .get()?.value ?? 0,
  );
}
export function readSchedule(db: DatabaseSync) {
  const row = db
    .prepare("SELECT value FROM preferences WHERE name='workingSchedule'")
    .get();
  if (!row) return regular;
  const schedule = scheduleSchema.parse(JSON.parse(String(row.value)));
  if (weeklyEnabledAt(db) && schedule.review.time)
    schedule.review.enabled = true;
  return schedule;
}

export function registerTime(api: Router, db: DatabaseSync) {
  registerExceptions(api, db);
  registerTravel(api, db, () => readTime(db).zone);
  api.post("/working-schedule", (req, res) => {
    const parsed = scheduleSchema.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).send("Invalid working schedule.");
    db.exec("BEGIN IMMEDIATE");
    try {
      const current = readSchedule(db);
      if (parsed.data.revision !== current.revision)
        return res
          .status(409)
          .send(
            "Schedule changed elsewhere. Load the latest schedule before saving.",
          );
      const { enabled, ...review } = parsed.data.review;
      if (current.review.enabled && enabled === undefined)
        return res
          .status(409)
          .send("Reload your schedule before editing reminders.");
      if (enabled && !current.review.enabled)
        db.prepare(
          "INSERT OR REPLACE INTO preferences(name,value) VALUES('weeklyEnabledAt',?)",
        ).run(String(Date.now()));
      if (!enabled)
        db.prepare(
          "DELETE FROM preferences WHERE name='weeklyEnabledAt'",
        ).run();
      const next = { ...parsed.data, review, revision: current.revision + 1 };
      db.prepare(
        "INSERT OR REPLACE INTO preferences(name,value) VALUES('workingSchedule',?)",
      ).run(JSON.stringify(next));
      db.exec("COMMIT");
      return res.json({ ...next, review: parsed.data.review });
    } finally {
      if (db.isTransaction) db.exec("ROLLBACK");
    }
  });
  api.post("/workspace-time", (req, res) => {
    const parsed = settings
      .extend({ confirmZone: z.string().optional() })
      .safeParse(req.body);
    if (!parsed.success)
      return res.status(400).send("Invalid workspace time settings.");
    const { confirmZone, ...input } = parsed.data;
    db.exec("BEGIN IMMEDIATE");
    try {
      const current = readTime(db);
      if (current.revision !== input.revision)
        return res
          .status(409)
          .send(
            "Settings changed elsewhere. Reload the latest settings before saving.",
          );
      if (input.zone !== current.zone && confirmZone !== input.zone)
        return res.status(409).send("Preview the new time zone before saving.");
      if (input.weekStart !== current.weekStart) {
        const ledger = readLedger(
          db,
          readSchedule(db).review.day,
          input.weekStart,
        );
        if (!ledger)
          return res.status(503).send("Weekly reviews need recovery.");
        if (Object.keys(ledger).length) saveLedger(db, ledger);
      }
      const next = { ...input, revision: current.revision + 1 };
      db.prepare(
        "INSERT OR REPLACE INTO preferences(name,value) VALUES('workspaceTime',?)",
      ).run(JSON.stringify(next));
      db.exec("COMMIT");
      return res.json(next);
    } finally {
      if (db.isTransaction) db.exec("ROLLBACK");
    }
  });
}
