import type { OrbitRecord } from "../../shared/contracts.ts";

export type { OrbitRecord };

export type ReminderPreset =
  "twoHours" | "hour" | "today" | "tomorrow" | "monday" | "clear";

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  run: () => void;
}

export type WorkspacePage =
  | "Today"
  | "Tasks"
  | "Inbox"
  | "Projects"
  | "Decisions"
  | "Updates"
  | "Assistants"
  | "Insights"
  | "Connections"
  | "Settings";

export const PAGE_PATHS: Record<WorkspacePage, string> = {
  Today: "/",
  Tasks: "/tasks",
  Inbox: "/inbox",
  Projects: "/projects",
  Decisions: "/decisions",
  Updates: "/updates",
  Assistants: "/assistants",
  Insights: "/insights",
  Connections: "/connections",
  Settings: "/settings",
};

const OAUTH_HASHES = new Set([
  "cancelled",
  "connected",
  "failed",
  "credential-error",
]);

export function resolveLegacyHash(
  rawHash: string,
): { path: string; oauth?: string } | null {
  const trimmed = String(rawHash || "").replace(/^#/, "");
  if (!trimmed || trimmed.startsWith("/")) return null;
  const lower = trimmed.toLowerCase();
  if (OAUTH_HASHES.has(lower)) {
    return { path: "/connections", oauth: lower };
  }
  const matchedPage = (Object.keys(PAGE_PATHS) as WorkspacePage[]).find(
    (page) => page.toLowerCase() === lower,
  );
  if (matchedPage) {
    return { path: PAGE_PATHS[matchedPage] };
  }
  return { path: "/" };
}

export function activePageForPath(pathname: string): WorkspacePage | string {
  if (pathname.startsWith("/projects/")) {
    const raw = pathname.slice("/projects/".length).replace(/\/+$/, "");
    if (!raw) return "Projects";
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  const normalized = pathname.replace(/\/+$/, "") || "/";
  const match = (
    Object.entries(PAGE_PATHS) as Array<[WorkspacePage, string]>
  ).find(([, path]) => path === normalized);
  return match ? match[0] : "Today";
}

export function buildRevertPatch<T extends { id: string }>(
  item: T,
  patch: Partial<T>,
): Partial<T> {
  return Object.fromEntries(
    Object.keys(patch).map((key) => {
      const val = (item as Record<string, unknown>)[key];
      return [
        key,
        val !== undefined ? val : key === "triage" ? "Automatic" : false,
      ];
    }),
  ) as Partial<T>;
}

export function reminderPreset(
  preset: ReminderPreset,
  now: Date = new Date(),
): string {
  if (preset === "clear") return "";
  const target = new Date(now.getTime());
  if (preset === "twoHours")
    return new Date(now.getTime() + 7200000).toISOString();
  if (preset === "hour") {
    target.setMinutes(target.getMinutes() + 60, 0, 0);
    return target.toISOString();
  }
  if (preset === "today") {
    target.setHours(17, 0, 0, 0);
    if (target.getTime() <= now.getTime()) {
      const later = new Date(now.getTime());
      later.setHours(later.getHours() + 2, 0, 0, 0);
      return later.toISOString();
    }
    return target.toISOString();
  }
  if (preset === "tomorrow") {
    target.setDate(target.getDate() + 1);
    target.setHours(9, 0, 0, 0);
    return target.toISOString();
  }
  const day = target.getDay();
  const daysUntilMonday = (8 - day) % 7 || 7;
  target.setDate(target.getDate() + daysUntilMonday);
  target.setHours(9, 0, 0, 0);
  return target.toISOString();
}

export function applyOptimisticItem<T extends { id: string }>(
  items: T[],
  id: string,
  patch: Partial<T>,
): { next: T[]; previous: T | undefined } {
  const previous = items.find((item) => item.id === id);
  if (!previous) return { next: items, previous: undefined };
  return {
    previous,
    next: items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  };
}

export async function commitOptimisticPatch<T extends { id: string }>(options: {
  item: T;
  patch: Partial<T>;
  apply: (updater: (items: T[]) => T[]) => void;
  mutate: (patch: Partial<T>) => Promise<unknown>;
  refresh: () => Promise<unknown>;
  onRefreshError?: (error: unknown) => void;
}): Promise<{ revertPatch: Partial<T> }> {
  const { item, patch, apply, mutate, refresh, onRefreshError } = options;
  const revertPatch = Object.fromEntries(
    Object.keys(patch).map((key) => {
      const val = (item as Record<string, unknown>)[key];
      return [
        key,
        val !== undefined ? val : key === "triage" ? "Automatic" : false,
      ];
    }),
  ) as Partial<T>;
  apply((curr) => applyOptimisticItem(curr, item.id, patch).next);
  try {
    await mutate(patch);
  } catch (error) {
    apply((curr) => applyOptimisticItem(curr, item.id, revertPatch).next);
    throw error;
  }
  try {
    await refresh();
  } catch (error) {
    onRefreshError?.(error);
  }
  return { revertPatch };
}

export function initials(name: string): string {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "OR";
  if (parts.length === 1)
    return Array.from(parts[0]).slice(0, 2).join("").toUpperCase();
  const first = Array.from(parts[0])[0] || "";
  const last = Array.from(parts[parts.length - 1])[0] || "";
  return (first + last).toUpperCase() || "OR";
}

export function paletteActions(options: {
  pages: string[];
  projects: OrbitRecord[];
  items: OrbitRecord[];
  term: string;
  go: (page: string) => void;
  add: (kind: OrbitRecord["kind"]) => void;
  edit: (item: OrbitRecord) => void;
  toggleTheme: () => void;
  syncNow: () => void;
}): PaletteCommand[] {
  const { pages, projects, items, term, go, add, edit, toggleTheme, syncNow } =
    options;
  const query = term.trim().toLowerCase();
  const base: PaletteCommand[] = [
    ...pages.map((p) => ({
      id: "page:" + p,
      label: p,
      group: "Page",
      run: () => go(p),
    })),
    ...(["task", "decision", "project", "update"] as const).map((k) => ({
      id: "new:" + k,
      label: "New " + k,
      group: "Create",
      run: () => add(k),
    })),
    {
      id: "action:theme",
      label: "Toggle light / dark theme",
      group: "Action",
      run: toggleTheme,
    },
    {
      id: "action:sync",
      label: "Sync connected feeds now",
      group: "Action",
      run: syncNow,
    },
    ...projects.map((p) => ({
      id: "project:" + p.id,
      label: p.title || "(Untitled project)",
      group: "Project",
      run: () => go(p.id),
    })),
  ];

  const matchedBase = query
    ? base.filter(
        (c) =>
          c.label.toLowerCase().includes(query) ||
          c.group.toLowerCase().includes(query),
      )
    : base;

  const matchedRecords: PaletteCommand[] = query
    ? items
        .filter(
          (i) =>
            ["task", "decision", "update"].includes(i.kind) &&
            !i.archived &&
            ((i.title || "").toLowerCase().includes(query) ||
              (i.notes || "").toLowerCase().includes(query)),
        )
        .slice(0, 6)
        .map((i) => ({
          id: "item:" + i.id,
          label: i.title || "(Untitled)",
          group:
            i.kind === "task"
              ? "Task"
              : i.kind === "decision"
                ? "Decision"
                : "Update",
          run: () => edit(i),
        }))
    : [];

  return [...matchedBase, ...matchedRecords];
}

export function mailboxRows(
  items: OrbitRecord[],
  selected: string,
  term: string,
) {
  const messages = items.filter((x) => x.kind === "message");
  const sources = [
    ...new Set(messages.map((x) => x.source).filter((s): s is string => !!s)),
  ];
  const source = sources.includes(selected) ? selected : "";
  const query = term.trim().toLowerCase();
  const rows = messages.filter(
    (x) =>
      (!source || x.source === source) &&
      [x.title, x.notes, x.source].join(" ").toLowerCase().includes(query),
  );
  return { rows, sources, source };
}
