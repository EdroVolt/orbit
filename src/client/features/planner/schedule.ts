import type { OrbitRecord } from "../../lib/ui.ts";
import { currentWeek, localDay } from "./daily.ts";

export function scheduleRange(now: number, rolling: boolean) {
  const dates = rolling
    ? Array.from({ length: 7 }, (_, i) => {
        const day = new Date(now);
        day.setHours(12, 0, 0, 0);
        day.setDate(day.getDate() + i);
        return day;
      })
    : currentWeek(now);
  const start = new Date(dates[0]);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { dates, start: +start, end: +end };
}

export function scheduleDays(
  meetings: (OrbitRecord & { status?: string })[],
  deadlines: OrbitRecord[],
  expanded: boolean,
  range?: ReturnType<typeof scheduleRange>,
) {
  const rows = [
    ...meetings.filter((m) => m.status !== "cancelled"),
    ...deadlines.filter((task) => !task.archived && !task.done),
  ]
    .map((item) => {
      const calendar = item.kind === "message" && item.source === "Calendar";
      const value = (calendar ? item.notes : item.due) ?? "";
      const allDay = calendar && /^\d{4}-\d\d-\d\d$/.test(value);
      const start = Date.parse(allDay ? value + "T00:00" : value);
      return { item, calendar, allDay, start };
    })
    .filter(
      (r) =>
        Number.isFinite(r.start) &&
        (!range || (r.start >= range.start && r.start < range.end)),
    )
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
