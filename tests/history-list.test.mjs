import test from "node:test";
import assert from "node:assert/strict";
import { historyResults } from "../src/client/features/workspace/history.ts";
const a = {
  title: "Release plan",
  notes: "مراجعة الميزانية",
  source: "Codex",
  project: "a",
};
const b = { ...a, project: "b" };
const c = { ...a, source: "You" };
const local = { title: "Draft" };
const items = [b, a, c, local];
test("history handles Greek final sigma and both forms of German sharp S", () => {
  const records = [{ title: "ΟΔΟΣ Straße" }, { title: "οδος STRAẞE" }];
  assert.deepEqual(historyResults(records, "οδοσ strasse", null, ""), records);
});
test("history combines project, source and normalized terms across title and notes", () => {
  assert.deepEqual(
    historyResults(items, "  الميزانية   ＰＬＡＮ ", "a", "Codex"),
    [a],
  );
  assert.deepEqual(historyResults(items, "plan missing", null, ""), []);
  assert.deepEqual(historyResults(items, "plan", null, "Codex"), [b, a]);
});
test("clearing filters restores original order and No project includes unassigned work", () => {
  assert.deepEqual(historyResults(items, "", "", "You"), [local]);
  assert.deepEqual(historyResults(items, "  ", null, ""), items);
  assert.deepEqual(historyResults(items, "Draft", null, "Codex"), []);
});
