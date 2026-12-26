import {
  checkReleaseTarget,
  releaseMaintenance,
} from "../src/server/maintenance.ts";
import { existsSync } from "node:fs";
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
  async function start(onRetry, release = "0", pause = "0") {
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
          ORBIT_RELEASE_MAINTENANCE: release,
          ORBIT_ASSISTANT_PAUSE: pause,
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
    const readPlan = async () =>
      (await (await fetch(base + "/api/plan")).json()).time;
    const writeTime = (data) =>
      fetch(base + "/api/workspace-time", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    const schedules = async () =>
      (await (await fetch(base + "/api/plan")).json()).schedule;
    const readTravel = async () =>
      (await (await fetch(base + "/api/plan")).json()).travel;
    const travel = (payload) =>
      fetch(base + "/api/travel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    assert.deepEqual(await readTravel(), { revision: 0, trip: null });
    const home = "Africa/Cairo";
    const journey = {
      zone: "Europe/London",
      returnDate: "2099-01-01",
      presets: true,
      quiet: true,
      routineIds: [],
    };
    const activation = {
      home,
      revision: 0,
      trip: journey,
      confirmZone: journey.zone,
    };
    assert.equal(
      (await travel({ ...activation, confirmZone: undefined })).status,
      400,
    );
    assert.equal(
      (
        await travel({
          ...activation,
          trip: { ...journey, zone: "Mars/Orbit" },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await travel({
          ...activation,
          trip: { ...journey, returnDate: "2001-01-01" },
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await travel({
          ...activation,
          trip: { ...journey, routineIds: ["absent"] },
        })
      ).status,
      409,
    );
    assert.equal((await travel({ ...activation, home: "UTC" })).status, 409);
    const race = await Promise.all([travel(activation), travel(activation)]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
    const savedTrip = await readTravel();
    assert.equal(savedTrip.trip.zone, journey.zone);
    assert.equal(
      (
        await travel({
          ...activation,
          revision: 1,
          trip: { ...journey, returnDate: "2099-01-02" },
        })
      ).status,
      200,
    );
    assert.ok((await readTravel()).trip.endsAt > savedTrip.trip.endsAt);
    assert.equal((await travel({ home, revision: 2, trip: null })).status, 200);
    assert.deepEqual(await readTravel(), { revision: 3, trip: null });
    const initialSchedule = await schedules();
    const exception = async (revision, id, item) =>
      fetch(base + "/api/schedule-exception", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision, id, item }),
      });
    const id = crypto.randomUUID();
    const entry = {
      id,
      kind: "temporary",
      template: initialSchedule.templates[0],
      name: "Example",
      start: "2027-01-01",
      end: "2027-01-04",
    };
    assert.equal(
      (await exception(0, id, { ...entry, start: "2027-02-30" })).status,
      400,
    );
    assert.equal((await exception(0, id, entry)).status, 200);
    assert.equal((await exception(0, id, null)).status, 409);
    const other = crypto.randomUUID();
    assert.equal(
      (await exception(1, other, { ...entry, id: other })).status,
      400,
    );
    const shortened = { ...entry, end: "2027-01-02" };
    assert.equal((await exception(1, id, shortened)).status, 200);
    const planAfter = await (await fetch(base + "/api/plan")).json();
    assert.deepEqual(planAfter.exceptions, { revision: 2, items: [shortened] });
    assert.equal((await exception(2, id, null)).status, 200);
    assert.equal((await exception(3, id, null)).status, 404);
    const fixture = new DatabaseSync(join(dir, "orbit.db"));
    fixture.exec("PRAGMA busy_timeout=5000");
    const replace = fixture.prepare(
      "UPDATE preferences SET value=? WHERE name='scheduleExceptions'",
    );
    try {
      const tripRow = fixture.prepare(
        "UPDATE preferences SET value=? WHERE name='travelMode'",
      );
      tripRow.run("{");
      const degraded = await (await fetch(base + "/api/plan")).json();
      assert.equal(degraded.travel, undefined);
      assert.deepEqual(degraded.schedule, initialSchedule);
      assert.equal(
        (await travel({ home, revision: 3, trip: null })).status,
        503,
      );
      assert.equal(
        fixture
          .prepare("SELECT value FROM preferences WHERE name='travelMode'")
          .get().value,
        "{",
      );
      tripRow.run(JSON.stringify({ revision: 3, trip: null }));
      for (const broken of [
        "{",
        JSON.stringify({ revision: 3, items: [entry, entry] }),
        JSON.stringify({ revision: 3, items: [{}] }),
      ]) {
        replace.run(broken);
        const isolated = await (await fetch(base + "/api/plan")).json();
        assert.deepEqual(isolated.schedule, initialSchedule);
        assert.equal(isolated.exceptions, undefined);
        assert.equal((await exception(3, id, entry)).status, 503);
        assert.equal(
          fixture
            .prepare(
              "SELECT value FROM preferences WHERE name='scheduleExceptions'",
            )
            .get().value,
          broken,
        );
      }
    } finally {
      replace.run(JSON.stringify({ revision: 3, items: [] }));
      fixture.close();
    }
    const override = {
      id,
      kind: "override",
      name: "Working Saturday",
      start: "2027-01-02",
      end: "2027-01-02",
      day: { working: true, periods: [] },
    };
    assert.equal((await exception(3, other, override)).status, 400);
    assert.equal((await exception(3, id, override)).status, 200);
    assert.equal((await exception(4, id, null)).status, 200);

    assert.equal(initialSchedule.revision, 0);
    const postSchedule = (data) =>
      fetch(base + "/api/working-schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
    assert.equal(
      (await postSchedule({ ...initialSchedule, active: 1 })).status,
      400,
    );
    const modified = structuredClone(initialSchedule);
    modified.templates.push({
      ...structuredClone(initialSchedule.templates[0]),
      name: "Short week",
    });
    modified.active = 1;
    modified.templates[1].days[4].working = false;
    modified.review.day = 3;
    modified.review.time = "15:00";
    const saves = await Promise.all([
      postSchedule(modified),
      postSchedule(modified),
    ]);
    assert.deepEqual(saves.map((r) => r.status).sort(), [200, 409]);
    assert.deepEqual(await schedules(), { ...modified, revision: 1 });
    const settings = await readPlan();
    assert.equal(settings.zone, "Africa/Cairo");
    assert.equal(settings.weekStart, 0);
    assert.equal(
      (await writeTime({ ...settings, zone: "Mars/Orbit" })).status,
      400,
    );
    const change = { ...settings, zone: "Asia/Tokyo", weekStart: 1 };
    assert.equal((await writeTime(change)).status, 409);
    const confirmations = { ...change, confirmZone: change.zone };
    const attempts = await Promise.all([
      writeTime(confirmations),
      writeTime(confirmations),
    ]);
    assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await readPlan()).revision, 1);
    assert.deepEqual(await schedules(), { ...modified, revision: 1 });
    const reviewRows = async () =>
      (await (await fetch(base + "/api/plan")).json()).weekly;
    assert.deepEqual(await reviewRows(), []);
    const enabled = {
      ...modified,
      revision: 1,
      review: { ...modified.review, enabled: true },
    };
    assert.equal(
      (
        await postSchedule({
          ...enabled,
          review: { ...enabled.review, time: null },
        })
      ).status,
      400,
    );
    assert.equal((await postSchedule(enabled)).status, 200);
    const [review] = await reviewRows();
    assert.equal(review.zone, "Asia/Tokyo");
    const changeReview = (body) =>
      fetch(base + "/api/weekly-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const action = {
      week: review.week,
      revision: 0,
      zone: review.zone,
      expectedDue: review.due,
      postpone: "2099-07-20T12:30",
      offset: "+09:00",
    };
    assert.equal(
      (await changeReview({ ...action, offset: "+04:00" })).status,
      400,
    );
    assert.equal(
      (await changeReview({ ...action, postpone: "2000-01-01T11:00" })).status,
      400,
    );
    const damaged = new DatabaseSync(join(dir, "orbit.db"));
    try {
      damaged.exec(
        "PRAGMA busy_timeout=5000; INSERT INTO preferences(name,value) VALUES('weeklyReviews','{')",
      );
      assert.deepEqual(await reviewRows(), []);
      assert.equal((await changeReview(action)).status, 503);
      assert.equal(
        damaged
          .prepare("SELECT value FROM preferences WHERE name='weeklyReviews'")
          .get().value,
        "{",
      );
      damaged.exec("DELETE FROM preferences WHERE name='weeklyReviews'");
    } finally {
      damaged.close();
    }
    const results = await Promise.all([
      changeReview(action),
      changeReview(action),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
    const [later] = await reviewRows();
    assert.equal(later.due, Date.parse("2099-07-20T03:30Z"));
    const complete = {
      ...action,
      revision: later.revision,
      expectedDue: later.due,
      postpone: null,
    };
    assert.equal((await changeReview(complete)).status, 200);
    assert.equal((await changeReview(complete)).status, 409);
    assert.equal((await reviewRows())[0].completed, true);
    assert.equal(
      (
        await postSchedule({
          ...enabled,
          revision: 2,
          review: { ...enabled.review, enabled: false },
        })
      ).status,
      200,
    );
    assert.deepEqual(await reviewRows(), []);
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
    const page = (body, origin = base) =>
      fetch(base + "/api/inbox/page", {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    const input = {
      filter: "Archived",
      term: "requested",
      source: "",
      page: 1,
    };
    assert.equal((await page(input, "https://invalid.test")).status, 403);
    assert.equal((await page({ ...input, page: 0 })).status, 400);
    const mail = await (await page(input)).json();
    assert.equal(mail.rows[0].id, msg.id);
    assert.ok(mail.rows[0].messageRevision);
    const summary = await (await request("GET", "?view=summary")).json();
    assert.equal(summary.counts.Archived, 1);
    assert.ok(!summary.items.some((i) => i.id === msg.id));
    const opened = await (
      await request("GET", "?view=summary&selected=" + msg.id)
    ).json();
    assert.ok(opened.items.some((i) => i.id === msg.id && i.messageRevision));
    const lookup = (body, origin = base) =>
      fetch(base + "/api/inbox/lookup", {
        method: "POST",
        headers: { origin, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    assert.equal((await lookup([msg.id], "https://invalid.test")).status, 403);
    assert.equal(
      (await lookup(["1", "2", "3", "4", "5", "6", "7"])).status,
      400,
    );
    const lookedUp = await (await lookup([msg.id, task.id, "missing"])).json();
    assert.equal(lookedUp.length, 1);
    assert.equal(lookedUp[0].id, msg.id);
    assert.ok(lookedUp[0].messageRevision);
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
      const history = checkDb.prepare(
        "SELECT value FROM preferences WHERE name=?",
      );
      for (const [rev, previous] of [
        [2, entry],
        [3, shortened],
        [5, override],
      ]) {
        const snapshot = JSON.parse(
          history.get("scheduleExceptionHistory." + rev).value,
        );
        assert.deepEqual(snapshot.previous, previous);
        assert.ok(Number.isFinite(Date.parse(snapshot.replacedAt)));
      }
      assert.equal(
        checkDb.prepare("PRAGMA journal_mode").get().journal_mode,
        "wal",
      );
    } finally {
      checkDb.close();
    }
    await start(undefined, "1");
    assert.equal((await readPlan()).zone, "Asia/Tokyo");
    assert.equal((await writeTime({ ...settings, revision: 1 })).status, 503);
    const api = (path, method = "GET", body = {}) =>
      fetch(base + "/api/" + path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: method === "GET" ? undefined : JSON.stringify(body),
      });
    assert.equal(
      (await (await api("features")).json()).releaseMaintenance,
      true,
    );
    for (const path of [
      "plan",
      "items",
      "activity",
      "privacy/review",
      "status",
      "watch",
      "accounts",
    ])
      assert.equal((await api(path)).status, 200);
    assert.equal(
      (
        await api("inbox/page", "POST", {
          filter: "Inbox",
          term: "",
          source: "",
          page: 1,
        })
      ).status,
      200,
    );
    assert.equal((await api("inbox/lookup", "POST", [msg.id])).status, 200);
    for (const path of [
      "sync",
      "capture",
      "items",
      "activity",
      "inbox/tasks",
      "inbox/purge",
      "quiet",
      "rules",
      "work",
      "push/test",
      "workspace-time",
      "working-schedule",
      "schedule-exception",
      "travel",
      "weekly-review",
    ])
      assert.equal((await api(path, "POST")).status, 503);
    assert.equal((await api("work")).status, 503);
    assert.equal((await request("DELETE", "/" + task.id)).status, 503);
    const preview = await (await api("privacy/review")).json();
    if (!preview.ready)
      assert.equal(
        (
          await api("privacy/review/apply", "POST", {
            backupVerified: true,
            revision: preview.revision,
          })
        ).status,
        200,
      );
    const find = async () =>
      (await (await request("GET")).json()).find((i) => i.id === project.id);
    const before = await find();
    const privacyChange = { mode: "private", revision: before.access.revision };
    assert.equal(
      (
        await request("PATCH", "/" + project.id, {
          title: "changed",
          privacyChange,
        })
      ).status,
      503,
    );
    assert.equal(
      (await request("PATCH", "/" + project.id, { privacyChange })).status,
      200,
    );
    const after = await find();
    assert.equal(after.access.mode, "private");
    assert.deepEqual({ ...after, access: before.access }, before);
    await stop();
    await start(undefined, "0", "1");
    assert.equal((await api("work")).status, 503);
    assert.equal((await api("activity", "POST")).status, 503);
    assert.ok(!(await (await api("features")).json()).releaseMaintenance);
    await stop();
    await start();
    const workRes = await api("work");
    assert.equal(workRes.status, 200);
    assert.equal(workRes.headers.get("X-Orbit-Time-Zone"), "Asia/Tokyo");
    const workItems = await workRes.json();
    assert.ok(!workItems.some((i) => i.id === msg.id || i.kind === "message"));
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
test("release maintenance rejects invalid flags and missing, empty or unexpected databases", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-target-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.throws(() => releaseMaintenance(null, "true"), /must be 0 or 1/);
  assert.throws(() => checkReleaseTarget(undefined), /ORBIT_DATA/);
  assert.throws(() => checkReleaseTarget(dir));
  const file = join(dir, "orbit.db");
  assert.equal(existsSync(file), false);
  const db = new DatabaseSync(file);
  db.close();
  assert.throws(() => checkReleaseTarget(dir), /schema/);
});
