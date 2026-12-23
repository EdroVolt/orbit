import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { DatabaseSync, backup } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaults } from "../src/shared/time.ts";
import { regular } from "../src/shared/schedule.ts";
import { registerTime, readTime } from "../src/server/workspaceTime.ts";
import {
  registerWeekly,
  claimWeekly,
  releaseWeekly,
  weeklyRows,
} from "../src/server/weekly.ts";

test("consolidated weekly release gate", () => {
  const result = spawnSync(
    process.execPath,
    ["scripts/phase2-release-gate.mjs"],
    { cwd: new URL("../", import.meta.url), encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stdout + result.stderr);
});
const due = Date.parse("2027-01-07T13:00Z");
function fixture(t, ledger = {}) {
  t.mock.timers.enable({ apis: ["Date"], now: due });
  const dir = mkdtempSync(join(tmpdir(), "review-state-"));
  const path = join(dir, "plan.sqlite");
  const db = new DatabaseSync(path);
  const other = new DatabaseSync(path);
  t.after(() => {
    other.close();
    if (db.isOpen) db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  db.exec(
    "CREATE TABLE preferences(name TEXT PRIMARY KEY,value TEXT NOT NULL)",
  );
  const put = db.prepare("INSERT INTO preferences VALUES(?,?)");
  put.run(
    "workingSchedule",
    JSON.stringify({
      ...regular,
      review: { ...regular.review, time: "15:00" },
    }),
  );
  put.run("weeklyEnabledAt", String(due - 1));
  put.run("weeklyReviews", JSON.stringify(ledger));
  const routes = new Map();
  const api = { post: (p, f) => routes.set(p, f) };
  registerTime(api, db);
  registerWeekly(api, db);
  function post(path, body) {
    let code = 200;
    routes.get(path)(
      { body },
      {
        json() {},
        status(c) {
          code = c;
          return { send() {} };
        },
      },
    );
    return code;
  }
  const move = (weekStart, base = readTime(db)) =>
    post("/workspace-time", { ...base, weekStart });
  return { db, dir, other, move, post };
}
test("in-flight rejection follows the claim across edits without clearing a later retry", (t) => {
  const { db, move, other, post } = fixture(t);

  const first = claimWeekly(other, due);
  assert.equal(move(1), 200);
  assert.equal(move(4, defaults), 409);
  assert.equal(
    post("/weekly-review", {
      week: "2027-01-03",
      zone: defaults.zone,
      expectedDue: due,
      revision: first[0].revision,
      postpone: null,
    }),
    409,
  );
  assert.equal(claimWeekly(db, due), undefined);
  releaseWeekly(other, first, due);
  const retry = claimWeekly(db, due);
  assert.equal(retry.length, 1);
  assert.equal(retry[0].week, "2027-01-04");
  for (const start of [2, 3, 4, 5, 6, 0, 1, 0]) {
    assert.equal(move(start), 200);
    releaseWeekly(other, first, due);
    assert.equal(claimWeekly(other, due), undefined);
    assert.equal(weeklyRows(db, due)[0].sent, true);
  }
  assert.equal(claimWeekly(other, due + 7 * 86400000).length, 1);
});
test("mixed legacy keys preserve completed and carried reviews after backup and reopen", async (t) => {
  const target = due + 86400000;
  const { db, move, dir } = fixture(t, {
    "2027-01-03": { revision: 1, completed: true },
    "2027-01-04": { revision: 1, sent: true },
    "2026-12-27": { revision: 2, postponed: target },
    "2026-12-28": { revision: 1, sent: true },
  });
  assert.equal(move(1), 200);
  const path = join(dir, "snapshot.sqlite");
  await backup(db, path);
  db.close();
  const copy = new DatabaseSync(path);
  try {
    const rows = weeklyRows(copy, due);
    assert.equal(rows.length, 2);
    assert.equal(rows.find((r) => r.current).completed, true);
    assert.equal(rows.find((r) => !r.current).due, target);
    assert.equal(claimWeekly(copy, due), undefined);
    assert.equal(claimWeekly(copy, target).length, 1);
    assert.equal(claimWeekly(copy, target), undefined);
  } finally {
    copy.close();
  }
});
test("failed preference update rolls the ledger back with the week start", (t) => {
  const { db, move } = fixture(t, {
    "2027-01-03": { revision: 1, sent: true },
  });
  db.exec(
    `CREATE TRIGGER reject BEFORE INSERT ON preferences WHEN NEW.name='workspaceTime' AND EXISTS (SELECT 1 FROM preferences WHERE name='weeklyReviews' AND json_type(value, '$."2027-01-04"')='object') BEGIN SELECT RAISE(ABORT,'synthetic failure'); END`,
  );
  assert.throws(() => move(1), /synthetic failure/);
  assert.equal(readTime(db).weekStart, 0);
  const raw = db
    .prepare("SELECT value FROM preferences WHERE name='weeklyReviews'")
    .get();
  assert.deepEqual(Object.keys(JSON.parse(raw.value)), ["2027-01-03"]);
  assert.equal(claimWeekly(db, due), undefined);
});

test("competing postponements keep only the latest target and its reservation", (t) => {
  const later = due + 7200000;
  const { db, move } = fixture(t, {
    "2027-01-03": { revision: 1, postponed: later, sent: true },
    "2027-01-04": { revision: 2, postponed: due + 3600000 },
  });
  assert.equal(move(1), 200);
  const rows = weeklyRows(db, due);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].due, later);
  assert.equal(rows[0].sent, true);
  assert.equal(claimWeekly(db, later), undefined);
});
