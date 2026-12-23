import { Temporal } from "@js-temporal/polyfill";
import type { DatabaseSync } from "node:sqlite";

import { storedReviews, type Ledger } from "./weeklyStorage.ts";
// Anchor to the nominal review date, even when a closure or postponement
// moved delivery across a reporting boundary. Also handles old mixed keys.
export function readLedger(
  db: DatabaseSync,
  day: number,
  weekStart: number,
): Ledger | undefined {
  const stored = storedReviews(db);
  if (!stored) return undefined;
  const ledger: Ledger = {};
  for (const [key, entry] of Object.entries(stored)) {
    const start = Temporal.PlainDate.from(key);
    const week = start
      .add({
        days: ((day - start.dayOfWeek + 7) % 7) - ((day - weekStart + 7) % 7),
      })
      .toString();
    const prior = ledger[week];
    if (!prior) {
      ledger[week] = entry;
      continue;
    }
    // Older clients could create two records. Completion wins, then the
    // latest explicit postponement. Preserve reservations for that target.
    const revision = Math.max(prior.revision, entry.revision) + 1;
    if (prior.completed || entry.completed)
      ledger[week] = { revision, completed: true };
    else {
      const later = (entry.postponed ?? 0) > (prior.postponed ?? 0);
      const same = entry.postponed === prior.postponed;
      ledger[week] = {
        ...(later || (same && entry.sent) ? entry : prior),
        revision,
      };
    }
  }
  return ledger;
}
export function saveLedger(db: DatabaseSync, ledger: Ledger) {
  db.prepare(
    "INSERT OR REPLACE INTO preferences(name,value) VALUES('weeklyReviews',?)",
  ).run(JSON.stringify(ledger));
}
