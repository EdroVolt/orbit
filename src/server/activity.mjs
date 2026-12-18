// Assistant session activity API.
import { z } from "zod";
const event = z
  .object({
    source: z.enum(["Claude Code", "Codex", "Antigravity"]),
    session: z.string().regex(/^[a-f0-9]{64}$/),
    project: z.string().uuid(),
    phase: z.enum(["SessionStart", "Stop"]),
  })
  .strict();
export function activity(api, db, get) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS activity(session TEXT PRIMARY KEY,source TEXT, project TEXT, first TEXT,last TEXT, phase TEXT)",
  );
  api.get("/activity", (_, res) =>
    res.json(
      db.prepare("SELECT * FROM activity ORDER BY last DESC LIMIT 200").all(),
    ),
  );
  api.post("/activity", (req, res) => {
    if (
      req.get("X-Forwarded-For") ||
      req.get("Tailscale-User-Login") ||
      req.get("origin") ||
      !req.headers.host.startsWith("127.0.0.1:")
    )
      return res.sendStatus(403);
    const parsed = event.safeParse(req.body);
    if (!parsed.success || get(parsed.data.project)?.kind !== "project")
      return res.sendStatus(400);
    const { source, session, project, phase } = parsed.data,
      now = new Date().toISOString();
    db.prepare(
      "INSERT INTO activity VALUES(?,?,?,?,?,?) ON CONFLICT(session) DO UPDATE SET last=excluded.last,phase=excluded.phase",
    ).run(session, source, project, now, now, phase);
    db.prepare("DELETE FROM activity WHERE last < ?").run(
      new Date(Date.now() - 30 * 86400000).toISOString(),
    );
    res.json({ ok: true });
  });
}
