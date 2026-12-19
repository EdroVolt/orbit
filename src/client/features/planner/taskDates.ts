import type { BriefingSummary } from "../../../shared/brief.ts";

export function taskDates(brief: BriefingSummary, now: number) {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setDate(end.getDate() + 8);
  end.setHours(0, 0, 0, 0);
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
