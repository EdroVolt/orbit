import { assistantMaintenance } from "../src/server/maintenance.ts";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { restore } from "../src/cli/restore.mjs";
import { registerInboxRoutes } from "../src/server/routes/inbox.ts";
import {
  linkedDraft,
  linkedPayload,
} from "../src/client/features/editor/linkedTask.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync, backup } from "node:sqlite";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { migrate } from "../src/server/db/migrations.mjs";
import { createItemStore } from "../src/server/store.ts";
import { registerItemRoutes } from "../src/server/routes/items.ts";
import {
  previewPrivacy,
  applyPrivacy,
  privacyReady,
  restrict,
} from "../src/server/privacy.ts";

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(
    "CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT NOT NULL); PRAGMA user_version=3",
  );
  const store = createItemStore(db);
  const seed = (id, props = {}) =>
    store.save({ id, title: id, kind: "task", ...props });
  return { store, db, seed };
}
async function serve(t, store, pause) {
  const app = express();
  app.use(express.json());
  store.db.exec("CREATE TABLE activity(project TEXT)");
  const api = express.Router();
  assistantMaintenance(api, pause);
  registerItemRoutes(api, store);
  app.use("/api", api);
  registerInboxRoutes(api, store);
  app.use((err, _req, res, next) =>
    res.headersSent ? next(err) : res.sendStatus(500),
  );
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const call = (path, method = "GET", body) =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  return Object.assign(call, { port: String(server.address().port) });
}
const draft = { kind: "task", title: "example", source: "Assistant" };
test("migration blocks reads and writes, rejects stale previews and rolls back interrupted classification", async (t) => {
  const { store, db, seed } = fixture(t);
  seed("a", {
    source: "Gmail",
    url: "https://mail.google.com/mail/#all/42",
    done: true,
    archived: true,
    updated: "2024-01-01",
    notes: "sensitive",
  });
  seed("b", { source: "Slack", url: "https://team.slack.com/archives/C/p123" });
  seed("c", {
    source: "Gmail",
    url: "https://mail.google.com.example.test/mail/#all/42",
  });
  seed("d", { url: "https://teams.microsoft.com/l/message/chat/id" });
  seed("e", { notes: "someone@example.test" });
  const initial = previewPrivacy(db);
  assert.deepEqual(
    initial.matches.map((m) => m.evidence),
    ["strong", "strong", "moderate", "moderate"],
  );
  assert.doesNotMatch(JSON.stringify(initial), /sensitive|someone/);
  const dir = mkdtempSync(join(tmpdir(), "privacy-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "backup.db");
  await backup(db, path);
  migrate(db);
  const call = await serve(t, store);
  assert.equal((await call("work")).status, 503);
  assert.equal((await call("work", "POST", draft)).status, 503);
  assert.equal((await call("work/e", "PATCH", { done: true })).status, 503);
  assert.equal((await (await call("items")).json()).length, 5);
  seed("e", { title: "changed" });
  assert.throws(() => applyPrivacy(db, initial.revision), /Refresh/);
  const snapshot = () => db.prepare("SELECT * FROM items ORDER BY id").all();
  const before = snapshot();
  restrict(db, "c");
  const { revision } = previewPrivacy(db);
  db.exec(
    "CREATE TRIGGER interrupt BEFORE INSERT ON item_privacy WHEN NEW.id='b' BEGIN SELECT RAISE(ABORT,'stop'); END",
  );
  assert.throws(() => applyPrivacy(db, revision), /stop/);
  assert.equal(privacyReady(db), false);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM item_privacy").get().n, 1);
  db.exec("DROP TRIGGER interrupt");
  applyPrivacy(db, revision);
  assert.deepEqual(snapshot(), before);
  assert.deepEqual(
    (await (await call("work")).json()).map((i) => i.id).sort(),
    ["d", "e"],
  );
  assert.equal((await call("work/a", "PATCH", { done: false })).status, 404);
  db.exec(
    "UPDATE item_privacy SET reviewed=1,evidence='moderate' WHERE id='b';UPDATE privacy_state SET ready=0",
  );
  migrate(db);
  assert.throws(() => applyPrivacy(db, revision), /Refresh privacy preview/);
  applyPrivacy(db, previewPrivacy(db).revision);
  assert.equal(
    db.prepare("SELECT reviewed FROM item_privacy WHERE id='b'").get().reviewed,
    1,
  );
  assert.equal(
    db.prepare("SELECT evidence FROM item_privacy WHERE id='b'").get().evidence,
    "moderate",
  );
  const restored = new DatabaseSync(path);
  try {
    migrate(restored);
    assert.equal(privacyReady(restored), false);
    applyPrivacy(restored, initial.revision);
    assert.equal(privacyReady(restored), true);
  } finally {
    restored.close();
  }
});
test("work operations enforce current parent and record restrictions, including after owner edits", async (t) => {
  const { store, db, seed } = fixture(t);
  migrate(db);
  seed("hidden", { kind: "project" });
  seed("open", { kind: "project" });
  seed("child", { project: "hidden" });
  seed("single", { project: "open" });
  seed("orphan", { project: "missing" });
  seed("msg", { kind: "message" });
  seed("ok", { url: "https://example.test/private", project: "open" });
  restrict(db, "hidden");
  restrict(db, "single");
  const call = await serve(t, store);
  const work = async () => (await call("work")).json();
  assert.deepEqual(
    (await work()).map((i) => i.id),
    ["ok", "open"],
  );
  assert.equal((await (await call("items")).json()).length, 7);
  assert.equal((await work())[0].url, undefined);
  for (const id of ["hidden", "single", "child", "orphan", "msg", "absent"]) {
    assert.equal(
      (await call("work/" + id, "PATCH", { title: "changed" })).status,
      404,
    );
    assert.equal(
      (await call("work", "POST", { ...draft, project: id })).status,
      404,
    );
    assert.equal((await call("work/ok", "PATCH", { project: id })).status, 404);
  }
  for (const extra of [
    { restricted: false },
    { reviewed: true },
    { url: "https://example.test" },
    { kind: "message" },
  ]) {
    assert.equal(
      (await call("work", "POST", { ...draft, ...extra })).status,
      400,
    );
    assert.equal((await call("work/ok", "PATCH", extra)).status, 400);
  }
  assert.equal(
    (await call("work", "POST", { ...draft, project: "open" })).status,
    200,
  );
  const updated = await (await call("work/ok", "PATCH", { done: true })).json();
  assert.equal(updated.done, true);
  assert.equal(updated.url, undefined);
  assert.equal(store.get("ok").url, "https://example.test/private");
  assert.equal(
    (await call("items/child", "PATCH", { project: "open" })).status,
    200,
  );
  assert.equal(
    (await call("items/msg", "PATCH", { kind: "task" })).status,
    409,
  );
  restrict(db, "open");
  assert.equal((await call("work/ok", "PATCH", { done: false })).status, 404);
  assert.deepEqual(await work(), []);
  assert.equal(
    (await call("items/child", "PATCH", { project: "" })).status,
    200,
  );
  assert.deepEqual(await work(), []);
});

test("owner preview and confirmation bind the exact eligible project contents", async (t) => {
  const { store, db, seed } = fixture(t);
  migrate(db);
  const call = await serve(t, store);
  const create = async (body) => {
    const response = await call("items", "POST", body);
    assert.equal(response.status, 200);
    return response.json();
  };
  const project = (
    await create({
      kind: "project",
      title: "Research",
      privacyChange: { mode: "private" },
    })
  ).id;
  const owner = async (id) =>
    (await (await call("items")).json()).find((item) => item.id === id);
  const work = async () => await (await call("work")).json();
  const parent = (await owner(project)).access;
  assert.equal(parent.mode, "private");
  const child = (
    await create({
      ...draft,
      project,
      privacyChange: { parent: parent.revision, mode: "inherit" },
    })
  ).id;
  seed("decision", { kind: "decision", project, title: "Plan" });
  seed("private", { project });
  restrict(db, "private");
  seed("pending", { project });
  db.prepare(
    "INSERT INTO item_privacy(id,evidence) VALUES('pending','strong')",
  ).run();
  seed("message", { kind: "message", project });
  assert.deepEqual(await work(), []);
  const payload = {
    privacyChange: { revision: parent.revision, mode: "inherit" },
  };
  const save = (confirmation) =>
    call("items/" + project, "PATCH", {
      privacyChange: { ...payload.privacyChange, confirmation },
    });
  assert.equal((await save()).status, 409);
  const preview = async () =>
    (await call("privacy/preview/" + project, "POST", payload)).json();
  const initial = await preview();
  assert.deepEqual(initial.titles.sort(), ["Plan", "Research", "example"]);
  assert.deepEqual(await work(), []);
  seed("decision", {
    kind: "decision",
    project,
    title: "Plan",
    notes: "new content",
  });
  assert.equal((await save(initial.revision)).status, 409);
  assert.equal((await owner(project)).access.mode, "private");
  const current = await preview();
  assert.equal((await save(current.revision)).status, 200);
  const visible = await work();
  assert.deepEqual(visible.map((i) => i.title).sort(), current.titles.sort());
  assert.equal(
    visible.some((item) => "access" in item || "privacyChange" in item),
    false,
  );
  assert.equal((await owner(child)).access.visible, true);
  assert.equal((await owner("private")).access.visible, false);
  assert.equal((await owner("pending")).access.pending, true);
  assert.equal((await save(current.revision)).status, 409);
  assert.equal(
    (
      await call("work/" + child, "PATCH", {
        privacyChange: { mode: "private" },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await call("work", "POST", {
        ...draft,
        privacyChange: { mode: "private" },
      })
    ).status,
    400,
  );
});

test("moving and sharing individual work rejects stale destinations and changed drafts", async (t) => {
  const { store, db, seed } = fixture(t);
  migrate(db);
  seed("p", { kind: "project" });
  seed("q", { kind: "project" });
  seed("a", { kind: "update", project: "p" });
  restrict(db, "p");
  const call = await serve(t, store);
  const access = async (id) =>
    (await (await call("items")).json()).find((i) => i.id === id).access;
  const move = {
    project: "q",
    privacyChange: {
      revision: (await access("a")).revision,
      mode: "private",
      parent: (await access("q")).revision,
    },
  };
  seed("q", { kind: "project", title: "renamed" });
  assert.equal((await call("items/a", "PATCH", move)).status, 409);
  assert.equal(store.get("a").project, "p");
  move.privacyChange.parent = (await access("q")).revision;
  assert.equal((await call("items/a", "PATCH", move)).status, 200);
  assert.equal((await access("a")).visible, false);
  const share = {
    privacyChange: {
      mode: "inherit",
      revision: (await access("a")).revision,
      parent: move.privacyChange.parent,
    },
  };
  const preview = await (await call("privacy/preview/a", "POST", share)).json();
  share.privacyChange.confirmation = preview.revision;
  assert.equal(
    (await call("items/a", "PATCH", { ...share, notes: "changed" })).status,
    409,
  );
  assert.equal((await call("items/a", "PATCH", share)).status, 200);
  assert.equal((await access("a")).visible, true);
  const old = await access("a");
  assert.equal(
    (
      await call("items/a", "PATCH", {
        privacyChange: {
          mode: "private",
          revision: old.revision,
          parent: move.privacyChange.parent,
        },
      })
    ).status,
    200,
  );
  assert.equal((await call("work/a", "PATCH", { title: "no" })).status, 404);
  assert.equal(
    (
      await call("items/a", "PATCH", {
        privacyChange: {
          mode: "inherit",
          revision: old.revision,
          parent: move.privacyChange.parent,
        },
      })
    ).status,
    409,
  );
  assert.equal((await access("a")).visible, false);
});

test("linked tasks are private by default, preserve import identity and survive independent deletion", async (t) => {
  const { db, store, seed } = fixture(t);
  migrate(db);
  const call = await serve(t, store);
  const original = seed("mail", {
    kind: "message",
    title: "Original subject",
    source: "Gmail",
    notes: "sender@example.test",
    url: "https://example.test/mail",
    triage: "Waiting",
  });
  db.exec("INSERT INTO imports VALUES('mail')");
  const owner = async () => (await call("items")).json();
  const source = async () => (await owner()).find((i) => i.id === "mail");
  const first = linkedDraft(await source());
  assert.equal(first.title, "");
  assert.equal(first.notes, "");
  assert.equal(first.link.archive, true);
  assert.deepEqual(store.get("mail"), original);
  const payload = linkedPayload({
    ...first,
    title: "Prepare summary",
    privacyChange: { mode: "private" },
  });
  const post = (body) => call("inbox/tasks", "POST", body);
  assert.equal(
    (await post({ ...payload, task: { ...payload.task, url: original.url } }))
      .status,
    400,
  );
  db.exec(
    "CREATE TRIGGER fail_archive BEFORE INSERT ON items WHEN NEW.id='mail' BEGIN SELECT RAISE(ABORT,'stop'); END",
  );
  assert.equal((await post(payload)).status, 500);
  assert.deepEqual(store.get("mail"), original);
  for (const table of ["inbox_links", "item_privacy"])
    assert.equal(db.prepare("SELECT COUNT(*) n FROM " + table).get().n, 0);
  assert.equal((await owner()).length, 1);
  db.exec("DROP TRIGGER fail_archive");
  const saved = await (await post(payload)).json();
  assert.equal(saved.source, "You");
  assert.equal(saved.done, false);
  assert.equal(saved.archived, false);
  assert.equal(saved.triage, "Automatic");
  assert.equal((await (await post(payload)).json()).id, saved.id);
  assert.equal(
    (await post({ ...payload, request: crypto.randomUUID() })).status,
    409,
  );
  assert.equal((await post({ ...payload, archive: false })).status, 409);
  assert.deepEqual(await (await call("work")).json(), []);
  const mail = await source();
  assert.equal(mail.archived, true);
  assert.equal(mail.notes, original.notes);
  assert.deepEqual(mail.linkedTasks, [saved.id]);
  assert.equal(
    (await owner()).find((i) => i.id === saved.id).originalMessage,
    "mail",
  );
  assert.equal(
    db.prepare("INSERT OR IGNORE INTO imports VALUES('mail')").run().changes,
    0,
  );
  const second = await (
    await post({
      ...payload,
      request: crypto.randomUUID(),
      revision: mail.messageRevision,
      task: { title: "Check figures" },
    })
  ).json();
  assert.equal((await source()).linkedTasks.length, 2);
  assert.equal((await call("items/" + second.id, "DELETE")).status, 200);
  assert.deepEqual((await source()).linkedTasks, [saved.id]);
  assert.equal((await call("items/mail", "DELETE")).status, 200);
  assert.equal((await owner())[0].originalMessage, undefined);
  assert.equal(store.get(saved.id).title, "Prepare summary");
  assert.equal((await post(payload)).status, 409);
  assert.equal(
    db
      .prepare(
        "SELECT count(*) n FROM inbox_links WHERE message IS NOT NULL OR task IS NOT NULL",
      )
      .get().n,
    0,
  );
});

test("shared linked task requires current confirmation and exposes no private metadata, even after purge", async (t) => {
  const { db, store, seed } = fixture(t);
  migrate(db);
  const call = await serve(t, store);
  const original = seed("private-source", {
    kind: "message",
    title: "Confidential",
    notes: "Sender details",
    source: "Outlook",
    url: "https://example.test/mail",
  });
  seed("team", { kind: "project" });
  const items = await (await call("items")).json();
  const payload = {
    message: original.id,
    revision: items.find((i) => i.id === original.id).messageRevision,
    request: crypto.randomUUID(),
    mode: "inherit",
    archive: false,
    parent: items.find((i) => i.id === "team").access.revision,
    task: { title: "Review agenda", project: "team" },
  };
  const post = (body) => call("inbox/tasks", "POST", body);
  assert.equal((await post(payload)).status, 409);
  const preview = await (
    await call("inbox/tasks/preview", "POST", payload)
  ).json();
  assert.deepEqual(preview.titles, ["Review agenda"]);
  assert.equal(
    (
      await post({
        ...payload,
        confirmation: preview.revision,
        task: { ...payload.task, notes: "changed" },
      })
    ).status,
    409,
  );
  const task = await (
    await post({ ...payload, confirmation: preview.revision })
  ).json();
  const retry = await (
    await call("inbox/tasks/preview", "POST", payload)
  ).json();
  assert.deepEqual(retry, preview);
  assert.equal(
    (await (await post({ ...payload, confirmation: retry.revision })).json())
      .id,
    task.id,
  );
  assert.deepEqual(store.get(original.id), original);
  const work = await (await call("work")).json();
  assert.ok(work.some((i) => i.id === task.id));
  assert.doesNotMatch(
    JSON.stringify(work),
    /Confidential|Sender details|Outlook|example.test|private-source|originalMessage|linkedTasks|messageRevision/,
  );
  store.save({ ...original, archived: true, updated: "2000-01-01" });
  assert.equal(
    (
      await call("inbox/purge", "POST", {
        mode: "purge-archived",
        olderThanDays: 30,
      })
    ).status,
    200,
  );
  assert.equal(store.get(original.id), null);
  assert.equal(store.get(task.id).title, "Review agenda");
  assert.equal(
    db.prepare("SELECT message FROM inbox_links").get().message,
    null,
  );
});

test("schema 4 upgrade and backup recovery preserve privacy without inventing inbox links", async (t) => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
 CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE item_privacy(id TEXT PRIMARY KEY,restricted INTEGER,evidence TEXT,reviewed INTEGER);
 INSERT INTO item_privacy VALUES('old',1,'strong',0);
 CREATE TABLE privacy_state(singleton INTEGER PRIMARY KEY,ready INTEGER);
 INSERT INTO privacy_state VALUES(1,1);
 PRAGMA user_version=4;`);
  const store = createItemStore(db);
  store.save({ id: "old", kind: "task", title: "Same title" });
  store.save({ id: "mail", kind: "message", title: "Same title" });
  const before = db.prepare("SELECT * FROM items ORDER BY id").all();
  const dir = mkdtempSync(join(tmpdir(), "orbit-links-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "prior.db");
  await backup(db, path);
  const restored = new DatabaseSync(path);
  try {
    for (const target of [db, restored]) {
      migrate(target);
      migrate(target);
      assert.deepEqual(
        target.prepare("SELECT * FROM items ORDER BY id").all(),
        before,
      );
      assert.equal(
        target.prepare("SELECT count(*) n FROM inbox_links").get().n,
        0,
      );
      assert.equal(
        target
          .prepare("SELECT restricted FROM item_privacy WHERE id='old'")
          .get().restricted,
        1,
      );
    }
  } finally {
    restored.close();
  }
});

test("owner review gates migration, rejects stale sharing and never releases multiple or independently private tasks", async (t) => {
  const { store, db, seed } = fixture(t);
  const strong = {
    source: "Gmail",
    url: "https://mail.google.com/mail/#all/42",
    notes: "private marker",
  };
  seed("team", { kind: "project" });
  seed("closed", { kind: "project" });
  seed("completed", { ...strong, project: "team", done: true, archived: true });
  seed("unrelated", strong);
  seed("individual", strong);
  seed("child", { ...strong, project: "closed" });
  seed("possible", { source: "Gmail" });
  seed("ordinary", { notes: "only@example.test" });
  migrate(db);
  restrict(db, "individual");
  restrict(db, "closed");
  const call = await serve(t, store);
  const review = async () => (await call("privacy/review")).json();
  const post = (action, body) => call("privacy/review/" + action, "POST", body);
  const work = async () =>
    (await (await call("work")).json()).map((i) => i.id).sort();
  const initial = await review();
  assert.equal(initial.ready, false);
  assert.equal(initial.entries.length, 5);
  assert.equal(
    initial.entries.filter((e) => e.evidence === "strong").length,
    4,
  );
  assert.equal(
    (await post("apply", { revision: initial.revision })).status,
    400,
  );
  seed("team", { kind: "project", title: "Updated" });
  assert.equal(
    (await post("apply", { revision: initial.revision, backupVerified: true }))
      .status,
    409,
  );
  assert.equal((await call("work")).status, 503);
  const approval = {
    revision: (await review()).revision,
    backupVerified: true,
  };
  const items = () => db.prepare("SELECT * FROM items ORDER BY id").all();
  const before = items();
  assert.equal((await post("apply", approval)).status, 200);
  assert.deepEqual(items(), before);
  assert.deepEqual(await work(), ["ordinary", "possible", "team"]);
  const target = async (id) => ({
    id,
    revision: (await review()).entries.find((i) => i.id === id).revision,
  });
  const unrelated = {
    target: await target("unrelated"),
    decision: "unrelated",
  };
  assert.equal((await post("decide", unrelated)).status, 400);
  const preview = await (await post("preview", unrelated)).json();
  assert.equal(preview.visible, true);
  assert.equal(preview.task.url, undefined);
  assert.equal(preview.task.notes, "private marker");
  assert.equal(
    (await call("work/unrelated", "PATCH", { done: true })).status,
    404,
  );
  assert.equal(
    (await call("items/unrelated", "PATCH", { notes: "Redacted" })).status,
    200,
  );
  assert.equal(
    (await post("decide", { ...unrelated, confirmation: preview.confirmation }))
      .status,
    409,
  );
  for (const [id, decision, visible] of [
    ["unrelated", "unrelated", true],
    ["child", "inherit", false],
    ["individual", "unrelated", false],
  ]) {
    const body = { target: await target(id), decision };
    const result = await (await post("preview", body)).json();
    assert.equal(result.visible, visible);
    assert.equal(
      (await post("decide", { ...body, confirmation: result.confirmation }))
        .status,
      200,
    );
    assert.equal((await work()).includes(id), visible);
    assert.equal(
      (await post("decide", { ...body, confirmation: result.confirmation }))
        .status,
      409,
    );
  }
  const targets = [await target("possible"), await target("completed")];
  assert.equal(
    (await post("decide", { decision: "inherit", targets })).status,
    400,
  );
  assert.equal(
    (
      await post("decide", {
        decision: "private",
        targets: [targets[0], { ...targets[1], revision: "stale" }],
      })
    ).status,
    409,
  );
  assert.ok((await work()).includes("possible"));
  assert.equal(
    (await post("decide", { decision: "private", targets })).status,
    200,
  );
  assert.deepEqual(await work(), ["ordinary", "team", "unrelated"]);
  assert.equal((await post("apply", approval)).status, 200);
  assert.ok((await review()).entries.every((row) => row.reviewed));
  assert.equal(
    (await call("work/possible", "PATCH", { reviewed: true })).status,
    404,
  );
  assert.equal(
    (await call("work/ordinary", "PATCH", { decision: "inherit" })).status,
    400,
  );
  assert.equal(
    (await call("work/ordinary", "PATCH", { done: true })).status,
    200,
  );
});

test("restore holds access across restart and preserves owner decisions, links and backup", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "phase-one-"));
  const path = join(dir, "original.db");
  const source = new DatabaseSync(path);
  migrate(source);
  const store = createItemStore(source);
  store.save({ kind: "task", id: "task", title: "Protected" });
  store.save({ kind: "message", id: "mail", title: "Inbox" });
  store.save({ kind: "task", id: "pending", title: "Pending" });
  source.exec(
    "INSERT INTO item_privacy(id,restricted,evidence,reviewed,decision) VALUES('task',1,'strong',1,'private'),('pending',0,'strong',0,NULL); INSERT INTO inbox_links VALUES('key','stamp','task','mail')",
  );
  source.close();
  const destination = join(dir, "restore");
  restore(path, destination);
  const original = new DatabaseSync(path, { readOnly: true });
  try {
    assert.equal(privacyReady(original), true);
  } finally {
    original.close();
  }
  const db = new DatabaseSync(join(destination, "orbit.db"));
  migrate(db);
  assert.equal(privacyReady(db), false);
  applyPrivacy(db, previewPrivacy(db).revision);
  db.close();
  const reopened = new DatabaseSync(join(destination, "orbit.db"));
  t.after(() => reopened.close());
  migrate(reopened);
  const call = await serve(t, createItemStore(reopened));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  assert.deepEqual(await (await call("work")).json(), []);
  const review = await (await call("privacy/review")).json();
  assert.equal(review.entries.find((i) => i.id === "task").decision, "private");
  assert.equal(review.entries.find((i) => i.id === "pending").reviewed, false);
  assert.equal(
    (await (await call("items")).json()).find((i) => i.id === "task")
      .originalMessage,
    "mail",
  );
});
test("real MCP bridge sees only eligible task counts and search results throughout review", async (t) => {
  const { db, store, seed } = fixture(t);
  seed("public", { title: "Report deadline", project: "team" });
  seed("team", { kind: "project" });
  seed("private", { kind: "project", title: "Private marker" });
  seed("held", {
    title: "Report",
    notes: "Private marker",
    project: "team",
    source: "Gmail",
    url: "https://mail.google.com/mail/#all/1",
    due: "2020-01-01T00:00:00Z",
  });
  seed("inbox", { kind: "message", title: "Private marker" });
  migrate(db);
  restrict(db, "private");
  const call = await serve(t, store);
  assert.ok(Number(call.port) > 0);
  const client = new Client({ name: "synthetic-privacy-review", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL("../src/mcp/mcp.ts", import.meta.url))],
      env: {
        ORBIT_MCP_PORT: call.port,
        SystemRoot: process.env.SystemRoot || "",
      },
    }),
  );
  t.after(() => client.close());
  const tool = (name, args) => client.callTool({ name, arguments: args });
  const read = async (name, args) => {
    const result = await tool(name, args);
    assert.notEqual(result.isError, true);
    assert.doesNotMatch(
      result.content[0].text,
      /Private marker|originalMessage|messageRevision|linkedTasks/,
    );
    return JSON.parse(result.content[0].text);
  };
  assert.equal((await tool("orbit_list", {})).isError, true);
  assert.equal((await tool("orbit_record", draft)).isError, true);
  const state = await (await call("privacy/review")).json();
  assert.equal(
    (
      await call("privacy/review/apply", "POST", {
        backupVerified: true,
        revision: state.revision,
      })
    ).status,
    200,
  );
  assert.deepEqual(
    (await read("orbit_list", { kind: "task", limit: 1 })).map((x) => x.id),
    ["public"],
  );
  assert.deepEqual(
    (await read("orbit_search", { query: "Report", limit: 1 })).map(
      (x) => x.id,
    ),
    ["public"],
  );
  const brief = await read("orbit_brief", { project: "team" });
  assert.equal(brief.openCount, 1);
  assert.equal(brief.overdueCount, 0);
  assert.equal(
    (await tool("orbit_update", { id: "held", title: "Blocked" })).isError,
    true,
  );
  assert.equal(
    (await tool("orbit_record", { ...draft, project: "private" })).isError,
    true,
  );
  const created = await read("orbit_record", { ...draft, project: "team" });
  for (const done of [true, false])
    assert.equal(
      (await read("orbit_complete", { id: created.id, done })).done,
      done,
    );
  const message = (await (await call("items")).json()).find(
    (i) => i.id === "inbox",
  );
  const linked = {
    message: message.id,
    request: crypto.randomUUID(),
    revision: message.messageRevision,
    task: { title: "Check report", project: "team" },
    parent: (await (await call("items")).json()).find((i) => i.id === "team")
      .access.revision,
    mode: "inherit",
  };
  const preview = await (
    await call("inbox/tasks/preview", "POST", linked)
  ).json();
  assert.equal(
    (
      await call("inbox/tasks", "POST", {
        ...linked,
        confirmation: preview.revision,
      })
    ).status,
    200,
  );
  assert.equal((await read("orbit_brief", { project: "team" })).openCount, 3);
  restrict(db, "team");
  assert.deepEqual(await read("orbit_list", {}), []);
  assert.equal(
    (await tool("orbit_complete", { id: created.id, done: true })).isError,
    true,
  );
});
test("maintenance outlasts migration approval and keeps owner review available", async (t) => {
  const { db, store, seed } = fixture(t);
  seed("normal");
  migrate(db);
  assert.throws(() => assistantMaintenance(express.Router(), "false"));
  const call = await serve(t, store, "1");
  const check = async () => {
    for (const [path, method] of [
      ["work", "GET"],
      ["WORK/", "POST"],
      ["work/normal", "PATCH"],
      ["activity", "POST"],
    ])
      assert.equal(
        (await call(path, method, method === "GET" ? undefined : draft)).status,
        503,
      );
  };
  await check();
  const preview = await (await call("privacy/review")).json();
  assert.equal(preview.ready, false);
  assert.equal(
    (
      await call("privacy/review/apply", "POST", {
        backupVerified: true,
        revision: preview.revision,
      })
    ).status,
    200,
  );
  assert.equal((await (await call("privacy/review")).json()).ready, true);
  await check();
  assert.equal(store.get("normal").title, "normal");
});

test("Calendar root links retain strong protection without accepting unrelated Google hosts", (t) => {
  const { seed, db } = fixture(t);
  for (const [id, url] of Object.entries({
    a: "https://www.google.com/calendar?eid=42",
    b: "https://www.google.com/calendar#event",
    c: "https://www.google.com/calendar/event",
    d: "https://other.www.google.com/search",
    e: "https://www.google.com/calendarish",
  }))
    seed(id, { source: "Calendar", url });
  assert.deepEqual(
    previewPrivacy(db).matches.map((m) => m.evidence),
    ["strong", "strong", "strong", "moderate", "moderate"],
  );
});

test("owner PATCH rejects inconsistent identities without overwriting another row", async (t) => {
  const { seed, db, store } = fixture(t);
  migrate(db);
  seed("other");
  seed("wrong");
  db.exec(
    "UPDATE items SET data=json_set(data,'$.id','other') WHERE id='wrong'",
  );
  const call = await serve(t, store);
  assert.equal(
    (await call("items/wrong", "PATCH", { title: "changed" })).status,
    404,
  );
  assert.equal(store.get("other").title, "other");
});

test("item deletion rolls back privacy cleanup on failure and releases linked conflicts", async (t) => {
  const { seed, db, store } = fixture(t);
  migrate(db);
  seed("target", { kind: "project" });
  seed("child", { project: "target" });
  restrict(db, "target");
  const call = await serve(t, store);
  db.exec(
    "INSERT INTO activity VALUES('target'); CREATE TRIGGER fail BEFORE DELETE ON activity BEGIN SELECT RAISE(ABORT,'synthetic failure'); END",
  );
  const remove = async () => (await call("items/target", "DELETE")).status;
  assert.equal(await remove(), 409);
  assert.equal(db.isTransaction, false);
  assert.equal((await call("items/child", "DELETE")).status, 200);
  assert.equal(await remove(), 500);
  assert.equal(db.isTransaction, false);
  assert.ok(store.get("target"));
  assert.ok(db.prepare("SELECT 1 FROM item_privacy WHERE id='target'").get());
  db.exec("DROP TRIGGER fail");
  assert.equal(await remove(), 200);
  for (const table of ["items", "item_privacy", "activity"])
    assert.equal(db.prepare("SELECT 1 FROM " + table).get(), undefined);
});

test("legacy conversion stays blocked when the destination project opens", async (t) => {
  const { store, db, seed } = fixture(t);
  migrate(db);
  seed("private", { kind: "project" });
  seed("mail", { kind: "message" });
  restrict(db, "private");
  const call = await serve(t, store);
  assert.equal(
    (await call("items/mail", "PATCH", { kind: "task", project: "private" }))
      .status,
    409,
  );
  db.exec("UPDATE item_privacy SET restricted=0 WHERE id='private'");
  assert.deepEqual(
    (await (await call("work")).json()).map((item) => item.id),
    ["private"],
  );
  assert.equal((await call("work/mail", "PATCH", { done: true })).status, 404);
});

test("paused and pending access cannot expand through preview or direct saves", async (t) => {
  const { store, db, seed } = fixture(t);
  migrate(db);
  seed("protected");
  restrict(db, "protected");
  const call = await serve(t, store);
  for (const setup of [
    "UPDATE privacy_state SET ready=0",
    "UPDATE privacy_state SET ready=1; UPDATE item_privacy SET evidence='strong'",
  ]) {
    db.exec(setup);
    const [item] = await (await call("items")).json();
    const privacyChange = { mode: "inherit", revision: item.access.revision };
    assert.equal(
      (await call("privacy/preview/protected", "POST", { privacyChange }))
        .status,
      409,
    );
    assert.equal(
      (await call("items/protected", "PATCH", { privacyChange })).status,
      409,
    );
    assert.equal(
      db
        .prepare("SELECT restricted FROM item_privacy WHERE id='protected'")
        .get().restricted,
      1,
    );
  }
});
