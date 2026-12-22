import { dayAt, zoned } from "../src/shared/time.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { briefing } from "../src/shared/brief.ts";
import { search } from "../src/shared/focus.ts";

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return String(port);
}

test("Full-stack workflow: API, routines, quiet hours, linked inbox tasks, security headers and MCP isolation", async (t) => {
  const port = await freePort();
  const base = "http://127.0.0.1:" + port;
  const dir = mkdtempSync(join(tmpdir(), "orbit-e2e-"));
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      "process.stdin.resume();process.stdin.on('end',()=>process.emit('SIGTERM'));await import('./src/server/index.ts')",
    ],
    {
      env: {
        PORT: port,
        ORBIT_DATA: dir,
        SystemRoot: process.env.SystemRoot || "",
      },
    },
  );
  t.after(async () => {
    if (child.exitCode === null) {
      child.stdin.end();
      await Promise.race([
        once(child, "exit"),
        new Promise((resolve) =>
          setTimeout(() => {
            child.kill();
            resolve();
          }, 3000),
        ),
      ]);
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  let stdout = "";
  await Promise.race([
    new Promise((resolve) => {
      const onData = (chunk) => {
        stdout += chunk;
        if (stdout.includes("Orbit http://127.0.0.1:" + port)) {
          child.stdout.off("data", onData);
          resolve();
        }
      };
      child.stdout.on("data", onData);
    }),
    once(child, "exit").then(() => {
      throw Error("Orbit server exited early");
    }),
  ]);

  const call = async (path, method = "GET", body) => {
    const res = await fetch(base + "/api/" + path, {
      method,
      headers:
        method === "GET" ? undefined : { "Content-Type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify(body),
    });
    return res;
  };

  // Security & caching headers on API responses
  const initialRes = await call("items");
  assert.equal(initialRes.status, 200);
  assert.equal(initialRes.headers.get("cache-control"), "no-store");
  assert.equal(initialRes.headers.get("x-content-type-options"), "nosniff");
  assert.match(
    initialRes.headers.get("content-security-policy") || "",
    /frame-ancestors 'none'/,
  );

  // Project + tasks + inbox message triage
  const project = await (
    await call("items", "POST", {
      kind: "project",
      title: "Orbit E2E",
      notes: "End-to-end validation",
    })
  ).json();
  const overdueDue = new Date(Date.now() - 3600000).toISOString();
  const task = await (
    await call("items", "POST", {
      kind: "task",
      title: "Ship CI matrix",
      project: project.id,
      priority: "High",
      due: overdueDue,
    })
  ).json();
  const privateMsg = await (
    await call("items", "POST", {
      kind: "message",
      title: "Action required: SECRET_INBOX_TOKEN",
      source: "Gmail",
      notes: "Private sender details",
    })
  ).json();

  // Routines and quiet hours persistence
  assert.equal(
    (
      await call("rules", "POST", {
        title: "Daily review",
        days: "Weekdays",
        time: "09:00",
      })
    ).status,
    200,
  );
  assert.equal(
    (await call("quiet", "POST", { start: "22:00", end: "07:00" })).status,
    200,
  );
  const plan = await (await call("plan")).json();
  assert.equal(plan.rules.length, 1);
  assert.deepEqual(plan.hours, { start: "22:00", end: "07:00" });

  // Briefing & keyword search over live API payload
  const items = await (await call("items")).json();
  const digest = briefing(items);
  assert.equal(digest.late.length, 1);
  assert.equal(digest.late[0].id, task.id);
  assert.equal(digest.actions.length, 1);
  assert.equal(search(items, "Ship CI")[0].id, task.id);

  // Real stdio MCP client excludes private inbox messages while recording decisions
  const client = new Client({ name: "e2e-test", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../src/mcp/mcp.ts", import.meta.url))],
      env: {
        ORBIT_MCP_PORT: port,
        SystemRoot: process.env.SystemRoot || "",
      },
    }),
  );
  t.after(() => client.close());

  const briefText = (
    await client.callTool({
      name: "orbit_brief",
      arguments: { project: project.id },
    })
  ).content[0].text;
  assert.match(briefText, /Ship CI matrix/);
  assert.doesNotMatch(briefText, /SECRET_INBOX_TOKEN/);

  const recorded = await client.callTool({
    name: "orbit_record",
    arguments: {
      kind: "decision",
      project: project.id,
      title: "Run Windows CI in parallel",
      notes: "Keeps required Ubuntu check name intact",
      source: "Antigravity",
    },
  });
  assert.notEqual(recorded.isError, true);

  // Link a private task without forwarding message data to MCP.
  const source = items.find((i) => i.id === privateMsg.id);
  const promoted = await (
    await call("inbox/tasks", "POST", {
      message: source.id,
      revision: source.messageRevision,
      request: crypto.randomUUID(),
      task: { title: "Redacted follow-up" },
    })
  ).json();
  assert.notEqual(promoted.id, source.id);
  assert.equal(promoted.notes, "");
  assert.equal(promoted.kind, "task");
  assert.equal(promoted.archived, false);
  assert.equal(promoted.done, false);

  for (const [name, args] of [
    ["orbit_list", { kind: "task" }],
    ["orbit_search", { query: "Redacted" }],
    ["orbit_brief", {}],
  ]) {
    const result = await client.callTool({ name, arguments: args });
    assert.notEqual(result.isError, true);
    assert.doesNotMatch(
      result.content[0].text,
      /Redacted follow-up|SECRET_INBOX_TOKEN/,
    );
  }
  const denied = await client.callTool({
    name: "orbit_complete",
    arguments: { id: promoted.id, done: true },
  });
  assert.equal(denied.isError, true);

  // Health endpoint reports status without secrets or paths
  const health = await (await call("health")).json();
  assert.equal(health.ok, true);
  assert.ok(health.schemaVersion >= 2);
  assert.ok(health.itemsCount >= 3);

  // /api/work isolates inbox messages and allows scoped task updates
  const fyiMsg = await (
    await call("items", "POST", {
      kind: "message",
      source: "Gmail",
      title: "Weekly newsletter",
      notes: "FYI digest",
    })
  ).json();
  const workList = await (await call("work")).json();
  assert.equal(
    workList.some((x) => x.kind === "message"),
    false,
  );
  assert.equal(
    (await call("work/" + fyiMsg.id, "PATCH", { title: "Blocked" })).status,
    404,
  );
  assert.equal(
    (await call("work/" + project.id, "PATCH", { done: true })).status,
    400,
  );
  const patchedTask = await (
    await call("work/" + task.id, "PATCH", { done: true })
  ).json();
  assert.equal(patchedTask.done, true);

  // Bulk inbox purge archives FYI messages and preserves recently archived items on purge-archived
  const archived = await (
    await call("inbox/purge", "POST", { mode: "archive-fyi" })
  ).json();
  assert.equal(archived.updated, 1);
  const afterPurge = await (await call("items")).json();
  assert.equal(afterPurge.find((x) => x.id === fyiMsg.id)?.archived, true);
  const purgedRecent = await (
    await call("inbox/purge", "POST", {
      mode: "purge-archived",
      olderThanDays: 30,
    })
  ).json();
  assert.equal(purgedRecent.deleted, 0);

  // Exercise a non-default zone through the real isolated API and stdio bridge.
  const zone =
    zoned(Date.now(), "Pacific/Auckland").hour === 23
      ? "Asia/Tokyo"
      : "Pacific/Auckland";
  assert.equal(
    (
      await call("workspace-time", "POST", {
        ...plan.time,
        zone,
        confirmZone: zone,
      })
    ).status,
    200,
  );
  const trip = {
    zone: "America/New_York",
    returnDate: null,
    quiet: true,
    presets: true,
    routineIds: [],
  };
  assert.equal(
    (
      await call("travel", "POST", {
        revision: 0,
        home: zone,
        trip,
        confirmZone: trip.zone,
      })
    ).status,
    200,
  );
  const id = crypto.randomUUID();
  assert.equal(
    (
      await call("schedule-exception", "POST", {
        revision: 0,
        id,
        item: {
          id,
          kind: "vacation",
          name: "PRIVATE_TEST_LEAVE",
          start: "2030-01-02",
          end: "2030-01-05",
        },
      })
    ).status,
    200,
  );
  const todayTask = await call("items", "POST", {
    kind: "task",
    title: "Synthetic workspace due",
    project: project.id,
    due: new Date(Date.now() + 600000).toISOString(),
  });
  assert.equal(todayTask.ok, true);
  const before = Date.now();
  const response = await client.callTool({
    name: "orbit_brief",
    arguments: { project: project.id },
  });
  const after = Date.now();
  const text = response.content[0].text;
  assert.doesNotMatch(
    text,
    /PRIVATE_TEST_LEAVE|America\/New_York|SECRET_INBOX_TOKEN/,
  );
  const details = JSON.parse(text);
  assert.equal(details.workspaceZone, zone);
  assert.ok(details.dueTodayCount >= 1);
  assert.ok(
    [before, after].some(
      (stamp) => dayAt(stamp, zone).toString() === details.today,
    ),
  );
  const shared = (await (await call("work")).json()).filter(
    (i) => i.project === project.id,
  );
  assert.equal(
    details.dueTodayCount,
    briefing(shared, [], new Date(after), zone).dueToday.length,
  );
  assert.equal(
    (await (await call("items")).json()).find((t) => t.id === task.id).due,
    task.due,
  );
});
