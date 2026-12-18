import "./src/shared/require-node.mjs";
export const { restore, runRestoreCli, verifySnapshot } =
  await import("./src/cli/restore.mjs");
if (import.meta.main) runRestoreCli();
