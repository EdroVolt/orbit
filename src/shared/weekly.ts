import type { Temporal } from "@js-temporal/polyfill";
import { resolveDay, type Exception } from "./exceptions.ts";
import type { Schedule } from "./schedule.ts";
import { localChoices, type WorkspaceTime } from "./time.ts";

export interface WeeklyRow {
  week: string;
  end: string;
  due: number | null;
  reason: string;
  completed: boolean;
  sent: boolean;
  revision: number;
  current: boolean;
  zone: string;
}
export function reviewTime(
  start: Temporal.PlainDate,
  time: WorkspaceTime,
  schedule: Schedule,
  items: Exception[],
) {
  const r = schedule.review;
  if (!r.enabled || !r.time) return { due: null, reason: "Reminders off" };
  const original = start.add({ days: (r.day - start.dayOfWeek + 7) % 7 });
  let day = original;
  const covering = items.filter(
    (x) => x.start <= original.toString() && original.toString() <= x.end,
  );
  const vacation =
    covering.some((x) => x.kind === "vacation") &&
    !covering.some((x) => x.kind === "override");
  let reason = "Scheduled";
  if (vacation && r.vacation === "skip")
    return { due: null, reason: "Skipped during vacation" };
  if (
    !resolveDay(original, schedule, items).working &&
    (vacation || r.off !== "keep")
  ) {
    if (!vacation && r.off === "skip")
      return { due: null, reason: "Skipped on a day off" };
    const step = vacation || r.off === "next" ? 1 : -1;
    reason = vacation
      ? "After vacation"
      : step === 1
        ? "Next working day"
        : "Previous working day";
    // Stop before the next occurrence so long closures produce one return reminder.
    for (let i = 1; i <= 7; i++) {
      if (i === 7) return { due: null, reason: "No nearby working day" };
      day = original.add({ days: i * step });
      if (resolveDay(day, schedule, items).working) break;
    }
  }
  const result = localChoices(day.toString() + "T" + r.time, time.zone);
  if (result.gap) reason += " · Clock adjusted";
  if (result.options.length > 1) reason += " · First occurrence";
  return { due: result.options[0].epochMilliseconds, reason };
}
