import { DatabaseSync } from "node:sqlite";
import { resolve } from "node:path";
import { mkdirSync, existsSync, rmSync, rmdirSync } from "node:fs";
export function restore(file, target) {
  const source = new DatabaseSync(file, { readOnly: true });
  try {
    if (source.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("Damaged snapshot");
    source.prepare("SELECT id,data FROM items LIMIT 1").get();
    source.prepare("SELECT id FROM imports LIMIT 1").get();
    if (existsSync(target)) throw Error("Choose a new directory");
    mkdirSync(target, { mode: 0o700 });
    const path = resolve(target, "orbit.db");
    try {
      source.prepare("VACUUM INTO ?").run(path);
    } catch (e) {
      rmSync(path, { force: true });
      rmdirSync(target);
      throw e;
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
