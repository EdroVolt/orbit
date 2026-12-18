import { routines, quiet } from "./routines.mjs";
import { watch } from "./watch.mjs";
import { semantic } from "./semantic.mjs";
import { migrate, SCHEMA_VERSION } from "./db/migrations.mjs";
import { category } from "../shared/brief.mjs";
import express from "express";
import { activity } from "./activity.mjs";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { z } from "zod";
import { clearTokenCache, sync } from "./providers.mjs";
import { setupAuth, calendarDisabled, calendarEnabled } from "./auth.mjs";
import { setupPush } from "./push.mjs";
const port = Number(process.env.PORT || 4321),
  dir = process.env.ORBIT_DATA || "data",
  backupDir = process.env.ORBIT_BACKUP_DIR || dir;
mkdirSync(dir, { recursive: true });
if (backupDir !== dir) {
  try {
    mkdirSync(backupDir, { recursive: true });
  } catch {
    console.warn("Backup directory unavailable at startup");
  }
}
const db = new DatabaseSync(dir + "/orbit.db");
let warned = false;
const walDeadline = Date.now() + 2000;
while (true) {
  let err;
  try {
    if (db.prepare("PRAGMA journal_mode=WAL").get()?.journal_mode === "wal")
      break;
  } catch (e) {
    err = e;
  }
  if (Date.now() >= walDeadline) {
    console.warn("WAL mode deferred until next restart", err?.code || "");
    break;
  }
  if (!warned) {
    console.warn("Retrying WAL setup", err?.code || "");
    warned = true;
  }
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
}
db.exec("PRAGMA busy_timeout=5000");
migrate(db);
const app = express(),
  api = express.Router();
const remoteOrigin = process.env.ORBIT_ORIGIN
  ? new URL(process.env.ORBIT_ORIGIN)
  : null;
