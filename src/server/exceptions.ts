import type { DatabaseSync } from "node:sqlite";
import type { Router } from "express";
import { z } from "zod";
import { entry } from "../shared/scheduleSchema.ts";
import {
  orderedExceptions,
  exceptionIssue,
  emptyExceptions,
  type Exceptions,
} from "../shared/exceptions.ts";
const update = z.strictObject({
  revision: z.number().int().nonnegative(),
  id: z.uuid(),
  item: entry.nullable(),
});
const stored = z.strictObject({
  revision: update.shape.revision,
  items: z.array(entry),
});
export function readExceptions(db: DatabaseSync): Exceptions | undefined {
  const row = db
    .prepare("SELECT value FROM preferences WHERE name='scheduleExceptions'")
    .get();
  if (!row) return emptyExceptions;
  try {
    const parsed = stored.safeParse(JSON.parse(String(row.value)));
    if (!parsed.success) return undefined;
    const items = orderedExceptions(parsed.data.items);
    const ids = new Set<string>();
    const last = new Map<string, string>();
    for (const item of items) {
      if (ids.has(item.id) || exceptionIssue(item, [])) return undefined;
      ids.add(item.id);
      if (item.kind === "override" || item.kind === "temporary") {
        if ((last.get(item.kind) ?? "") >= item.start) return undefined;
        last.set(item.kind, item.end);
      }
    }
    return { revision: parsed.data.revision, items };
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}
export function registerExceptions(api: Router, db: DatabaseSync) {
  api.post("/schedule-exception", (req, res) => {
    const parsed = update.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).send("Invalid schedule exception.");
    const { id, item, revision } = parsed.data;
    db.exec("BEGIN IMMEDIATE");
    try {
      const current = readExceptions(db);
      if (!current)
        return res.status(503).send("Schedule exceptions need recovery.");
      if (current.revision !== revision)
        return res
          .status(409)
          .send(
            "Exceptions changed elsewhere. Reload and review the latest dates.",
          );
      const old = current.items.find((x) => x.id === id);
      if (!item && !old)
        return res.status(404).send("Exception no longer exists.");
      if (item && (item.id !== id || exceptionIssue(item, current.items)))
        return res
          .status(400)
          .send("Check the dates, hours and overlapping schedules.");
      const items = current.items.filter((x) => x.id !== id);
      if (item) items.push(item);

      const next = { revision: revision + 1, items: orderedExceptions(items) };
      if (old?.kind === "temporary" || old?.kind === "override")
        db.prepare("INSERT INTO preferences(name,value) VALUES(?,?)").run(
          "scheduleExceptionHistory." + next.revision,
          JSON.stringify({
            previous: old,
            replacedAt: new Date().toISOString(),
          }),
        );
      db.prepare(
        "INSERT OR REPLACE INTO preferences(name,value) VALUES('scheduleExceptions',?)",
      ).run(JSON.stringify(next));
      db.exec("COMMIT");
      return res.json(next);
    } finally {
      if (db.isTransaction) db.exec("ROLLBACK");
    }
  });
}
