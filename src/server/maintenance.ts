import { DatabaseSync } from "node:sqlite";
import type { Router, RequestHandler } from "express";

// Install before the work and hook routes. Owner previews stay available.
export function assistantMaintenance(api: Router, value: string | undefined) {
  if (value === undefined || value === "0") return;
  if (value !== "1") throw Error("ORBIT_ASSISTANT_PAUSE must be 0 or 1");
  const paused: RequestHandler = (_req, res) => res.sendStatus(503);
  api.use("/work", paused);
  api.post("/activity", paused);
}

export function releaseMaintenance(api: Router, value: string | undefined) {
  if (value === undefined || value === "0") return false;
  if (value !== "1") throw Error("ORBIT_RELEASE_MAINTENANCE must be 0 or 1");
  const freeze: RequestHandler = (req, res, next) => {
    const path = req.path;
    if (
      req.method === "GET" &&
      /^\/(items|activity|plan|features|status|accounts|watch|health|privacy\/review)$/.test(
        path,
      )
    )
      return next();
    if (
      req.method === "POST" &&
      (path === "/inbox/page" ||
        path === "/inbox/lookup" ||
        /^\/privacy\/(review\/(apply|preview|decide)|preview\/[^/]+)$/.test(
          path,
        ))
    )
      return next();
    if (
      req.method === "PATCH" &&
      /^\/items\/[^/]+$/.test(path) &&
      (req.body as { privacyChange?: unknown })?.privacyChange
    )
      return next();
    return res
      .status(503)
      .send("Release maintenance. Only privacy changes are available.");
  };
  api.use(freeze);
  api.get("/features", (_req, res) =>
    res.json({ meetings: [], releaseMaintenance: true }),
  );
  for (const path of ["/accounts", "/watch", "/status"])
    api.get(path, (_req, res) => res.json({}));
  return true;
}

// Fail before openDatabase can create a workspace at an unintended path.
export function checkReleaseTarget(dir: string | undefined) {
  if (!dir?.trim())
    throw Error("Release maintenance requires explicit ORBIT_DATA");
  const db = new DatabaseSync(dir + "/orbit.db", { readOnly: true });
  try {
    const version = db.prepare("PRAGMA user_version").get()?.user_version;
    if (version !== 3 && version !== 6)
      throw Error("Unexpected release schema");
    db.prepare("SELECT id,data FROM items LIMIT 0").all();
    db.prepare("SELECT id FROM imports LIMIT 0").all();
  } finally {
    db.close();
  }
}
