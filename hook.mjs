// The guard is the first evaluated import. This module graph contains no .ts files,
// so the guard runs before any later import is evaluated.
import "./src/shared/require-node.mjs";
import { pathToFileURL } from "node:url";
import { runHookCli } from "./src/mcp/hook.mjs";

export { activityUrl, metadata, runHookCli } from "./src/mcp/hook.mjs";
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  await runHookCli();
}
