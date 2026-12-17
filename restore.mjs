import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import fs from "node:fs";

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
    let stageDir;
    let published = false;
    try {
      stageDir = fs.mkdtempSync(resolve(targetDir, ".orbit-restore-"));
      const stagePath = resolve(stageDir, "orbit.db");
      source.prepare("VACUUM INTO ?").run(stagePath);
      fs.chmodSync(stagePath, 0o600);
      fs.linkSync(stagePath, destPath);
      published = true;
    } finally {
      if (stageDir) {
        try {
          fs.rmSync(resolve(stageDir, "orbit.db"), { force: true });
          fs.rmdirSync(stageDir);
        } catch {
          console.warn("Check the restore staging folder for remaining files.");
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
  } finally {
    source.close();
  }
}

if (import.meta.main) {
  const [, , file, target] = process.argv;
  if (!file || !target) throw Error("node restore.mjs SNAPSHOT NEW_DIRECTORY");
  restore(file, target);
}
