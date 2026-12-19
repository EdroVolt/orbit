import assert from "node:assert/strict";
import test from "node:test";
import { withoutNextTask } from "../src/client/features/planner/projectReview.ts";

test("review tracks active projects by ID and reopens after the final task closes", () => {
  const a = { id: "a", kind: "project", title: "Plan" };
  const b = { ...a, id: "b" };
  const task = { kind: "task", project: "b" };
  const items = [
    a,
    b,
    { ...a, id: "c", done: true },
    { ...a, id: "d", archived: true },
    { kind: "decision", project: "a" },
    { kind: "task", project: "a", archived: true },
    task,
    { ...task, done: true },
  ];
  assert.deepEqual(withoutNextTask(items), [a]);
  assert.deepEqual(
    withoutNextTask([...items, { kind: "task", project: "a" }]),
    [],
  );
  task.done = true;
  assert.deepEqual(withoutNextTask(items), [a, b]);
  assert.deepEqual(withoutNextTask([]), []);
});
