import { Temporal } from "@js-temporal/polyfill";
import { regular, scheduleIssue, type Schedule } from "./schedule.ts";
import { dayAt, firstDay, type WorkspaceTime } from "./time.ts";
export type Exception = import("./scheduleSchema.ts").ExceptionData;
export type Exceptions = { revision: number; items: Exception[] };
export const emptyExceptions: Exceptions = { revision: 0, items: [] };
export const kinds = {
  holiday: "Holiday",
  vacation: "Vacation",
  personal: "Personal day off",
  temporary: "Temporary schedule",
  override: "Date override",
};
export function exceptionIssue(item: Exception, items: Exception[]) {
  if (!item.name.trim()) return "Give this exception a name.";
  if (!item.start || !item.end || item.start > item.end)
    return "Choose a valid date range.";
  try {
    for (const date of [item.start, item.end])
      if (
        Temporal.PlainDate.from(date).toString() !== date ||
        date.length !== 10
      )
        return "Choose valid dates.";
  } catch {
    return "Choose valid dates.";
  }
  if (item.kind === "override" && item.start !== item.end)
    return "An override applies to one date.";
  if (item.kind === "temporary" || item.kind === "override") {
    const template =
      item.kind === "temporary"
        ? item.template
        : {
            name: item.name,
            days: regular.templates[0].days.map((d, i) =>
              i === Temporal.PlainDate.from(item.start).dayOfWeek % 7
                ? item.day
                : d,
            ),
          };
    const issue = scheduleIssue({ ...regular, templates: [template] });
    if (issue) return issue;
    if (
      items.some(
        (x) =>
          x.id !== item.id &&
          x.kind === item.kind &&
          x.start <= item.end &&
          item.start <= x.end,
      )
    )
      return item.kind === "temporary"
        ? "Temporary schedules overlap. Adjust the dates before saving."
        : "This date already has an override.";
  }
  return "";
}
export function orderedExceptions(items: Exception[]) {
  return [...items].sort((a, b) => a.start.localeCompare(b.start));
}
export function resolveDay(
  date: Temporal.PlainDate,
  schedule: Schedule,
  items: Exception[],
) {
  const iso = date.toString(),
    i = date.dayOfWeek % 7;
  const matches = items.filter((x) => x.start <= iso && iso <= x.end);
  const override = matches.find((x) => x.kind === "override");
  if (override) return { ...override.day, source: override.name };
  const off =
    matches.find((x) => x.kind === "vacation") ??
    matches.find((x) => x.kind === "holiday" || x.kind === "personal");
  if (off) return { working: false, periods: [], source: off.name };
  const temporary = matches.find((x) => x.kind === "temporary");
  const template = temporary?.template ?? schedule.templates[schedule.active];
  return { ...template.days[i], source: temporary?.name ?? template.name };
}
export function workSuggestion(
  now: number,
  time: WorkspaceTime,
  schedule: Schedule,
  items: Exception[],
  nextWeek: boolean,
) {
  let date = nextWeek
    ? firstDay(now, time).add({ days: 7 })
    : dayAt(now, time.zone).add({ days: 1 });
  for (let i = 0; i < (nextWeek ? 7 : 366); i++, date = date.add({ days: 1 })) {
    const result = resolveDay(date, schedule, items);
    if (result.working)
      return date.toString() + "T" + (result.periods[0]?.start ?? "09:00");
  }
  return null;
}
