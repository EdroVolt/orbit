import test from "node:test";
import assert from "node:assert/strict";
import { briefing, category } from "../src/shared/brief.ts";
import { activityUrl, metadata } from "../src/mcp/hook.mjs";
test("Briefing uses workspace midnight and ranks overdue, today and priority", () => {
  const now = new Date("2026-12-16T12:00+02:00");
  const time = (h) => new Date(Date.UTC(2026, 11, 16, h - 2)).toISOString();
  const tasks = [
    { title: "later", due: time(24) },
    { title: "high", priority: "High" },
    { title: "late", due: time(-1) },
    { title: "today", due: time(23) },
    { title: "closed", done: true, completedAt: time(0) },
    { title: "old", done: true, completedAt: time(-1) },
  ].map((x) => ({ ...x, kind: "task" }));
  const b = briefing(tasks, [{ last: time(10) }, { last: time(-2) }], now);
  assert.deepEqual(
    b.open.map((x) => x.title),
    ["late", "today", "high", "later"],
  );
  assert.equal(b.late.length, 1);
  assert.equal(b.dueToday.length, 1);
  assert.equal(b.completed.length, 1);
  assert.equal(b.sessions.length, 1);
});
test("Subject rules respect overrides and archives", () => {
  const m = { kind: "message", title: "Action required" };
  assert.equal(category(m), "Action");
  assert.equal(category({ ...m, triage: "FYI" }), "FYI");
  assert.equal(category({ title: "Awaiting response" }), "Waiting");
  const data = briefing([
    m,
    { ...m, archived: true },
    { ...m, triage: "Waiting" },
  ]);
  assert.equal(data.actions.length, 1);
  assert.equal(data.messages.length, 2);
});
test("All three hook formats discard prompts, paths, replies and raw IDs", () => {
  for (const a of ["Claude Code", "Antigravity", "Codex"]) {
    const source =
      a === "Antigravity"
        ? { conversationId: "do-not-store", hookEventName: "Stop" }
        : { session_id: "do-not-store", hook_event_name: "Stop" };
    const event = metadata(
      {
        ...source,
        cwd: "do-not-store",
        last_assistant_message: "do-not-store",
        lastUserInput: "do-not-store",
      },
      a,
      "p",
    );
    assert.equal(event.phase, "Stop");
    assert.doesNotMatch(JSON.stringify(event), /do-not-store/);
    assert.equal(metadata(source, a, "p").session, event.session);
  }
});
test("Hook activity URL ignores ambient PORT and respects ORBIT_MCP_PORT", () => {
  assert.equal(activityUrl({}), "http://127.0.0.1:4321/api/activity");
  assert.equal(
    activityUrl({ PORT: "5500" }),
    "http://127.0.0.1:4321/api/activity",
  );
  assert.equal(
    activityUrl({ PORT: "5500", ORBIT_MCP_PORT: "6600" }),
    "http://127.0.0.1:6600/api/activity",
  );
  assert.throws(
    () => activityUrl({ ORBIT_MCP_PORT: "invalid" }),
    /Invalid Orbit port/,
  );
  assert.equal(activityUrl({ PORT: "invalid" }), activityUrl({}));
  assert.throws(
    () => activityUrl({ ORBIT_MCP_PORT: "70000" }),
    /Invalid Orbit port/,
  );
});
