import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { dirname, resolve } from "node:path";

import { DatabaseSync } from "node:sqlite";
import { restore, runRestoreCli, verifySnapshot } from "../src/cli/restore.mjs";

function makeWorkspace(t) {
  const dir = fs.mkdtempSync(resolve(os.tmpdir(), "orbit-restore-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function createSnapshot(file) {
  const db = new DatabaseSync(file);
  try {
    db.exec(`
      CREATE TABLE items (id INTEGER PRIMARY KEY, data TEXT);
      CREATE TABLE imports (id INTEGER PRIMARY KEY);
      INSERT INTO items (id, data) VALUES (1, 'alpha'), (2, 'beta');
      INSERT INTO imports (id) VALUES (10);
    `);
  } finally {
    db.close();
  }
}

test("restore reports a live staging link if cleanup fails after publication", (t) => {
  const dir = makeWorkspace(t),
    src = resolve(dir, "snapshot.db"),
    out = resolve(dir, "out");
  createSnapshot(src);
  const locked = t.mock.method(fs, "rmSync", () => {
    throw Error("busy");
  });
  try {
    assert.throws(
      () => restore(src, out),
      /Database published.*orbit-restore-/,
    );
    assert.equal(fs.statSync(resolve(out, "orbit.db")).nlink, 2);
  } finally {
    locked.mock.restore();
  }
});
test("Failed publication removes private SQLite staging files and permits retry", (t) => {
  const dir = makeWorkspace(t),
    src = resolve(dir, "input.db"),
    out = resolve(dir, "new");
  createSnapshot(src);
  const link = t.mock.method(fs, "linkSync", (staged) => {
    fs.writeFileSync(staged + "-journal", "fixture");
    throw Object.assign(Error("link not supported"), { code: "ENOTSUP" });
  });
  assert.throws(() => restore(src, out), { code: "ENOTSUP" });
  assert.equal(fs.existsSync(out), false);
  link.mock.restore();
  restore(src, out);
  assert.deepEqual(fs.readdirSync(out), ["orbit.db"]);
});
test("restores valid snapshot into new directory and cleans staging", (t) => {
  const dir = makeWorkspace(t);
  const snapshot = resolve(dir, "snapshot.db");
  const target = resolve(dir, "restored");
  createSnapshot(snapshot);

  restore(snapshot, target);

  assert.deepEqual(fs.readdirSync(target), ["orbit.db"]);
  const restoredPath = resolve(target, "orbit.db");
  if (process.platform !== "win32") {
    assert.equal(fs.statSync(target).mode & 0o777, 0o700);
    assert.equal(fs.statSync(restoredPath).mode & 0o777, 0o600);
  }

  const db = new DatabaseSync(restoredPath, { readOnly: true });
  try {
    assert.equal(
      db.prepare("PRAGMA integrity_check").get()?.integrity_check,
      "ok",
    );
    const items = db
      .prepare("SELECT id, data FROM items ORDER BY id")
      .all()
      .map((r) => ({ ...r }));
    const imports = db
      .prepare("SELECT id FROM imports ORDER BY id")
      .all()
      .map((r) => ({ ...r }));
    assert.deepEqual(items, [
      { id: 1, data: "alpha" },
      { id: 2, data: "beta" },
    ]);
    assert.deepEqual(imports, [{ id: 10 }]);
  } finally {
    db.close();
  }
});

test("collision after target mkdir never overwrites or deletes competing orbit.db", (t) => {
  const dir = makeWorkspace(t);
  const snapshot = resolve(dir, "snapshot.db");
  const target = resolve(dir, "raced-after-mkdir");
  createSnapshot(snapshot);

  const origMkdirSync = fs.mkdirSync;
  t.mock.method(fs, "mkdirSync", (p, options) => {
    const res = origMkdirSync(p, options);
    if (p === target) {
      fs.writeFileSync(resolve(target, "orbit.db"), "competing-after-mkdir");
    }
    return res;
  });

  assert.throws(() => restore(snapshot, target), { code: "EEXIST" });
  assert.equal(
    fs.readFileSync(resolve(target, "orbit.db"), "utf8"),
    "competing-after-mkdir",
  );
  assert.deepEqual(fs.readdirSync(target), ["orbit.db"]);
});

test("collision before linkSync never overwrites or deletes competing orbit.db and cleans owned staging", (t) => {
  const dir = makeWorkspace(t);
  const snapshot = resolve(dir, "snapshot.db");
  const target = resolve(dir, "raced-before-link");
  createSnapshot(snapshot);

  const origLinkSync = fs.linkSync;
  let stagedPath;
  t.mock.method(fs, "linkSync", (existingPath, newPath) => {
    stagedPath = existingPath;
    assert.notEqual(existingPath, newPath);
    assert.equal(fs.existsSync(existingPath), true);
    fs.writeFileSync(newPath, "competing-before-link");
    return origLinkSync(existingPath, newPath);
  });

  assert.throws(() => restore(snapshot, target), { code: "EEXIST" });
  assert.ok(stagedPath);
  assert.equal(fs.existsSync(dirname(stagedPath)), false);
  assert.equal(
    fs.readFileSync(resolve(target, "orbit.db"), "utf8"),
    "competing-before-link",
  );
  assert.deepEqual(fs.readdirSync(target), ["orbit.db"]);
});

test("verifySnapshot inspects integrity without writing files and clearReminders wipes push tables", (t) => {
  const dir = makeWorkspace(t);
  const snapshot = resolve(dir, "snapshot.db");
  const target = resolve(dir, "restored-clean");
  const db = new DatabaseSync(snapshot);
  try {
    db.exec(`
      CREATE TABLE items (id TEXT PRIMARY KEY, data TEXT);
      CREATE TABLE imports (id TEXT PRIMARY KEY);
      CREATE TABLE devices (endpoint TEXT PRIMARY KEY, sub TEXT);
      CREATE TABLE reminders (endpoint TEXT, tag TEXT, PRIMARY KEY(endpoint, tag));
      CREATE TABLE vapid (id INTEGER PRIMARY KEY, keys TEXT);
      INSERT INTO items VALUES ('t1', '{"id":"t1"}');
      INSERT INTO imports VALUES ('imp1');
      INSERT INTO devices VALUES ('https://fcm.googleapis.com/x', '{}');
      INSERT INTO reminders VALUES ('https://fcm.googleapis.com/x', 'tag1');
      INSERT INTO vapid VALUES (1, '{"publicKey":"PUB"}');
    `);
  } finally {
    db.close();
  }

  assert.deepEqual(verifySnapshot(snapshot), { ok: true, itemsCount: 1 });
  assert.equal(fs.existsSync(target), false);

  restore(snapshot, target, { clearReminders: true });
  const restored = new DatabaseSync(resolve(target, "orbit.db"), {
    readOnly: true,
  });
  try {
    assert.equal(
      restored.prepare("SELECT COUNT(*) AS n FROM items").get().n,
      1,
    );
    assert.equal(
      restored.prepare("SELECT COUNT(*) AS n FROM devices").get().n,
      0,
    );
    assert.equal(
      restored.prepare("SELECT COUNT(*) AS n FROM reminders").get().n,
      0,
    );
    assert.equal(
      restored.prepare("SELECT COUNT(*) AS n FROM vapid").get().n,
      0,
    );
  } finally {
    restored.close();
  }

  // Misspelled CLI options fail loudly instead of being silently ignored.
  assert.throws(
    () =>
      runRestoreCli([
        "node",
        "restore.mjs",
        "--clear-reminder",
        snapshot,
        target,
      ]),
    /Unknown option: --clear-reminder/,
  );
});
