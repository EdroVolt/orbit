import type { Router } from "express";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import {
  activeTrip,
  noTravel,
  returnInstant,
  type TravelState,
} from "../shared/travel.ts";

const zones = new Set(["UTC", ...Intl.supportedValuesOf("timeZone")]);
const update = z.strictObject({
  revision: z.number().int().nonnegative(),
  home: z.string(),
  confirmZone: z.string().optional(),
  trip: z
    .strictObject({
      zone: z.string().refine((zone) => zones.has(zone)),
      returnDate: z.iso.date().nullable(),
      quiet: z.boolean(),
      presets: z.boolean(),
      routineIds: z.array(z.string().min(1).max(128)),
    })
    .nullable(),
});
function stored(db: DatabaseSync): TravelState {
  const row = db
    .prepare("SELECT value FROM preferences WHERE name='travelMode'")
    .get();
  return row ? JSON.parse(String(row.value)) : noTravel;
}
export function readTravel(db: DatabaseSync, now = Date.now()): TravelState {
  const state = stored(db);
  // Expiry invalidates open editors immediately, even between server scans.
  return state.trip && !activeTrip(state, now)
    ? { revision: state.revision + 1, trip: null }
    : state;
}
function write(db: DatabaseSync, state: TravelState) {
  db.prepare(
    "INSERT OR REPLACE INTO preferences(name,value) VALUES('travelMode',?)",
  ).run(JSON.stringify(state));
}
export function expireTravel(db: DatabaseSync, now: number) {
  const state = stored(db);
  if (state.trip && !activeTrip(state, now)) {
    db.prepare(
      "UPDATE preferences SET value=? WHERE name='travelMode' AND value=?",
    ).run(
      JSON.stringify({ revision: state.revision + 1, trip: null }),
      JSON.stringify(state),
    );
  }
}
export function registerTravel(
  api: Router,
  db: DatabaseSync,
  workspaceZone: () => string,
) {
  api.post("/travel", (req, res) => {
    const parsed = update.safeParse(req.body);
    if (!parsed.success)
      return res
        .status(400)
        .send("Check your travel time zone and return date.");
    const { revision, trip, home, confirmZone } = parsed.data;
    db.exec("BEGIN IMMEDIATE");
    try {
      const current = readTravel(db);
      if (current.revision !== revision || workspaceZone() !== home)
        return res
          .status(409)
          .send(
            "Settings changed elsewhere. Load the latest settings and try again.",
          );
      if (trip) {
        if (trip.zone === home || confirmZone !== trip.zone)
          return res.status(400).send("Confirm a different travel time zone.");
        const ids = new Set(
          db
            .prepare("SELECT id FROM routines")
            .all()
            .map((r) => r.id),
        );
        if (
          trip.routineIds.some((id) => !ids.has(id)) ||
          new Set(trip.routineIds).size !== trip.routineIds.length
        )
          return res
            .status(409)
            .send("Routines changed. Review your selection.");
      }
      const endsAt = returnInstant(trip?.returnDate ?? null, home);
      if (endsAt !== null && endsAt <= Date.now())
        return res.status(400).send("Choose a future return date.");
      const next = {
        revision: revision + 1,
        trip: trip ? { ...trip, endsAt, home } : null,
      };
      write(db, next);
      db.exec("COMMIT");
      return res.json(next);
    } finally {
      if (db.isTransaction) db.exec("ROLLBACK");
    }
  });
}
