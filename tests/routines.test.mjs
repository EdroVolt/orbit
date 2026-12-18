import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import {
  mkdtempSync,
  rmSync,
  readdirSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { quiet, routines, snapshots } from "../src/server/routines.mjs";
import { restore } from "../src/cli/restore.mjs";
test("Upgrade preserves data, once per day scheduling, rotation and non-destructive restore", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-check-"));
  const db = new DatabaseSync(join(dir, "orbit.db"));
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  db.exec(
    "CREATE TABLE items(id TEXT PRIMARY KEY,data TEXT);CREATE TABLE imports(id TEXT PRIMARY KEY);INSERT INTO items VALUES('a','{}')",
  );
  const api = { get() {}, post() {}, delete() {} };
  const saved = [];
  const plan = routines(api, db, dir, (item) => saved.push(item));
  db.prepare("INSERT INTO routines VALUES(?,?,NULL)").run(
    "demo",
    JSON.stringify({ title: "Review", time: "08:00", days: "Weekdays" }),
  );
  for (let i = 1; i <= 14; i++) {
    const now = new Date(2026, 0, i, 10);
    await plan.tick(now);
    await plan.tick(now);
  }
  assert.equal(saved.length, 10);
  assert.deepEqual(
    snapshots(dir),
    [14, 13, 12, 11, 10, 9, 8].map(
      (n) => "orbit-auto-2026-01-" + String(n).padStart(2, "0") + ".db",
    ),
  );
  const file = join(dir, snapshots(dir)[0]);
  assert.throws(() => restore(file, dir), /new directory/);
  const target = join(dir, "copy");
  restore(file, target);
  const copy = new DatabaseSync(join(target, "orbit.db"));
  try {
    assert.equal(copy.prepare("SELECT id FROM items").get().id, "a");
  } finally {
    copy.close();
  }
});
test("Failed snapshot leaves no temporary copy and backs off", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-snapshot-"));
  const db = new DatabaseSync(":memory:");
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  let count = 0;
  let report;
  const handlers = {
    get(path, fn) {
      if (path === "/plan") report = fn;
    },
    post() {},
    delete() {},
  };
  const plan = routines(
    handlers,
    db,
    dir,
    () => {},
    async (db, file) => {
      count++;
      const { writeFileSync } = await import("node:fs");
      writeFileSync(file, "partial");
      throw Error("disk full");
    },
  );
  await plan.tick();
  await plan.tick();
  assert.equal(count, 1);
  report({}, { json: (plan) => assert.equal(plan.backup, "Snapshot failed") });
  assert.deepEqual(readdirSync(dir), []);
});
test("A failing routine does not prevent the next task or the backup", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-isolation-"));
  const db = new DatabaseSync(":memory:");
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const saved = [];
  const plan = routines(
    { get() {}, post() {}, delete() {} },
    db,
    dir,
    (item) => {
      if (item.title === "bad")
        throw Object.assign(Error("private text"), {
          code: "ERR_SQLITE_ERROR",
          errcode: 5,
        });
      saved.push(item.title);
    },
  );
  for (const title of ["bad", "good"])
    db.prepare("insert into routines(id,data) values(?,?)").run(
      title,
      JSON.stringify({ time: "00:00", days: "Daily", title }),
    );
  const logs = [];
  t.mock.method(console, "warn", (...args) => logs.push(args.join(" ")));
  await plan.tick();
  assert.match(logs.join(" "), /SQLITE_BUSY/);
  assert.doesNotMatch(logs.join(" "), /private text/);
  assert.deepEqual(saved, ["good"]);
  assert.equal(snapshots(dir).length, 1);
  assert.equal(
    db.prepare("select last from routines where id='bad'").get().last,
    null,
  );
});
test("Retention failure preserves a usable snapshot and reports a safe diagnostic", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-retention-"));
  const db = new DatabaseSync(":memory:");
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  let report;
  db.exec("CREATE TABLE marker(id INTEGER); INSERT INTO marker VALUES(42)");
  const logs = [];
  t.mock.method(console, "warn", (...args) => logs.push(args.join(" ")));
  const plan = routines(
    {
      get(p, fn) {
        report = fn;
      },
      post() {},
      delete() {},
    },
    db,
    dir,
    () => {},
    undefined,
    () => {
      throw Object.assign(Error("private title"), { code: "EACCES" });
    },
  );
  for (let n = 1; n <= 8; n++) await plan.tick(new Date(2026, 0, n, 12));
  report(
    {},
    {
      json: (p) => {
        assert.equal(p.backup, "orbit-auto-2026-01-08.db");
        const copy = new DatabaseSync(join(dir, p.backup), { readOnly: true });
        try {
          assert.equal(copy.prepare("SELECT id FROM marker").get().id, 42);
        } finally {
          copy.close();
        }
        assert.equal(p.retentionError, true);
      },
    },
  );
  assert.match(logs.join(" "), /EACCES/);
  assert.doesNotMatch(logs.join(" "), /private title/);
});
test("A locked expired snapshot cannot protect older files and retries clear the warning", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-locked-"));
  const db = new DatabaseSync(":memory:");
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  for (let n = 1; n <= 9; n++)
    writeFileSync(join(dir, "orbit-auto-2026-01-0" + n + ".db"), "fixture");
  let report,
    locked = true;
  const stuck = "orbit-auto-2026-01-03.db";
  const plan = routines(
    {
      get(path, fn) {
        report = fn;
      },
      post() {},
      delete() {},
    },
    db,
    dir,
    () => {},
    undefined,
    (file) => {
      if (locked && file === join(dir, stuck))
        throw Object.assign(Error(), { code: "EBUSY" });
      unlinkSync(file);
    },
  );
  const warning = () => report({}, { json: (p) => p.retentionError });
  await plan.tick(new Date(2026, 0, 10, 12));
  assert.deepEqual(snapshots(dir).slice(7), [stuck]);
  assert.equal(warning(), true);
  locked = false;
  await plan.tick(new Date(2026, 0, 10, 12, 59));
  assert.equal(warning(), true);
  await plan.tick(new Date(2026, 0, 10, 13));
  assert.equal(snapshots(dir).length, 7);
  assert.equal(warning(), false);
});
test("quiet hours cross midnight with exclusive end", () => {
  const range = { start: "22:00", end: "07:00" };
  for (const hour of [22, 0, 6, 7, 14])
    assert.equal(
      quiet(range, new Date(2026, 1, 1, hour)),
      hour >= 22 || hour < 7,
    );
});
test("A corrupt routine cannot block healthy tasks or their committed backup", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-corrupt-"));
  const db = new DatabaseSync(":memory:");
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const plan = routines(
    { get() {}, post() {}, delete() {} },
    db,
    dir,
    () => {},
  );
  db.prepare("INSERT INTO routines(id,data) VALUES(?,?)").run(
    "broken",
    "{not-json",
  );
  db.prepare("INSERT INTO routines(id,data) VALUES(?,?)").run(
    "healthy",
    JSON.stringify({ title: "Daily", time: "08:00", days: "Daily" }),
  );
  await plan.tick(new Date(2026, 0, 15, 12));
  assert.equal(snapshots(dir).length, 1);
  const copy = new DatabaseSync(join(dir, snapshots(dir)[0]), {
    readOnly: true,
  });
  try {
    assert.equal(
      copy.prepare("SELECT last FROM routines WHERE id='healthy'").get().last,
      "2026-01-15",
    );
  } finally {
    copy.close();
  }
});
