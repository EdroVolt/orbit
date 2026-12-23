import { registerTime, readTime } from "./workspaceTime.ts";
import {
  assistantMaintenance,
  releaseMaintenance,
  checkReleaseTarget,
} from "./maintenance.ts";
import process from "node:process";
import express, { type ErrorRequestHandler } from "express";
import { activity } from "./activity.mjs";
import { setupAuth } from "./auth.mjs";
import { setupPush } from "./push.mjs";
import { registerInboxRoutes } from "./routes/inbox.ts";
import { registerItemRoutes } from "./routes/items.ts";
import { registerSystemRoutes, registerHealth } from "./routes/system.ts";
import { quiet, routines } from "./routines.mjs";
import { createOriginGuard, registerApiJsonMiddleware } from "./security.ts";
import { semantic } from "./semantic.mjs";
import { createItemStore, openDatabase } from "./store.ts";
import { createSyncController } from "./sync.ts";
import { watch } from "./watch.mjs";

const unrefTimer = (timer: unknown): void => {
  (timer as { unref?: () => void })?.unref?.();
};

const port = Number(process.env.PORT || 4321);
const dir = process.env.ORBIT_DATA || "data";
const backupDir = process.env.ORBIT_BACKUP_DIR || dir;

const app = express();
const api = express.Router();

app.use(createOriginGuard(port, process.env));
app.use("/api", api);
registerApiJsonMiddleware(api);

assistantMaintenance(api, process.env.ORBIT_ASSISTANT_PAUSE);
const maintenance = releaseMaintenance(
  api,
  process.env.ORBIT_RELEASE_MAINTENANCE,
);
if (maintenance) checkReleaseTarget(process.env.ORBIT_DATA);
const db = openDatabase(dir, maintenance ? dir : backupDir);
const store = createItemStore(db);
registerTime(api, db);
registerItemRoutes(api, store, maintenance, () => readTime(db).zone);
registerInboxRoutes(api, store);
activity(api, db, store.get);

const plan = routines(api, db, backupDir, store.save);
function startServices() {
  watch(api, process.env);
  semantic(api, db, process.env.ORBIT_MODEL_HOME);
  const syncState = createSyncController({
    db,
    save: store.save,
    env: process.env,
    recordHealth: (s) => plan.record(s),
  });
  syncState.setPersist(
    setupAuth(app, api, port, dir, () => syncState.resetAndRefresh()),
  );
  registerSystemRoutes(api, { db, env: process.env, syncState });

  const push = setupPush(
    api,
    db,
    undefined,
    () => quiet(plan.hours(), new Date()),
    dir,
  );

  let scanning: Promise<unknown> | null = null;
  function scan() {
    if (scanning) return;
    try {
      const current = Promise.resolve(plan.tick())
        .catch(() => console.warn("Snapshot failed"))
        .finally(() => {
          if (scanning === current) scanning = null;
        });
      scanning = current;
    } catch {
      console.warn("Routine scan failed");
    }
  }
  scan();
  const routineTimer = setInterval(scan, 30000);
  unrefTimer(routineTimer);

  return {
    syncState,
    stop() {
      clearInterval(routineTimer);
      return [push.stop(), scanning];
    },
  };
}
const services = maintenance ? undefined : startServices();
if (maintenance) registerHealth(api, db);
app.use(express.static("dist"));
const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  const status =
    typeof (err as { status?: unknown })?.status === "number"
      ? (err as { status: number }).status
      : 500;
  res.status(status).send("Request failed");
};
app.use(errorHandler);

let syncTimer: ReturnType<typeof setInterval> | undefined;
const server = app.listen(port, "127.0.0.1", () => {
  console.log("Orbit http://127.0.0.1:" + port);
  if (!services) return;
  const { syncState } = services;
  void syncState.refresh();
  syncTimer = setInterval(() => void syncState.refresh(), 600000);
  unrefTimer(syncTimer);
});

let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  const pending = services?.stop() ?? [];
  if (syncTimer !== undefined) clearInterval(syncTimer);
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    try {
      db.close();
    } catch {
      /* Database already closed. */
    }
    process.exit(0);
  };
  server.close(() => {
    Promise.allSettled([services?.syncState.getRunning(), ...pending]).finally(
      finish,
    );
  });
  server.closeIdleConnections?.();
  unrefTimer(setTimeout(finish, 5000));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
