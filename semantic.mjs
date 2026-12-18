import { installModel } from "./src/server/semantic.mjs";
export { installModel, semantic } from "./src/server/semantic.mjs";
if (import.meta.main) {
  await installModel();
}
