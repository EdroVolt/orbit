import test from "node:test";
import assert from "node:assert/strict";
import {
  activePageForPath,
  applyOptimisticItem,
  buildRevertPatch,
  commitOptimisticPatch,
  initials,
  paletteActions,
  reminderPreset,
  resolveLegacyHash,
} from "../src/client/lib/ui.ts";
import { briefing } from "../src/shared/brief.ts";

test("reminderPreset computes valid future timestamps and clears cleanly", () => {
  const morning = new Date(2026, 5, 10, 10, 15, 0, 0); // Wed Jun 10 2026 10:15
  assert.equal(reminderPreset("clear", morning), "");

  const plusHour = new Date(reminderPreset("hour", morning));
  assert.equal(plusHour.getTime() - morning.getTime(), 3600000);

  const todayFive = new Date(reminderPreset("today", morning));
  assert.equal(todayFive.getHours(), 17);
  assert.equal(todayFive.getDate(), 10);

  const evening = new Date(2026, 5, 10, 19, 30, 0, 0);
  assert.equal(
    Date.parse(reminderPreset("twoHours", evening)),
    +evening + 7200000,
  );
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

test("resolveLegacyHash bridges pre-router page and OAuth hashes while leaving router paths untouched", () => {
  assert.equal(resolveLegacyHash(""), null);
  assert.equal(resolveLegacyHash("#/tasks"), null);
  assert.deepEqual(resolveLegacyHash("#tasks"), { path: "/tasks" });
  assert.deepEqual(resolveLegacyHash("#Connections"), { path: "/connections" });
  assert.deepEqual(resolveLegacyHash("#cancelled"), {
    path: "/connections",
    oauth: "cancelled",
  });
  assert.deepEqual(resolveLegacyHash("#credential-error"), {
    path: "/connections",
    oauth: "credential-error",
  });
  assert.deepEqual(resolveLegacyHash("#unknown"), { path: "/" });
});

test("activePageForPath decodes project IDs safely without throwing on malformed percent encodings", () => {
  assert.equal(activePageForPath("/"), "Today");
  assert.equal(activePageForPath("/tasks/"), "Tasks");
  assert.equal(activePageForPath("/projects/p%201/"), "p 1");
  assert.equal(activePageForPath("/projects/%E0%A4%A"), "%E0%A4%A");
  assert.equal(activePageForPath("/projects/"), "Projects");
});

test("buildRevertPatch scopes rollback to mutated fields and briefing advances overdue state with clock tick", () => {
  const original = {
    id: "t1",
    kind: "task",
    title: "Deploy release",
    done: false,
    due: "2026-06-10T15:00:00.000Z",
    updated: "2026-06-10T09:00:00.000Z",
  };
  assert.deepEqual(buildRevertPatch(original, { done: true }), { done: false });

  // Unchanged items array moves from dueToday to late when the clock advances past due.
  const items = [original];
  const beforeDue = briefing(items, [], new Date("2026-06-10T14:00:00.000Z"));
  const afterDue = briefing(items, [], new Date("2026-06-10T16:00:00.000Z"));
  assert.equal(beforeDue.late.length, 0);
  assert.equal(beforeDue.dueToday.length, 1);
  assert.equal(afterDue.late.length, 1);
  assert.equal(afterDue.dueToday.length, 0);
});
