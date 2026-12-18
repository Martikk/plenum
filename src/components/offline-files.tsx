"use client";
import { useState, useEffect, useCallback } from "react";
import { useSync, files } from "@/lib/api";
export type Draft = {
  auto?: boolean;
  id: string;
  scope: string;
  file: File;
  created: number;
};
function transact<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const req = indexedDB.open("plenum-photo-drafts", 1);
    req.onupgradeneeded = () =>
      req.result
        .createObjectStore("drafts", { keyPath: "id" })
        .createIndex("scope", "scope");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction("drafts", mode);
      const op = fn(tx.objectStore("drafts"));
      tx.oncomplete = () => {
        db.close();
        resolve(op.result);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export default function OfflineFiles({
  woId,
  refresh,
}: {
  woId: number;
  refresh: () => void;
}) {
  const { tenant, user, offline } = useSync();
  const scope =
    tenant && user && woId ? JSON.stringify([tenant.id, user.email, woId]) : "";
  const [drafts, set] = useState<Draft[]>([]),
    [err, fail] = useState(""),
    [busy, lock] = useState(false);
  const reload = useCallback(async () => {
    if (scope)
      set(
        await transact<Draft[]>("readonly", (s) =>
          s.index("scope").getAll(scope),
        ),
      );
  }, [scope]);
  useEffect(() => {
    void reload().catch(() => fail("Device storage unavailable"));
  }, [reload]);
  useEffect(() => {
    const update = () => {
      void reload().catch(() => fail("Cannot read drafts"));
      refresh();
    };
    window.addEventListener("plenum-photo-sent", update);
    return () => window.removeEventListener("plenum-photo-sent", update);
  }, [reload, refresh]);
  const shown = drafts.filter((d) => d.scope === scope);
  if (!scope || (!offline && !shown.length && !err && !busy)) return null;
  async function run(action: () => Promise<void>) {
    lock(true);
    fail("");
    try {
      await action();window.dispatchEvent(new Event("plenum-photo-change"));
      await reload();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Could not store photo");
    } finally {
      lock(false);
    }
  }
  return (
    <section className="card p-3 mb-3 text-sm space-y-2">
      <b>Private photo drafts · #{woId}</b>
      <p>
        New photos upload privately when Drevark reconnects. Older drafts need
        manual upload.
      </p>
      {offline && (
        <input
          type="file"
          aria-label="Save offline photo"
          disabled={busy}
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file)
              void run(async () => {
                if (
                  file.size > 20 * 1024 * 1024 ||
                  !/^image\/(png|jpeg|webp)$/.test(file.type)
                )
                  throw Error("Select a JPEG, PNG or WebP up to 20 MB");
                await transact("readwrite", (s) =>
                  s.add({
                    auto: true,
                    file,
                    scope,
                    id: crypto.randomUUID(),
                    created: Date.now(),
                  }),
                );
              });
          }}
        />
      )}
      {shown.map((d) => (
        <div key={d.id} className="flex gap-2 flex-wrap items-center">
          {d.file.name} · {new Date(d.created).toLocaleString()}
          <button
            className="btn btn-sm"
            disabled={busy || offline}
            onClick={() =>
              void run(async () => {
                const state = useSync.getState();
                if (
                  state.user?.email !== user?.email ||
                  state.tenant?.id !== tenant?.id
                )
                  throw Error("Account changed");
                await files.upload(woId, d.file, false, {
                  tenant: tenant!.id,
                  email: user!.email,
                  id: d.id,
                });
                await transact("readwrite", (s) => s.delete(d.id));
                refresh();
              })
            }
          >
            Upload privately
          </button>
          <button
            className="btn btn-sm"
            disabled={busy}
            onClick={() => {
              if (confirm("Discard this device copy?"))
                void run(async () => {
                  await transact("readwrite", (s) => s.delete(d.id));
                });
            }}
          >
            Discard
          </button>
        </div>
      ))}
      {err && <p role="alert">{err}</p>}
    </section>
  );
}

export async function pendingPhotos(id:number,email:string){
 const prefix=JSON.stringify([id,email]).slice(0,-1)+","
 const drafts=await transact<Draft[]>("readonly",s=>s.index("scope").getAll(IDBKeyRange.bound(prefix,prefix+"\uffff")))
 return drafts.filter(d=>{const [tenant,owner]=JSON.parse(d.scope);return tenant===id&&email===owner})
}
let sending = false;
export function PhotoSync() {
  const { user, tenant, offline, ready } = useSync();
  const [message, set] = useState("");
  const email = user?.email,
    id = tenant?.id;
  useEffect(() => {
    let active = true;
    async function sync() {
      if (
        !email ||
        !id ||
        !ready ||
        offline ||
        !navigator.onLine ||
        sending ||
        !window.indexedDB
      )
        return;
      sending = true;
      try {
        const prefix = JSON.stringify([id, email]).slice(0, -1) + ",";
        const drafts = await transact<Draft[]>("readonly", (s) =>
          s.index("scope").getAll(IDBKeyRange.bound(prefix, prefix + "\uffff")),
        );
        let failed = 0;
        for (const d of drafts) {
          if (!d.auto) continue;
          const [company, owner, job] = JSON.parse(d.scope);
          if (company !== id || email !== owner) continue;
          const current = useSync.getState();
          if (
            !active ||
            current.user?.email !== email ||
            current.tenant?.id !== id
          )
            return;
          try {
            set("Sending private photo · #" + job);
            await files.upload(job, d.file, false, {
              tenant: id,
              email,
              id: d.id,
            });
            await transact("readwrite", (s) => s.delete(d.id));
            window.dispatchEvent(new Event("plenum-photo-sent"));
          } catch {
            failed++;
          }
        }
        if (active)
          set(
            failed
              ? failed +
                  " private photo(s) waiting. Check the job or reconnect to retry."
              : "",
          );
      } catch {
        if (active) set("Cannot access private photo storage.");
      } finally {
        sending = false;
      }
    }
    void sync();
    const timer = setInterval(sync, 60000);
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);window.addEventListener("plenum-retry-photos",sync);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);window.removeEventListener("plenum-retry-photos",sync);
    };
  }, [email, id, ready, offline]);
  return message && ready ? (
    <div className="px-4 py-2 text-sm" role="status">
      {message}
    </div>
  ) : null;
}
