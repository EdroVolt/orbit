import test from "node:test";
import assert from "node:assert/strict";
import { briefing } from "../src/shared/brief.ts";
import { taskDates } from "../src/client/features/planner/taskDates.ts";

test("epoch is a deadline, not a missing date", () => {
  const task = { kind: "task", due: new Date(0).toISOString() };
  const now = new Date(1000);
  const views = taskDates(briefing([task], [], now), +now);
  assert.deepEqual(views.Overdue, [task]);
  assert.deepEqual(views["No date"], []);
});

test("open task filters follow local deadlines and exclude completed work", () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  for (const day of [
    new Date(2026, 11, 31, 12),
    new Date(2026, 2, 6, 12),
    new Date(2026, 9, 30, 12),
  ]) {
    const at = (days, hour = 0) =>
      new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate() + days,
        hour,
      ).toISOString();
    const tasks = [
      at(0, 11),
      at(0, 12),
      at(1),
      at(7, 23),
      at(8),
      undefined,
      "invalid",
    ].map((due, id) => ({ id, kind: "task", due }));
    const items = [
      ...tasks,
      { ...tasks[2], done: true },
      { ...tasks[2], kind: "decision" },
    ];
    const views = taskDates(briefing(items, [], day, zone), +day, zone);
    assert.equal(views["All open"].length, 7);
    assert.deepEqual(views.Overdue, [tasks[0]]);
    assert.deepEqual(views.Today, [tasks[1]]);
    assert.deepEqual(views["Next 7 days"], [tasks[2], tasks[3]]);
    assert.deepEqual(views["No date"], tasks.slice(5));
    const midnight = new Date(at(1));
    assert.deepEqual(
      taskDates(briefing(items, [], midnight, zone), +midnight, zone).Today,
      [tasks[2]],
    );
  }
});
