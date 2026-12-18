import type { DatabaseSync } from "node:sqlite";
import type { OrbitRecord } from "../shared/contracts.ts";
import { clearTokenCache, sync } from "./providers.mjs";

export interface SyncController {
  setPersist(persistFn: unknown): void;
  refresh(): Promise<Record<string, string>>;
  resetAndRefresh(): Promise<Record<string, string>>;
  getMeetings(): OrbitRecord[];
  getStatus(): Record<string, string>;
  getRunning(): Promise<Record<string, string>> | null;
}

export function createSyncController(options: {
  db: DatabaseSync;
  save: (item: OrbitRecord) => OrbitRecord;
  env: Record<string, string | undefined>;
  recordHealth: (status: Record<string, string>) => Record<string, string>;
}): SyncController {
  const { db, save, env, recordHealth } = options;
  let meetings: OrbitRecord[] = [];
  let status: Record<string, string> = {};
  let running: Promise<Record<string, string>> | null = null;
  let persist: unknown;

  function refresh(): Promise<Record<string, string>> {
    if (running) return running;
    const events: OrbitRecord[] = [];
    const job = (
      sync as (
        add: (item: OrbitRecord) => void,
        runtimeEnv: Record<string, string | undefined>,
        persistStore: unknown,
        syncOptions: {
          db: DatabaseSync;
          progress: (message: string) => void;
        },
      ) => Promise<Record<string, string>>
    )(
      (item) => {
        if (item.source === "Calendar") {
          events.push(item);
          return;
        }
        db.exec("BEGIN IMMEDIATE");
        try {
          if (
            db.prepare("INSERT OR IGNORE INTO imports VALUES(?)").run(item.id)
              .changes
          ) {
            const now = new Date().toISOString();
            save({
              ...item,
              id: crypto.randomUUID(),
              created: item.created ?? now,
              updated: now,
              done: false,
              project: "",
              due: "",
            });
          }
          db.exec("COMMIT");
        } catch (e) {
          if (db.isTransaction) db.exec("ROLLBACK");
          throw e;
        }
      },
      env,
      persist,
      {
        db,
        progress(message: string) {
          status = { ...status, Gmail: message };
        },
      },
    )
      .then((s) => {
        meetings = s.Calendar?.startsWith("Synced") ? events : [];
        status = recordHealth(s);
        return status;
      })
      .catch(() => {
        meetings = [];
        status = { Sync: "Failed" };
        return status;
      })
      .finally(() => {
        running = null;
      });
    running = job;
    return job;
  }

  return {
    setPersist(persistFn: unknown) {
      persist = persistFn;
    },
    refresh,
    async resetAndRefresh() {
      clearTokenCache();
      meetings = [];
      if (running) await running;
      return refresh();
    },
    getMeetings: () => meetings,
    getStatus: () => status,
    getRunning: () => running,
  };
}
