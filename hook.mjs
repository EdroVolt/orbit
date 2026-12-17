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
  const endpoint = new URL("http://127.0.0.1:4321/api/activity");
  endpoint.port = env.ORBIT_MCP_PORT || env.PORT || "4321";
  return endpoint.href;
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    const body = metadata(
      JSON.parse(readFileSync(0, "utf8")),
      process.argv[2],
      process.argv[3],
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
