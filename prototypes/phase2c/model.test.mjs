import { test } from "node:test";
import assert from "node:assert/strict";
import {
  day,
  seed,
  fresh,
  group,
  overdue,
  when,
  removeAnchor,
  unfinished,
} from "./model.ts";
test("date-only, missed plans and real deadlines keep distinct meanings", () => {
  const task = { ...fresh(), plan: "2027-01-05", due: day };
  assert.equal(overdue(task), false);
  assert.equal(group(task), "Due today");
  assert.equal(unfinished(task), true);
  assert.equal(group({ ...task, due: "" }), "Unfinished plans");
  assert.equal(group({ ...task, due: day + "T09:00" }), "Overdue");
  assert.equal(
    group({ ...task, due: day + "T09:00", focus: true }),
    "Daily Focus",
  );
  assert.equal(
    group({ ...task, plan: day + "T08:30", due: "" }),
    "Planned today",
  );
});
test("removing deadline preserves independent reminders and can convert dependent snoozes", () => {
  const t = structuredClone(seed[0]);
  t.alerts[1].snooze = "2027-01-07T15:30";
  assert.equal(removeAnchor(t, "due", "", false).alerts.length, 1);
  const kept = removeAnchor(t, "due", "", true);
  assert.deepEqual(
    kept.alerts.map((a) => when(kept, a)),
    ["2027-01-06T11:00", "2027-01-07T15:30", "2027-01-07T16:00"],
  );
  assert.ok(kept.alerts.every((a) => a.anchor === "fixed"));
  assert.equal(t.due, "2027-01-07T16:00");
});
test("only relative reminders move", () => {
  const t = { ...seed[0], due: "2027-01-09T00:30" };
  assert.equal(when(t, t.alerts[1]), "2027-01-08T23:30");
  assert.equal(when(t, t.alerts[0]), day + "T11:00");
});
