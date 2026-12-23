import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { routines, quiet } from "../src/server/routines.mjs";
import { readTravel } from "../src/server/travel.ts";
import {
  activeTrip,
  routineClock,
  promptKey,
  presetZone,
  returnInstant,
} from "../src/shared/travel.ts";
import { reminderPreset } from "../src/client/lib/ui.ts";
import { defaults, dayAt } from "../src/shared/time.ts";
import { regular } from "../src/shared/schedule.ts";
import { workSuggestion } from "../src/shared/exceptions.ts";
const home = "Africa/Cairo",
  zone = "America/New_York";
const trip = {
  zone,
  home,
  returnDate: "2027-01-04",
  endsAt: returnInstant("2027-01-04", home),
  quiet: true,
  presets: true,
  routineIds: ["personal"],
};
const state = { revision: 1, trip };
test("device prompt identity and day presets leave workspace days and work suggestions unchanged", () => {
  assert.equal(promptKey(home, home), "");
  assert.notEqual(promptKey(home, zone), promptKey(home, "Asia/Tokyo"));
  const now = new Date("2026-12-31T23:20:00Z");
  assert.equal(dayAt(+now, home).toString(), "2027-01-01");
  assert.equal(dayAt(+now, zone).toString(), "2026-12-31");
  assert.equal(
    reminderPreset("tomorrow", now, presetZone(state, +now, home)),
    "2027-01-01T14:00:00.000Z",
  );
  assert.equal(
    presetZone({ revision: 2, trip: { ...trip, presets: false } }, +now, home),
    home,
  );
  assert.equal(
    workSuggestion(+now, defaults, regular, [], false),
    "2027-01-03T09:00",
  );
  assert.equal(activeTrip(state, trip.endsAt - 1), trip);
  assert.equal(new Date(trip.endsAt).toISOString(), "2027-01-03T22:00:00.000Z");
  assert.equal(presetZone(state, trip.endsAt, home), home);
  assert.equal(
    activeTrip({ ...state, trip: { ...trip, endsAt: null } }, trip.endsAt + 1)
      .zone,
    zone,
  );
});
test("travel handles skipped and repeated hours, overnight quiet periods and skipped home midnight", () => {
  assert.equal(
    routineClock(
      Date.parse("2026-03-08T08:00Z"),
      "02:30",
      zone,
    ).due.toISOString(),
    "2026-03-08T07:30:00.000Z",
  );
  assert.equal(
    routineClock(
      Date.parse("2026-11-01T07:00Z"),
      "01:30",
      zone,
    ).due.toISOString(),
    "2026-11-01T05:30:00.000Z",
  );
  assert.equal(
    returnInstant("2026-04-24", home),
    Date.parse("2026-04-23T22:00:00Z"),
  );
  const hours = { start: "22:00", end: "07:00" };
  assert.equal(quiet(hours, new Date("2026-12-01T03:00Z"), zone), true);
  assert.equal(quiet(hours, new Date("2026-12-01T12:00Z"), zone), false);
});
test("server scans apply only selected clocks, deduplicate repeated hours and restore without a client", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-travel-"));
  const db = new DatabaseSync(join(dir, "test.db"));
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const tasks = [];
  const plan = routines({ get() {}, post() {}, delete() {} }, db, dir, (item) =>
    tasks.push(item),
  );
  const put = (key, data) =>
    db
      .prepare("INSERT OR REPLACE INTO preferences VALUES(?,?)")
      .run(key, JSON.stringify(data));
  assert.deepEqual(readTravel(db), { revision: 0, trip: null });
  put("travelMode", state);
  const hours = { start: "22:00", end: "07:00" };
  put("quiet", hours);
  for (const id of ["personal", "other"])
    db.prepare("INSERT INTO routines VALUES(?,?,NULL)").run(
      id,
      JSON.stringify({ title: id, days: "Daily", time: "01:30" }),
    );
  const early = new Date("2026-11-01T05:29Z");
  assert.equal(plan.isQuiet(early), true);
  put("travelMode", { ...state, trip: { ...trip, quiet: false } });
  assert.equal(plan.isQuiet(early), quiet(hours, early));
  put("travelMode", state);
  await plan.tick(early);
  assert.equal(
    tasks.some((x) => x.title === "personal"),
    false,
  );
  await plan.tick(new Date("2026-11-01T05:30Z"));
  await plan.tick(new Date("2026-11-01T06:30Z"));
  assert.deepEqual(
    tasks.filter((x) => x.title === "personal").map((x) => x.due),
    ["2026-11-01T05:30:00.000Z"],
  );
  for (const item of tasks.filter((x) => x.title === "other"))
    assert.equal(new Date(item.due).getHours(), 1);
  db.prepare("UPDATE preferences SET value=? WHERE name='travelMode'").run(
    JSON.stringify(state, null, 2),
  );
  const atReturn = new Date(trip.endsAt);
  assert.equal(plan.isQuiet(atReturn), quiet(hours, atReturn));
  assert.deepEqual(readTravel(db, +atReturn), { revision: 2, trip: null });
  assert.equal(readTravel(db, +atReturn - 1).revision, 1);
  await plan.tick(atReturn);
  assert.deepEqual(readTravel(db, +early), { revision: 2, trip: null });
  const after = new Date(2027, 0, 6, 12);
  await plan.tick(after);
  assert.equal(
    tasks.find(
      (x) => x.created === after.toISOString() && x.title === "personal",
    ).due,
    new Date(2027, 0, 6, 1, 30).toISOString(),
  );
});

test("invalid travel preferences pause timing without dropping snapshots or rewriting data", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "orbit-invalid-trip-"));
  const db = new DatabaseSync(join(dir, "fixture.db"));
  t.after(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const tasks = [];
  const plan = routines({ get() {}, post() {}, delete() {} }, db, dir, (item) =>
    tasks.push(item),
  );
  db.prepare("INSERT INTO routines VALUES(?,?,NULL)").run(
    "personal",
    JSON.stringify({ title: "Synthetic", days: "Daily", time: "00:00" }),
  );
  for (const raw of [
    "{",
    JSON.stringify({ ...state, trip: { ...trip, zone: "invalid" } }),
    JSON.stringify({ ...state, trip: { ...trip, routineIds: null } }),
  ]) {
    db.prepare("INSERT OR REPLACE INTO preferences VALUES('travelMode',?)").run(
      raw,
    );
    assert.equal(readTravel(db), undefined);
    const now = new Date(2026, 10, 2, 12);
    assert.equal(plan.isQuiet(now), true);
    await plan.tick(now);
    assert.equal(tasks.length, 0);
    assert.ok(readdirSync(dir).includes("orbit-auto-2026-11-02.db"));
    assert.equal(
      db.prepare("SELECT value FROM preferences WHERE name='travelMode'").get()
        .value,
      raw,
    );
  }
});
