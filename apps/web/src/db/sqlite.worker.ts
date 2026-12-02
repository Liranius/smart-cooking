import * as Comlink from "comlink";
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import sqliteWasmUrl from "@sqlite.org/sqlite-wasm/sqlite3.wasm?url";
import { migrations } from "@smart-cooking/sqlite-schema";

type Sqlite = Awaited<ReturnType<typeof sqlite3InitModule>>;
type Database = InstanceType<Sqlite["oo1"]["DB"]>;
export type SqlParams = (string | number | null | undefined | boolean | bigint | Uint8Array)[];
const versionQuery = "SELECT value FROM _meta WHERE key = 'schema_version'";

function migrate(db: Database) {
  db.exec("CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const version = Number(db.selectValue(versionQuery) ?? 0);
  for (const migration of migrations.filter((entry) => entry.version > version)) {
    db.transaction(() => {
      db.exec(migration.sql);
      db.exec("INSERT OR REPLACE INTO _meta (key, value) VALUES ('schema_version', ?)", {
        bind: [String(migration.version)],
      });
    });
  }
}

async function openDatabase() {
  const sqlite = await sqlite3InitModule({ locateFile: () => sqliteWasmUrl });
  let db: Database;
  try {
    // Keep the existing OPFS VFS and filename so installed clients retain their data.
    db = new sqlite.oo1.OpfsDb("/smart-cooking.sqlite", "c");
  } catch {
    console.warn("OPFS unavailable; using an in-memory database");
    db = new sqlite.oo1.DB(":memory:", "c");
  }
  migrate(db);
  return { sqlite, db };
}

const connection = openDatabase();

function restore(sqlite: Sqlite, db: Database, data: Uint8Array) {
  const backup = new sqlite.oo1.DB(":memory:", "c");
  const { capi } = sqlite;
  try {
    const ptr = capi.sqlite3_malloc(data.byteLength);
    if (!ptr) throw new Error("Cannot allocate memory for the backup");
    sqlite.wasm.heap8u().set(data, ptr);
    // SQLite owns the buffer, including on deserialize failure.
    backup.checkRc(
      capi.sqlite3_deserialize(
        backup,
        "main",
        ptr,
        data.length,
        data.length,
        capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE,
      ),
    );
    backup.exec("PRAGMA trusted_schema=OFF");
    if (
      backup.selectValue("PRAGMA integrity_check") !== "ok" ||
      backup.selectValue("SELECT count(*) FROM sqlite_schema WHERE type IN ('view','trigger')") !==
        0
    ) {
      throw new Error("Invalid Smart Cooking backup");
    }
    const version = Number(backup.selectValue(versionQuery));
    if (!migrations.some((entry) => entry.version === version)) {
      throw new Error("Unsupported backup schema version");
    }
    migrate(backup);
    // Select identifiers from the installed schema. No imported SQL runs against the live database.
    const tables = db
      .selectValues(
        "SELECT name FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' ORDER BY rowid",
      )
      .map(String);
    db.transaction(() => {
      db.exec("PRAGMA defer_foreign_keys=ON");
      for (const table of [...tables].reverse()) db.exec(`DELETE FROM "${table}"`);
      for (const table of tables) {
        const columns = db.selectObjects(`PRAGMA table_info("${table}")`).map((column) => {
          if (typeof column.name !== "string") throw new Error("Invalid schema column");
          return `"${column.name.replaceAll('"', '""')}"`;
        });
        const insert = `INSERT INTO "${table}" (${columns.join(",")}) VALUES (${columns.map(() => "?").join(",")})`;
        const select = `SELECT ${columns.map((col) => "src." + col).join(",")} FROM "${table}" AS src`;
        for (const row of backup.selectArrays(select)) db.exec(insert, { bind: row });
      }
      if (db.selectArray("PRAGMA foreign_key_check")) throw new Error("Invalid backup references");
    });
  } finally {
    backup.close();
  }
}

const workerApi = {
  async init() {
    await connection;
  },
  async exec(sql: string, params: SqlParams = []) {
    (await connection).db.exec(sql, { bind: params });
  },
  async query(sql: string, params: SqlParams = []) {
    return (await connection).db.selectObjects(sql, params);
  },
  async exportDb() {
    const { sqlite, db } = await connection;
    return sqlite.capi.sqlite3_js_db_export(db);
  },
  async importDb(data: Uint8Array) {
    const { sqlite, db } = await connection;
    restore(sqlite, db, data);
  },
};

export type WorkerApi = typeof workerApi;
Comlink.expose(workerApi);
