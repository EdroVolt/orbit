import test from "node:test";
import assert from "node:assert/strict";
import { assistantActivity } from "../src/client/features/workspace/assistantActivity.ts";

const first = {
  kind: "decision",
  source: "Codex",
  project: "a",
  created: "2026-01-01",
};
const latest = { ...first, kind: "update", updated: "2026-02-01" };
const other = { ...latest, project: "b", source: "Claude Code" };
const sessions = [
  { source: "Codex", project: "a", last: "2026-01-01" },
  { source: "Codex", project: "a", last: "2026-02-01" },
  { source: "Claude Code", project: "b", last: "2026-03-01" },
];
test("assistant and project filter together, with newest activity first", () => {
  const items = [
    first,
    other,
    latest,
    { ...first, kind: "message" },
    { ...first, archived: true },
    { ...latest, source: "You" },
    { ...first, project: "b" },
    { ...first, source: "Antigravity" },
  ];
  const result = assistantActivity(items, sessions, "a", "Codex");
  assert.deepEqual(result.agents, ["Codex"]);
  assert.deepEqual(result.events, [sessions[1], sessions[0]]);
  assert.deepEqual(result.records, [latest, first]);
  assert.deepEqual(assistantActivity(items, sessions, "a", "Claude Code"), {
    agents: ["Claude Code"],
    events: [],
    records: [],
  });
});
test("clearing filters restores all assistant activity without mutating inputs", () => {
  const items = Object.freeze([first, other]);
  const result = assistantActivity(items, Object.freeze([...sessions]), "", "");
  assert.deepEqual(result.records, [other, first]);
  assert.deepEqual(result.events, [...sessions].reverse());
  assert.deepEqual(assistantActivity(items, sessions, "b", "").records, [
    other,
  ]);
  assert.deepEqual(assistantActivity(items, sessions, "", "Codex").records, [
    first,
  ]);
});
