"use client";
import { useState, useEffect } from "react";
import { Download, Trash2 } from "lucide-react";
import { type FileRow, useSync } from "@/lib/api";
import { downloads, forget, fieldEvent, saveFile } from "@/lib/field-files";
export function SavedJobFiles({
  woId,
  rows,
}: {
  woId: number;
  rows?: FileRow[];
}) {
  const [list, setList] = useState<Awaited<ReturnType<typeof downloads>>>([]),
    [problem, note] = useState(""),
    [busy, set] = useState(false);
  const { tenant, user, offline } = useSync();
  useEffect(() => {
    if (!tenant || !user) return;
    let active = true;
    async function load() {
      try {
        const local = (await downloads()).filter((r) => r.job === woId);
        if (active) setList(local);
      } catch {
        if (active) note("Saved files unavailable on this device.");
      }
    }
    void load();
    window.addEventListener(fieldEvent, load);
    return () => {
      active = false;
      window.removeEventListener(fieldEvent, load);
    };
  }, [woId, user, tenant]);
  async function act(fn: () => Promise<void>) {
    set(true);
    note("");
    try {
      await fn();
    } catch (e) {
      note((e as Error).message);
    } finally {
      set(false);
    }
  }
  const missing =
    rows?.filter(
      (row) => row.wo_id === woId && !list.some((l) => l.file === row.id),
    ) ?? [];
  if (!list.length && !missing.length && !problem) return null;
  return (
    <details className="card p-3 text-sm mb-3" open={offline}>
      <summary className="cursor-pointer">
        Offline files · {list.length} saved
      </summary>
      <p className="my-2 text-ink-2">
        Copies expire after 24 hours. Removing a copy leaves the original on the
        server.
      </p>
      {list.map((r) => (
        <div className="flex items-center justify-between gap-2" key={r.key}>
          <button
            className="min-h-11 text-primary break-all text-left"
            onClick={() => {
              if (r.expires <= Date.now()) {
                note("Copy expired. Reconnect and save it again.");
                return;
              }
              const link = document.createElement("a");
              link.href = URL.createObjectURL(r.blob);
              link.download = r.name;
              link.click();
              setTimeout(() => URL.revokeObjectURL(link.href), 60000);
            }}
          >
            {r.name}
          </button>
          <button
            disabled={busy}
            aria-label={"Remove device copy of " + r.name}
            className="btn"
            onClick={() => act(() => forget(r.key))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      {!offline &&
        missing.map((r) => (
          <button
            disabled={busy}
            className="flex items-center gap-2 min-h-11 break-all text-left text-primary"
            key={r.id}
            onClick={() => act(() => saveFile(woId, r))}
          >
            <Download size={16} />
            Save {r.name}
          </button>
        ))}
      {problem && <p role="alert">{problem}</p>}
    </details>
  );
}
