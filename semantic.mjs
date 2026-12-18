import { ensureNodeVersion } from "./src/shared/node-version.mjs";
import { installModel } from "./src/server/semantic.mjs";

ensureNodeVersion();
export { installModel, semantic } from "./src/server/semantic.mjs";
if (import.meta.main) {
  await installModel();
}
