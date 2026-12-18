import type {
  AccountMap,
  AccountState,
  DraftRecord,
  FeaturesState,
  FeedEntry,
  FeedMap,
  FeedRow,
  ItemKind,
  PlanState,
  SessionRecord,
} from "../../shared/contracts.ts";

export type {
  AccountMap,
  AccountState,
  DraftRecord,
  FeaturesState,
  FeedEntry,
  FeedMap,
  FeedRow,
  ItemKind,
  PlanState,
  SessionRecord,
};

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
