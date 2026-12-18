import type { OrbitRecord } from "../lib/ui.ts";

export type ItemKind = OrbitRecord["kind"];

export interface DraftRecord extends Omit<OrbitRecord, "id"> {
  id?: string;
}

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

export interface FeedRow {
  title: string;
  url?: string;
  detail?: string;
}

export interface FeedEntry {
  rows?: FeedRow[];
  updated?: string;
  error?: boolean;
  limited?: boolean;
  partial?: boolean;
}

export type FeedMap = Record<string, FeedEntry>;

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
  value: string | number | Date | undefined,
  options?: Intl.DateTimeFormatOptions,
): string {
  if (value === undefined || value === "") return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleString(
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
  const hasBody = method !== "GET" && body !== undefined;
  const response = await fetch("/api/" + path, {
    method,
    signal,
    ...(hasBody && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (!response.ok) {
    const text = (await response.text()).trim().slice(0, 100);
    const err = Object.assign(
      Error(text || "Request failed (" + response.status + ")"),
      { status: response.status },
    );
    throw err;
  }
  if (response.status === 204) return null as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : null) as T;
}
