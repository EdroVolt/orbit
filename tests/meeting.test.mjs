import test from "node:test";
import assert from "node:assert/strict";
import {
  nextMeeting,
  meetingProjects,
  suggestProject,
  meetingRecords,
} from "../src/client/features/planner/meeting.ts";

const event = (notes) => ({
  kind: "message",
  source: "Calendar",
  notes,
  title: "Orbit kickoff",
  id: notes,
});
test("meeting prep advances with the clock and ignores all-day, invalid and canceled events", () => {
  const today = event("2026-05-10T10:00:00Z");
  const later = event("2026-05-10T12:00:00+01:00");
  const events = [
    event("2026-05-10"),
    event("2026-05-10T25:00:00Z"),
    later,
    today,
    { ...event("2026-05-10T09:30:00Z"), status: "cancelled" },
  ];
  const now = Date.parse("2026-05-10T09:00:00Z");
  assert.equal(nextMeeting(events, now), today);
  assert.equal(nextMeeting(events, now + 61 * 60000), later);
  assert.equal(nextMeeting(events, now + 3 * 3600000), undefined);
  assert.equal(nextMeeting([], now), undefined);
});
const project = (id, title) => ({ kind: "project", id, title });
test("suggest a unique specific project using whole words and avoid ambiguous guesses", () => {
  const projects = [
    project("a", "Orbit"),
    project("b", "Orbit Mobile"),
    project("c", "Atlas"),
  ];
  assert.equal(suggestProject("ORBIT mobile — sync", projects), "b");
  assert.equal(suggestProject("Orbit / Atlas", projects), "");
  assert.equal(suggestProject("Orbital review", projects), "");
  assert.equal(
    suggestProject("مراجعة المشروع", [project("d", "المشروع")]),
    "d",
  );
  assert.equal(suggestProject("Planning", []), "");
});
test("manual project selection scopes preparation and excludes inbox and closed work", () => {
  const task = { project: "b", kind: "task", title: "Write notes" };
  const blocker = { ...task, kind: "update", title: "Waiting for review" };
  const decision = { ...task, kind: "decision", title: "Chosen release" };
  const records = [
    task,
    blocker,
    decision,
    { ...task, done: true },
    { ...blocker, archived: true },
    { ...blocker, kind: "message" },
    { ...task, project: "a" },
    { ...task, project: "" },
  ];
  assert.deepEqual(meetingRecords(records, "b"), {
    blockers: [blocker],
    tasks: [task],
    decisions: [decision],
  });
  assert.deepEqual(meetingRecords(records, "a").tasks, [records[6]]);
  assert.deepEqual(meetingRecords(records, ""), {
    blockers: [],
    tasks: [],
    decisions: [],
  });
});

test("project correction distinguishes duplicates, falls back on closing and honors explicit clearing", () => {
  const items = [
    project("one", "Orbit"),
    project("two", "Atlas"),
    project("three", "Atlas"),
  ];
  const pick = (choice) => meetingProjects(items, "Orbit review", choice);
  assert.equal(pick("two").project.id, "two");
  assert.equal(new Set(pick(null).options.map((p) => p.label)).size, 3);
  items[1].archived = true;
  assert.equal(pick("two").project.id, "one");
  assert.equal(pick("two").suggested, true);
  assert.equal(pick("").project, undefined);
  assert.equal(pick("").suggested, false);
});
test("each meeting section keeps its three most recently updated records", () => {
  const rows = ["task", "decision", "update"].flatMap((kind) =>
    [2, 4, 1, 3].map((day) => ({
      id: kind + day,
      project: "a",
      kind,
      title: kind === "update" ? "Blocked" : "Plan",
      updated: "2026-05-0" + day + "T00:00:00Z",
    })),
  );
  const groups = meetingRecords(rows, "a");
  for (const [key, kind] of [
    ["blockers", "update"],
    ["tasks", "task"],
    ["decisions", "decision"],
  ]) {
    assert.deepEqual(
      groups[key].map((i) => i.id),
      [4, 3, 2].map((day) => kind + day),
    );
  }
});

test("normalized project name collisions stay distinguishable in the picker", () => {
  const projects = [
    project("a", "Atlas Core"),
    project("b", "Atlas  Core"),
    project("c", "ATLAS-core"),
  ];
  const { project: match, options } = meetingProjects(
    projects,
    "Atlas Core meeting",
    null,
  );
  assert.equal(match, undefined);
  assert.equal(
    new Set(options.map((p) => p.label.replace(/\s+/g, " "))).size,
    3,
  );
  for (const option of options)
    assert.ok(option.label.endsWith(" · " + option.id));
});
