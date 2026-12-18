// The guard is the first evaluated import. This module graph contains no .ts files.
import "./src/shared/require-node.mjs";
import { installModel } from "./src/server/semantic.mjs";

export { installModel, semantic } from "./src/server/semantic.mjs";
if (import.meta.main) {
  await installModel();
}
