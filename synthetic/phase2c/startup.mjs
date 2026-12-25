// B.4.1 only. All paths originate in a disposable restart fixture.
import { randomInt } from "node:crypto";
import {
  lstatSync,
  readFileSync,
  openSync,
  readSync,
  closeSync,
} from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { restartFixture, validateSchema } from "./storage.mjs";

function inspect(path, identity, supported) {
  const header = Buffer.alloc(20);
  const fd = openSync(path, "r");
  try {
    readSync(fd, header);
  } finally {
    closeSync(fd);
  }
  if (header[18] !== 1 || header[19] !== 1)
    return { decision: "repair-required" };
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec("BEGIN");
    if (db.prepare("PRAGMA application_id").get().application_id !== identity)
      return { decision: "locate-workspace" };
    const version = db.prepare("PRAGMA user_version").get().user_version;
    const result = (decision) => ({ decision, version, supported });
    if (version > supported) return result("update-required");
    if (![3, 6, 7].includes(version)) return result("unsupported");
    if (
      db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok" ||
      db.prepare("PRAGMA foreign_key_check").get()
    )
      return result("repair-required");
    try {
      validateSchema(db, version);
    } catch {
      return result("repair-required");
    }
    if (version >= 6) {
      const { ready } = db
        .prepare("SELECT ready FROM privacy_state WHERE singleton=1")
        .get();
      if (ready === 0) return result("recovery-only");
      if (ready !== 1) return result("repair-required");
    }
    if (
      version === 7 &&
      db.prepare("SELECT 1 FROM migration_hold WHERE reason='restored'").get()
    )
      return result("recovery-only");
    return result(
      version === supported ? "check-ownership" : "migration-required",
    );
  } finally {
    db.close();
  }
}

const stat = (path) => lstatSync(path, { throwIfNoEntry: false });
const sidecars = (path) =>
  ["-wal", "-shm", "-journal"].some((suffix) => stat(path + suffix));

// application_id stands in for a separately pinned workspace identity.
// Production identity, lock acquisition and durable recovery are later work.
export function startupFixture() {
  const workspace = restartFixture();
  const path = workspace.db.location();
  const identity = randomInt(1, 0x7fffffff);
  workspace.db.exec(`PRAGMA application_id=${identity}`);
  const snapshot = path + ".snapshot";

  let interrupted = false;
  function preflight({ operation, state, supported = 7, confirmed = false }) {
    try {
      if (
        ![3, 6, 7].includes(supported) ||
        !["start", "rollback", "new", "upgrade"].includes(operation)
      )
        return { decision: "unsupported" };
      if (interrupted) return { decision: "recovery-only" };
      if (state !== "normal")
        return {
          decision: ["recovering", "interrupted"].includes(state)
            ? "recovery-only"
            : "verify-state",
        };
      const file = stat(path);
      if (sidecars(path)) return { decision: "verify-state" };
      if (operation === "new")
        return {
          decision:
            confirmed === true && !file && !stat(snapshot)
              ? "initialize-only"
              : "verify-destination",
        };
      if (!file?.isFile() || !file.size || file.nlink !== 1)
        return { decision: "locate-workspace" };
      // This rehearsal accepts only offline, checkpointed rollback-journal fixtures.
      const result = inspect(path, identity, supported);
      if (operation === "upgrade" && result.decision === "check-ownership")
        return { ...result, decision: "already-current" };
      return result;
    } catch {
      return { decision: "repair-required" };
    }
  }

  // The caller supplies simulated owner approval and exclusivity. Recheck after migration.
  function rehearseUpgrade({ approved, exclusive, state }, migrate) {
    const before = preflight({ operation: "upgrade", state });
    if (
      before.decision !== "migration-required" ||
      approved !== true ||
      exclusive !== true
    )
      return { decision: "upgrade-blocked" };
    try {
      if (
        !stat(snapshot)?.isFile() ||
        sidecars(snapshot) ||
        !readFileSync(path).equals(readFileSync(snapshot)) ||
        checkSnapshot(before.version).decision !== "check-ownership"
      )
        return { decision: "verify-backup" };
    } catch {
      return { decision: "verify-backup" };
    }
    interrupted = true;
    migrate();
    interrupted = false;
    return preflight({ operation: "start", state });
  }

  function checkSnapshot(supported) {
    try {
      if (
        stat(snapshot)?.isFile() &&
        stat(snapshot).nlink === 1 &&
        !sidecars(snapshot) &&
        [3, 6, 7].includes(supported)
      )
        return inspect(snapshot, identity, supported);
    } catch {
      // Do not expose SQLite or filesystem diagnostics.
    }
    return { decision: "verify-backup" };
  }
  function launch(request, next) {
    const result = preflight(request);
    if (result.decision === "check-ownership") next();
    return result;
  }
  return {
    workspace,
    path,
    snapshot,
    checkSnapshot,
    preflight,
    launch,
    rehearseUpgrade,
  };
}
