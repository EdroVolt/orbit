import { ensureNodeVersion } from "./src/shared/node-version.mjs";
import { runRestoreCli } from "./src/cli/restore.mjs";

ensureNodeVersion();
export { restore, runRestoreCli, verifySnapshot } from "./src/cli/restore.mjs";
if (import.meta.main) runRestoreCli();
