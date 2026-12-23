import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { Temporal } from "@js-temporal/polyfill";
import { registerTime } from "../src/server/workspaceTime.ts";
import { defaults } from "../src/shared/time.ts";
import { regular } from "../src/shared/schedule.ts";
import { reviewTime } from "../src/shared/weekly.ts";
import {
  registerWeekly,
  claimWeekly,
  releaseWeekly,
  weeklyRows,
} from "../src/server/weekly.ts";
import { setupPush } from "../src/server/push.mjs";

const start = Temporal.PlainDate.from("2027-01-03");
const schedule = { ...regular, review: { ...regular.review, time: "15:00" } };
const enabled = { ...schedule, review: { ...schedule.review, enabled: true } };
const holiday = {
  id: crypto.randomUUID(),
  kind: "holiday",
  name: "Closure",
  start: "2027-01-07",
  end: "2027-01-07",
};
const vacation = {
  ...holiday,
  kind: "vacation",
  start: "2027-01-03",
  end: "2027-01-09",
};
const due = Date.parse("2027-01-07T13:00Z");
test("weekly review defaults off, respects overrides and keeps seven-day reports", () => {
  assert.equal(reviewTime(start, defaults, schedule, []).due, null);
  const resolve = (items, patch = {}) =>
    reviewTime(
      start,
      defaults,
      { ...enabled, review: { ...enabled.review, ...patch } },
      items,
    ).due;
  assert.equal(resolve([]), due);
  assert.equal(resolve([holiday]), due - 86400000);
  assert.equal(
    resolve([{ ...holiday, start: "2027-01-06" }]),
    due - 2 * 86400000,
  );
  assert.equal(resolve([holiday], { off: "next" }), due + 3 * 86400000);
  assert.equal(resolve([holiday], { off: "keep" }), due);
  assert.equal(resolve([holiday], { off: "skip" }), null);
  assert.equal(resolve([vacation]), null);
  assert.equal(resolve([vacation], { vacation: "return" }), due + 3 * 86400000);
  assert.equal(
    resolve([
      vacation,
      { ...holiday, kind: "override", day: { working: true, periods: [] } },
    ]),
    due,
  );
});
test("weekly wall times use workspace gaps and first repeated hour", () => {
  const sunday = {
    ...enabled,
    review: { ...enabled.review, day: 0, time: "02:30" },
  };
  const ny = { ...defaults, zone: "America/New_York" };
  assert.equal(
    reviewTime(Temporal.PlainDate.from("2026-03-08"), ny, sunday, []).due,
    Date.parse("2026-03-08T07:30Z"),
  );
  sunday.review.time = "01:30";
  assert.equal(
    reviewTime(Temporal.PlainDate.from("2026-11-01"), ny, sunday, []).due,
    Date.parse("2026-11-01T05:30Z"),
  );
});
function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(
    "CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT); CREATE TABLE preferences(name TEXT PRIMARY KEY,value TEXT NOT NULL)",
  );
  const put = (key, value) =>
    db
      .prepare("INSERT OR REPLACE INTO preferences VALUES(?,?)")
      .run(key, JSON.stringify(value));
  put("workingSchedule", schedule);
  put("weeklyEnabledAt", due - 86400000);
  put("travelMode", {
    revision: 1,
    trip: {
      zone: "America/New_York",
      home: defaults.zone,
      returnDate: null,
      quiet: false,
      routineIds: [],
      endsAt: null,
      presets: true,
    },
  });
  return { db, put };
}
test("vacation carryover, expiry, completion, late opt-in and stale release respect the original week", (t) => {
  const { db, put } = fixture(t);
  put("scheduleExceptions", { revision: 1, items: [vacation] });
  put("workingSchedule", {
    ...schedule,
    review: { ...schedule.review, vacation: "return" },
  });
  const later = due + 3 * 86400000;
  const prev = weeklyRows(db, later).find((r) => !r.current);
  assert.equal(prev.week, "2027-01-03");
  assert.equal(prev.end, "2027-01-09");
  assert.equal(prev.due, later);
  assert.equal(claimWeekly(db, later - 1), undefined);
  assert.equal(claimWeekly(db, later + 3600000), undefined);
  put("weeklyEnabledAt", later + 1);
  assert.equal(claimWeekly(db, later + 5), undefined);
  put("weeklyEnabledAt", due - 1);
  const claim = claimWeekly(db, later);
  assert.equal(claim.length, 1);
  put("weeklyReviews", { [prev.week]: { revision: 2, completed: true } });
  releaseWeekly(db, claim, later);
  assert.equal(claimWeekly(db, later), undefined);
  put("weeklyReviews", {
    [prev.week]: { revision: 3, postponed: later + 60000 },
  });
  assert.equal(claimWeekly(db, later), undefined);
  assert.equal(claimWeekly(db, later + 60000).length, 1);
});
const routes = { get() {}, post() {}, delete() {} };
function subscribe(db) {
  for (const endpoint of ["first", "second"])
    db.prepare("INSERT INTO devices VALUES(?,?)").run(
      endpoint,
      JSON.stringify({ endpoint }),
    );
}
test("one generic weekly push across devices, concurrent scans and restart, even when travel is active", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: due });
  const { db } = fixture(t);
  let muted = true;
  const sends = [];
  const send = async (sub, tag) => sends.push([sub.endpoint, tag]);
  const a = setupPush(routes, db, send, () => muted);
  subscribe(db);
  await a.tick();
  assert.deepEqual(sends, []);
  muted = false;
  const b = setupPush(routes, db, send);
  await Promise.all([a.tick(), b.tick()]);
  a.stop();
  b.stop();
  const restart = setupPush(routes, db, send);
  await restart.tick();
  restart.stop();
  assert.equal(sends.length, 1);
  assert.equal(sends[0][0], "second");
  assert.match(sends[0][1], /^review-[a-f0-9]{64}$/);
});
test("a rejected device falls back on the next scan without changing task delivery", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: due });
  const { db } = fixture(t);
  const sends = [];
  const push = setupPush(routes, db, async (sub, tag) => {
    sends.push([sub.endpoint, tag]);
    if (tag.startsWith("review-") && sub.endpoint === "second")
      throw { statusCode: 410 };
  });
  subscribe(db);
  db.prepare("INSERT INTO items VALUES('task',?)").run(
    JSON.stringify({ kind: "task", due: new Date(due).toISOString() }),
  );
  await push.tick();
  await push.tick();
  await push.tick();
  push.stop();
  assert.deepEqual(
    sends.map(([endpoint, tag]) => [endpoint, tag.startsWith("review-")]),
    [
      ["first", false],
      ["second", false],
      ["second", true],
      ["first", true],
    ],
  );
});
test("an ambiguous network timeout does not resend a possibly accepted weekly reminder", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: due });
  const { db } = fixture(t);
  let calls = 0;
  const p = setupPush(routes, db, async () => {
    calls++;
    throw Error("simulated timeout");
  });
  subscribe(db);
  await p.tick();
  await p.tick();
  p.stop();
  assert.equal(calls, 1);
  assert.equal(weeklyRows(db, due)[0].sent, true);
});
test("previous workday can fall before a Sunday week start without changing the reporting dates", (t) => {
  const { db, put } = fixture(t);
  put("workingSchedule", {
    ...schedule,
    review: { ...schedule.review, day: 0 },
  });
  put("scheduleExceptions", {
    revision: 1,
    items: [{ ...holiday, start: "2027-01-10", end: "2027-01-10" }],
  });
  const upcoming = weeklyRows(db, due).find((r) => r.week === "2027-01-10");
  assert.equal(upcoming.due, due);
  assert.equal(upcoming.end, "2027-01-16");
  assert.equal(claimWeekly(db, due)[0].week, upcoming.week);
  assert.equal(claimWeekly(db, due), undefined);
});

