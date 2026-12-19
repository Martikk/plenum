import { siteLog, recordSite } from "./api";
type Pending = {
  key: string;
  site: number;
  scope: string;
  body: Record<string, unknown>;
  at: number;
};
export type Cache = Awaited<ReturnType<typeof siteLog>>;
function storage<T>(op: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("drevark-site", 1);
    open.onerror = () => reject(open.error);
    open.onupgradeneeded = () => open.result.createObjectStore("field");
    open.onsuccess = () => {
      const db = open.result,
        t = db.transaction("field", "readwrite"),
        r = op(t.objectStore("field"));
      t.oncomplete = () => {
        db.close();
        resolve(r.result);
      };
      t.onabort = () => {
        db.close();
        reject(t.error || Error("Device storage unavailable"));
      };
    };
  });
}
export const fieldScope = () => localStorage.getItem("dv-field-scope") || "";
export const readCache = (scope: string, id: number) =>
  storage<Cache | undefined>((s) => s.get("site:" + scope + ":" + id));
export const cacheSite = (scope: string, id: number, log: Cache) =>
  storage((s) => s.put(log, "site:" + scope + ":" + id));
export const pending = async (scope: string) =>
  (
    await storage<Pending[]>((s) =>
      s.getAll(
        IDBKeyRange.bound("pending:" + scope + ":", "pending:" + scope + ":~"),
      ),
    )
  ).sort((a, b) => a.at - b.at);
export async function enqueue(scope: string, site: number, body: object) {
  if (!scope || scope !== fieldScope())
    throw Error("Sign in again before saving");
  const clientId = crypto.randomUUID(),
    key = "pending:" + scope + ":" + clientId;
  await storage((s) =>
    s.put(
      { site, scope, body: { ...body, clientId }, key, at: Date.now() },
      key,
    ),
  );
}
let sending: Promise<void> | undefined;
export function transmit(scope: string) {
  if (sending) return sending;
  sending = (async () => {
    const blocked: string[] = [];
    for (const entry of await pending(scope)) {
      try {
        if (!scope || scope !== fieldScope()) break;
        const log = await siteLog(entry.site);
        if (scope !== fieldScope()) break;
        // New reports append to current history. Status changes retain their original version.
        await recordSite(entry.site, {
          ...entry.body,
          version: entry.body.root ? entry.body.version : log.version,
        });
        await storage((s) => s.delete(entry.key));
      } catch (err) {
        const code = (err as { status?: number }).status;
        if (!code || code === 401) throw err;
        blocked.push("Site " + entry.site + " · " + (err as Error).message);
      }
    }
    if (blocked.length) throw Error(blocked.join(" / "));
  })().finally(() => {
    sending = undefined;
  });
  return sending;
}
