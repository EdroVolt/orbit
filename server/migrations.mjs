export const SCHEMA_VERSION = 2;

export function migrate(db) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,data TEXT NOT NULL);CREATE TABLE IF NOT EXISTS imports(id TEXT PRIMARY KEY)",
  );
  const current = db.prepare("PRAGMA user_version").get().user_version;
  if (current < 1) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_items_kind
          ON items(json_extract(data, '$.kind'));
        CREATE INDEX IF NOT EXISTS idx_items_project
          ON items(json_extract(data, '$.project'));
        CREATE INDEX IF NOT EXISTS idx_items_active
          ON items(
            COALESCE(json_extract(data, '$.done'), 0),
            COALESCE(json_extract(data, '$.archived'), 0)
          );
        PRAGMA user_version = 1;
      `);
      db.exec("COMMIT");
    } catch (error) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw error;
    }
  }
  if (current < 2) {
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS embeddings(
          hash TEXT PRIMARY KEY,
          vector BLOB NOT NULL,
          accessed INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_embeddings_accessed
          ON embeddings(accessed);
        PRAGMA user_version = 2;
      `);
      db.exec("COMMIT");
    } catch (error) {
      if (db.isTransaction) db.exec("ROLLBACK");
      throw error;
    }
  }
  return db.prepare("PRAGMA user_version").get().user_version;
}