test("unavailable exceptions prevent weekly claims without consuming the reminder", (t) => {
  const { db, put } = fixture(t);
  put("scheduleExceptions", { revision: 1, items: [{}] });
  assert.deepEqual(weeklyRows(db, due), []);
  assert.equal(claimWeekly(db, due), undefined);
  put("scheduleExceptions", { revision: 1, items: [] });
  assert.equal(claimWeekly(db, due)?.length, 1);
});

test("weekly claims leave edits current and stale rejections cannot release a retry", (t) => {
  const { db } = fixture(t);
  const initial = weeklyRows(db, due)[0];
  const first = claimWeekly(db, due);
  assert.equal(weeklyRows(db, due)[0].revision, initial.revision);
  releaseWeekly(db, first, due);
  assert.equal(weeklyRows(db, due)[0].revision, initial.revision);
  const second = claimWeekly(db, due);
  assert.notEqual(second[0].claim, first[0].claim);
  releaseWeekly(db, first, due);
  assert.equal(claimWeekly(db, due), undefined);
});
test("invalid weekly records never generate or release claims", (t) => {
  const { db, put } = fixture(t);
  const rows = claimWeekly(db, due);
  for (const value of [
    { bad: { revision: 1 } },
    { "2027-01-03": { revision: -1 } },
    { "2027-01-03": { revision: 1, sent: "yes" } },
  ]) {
    put("weeklyReviews", value);
    assert.deepEqual(weeklyRows(db, due), []);
    assert.equal(claimWeekly(db, due), undefined);
    releaseWeekly(db, rows, due);
    assert.equal(
      db
        .prepare("SELECT value FROM preferences WHERE name='weeklyReviews'")
        .get().value,
      JSON.stringify(value),
    );
  }
});

