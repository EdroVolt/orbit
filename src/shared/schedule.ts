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
      let previous = "";
      const prefix = template.name + " · " + weekdays[i] + " · ";
      for (const { start, end } of day.periods) {
        if (!start || !end) return prefix + "Enter a start and end time.";
        if (start >= end || start < previous)
          return (
            prefix +
            "Enter periods in order, with each end after its start and no overlaps."
          );
        previous = end;
      }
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
  return days.map((day) =>
    day.working
      ? { ...day, periods: structuredClone(days[source].periods) }
      : day,
  );
}
