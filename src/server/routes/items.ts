import type { Request, Response, Router } from "express";
import { WORK_KINDS } from "../../shared/constants.ts";
import {
  captureSchema,
  itemInputSchema,
  workPatchSchema,
  type OrbitRecord,
} from "../../shared/contracts.ts";
import type { ItemStore } from "../store.ts";

const workKindSet = new Set<string>(WORK_KINDS);

export function registerItemRoutes(api: Router, store: ItemStore): void {
  const { db, get, save } = store;

  api.get("/items", (_req, res) =>
    res.json(
      db
        .prepare("SELECT data FROM items ORDER BY rowid DESC")
        .all()
        .map((r) => JSON.parse(String(r.data)) as OrbitRecord),
    ),
  );

  api.get("/work", (_req, res) =>
    res.json(
      db
        .prepare(
          "SELECT data FROM items WHERE json_extract(data,'$.kind') IN (" +
            WORK_KINDS.map(() => "?").join(",") +
            ") ORDER BY rowid DESC",
        )
        .all(...WORK_KINDS)
        .map((r) => JSON.parse(String(r.data)) as OrbitRecord),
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

  function write(req: Request, res: Response) {
    const id = req.params.id;
    const old = id ? get(id) : null;
    if (id && !old) return res.sendStatus(404);
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).send("Check the title, date and notes.");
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
    if (old?.kind === "message" && v.kind !== "message") {
      v.done = false;
      v.archived = false;
      v.triage = "Automatic";
    }
    if (
      (v.project && get(v.project)?.kind !== "project") ||
      (old?.kind === "project" && v.kind !== "project")
    ) {
      return res.status(400).send("Invalid project");
    }
    res.json(
      save({
        ...v,
        completedAt:
          v.kind === "task" && v.done
            ? old?.done
              ? old.completedAt
              : new Date().toISOString()
            : undefined,
        id: old?.id || crypto.randomUUID(),
        created: old?.created || new Date().toISOString(),
        updated: new Date().toISOString(),
      }),
    );
  }

  api.post("/items", write);
  api.patch("/items/:id", write);

  api.patch("/work/:id", (req, res) => {
    const id = req.params.id;
    const old = id ? get(id) : null;
    if (!old || !workKindSet.has(old.kind)) return res.sendStatus(404);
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
    if (patch.project && get(patch.project)?.kind !== "project") {
      return res.status(400).send("Invalid project");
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
    res.json(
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
  });

  api.delete("/items/:id", (req, res) => {
    const id = req.params.id || "";
    if (
      db
        .prepare("SELECT id FROM items WHERE json_extract(data,'$.project')=?")
        .get(id)
    ) {
      return res.status(409).send("Move linked records first.");
    }
    db.prepare("DELETE FROM items WHERE id=?").run(id);
    db.prepare("DELETE FROM activity WHERE project=?").run(id);
    res.json({ ok: true });
  });
}
