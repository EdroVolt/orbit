import { routines, quiet } from "./routines.mjs";
import { watch } from "./watch.mjs";
import { semantic } from "./semantic.mjs";
import express from "express";
import { activity } from "./activity.mjs";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { z } from "zod";
import { sync } from "./providers.mjs";
import { setupAuth, calendarDisabled } from "./auth.mjs";
import { setupPush } from "./push.mjs";
const port = Number(process.env.PORT || 4321),
  dir = process.env.ORBIT_DATA || "data";
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(dir + "/orbit.db");
db.exec(
  "CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,data TEXT NOT NULL);CREATE TABLE IF NOT EXISTS imports(id TEXT PRIMARY KEY)",
);
const app = express(),
  api = express.Router();
const origins = [
  "http://localhost:" + port,
  "http://127.0.0.1:" + port,
  process.env.ORBIT_ORIGIN,
].filter(Boolean);
app.use((req, res, next) => {
  const owner = process.env.ORBIT_TAILSCALE_USER;
  const login = req.get("Tailscale-User-Login");
  const remote =
    !!process.env.ORBIT_ORIGIN &&
    new URL(process.env.ORBIT_ORIGIN).host === req.headers.host;
  if (
    (remote || login || req.get("X-Forwarded-For")) &&
    (!remote || !owner || login !== owner)
  )
    return res.sendStatus(403);
  if (
    !origins.some((x) => new URL(x).host === req.headers.host) ||
    (req.headers.origin && !origins.includes(req.headers.origin)) ||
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
    .or(z.string().regex(/^https:\/\//))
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
api.get("/items", (req, res) =>
  res.json(
    db
      .prepare("SELECT data FROM items ORDER BY rowid DESC")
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
    meetings:
      process.env.ORBIT_GMAIL_ONLY === "yes" || calendarDisabled(process.env)
        ? []
        : meetings,
    calendarDisabled: calendarDisabled(process.env),
    calendar:
      !calendarDisabled(process.env) &&
      process.env.ORBIT_GMAIL_ONLY === "no" &&
      !!process.env.GOOGLE_REFRESH_TOKEN,
    calendarError:
      !!status.Calendar &&
      status.Calendar !== "Not configured" &&
      !status.Calendar.startsWith("Synced"),
  }),
);
const plan = routines(api, db, dir, save);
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
      if (db.prepare("SELECT id FROM imports WHERE id=?").get(item.id)) return;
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
      db.prepare("INSERT INTO imports VALUES(?)").run(item.id);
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
  meetings = [];
  if (running) await running;
  return refresh();
});
api.get("/status", (req, res) => res.json(status));
api.post("/sync", async (req, res) => res.json(await refresh()));
setupPush(api, db, undefined, () => quiet(plan.hours(), new Date()));
function scan() {
  try {
    plan.tick().catch(() => console.warn("Snapshot failed"));
  } catch {
    console.warn("Routine scan failed");
  }
}
scan();
setInterval(scan, 30000).unref();
app.use(express.static("dist"));
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.status || 500).send("Request failed");
});
app.listen(port, "127.0.0.1", () => {
  console.log("Orbit http://127.0.0.1:" + port);
  refresh();
  setInterval(refresh, 600000);
});
