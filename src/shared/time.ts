import { Temporal } from "@js-temporal/polyfill";

export interface WorkspaceTime {
  zone: string;
  display: "device" | "workspace";
  secondary: boolean;
  weekStart: number;
  revision: number;
}
export const defaults: WorkspaceTime = {
  zone: "Africa/Cairo",
  display: "device",
  secondary: true,
  weekStart: 0,
  revision: 0,
};
export const deviceZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;
export const displayZone = (time: WorkspaceTime) =>
  time.display === "workspace" ? time.zone : deviceZone();
export const zoned = (ms: number, zone: string) =>
  Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zone);
export const dayAt = (ms: number, zone: string) =>
  zoned(ms, zone).toPlainDate();
export const midnight = (day: Temporal.PlainDate, zone: string) =>
  day.toZonedDateTime(zone).epochMilliseconds;
export function dayStart(ms: number, zone: string, shift = 0) {
  return midnight(dayAt(ms, zone).add({ days: shift }), zone);
}
export function firstDay(ms: number, time: WorkspaceTime) {
  const day = dayAt(ms, time.zone);
  return day.subtract({ days: (day.dayOfWeek - time.weekStart + 7) % 7 });
}
export function atHour(ms: number, zone: string, hour: number, days = 0) {
  return dayAt(ms, zone)
    .add({ days })
    .toZonedDateTime({ timeZone: zone, plainTime: { hour } }).epochMilliseconds;
}
export function formatInstant(
  value: string | number | undefined,
  time: WorkspaceTime,
  short = false,
) {
  if (value === undefined || value === "") return "";
  const date = new Date(value);
  if (!Number.isFinite(+date)) return "";
  const primary = displayZone(time);
  const different =
    primary !== time.zone &&
    zoned(+date, primary).offset !== zoned(+date, time.zone).offset;
  const label = (timeZone: string) =>
    date.toLocaleString(undefined, {
      timeZone,
      ...(!short || different
        ? ({ month: "short", day: "numeric" } as const)
        : {}),
      hour: "numeric",
      minute: "2-digit",
    });
  return (
    label(primary) +
    (different && time.secondary
      ? " · " +
        label(time.zone) +
        " " +
        time.zone.split("/").at(-1)?.replaceAll("_", " ")
      : "")
  );
}
export function localChoices(value: string, zone: string) {
  const wall = Temporal.PlainDateTime.from(value);
  const earlier = wall.toZonedDateTime(zone, { disambiguation: "earlier" });
  const later = wall.toZonedDateTime(zone, { disambiguation: "later" });
  const gap = !earlier.toPlainDateTime().equals(wall);
  return {
    gap,
    options: gap || earlier.equals(later) ? [later] : [earlier, later],
  };
}
