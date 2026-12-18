// Side-effect guard: import first so unsupported runtimes fail with a clear message.
import { ensureNodeVersion } from "./node-version.mjs";

ensureNodeVersion();
