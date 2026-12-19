import type { OrbitRecord } from "../../lib/ui.ts";
import { localDay } from "./daily.ts";

export function scheduleDays(
  meetings: (OrbitRecord & { status?: string })[],
  dueToday: OrbitRecord[],
  expanded: boolean,
) {
  const rows = [
    ...meetings.filter((m) => m.status !== "cancelled"),
    ...dueToday,
  ]
    .map((item) => {
      const calendar = item.kind === "message" && item.source === "Calendar";
      const value = (calendar ? item.notes : item.due) ?? "";
      const allDay = calendar && /^\d{4}-\d\d-\d\d$/.test(value);
      const start = Date.parse(allDay ? value + "T00:00" : value);
      return { item, calendar, allDay, start };
    })
    .filter((r) => Number.isFinite(r.start))
    .sort((a, b) => a.start - b.start || Number(b.allDay) - Number(a.allDay));
  const groups = new Map<string, typeof rows>();
  for (const row of expanded ? rows : rows.slice(0, 6)) {
    const key = localDay(row.start);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return {
    groups,
    count: rows.length,
    meetingCount: rows.filter((r) => r.calendar).length,
  };
}