function actions(db, t) {
  t.mock.timers.enable({ apis: ["Date"], now: due });
  const handlers = new Map();
  const api = { post: (key, fn) => handlers.set(key, fn) };
  registerTime(api, db);
  registerWeekly(api, db);
  return (path, body) => {
    let code = 200;
    handlers.get(path)(
      { body },
      {
        status(c) {
          code = c;
          return { send() {} };
        },
        json() {},
      },
    );
    return code;
  };
}
test("a week-start edit preserves a Thursday claim and completion", (t) => {
  const { db } = fixture(t);
  const post = actions(db, t);
  const first = claimWeekly(db, due);
  assert.equal(first[0].week, "2027-01-03");
  assert.equal(post("/workspace-time", { ...defaults, weekStart: 1 }), 200);
  assert.equal(claimWeekly(db, due), undefined);
  const [row] = weeklyRows(db, due);
  assert.equal(row.week, "2027-01-04");
  assert.equal(row.sent, true);
  assert.equal(
    post("/weekly-review", {
      week: row.week,
      zone: row.zone,
      expectedDue: due,
      revision: row.revision,
      postpone: null,
    }),
    200,
  );
  releaseWeekly(db, first, due);
  assert.equal(post("/workspace-time", { ...defaults, revision: 1 }), 200);
  assert.equal(weeklyRows(db, due)[0].completed, true);
  assert.equal(claimWeekly(db, due), undefined);
});
test("postponements reject instants outside storage bounds and skipped weeks", (t) => {
  const { db, put } = fixture(t);
  const post = actions(db, t);
  put("workspaceTime", { ...defaults, zone: "America/New_York" });
  function postpone(value) {
    const [row] = weeklyRows(db, due);
    return post("/weekly-review", {
      week: row.week,
      zone: row.zone,
      revision: row.revision,
      expectedDue: row.due,
      postpone: value,
      offset: "-05:00",
    });
  }
  assert.equal(postpone("9999-12-31T23:59"), 400);
  put("scheduleExceptions", { revision: 1, items: [vacation] });
  assert.equal(weeklyRows(db, due)[0].due, null);
  assert.equal(postpone("2027-01-08T14:30"), 400);
  assert.equal(
    db
      .prepare("SELECT value FROM preferences WHERE name='weeklyReviews'")
      .get(),
    undefined,
  );
});
