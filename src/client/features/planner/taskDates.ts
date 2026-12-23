import { dayStart, defaults } from "../../../shared/time.ts";
import type { BriefingSummary } from "../../../shared/brief.ts";

export function taskDates(
  brief: BriefingSummary,
  now: number,
  zone = defaults.zone,
) {
  const tomorrow = dayStart(now, zone, 1);
  const end = dayStart(now, zone, 8);
  return {
    "All open": brief.open,
    Overdue: brief.late,
    Today: brief.dueToday,
    "Next 7 days": brief.open.filter(({ due }) => {
      const time = Date.parse(due || "");
      return time >= +tomorrow && time < +end;
    }),
    "No date": brief.open.filter(
      ({ due }) => !Number.isFinite(Date.parse(due || "")),
    ),
  };
}
