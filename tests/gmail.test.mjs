import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { sync } from "../src/server/providers.mjs";
import { migrate, SCHEMA_VERSION } from "../src/server/db/migrations.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "orbit-gmail-"));
  const file = join(dir, "test.db");
  let db = new DatabaseSync(file);
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  db.exec(
    "CREATE TABLE imports(id TEXT PRIMARY KEY);CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT NOT NULL);PRAGMA user_version=2",
  );
  const key = createHash("sha256")
    .update(JSON.stringify(["", "Gmail", "old"]))
    .digest("hex");
  db.prepare("INSERT INTO imports VALUES(?)").run(key);
  db.prepare("INSERT INTO items VALUES(?,?)").run(
    key,
    JSON.stringify({ archived: true, triage: "Waiting" }),
  );
  assert.equal(migrate(db), SCHEMA_VERSION);
  const f = {
    address: "first@example.test",
    head: "90071992547409931",
    calls: [],
    progress: [],
    list: () => ({ messages: [{ id: "old" }] }),
    history: () => ({ historyId: f.head }),
    get db() {
      return db;
    },
    restart() {
      db.close();
      db = new DatabaseSync(file);
      migrate(db);
    },
    rows: () =>
      db
        .prepare("SELECT data FROM items")
        .all()
        .map((r) => JSON.parse(r.data)),
    async pull() {
      const status = await sync(
        async (item) => {
          if (f.fail === item.title) throw Error("disk");
          if (
            db.prepare("INSERT OR IGNORE INTO imports VALUES(?)").run(item.id)
              .changes
          )
            db.prepare("INSERT INTO items VALUES(?,?)").run(
              item.id,
              JSON.stringify(item),
            );
        },
        { GOOGLE_ACCESS_TOKEN: "fixture", ORBIT_DISABLE: "Calendar" },
        undefined,
        { db, progress: (s) => f.progress.push(s) },
      );
      return status.Gmail;
    },
  };
  t.mock.method(globalThis, "fetch", async (raw) => {
    const u = new URL(raw);
    f.calls.push(u);
    const p = u.searchParams;
    if (u.pathname.endsWith("/profile"))
      return Response.json({ emailAddress: f.address, historyId: f.head });
    if (u.pathname.endsWith("/history")) {
      const res = f.history(p);
      return res instanceof Response ? res : Response.json(res);
    }
    if (u.pathname.endsWith("/messages")) {
      const page = f.list(p);
      return page instanceof Response ? page : Response.json(page);
    }
    const id = u.pathname.split("/").pop();
    if (f.metadata) return Response.json(f.metadata(id));
    if (id === "gone") return new Response(null, { status: 404 });
    return Response.json({
      id,
      labelIds: id === "sent" ? ["SENT"] : ["INBOX"],
      internalDate: "1700000000000",
      payload: {
        headers: [{ name: "Subject", value: id }],
        body: { data: "never import" },
      },
    });
  });
  return f;
}
const changes = (...ids) => ({
  messagesAdded: ids.map((id) => ({ message: { id } })),
});

test("Gmail catches up across duplicate history pages without losing local decisions", async (t) => {
  const f = fixture(t);
  assert.equal(await f.pull(), "Synced · 1");
  f.restart();
  const start = f.head;
  f.head = "90071992547409939";
  const ids = Array.from({ length: 25 }, (_, i) => "m" + i);
  f.history = (p) =>
    p.has("pageToken")
      ? {
          historyId: f.head,
          history: [
            changes(...ids.slice(10), "gone", "sent", "old"),
            { labelsAdded: [{ labelIds: ["INBOX"], message: { id: "m0" } }] },
          ],
        }
      : {
          historyId: f.head,
          history: [changes(...ids.slice(0, 15))],
          nextPageToken: "next +/",
        };
  assert.equal(await f.pull(), "Synced · 26");
  assert.equal(f.rows().length, 26);
  assert.equal(f.rows()[1].created, "2023-11-14T22:13:20.000Z");
  assert.deepEqual(f.rows()[0], { archived: true, triage: "Waiting" });
  assert.ok(!JSON.stringify(f.rows()).includes("never import"));
  const history = f.calls.filter((u) => u.pathname.endsWith("/history"));
  assert.deepEqual(
    history.map((u) => u.searchParams.get("startHistoryId")),
    [start, start],
  );
  assert.equal(history[1].searchParams.get("pageToken"), "next +/");
  assert.equal(f.calls.filter((u) => u.pathname.endsWith("/m11")).length, 1);
  assert.equal(
    f.db.prepare("SELECT history FROM gmail_sync").get().history,
    f.head,
  );
  assert.ok(f.progress.length >= 5);
  for (const url of f.calls.filter((u) => u.pathname.includes("/messages/"))) {
    assert.equal(url.searchParams.get("format"), "metadata");
    assert.deepEqual(url.searchParams.getAll("metadataHeaders"), [
      "From",
      "Subject",
      "Date",
    ]);
  }
});

