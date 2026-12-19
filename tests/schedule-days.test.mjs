import assert from "node:assert/strict";
import test from "node:test";
import { scheduleDays } from "../src/client/features/planner/schedule.ts";
const event = (notes) => ({ kind: "message", source: "Calendar", notes });
test("schedule groups all-day dates locally and preserves due task ordering across midnight", () => {
  const a = event("2026-12-31");
  const b = event(new Date(2027, 0, 1, 1).toISOString());
  const t = { kind: "task", due: new Date(2026, 11, 31, 23).toISOString() };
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
