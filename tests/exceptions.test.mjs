import { test } from "node:test";
import assert from "node:assert/strict";
import { Temporal } from "@js-temporal/polyfill";
import {
  orderedExceptions,
  resolveDay,
  exceptionIssue,
  workSuggestion,
} from "../src/shared/exceptions.ts";
import { regular } from "../src/shared/schedule.ts";
import { defaults } from "../src/shared/time.ts";
const start = "2027-01-03",
  end = "2027-01-07";
const holiday = {
  kind: "holiday",
  id: "a",
  name: "Closure",
  start,
  end: start,
};
const day = { working: true, periods: [{ start: "10:15", end: "13:00" }] };
const temp = {
  kind: "temporary",
  id: "b",
  name: "Short week",
  start,
  end,
  template: { name: "Short", days: Array(7).fill(day) },
};
const override = {
  kind: "override",
  id: "c",
  name: "Special",
  start,
  end: start,
  day,
};
test("date override wins over vacation, holiday and temporary periods, restoring the regular week after expiry", () => {
  const vacation = { ...holiday, id: "d", kind: "vacation", name: "Away" };
  const check = (date, ...items) =>
    resolveDay(Temporal.PlainDate.from(date), regular, items).source;
  assert.equal(check(start, temp, vacation, holiday, override), "Special");
  assert.equal(check(start, temp, holiday, vacation), "Away");
  assert.equal(check(start, temp, holiday), "Closure");
  assert.equal(check(end, temp), "Short week");
  assert.equal(check("2027-01-08", temp), "Regular");
  assert.equal(check("2027-01-02", temp), "Regular");
});
test("reject conflicting intervals, duplicate overrides, malformed dates and reversed periods", () => {
  assert.match(
    exceptionIssue({ ...temp, id: "z", start: end }, [temp]),
    /overlap/,
  );
  assert.equal(exceptionIssue(temp, [temp]), "");
  assert.ok(exceptionIssue({ ...override, id: "e" }, [override]));
  assert.ok(exceptionIssue({ ...holiday, start: "2026-02-29" }, []));
  assert.ok(
    exceptionIssue(
      {
        ...override,
        day: { working: true, periods: [{ start: "13:00", end: "11:00" }] },
      },
      [],
    ),
  );
});
test("Thursday work suggestions skip closures, honor Saturday overrides and stay inside next week", () => {
  const now = Date.parse("2026-12-31T12:00Z");
  const suggest = (items, week = false, time = defaults) =>
    workSuggestion(now, time, regular, items, week);
  assert.equal(suggest([]), "2027-01-03T09:00");
  assert.equal(suggest([holiday, temp]), "2027-01-04T10:15");
  assert.equal(
    suggest([temp], true, { ...defaults, weekStart: 1 }),
    "2027-01-04T10:15",
  );
  const extra = { ...override, start: "2027-01-02", end: "2027-01-02" };
  assert.equal(suggest([extra]), "2027-01-02T10:15");
  assert.equal(suggest([extra], true), "2027-01-03T09:00");
  assert.equal(suggest([{ ...holiday, end }], true), null);
  assert.equal(suggest([{ ...holiday, end: "2030-01-01" }]), null);
});

test("preview and saved closures select the earliest matching source", () => {
  const earlier = {
    ...holiday,
    id: "early",
    start: "2027-01-02",
    name: "Earlier",
  };
  const items = [holiday, earlier];
  assert.equal(
    resolveDay(
      Temporal.PlainDate.from(start),
      regular,
      orderedExceptions(items),
    ).source,
    "Earlier",
  );
  assert.equal(items[0], holiday);
});
