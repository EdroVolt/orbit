// Synthetic only. Exit nonzero if any continuity check fails.
import { DatabaseSync } from "node:sqlite";
import { regular } from "../src/shared/schedule.ts";
import { defaults } from "../src/shared/time.ts";
import { registerTime } from "../src/server/workspaceTime.ts";
import {
  claimWeekly,
  weeklyRows,
  registerWeekly,
} from "../src/server/weekly.ts";

const now = Date.parse("2027-01-07T13:00Z"); // Thursday, 15:00 Cairo
const original = "2027-01-03";
function check(label, setup, verify) {
  const db = new DatabaseSync(":memory:");
  const clock = Date.now;
  try {
    db.exec(
      "CREATE TABLE preferences(name TEXT PRIMARY KEY,value TEXT NOT NULL)",
    );
    const routes = new Map();
    const api = { post: (path, fn) => routes.set(path, fn) };
    registerTime(api, db);
    registerWeekly(api, db);
    function post(path, body) {
      routes.get(path)(
        { body },
        {
          json: (data) => data,
          status: (code) => {
            throw Error(path + " rejected with " + code);
          },
        },
      );
    }
    Date.now = () => now - 60000;
    post("/working-schedule", {
      ...regular,
      review: { ...regular.review, enabled: true, time: "15:00" },
    });
    const review = (postpone) =>
      post("/weekly-review", {
        week: original,
        revision: 0,
        zone: defaults.zone,
        expectedDue: now,
        postpone,
        offset: "+02:00",
      });
    setup(db, review);
    Date.now = () => now + 30000;
    post("/workspace-time", { ...defaults, weekStart: 1 });
    const rows = weeklyRows(db, now + 30000);
    const claims = claimWeekly(db, now + 30000) ?? [];
    const ok =
      rows.length === 1 &&
      rows[0].week === "2027-01-04" &&
      rows[0].current &&
      !claims.length &&
      verify(rows[0]);
    console.log(
      ok ? "PASS" : "FAIL",
      label,
      "weeks",
      rows.map((r) => r.week),
      "new claims",
      claims.length,
    );
    if (!ok) process.exitCode = 1;
  } finally {
    Date.now = clock;
    db.close();
  }
}
check(
  "Changing week start cannot repeat a reserved reminder",
  (db) => {
    if (claimWeekly(db, now)?.length !== 1 || claimWeekly(db, now + 1))
      throw Error("Invalid baseline");
  },
  (row) => row.sent && !row.completed && row.due === now,
);
check(
  "Changing week start cannot reopen a completed review",
  (_, review) => review(null),
  (row) => row.completed && row.due === now,
);
check(
  "Changing week start preserves a postponement without a second reminder",
  (_, review) => review("2027-01-08T15:00"),
  (row) => !row.completed && !row.sent && row.due === now + 86400000,
);
