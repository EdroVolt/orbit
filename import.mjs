import { ensureNodeVersion } from "./src/shared/node-version.mjs";

ensureNodeVersion();
await import("./src/cli/import.mjs");
