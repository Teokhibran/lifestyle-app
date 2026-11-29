// Browser only: Log messages typed without a connection wait here (IndexedDB, so photos fit too)
// and are sent in order when the phone is back online. Falls back to memory if IndexedDB is missing.

export type Queued = {
  id: string; // also the clientId the server de-duplicates on
  text: string;
  date: string;
  mode: string;
  weekStart: string | null;
  image: Blob | null; // one photo (older queued messages)
  imagePath: string | null;
  images?: Blob[]; // already resized
  imagePaths?: string[]; // filled in as each photo is uploaded
  createdAt: number;
};

const DB = "lifestyle";
const STORE = "outbox";
let memory: Queued[] = [];

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  if (!db) return undefined;
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r ? (r.result as T) : undefined);
    t.onerror = () => reject(t.error);
  });
}

export async function enqueue(q: Queued): Promise<void> {
  const ok = await open();
  if (!ok) {
    memory = [...memory.filter((m) => m.id !== q.id), q];
    return;
  }
  await tx("readwrite", (s) => s.put(q));
}

export async function queued(): Promise<Queued[]> {
  const ok = await open();
  const all = ok ? ((await tx<Queued[]>("readonly", (s) => s.getAll())) ?? []) : memory;
  return [...all].sort((a, b) => a.createdAt - b.createdAt);
}

export async function update(id: string, patch: Partial<Queued>): Promise<void> {
  const all = await queued();
  const cur = all.find((q) => q.id === id);
  if (cur) await enqueue({ ...cur, ...patch });
}

export async function dequeue(id: string): Promise<void> {
  const ok = await open();
  if (!ok) {
    memory = memory.filter((m) => m.id !== id);
    return;
  }
  await tx("readwrite", (s) => s.delete(id));
}

/** fetch() that tells "no connection" apart from a server answer. */
export async function tryFetch(input: string, init?: RequestInit): Promise<Response | "offline"> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";
  try {
    return await fetch(input, init);
  } catch {
    return "offline";
  }
}
