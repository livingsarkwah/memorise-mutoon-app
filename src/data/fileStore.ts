/**
 * A tiny key → Blob store on IndexedDB, for texts the user imports (their
 * content.json and audio files), the cached online texts and downloaded audio.
 * Bundled texts don't use it.
 */
const DB_NAME = 'memorise-files';
const STORE = 'files';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    // Wait for the whole transaction: a full disk only shows up when it commits.
    tx.oncomplete = () => resolve(req.result as T);
    tx.onabort = () => reject(tx.error ?? req.error);
  });
}

export const fileStore = {
  get: (key: string) => run<Blob | undefined>('readonly', (s) => s.get(key)),
  put: (key: string, blob: Blob) => run<void>('readwrite', (s) => s.put(blob, key)),
  remove: (key: string) => run<void>('readwrite', (s) => s.delete(key)),
  keys: (prefix: string) =>
    run<string[]>('readonly', (s) => s.getAllKeys(IDBKeyRange.bound(prefix, prefix + '\uffff'))),
  /** Deletes every file whose key starts with `prefix`. */
  removePrefix: (prefix: string) =>
    run<void>('readwrite', (s) => s.delete(IDBKeyRange.bound(prefix, prefix + '\uffff'))),
  clear: () => run<void>('readwrite', (s) => s.clear()),
};
