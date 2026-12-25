import { workerData, parentPort } from "node:worker_threads";
import { DatabaseSync } from "node:sqlite";
import { checkVersion, claim } from "./recovery.mjs";

// Use a separate SQLite write lock for scanner lifetime, leaving the data file writable.
const { path, now, barrier } = workerData;
const state = new Int32Array(barrier);
const preflight = new DatabaseSync(path, { readOnly: true });
try {
  checkVersion(preflight, 7);
} finally {
  preflight.close();
}
const lock = new DatabaseSync(path + ".scanner", { timeout: 0 });
try {
  parentPort.postMessage("ready");
  if (Atomics.wait(state, 0, 0, 15000) === "timed-out")
    throw Error("Startup timeout");
  try {
    lock.exec("BEGIN IMMEDIATE");
  } catch (error) {
    if (error.errcode !== 5) throw error;
  }
  if (lock.isTransaction) {
    const db = new DatabaseSync(path);
    try {
      parentPort.postMessage({ owner: true, count: claim(db, "phone", now) });
    } finally {
      db.close();
    }
    // Keep ownership until both contenders have reported.
    if (Atomics.wait(state, 1, 0, 15000) === "timed-out")
      throw Error("Shutdown timeout");
  } else parentPort.postMessage({ owner: false, count: 0 });
} finally {
  lock.close();
}
