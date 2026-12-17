import test from "node:test";
import assert from "node:assert/strict";
import { github } from "./watch.mjs";
import { search, week } from "./focus.mjs";
test("project names give linked decisions context and weekly counts use completion dates", () => {
  const items = [
    { id: "1", title: "Phoenix", kind: "project" },
    { title: "Use SQLite", kind: "decision", project: "1" },
  ];
  assert.equal(
    search(items, "What did we decide about Phoenix?")[0].kind,
    "decision",
  );
  assert.deepEqual(search(items, "unknown"), []);
  assert.equal(
    week(
      [{ done: true, completedAt: "2020-01-01" }],
      [],
      Date.parse("2026-01-01"),
    ).done.length,
    0,
  );
});
test("PR monitor highlights failed checks and superseded reviews", async () => {
  const [row] = await github("org/repo", async (url) =>
    url.includes("reviews")
      ? [
          { user: { id: 2 }, state: "APPROVED" },
          { user: { id: 2 }, state: "CHANGES_REQUESTED" },
        ]
      : url.includes("check-runs")
        ? { check_runs: [{ conclusion: "failure" }] }
        : [{ head: { sha: "a" }, number: 2, title: "demo" }],
  );
  assert.match(row.detail, /Changes requested · 1 failed/);
  await assert.rejects(github("../secret"));
});
