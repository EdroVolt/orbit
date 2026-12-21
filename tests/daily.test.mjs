import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeFocus,
  focusDayAfterChange,
  currentWeek,
  localDay,
  readFocus,
} from "../src/client/features/planner/daily.ts";

test("daily focus restores unique picks only for the workspace calendar day", () => {
  const day = localDay(Date.parse("2026-12-31T23:59+02:00"));
  const read = () =>
    JSON.stringify({ day, ids: ["b", "a", "a", null, 1, "c", "d"] });
  assert.deepEqual(readFocus(day, read).ids, ["b", "a", "c"]);
  assert.deepEqual(
    readFocus(localDay(Date.parse("2027-01-01T00:00+02:00")), read).ids,
    [],
  );
  assert.equal(
    readFocus(day, () => {
      throw Error();
    }).temporary,
    true,
  );
  assert.deepEqual(readFocus(day, () => "{").ids, []);
});
test("only active tasks appear in pick order without touching deadlines", () => {
  const a = Object.freeze({ kind: "task", id: "a", due: "2026-01-01" });
  const b = Object.freeze({ ...a, id: "b", due: "2026-02-02" });
  const items = [
    a,
    b,
    { ...a, id: "c", done: true },
    { ...a, id: "d", archived: true },
    { ...a, id: "e", kind: "decision" },
  ];
  assert.deepEqual(activeFocus(["b", "a", "c", "d", "e", "missing"], items), [
    b,
    a,
  ]);
});

test("the schedule week runs Sunday through Saturday across workspace year boundaries", () => {
  for (const day of [27, 31, 33]) {
    const week = currentWeek(Date.UTC(2026, 11, day, 21, 59));
    assert.deepEqual(
      week.map((date) => localDay(+date)),
      [
        "2026-12-27",
        "2026-12-28",
        "2026-12-29",
        "2026-12-30",
        "2026-12-31",
        "2027-1-1",
        "2027-1-2",
      ],
    );
  }
});
test("zone changes carry active focus across midnight without reviving stale picks", () => {
  const now = Date.parse("2026-12-31T23:00Z");
  const move = (old) =>
    focusDayAfterChange(old, "America/New_York", now, "Africa/Cairo");
  assert.equal(move({ day: "2027-1-1" }), "2026-12-31");
  assert.equal(
    move({ day: "2027-1-1", zone: "Pacific/Auckland" }),
    "2026-12-31",
  );
  assert.equal(move({ day: "2026-12-31", zone: "Africa/Cairo" }), null);
});
