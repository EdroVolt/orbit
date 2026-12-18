import { pathToFileURL } from "node:url";
import { runHookCli } from "./src/mcp/hook.mjs";
export { activityUrl, metadata, runHookCli } from "./src/mcp/hook.mjs";
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  await runHookCli();
}
