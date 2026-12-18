import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export function metadata(input, source, project) {
  const phase = input.hook_event_name || input.hookEventName;
  const id = input.session_id || input.conversationId;
  if (!id || !["SessionStart", "Stop"].includes(phase)) return null;
  return {
    phase,
    source,
    project,
    session: createHash("sha256")
      .update(JSON.stringify([project, source, id]))
      .digest("hex"),
  };
}
export function activityUrl(env = process.env) {
  const port = env.ORBIT_MCP_PORT || "4321";
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535)
    throw new Error("Invalid Orbit port");
  return "http://127.0.0.1:" + port + "/api/activity";
}
export async function runHookCli(argv = process.argv) {
  try {
    const body = metadata(
      JSON.parse(readFileSync(0, "utf8")),
      argv[2],
      argv[3],
    );
    if (body)
      await fetch(activityUrl(), {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(1800),
      });
  } catch {
    /* Tracking must never block an assistant. */
  }
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  await runHookCli();
}
