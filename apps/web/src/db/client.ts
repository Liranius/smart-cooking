import * as Comlink from "comlink";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type WorkerApi = any;

let workerPromise: Promise<WorkerApi> | null = null;

async function getWorker(): Promise<WorkerApi> {
  if (!workerPromise) {
    const worker = new Worker(
      new URL("./sqlite.worker.ts", import.meta.url),
      { type: "module" },
    );
    const raw = Comlink.wrap<WorkerApi>(worker);
    workerPromise = (async () => {
      await raw.init();
      return raw;
    })();
  }
  return workerPromise;
}

class Database {
  async init() {
    await getWorker();
  }

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    const w = await getWorker();
    return (await w.query(sql, params)) as T[];
  }

  async exec(sql: string, params: unknown[] = []) {
    const w = await getWorker();
    return w.exec(sql, params);
  }

  async run(sql: string, params: unknown[] = []) {
    const w = await getWorker();
    return w.run(sql, params);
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
