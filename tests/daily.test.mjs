import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeFocus,
  currentWeek,
  localDay,
  readFocus,
} from "../src/client/features/planner/daily.ts";

test("daily focus restores unique picks only for the local calendar day", () => {
  const day = localDay(+new Date(2026, 11, 31, 23, 59));
  const read = () =>
    JSON.stringify({ day, ids: ["b", "a", "a", null, 1, "c", "d"] });
  assert.deepEqual(readFocus(day, read).ids, ["b", "a", "c"]);
  assert.deepEqual(readFocus(localDay(+new Date(2027, 0, 1)), read).ids, []);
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

test("the schedule week runs Monday through Sunday across local year boundaries", () => {
  for (const day of [28, 31, 34]) {
    const week = currentWeek(+new Date(2026, 11, day, 23, 59));
    assert.deepEqual(
      week.map((date) => localDay(+date)),
      [
        "2026-12-28",
        "2026-12-29",
        "2026-12-30",
        "2026-12-31",
        "2027-1-1",
        "2027-1-2",
        "2027-1-3",
      ],
    );
  }
});
