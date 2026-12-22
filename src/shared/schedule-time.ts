import { z } from "zod";

export const day = z.iso.date().refine((v) => !v.startsWith("0000"));
export const instant = z.iso
  .datetime({ offset: true })
  .refine(
    (v) =>
      !v.startsWith("0000") &&
      !/\.\d{4}/.test(v) &&
      Number.isFinite(Date.parse(v)) &&
      /^\d{4}-/.test(new Date(v).toISOString()) &&
      !new Date(v).toISOString().startsWith("0000"),
  )
  .transform((v) => new Date(v).toISOString());

function clock(zone: string) {
  if (typeof zone !== "string" || !zone || /^[+-]/.test(zone))
    throw new RangeError("Expected a named time zone");
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    dateStyle: "short",
    timeStyle: "medium",
    hourCycle: "h23",
  });
}

export function localTime(ms: number, zone: string) {
  return clock(zone).format(ms).replace(" ", "T");
}

// Resolve by round-tripping possible offsets on either side of a clock change.
export function resolveLocal(
  local: string,
  zone: string,
  offsetMinutes?: number,
) {
  const wall = Date.parse(instant.parse(local + ":00Z"));
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local))
    throw new RangeError("Expected a local minute");
  const fmt = clock(zone);
  const offsets = new Set<number>();
  for (const hours of [-36, 0, 36]) {
    const probe = wall + hours * 3600000;
    offsets.add(Date.parse(fmt.format(probe).replace(" ", "T") + "Z") - probe);
  }
  const choices = [...offsets]
    .filter((o) => offsetMinutes === undefined || o === offsetMinutes * 60000)
    .map((o) => wall - o)
    .filter((ms) => fmt.format(ms).replace(" ", "T") === local + ":00");
  if (choices.length !== 1)
    throw new RangeError(
      choices.length ? "Choose an offset" : "Invalid local time or offset",
    );
  return new Date(choices[0]).toISOString();
}

type Calendar = {
  zone: string;
  workingDays: readonly number[];
  closures: readonly string[];
  extraDays?: readonly string[];
};
export function snooze(
  choice: "15m" | "1h" | "tomorrow" | "working" | { custom: string },
  now: number,
  calendar: Calendar,
) {
  const { zone, workingDays, closures, extraDays = [] } = calendar;
  if (!Number.isSafeInteger(now)) throw new RangeError("Invalid action time");
  const today = localTime(now, zone).slice(0, 10);
  let ms: number;
  if (typeof choice === "object") ms = Date.parse(instant.parse(choice.custom));
  else if (choice === "15m" || choice === "1h")
    ms = now + (choice === "15m" ? 15 : 60) * 60000;
  else {
    if (choice !== "working" && choice !== "tomorrow")
      throw new RangeError("Unknown preset");
    const cursor = new Date(today + "T00:00Z");
    const closed = new Set(closures.map((v) => day.parse(v)));
    const extra = new Set(extraDays.map((v) => day.parse(v)));
    if (
      choice === "working" &&
      !workingDays.some((n) => Number.isInteger(n) && n >= 0 && n <= 6)
    )
      throw new RangeError("Missing working week");
    let next: string;
    do {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      next = day.parse(cursor.toISOString().slice(0, 10));
    } while (
      choice === "working" &&
      (closed.has(next) ||
        (!workingDays.includes(cursor.getUTCDay()) && !extra.has(next)))
    );
    ms = Date.parse(resolveLocal(next + "T09:00", zone));
  }
  if (ms <= now) throw new RangeError("Choose a future time");
  return { at: new Date(ms).toISOString(), zone, local: localTime(ms, zone) };
}

export function quietHours(
  now: number,
  zone: string,
  start: string,
  end: string,
) {
  const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
  const local = localTime(now, zone).slice(11, 16);
  time.parse(start);
  time.parse(end);
  return {
    zone,
    quiet:
      start <= end
        ? local >= start && local < end
        : local >= start || local < end,
  };
}