const origins = [
  "http://localhost:" + port,
  "http://127.0.0.1:" + port,
  remoteOrigin?.origin,
].filter(Boolean);
const allowedHosts = new Set(origins.map((x) => new URL(x).host));
const allowedOrigins = new Set(origins);
app.use((req, res, next) => {
  const owner = process.env.ORBIT_TAILSCALE_USER;
  const login = req.get("Tailscale-User-Login");
  const remote = !!remoteOrigin && remoteOrigin.host === req.headers.host;
  if (
    (remote || login || req.get("X-Forwarded-For") || req.get("Forwarded")) &&
    (!remote || !owner || login !== owner)
  )
    return res.sendStatus(403);
  if (
    !allowedHosts.has(req.headers.host) ||
    (req.headers.origin && !allowedOrigins.has(req.headers.origin)) ||
    (req.headers["sec-fetch-site"] === "cross-site" &&
      req.path.startsWith("/api"))
  )
    return res.sendStatus(403);
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy":
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    "Referrer-Policy": "no-referrer",
  });
  next();
});
app.use("/api", api);
api.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "GET" && !req.is("application/json"))
    return res.sendStatus(415);
  next();
}, express.json());
const schema = z.object({
  kind: z.enum(["task", "decision", "project", "update", "message"]),
  title: z.string().trim().min(1).max(500),
  notes: z.string().max(20000).default(""),
  project: z.string().default(""),
  source: z.string().max(100).default("You"),
  due: z
    .union([z.literal(""), z.string().datetime({ offset: true })])
    .default(""),
  done: z.boolean().default(false),
  priority: z.enum(["High", "Normal"]).default("Normal"),
  archived: z.boolean().default(false),
  triage: z
    .enum(["Automatic", "Action", "Waiting", "FYI"])
    .default("Automatic"),
  url: z
    .literal("")
    .or(z.string().regex(/^https:\/\//i))
    .optional(),
});
const get = (id) =>
  JSON.parse(
    db.prepare("SELECT data FROM items WHERE id=?").get(id)?.data || "null",
  );
const save = (item) => {
  db.prepare("INSERT OR REPLACE INTO items VALUES(?,?)").run(
    item.id,
    JSON.stringify(item),
  );
  return item;
};
api.get("/health", (req, res) => {
  const row = db.prepare("SELECT COUNT(*) AS count FROM items").get();
  res.json({
    ok: true,
    uptimeSeconds: Math.floor(process.uptime()),
    schemaVersion: SCHEMA_VERSION,
    itemsCount: row?.count ?? 0,
  });
});
api.get("/items", (req, res) =>
  res.json(
    db
      .prepare("SELECT data FROM items ORDER BY rowid DESC")
      .all()
      .map((r) => JSON.parse(r.data)),
  ),
);
api.get("/work", (req, res) =>
  res.json(
    db
      .prepare(
        "SELECT data FROM items WHERE json_extract(data,'$.kind') IN ('project','task','decision','update') ORDER BY rowid DESC",
      )
      .all()
      .map((r) => JSON.parse(r.data)),
  ),
);
activity(api, db, get);
watch(api, process.env);
semantic(api, db, process.env.ORBIT_MODEL_HOME);
api.get("/features", (req, res) =>
  res.json({
    ai: !!process.env.ORBIT_MODEL_HOME,
    meetings: calendarEnabled(process.env) ? meetings : [],
    calendarDisabled: calendarDisabled(process.env),
    calendar: calendarEnabled(process.env),
    calendarError:
      !!status.Calendar &&
      status.Calendar !== "Not configured" &&
      !status.Calendar.startsWith("Synced"),
  }),
);
const plan = routines(api, db, backupDir, save);
api.post("/capture", (req, res) => {
  const parsed = z
    .object({ id: z.string().uuid(), title: z.string().trim().min(1).max(500) })
    .safeParse(req.body);
  if (!parsed.success) return res.sendStatus(400);
  const { id, title } = parsed.data;
  const key = "capture:" + id;
  db.exec("BEGIN IMMEDIATE");
  try {
    if (
      db.prepare("INSERT OR IGNORE INTO imports VALUES(?)").run(key).changes
    ) {
      const now = new Date().toISOString();
      save({
        id: crypto.randomUUID(),
        kind: "task",
        title,
        source: "You",
        notes: "",
        project: "",
        created: now,
        updated: now,
        due: "",
        done: false,
        priority: "Normal",
      });
    }
    db.exec("COMMIT");
  } catch (e) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw e;
  }
  res.json({ id });
});
function write(req, res) {
  const old = req.params.id ? get(req.params.id) : null;
  if (req.params.id && !old) return res.sendStatus(404);
  const parsed = schema.safeParse({ ...old, ...req.body });
  if (!parsed.success)
    return res.status(400).send("Check the title, date and notes.");
  const v = parsed.data;
  if (v.kind === "project") v.project = "";
  if (old?.kind === "message" && v.kind !== "message") {
    v.done = false;
    v.archived = false;
    v.triage = "Automatic";
  }
  if (
    (v.project && get(v.project)?.kind !== "project") ||
    (old?.kind === "project" && v.kind !== "project")
  )
    return res.status(400).send("Invalid project");
  res.json(
    save({
      ...v,
      completedAt:
        v.kind === "task" && v.done
          ? old?.done
            ? old.completedAt
            : new Date().toISOString()
          : undefined,
      id: old?.id || crypto.randomUUID(),
      created: old?.created || new Date().toISOString(),
      updated: new Date().toISOString(),
    }),
  );
}
api.post("/items", write);
api.patch("/items/:id", write);
const workPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(500).optional(),
    notes: z.string().max(20000).optional(),
    project: z.string().max(160).optional(),
    due: z
      .union([z.literal(""), z.string().datetime({ offset: true })])
      .optional(),
    done: z.boolean().optional(),
    priority: z.enum(["High", "Normal"]).optional(),
  })
  .strict();
