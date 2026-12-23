import { test } from "node:test";
import assert from "node:assert/strict";
import { scheduleSchema } from "../src/shared/scheduleSchema.ts";
import {
  nextScheduleName,
  periodIssue,
  scheduleIssue,
  copyHours,
  regular,
} from "../src/shared/schedule.ts";
test("workdays copy split hours without linking days or filling weekends", () => {
  const schedule = structuredClone(regular);
  const t = schedule.templates[0];
  assert.ok(t.days.every((d) => !d.periods.length));
  assert.deepEqual(
    t.days.map((d) => d.working),
    [true, true, true, true, true, false, false],
  );
  assert.deepEqual(schedule.review, {
    day: 4,
    time: null,
    off: "previous",
    vacation: "skip",
  });
  t.days[0].periods = [
    { start: "08:00", end: "12:00" },
    { start: "13:00", end: "16:00" },
  ];
  t.days = copyHours(t.days, 0);
  assert.deepEqual(t.days[4], t.days[0]);
  assert.deepEqual(t.days[5].periods, []);
  t.days[4].periods[1].end = "15:00";
  assert.equal(t.days[0].periods[1].end, "16:00");
  assert.deepEqual(scheduleSchema.parse(schedule), schedule);
});
test("schedule rejects invalid templates, review times and overlapping or reversed hours", () => {
  const bad = (patch) =>
    assert.equal(
      scheduleSchema.safeParse({ ...regular, ...patch }).success,
      false,
    );
  bad({ active: 1 });
  bad({
    templates: [
      ...regular.templates,
      { ...regular.templates[0], name: " regular " },
    ],
  });
  bad({ review: { ...regular.review, time: "24:00" } });
  for (const start of ["", "25:00", "11:30", "17:00", "18:00"]) {
    const t = structuredClone(regular.templates[0]);
    t.days[3].periods = [
      { start: "09:00", end: "12:00" },
      { start, end: "17:00" },
    ];
    bad({ templates: [t] });
  }
});

test("duplication skips occupied schedule numbers after deletion", () => {
  const t = regular.templates[0];
  assert.equal(
    nextScheduleName([t, { ...t, name: " schedule 3 " }]),
    "Schedule 4",
  );
});
test("off-day repair tracks validation without discarding saved hours", () => {
  const schedule = structuredClone(regular);
  const day = schedule.templates[0].days[5];
  day.periods = [{ start: "09:00", end: "12:00" }];
  for (const invalid of [
    { start: "", end: "" },
    { start: "11:00", end: "13:00" },
  ]) {
    day.periods.push(invalid);
    assert.ok(periodIssue(day.periods));
    assert.equal(
      scheduleIssue(schedule),
      "Regular · Friday · " + periodIssue(day.periods),
    );
    day.periods.pop();
    assert.equal(periodIssue(day.periods), "");
    assert.deepEqual(scheduleSchema.parse(schedule).templates[0].days[5], day);
  }
});

test("invalid draft hours cannot overwrite other working days", () => {
  const days = structuredClone(regular.templates[0].days);
  days[1].periods = [{ start: "10:00", end: "13:00" }];
  for (const start of ["", "12:00:00", "24:00", "14:00"]) {
    days[0].periods = [{ start, end: "13:00" }];
    assert.equal(copyHours(days, 0), days);
    assert.equal(days[1].periods[0].start, "10:00");
  }
});
