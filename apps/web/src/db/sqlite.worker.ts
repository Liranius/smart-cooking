import * as Comlink from "comlink";
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
// Explicitly import the WASM URL so Vite can properly resolve it in all build modes
import sqliteWasmUrl from "@sqlite.org/sqlite-wasm/sqlite3.wasm?url";
import { migrations } from "@smart-cooking/sqlite-schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let db: any = null;

async function getDb() {
  if (db) return db;

  const sqlite3 = await sqlite3InitModule({
    print: (...args: unknown[]) => console.log("[sqlite]", ...args),
    printErr: (...args: unknown[]) => console.error("[sqlite]", ...args),
    locateFile: () => sqliteWasmUrl,
  });

  // Open OPFS database with SAHPool VFS
  try {
    db = new sqlite3.oo1.OpfsDb("/smart-cooking.sqlite", "c");
  } catch {
    console.warn("OPFS not available, using in-memory database");
    db = new sqlite3.oo1.DB("/smart-cooking.sqlite", "c");
  }

  // Run migrations
  await runMigrations(db);
  return db;
}

async function runMigrations(database: NonNullable<typeof db>) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS _meta (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Check current schema version
  let currentVersion = 0;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const row = database.exec("SELECT value FROM _meta WHERE key = 'schema_version'", { rowMode: "object" }) as any[];
    if (Array.isArray(row) && row.length > 0) {
      currentVersion = parseInt(row[0].value as string, 10);
    }
  } catch {
    currentVersion = 0;
  }

  // Execute pending migrations within transactions
  for (const migration of migrations) {
    if (migration.version > currentVersion) {
      database.exec("BEGIN");
      try {
        database.exec(migration.sql);
        database.exec(
          "INSERT OR REPLACE INTO _meta(key, value) VALUES('schema_version', ?)",
          { bind: [String(migration.version)] },
        );
        database.exec("COMMIT");
      } catch (err) {
        database.exec("ROLLBACK");
        throw err;
      }
    }
  }
}

const workerApi = {
  async init() {
    await getDb();
  },

  async exec(sql: string, params: unknown[] = []) {
    const d = await getDb();
    d.exec(sql, { bind: params });
  },

  async query(sql: string, params: unknown[] = []) {
    const d = await getDb();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows = d.exec(sql, { bind: params, rowMode: "object" }) as any[];
    return Array.isArray(rows) ? rows : [];
  },

  async run(sql: string, params: unknown[] = []) {
    const d = await getDb();
    d.exec(sql, { bind: params });
  },

  async exportDb(): Promise<Uint8Array> {
    const d = await getDb();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const capi = (d as any).capi;
    if (capi?.sqlite3_js_db_export) {
      return capi.sqlite3_js_db_export(d);
    }
    throw new Error("Database export not supported");
  },

  async importDb(data: Uint8Array) {
    const sqlite3 = await sqlite3InitModule({
      locateFile: () => sqliteWasmUrl,
    });
    if (db) {
      db.close();
      db = null;
    }
    db = new sqlite3.oo1.OpfsDb("/smart-cooking.sqlite", "c");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const capi = (db as any).capi;
    if (capi?.sqlite3_js_db_import) {
      capi.sqlite3_js_db_import(db, data);
    } else {
      throw new Error("Database import not supported");
    }
  },
};

Comlink.expose(workerApi);
