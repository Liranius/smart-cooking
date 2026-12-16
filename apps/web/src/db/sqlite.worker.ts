import { demoMode } from "@/demo-mode";
import { RecipeSnapshot } from "@smart-cooking/recipe-schema";
import { checkSnapshotSteps } from "./session-snapshot";
import * as Comlink from "comlink";
import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import sqliteWasmUrl from "@sqlite.org/sqlite-wasm/sqlite3.wasm?url";
import { hasSnapshot, openSnapshotStore, supportsSyncAccess } from "./sqlite-snapshot";
import { migrations } from "@smart-cooking/sqlite-schema";

type Sqlite = Awaited<ReturnType<typeof sqlite3InitModule>>;
type Database = InstanceType<Sqlite["oo1"]["DB"]>;
export type SqlParams = (string | number | null | undefined | boolean | bigint | Uint8Array)[];
export type SqlStatement = { sql: string; params: SqlParams; requireChanges?: boolean };
const versionQuery = "SELECT value FROM _meta WHERE key = 'schema_version'";

function migrate(db: Database) {
  db.exec("CREATE TABLE IF NOT EXISTS _meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const version = Number(db.selectValue(versionQuery) ?? 0);
  const pendingMigrations = migrations.filter((entry) => entry.version > version);
  for (const migration of pendingMigrations) {
    db.transaction(() => {
      db.exec(migration.sql);
      db.exec("INSERT OR REPLACE INTO _meta (key, value) VALUES ('schema_version', ?)", {
        bind: [String(migration.version)],
      });
    });
  }
  return pendingMigrations.length > 0;
}

function deserialize(sqlite: Sqlite, db: Database, data: Uint8Array) {
  const { capi } = sqlite;
  const ptr = capi.sqlite3_malloc(data.byteLength);
  if (!ptr) throw new Error("Cannot allocate memory for the backup");
  sqlite.wasm.heap8u().set(data, ptr);
  // SQLite owns the buffer, including on deserialize failure.
  db.checkRc(
    capi.sqlite3_deserialize(
      db,
      "main",
      ptr,
      data.length,
      data.length,
      capi.SQLITE_DESERIALIZE_FREEONCLOSE | capi.SQLITE_DESERIALIZE_RESIZEABLE,
    ),
  );
  db.exec("PRAGMA trusted_schema=OFF");
}

function loadImage(sqlite: Sqlite, db: Database, data: Uint8Array) {
  deserialize(sqlite, db, data);
  if (
    db.selectValue("PRAGMA integrity_check") !== "ok" ||
    db.selectValue("SELECT count(*) FROM sqlite_schema WHERE type IN ('view','trigger')") !== 0
  ) {
    throw new Error("Invalid Smart Cooking backup");
  }
  const version = Number(db.selectValue(versionQuery));
  if (!migrations.some((entry) => entry.version === version)) {
    throw new Error("Unsupported backup schema version");
  }
  return migrate(db);
}

async function optionalHandle<T extends FileSystemHandle>(handle: Promise<T>) {
  try {
    return await handle;
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") return undefined;
    throw error;
  }
}

type Storage = { db: Database; save?: (image: Uint8Array) => Promise<void> };

async function openPersistentDb(sqlite: Sqlite): Promise<Storage> {
  const root = await navigator.storage.getDirectory();
  const file = "smart-cooking.sqlite";
  const directory = ".smart-cooking-sahpool";
  const main = await optionalHandle(root.getFileHandle(file));
  const pool = await optionalHandle(root.getDirectoryHandle(directory));
  const openFile = () => ({ db: new sqlite.oo1.OpfsDb(`/${file}`, "c") });
  // An earlier failed WebKit open can leave a zero-byte file. Never bypass data,
  // a recovery journal or an existing pool on a lock, permissions or I/O error.
  if (main && (await main.getFile()).size > 0) return openFile();
  if (!pool) {
    for (const suffix of ["-journal", "-wal", "-shm"]) {
      if (await optionalHandle(root.getFileHandle(file + suffix))) {
        if (!main) throw new Error("SQLite recovery files exist without the main database");
        return openFile();
      }
    }
  }
  const snapshot = !pool && ((await hasSnapshot()) || !(await supportsSyncAccess(root)));
  if (!snapshot && !pool && (main || typeof sqlite.oo1.OpfsDb === "function")) return openFile();

  // Both the SAH pool and a cached SQLite image require one writer per origin.
  return new Promise<Storage>((resolve, reject) => {
    void navigator.locks
      .request(directory, { ifAvailable: true }, async (lock) => {
        if (!lock) throw new Error("The local database is open in another tab");
        if (snapshot) {
          const { image, save } = await openSnapshotStore();
          const db = new sqlite.oo1.DB(":memory:", "c");
          const migrated = image ? loadImage(sqlite, db, image) : migrate(db);
          if (!image || migrated) await save(sqlite.capi.sqlite3_js_db_export(db));
          resolve({ db, save });
        } else {
          const vfs = await sqlite.installOpfsSAHPoolVfs({ directory });
          resolve({ db: new vfs.OpfsSAHPoolDb(`/${file}`) });
        }
        // Terminating this dedicated worker releases both the lock and the handles.
        await new Promise<void>(() => {});
      })
      .catch(reject);
  });
}

async function openDatabase() {
  const sqlite = await sqlite3InitModule({ locateFile: () => sqliteWasmUrl });
  const storage: Storage = demoMode
    ? { db: new sqlite.oo1.DB(":memory:", "c") }
    : await openPersistentDb(sqlite);
  if (!storage.save) migrate(storage.db);
  storage.db.exec("PRAGMA foreign_keys=ON");
  return { sqlite, ...storage };
}

const connection = openDatabase();

function restore(sqlite: Sqlite, db: Database, data: Uint8Array) {
  const backup = new sqlite.oo1.DB(":memory:", "c");
  try {
    loadImage(sqlite, backup, data);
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
      for (const row of db.selectObjects(
        "SELECT * FROM cooking_session_recipe WHERE snapshot IS NOT NULL",
      )) {
        if (typeof row.snapshot !== "string") throw new Error("Invalid recipe snapshot");
        const recipe = RecipeSnapshot.parse(JSON.parse(row.snapshot));
        const ids = db.selectValues(
          "SELECT step_id FROM scheduled_step WHERE session_id=? AND recipe_id=?",
          [row.session_id, row.recipe_id],
        );
        checkSnapshotSteps(recipe, ids.map(String));
      }
    });
  } finally {
    backup.close();
  }
}

