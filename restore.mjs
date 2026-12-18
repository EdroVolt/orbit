// The guard is the first evaluated import. This module graph contains no .ts files.
import "./src/shared/require-node.mjs";
import { runRestoreCli } from "./src/cli/restore.mjs";

export { restore, runRestoreCli, verifySnapshot } from "./src/cli/restore.mjs";
if (import.meta.main) runRestoreCli();
