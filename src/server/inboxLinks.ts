import { z } from "zod";
import type { Response } from "express";
import type { DatabaseSync } from "node:sqlite";
import type { ItemStore } from "./store.ts";
import { itemInputSchema, type OrbitRecord } from "../shared/contracts.ts";
import { type accessPolicy, restrict, revision } from "./privacy.ts";

const schema = z.strictObject({
  message: z.string().min(1),
  request: z.string().uuid(),
  revision: z.string().min(1),
  archive: z.boolean().default(true),
  mode: z.enum(["inherit", "private"]).default("private"),
  parent: z.string().optional(),
  confirmation: z.string().optional(),
  task: itemInputSchema
    .pick({
      title: true,
      notes: true,
      project: true,
      due: true,
      priority: true,
    })
    .strict(),
});

// Link metadata is added only to owner responses. It never enters item JSON.
export function ownerLinks(db: DatabaseSync) {
  const tasks = new Map<string, string[]>();
  const sources = new Map<string, string>();
  for (const row of db
    .prepare(
      "SELECT task,message FROM inbox_links WHERE task IS NOT NULL ORDER BY task",
    )
    .all()) {
    const message = String(row.message),
      task = String(row.task);
    const ids = tasks.get(message) ?? [];
    ids.push(task);
    tasks.set(message, ids);
    sources.set(task, message);
  }
  return (item: OrbitRecord) => {
    if (item.kind === "message") {
      const linkedTasks = tasks.get(item.id) ?? [];
      return {
        ...item,
        linkedTasks,
        messageRevision: revision([item, linkedTasks]),
      };
    }
    return item.kind === "task"
      ? { ...item, originalMessage: sources.get(item.id) }
      : item;
  };
}

// The calling route holds BEGIN IMMEDIATE from validation through commit.
export function createLinkedTask(
  store: ItemStore,
  policy: ReturnType<typeof accessPolicy>,
  body: unknown,
  res: Response,
  preview: boolean,
) {
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    return res.status(400).send("Check the task fields and source.");
  const { confirmation, ...input } = parsed.data;
  const { message, request, archive, task, mode } = input;
  const { db, get, save } = store;
  const fingerprint = revision(input);
  const receipt = db
    .prepare("SELECT task,fingerprint FROM inbox_links WHERE request=?")
    .get(request);
  if (receipt) {
    const existing =
      typeof receipt.task === "string" ? get(receipt.task) : null;
    if (receipt.fingerprint === fingerprint && existing?.kind === "task") {
      // A lost response can send the same draft through preview again.
      return preview
        ? { revision: fingerprint, titles: [task.title] }
        : existing;
    }
    return res
      .status(409)
      .send("This draft was already used. Check linked tasks.");
  }
  const original = get(message);
  if (!original || original.kind !== "message" || original.id !== message)
    return res.sendStatus(404);
  const ids = db
    .prepare("SELECT task FROM inbox_links WHERE message=? ORDER BY task")
    .all(message)
    .map((row) => row.task);
  if (input.revision !== revision([original, ids]))
    return res
      .status(409)
      .send(
        "Message or links changed. Reopen the message before creating another task.",
      );
  const project = task.project ? get(task.project) : null;
  if (
    (task.project && project?.kind !== "project") ||
    input.parent !== (project ? policy.describe(project).revision : undefined)
  )
    return res
      .status(409)
      .send("Project changed. Review the project and try again.");
  const visible =
    mode === "inherit" && (!project || policy.allowedProject(project.id));
  if (preview) {
    if (!visible)
      return res.status(409).send("Review the current project access.");
    return { revision: fingerprint, titles: [task.title] };
  }
  if (visible && confirmation !== fingerprint)
    return res.status(409).send("Review assistant access before sharing.");
  const now = new Date().toISOString();
  const saved = save({
    ...task,
    id: crypto.randomUUID(),
    kind: "task",
    source: "You",
    done: false,
    archived: false,
    triage: "Automatic",
    created: now,
    updated: now,
  });
  if (mode === "private") restrict(db, saved.id);
  db.prepare(
    "INSERT INTO inbox_links(request,fingerprint,task,message) VALUES(?,?,?,?)",
  ).run(request, fingerprint, saved.id, message);
  if (archive && !original.archived)
    save({ ...original, archived: true, updated: now });
  return saved;
}

// Keep only the opaque retry key after either end is deleted.
export function unlink(db: DatabaseSync, id: string) {
  db.prepare(
    "UPDATE inbox_links SET task=NULL,message=NULL,fingerprint=NULL WHERE task=? OR message=?",
  ).run(id, id);
}
