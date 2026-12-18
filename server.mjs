import { ensureNodeVersion } from "./src/shared/node-version.mjs";

ensureNodeVersion();
await import("./src/server/index.mjs");