const WORK_KINDS = new Set(["project", "task", "decision", "update"]);
api.patch("/work/:id", (req, res) => {
  const old = get(req.params.id);
  if (!old || !WORK_KINDS.has(old.kind)) return res.sendStatus(404);
  const parsed = workPatchSchema.safeParse(req.body);
  if (!parsed.success || !Object.keys(parsed.data).length)
    return res.status(400).send("Check the title, date and notes.");
  const patch = parsed.data;
  if (
    old.kind !== "task" &&
    (patch.done !== undefined ||
      patch.due !== undefined ||
      patch.priority !== undefined)
  )
    return res
      .status(400)
      .send("Only tasks support completion, due dates or priority.");
  if (old.kind === "project" && patch.project)
    return res.status(400).send("Invalid project");
  if (patch.project && get(patch.project)?.kind !== "project")
    return res.status(400).send("Invalid project");
  const merged = schema.safeParse({ ...old, ...patch, kind: old.kind });
  if (!merged.success)
    return res.status(400).send("Check the title, date and notes.");
  const v = merged.data;
  if (v.kind === "project") v.project = "";
  res.json(
    save({
      ...v,
      completedAt:
        v.kind === "task" && v.done
          ? old.done
            ? old.completedAt
            : new Date().toISOString()
          : undefined,
      id: old.id,
      created: old.created || new Date().toISOString(),
      updated: new Date().toISOString(),
    }),
  );
});
const purgeSchema = z.object({
  mode: z.enum(["archive-fyi", "purge-archived"]),
  olderThanDays: z.number().int().min(1).max(365).default(30),
});
api.post("/inbox/purge", (req, res) => {
  const parsed = purgeSchema.safeParse(req.body);
  if (!parsed.success) return res.sendStatus(400);
  const { mode, olderThanDays } = parsed.data;
  const now = new Date();
  const cutoff = now.getTime() - olderThanDays * 86400000;
  let updated = 0;
  let deleted = 0;
  db.exec("BEGIN IMMEDIATE");
  try {
    const rows = db
      .prepare(
        "SELECT data FROM items WHERE json_extract(data,'$.kind')='message'",
      )
      .all();
    for (const row of rows) {
      const item = JSON.parse(row.data);
      if (mode === "archive-fyi") {
        if (!item.archived && category(item) === "FYI") {
          save({ ...item, archived: true, updated: now.toISOString() });
          updated++;
        }
      } else if (item.archived) {
        const stamp = Date.parse(item.updated || item.created || "");
        if (Number.isFinite(stamp) && stamp < cutoff) {
          db.prepare("DELETE FROM items WHERE id=?").run(item.id);
          deleted++;
        }
      }
    }
    db.exec("COMMIT");
  } catch (e) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw e;
  }
  res.json(mode === "archive-fyi" ? { updated } : { deleted });
});
api.delete("/items/:id", (req, res) => {
  if (
    db
      .prepare("SELECT id FROM items WHERE json_extract(data,'$.project')=?")
      .get(req.params.id)
  )
    return res.status(409).send("Move linked records first.");
  db.prepare("DELETE FROM items WHERE id=?").run(req.params.id);
  db.prepare("DELETE FROM activity WHERE project=?").run(req.params.id);
  res.json({ ok: true });
});
let meetings = [];
let status = {},
  running;
function refresh() {
  if (running) return running;
  const events = [];
  return (running ??= sync(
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
            created: now,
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
    process.env,
    persist,
  )
    .then((s) => {
      meetings = s.Calendar?.startsWith("Synced") ? events : [];
      return (status = plan.record(s));
    })
    .catch(() => {
      meetings = [];
      return (status = { Sync: "Failed" });
    })
    .finally(() => (running = null)));
}
const persist = setupAuth(app, api, port, dir, async () => {
  clearTokenCache();
  meetings = [];
  if (running) await running;
  return refresh();
});
api.get("/status", (req, res) => res.json(status));
api.post("/sync", async (req, res) => res.json(await refresh()));
const push = setupPush(
  api,
  db,
  undefined,
  () => quiet(plan.hours(), new Date()),
  dir,
);
let scanning;
function scan() {
  if (scanning) return;
  try {
    const current = plan
      .tick()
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
routineTimer.unref();
app.use(express.static("dist"));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.status || 500).send("Request failed");
});
let syncTimer;
const server = app.listen(port, "127.0.0.1", () => {
  console.log("Orbit http://127.0.0.1:" + port);
  refresh();
  syncTimer = setInterval(refresh, 600000);
  syncTimer.unref();
});
let closing = false;
function shutdown() {
  if (closing) return;
  closing = true;
  const pushing = push.stop();
  clearInterval(routineTimer);
  clearInterval(syncTimer);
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
    Promise.allSettled([running, scanning, pushing]).finally(finish);
  });
  server.closeIdleConnections?.();
  setTimeout(finish, 5000).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
