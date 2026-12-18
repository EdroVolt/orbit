import test from "node:test";
import assert from "node:assert/strict";
import {
  applyOptimisticItem,
  commitOptimisticPatch,
  createRefreshQueue,
  initials,
  paletteActions,
  reminderPreset,
} from "./ui.ts";

test("reminderPreset computes valid future timestamps and clears cleanly", () => {
  const morning = new Date(2026, 5, 10, 10, 15, 0, 0); // Wed Jun 10 2026 10:15
  assert.equal(reminderPreset("clear", morning), "");

  const plusHour = new Date(reminderPreset("hour", morning));
  assert.equal(plusHour.getTime() - morning.getTime(), 3600000);

  const todayFive = new Date(reminderPreset("today", morning));
  assert.equal(todayFive.getHours(), 17);
  assert.equal(todayFive.getDate(), 10);

  const evening = new Date(2026, 5, 10, 19, 30, 0, 0);
  const laterToday = new Date(reminderPreset("today", evening));
  assert.ok(laterToday.getTime() > evening.getTime());

  const tomorrow = new Date(reminderPreset("tomorrow", morning));
  assert.equal(tomorrow.getDate(), 11);
  assert.equal(tomorrow.getHours(), 9);

  const monday = new Date(reminderPreset("monday", morning));
  assert.equal(monday.getDay(), 1);
  assert.equal(monday.getHours(), 9);
  assert.ok(monday.getTime() > morning.getTime());

  const onMonday = new Date(2026, 5, 15, 10, 0, 0, 0); // Mon Jun 15
  const nextMonday = new Date(reminderPreset("monday", onMonday));
  assert.equal(nextMonday.getDay(), 1);
  assert.equal(nextMonday.getDate(), 22);
});

test("applyOptimisticItem updates matching records immutably and returns rollback snapshot", () => {
  const items = [
    { id: "1", title: "A", done: false },
    { id: "2", title: "B", done: false },
  ];
  const { next, previous } = applyOptimisticItem(items, "1", { done: true });
  assert.equal(previous?.done, false);
  assert.equal(next[0].done, true);
  assert.equal(items[0].done, false);
  assert.equal(
    applyOptimisticItem(items, "missing", { done: true }).previous,
    undefined,
  );
});

test("commitOptimisticPatch keeps confirmed state when refresh fails and rolls back only when mutation fails", async () => {
  let state = [{ id: "1", title: "Ship UI", done: false }];
  let refreshErrors = 0;
  await commitOptimisticPatch({
    item: state[0],
    patch: { done: true },
    apply: (updater) => {
      state = updater(state);
    },
    mutate: async () => ({ ok: true }),
    refresh: async () => {
      throw new Error("offline");
    },
    onRefreshError: () => {
      refreshErrors++;
    },
  });
  assert.equal(state[0].done, true);
  assert.equal(refreshErrors, 1);

  await assert.rejects(
    commitOptimisticPatch({
      item: state[0],
      patch: { done: false },
      apply: (updater) => {
        state = updater(state);
      },
      mutate: async () => {
        throw new Error("server rejected");
      },
      refresh: async () => {},
    }),
    /server rejected/,
  );
  assert.equal(state[0].done, true);
});

test("initials derives crisp avatar labels with fallback and Unicode safety", () => {
  assert.equal(initials("Orbit Workspace"), "OW");
  assert.equal(initials("Alex"), "AL");
  assert.equal(initials("🚀 Orbit"), "🚀O");
  assert.equal(initials("   "), "OR");
});

test("paletteActions indexes pages, projects, quick actions and matching active records", () => {
  const hits = [];
  const commands = paletteActions({
    pages: ["Today", "Tasks", "Settings"],
    projects: [{ id: "p1", kind: "project", title: "Apollo" }],
    items: [
      { id: "t1", kind: "task", title: "Apollo release checklist" },
      { id: "m1", kind: "message", title: "Apollo private email" },
      { id: "t2", kind: "task", title: "Apollo archived", archived: true },
    ],
    term: "apollo",
    go: (x) => hits.push("go:" + x),
    add: (k) => hits.push("add:" + k),
    edit: (i) => hits.push("edit:" + i.id),
    toggleTheme: () => hits.push("theme"),
    syncNow: () => hits.push("sync"),
  });

  assert.deepEqual(
    commands.map((c) => c.id),
    ["project:p1", "item:t1"],
  );
  commands[0].run();
  commands[1].run();
  assert.deepEqual(hits, ["go:p1", "edit:t1"]);
});

test("createRefreshQueue deduplicates background polls but queues a fresh load after mutations", async () => {
  let serverItems = ["old"];
  let displayedItems = [];
  let itemFetches = 0;
  let releasePlan;
  const holdPlan = new Promise((resolve) => {
    releasePlan = resolve;
  });
  let firstItemsDone;
  const itemsFetchedOnce = new Promise((resolve) => {
    firstItemsDone = resolve;
  });

  const load = createRefreshQueue(async () => {
    const fetchNumber = ++itemFetches;
    const snapshot = [...serverItems];
    displayedItems = snapshot;
    if (fetchNumber === 1) {
      firstItemsDone();
      await holdPlan;
    }
  });

  // Start a background poll whose auxiliary plan call is held open.
  const poll1 = load();
  await itemsFetchedOnce;
  // A second background poll shares the in-flight poll.
  const poll2 = load();
  assert.equal(poll1, poll2);

  // A mutation lands on the server while poll1 is still finishing auxiliary calls.
  serverItems = ["updated"];
  const freshAfterMutation = load({ fresh: true });
  releasePlan();
  await Promise.all([poll1, freshAfterMutation]);

  assert.equal(itemFetches, 2);
  assert.deepEqual(displayedItems, ["updated"]);
});
