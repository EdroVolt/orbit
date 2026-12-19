import test from "node:test";
import assert from "node:assert/strict";
import { week } from "../src/shared/focus.ts";
const now = Date.parse("2026-12-19T12:00:00Z");
const date = (days) => new Date(now + days * 86400000).toISOString();
test("weekly review retains all completed tasks in completion order and excludes other kinds", () => {
  const tasks = Array.from({ length: 12 }, (_, n) => ({
    kind: "task",
    done: true,
    completedAt: date(-n / 2),
  }));
  const edge = { ...tasks[0], completedAt: date(-7) };
  const records = [
    ...tasks,
    edge,
    { ...edge, archived: true },
    { ...edge, kind: "project" },
    { ...edge, completedAt: date(1) },
    { ...edge, completedAt: date(-8) },
  ];
  const expected = [...tasks, edge];
  assert.deepEqual(week(records.reverse(), [], now).done, expected);
});
test("decision history uses creation date and current overdue includes older deadlines", () => {
  const a = { kind: "decision", created: date(-1) };
  const b = { ...a, created: date(-2), updated: date(0) };
  const task = { kind: "task", due: date(-1) };
  const old = { ...task, due: date(-33) };
  const result = week(
    [
      b,
      a,
      { ...a, archived: true },
      { ...b, created: date(-9) },
      task,
      old,
      { ...old, done: true },
      { ...old, archived: true },
      { ...task, due: date(0) },
    ],
    [],
    now,
  );
  assert.deepEqual(result.decisions, [a, b]);
  assert.deepEqual(result.delayed, [old, task]);
});
