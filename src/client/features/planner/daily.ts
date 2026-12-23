import {
  dayAt,
  defaults,
  firstDay,
  type WorkspaceTime,
} from "../../../shared/time.ts";
import type { OrbitRecord } from "../../lib/ui.ts";

export const dailyKey = "orbit.daily-focus";
export const focusLimit = 3;

export function localDay(now: number, zone = defaults.zone) {
  const d = dayAt(now, zone);
  return [d.year, d.month, d.day].join("-");
}

export function focusDayAfterChange(
  old: { zone?: string; day: string },
  zone: string,
  now: number,
  device: string,
) {
  if (old.zone === zone) return old.day;
  return old.day === localDay(now, old.zone ?? device)
    ? localDay(now, zone)
    : null;
}

export function readFocus(day: string, read: () => string | null) {
  try {
    const saved = JSON.parse(read() || "null");
    const ids: string[] =
      saved?.day === day && Array.isArray(saved.ids)
        ? saved.ids.filter((id: unknown) => typeof id === "string" && id)
        : [];
    return { ids: [...new Set(ids)].slice(0, focusLimit), temporary: false };
  } catch {
    return { ids: [] as string[], temporary: true };
  }
}

export function activeFocus(ids: string[], open: OrbitRecord[]) {
  const tasks = new Map(
    open
      .filter((t) => t.kind === "task" && !t.done && !t.archived)
      .map((t) => [t.id, t]),
  );
  return ids.flatMap((id) => tasks.get(id) ?? []);
}

export function currentWeek(
  now: number,
  time: WorkspaceTime = defaults,
  rolling = false,
) {
  const first = rolling ? dayAt(now, time.zone) : firstDay(now, time);
  return Array.from(
    { length: 7 },
    (_, days) =>
      new Date(
        first
          .add({ days })
          .toZonedDateTime({ timeZone: time.zone, plainTime: "12:00" })
          .epochMilliseconds,
      ),
  );
}
