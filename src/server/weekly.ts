import type { DatabaseSync } from "node:sqlite";
import type { Router } from "express";
import { Temporal } from "@js-temporal/polyfill";
import { z } from "zod";
import { readTime, readSchedule, weeklyEnabledAt } from "./workspaceTime.ts";
import { readExceptions } from "./exceptions.ts";
import { firstDay, localChoices } from "../shared/time.ts";
import { reviewTime, type WeeklyRow } from "../shared/weekly.ts";

import { maxPostpone, type Ledger } from "./weeklyStorage.ts";
import { readLedger, saveLedger } from "./reviewLedger.ts";
function read(db: DatabaseSync) {
  return readLedger(db, readSchedule(db).review.day, readTime(db).weekStart);
}

function write(db: DatabaseSync, state: Ledger, now: number) {
  for (const [key, value] of Object.entries(state)) {
    if (
      Date.parse(key) < now - 90 * 86400000 &&
      (value.postponed ?? 0) < now - 86400000
    )
      delete state[key];
  }
  saveLedger(db, state);
}
export function weeklyRows(db: DatabaseSync, now = Date.now()): WeeklyRow[] {
  const schedule = readSchedule(db);
  if (!schedule.review.enabled) return [];
  const exceptions = readExceptions(db);
  if (!exceptions) return [];
  const time = readTime(db),
    current = firstDay(now, time),
    items = exceptions.items;
  const ledger = readLedger(db, schedule.review.day, time.weekStart);
  if (!ledger) return [];
  const weeks = new Set([
    current.toString(),
    current.subtract({ days: 7 }).toString(),
    current.add({ days: 7 }).toString(),
  ]);
  for (const [key, value] of Object.entries(ledger))
    if (value.postponed && !value.completed && value.postponed > now - 86400000)
      weeks.add(key);
  return Array.from(weeks).flatMap((week) => {
    const start = Temporal.PlainDate.from(week);
    const state = ledger[week] ?? { revision: 0 };
    const { due, reason } = state.postponed
      ? { due: state.postponed, reason: "Postponed" }
      : reviewTime(start, time, schedule, items);
    const isCurrent = start.equals(current);
    if (
      !isCurrent &&
      (state.completed ||
        !due ||
        due < now - 86400000 ||
        (due >=
          current.add({ days: 7 }).toZonedDateTime(time.zone)
            .epochMilliseconds &&
          !state.postponed))
    )
      return [];
    return [
      {
        week,
        end: start.add({ days: 6 }).toString(),
        due,
        reason,
        completed: !!state.completed,
        sent: !!state.sent,
        revision: state.revision,
        current: isCurrent,
        zone: time.zone,
      },
    ];
  });
}
const action = z.strictObject({
  week: z.iso.date(),
  revision: z.number().int().nonnegative(),
  zone: z.string(),
  expectedDue: z.number().nullable(),
  postpone: z.iso.datetime({ local: true, precision: -1 }).nullable(),
  offset: z.string().optional(),
});
export function registerWeekly(api: Router, db: DatabaseSync) {
  api.post("/weekly-review", (req, res) => {
    const parsed = action.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).send("Check the review date and time.");
    const { week, revision, zone, expectedDue, postpone, offset } = parsed.data;
    db.exec("BEGIN IMMEDIATE");
    try {
      const state = read(db);
      if (!state || !readExceptions(db))
        return res.status(503).send("Weekly reviews need recovery.");
      const now = Date.now(),
        row = weeklyRows(db, now).find((r) => r.week === week);
      if (
        !row ||
        row.completed ||
        row.revision !== revision ||
        row.zone !== zone ||
        row.due !== expectedDue
      )
        return res.status(409).send("Review changed. Reload and try again.");

      if (postpone) {
        if (row.due === null)
          return res.status(400).send("Skipped reviews cannot be postponed.");
        if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(postpone))
          return res.status(400).send("Enter workspace time.");
        const choices = localChoices(postpone, zone);
        const target = choices.options.find((o) => o.offset === offset);
        if (
          choices.gap ||
          !target ||
          target.epochMilliseconds > maxPostpone ||
          target.epochMilliseconds <= Math.max(now, row.due ?? 0)
        )
          return res.status(400).send("Choose a later, valid workspace time.");
        state[week] = {
          revision: revision + 1,
          postponed: target.epochMilliseconds,
        };
      } else state[week] = { revision: revision + 1, completed: true };
      write(db, state, now);
      db.exec("COMMIT");
      return res.json(true);
    } finally {
      if (db.isTransaction) db.exec("ROLLBACK");
    }
  });
}

// Reserve before awaiting the provider. Other scans and devices see the same claim.
export function claimWeekly(db: DatabaseSync, now: number) {
  if (
    !db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='preferences'",
      )
      .get()
  )
    return;
  db.exec("BEGIN IMMEDIATE");
  try {
    const since = weeklyEnabledAt(db);
    if (!since) return;
    const rows = weeklyRows(db, now).filter(
      (r) =>
        !r.sent &&
        !r.completed &&
        r.due !== null &&
        r.due >= since &&
        r.due <= now &&
        now - r.due < 3600000,
    );
    if (!rows.length) return;
    const ledger = read(db);
    if (!ledger) return;
    const claim = crypto.randomUUID();
    for (const row of rows)
      ledger[row.week] = {
        ...ledger[row.week],
        revision: row.revision,
        claim,
        sent: true,
      };
    write(db, ledger, now);
    db.exec("COMMIT");
    return rows.map((row) => ({ ...row, claim }));
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
  }
}
export function releaseWeekly(
  db: DatabaseSync,
  rows: (WeeklyRow & { claim: string })[],
  now: number,
) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const ledger = read(db);
    if (!ledger) return;
    const claims = new Set(rows.map((row) => row.claim));
    for (const entry of Object.values(ledger)) {
      if (entry.sent && entry.claim && claims.has(entry.claim)) {
        entry.sent = false;
        delete entry.claim;
      }
    }
    write(db, ledger, now);
    db.exec("COMMIT");
  } finally {
    if (db.isTransaction) db.exec("ROLLBACK");
  }
}
