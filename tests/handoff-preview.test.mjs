import assert from "node:assert/strict";
import test from "node:test";
import { handoff } from "../src/client/features/planner/handoff.ts";

const project = { id: "a", title: "Orbit", notes: "private" };
test("handoff includes only the selected project's eligible titles", () => {
  const item = {
    id: "x",
    project: "a",
    title: "excluded",
    notes: "private",
    kind: "task",
  };
  const text = handoff(project, [
    { ...item, done: true },
    { ...item, archived: true },
    { ...item, project: "b" },
    { ...item, kind: "message" },
    { ...item, kind: "decision", title: "Pick A" },
    { ...item, kind: "update", title: "Status\nNext" },
  ]);
  assert.doesNotMatch(text, /private|excluded/);
  assert.match(text, /Open tasks \(0\)\nNone/);
  assert.match(text, /Pick A/);
  assert.match(text, /Status Next/);
});
test("handoff shows five newest tasks and discloses omissions", () => {
  const tasks = Array.from({ length: 6 }, (_, n) => ({
    kind: "task",
    project: "a",
    id: String(n),
    title: "Task " + n,
    updated: new Date(1000 * n).toISOString(),
  }));
  const result = handoff(project, tasks);
  assert.match(result, /Open tasks \(6\)\n- "Task 5"/);
  assert.doesNotMatch(result, /Task 0/);
  assert.match(result, /1 more in Orbit/);
});
