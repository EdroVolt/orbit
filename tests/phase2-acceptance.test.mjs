import test from "node:test";
import assert from "node:assert/strict";
import { Temporal } from "@js-temporal/polyfill";
import {
  defaults,
  dayAt,
  dayStart,
  firstDay,
  formatInstant,
} from "../src/shared/time.ts";
import { briefing } from "../src/shared/brief.ts";
import { week } from "../src/shared/focus.ts";
import { presetZone } from "../src/shared/travel.ts";
import { regular } from "../src/shared/schedule.ts";
import { workSuggestion } from "../src/shared/exceptions.ts";
import {
  scheduleRange,
  scheduleDays,
} from "../src/client/features/planner/schedule.ts";
import { taskDates } from "../src/client/features/planner/taskDates.ts";
import { localDay, readFocus } from "../src/client/features/planner/daily.ts";

test("workspace days agree across filters, schedules, Insights and Focus on all week starts", () => {
  for (const zone of [
    "Africa/Cairo",
    "America/New_York",
    "Pacific/Auckland",
    "Asia/Kathmandu",
    "UTC",
  ]) {
    for (const iso of [
      "2026-04-24",
      "2026-10-29",
      "2026-03-08",
      "2026-11-01",
      "2027-01-01",
      "2028-02-29",
    ]) {
      const date = Temporal.PlainDate.from(iso);
      const now = date.toZonedDateTime({
        timeZone: zone,
        plainTime: "12:00",
      }).epochMilliseconds;
      const start = dayStart(now, zone),
        end = dayStart(now, zone, 1);
      const tasks = [
        start - 1,
        start,
        now,
        end - 1,
        end,
        dayStart(now, zone, 8),
      ].map((ms, id) => ({
        id: String(id),
        kind: "task",
        title: "Fixture",
        due: new Date(ms).toISOString(),
      }));
      const brief = briefing(tasks, [], new Date(now), zone),
        filters = taskDates(brief, now, zone);
      assert.deepEqual(filters.Today, [tasks[2], tasks[3]]);
      assert.deepEqual(filters.Overdue, tasks.slice(0, 2));
      assert.deepEqual(filters["Next 7 days"], [tasks[4]]);
      const pick = () =>
        JSON.stringify({ day: localDay(now, zone), zone, ids: ["2"] });
      assert.deepEqual(readFocus(localDay(end - 1, zone), pick).ids, ["2"]);
      assert.deepEqual(readFocus(localDay(end, zone), pick).ids, []);
      for (let weekStart = 0; weekStart < 7; weekStart++) {
        const time = { ...defaults, zone, weekStart };
        const range = scheduleRange(now, false, time);
        assert.equal(dayAt(range.start, zone).dayOfWeek % 7, weekStart);
        assert.equal(firstDay(now, time).until(dayAt(range.end, zone)).days, 7);
        assert.ok(range.start <= now && now < range.end);
        const done = [range.start - 1, range.start].map((ms) => ({
          kind: "task",
          done: true,
          completedAt: new Date(ms).toISOString(),
        }));
        assert.deepEqual(week(done, [], now, time).done, [done[1]]);
        const groups = scheduleDays(
          [{ kind: "message", source: "Calendar", notes: iso }],
          tasks,
          true,
          range,
        ).groups;
        assert.equal(groups.get(localDay(now, zone))[0].allDay, true);
        assert.ok(
          groups.get(localDay(now, zone)).some((row) => row.item === tasks[3]),
        );
      }
    }
  }
});
test("travel selection preserves exact meetings, explicit Friday deadlines and local Focus", () => {
  const now = Date.parse("2026-12-31T12:00Z");
  const due = "2027-01-01T01:15:00Z";
  const tasks = [{ id: "t", kind: "task", due }];
  const meetings = [
    { id: "m", kind: "message", source: "Calendar", notes: due },
  ];
  const time = { ...defaults, display: "workspace" };
  const focus = JSON.stringify({
    ids: ["t"],
    day: localDay(now, time.zone),
    zone: time.zone,
  });
  const saved = JSON.stringify([tasks, meetings, time]);
  for (const zone of [
    "Pacific/Auckland",
    "America/New_York",
    "Asia/Kathmandu",
  ]) {
    const trip = { zone, endsAt: null, presets: true };
    assert.equal(presetZone({ trip }, now, time.zone), zone);
    const range = scheduleRange(now, true, time);
    const result = scheduleDays(meetings, tasks, true, range);
    const rows = result.groups.get("2027-1-1");
    assert.deepEqual(
      rows.map((r) => r.start),
      [Date.parse(due), Date.parse(due)],
    );
    assert.equal(
      formatInstant(due, time),
      new Date(due).toLocaleString(undefined, {
        timeZone: time.zone,
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
    );
    assert.deepEqual(readFocus(localDay(now, time.zone), () => focus).ids, [
      "t",
    ]);
    assert.equal(
      workSuggestion(now, time, regular, [], false),
      "2027-01-03T09:00",
    );
    assert.equal(JSON.stringify([tasks, meetings, time]), saved);
  }
});
