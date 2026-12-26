import { dayStart, defaults } from "./time.ts";
// Shared task briefing and inbox triage classification.
import {
  TRIAGE_CATEGORIES,
  type InboxLane,
  type TriageCategory,
} from "./constants.ts";
import type { OrbitRecord, SessionRecord } from "./contracts.ts";

export type { InboxLane, TriageCategory };

export interface BriefingSummary {
  mailCounts?: Record<string, number>;
  open: OrbitRecord[];
  messages: OrbitRecord[];
  recent: OrbitRecord[];
  late: OrbitRecord[];
  dueToday: OrbitRecord[];
  actions: OrbitRecord[];
  completed: OrbitRecord[];
  changes: OrbitRecord[];
  sessions: SessionRecord[];
}

export const categories: readonly TriageCategory[] = TRIAGE_CATEGORIES;

function isTriageCategory(value: string | undefined): value is TriageCategory {
  return (
    value !== undefined &&
    (TRIAGE_CATEGORIES as readonly string[]).includes(value)
  );
}

export function category(m: OrbitRecord): TriageCategory {
  if (isTriageCategory(m.triage)) return m.triage;
  if (/\b(waiting for|awaiting|pending response|on hold)\b/i.test(m.title))
    return "Waiting";
  if (
    /\b(action required|please (review|confirm|reply|sign)|due today|needs? your|review requested|approval required|failed|urgent|deadline|past due|security alert|requires your|payment due)\b|\?\s*$/i.test(
      m.title,
    )
  )
    return "Action";
  return "FYI";
}

export const lane = (m: OrbitRecord): InboxLane =>
  m.archived ? "Archived" : category(m);

export function briefing(
  items: OrbitRecord[],
  sessions: SessionRecord[] = [],
  now: Date = new Date(),
  zone = defaults.zone,
): BriefingSummary {
  const start = dayStart(+now, zone);
  const end = dayStart(+now, zone, 1);
  const today = (t: string | undefined) => {
    const parsed = Date.parse(t || "");
    return parsed >= +start && parsed < +end;
  };
  const byDate = (a: OrbitRecord, b: OrbitRecord) =>
    Date.parse(b.updated || "") - Date.parse(a.updated || "");
  const tasks = items.filter((x) => x.kind === "task");
  const due = (x: OrbitRecord) => {
    const time = Date.parse(x.due || "");
    return Number.isFinite(time) ? time : Infinity;
  };
  const overdue = (x: OrbitRecord) => due(x) < +now;
  const rank = (x: OrbitRecord) =>
    overdue(x) ? 0 : today(x.due) ? 1 : x.priority === "High" ? 2 : 3;
  const open = tasks
    .filter((x) => !x.done)
    .sort((a, b) => rank(a) - rank(b) || due(a) - due(b) || byDate(a, b));
  const messages = items
    .filter((x) => x.kind === "message" && !x.archived)
    .sort(
      (a, b) =>
        Number(category(b) === "Action") - Number(category(a) === "Action") ||
        Date.parse(b.created || "") - Date.parse(a.created || ""),
    );
  const recent = items
    .filter((i) => i.kind === "decision" || i.kind === "update")
    .sort(byDate);
  return {
    open,
    messages,
    recent,
    late: open.filter(overdue),
    dueToday: open.filter((x) => !overdue(x) && today(x.due)),
    actions: messages.filter((m) => category(m) === "Action"),
    completed: tasks.filter((x) => x.done && today(x.completedAt)),
    changes: recent.filter((x) => today(x.updated)),
    sessions: sessions.filter((x) => today(x.last)),
  };
}
