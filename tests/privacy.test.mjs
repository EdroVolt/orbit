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
async function serve(t, store) {
  const app = express();
  app.use(express.json());
  registerItemRoutes(app, store);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return (path, method = "GET", body) =>
    fetch("http://127.0.0.1:" + server.address().port + "/" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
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
  const { revision } = previewPrivacy(db);
  restrict(db, "c");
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
  applyPrivacy(db, revision);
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
    200,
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
  db.exec(
    "CREATE TABLE activity(project TEXT); INSERT INTO activity VALUES('target'); CREATE TRIGGER fail BEFORE DELETE ON activity BEGIN SELECT RAISE(ABORT,'synthetic failure'); END",
  );
  const call = await serve(t, store);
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

test("converted messages stay restricted after the destination project opens", async (t) => {
  const { store, db, seed } = fixture(t);
  migrate(db);
  seed("private", { kind: "project" });
  seed("mail", { kind: "message" });
  restrict(db, "private");
  const call = await serve(t, store);
  assert.equal(
    (await call("items/mail", "PATCH", { kind: "task", project: "private" }))
      .status,
    200,
  );
  db.exec("UPDATE item_privacy SET restricted=0 WHERE id='private'");
  assert.deepEqual(
    (await (await call("work")).json()).map((item) => item.id),
    ["private"],
  );
  assert.equal((await call("work/mail", "PATCH", { done: true })).status, 404);
});
