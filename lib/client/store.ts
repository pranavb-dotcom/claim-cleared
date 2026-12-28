// Remembers the last policy on this device only (IndexedDB), so returning users skip the upload.
// Nothing here leaves the browser. Every call fails quietly: private browsing can block storage.
import type { PolicyFacts } from "../types";

const DB = "claim-cleared";
const STORE = "kv";
const KEY = "current";

export interface Saved {
  policy: PolicyFacts;
  files: { name: string; type: string; blob: Blob }[];
  savedAt: number;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no indexedDB"));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | null> {
  try {
    const db = await open();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function savePolicy(policy: PolicyFacts, files: File[]): Promise<boolean> {
  const value: Saved = { policy, files: files.map((f) => ({ name: f.name, type: f.type, blob: f })), savedAt: Date.now() };
  const r = await run<IDBValidKey>("readwrite", (s) => s.put(value, KEY));
  return r !== null;
}

export async function loadPolicy(): Promise<{ policy: PolicyFacts; files: File[]; savedAt: number } | null> {
  const v = await run<Saved>("readonly", (s) => s.get(KEY));
  if (!v || !v.policy || !Array.isArray(v.files)) return null;
  const files = v.files.map((f) => new File([f.blob], f.name, { type: f.type }));
  return { policy: v.policy, files, savedAt: v.savedAt };
}

export async function forgetPolicy(): Promise<void> {
  await run("readwrite", (s) => s.delete(KEY));
}
