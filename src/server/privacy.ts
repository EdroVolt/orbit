import type { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { WORK_KINDS } from "../shared/constants.ts";
import type { OrbitRecord, OwnerAccess } from "../shared/contracts.ts";
import type { ItemStore } from "./store.ts";

export function privacyReady(db: DatabaseSync) {
  return (
    db.prepare("SELECT ready FROM privacy_state WHERE singleton=1").get()
      ?.ready === 1
  );
}

const providers = new Map([
  ["gmail", ["mail.google.com"]],
  [
    "outlook",
    [
      "outlook.office.com",
      "outlook.office365.com",
      "outlook.live.com",
      "outlook.cloud.microsoft",
    ],
  ],
  ["teams", ["teams.microsoft.com", "teams.cloud.microsoft"]],
  ["slack", ["slack.com"]],
  ["calendar", ["calendar.google.com", "www.google.com"]],
]);

function linkProvider(raw: string) {
  const url = URL.parse(raw);
  if (
    !url ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port
  )
    return;
  for (const [name, hosts] of providers) {
    if (
      !hosts.some(
        (host) =>
          url.hostname === host ||
          (host !== "www.google.com" && url.hostname.endsWith("." + host)),
      )
    )
      continue;
    if (
      url.hostname === "www.google.com" &&
      url.pathname !== "/calendar" &&
      !url.pathname.startsWith("/calendar/")
    )
      continue;
    if (url.pathname === "/" && !url.hash && !url.search) continue;
    return name;
  }
}

// Read-only, including on pre-upgrade backups. Return no message content.
export function previewPrivacy(db: DatabaseSync) {
  const hash = createHash("sha256");
  const matches = [];
  for (const row of db
    .prepare(
      "SELECT id,data FROM items WHERE json_extract(data,'$.kind')='task' ORDER BY id",
    )
    .iterate()) {
    const item = JSON.parse(String(row.data)) as OrbitRecord;
    if (item.id !== row.id) throw Error("Invalid task identity");
    hash.update(JSON.stringify([row.id, row.data]));
    const source = item.source?.trim().toLowerCase() || "";
    const link = linkProvider(item.url || "");
    if (providers.has(source) || link)
      matches.push({
        id: item.id,
        evidence: source === link ? "strong" : "moderate",
        source: providers.has(source) ? source : undefined,
        link,
      });
  }
  // Approval must also cover the project permissions that will resume.
  for (const row of db
    .prepare(
      "SELECT id,data FROM items WHERE json_extract(data,'$.kind')='project' ORDER BY id",
    )
    .iterate())
    hash.update(JSON.stringify(["project", row.id, row.data]));
  if (
    db
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='item_privacy'",
      )
      .get()
  ) {
    for (const row of db
      .prepare(
        "SELECT id,restricted,evidence,reviewed FROM item_privacy ORDER BY id",
      )
      .iterate())
      hash.update(JSON.stringify(["access", row]));
  }
  return { revision: hash.digest("hex"), matches };
}

// The owner confirms the backup and the exact local preview before applying.
export class StalePreview extends Error {}
export function applyPrivacy(db: DatabaseSync, revision: string) {
  db.exec("BEGIN IMMEDIATE");
  try {
    if (!privacyReady(db)) {
      const preview = previewPrivacy(db);
      if (preview.revision !== revision)
        throw new StalePreview("Refresh privacy preview");
      const save = db.prepare(
        "INSERT INTO item_privacy(id,evidence) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET evidence=excluded.evidence WHERE reviewed=0 AND item_privacy.evidence IS NOT 'strong'",
      );
      for (const { id, evidence } of preview.matches) save.run(id, evidence);
      if (
        db.prepare("UPDATE privacy_state SET ready=1 WHERE singleton=1").run()
          .changes !== 1
      )
        throw Error("Missing privacy state");
    }
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
}

export function restrict(db: DatabaseSync, id: string) {
  db.prepare(
    "INSERT INTO item_privacy(id,restricted) VALUES(?,1) ON CONFLICT(id) DO UPDATE SET restricted=1",
  ).run(id);
}

export function accessPolicy(store: ItemStore) {
  const paused = !privacyReady(store.db);
  const restricted = new Set<string>();
  const pending = new Set<string>();
  for (const row of store.db
    .prepare("SELECT id,restricted,evidence,reviewed FROM item_privacy")
    .all()) {
    if (row.restricted) restricted.add(String(row.id));
    if (row.evidence === "strong" && !row.reviewed) pending.add(String(row.id));
  }
  const blocked = (id: string) => restricted.has(id) || pending.has(id);
  const projects = new Map<string, boolean>();
  const allowedProject = (id: string) => {
    const cached = projects.get(id);
    if (cached !== undefined) return cached;
    const parent = store.get(id);
    const allowed =
      parent?.kind === "project" &&
      parent.id === id &&
      !parent.project &&
      !blocked(id);
    projects.set(id, allowed);
    return allowed;
  };
  function visible(item: OrbitRecord) {
    return (
      (WORK_KINDS as readonly string[]).includes(item.kind) &&
      !blocked(item.id) &&
      (!item.project ||
        (item.kind !== "project" && allowedProject(item.project)))
    );
  }
  function describe(item: OrbitRecord): OwnerAccess {
    const state = {
      mode: restricted.has(item.id)
        ? ("private" as const)
        : ("inherit" as const),
      visible: visible(item),
      pending: pending.has(item.id),
      paused,
    };
    return { ...state, revision: revision([item, state]) };
  }
  return { visible, allowedProject, describe, blocked };
}

// Explicit projection keeps URLs, owner-only references and future fields private.
export function workView({
  id,
  kind,
  title,
  project,
  notes,
  done,
  due,
  priority,
  source,
  created,
  updated,
  completedAt,
  archived,
}: OrbitRecord) {
  return {
    id,
    kind,
    title,
    project,
    notes,
    done,
    due,
    priority,
    source,
    created,
    updated,
    completedAt,
    archived,
  };
}
export function revision(value: unknown) {
  const digest = createHash("sha256");
  digest.update(JSON.stringify(value));
  return digest.digest("hex");
}
