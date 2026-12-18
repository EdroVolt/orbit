import test from "node:test";
import assert from "node:assert/strict";
import { board, github } from "../src/server/watch.mjs";
import { search, week } from "../src/shared/focus.mjs";
test("Trello watches only the configured board and hides completed cards", async () => {
  const rows = await board(
    async (url) => {
      assert.match(url, /\/boards\/VOOtvr3u\/lists\/open/);
      const demo = { name: "demo", shortUrl: "https://trello.com/c/demo" };
      return [
        {
          name: "Verification",
          cards: [
            demo,
            { ...demo, dueComplete: true },
            { shortUrl: "http://example.org" },
          ],
        },
      ];
    },
    () => "fixture",
  );
  assert.deepEqual(rows, [
    { title: "demo", detail: "Verification", url: "https://trello.com/c/demo" },
  ]);
});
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
  assert.deepEqual(
    search(
      [{ title: "unrelated task", kind: "task" }],
      "What's the status of Phoenix?",
    ),
    [],
  );
  assert.equal(
    week(
      [{ done: true, completedAt: "2020-01-01" }],
      [],
      Date.parse("2026-01-01"),
    ).done.length,
    0,
  );
});
test("Search skips single characters, mid-word hits and status prefixes", () => {
  const items = [
    { title: "Reopened lately", kind: "update" },
    { title: "Opener", kind: "update" },
  ];
  for (const query of ["R", "pen", "late", "open"])
    assert.deepEqual(search(items, query), []);
  assert.deepEqual(search(items, "reop"), [items[0]]);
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
