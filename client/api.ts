import type { OrbitRecord } from "../ui.ts";

export type ItemKind = OrbitRecord["kind"];

export interface FeaturesState {
  ai?: boolean;
  meetings: OrbitRecord[];
  calendar?: boolean;
  calendarDisabled?: boolean;
  calendarError?: boolean;
}

export interface PlanState {
  hours: { start: string; end: string };
  rules: Array<{ id: string; title: string; days: string; time: string }>;
  health: Record<string, { checked?: string; success?: string }>;
  backup: string;
  retentionError?: boolean;
}

export interface AccountState {
  ready: boolean;
  connected: boolean;
}

export type AccountMap = Record<string, AccountState>;

export interface SessionRecord {
  session: string;
  source: string;
  project: string;
  first: string;
  last: string;
  phase: string;
}

export const KIND_LABELS: Record<ItemKind, string> = {
  task: "Tasks",
  project: "Projects",
  decision: "Decisions",
  update: "Updates",
  message: "Inbox",
};

export const KIND_NAMES: Record<ItemKind, string> = {
  task: "task",
  project: "project",
  decision: "decision",
  update: "update",
  message: "message",
};

export function formatDate(
  value: string | number | Date,
  options?: Intl.DateTimeFormatOptions,
): string {
  return new Date(value).toLocaleString(
    "en-US",
    options || {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    },
  );
}

export function toDateTimeLocal(iso?: string): string {
  if (!iso) return "";
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "";
  return new Date(parsed - new Date(parsed).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}

export function fromDateTimeLocal(localValue: string): string {
  if (!localValue) return "";
  const parsed = new Date(localValue);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

export async function apiFetch<T = unknown>(
  path: string,
  method: "GET" | "POST" | "PATCH" | "DELETE" = "GET",
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/" + path, {
    method,
    signal,
    ...(method !== "GET" && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) {
    const err = Object.assign(Error((await response.text()).slice(0, 100)), {
      status: response.status,
    });
    throw err;
  }
  return response.json() as Promise<T>;
}
