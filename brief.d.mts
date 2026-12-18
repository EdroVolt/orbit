import type { OrbitRecord } from "./src/client/lib/ui.ts";
import type { SessionRecord } from "./src/client/api/client.ts";

export type TriageCategory = "Action" | "Waiting" | "FYI";
export type InboxLane = TriageCategory | "Archived";

export interface BriefingSummary {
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

export declare const categories: readonly TriageCategory[];
export declare function category(m: OrbitRecord): TriageCategory;
export declare function lane(m: OrbitRecord): InboxLane;
export declare function briefing(
  items: OrbitRecord[],
  sessions?: SessionRecord[],
  now?: Date,
): BriefingSummary;
