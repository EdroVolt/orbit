import { DatabaseSync } from "node:sqlite";
import { isAbsolute } from "node:path";
import { integrity, validateSource, reconcile, tables } from "./rehearse.mjs";
import {
  previewPrivacy,
  privacyReady,
  accessPolicy,
} from "../server/privacy.ts";
import { createItemStore } from "../server/store.ts";

function check(ok) {
  if (!ok) throw Error("Verification failed");
}
function inspect(path, read) {
  check(isAbsolute(path));
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec("BEGIN");
    return read(db);
  } finally {
    db.close();
  }
}

export function verifyMigration(backup, target) {
  let stage = "backup";
  try {
    return inspect(backup, (original) => {
      validateSource(original);
      stage = "schema";
      return inspect(target, (db) => {
        integrity(db, 6);
        const expected = [
          ...tables(original),
          "privacy_state",
          "item_privacy",
          "inbox_links",
        ].sort();
        check(JSON.stringify(tables(db)) === JSON.stringify(expected));
        stage = "records";
        const counts = reconcile(original, db);
        check(!db.prepare("SELECT 1 FROM inbox_links").get());
        stage = "privacy";
        check(privacyReady(db));
        const { matches } = previewPrivacy(original);
        const evidence = db.prepare(
          "SELECT evidence, reviewed, decision, restricted FROM item_privacy WHERE id=?",
        );
        const store = createItemStore(db);
        const policy = accessPolicy(store);
        check(
          db
            .prepare(
              "SELECT COUNT(*) n FROM item_privacy WHERE evidence IS NOT NULL",
            )
            .get().n === matches.length,
        );
        let pendingStrong = 0,
          pendingModerate = 0;
        for (const match of matches) {
          const row = evidence.get(match.id);
          check(row?.evidence === match.evidence);
          check(
            row.reviewed === 1 ? row.decision !== null : row.decision === null,
          );
          if (!row.reviewed) {
            if (match.evidence === "strong") {
              check(!policy.visible(store.get(match.id)));
              pendingStrong++;
            } else pendingModerate++;
          }
        }
        return { status: "reconciled", counts, pendingStrong, pendingModerate };
      });
    });
  } catch {
    return { status: "stop", stage };
  }
}
if (import.meta.main) {
  const report =
    process.argv.length === 4
      ? verifyMigration(...process.argv.slice(2))
      : { status: "stop", stage: "inputs" };
  console.log(JSON.stringify(report));
  if (report.status === "stop") process.exitCode = 1;
}
