/**
 * Device copy of the app state. Small companies fit in localStorage (about 5 MB); a company with years of history
 * (a GamePlanPro migration) doesn't, so when a save hits the quota the copy moves to IndexedDB and localStorage keeps
 * only a marker. Reading the marker loads the IndexedDB copy (the store then hydrates asynchronously).
 */
import type { PersistStorage, StateStorage, StorageValue } from "zustand/middleware";

const MARK = "__idb__";
const DB = "plenum"; const STORE = "kv";
function open(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, fail) => { const transaction=db.transaction(STORE,mode); const r = fn(transaction.objectStore(STORE)); transaction.oncomplete = () => ok(r.result); transaction.onabort = () => fail(transaction.error); });
  } finally { db.close(); }
}
const idbGet = (k: string) => tx<string | undefined>("readonly", (s) => s.get(k) as IDBRequest<string | undefined>).then((v) => v ?? null).catch(() => null);
const idbSet = (k: string, v: string) => tx("readwrite", (s) => s.put(v, k)).then(() => undefined);
const idbDel = (k: string) => tx("readwrite", (s) => s.delete(k)).then(() => undefined).catch(() => undefined);

export const deviceStorage: StateStorage = {
  getItem: (name) => {
    let v: string | null = null;
    try { v = localStorage.getItem(name); } catch { return null; }
    return v === MARK && typeof indexedDB !== "undefined" ? idbGet(name) : v;
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
      return void idbDel(name);
    } catch {
      // Over the localStorage quota: keep the copy in IndexedDB instead.
      try { localStorage.setItem(name, MARK); } catch { /* leave it */ }
      if (typeof indexedDB !== "undefined") return idbSet(name, value).catch(() => { try { localStorage.removeItem(name); } catch { /* ignore */ } });
    }
  },
  removeItem: (name) => { try { localStorage.removeItem(name); } catch { /* ignore */ } return idbDel(name); },
};

/** Persist storage that writes the device copy at most every 1.5 s (and when the page is hidden): serializing a
 *  large company's state on every change would make the app sluggish. */
export function deferredStorage<S>(): PersistStorage<S> {
  let pending: { name: string; value: StorageValue<S> } | null = null; let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => { if (timer) clearTimeout(timer); timer = null; const p = pending; pending = null; if (p) void deviceStorage.setItem(p.name, JSON.stringify(p.value)); };
  if (typeof window !== "undefined") { window.addEventListener("pagehide", flush); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); }); }
  const parse = (v: string | null) => (v ? (JSON.parse(v) as StorageValue<S>) : null);
  return {
    getItem: (name) => { const v = deviceStorage.getItem(name); return v instanceof Promise ? v.then(parse) : parse(v); },
    setItem: (name, value) => { pending = { name, value }; if (!timer) timer = setTimeout(flush, 1500); },
    removeItem: (name) => { pending = null; if (timer) clearTimeout(timer); timer = null; return deviceStorage.removeItem(name); },
  };
}

export const queueStorage={
 load:(name:string)=>tx<string|undefined>("readonly",s=>s.get(name)),
 save:idbSet
}
