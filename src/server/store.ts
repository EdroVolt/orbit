import { mkdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { OrbitRecord } from "../shared/contracts.ts";
import { migrate } from "./db/migrations.mjs";

export interface ItemStore {
  db: DatabaseSync;
  get(id: string): OrbitRecord | null;
  save(item: OrbitRecord): OrbitRecord;
}

export function openDatabase(dir: string, backupDir: string): DatabaseSync {
  mkdirSync(dir, { recursive: true });
  if (backupDir !== dir) {
    try {
      mkdirSync(backupDir, { recursive: true });
    } catch {
      console.warn("Backup directory unavailable at startup");
    }
  }
  const db = new DatabaseSync(dir + "/orbit.db");
  let warned = false;
  const walDeadline = Date.now() + 2000;
  while (true) {
    let err: { code?: string } | undefined;
    try {
      const row = db.prepare("PRAGMA journal_mode=WAL").get();
      if (row?.journal_mode === "wal") break;
    } catch (e) {
      err = e as { code?: string };
    }
    if (Date.now() >= walDeadline) {
      console.warn("WAL mode deferred until next restart", err?.code || "");
      break;
    }
    if (!warned) {
      console.warn("Retrying WAL setup", err?.code || "");
      warned = true;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  }
  db.exec("PRAGMA busy_timeout=5000");
  migrate(db);
  return db;
}

export function createItemStore(db: DatabaseSync): ItemStore {
  const get = (id: string): OrbitRecord | null => {
    const raw = db.prepare("SELECT data FROM items WHERE id=?").get(id)?.data;
    return JSON.parse(
      typeof raw === "string" ? raw : "null",
    ) as OrbitRecord | null;
  };
  const save = (item: OrbitRecord): OrbitRecord => {
    db.prepare("INSERT OR REPLACE INTO items VALUES(?,?)").run(
      item.id,
      JSON.stringify(item),
    );
    return item;
  };
  return { db, get, save };
}