// Comlink can dispatch another call while IndexedDB is committing. Serialize
// mutations and publish the new SQLite connection only after a successful commit.
let pending = Promise.resolve();
function write(change: (db: Database, sqlite: Sqlite) => void) {
  const result = pending.then(async () => {
    const current = await connection;
    const { sqlite, db, save } = current;
    if (!save) return change(db, sqlite);

    const next = new sqlite.oo1.DB(":memory:", "c");
    try {
      deserialize(sqlite, next, sqlite.capi.sqlite3_js_db_export(db));
      next.exec("PRAGMA foreign_keys=ON");
      change(next, sqlite);
      await save(sqlite.capi.sqlite3_js_db_export(next));
    } catch (error) {
      next.close();
      throw error;
    }
    current.db = next;
    db.close();
  });
  pending = result.catch(() => {});
  return result;
}

const workerApi = {
  async init() {
    await connection;
  },
  exec(sql: string, params: SqlParams = []) {
    return write((db) => {
      db.exec(sql, { bind: params });
    });
  },
  batch(statements: SqlStatement[]) {
    return write((db) => {
      db.transaction(() => {
        for (const { sql, params, requireChanges } of statements) {
          db.exec(sql, { bind: params });
          if (requireChanges && !db.selectValue("SELECT changes()"))
            throw new Error("记录已变更或只读");
        }
      });
    });
  },
  async query(sql: string, params: SqlParams = []) {
    await pending;
    return (await connection).db.selectObjects(sql, params);
  },
  async exportDb() {
    await pending;
    const { sqlite, db } = await connection;
    return sqlite.capi.sqlite3_js_db_export(db);
  },
  importDb(data: Uint8Array) {
    return write((db, sqlite) => restore(sqlite, db, data));
  },
};

export type WorkerApi = typeof workerApi;
Comlink.expose(workerApi);