test("Gmail retries partial writes and never advances on failed or cyclic history", async (t) => {
  const f = fixture(t);
  await f.pull();
  const start = f.head;
  f.history = () => ({
    historyId: "90071992547409932",
    history: [changes("a", "b")],
  });
  f.fail = "b";
  assert.equal(await f.pull(), "Sync failed");
  f.restart();
  assert.equal(
    f.db.prepare("SELECT history FROM gmail_sync").get().history,
    start,
  );
  f.fail = null;
  assert.equal(await f.pull(), "Synced · 2");
  assert.equal(f.rows().length, 3);
  f.history = () => ({ historyId: "90071992547409933", nextPageToken: "loop" });
  assert.equal(await f.pull(), "Sync failed");
  assert.equal(
    f.db.prepare("SELECT history FROM gmail_sync").get().history,
    "90071992547409932",
  );
});

test("expired history restarts the inbox, resumes pages across restarts and isolates accounts", async (t) => {
  const f = fixture(t);
  await f.pull();
  f.history = () => new Response(null, { status: 404 });
  f.head = "90071992547409935";
  f.list = () => ({
    messages: [{ id: "old" }, { id: "shared" }],
    nextPageToken: "more",
  });
  assert.match(await f.pull(), /Catching up/);
  f.restart();
  f.history = () => ({
    historyId: f.head,
    history: [
      { labelsAdded: [{ labelIds: ["INBOX"], message: { id: "arrived" } }] },
    ],
  });
  f.list = (p) => ({
    messages: [{ id: p.get("pageToken") === "more" ? "older" : "wrong" }],
  });
  assert.equal(await f.pull(), "Synced · 2");
  assert.deepEqual(
    f
      .rows()
      .slice(1)
      .map((r) => r.title),
    ["shared", "arrived", "older"],
  );
  f.address = "second@example.test";
  f.head = "12";
  f.list = () => ({ messages: [{ id: "shared" }] });
  assert.equal(await f.pull(), "Synced · 1");
  assert.equal(f.rows().length, 5);
  f.address = "FIRST@example.test";
  f.head = "90071992547409936";
  f.history = (p) => ({
    historyId: p.get("startHistoryId") === "90071992547409935" ? f.head : "0",
  });
  assert.equal(await f.pull(), "Synced · 0");
  const states = f.db.prepare("SELECT * FROM gmail_sync").all();
  assert.equal(states.length, 2);
  assert.ok(!JSON.stringify(states).includes("@"));
});

test("missing selected headers and timestamps do not block catch-up or create epoch dates", async (t) => {
  const f = fixture(t);
  f.list = () => ({ messages: [{ id: "blank" }, { id: "missing" }] });
  f.metadata = (id) => ({
    id,
    labelIds: ["INBOX"],
    internalDate: id === "blank" ? "" : null,
    payload: id === "blank" ? { headers: [null, {}] } : {},
  });
  assert.equal(await f.pull(), "Synced · 2");
  for (const item of f.rows().slice(1)) {
    assert.equal(item.title, "(No subject)");
    assert.equal(item.created, undefined);
  }
});
test("bounded history resumes after empty pages and preserves inbox paging across restarts", async (t) => {
  const f = fixture(t);
  f.list = () => ({ nextPageToken: "backfill" });
  await f.pull();
  f.head = "90071992547409999";
  f.history = (p) => ({
    historyId: f.head,
    nextPageToken: String(Number(p.get("pageToken")) + 1),
  });
  assert.match(await f.pull(), /Catching up/);
  f.restart();
  const mid = "90071992547409944";
  f.history = (p) => {
    const n = Number(p.get("pageToken"));
    return {
      historyId: f.head,
      history: [{ id: mid, ...changes("recent") }],
      nextPageToken: String(n + 1),
    };
  };
  assert.match(await f.pull(), /Catching up/);
  const calls = f.calls.filter((u) => u.pathname.endsWith("/history"));
  assert.equal(calls.length, 6);
  assert.equal(calls[3].searchParams.get("pageToken"), "3");
  assert.ok(calls.every((u) => u.searchParams.get("maxResults") === "50"));
  f.restart();
  f.history = (p) => ({
    historyId: p.get("startHistoryId") === mid ? f.head : "0",
  });
  f.list = (p) => ({
    messages: [{ id: p.get("pageToken") === "backfill" ? "older" : "wrong" }],
  });
  assert.equal(await f.pull(), "Synced · 1");
  assert.deepEqual(
    f
      .rows()
      .slice(1)
      .map((r) => r.title),
    ["recent", "older"],
  );
});
for (const status of [400, 404])
  test("stale inbox page " + status + " restarts safely", async (t) => {
    const f = fixture(t);
    f.list = () => ({ messages: [{ id: "old" }], nextPageToken: "expired" });
    await f.pull();
    f.list = (p) =>
      p.has("pageToken")
        ? new Response(null, { status })
        : { messages: [{ id: "old" }, { id: "fresh" }] };
    assert.equal(await f.pull(), "Synced · 2");
    assert.equal(f.rows().length, 2);
    assert.equal(f.db.prepare("SELECT page FROM gmail_sync").get().page, "");
  });

