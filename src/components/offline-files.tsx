"use client";
import { useState, useEffect, useCallback } from "react";
import { useSync, files } from "@/lib/api";
type Draft = { id: string; scope: string; file: File; created: number };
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
  const shown = drafts.filter((d) => d.scope === scope);
  if (!scope || (!offline && !shown.length && !err && !busy)) return null;
  async function run(action: () => Promise<void>) {
    lock(true);
    fail("");
    try {
      await action();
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
        Saved on this device until uploaded or discarded. Reopen this job online
        to upload. Review the file list before retrying.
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
                await files.upload(woId, d.file, false);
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
