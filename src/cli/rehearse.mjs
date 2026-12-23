import { DatabaseSync, backup } from "node:sqlite";
import { isAbsolute, join } from "node:path";
import { chmodSync, mkdirSync, statSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { restore, verifySnapshot } from "./restore.mjs";
import { migrate } from "../server/db/migrations.mjs";
import { createItemStore } from "../server/store.ts";
import {
  accessPolicy,
  applyPrivacy,
  previewPrivacy,
  privacyReady,
} from "../server/privacy.ts";

// This one-time release gate deliberately accepts only the pre-Phase-1 layout.
const keys = {
  items: "id",
  imports: "id",
  embeddings: "hash",
  gmail_sync: "account",
  activity: "session",
  preferences: "name",
  routines: "id",
  vapid: "id",
  devices: "endpoint",
  reminders: "endpoint,tag",
};
const columns = {
  items: "id,data",
  imports: "id",
  embeddings: "hash,vector,accessed",
  gmail_sync: "account,scope,legacy,history,resume,page,trail,scanned",
  activity: "session,source,project,first,last,phase",
  preferences: "name,value",
  routines: "id,data,last",
  vapid: "id,keys",
  devices: "endpoint,sub",
  reminders: "endpoint,tag",
};
function requireCheck(ok) {
  if (!ok) throw Error("Release check failed");
}
export function integrity(db, version) {
  requireCheck(
    db.prepare("PRAGMA user_version").get().user_version === version,
  );
  requireCheck(
    db.prepare("PRAGMA integrity_check").get().integrity_check === "ok",
  );
  requireCheck(!db.prepare("PRAGMA foreign_key_check").get());
}
export function tables(db) {
  return db
    .prepare(
      "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY name",
    )
    .all()
    .map((r) => r.name);
}
function rows(db, name) {
  const statement = db.prepare(
    "SELECT * FROM " + name + " ORDER BY " + keys[name],
  );
  statement.setReadBigInts(true);
  return statement.iterate();
}
export function reconcile(original, copy) {
  const totals = {};
  for (const name of tables(original)) {
    requireCheck(Object.hasOwn(keys, name));
    const expected = rows(original, name);
    let count = 0;
    for (const record of rows(copy, name)) {
      requireCheck(isDeepStrictEqual(expected.next().value, record));
      count++;
    }
    requireCheck(expected.next().done);
    totals[name] = count;
  }
  return totals;
}

function simulate(original, db) {
  integrity(db, 3);
  requireCheck(tables(db).includes("restore_hold"));
  reconcile(original, db);
  const before = previewPrivacy(db);
  requireCheck(migrate(db) === 6 && !privacyReady(db));
  requireCheck(previewPrivacy(db).revision === before.revision);
  applyPrivacy(db, before.revision);
  requireCheck(privacyReady(db));
  const store = createItemStore(db);
  const policy = accessPolicy(store);
  const evidence = db.prepare(
    "SELECT evidence,reviewed FROM item_privacy WHERE id=?",
  );
  let strong = 0;
  for (const match of before.matches) {
    const row = evidence.get(match.id);
    requireCheck(row?.evidence === match.evidence && row.reviewed === 0);
    if (match.evidence === "strong") {
      requireCheck(!policy.visible(store.get(match.id)));
      strong++;
    }
  }
  requireCheck(
    db.prepare("SELECT count(*) n FROM item_privacy").get().n ===
      before.matches.length,
  );
  requireCheck(!db.prepare("SELECT 1 FROM inbox_links").get());
  integrity(db, 6);
  const counts = reconcile(original, db);
  return { counts, strong, moderate: before.matches.length - strong };
}

export function validateSource(original) {
  integrity(original, 3);
  requireCheck(isDeepStrictEqual(tables(original), Object.keys(keys).sort()));
  for (const [table, fields] of Object.entries(columns))
    original.prepare("SELECT " + fields + " FROM " + table + " LIMIT 0").all();
  requireCheck(
    !original
      .prepare(
        "SELECT 1 FROM items WHERE id IS NULL OR json_extract(data,'$.id') IS NOT id OR json_type(data,'$.kind') IS NOT 'text' LIMIT 1",
      )
      .get(),
  );
}

export async function rehearse(input, destination) {
  let stage = "inputs";
  try {
    requireCheck(
      isAbsolute(input) && isAbsolute(destination) && statSync(input).isFile(),
    );
    const original = new DatabaseSync(input, { readOnly: true });
    try {
      stage = "source";
      validateSource(original);
      stage = "backup";
      mkdirSync(destination, { mode: 0o700 });
      const file = join(destination, "pre-phase-1.db");
      await backup(original, file);
      chmodSync(file, 0o600);
      verifySnapshot(file);
      const snapshot = new DatabaseSync(file, { readOnly: true });
      try {
        integrity(snapshot, 3);
        reconcile(original, snapshot);
      } finally {
        snapshot.close();
      }
      stage = "restore";
      const target = join(destination, "rehearsal");
      restore(file, target);
      const db = new DatabaseSync(join(target, "orbit.db"));
      try {
        stage = "migration";
        let report;
        try {
          report = simulate(original, db);
        } finally {
          if (tables(db).includes("privacy_state"))
            db.exec("UPDATE privacy_state SET ready=0");
        }
        stage = "recovery hold";
        requireCheck(!privacyReady(db));
        return { status: "rehearsal passed", from: 3, to: 6, ...report };
      } finally {
        db.close();
      }
    } finally {
      original.close();
    }
  } catch {
    return { status: "stop", stage };
  }
}
if (import.meta.main) {
  const result =
    process.argv.length === 4
      ? await rehearse(...process.argv.slice(2))
      : { status: "stop", stage: "inputs" };
  console.log(JSON.stringify(result));
  if (result.status === "stop") process.exitCode = 1;
}
