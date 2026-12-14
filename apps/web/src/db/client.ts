import * as Comlink from "comlink";

import type { WorkerApi, SqlParams, SqlStatement } from "./sqlite.worker";

let workerPromise: Promise<Comlink.Remote<WorkerApi>> | null = null;

async function getWorker(): Promise<Comlink.Remote<WorkerApi>> {
  if (!workerPromise) {
    const worker = new Worker(new URL("./sqlite.worker.ts", import.meta.url), { type: "module" });
    const raw = Comlink.wrap<WorkerApi>(worker);
    workerPromise = (async () => {
      // Comlink cannot reply when the browser blocks the worker script itself.
      const startup = new AbortController();
      const failed = new Promise<never>((_, reject) => {
        worker.addEventListener(
          "error",
          (event) => reject(new Error(event.message || "SQLite worker failed to load")),
          { signal: startup.signal },
        );
      });
      try {
        await Promise.race([raw.init(), failed]);
      } catch (error) {
        console.error("SQLite initialization failed", error);
        worker.terminate();
        throw error;
      } finally {
        startup.abort();
      }
      return raw;
    })();
  }
  return workerPromise;
}

class Database {
  async init() {
    await getWorker();
  }

  async query<T = Record<string, unknown>>(sql: string, params: SqlParams = []): Promise<T[]> {
    const w = await getWorker();
    return (await w.query(sql, params)) as T[];
  }

  async exec(sql: string, params: SqlParams = []) {
    const w = await getWorker();
    return w.exec(sql, params);
  }

  async batch(statements: SqlStatement[]) {
    const w = await getWorker();
    return w.batch(statements);
  }

  async run(sql: string, params: SqlParams = []) {
    const w = await getWorker();
    return w.exec(sql, params);
  }

  async exportDb(): Promise<Uint8Array> {
    const w = await getWorker();
    return w.exportDb();
  }

  async importDb(data: Uint8Array) {
    const w = await getWorker();
    return w.importDb(data);
  }
}

export const db = new Database();
