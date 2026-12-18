import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { once } from "node:events";
import { DatabaseSync } from "node:sqlite";
import { activity } from "../src/server/activity.mjs";

test("activity enforces loopback-only headers, validates schema, prunes old rows and caps at 200", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  const projectId = "11111111-1111-4111-8111-111111111111";
  const taskId = "22222222-2222-4222-8222-222222222222";
  const items = new Map([
    [projectId, { id: projectId, kind: "project" }],
    [taskId, { id: taskId, kind: "task" }],
  ]);

  const app = express();
  const api = express.Router();
  app.use("/api", express.json(), api);
  activity(api, db, (id) => items.get(id) || null);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections?.();
    server.close();
  });
  const base = "http://127.0.0.1:" + server.address().port + "/api/activity";

  const valid = {
    source: "Antigravity",
    session: "a".repeat(64),
    project: projectId,
    phase: "SessionStart",
  };
  const post = (body, headers = {}) =>
    fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });

  for (const blocked of [
    { "X-Forwarded-For": "203.0.113.1" },
    { "Tailscale-User-Login": "owner@example.com" },
    { Origin: "http://127.0.0.1:" + server.address().port },
  ]) {
    assert.equal((await post(valid, blocked)).status, 403);
  }

  assert.equal((await post({ ...valid, project: taskId })).status, 400);
  assert.equal((await post({ ...valid, extra: "nope" })).status, 400);

  const staleDate = new Date(Date.now() - 35 * 86400000).toISOString();
  db.prepare("INSERT INTO activity VALUES(?,?,?,?,?,?)").run(
    "0".repeat(64),
    "Codex",
    projectId,
    staleDate,
    staleDate,
    "Stop",
  );
  for (let i = 1; i <= 205; i++) {
    const stamp = new Date(Date.now() - (210 - i) * 1000).toISOString();
    db.prepare("INSERT INTO activity VALUES(?,?,?,?,?,?)").run(
      i.toString(16).padStart(64, "0"),
      "Claude Code",
      projectId,
      stamp,
      stamp,
      "Stop",
    );
  }

  assert.equal((await post(valid)).status, 200);
  assert.equal((await post({ ...valid, phase: "Stop" })).status, 200);

  const rows = await (await fetch(base)).json();
  assert.equal(rows.length, 200);
  assert.equal(rows[0].session, valid.session);
  assert.equal(rows[0].phase, "Stop");
  assert.equal(
    db.prepare("SELECT 1 FROM activity WHERE session=?").get("0".repeat(64)),
    undefined,
  );
});
