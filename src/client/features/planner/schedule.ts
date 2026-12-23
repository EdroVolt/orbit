import { Temporal } from "@js-temporal/polyfill";
import {
  dayStart,
  defaults,
  midnight,
  type WorkspaceTime,
} from "../../../shared/time.ts";
import type { OrbitRecord } from "../../lib/ui.ts";
import { currentWeek, localDay } from "./daily.ts";

export function scheduleRange(
  now: number,
  rolling: boolean,
  time: WorkspaceTime = defaults,
) {
  const dates = currentWeek(now, time, rolling);
  const zone = time.zone;
  return {
    dates,
    zone,
    start: dayStart(+dates[0], zone),
    end: dayStart(+dates[0], zone, 7),
  };
}
function startOfEvent(value: string, allDay: boolean, zone: string) {
  if (!allDay) return Date.parse(value);
  try {
    return midnight(Temporal.PlainDate.from(value), zone);
  } catch {
    return NaN;
  }
}

export function scheduleDays(
  meetings: (OrbitRecord & { status?: string })[],
  deadlines: OrbitRecord[],
  expanded: boolean,
  range?: ReturnType<typeof scheduleRange>,
) {
  const zone = range?.zone ?? defaults.zone;
  const rows = [
    ...meetings.filter((m) => m.status !== "cancelled"),
    ...deadlines.filter((task) => !task.archived && !task.done),
  ]
    .map((item) => {
      const calendar = item.kind === "message" && item.source === "Calendar";
      const value = (calendar ? item.notes : item.due) ?? "";
      const allDay = calendar && /^\d{4}-\d\d-\d\d$/.test(value);
      const start = startOfEvent(value, allDay, zone);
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
    const key = localDay(row.start, zone);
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
