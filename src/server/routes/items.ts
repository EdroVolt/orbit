import { mailbox, pageInput } from "../mailbox.ts";
import { registerPrivacyReview } from "./privacyReview.ts";
import { createLinkedTask, ownerLinks, unlink } from "../inboxLinks.ts";
import type { Request, Response, Router } from "express";
import { decideAccess } from "../privacyChanges.ts";
import { z } from "zod";
import { accessPolicy, privacyReady, restrict, workView } from "../privacy.ts";
import { WORK_KINDS } from "../../shared/constants.ts";
import {
  captureSchema,
  mcpRecordInputShape,
  itemInputSchema,
  workPatchSchema,
  type OrbitRecord,
  type AccessPreview,
} from "../../shared/contracts.ts";
import type { ItemStore } from "../store.ts";

const workCreate = z.strictObject(mcpRecordInputShape);

export function registerItemRoutes(
  api: Router,
  store: ItemStore,
  maintenance = false,
  workZone?: () => string,
): void {
  const { db, get, save } = store;
  registerPrivacyReview(api, store);

  api.post(
    "/inbox/lookup",
    guarded(
      false,
      (req, res) => {
        const ids = z.array(z.string().min(1)).max(6).safeParse(req.body);
        if (!ids.success) return res.sendStatus(400);
        const decorate = ownerLinks(db);
        return ids.data.flatMap((id) => {
          const record = get(id);
          return record?.kind === "message" ? [decorate(record)] : [];
        });
      },
      true,
    ),
  );
  api.post(
    "/inbox/page",
    guarded(
      false,
      (req, res) => {
        const parsed = pageInput.safeParse(req.body);
        if (!parsed.success) return res.sendStatus(400);
        return mailbox(db, parsed.data);
      },
      true,
    ),
  );
  api.get(
    "/items",
    guarded(false, (req, _res, policy) => {
      const decorate = ownerLinks(db);
      const summary = req.query.view === "summary";
      const records = db
        .prepare(
          summary
            ? "SELECT data FROM items WHERE json_extract(data,'$.kind') IS NOT 'message' ORDER BY rowid DESC"
            : "SELECT data FROM items ORDER BY rowid DESC",
        )
        .all()
        .map((row) => {
          const item = JSON.parse(String(row.data)) as OrbitRecord;
          return decorate(
            item.kind === "message"
              ? item
              : { ...item, access: policy.describe(item) },
          );
        });
      if (!summary) return records;
      const { rows, counts } = mailbox(db);
      const selected = req.query.selected;
      if (
        typeof selected === "string" &&
        !rows.some((x) => x.id === selected)
      ) {
        const item = get(selected);
        if (item?.kind === "message") rows.push(decorate(item));
      }
      return { items: [...records, ...rows], counts };
    }),
  );

  // Keep authorization and persistence in the same SQLite snapshot.
  function guarded(
    assistant: boolean,
    handler: (
      req: Request,
      res: Response,
      policy: ReturnType<typeof accessPolicy>,
    ) =>
      | OrbitRecord
      | OrbitRecord[]
      | ReturnType<typeof mailbox>
      | { items: OrbitRecord[]; counts: Record<string, number> }
      | AccessPreview
      | Response,
    readOnly = false,
  ) {
    return (req: Request, res: Response) => {
      db.exec(
        req.method === "GET" || req.method === "HEAD" || readOnly
          ? "BEGIN"
          : "BEGIN IMMEDIATE",
      );
      try {
        if (assistant && !privacyReady(db)) {
          db.exec("ROLLBACK");
          return res.sendStatus(503);
        }
        const result = handler(req, res, accessPolicy(store));
        if (res.headersSent) {
          db.exec("ROLLBACK");
          return;
        }
        db.exec("COMMIT");
        return res.json(result);
      } catch (error) {
        if (db.isTransaction) db.exec("ROLLBACK");
        throw error;
      }
    };
  }

  api.get(
    "/work",
    guarded(true, (_req, res, policy) => {
      if (workZone) res.set("X-Orbit-Time-Zone", workZone());
      return db
        .prepare(
          "SELECT id,data FROM items WHERE json_extract(data,'$.kind') IN (" +
            WORK_KINDS.map(() => "?").join(",") +
            ") ORDER BY rowid DESC",
        )
        .all(...WORK_KINDS)
        .flatMap((row) => {
          const item = JSON.parse(String(row.data)) as OrbitRecord;
          return row.id === item.id && policy.visible(item)
            ? [workView(item)]
            : [];
        });
    }),
  );

  api.post(
    "/inbox/tasks",
    guarded(false, (req, res, policy) =>
      createLinkedTask(store, policy, req.body, res, false),
    ),
  );
  api.post(
    "/inbox/tasks/preview",
    guarded(false, (req, res, policy) =>
      createLinkedTask(store, policy, req.body, res, true),
    ),
  );

  api.post("/capture", (req, res) => {
    const parsed = captureSchema.safeParse(req.body);
    if (!parsed.success) return res.sendStatus(400);
    const { id, title } = parsed.data;
    const key = "capture:" + id;
    db.exec("BEGIN IMMEDIATE");
    try {
      if (
        db.prepare("INSERT OR IGNORE INTO imports VALUES(?)").run(key).changes
      ) {
        const now = new Date().toISOString();
        save({
          id: crypto.randomUUID(),
          kind: "task",
          title,
          source: "You",
          notes: "",
          project: "",
          created: now,
          updated: now,
          due: "",
          done: false,
          priority: "Normal",
        });
      }
      db.exec("COMMIT");
    } catch (e) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw e;
    }
    res.json({ id });
  });

  function write(
    req: Request,
    res: Response,
    policy: ReturnType<typeof accessPolicy>,
    assistant = false,
    previewOnly = false,
  ) {
    const id = req.params.id;
    const old = id ? get(id) : null;
    if (id && (!old || old.id !== id)) return res.sendStatus(404);
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).send("Check the title, date and notes.");
    }
    if (assistant) {
      const input = workCreate.safeParse(req.body);
      if (
        !input.success ||
        (input.data.kind === "project" && input.data.project) ||
        (input.data.kind !== "task" && input.data.due)
      )
        return res.sendStatus(400);
      if (input.data.project && !policy.allowedProject(input.data.project))
        return res.sendStatus(404);
      req.body = input.data;
    }
    const parsed = itemInputSchema.safeParse({
      ...old,
      ...(req.body as Record<string, unknown>),
    });
    if (!parsed.success) {
      return res.status(400).send("Check the title, date and notes.");
    }
    const v = parsed.data;
    if (v.kind === "project") v.project = "";
    if (
      old &&
      old.kind !== v.kind &&
      (old.kind === "message" ||
        v.kind === "message" ||
        db.prepare("SELECT 1 FROM inbox_links WHERE task=?").get(old.id))
    )
      return res
        .status(409)
        .send(
          "Refresh Orbit and use Create linked task to keep the original message.",
        );
    if (
      (v.project && get(v.project)?.kind !== "project") ||
      (old?.kind === "project" && v.kind !== "project")
    ) {
      return res.status(400).send("Invalid project");
    }
    const recordId = old?.id || crypto.randomUUID();
    const change = (req.body as Record<string, unknown>).privacyChange;
    const decision =
      !assistant && (previewOnly || change !== undefined)
        ? decideAccess(store, policy, old, v, recordId, change, previewOnly)
        : null;
    if (decision && "error" in decision)
      return res.status(409).send(decision.error);
    if (decision && "preview" in decision) return decision.preview;
    if (maintenance) {
      const previous = itemInputSchema.safeParse(old);
      if (
        !old ||
        !previous.success ||
        !decision ||
        !("apply" in decision) ||
        JSON.stringify(previous.data) !== JSON.stringify(v)
      )
        return res
          .status(503)
          .send("Release maintenance. Save privacy changes separately.");
      decision.apply();
      return old;
    }
    const saved = save({
      ...v,
      completedAt:
        v.kind === "task" && v.done
          ? old?.done
            ? old.completedAt
            : new Date().toISOString()
          : undefined,
      id: recordId,
      created: old?.created || new Date().toISOString(),
      updated: new Date().toISOString(),
    });
    // Existing owner clients cannot confirm a privacy expansion.
    if (decision) decision.apply();
    else if (
      old &&
      ((old.kind === "message" && saved.kind !== "message") ||
        (!policy.visible(old) && policy.visible(saved)))
    )
      restrict(db, saved.id);
    return assistant ? workView(saved) : saved;
  }

  api.post(
    "/privacy/preview/:id",
    guarded(false, (req, res, policy) => write(req, res, policy, false, true)),
  );
  api.post("/items", guarded(false, write));
  api.patch("/items/:id", guarded(false, write));
  api.post(
    "/work",
    guarded(true, (req, res, policy) => write(req, res, policy, true)),
  );

  api.patch(
    "/work/:id",
    guarded(true, (req, res, policy) => {
      const id = req.params.id;
      const old = id ? get(id) : null;
      if (!old || old.id !== id || !policy.visible(old))
        return res.sendStatus(404);
      const parsed = workPatchSchema.safeParse(req.body);
      if (!parsed.success || !Object.keys(parsed.data).length) {
        return res.status(400).send("Check the title, date and notes.");
      }
      const patch = parsed.data;
      if (
        old.kind !== "task" &&
        (patch.done !== undefined ||
          patch.due !== undefined ||
          patch.priority !== undefined)
      ) {
        return res
          .status(400)
          .send("Only tasks support completion, due dates or priority.");
      }
      if (old.kind === "project" && patch.project) {
        return res.status(400).send("Invalid project");
      }
      if (patch.project && !policy.allowedProject(patch.project)) {
        return res.sendStatus(404);
      }
      const merged = itemInputSchema.safeParse({
        ...old,
        ...patch,
        kind: old.kind,
      });
      if (!merged.success) {
        return res.status(400).send("Check the title, date and notes.");
      }
      const v = merged.data;
      if (v.kind === "project") v.project = "";
      return workView(
        save({
          ...v,
          completedAt:
            v.kind === "task" && v.done
              ? old.done
                ? old.completedAt
                : new Date().toISOString()
              : undefined,
          id: old.id,
          created: old.created || new Date().toISOString(),
          updated: new Date().toISOString(),
        }),
      );
    }),
  );

  api.delete("/items/:id", (req, res) => {
    const id = req.params.id || "";
    db.exec("BEGIN IMMEDIATE");
    try {
      if (
        db
          .prepare(
            "SELECT id FROM items WHERE json_extract(data,'$.project')=?",
          )
          .get(id)
      ) {
        db.exec("ROLLBACK");
        return res.status(409).send("Move linked records first.");
      }
      unlink(db, id);
      db.prepare("DELETE FROM items WHERE id=?").run(id);
      db.prepare("DELETE FROM item_privacy WHERE id=?").run(id);
      db.prepare("DELETE FROM activity WHERE project=?").run(id);
      db.exec("COMMIT");
    } catch (error) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw error;
    }
    res.json({ ok: true });
  });
}
