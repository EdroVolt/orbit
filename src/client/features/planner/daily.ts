import type { OrbitRecord } from "../../lib/ui.ts";

export const dailyKey = "orbit.daily-focus";
export const focusLimit = 3;

export function localDay(now: number) {
  const d = new Date(now);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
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

export function currentWeek(now: number) {
  const monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });
}
