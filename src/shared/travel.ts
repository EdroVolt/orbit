import { Temporal } from "@js-temporal/polyfill";
import { midnight, zoned, localChoices } from "./time.ts";

export interface Trip {
  zone: string;
  returnDate: string | null;
  quiet: boolean;
  presets: boolean;
  routineIds: string[];
}
export type TravelState = {
  revision: number;
  trip: (Trip & { endsAt: number | null; home: string }) | null;
};
export const noTravel: TravelState = { revision: 0, trip: null };

export function returnInstant(date: string | null, home: string) {
  return date ? midnight(Temporal.PlainDate.from(date), home) : null;
}
export function activeTrip(state: TravelState | undefined, now: number) {
  const trip = state?.trip;
  return trip && (trip.endsAt === null || now < trip.endsAt) ? trip : null;
}
export function presetZone(
  state: TravelState | undefined,
  now: number,
  home: string,
) {
  const trip = activeTrip(state, now);
  return trip?.presets ? trip.zone : home;
}
export function promptKey(home: string, device: string) {
  return home === device ? "" : home + "|" + device;
}
export function routineClock(now: number, time: string, zone: string) {
  const local = zoned(now, zone);
  const date = local.toPlainDate().toString();
  const due = localChoices(date + "T" + time, zone).options[0];
  return {
    day: date,
    weekday: local.dayOfWeek % 7,
    due: new Date(due.epochMilliseconds),
  };
}
