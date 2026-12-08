// One opaque SQLite image. IndexedDB only provides atomic replacement, not a second schema.
const databaseName = "smart-cooking-sqlite";
const storeName = "snapshots";
const imageKey = "main";

export async function hasSnapshot() {
  return (
    typeof indexedDB.databases === "function" &&
    (await indexedDB.databases()).some(({ name }) => name === databaseName)
  );
}

export async function openSnapshotStore() {
  const store = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  store.onversionchange = () => store.close();
  const image = await new Promise<unknown>((resolve, reject) => {
    const tx = store.transaction(storeName);
    const read = tx.objectStore(storeName).get(imageKey);
    tx.oncomplete = () => resolve(read.result);
    tx.onabort = () => reject(tx.error);
  });
  if (image !== undefined && (!(image instanceof Uint8Array) || !image.length)) {
    throw new Error("Invalid stored SQLite image");
  }
  return {
    image,
    save: (bytes: Uint8Array) => {
      return new Promise<void>((resolve, reject) => {
        const tx = store.transaction(storeName, "readwrite");
        // A successful put can still be rolled back (e.g. on quota exhaustion).
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.objectStore(storeName).put(bytes, imageKey);
      });
    },
  };
}

export async function supportsSyncAccess(root: FileSystemDirectoryHandle) {
  // Windows WebKit exposes the method but rejects it in a dedicated worker.
  const name = `.smart-cooking-probe-${crypto.randomUUID()}`;
  const probe = await root.getFileHandle(name, { create: true });
  try {
    const file = probe as FileSystemFileHandle & {
      createSyncAccessHandle?: () => Promise<{ close(): void }>;
    };
    if (!file.createSyncAccessHandle) return false;
    const handle = await file.createSyncAccessHandle();
    handle.close();
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotSupportedError") return false;
    throw error;
  } finally {
    await root.removeEntry(name);
  }
}
