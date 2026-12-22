// Synthetic Cairo wall clock. Calendar arithmetic uses UTC components to ignore the viewer's device zone.
export const day = "2027-01-06",
  now = day + "T09:30";
export type Anchor = "plan" | "due";
export type Reminder = {
  anchor: Anchor | "fixed";
  minutes: number;
  at?: string;
  snooze?: string;
};
export type Task = {
  id: number;
  title: string;
  project: string;
  plan: string;
  due: string;
  focus?: boolean;
  done?: boolean;
  alerts: Reminder[];
  missed?: boolean;
};
export function shift(value: string, minutes: number) {
  return new Date(Date.parse(value + "Z") + minutes * 60000)
    .toISOString()
    .slice(0, 16);
}
export function format(value: string) {
  if (!value) return "None";
  const d = value.slice(0, 10);
  const date =
    d === day
      ? "Today"
      : d === "2027-01-07"
        ? "Tomorrow"
        : new Date(d + "T12:00Z").toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
            timeZone: "UTC",
            ...(d.startsWith("2027") ? {} : { year: "numeric" }),
          });
  return date + (value.length > 10 ? " · " + value.slice(11) : "");
}
export function when(t: Task, a: Reminder) {
  if (a.snooze) return a.snooze;
  if (a.anchor === "fixed") return a.at || "";
  const date = t[a.anchor];
  return date.length > 10 ? shift(date, -a.minutes) : "";
}
export function removeAnchor(
  t: Task,
  key: Anchor,
  value: string,
  keep: boolean,
): Task {
  return {
    ...t,
    [key]: value,
    alerts: t.alerts.flatMap((a): Reminder[] =>
      a.anchor !== key
        ? [a]
        : keep && when(t, a) > now
          ? [{ anchor: "fixed", minutes: 0, at: when(t, a) }]
          : [],
    ),
  };
}
export function overdue(t: Task) {
  return !!t.due && !t.done && t.due < (t.due.length === 10 ? day : now);
}
export function unfinished(t: Task) {
  return !!t.plan && !t.done && t.plan.slice(0, 10) < day;
}
export function group(t: Task) {
  return t.done
    ? "Completed"
    : t.focus
      ? "Daily Focus"
      : overdue(t)
        ? "Overdue"
        : t.due.startsWith(day)
          ? "Due today"
          : t.plan.startsWith(day)
            ? "Planned today"
            : unfinished(t)
              ? "Unfinished plans"
              : "Other tasks";
}
export function fresh(title = "", id = 0): Task {
  return { id, title, project: "Personal", plan: "", due: "", alerts: [] };
}
export const seed: Task[] = [
  {
    ...fresh("Prepare the quarterly report", 1),
    focus: true,
    project: "Operations",
    plan: day + "T10:00",
    due: "2027-01-07T16:00",
    alerts: [
      { anchor: "fixed", at: day + "T11:00", minutes: 0 },
      { anchor: "due", minutes: 60 },
      { anchor: "due", minutes: 0 },
    ],
  },
  {
    ...fresh("Approve the packaging proof", 2),
    focus: true,
    project: "Studio",
    due: day + "T14:00",
    alerts: [{ anchor: "due", minutes: 30 }],
  },
  {
    ...fresh("Send the vendor agreement", 3),
    project: "Operations",
    due: "2027-01-05T17:00",
  },
  {
    ...fresh("Review supplier quotes", 4),
    project: "Studio",
    plan: "2027-01-05",
    due: "2027-01-08",
  },
  {
    ...fresh("Outline next week’s brief", 5),
    plan: "2027-01-04",
    project: "Studio",
  },
  { ...fresh("Submit travel expenses", 6), due: day, missed: true },
  {
    ...fresh("Sketch the launch timeline", 7),
    plan: day + "T15:00",
    project: "Studio",
  },
  {
    ...fresh("Book a desk for Sunday", 8),
    alerts: [{ anchor: "fixed", at: day + "T12:00", minutes: 0 }],
  },
  { ...fresh("Check overnight orders", 9), done: true, project: "Operations" },
];
