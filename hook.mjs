import { pathToFileURL } from "node:url";
import { ensureNodeVersion } from "./src/shared/node-version.mjs";
import { runHookCli } from "./src/mcp/hook.mjs";

ensureNodeVersion();
export { activityUrl, metadata, runHookCli } from "./src/mcp/hook.mjs";
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  await runHookCli();
}
