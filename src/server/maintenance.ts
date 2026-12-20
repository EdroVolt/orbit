import type { Router, RequestHandler } from "express";

// Install before the work and hook routes. Owner previews stay available.
export function assistantMaintenance(api: Router, value: string | undefined) {
  if (value === undefined || value === "0") return;
  if (value !== "1") throw Error("ORBIT_ASSISTANT_PAUSE must be 0 or 1");
  const paused: RequestHandler = (_req, res) => res.sendStatus(503);
  api.use("/work", paused);
  api.post("/activity", paused);
}
