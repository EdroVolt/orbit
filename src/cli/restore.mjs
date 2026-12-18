import { DatabaseSync } from "node:sqlite";
import { resolve, dirname, basename } from "node:path";
import fs from "node:fs";

function cleanupStage(stageDir, targetDir) {
  // Only the private mkdtemp directory belongs to this operation.
  const actual = fs.realpathSync(stageDir);
  if (
    dirname(actual) !== fs.realpathSync(targetDir) ||
    basename(actual) !== basename(stageDir) ||
    fs.lstatSync(stageDir).isSymbolicLink()
  )
    throw Error("Unexpected staging directory");
  fs.rmSync(stageDir, { recursive: true, force: true, maxRetries: 3 });
}
export function restore(file, target) {
  const source = new DatabaseSync(file, { readOnly: true });
  try {
    if (
      source.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok"
    )
      throw Error("Damaged snapshot");
    source.prepare("SELECT id,data FROM items LIMIT 1").get();
    source.prepare("SELECT id FROM imports LIMIT 1").get();
    const targetDir = resolve(target);
    try {
      fs.mkdirSync(targetDir, { mode: 0o700 });
    } catch (e) {
      if (e?.code === "EEXIST")
        throw Error("Choose a new directory", { cause: e });
      throw e;
    }
    const destPath = resolve(targetDir, "orbit.db");
    let stageDir, cleanupError;
    let published = false;
    try {
      stageDir = fs.mkdtempSync(resolve(targetDir, ".orbit-restore-"));
      const stagePath = resolve(stageDir, "orbit.db");
      source.prepare("VACUUM INTO ?").run(stagePath);
      fs.chmodSync(stagePath, 0o600);
      try {
        fs.linkSync(stagePath, destPath);
      } catch (cause) {
        if (cause.code === "EEXIST") throw cause;
        throw Object.assign(
          Error(
            "Restore requires a writable destination with hard-link support",
            { cause },
          ),
          { code: cause.code },
        );
      }
      published = true;
    } finally {
      if (stageDir) {
        try {
          cleanupStage(stageDir, targetDir);
        } catch (cause) {
          if (published)
            cleanupError = Error(
              "Database published. Before use, remove the private staging directory and any live hard link at " +
                stageDir,
              { cause },
            );
          else
            console.warn(
              "Check this restore staging folder for private files:",
              stageDir,
            );
        }
      }
      if (!published) {
        try {
          fs.rmdirSync(targetDir);
        } catch {
          /* Preserve competing files and the original error. */
        }
      }
    }
    if (cleanupError) throw cleanupError;
  } finally {
    source.close();
  }
}

export function runRestoreCli(argv = process.argv) {
  const [, , file, target] = argv;
  if (!file || !target) throw Error("node restore.mjs SNAPSHOT NEW_DIRECTORY");
  restore(file, target);
}

if (import.meta.main) {
  runRestoreCli();
}
