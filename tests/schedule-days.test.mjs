import assert from "node:assert/strict";
import test from "node:test";
import {
  scheduleDays,
  scheduleRange,
} from "../src/client/features/planner/schedule.ts";
const event = (notes) => ({ kind: "message", source: "Calendar", notes });
test("schedule groups all-day dates locally and preserves due task ordering across midnight", () => {
  const a = event("2026-12-31");
  const b = event(new Date("2027-01-01T01:00+02:00").toISOString());
  const t = {
    kind: "task",
    due: new Date("2026-12-31T23:00+02:00").toISOString(),
  };
  const { groups, count } = scheduleDays(
    [b, a, event("bad"), { ...b, status: "cancelled" }],
    [t],
    false,
  );
  assert.equal(count, 3);
  assert.equal(
    scheduleDays(
      [a, b, event("bad"), { ...b, status: "cancelled" }],
      [t],
      false,
    ).meetingCount,
    2,
  );
  assert.deepEqual([...groups.keys()], ["2026-12-31", "2027-1-1"]);
  const rows = [...groups.values()].flat();
  assert.deepEqual(
    rows.map((r) => r.item),
    [a, t, b],
  );
  assert.equal(rows[0].allDay, true);
});
test("a compact agenda exposes the full count and expansion preserves every deadline without calendar access", () => {
  const tasks = Array.from({ length: 8 }, (_, i) => ({
    kind: "task",
    due: new Date(2026, 1, 1, i).toISOString(),
  }));
  const reversed = [...tasks].reverse();
  const compact = scheduleDays([], reversed, false);
  assert.equal(compact.count, 8);
  assert.deepEqual(
    [...compact.groups.values()].flat().map((r) => r.item),
    tasks.slice(0, 6),
  );
  assert.deepEqual(
    [...scheduleDays([], reversed, true).groups.values()]
      .flat()
      .map((r) => r.item),
    tasks,
  );
  assert.equal(scheduleDays([], [], false).count, 0);
});

test("agenda includes later-week deadlines and switches to a rolling week without leaking Monday into Sunday", () => {
  const now = +new Date(2026, 11, 31, 12);
  const sunday = {
    kind: "task",
    due: new Date(2027, 0, 3, 23, 59).toISOString(),
  };
  const monday = event("2027-01-04");
  const week = scheduleRange(now, false, {
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    weekStart: 1,
  });
  const rolling = scheduleRange(now, true, {
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    weekStart: 1,
  });
  assert.equal(week.dates[0].getDay(), 1);
  assert.equal(rolling.dates[0].getDate(), 31);
  assert.equal(scheduleDays([monday], [sunday], true, week).count, 1);
  assert.equal(scheduleDays([monday], [sunday], true, rolling).count, 2);
  assert.equal(
    scheduleDays([event("2026-12-27"), event("2026-12-28")], [], true, week)
      .count,
    1,
  );
});

test("schedule excludes archived and completed deadlines", () => {
  const task = { kind: "task", due: "2027-01-02T09:00:00Z" };
  assert.equal(
    scheduleDays(
      [],
      [task, { ...task, archived: true }, { ...task, done: true }],
      true,
    ).count,
    1,
  );
});
