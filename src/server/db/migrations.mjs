// SQLite schema migrations for Orbit.
export const SCHEMA_VERSION = 6;

export function migrate(db) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY,data TEXT NOT NULL);CREATE TABLE IF NOT EXISTS imports(id TEXT PRIMARY KEY)",
  );
  if (db.prepare("PRAGMA user_version").get().user_version >= SCHEMA_VERSION) {
    return db.prepare("PRAGMA user_version").get().user_version;
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    const current = db.prepare("PRAGMA user_version").get().user_version;
    if (current < 1) {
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
    }
    if (current < 2) {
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
    }
    if (current < 3) {
      db.exec(`CREATE TABLE gmail_sync(
 account TEXT PRIMARY KEY, scope TEXT NOT NULL, legacy INTEGER NOT NULL,
 history TEXT, resume TEXT, page TEXT, trail TEXT NOT NULL DEFAULT '[]',
 scanned INTEGER NOT NULL DEFAULT 0
 ); PRAGMA user_version=3;`);
    }
    if (current < 4) {
      db.exec(`
        CREATE TABLE privacy_state(
          singleton INTEGER PRIMARY KEY CHECK(singleton=1),
          ready INTEGER NOT NULL CHECK(ready IN (0,1))
        );
        INSERT INTO privacy_state SELECT 1, NOT EXISTS(
          SELECT 1 FROM items WHERE json_extract(data,'$.kind')='task'
        );
        CREATE TABLE item_privacy(
          id TEXT PRIMARY KEY,
          restricted INTEGER NOT NULL DEFAULT 0 CHECK(restricted IN (0,1)),
          evidence TEXT CHECK(evidence IN ('strong','moderate')),
          reviewed INTEGER NOT NULL DEFAULT 0 CHECK(reviewed IN (0,1))
        );
        PRAGMA user_version=4;
      `);
    }
    if (current < 5) {
      db.exec(`
        CREATE TABLE inbox_links(
          request TEXT PRIMARY KEY,
          fingerprint TEXT,
          task TEXT UNIQUE,
          message TEXT
        );
        CREATE INDEX inbox_links_message ON inbox_links(message);
        PRAGMA user_version=5;
      `);
    }
    if (current < 6) {
      db.exec(`
        ALTER TABLE item_privacy ADD COLUMN decision TEXT
          CHECK(decision IN ('private','inherit','unrelated'));
        PRAGMA user_version=6;
      `);
      if (
        db
          .prepare(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='restore_hold'",
          )
          .get()
      ) {
        db.exec("UPDATE privacy_state SET ready=0; DROP TABLE restore_hold;");
      }
    }
    db.exec("COMMIT");
  } catch (error) {
    if (db.isTransaction) db.exec("ROLLBACK");
    throw error;
  }
  return db.prepare("PRAGMA user_version").get().user_version;
}
