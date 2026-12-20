import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:net";

async function availablePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));
  return String(port);
}

test("CRUD, project links, origin protection and restart", async () => {
  const port = await availablePort();
  const base = "http://127.0.0.1:" + port;
  const dir = mkdtempSync(join(tmpdir(), "orbit-db-"));
  let child;
  async function start(onRetry) {
    child = spawn(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        "process.stdin.resume();process.stdin.on('end',()=>process.emit('SIGTERM'));await import('./server.mjs')",
      ],
      {
        env: {
          PORT: port,
          ORBIT_ORIGIN: "https://orbit.test/",
          ORBIT_TAILSCALE_USER: "owner@example.com",
          ORBIT_DATA: dir,
          ORBIT_DISABLE: "Calendar",
          SystemRoot: process.env.SystemRoot || "",
        },
      },
    );
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      if (!onRetry) return;
      stderr += chunk;
      if (stderr.includes("Retrying WAL setup")) {
        onRetry();
        onRetry = undefined;
      }
    });
    await Promise.race([
      once(child.stdout, "data"),
      once(child, "exit").then(() => {
        throw Error("Server exited");
      }),
    ]);
  }
  async function stop() {
    if (child?.exitCode === null) {
      child.stdin.end();
      const [code] = await once(child, "exit");
      assert.equal(code, 0);
    }
  }
  const request = (method, path = "", body = {}, origin = base) =>
    fetch(base + "/api/items" + path, {
      method,
      headers: { origin, "Content-Type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify(body),
    });
  try {
    const legacy = new DatabaseSync(join(dir, "orbit.db"));
    legacy.exec(
      "PRAGMA journal_mode=DELETE;CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT NOT NULL);CREATE TABLE imports(id TEXT PRIMARY KEY)",
    );
    legacy.prepare("INSERT INTO items VALUES(?,?)").run(
      "legacy-1",
      JSON.stringify({
        id: "legacy-1",
        kind: "task",
        title: "Pre-existing task",
        notes: "",
        project: "",
        source: "You",
        due: "",
        done: false,
        priority: "Normal",
        created: "2026-01-01T00:00:00.000Z",
        updated: "2026-01-01T00:00:00.000Z",
      }),
    );
    legacy.exec("BEGIN IMMEDIATE");
    try {
      await start(() => legacy.exec("COMMIT"));
      assert.equal(
        legacy.isTransaction,
        false,
        "server must encounter the held lock",
      );
    } finally {
      legacy.close();
    }
    const initial = await (await request("GET")).json();
    assert.ok(initial.some((i) => i.id === "legacy-1"));
    assert.equal((await request("DELETE", "/legacy-1")).status, 200);
    const features = await (await fetch(base + "/api/features")).json();
    assert.equal(features.calendarDisabled, true);
    assert.equal(features.calendar, false);
    assert.deepEqual(features.meetings, []);
    const capture = (body) =>
      fetch(base + "/api/capture", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const payload = { id: crypto.randomUUID(), title: "Offline example" };
    assert.equal((await capture({})).status, 400);
    for (let i = 0; i < 2; i++)
      assert.equal((await capture(payload)).status, 200);
    const captures = await (await request("GET")).json();
    assert.equal(captures.length, 1);

    const { get } = await import("node:http");
    const checkOwner = (login, origin) =>
      new Promise((resolve, reject) => {
        get(
          base + "/api/status",
          {
            headers: {
              Host: "orbit.test",
              ...(origin ? { Origin: origin } : {}),
              ...(login ? { "Tailscale-User-Login": login } : {}),
            },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode);
          },
        ).on("error", reject);
      });
    assert.equal(await checkOwner(), 403);
    assert.equal(await checkOwner("someone@example.com"), 403);
    assert.equal(
      await checkOwner("owner@example.com", "https://orbit.test"),
      200,
    );
    assert.equal(
      (
        await fetch(base + "/api/status", {
          headers: { Forwarded: "for=198.51.100.1" },
        })
      ).status,
      403,
    );
    assert.equal(
      (await request("GET", "", {}, "https://untrusted.example")).status,
      403,
    );
    assert.equal(
      (await request("POST", "", { kind: "task", title: " " })).status,
      400,
    );
    const project = await (
      await request("POST", "", { kind: "project", title: "Build" })
    ).json();
    const task = await (
      await request("POST", "", {
        kind: "task",
        title: "Test",
        project: project.id,
      })
    ).json();
    const activity = {
      session: "b".repeat(64),
      project: project.id,
      source: "Codex",
      phase: "SessionStart",
    };
    const postEvent = (body) =>
      fetch(base + "/api/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    assert.equal(
      (await postEvent({ ...activity, prompt: "do not save" })).status,
      400,
    );
    assert.equal((await postEvent(activity)).status, 200);
    assert.equal((await postEvent({ ...activity, phase: "Stop" })).status, 200);
    const events = await (await fetch(base + "/api/activity")).json();
    assert.equal(events.length, 1);
    assert.equal(events[0].phase, "Stop");
    const msg = await (
      await request("POST", "", { kind: "message", title: "Review requested" })
    ).json();
    const updated = await (
      await request("PATCH", "/" + msg.id, {
        done: true,
        archived: true,
        triage: "Waiting",
      })
    ).json();
    assert.equal(updated.triage, "Waiting");
    assert.equal(updated.archived, true);
    const legacyConversion = await request("PATCH", "/" + msg.id, {
      kind: "task",
    });
    assert.equal(legacyConversion.status, 409);
    const retained = (await (await request("GET")).json()).find(
      (i) => i.id === msg.id,
    );
    assert.equal(retained.kind, "message");
    assert.equal(retained.triage, "Waiting");
    assert.equal(retained.archived, true);
    assert.equal((await request("DELETE", "/" + project.id)).status, 409);
    await request("PATCH", "/" + task.id, { done: true });
    await stop();
    const checkDb = new DatabaseSync(join(dir, "orbit.db"), { readOnly: true });
    try {
      assert.equal(
        checkDb.prepare("PRAGMA journal_mode").get().journal_mode,
        "wal",
      );
    } finally {
      checkDb.close();
    }
    await start();
    assert.equal((await capture(payload)).status, 200);
    assert.equal(
      (await (await request("GET")).json()).filter(
        (i) => i.title === payload.title,
      ).length,
      1,
    );
    assert.equal(
      (await (await request("GET")).json()).find((i) => i.id === task.id).done,
      true,
    );
    for (const item of [task, project])
      assert.equal((await request("DELETE", "/" + item.id)).status, 200);
  } finally {
    await stop();
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
});
