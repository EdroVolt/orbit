import test from "node:test";
import assert from "node:assert/strict";
import {
  capture,
  schedule,
  overdue,
  read,
  activeTasks,
  validateEdit,
  legacyDue,
  legacyEdit,
  classify,
  recovery,
} from "./src/shared/scheduling.ts";
import {
  resolveLocal,
  localTime,
  snooze,
  quietHours,
} from "./src/shared/schedule-time.ts";

const zone = "Africa/Cairo",
  calendar = { zone, workingDays: [0, 1, 2, 3, 4], closures: [] };
const owner = { kind: "owner" },
  assistant = { kind: "assistant", project: "A", edit: true },
  denied = { kind: "denied" };
const at = "2027-01-07T08:00:00Z",
  fire = Date.parse(at),
  planned = { day: "2027-01-03" },
  fixed = { id: "n", timing: { fixed: at } };
const rev = { taskRevision: 3, scheduleRevision: 2 };
const task = {
  id: "t",
  title: "Sample",
  project: "A",
  restricted: false,
  done: false,
  archived: false,
  ...rev,
  schedule: schedule.parse({
    version: 1,
    plan: planned,
    deadline: { at },
    reminders: [
      {
        id: "r",
        timing: { from: "deadline", minutes: -15 },
        snoozedUntil: "2027-01-07T09:00:00Z",
      },
    ],
  }),
};
const original = structuredClone(task);
const clear = { version: 1, ...rev, field: "deadline", value: null };

