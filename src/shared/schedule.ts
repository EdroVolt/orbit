export const weekdays = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export type Schedule = import("./scheduleSchema.ts").ScheduleData;
export function nextScheduleName(templates: Schedule["templates"]) {
  const names = new Set(templates.map((t) => t.name.trim().toLowerCase()));
  let n = templates.length + 1;
  while (names.has("schedule " + n)) n++;
  return "Schedule " + n;
}
export const clockPattern = /^([01]\d|2[0-3]):[0-5]\d$/;
export function periodIssue(
  periods: Schedule["templates"][number]["days"][number]["periods"],
) {
  let previous = "";
  for (const { start, end } of periods) {
    if (!clockPattern.test(start) || !clockPattern.test(end))
      return "Enter a start and end time.";
    if (start >= end || start < previous)
      return "Enter periods in order, with each end after its start and no overlaps.";
    previous = end;
  }
  return "";
}
export function scheduleIssue({ templates, active, review }: Schedule) {
  if (review.enabled && !review.time)
    return "Choose a weekly review time or turn off reminders.";
  if (!templates[active]) return "Choose a schedule.";
  const names = new Set<string>();
  for (const template of templates) {
    const name = template.name.trim().toLowerCase();
    if (!name) return "Name each schedule.";
    if (names.has(name)) return "Give each schedule a different name.";
    names.add(name);
    for (const [i, day] of template.days.entries()) {
      const issue = periodIssue(day.periods);
      if (issue) return template.name + " · " + weekdays[i] + " · " + issue;
    }
  }
  return "";
}
export const regular: Schedule = {
  revision: 0,
  active: 0,
  templates: [
    {
      name: "Regular",
      days: weekdays.map((_, i) => ({ working: i < 5, periods: [] })),
    },
  ],
  review: { day: 4, time: null, off: "previous", vacation: "skip" },
};
export function copyHours(
  days: Schedule["templates"][number]["days"],
  source: number,
) {
  if (
    !days[source]?.working ||
    !days[source].periods.length ||
    periodIssue(days[source].periods)
  )
    return days;
  return days.map((day) =>
    day.working
      ? { ...day, periods: structuredClone(days[source].periods) }
      : day,
  );
}
