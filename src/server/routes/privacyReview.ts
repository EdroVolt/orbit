import { z } from "zod";
import type { Router } from "express";
import type { ItemStore } from "../store.ts";
import {
  accessPolicy,
  applyPrivacy,
  previewPrivacy,
  privacyReady,
  revision,
  StalePreview,
  workView,
} from "../privacy.ts";
import type {
  ReviewEntry,
  ReviewState,
  ReviewDecision,
  DecisionPreview,
} from "../../shared/contracts.ts";

const target = z.strictObject({
  id: z.string().min(1),
  revision: z.string().min(1),
});
const choice = z.strictObject({
  target,
  decision: z.enum(["inherit", "unrelated"]),
});
const commit = z.union([
  z.strictObject({
    decision: z.literal("private"),
    targets: z.array(target).min(1).max(100),
  }),
  choice.extend({ confirmation: z.string().min(1) }),
]);
const approval = z.strictObject({
  revision: z.string().min(1),
  backupVerified: z.literal(true),
});

function reviewState(store: ItemStore): ReviewState {
  const ready = privacyReady(store.db);
  const scan = ready ? undefined : previewPrivacy(store.db);
  const policy = accessPolicy(store);
  const rows = store.db
    .prepare(
      "SELECT id,restricted,evidence,reviewed,decision FROM item_privacy WHERE evidence IS NOT NULL",
    )
    .all();
  const matches = new Map<string, ReviewEntry["evidence"]>();
  for (const m of scan?.matches ?? [])
    matches.set(m.id, m.evidence === "strong" ? "strong" : "moderate");
  const byId = new Map(rows.map((row) => [String(row.id), row]));
  for (const [id, row] of byId)
    if (!matches.has(id) || row.evidence === "strong" || row.reviewed)
      matches.set(id, row.evidence === "strong" ? "strong" : "moderate");
  const entries: ReviewEntry[] = [];
  for (const [id, evidence] of matches) {
    const item = store.get(id);
    if (!item || item.kind !== "task" || item.id !== id) continue;
    const row = byId.get(id);
    const access = policy.describe(item);
    const reviewed = !!row?.reviewed;
    const parent = item.project ? store.get(item.project) : null;
    entries.push({
      id,
      title: item.title,
      evidence,
      reviewed,
      reason:
        evidence === "strong"
          ? "Provider and original link match"
          : "Provider or link found without a matching pair",
      restricted: access.mode === "private",
      visible: access.visible && (reviewed || evidence !== "strong"),
      decision: row?.decision as ReviewDecision | undefined,
      revision: revision([
        access.revision,
        evidence,
        reviewed,
        parent,
        parent && policy.describe(parent),
      ]),
    });
  }
  return { ready, revision: scan?.revision, entries };
}

function single(
  store: ItemStore,
  input: z.infer<typeof choice>,
  entry: ReviewEntry,
): DecisionPreview {
  const item = store.get(entry.id)!;
  // Releasing a temporary hold never clears a separate owner restriction.
  const visible =
    !entry.restricted &&
    (!item.project || accessPolicy(store).allowedProject(item.project));
  const task = workView(item);
  return { visible, task, confirmation: revision([input, task, visible]) };
}

export function registerPrivacyReview(api: Router, store: ItemStore) {
  const { db } = store;
  api.get("/privacy/review", (_req, res) => {
    db.exec("BEGIN");
    try {
      const result = reviewState(store);
      db.exec("COMMIT");
      return res.json(result);
    } finally {
      if (db.isTransaction) db.exec("ROLLBACK");
    }
  });
  api.post("/privacy/review/apply", (req, res) => {
    const parsed = approval.safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    try {
      applyPrivacy(db, parsed.data.revision);
    } catch (error) {
      if (error instanceof StalePreview)
        return res.status(409).send("Tasks changed. Refresh the preview.");
      throw error;
    }
    return res.json({ ok: true });
  });
  function decide(raw: unknown, preview: boolean) {
    const parsed = preview ? choice.safeParse(raw) : commit.safeParse(raw);
    if (!parsed.success) return null;
    const input = parsed.data;
    const { entries, ready } = reviewState(store);
    if (!ready) throw new StalePreview();
    const current = new Map(entries.map((row) => [row.id, row]));
    const check = (key: z.infer<typeof target>) => {
      const row = current.get(key.id);
      if (!row || row.reviewed || row.revision !== key.revision)
        throw new StalePreview();
      return row;
    };
    if (input.decision === "private") {
      const rows = input.targets.map(check);
      const update = db.prepare(
        "UPDATE item_privacy SET restricted=1,reviewed=1,decision='private' WHERE id=? AND reviewed=0",
      );
      for (const row of rows)
        if (update.run(row.id).changes !== 1) throw new StalePreview();
    } else {
      const row = check(input.target);
      const result = single(
        store,
        { target: input.target, decision: input.decision },
        row,
      );
      if (preview) return result;
      if (
        !("confirmation" in input) ||
        input.confirmation !== result.confirmation
      )
        throw new StalePreview();
      if (
        db
          .prepare(
            "UPDATE item_privacy SET reviewed=1,decision=? WHERE id=? AND reviewed=0",
          )
          .run(input.decision, row.id).changes !== 1
      )
        throw new StalePreview();
    }
    return { ok: true };
  }
  for (const preview of [true, false]) {
    api.post(
      preview ? "/privacy/review/preview" : "/privacy/review/decide",
      (req, res) => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const result = decide(req.body, preview);
          if (!result) return res.sendStatus(400);
          db.exec("COMMIT");
          return res.json(result);
        } catch (error) {
          if (error instanceof StalePreview)
            return res
              .status(409)
              .send("Review changed. Refresh before continuing.");
          throw error;
        } finally {
          if (db.isTransaction) db.exec("ROLLBACK");
        }
      },
    );
  }
}