test("A01 independent fields and only deadlines expire", () => {
  for (const fields of [
    {},
    { plan: planned },
    { reminders: [fixed] },
    { deadline: { at } },
  ]) {
    const s = capture.parse({
      title: "Sample",
      schedule: { version: 1, ...fields },
    }).schedule;
    assert.equal(overdue(s, fire + 1, zone), !!fields.deadline);
  }
  assert.deepEqual(capture.parse({ title: "Sample" }).schedule.reminders, []);
  assert.throws(() => capture.parse({ title: " " }));
});
test("A02 strict dates, shapes, zones and precision", () => {
  for (const deadline of [
    { day: "2027-02-29" },
    { at: "2027-02-29T00:00:00Z" },
    { at: "2027-01-01T00:00:00.0001Z" },
    { at, day: planned.day },
    { at: "2027-01-01T09:00:00" },
  ])
    assert.equal(schedule.safeParse({ version: 1, deadline }).success, false);
  assert.throws(() => localTime(fire, "Invalid/Zone"));
  assert.throws(() =>
    schedule.parse({ version: 1, reminders: [fixed, { ...fixed, id: "m" }] }),
  );
  assert.throws(() =>
    schedule.parse({
      version: 1,
      deadline: planned,
      reminders: task.schedule.reminders,
    }),
  );
  assert.deepEqual(schedule.parse(task.schedule), task.schedule);
});
test("A03 reject gaps and require overlap offset", () => {
  const ny = "America/New_York",
    local = "2027-11-07T01:30";
  assert.throws(() => resolveLocal("2027-03-14T02:30", ny));
  assert.throws(() => resolveLocal(local, ny), /offset/);
  assert.throws(() => resolveLocal(local, ny, 60));
  assert.equal(resolveLocal(local, ny, -240), "2027-11-07T05:30:00.000Z");
  assert.equal(resolveLocal(local, ny, -300), "2027-11-07T06:30:00.000Z");
});
test("A04 Cairo short and long days and exact deadline equality", () => {
  for (const [date, start, hours] of [
    ["2027-04-30", "2027-04-29T22:00:00Z", 23],
    ["2027-10-28", "2027-10-27T21:00:00Z", 25],
  ]) {
    const end = Date.parse(start) + hours * 3600000;
    const s = schedule.parse({ version: 1, deadline: { day: date } });
    assert.equal(localTime(Date.parse(start), zone).slice(0, 10), date);
    assert.equal(overdue(s, end - 1, zone), false);
    assert.equal(overdue(s, end, zone), true);
  }
  assert.equal(overdue(task.schedule, fire, zone), false);
  assert.equal(overdue(task.schedule, fire + 1, zone), true);
  assert.equal(overdue(task.schedule, fire + 1, zone, true), false);
  assert.equal(overdue(task.schedule, fire + 1, zone, false, true), false);
});
test("A05 explicit travel zone affects previews and quiet hours only", () => {
  const travel = "America/New_York";
  for (const [selected, quiet, hour] of [
    [zone, false, "10"],
    [travel, true, "03"],
  ]) {
    assert.deepEqual(quietHours(fire, selected, "22:00", "09:00"), {
      zone: selected,
      quiet,
    });
    const preview = snooze("15m", fire, { ...calendar, zone: selected });
    assert.equal(preview.zone, selected);
    assert.equal(preview.local.slice(11, 13), hour);
    assert.equal(preview.at, "2027-01-07T08:15:00.000Z");
  }
  assert.deepEqual(task, original);
});
test("A06 legacy title changes and offset echoes preserve hidden fields", () => {
  const dated = {
    ...task,
    schedule: schedule.parse({
      version: 1,
      deadline: planned,
      plan: planned,
      optedOut: true,
      reminders: [fixed],
    }),
  };
  const snapshot = structuredClone(dated);
  assert.equal(legacyDue(dated.schedule), "");
  assert.deepEqual(legacyEdit(owner, dated, { title: "New" }), {
    status: 200,
    title: "New",
  });
  assert.equal(legacyEdit(owner, dated, { due: "" }).status, 409);
  assert.equal(
    legacyEdit(owner, task, { due: "2027-01-07T10:00:00+02:00" }).status,
    200,
  );
  assert.equal(legacyEdit(owner, task, { due: "bad" }).status, 400);
  assert.equal(
    legacyEdit(owner, task, { due: "2027-01-07T08:00:00.000000Z" }).status,
    200,
  );
  assert.equal(
    legacyEdit(owner, task, { due: "2027-01-07T08:00:00.000001Z" }).status,
    400,
  );
  assert.equal(legacyEdit(owner, task, { due: "" }).status, 409);
  assert.deepEqual(dated, snapshot);
  assert.deepEqual(task, original);
});
test("A07 deny by ID and filter before search, counts and briefing", () => {
  const secret = { ...task, restricted: true, inbox: "private" },
    other = { ...task, project: "B" };
  const publicTask = { ...task, inbox: "private", receipts: ["phone"] };
  for (const hidden of [secret, other]) {
    assert.equal(read(assistant, hidden), null);
    assert.deepEqual(validateEdit(assistant, hidden, {}), { status: 404 });
    assert.deepEqual(activeTasks(assistant, [hidden], "Sample"), {
      rows: [],
      count: 0,
    });
  }
  assert.equal(read(denied, task), null);
  assert.equal(read(assistant, { ...task, restricted: undefined }), null);
  assert.equal(
    validateEdit({ ...assistant, edit: "false" }, task, clear).status,
    404,
  );
  assert.equal(
    read(assistant, { ...task, restricted: true, schedule: null }),
    null,
  );
  assert.equal(legacyEdit(assistant, task, {}).status, 404);
  assert.equal(
    validateEdit({ ...assistant, edit: false }, task, clear).status,
    404,
  );
  const brief = activeTasks(assistant, [
    secret,
    other,
    publicTask,
    { ...task, archived: true },
  ]);
  assert.equal(brief.count, 1);
  assert.deepEqual(Object.keys(brief.rows[0]).sort(), [
    "archived",
    "deadline",
    "done",
    "id",
    "plan",
    "title",
  ]);
  assert.equal(
    JSON.stringify(read(owner, publicTask)).includes("private"),
    false,
  );
});
test("A08 explicit scope, removal and revisions", () => {
  assert.match(
    validateEdit(assistant, task, { move: "Thursday" }).reason,
    /Clarify/,
  );
  for (const actor of [owner, assistant]) {
    assert.equal(validateEdit(actor, task, clear).status, 409);
    assert.equal(
      validateEdit(actor, task, { ...clear, dependent: "fixed" }).status,
      200,
    );
    assert.equal(
      validateEdit(actor, task, {
        ...clear,
        dependent: "remove",
        taskRevision: 1,
      }).status,
      409,
    );
  }
  assert.equal(
    validateEdit(assistant, task, { ...clear, value: { at } }).status,
    200,
  );
  assert.equal(
    validateEdit(owner, task, { ...clear, dependent: "remove" }).status,
    200,
  );
  assert.deepEqual(task, original);
});
test("A09 exclusive hour, states, quiet and outcome forgery", () => {
  const check = (receipt, elapsed = 0, t = task, quiet = false) =>
    classify(t, receipt, fire, fire + elapsed, quiet);
  for (const state of [
    "submitted",
    "unknown",
    "reserved",
    "pending",
    "retryable",
  ]) {
    assert.equal(check(state).state, state);
    assert.equal(check(state).send, ["pending", "retryable"].includes(state));
  }
  assert.equal(check("pending", -1).send, false);
  assert.equal(check("pending", 0, task, true).send, false);
  assert.equal(check("pending", 3599999).send, true);
  assert.equal(check("pending", 3599000).ttlSeconds, 1);
  assert.equal(check("pending").ttlSeconds, 900);
  assert.equal(check("retryable", 3600000).state, "missed");
  assert.equal(check("unknown", 3600000).state, "unknown");
  assert.equal(check("pending", 0, { ...task, done: true }).state, "cancelled");
  assert.equal(
    check("pending", 0, { ...task, archived: true }).state,
    "paused",
  );
  assert.throws(() =>
    capture.parse({
      title: "X",
      schedule: { version: 1, receipt: "submitted" },
    }),
  );
  assert.equal(
    validateEdit(owner, task, { ...clear, receipt: "submitted" }).status,
    400,
  );
});
test("A10 snooze from action time with working week, closures and travel", () => {
  const now = fire + 720000;
  for (const [choice, result] of [
    ["15m", "07T10:27"],
    ["1h", "07T11:12"],
    ["tomorrow", "08T09:00"],
    ["working", "10T09:00"],
  ])
    assert.equal(
      snooze(choice, now, calendar).local,
      "2027-01-" + result + ":00",
    );
  assert.equal(
    snooze("working", now, { ...calendar, closures: ["2027-01-10"] }).local,
    "2027-01-11T09:00:00",
  );
  assert.equal(
    snooze("tomorrow", now, { ...calendar, zone: "America/New_York" }).at,
    "2027-01-08T14:00:00.000Z",
  );
  assert.throws(() => snooze({ custom: at }, now, calendar));
  assert.equal(
    snooze({ custom: "2027-01-08T08:00:00Z" }, now, calendar).local,
    "2027-01-08T10:00:00",
  );
});
test("A11 device isolation, owner-only recovery and no stale changes", () => {
  const desktop = {
      receipt: "unknown",
      fire,
      now: fire,
      held: false,
      quiet: false,
    },
    phone = { ...desktop, receipt: "submitted" };
  const retry = { ...rev, action: "retry", acknowledgeDuplicate: true };
  assert.equal(recovery(owner, task, retry, desktop).status, 200);
  assert.equal(recovery(owner, task, retry, phone).status, 409);
  assert.equal(recovery(assistant, task, retry, desktop).status, 404);
  for (const patch of [
    { held: true },
    { quiet: true },
    { now: fire + 3600000 },
  ])
    assert.equal(
      recovery(owner, task, retry, { ...desktop, ...patch }).status,
      409,
    );
  assert.equal(
    recovery(owner, { ...task, archived: true }, retry, desktop).status,
    409,
  );
  assert.equal(
    recovery(owner, task, { ...retry, scheduleRevision: 1 }, desktop).status,
    409,
  );
  assert.equal(
    recovery(owner, task, { ...retry, acknowledgeDuplicate: false }, desktop)
      .status,
    409,
  );
  assert.equal(validateEdit(owner, task, clear).status, 409);
  assert.deepEqual([phone.receipt, desktop.receipt], ["submitted", "unknown"]);
  assert.deepEqual(task, original);
});