test("a failed later history page resumes at the last applied change, not the mailbox head", async (t) => {
  const f = fixture(t);
  await f.pull();
  const mid = "90071992547409932";
  f.head = "90071992547409935";
  f.history = (p) =>
    p.has("pageToken")
      ? new Response(null, { status: 429 })
      : {
          historyId: f.head,
          history: [{ id: mid, ...changes("first") }],
          nextPageToken: "after",
        };
  assert.equal(await f.pull(), "Rate limited");
  f.restart();
  assert.equal(
    f.db.prepare("SELECT history FROM gmail_sync").get().history,
    mid,
  );
  f.history = (p) => ({
    historyId: f.head,
    history: [changes(p.get("startHistoryId") === mid ? "second" : "wrong")],
  });
  assert.equal(await f.pull(), "Synced · 1");
  assert.deepEqual(
    f
      .rows()
      .slice(1)
      .map((r) => r.title),
    ["first", "second"],
  );
});

test("inbox pagination detects a cycle across restarts and can rebuild", async (t) => {
  const f = fixture(t);
  f.list = (p) => ({ nextPageToken: p.get("pageToken") === "a" ? "b" : "a" });
  assert.match(await f.pull(), /Catching up/);
  f.restart();
  assert.match(await f.pull(), /Catching up/);
  f.restart();
  assert.equal(await f.pull(), "Sync failed");
  f.list = (p) => ({
    messages: [{ id: p.has("pageToken") ? "wrong" : "restart" }],
  });
  assert.equal(await f.pull(), "Synced · 1");
  assert.equal(f.rows()[1].title, "restart");
});

test("expired history continuation retries the durable cursor without skipping arrivals", async (t) => {
  const f = fixture(t);
  const start = f.head;
  await f.pull();
  f.head = "90071992547409938";
  f.history = (p) => ({
    historyId: f.head,
    nextPageToken: String(Number(p.get("pageToken")) + 1),
  });
  assert.match(await f.pull(), /Catching up/);
  f.restart();
  const state = () =>
    f.db.prepare("SELECT history,resume FROM gmail_sync").get();
  const expired = state().resume;
  assert.ok(expired);
  assert.equal(state().history, start);
  const attempts = [];
  f.history = (p) => {
    const token = p.get("pageToken");
    attempts.push([p.get("startHistoryId"), token]);
    if (attempts.length === 2) return new Response(null, { status: 429 });
    return token
      ? new Response(null, { status: 400 })
      : { historyId: f.head, history: [changes("arrived")] };
  };
  assert.equal(await f.pull(), "Rate limited");
  f.restart();
  assert.equal(state().resume, "");
  assert.equal(state().history, start);
  assert.equal(await f.pull(), "Synced · 1");
  assert.deepEqual(attempts, [
    [start, expired],
    [start, null],
    [start, null],
  ]);
  f.restart();
  assert.equal(state().resume, "");
  assert.equal(state().history, f.head);
  assert.deepEqual(
    f
      .rows()
      .map((r) => r.title)
      .filter(Boolean),
    ["arrived"],
  );
});

test("rate-limited backfill replays committed arrivals once without overwriting triage", async (t) => {
  const f = fixture(t);
  const start = f.head;
  f.list = () => ({ messages: [{ id: "old" }], nextPageToken: "older" });
  assert.match(await f.pull(), /Catching up/);
  f.head = "90071992547409939";
  const cursors = [],
    pages = [];
  f.history = (p) => {
    cursors.push(p.get("startHistoryId"));
    return { historyId: f.head, history: [changes("new", "old")] };
  };
  f.list = (p) => {
    pages.push(p.get("pageToken"));
    return pages.length === 1
      ? new Response(null, { status: 429 })
      : { messages: [{ id: "earlier" }] };
  };
  assert.equal(await f.pull(), "Rate limited");
  f.restart();
  const titles = () =>
    f
      .rows()
      .map((r) => r.title)
      .filter(Boolean)
      .sort();
  assert.deepEqual(titles(), ["new"]);
  assert.equal(await f.pull(), "Synced · 3");
  f.restart();
  assert.deepEqual(cursors, [start, start]);
  assert.deepEqual(pages, ["older", "older"]);
  assert.deepEqual(titles(), ["earlier", "new"]);
  assert.equal(f.rows().length, 3);
  assert.deepEqual(
    f.rows().filter((r) => r.archived),
    [{ archived: true, triage: "Waiting" }],
  );
  const state = f.db.prepare("SELECT history,page FROM gmail_sync").get();
  assert.equal(state.history, f.head);
  assert.equal(state.page, "");
});
