import { ensureNodeVersion } from "./src/shared/node-version.mjs";

ensureNodeVersion();
await import("./src/mcp/install-hooks.mjs");
