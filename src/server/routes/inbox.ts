import { unlink } from "../inboxLinks.ts";
import type { Router } from "express";
import { category } from "../../shared/brief.ts";
import {
  inboxPurgeSchema,
  type InboxPurgeResult,
  type OrbitRecord,
} from "../../shared/contracts.ts";
import type { ItemStore } from "../store.ts";

export function registerInboxRoutes(api: Router, store: ItemStore): void {
  const { db, save } = store;

  api.post("/inbox/purge", (req, res) => {
    const parsed = inboxPurgeSchema.safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    const { mode, olderThanDays } = parsed.data;
    const now = new Date();
    const cutoff = now.getTime() - olderThanDays * 86400000;
    let updated = 0;
    let deleted = 0;
    db.exec("BEGIN IMMEDIATE");
    try {
      const rows = db
        .prepare(
          "SELECT data FROM items WHERE json_extract(data,'$.kind')='message'",
        )
        .all();
      for (const row of rows) {
        const item = JSON.parse(String(row.data)) as OrbitRecord;
        if (mode === "archive-fyi") {
          if (!item.archived && category(item) === "FYI") {
            save({ ...item, archived: true, updated: now.toISOString() });
            updated++;
          }
        } else if (item.archived) {
          const stamp = Date.parse(item.updated || item.created || "");
          if (Number.isFinite(stamp) && stamp < cutoff) {
            unlink(db, item.id);
            db.prepare("DELETE FROM items WHERE id=?").run(item.id);
            deleted++;
          }
        }
      }
      db.exec("COMMIT");
    } catch (e) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw e;
    }
    const result: InboxPurgeResult =
      mode === "archive-fyi" ? { updated } : { deleted };
    res.json(result);
  });
}
