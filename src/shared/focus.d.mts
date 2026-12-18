import type { OrbitRecord } from "../client/lib/ui.ts";
import type { SessionRecord } from "../client/api/client.ts";

export interface WeeklySummary {
  counts: Array<[string, number]>;
  done: OrbitRecord[];
  delayed: OrbitRecord[];
  decisions: OrbitRecord[];
}

export declare function search(
  items: OrbitRecord[],
  query: string,
  now?: Date,
): OrbitRecord[];
export declare function blocked(item: OrbitRecord): boolean;
export declare function week(
  items: OrbitRecord[],
  sessions: SessionRecord[],
  now?: number,
): WeeklySummary;
