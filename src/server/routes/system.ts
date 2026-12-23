import process from "node:process";
import type { Router } from "express";
import type { DatabaseSync } from "node:sqlite";
import type { FeaturesState, HealthResponse } from "../../shared/contracts.ts";
import { calendarDisabled, calendarEnabled } from "../auth.mjs";
import { SCHEMA_VERSION } from "../db/migrations.mjs";
import type { SyncController } from "../sync.ts";

export function registerHealth(api: Router, db: DatabaseSync) {
  api.get("/health", (_req, res) => {
    const row = db.prepare("SELECT COUNT(*) AS count FROM items").get();
    const payload: HealthResponse = {
      ok: true,
      uptimeSeconds: Math.floor(process.uptime()),
      schemaVersion: SCHEMA_VERSION,
      itemsCount: typeof row?.count === "number" ? row.count : 0,
    };
    res.json(payload);
  });
}
export function registerSystemRoutes(
  api: Router,
  options: {
    db: DatabaseSync;
    env: Record<string, string | undefined>;
    syncState: SyncController;
  },
): void {
  const { db, env, syncState } = options;

  registerHealth(api, db);
  api.get("/features", (_req, res) => {
    const status = syncState.getStatus();
    const payload: FeaturesState = {
      ai: !!env.ORBIT_MODEL_HOME,
      meetings: calendarEnabled(env) ? syncState.getMeetings() : [],
      calendarDisabled: calendarDisabled(env),
      calendar: calendarEnabled(env),
      calendarError:
        !!status.Calendar &&
        status.Calendar !== "Not configured" &&
        !status.Calendar.startsWith("Synced"),
    };
    res.json(payload);
  });

  api.get("/status", (_req, res) => res.json(syncState.getStatus()));
  api.post("/sync", async (_req, res) => res.json(await syncState.refresh()));
}
