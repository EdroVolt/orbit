import { weeklyRows, claimWeekly } from "../src/server/weekly.ts";
import { readTravel } from "../src/server/travel.ts";
import { readExceptions } from "../src/server/exceptions.ts";
import { regular } from "../src/shared/schedule.ts";
import { readSchedule } from "../src/server/workspaceTime.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { restore } from "../src/cli/restore.mjs";
import { readTime } from "../src/server/workspaceTime.ts";
import { migrate } from "../src/server/db/migrations.mjs";
import { privacyReady, restrict } from "../src/server/privacy.ts";
import { dayAt, dayStart, localChoices, defaults } from "../src/shared/time.ts";
import { week } from "../src/shared/focus.ts";
import {
  scheduleRange,
  scheduleDays,
} from "../src/client/features/planner/schedule.ts";
import { reminderPreset } from "../src/client/lib/ui.ts";

test("travelling devices share the workspace day, week, briefing and tomorrow", () => {
  for (const TZ of ["Africa/Cairo", "America/New_York", "Pacific/Auckland"]) {
    const r = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
 import {localDay} from "./src/client/features/planner/daily.ts";
 import {briefing} from "./src/shared/brief.ts";
 import {defaults,formatInstant} from "./src/shared/time.ts";
 import {reminderPreset} from "./src/client/lib/ui.ts";
 const now=new Date("2026-12-23T22:30Z");
 const due="2026-12-24T07:00Z";
 console.log(JSON.stringify([localDay(+now),briefing([{kind:"task",due}],[],now).dueToday.length,reminderPreset("tomorrow",now,defaults.zone),formatInstant(due,defaults).includes("Cairo"),formatInstant(due,{...defaults,secondary:false}).includes("Cairo")]));
 `,
      ],
      { encoding: "utf8", env: { TZ, SystemRoot: process.env.SystemRoot } },
    );
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), [
      "2026-12-24",
      1,
      "2026-12-25T07:00:00.000Z",
      TZ !== "Africa/Cairo",
      false,
    ]);
  }
});
test("calendar arithmetic handles leap days and Cairo gaps and overlaps", () => {
  const zone = defaults.zone;
  const leap = Date.parse("2028-02-28T23:00Z");
  assert.equal(dayAt(leap, zone).toString(), "2028-02-29");
  assert.equal(dayAt(dayStart(leap, zone, 1), zone).toString(), "2028-03-01");
  for (const [date, hours] of [
    ["2026-04-24", 23],
    ["2026-10-29", 25],
  ]) {
    const now = Date.parse(date + "T12:00Z");
    assert.equal(dayStart(now, zone, 1) - dayStart(now, zone), hours * 3600000);
    assert.equal(
      Date.parse(
        reminderPreset("hour", new Date(dayStart(now, zone) - 900000), zone),
      ),
      dayStart(now, zone) + 2700000,
    );
  }
  const gap = localChoices("2026-04-24T00:30", zone);
  assert.equal(gap.gap, true);
  assert.equal(gap.options[0].hour, 1);
  const repeated = localChoices("2026-10-29T23:30", zone);
  assert.deepEqual(
    repeated.options.map((i) => i.offset),
    ["+03:00", "+02:00"],
  );
});
test("Sunday boundaries agree across Insights and Schedule, all-day dates stay fixed", () => {
  const now = Date.parse("2027-01-02T21:59Z");
  const range = scheduleRange(now, false);
  assert.equal(new Date(range.start).toISOString(), "2026-12-26T22:00:00.000Z");
  assert.equal(new Date(range.end).toISOString(), "2027-01-02T22:00:00.000Z");
  const tasks = [range.start - 1, range.start, now, range.end].map((ms) => ({
    kind: "task",
    done: true,
    completedAt: new Date(ms).toISOString(),
  }));
  assert.deepEqual(week(tasks, [], now, defaults).done, [tasks[2], tasks[1]]);
  const events = ["2026-12-27", "2027-01-02", "2027-01-03"].map((notes) => ({
    kind: "message",
    source: "Calendar",
    notes,
  }));
  assert.deepEqual(
    [...scheduleDays(events, [], true, range).groups.keys()],
    ["2026-12-27", "2027-1-2"],
  );
});
test("legacy preference upgrade and restore preserve timestamps, routines, deliveries and privacy", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-time-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = new DatabaseSync(":memory:");
  migrate(db);
  db.exec(`CREATE TABLE preferences(name TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE routines(id TEXT PRIMARY KEY,data TEXT,last TEXT);
 INSERT INTO routines VALUES('one','{"days":"Weekdays"}','yesterday');
 CREATE TABLE reminders(endpoint TEXT,tag TEXT);
 INSERT INTO reminders VALUES('demo','delivered');
 INSERT INTO items VALUES('one','{"id":"one","kind":"task","due":"2026-12-24T07:00:00Z"}');`);
  restrict(db, "one");
  assert.deepEqual(readTime(db), defaults);
  const next = { ...defaults, zone: "Asia/Tokyo", revision: 1 };
  db.prepare("INSERT INTO preferences VALUES('workspaceTime',?)").run(
    JSON.stringify(next),
  );
  assert.deepEqual(readExceptions(db), { revision: 0, items: [] });
  const exceptions = {
    revision: 1,
    items: [
      {
        kind: "holiday",
        id: crypto.randomUUID(),
        name: "Closure",
        start: "2027-01-03",
        end: "2027-01-03",
      },
    ],
  };
  db.prepare("INSERT INTO preferences VALUES('scheduleExceptions',?)").run(
    JSON.stringify(exceptions),
  );
  assert.deepEqual(readSchedule(db), regular);
  const savedSchedule = structuredClone(regular);
  savedSchedule.templates[0].days[0].periods.push({
    start: "08:00",
    end: "11:00",
  });
  savedSchedule.revision = 3;
  savedSchedule.review.time = "15:00";
  assert.deepEqual(weeklyRows(db), []);
  db.prepare("INSERT INTO preferences VALUES('workingSchedule',?)").run(
    JSON.stringify(savedSchedule),
  );
  const travel = {
    revision: 1,
    trip: {
      home: defaults.zone,
      zone: "Europe/London",
      routineIds: [],
      presets: true,
      quiet: false,
      returnDate: null,
      endsAt: null,
    },
  };
  db.prepare("INSERT INTO preferences VALUES('travelMode',?)").run(
    JSON.stringify(travel),
  );
  const scanTime = Date.parse("2027-01-07T06:00Z");
  db.prepare("INSERT INTO preferences VALUES('weeklyEnabledAt',?)").run(
    String(scanTime - 3600000),
  );
  assert.equal(claimWeekly(db, scanTime)?.length, 1);
  const history = JSON.stringify({
    previous: {
      ...exceptions.items[0],
      kind: "override",
      day: savedSchedule.templates[0].days[0],
    },
    replacedAt: "2027-01-04T00:00:00Z",
  });
  db.prepare(
    "INSERT INTO preferences VALUES('scheduleExceptionHistory.1',?)",
  ).run(history);
  const file = join(dir, "snapshot.db");
  await backup(db, file);
  const dest = join(dir, "restored");
  restore(file, dest);
  const recovered = new DatabaseSync(join(dest, "orbit.db"), {
    readOnly: true,
  });
  try {
    assert.deepEqual(readTime(recovered), next);
    assert.deepEqual(readTravel(recovered), travel);
    assert.deepEqual(readSchedule(recovered), {
      ...savedSchedule,
      review: { ...savedSchedule.review, enabled: true },
    });
    assert.equal(weeklyRows(recovered, scanTime)[0].sent, true);
    assert.deepEqual(readExceptions(recovered), exceptions);
    assert.equal(
      recovered
        .prepare(
          "SELECT value FROM preferences WHERE name='scheduleExceptionHistory.1'",
        )
        .get().value,
      history,
    );
    assert.equal(privacyReady(recovered), false);
    for (const table of ["items", "routines", "reminders", "item_privacy"])
      assert.deepEqual(
        recovered.prepare("SELECT * FROM " + table).all(),
        db.prepare("SELECT * FROM " + table).all(),
      );
  } finally {
    db.close();
    recovered.close();
  }
});
