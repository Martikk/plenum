"use client";
import { useState } from "react";
import { files, apiEnabled, type FileRow } from "@/lib/api";
import { useStore } from "@/lib/store";
import type { WorkOrder, MaterialEntry } from "@/lib/types";
export function MaterialRecord({ w, m }: { w: WorkOrder; m: MaterialEntry }) {
  const [list, set] = useState<FileRow[]>([]),
    [msg, show] = useState(""),
    [busy, wait] = useState(false);
  const prefix = "Material-" + m.id + "-",
    tag = "[Material #" + m.id + "]";
  const s = useStore();
  async function load() {
    const a = (await files.list(w.id)).filter((x) => x.name.startsWith(prefix));
    set(a);
    show(a.length + " linked files");
  }
  async function run(f: () => Promise<void>) {
    wait(true);
    show("");
    try {
      await f();
    } catch (e) {
      show((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <details
      className="border-t border-line py-2"
      onToggle={(e) => {
        if (e.currentTarget.open && apiEnabled) void run(load);
      }}
    >
      <summary className="cursor-pointer text-primary">
        Material #{m.id} · History & files
      </summary>
      {w.history
        .filter((h) => h.text.startsWith(tag))
        .map((h) => (
          <p key={h.id}>
            {h.at.slice(0, 10)} · {h.by} · {h.text.slice(tag.length)}
          </p>
        ))}
      {!w.closed && (
        <div className="flex gap-2 my-2">
          <input
            className="field"
            placeholder="Internal material note"
            maxLength={480}
            id={"remark-" + m.id}
          />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              const el = document.getElementById(
                "remark-" + m.id,
              ) as HTMLInputElement;
              if (el.value.trim()) {
                s.addNote(w.id, tag + " " + el.value.trim());
                el.value = "";
              }
            }}
          >
            Add note
          </button>
        </div>
      )}
      {apiEnabled && !w.closed && (
        <label>
          Internal file · PDF or photo
          <input
            disabled={busy}
            type="file"
            className="block max-w-full"
            accept="application/pdf,image/jpeg,image/png,image/heic,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              e.target.value = "";
              void run(async () => {
                await files.upload(
                  w.id,
                  new File([f], prefix + f.name, { type: f.type }),
                  false,
                );
                await load();
              });
            }}
          />
        </label>
      )}
      {list.map((f) => (
        <button
          type="button"
          key={f.id}
          className="text-primary block"
          onClick={() =>
            void run(async () => {
              const a = document.createElement("a");
              a.href = await files.url(f.id);
              a.download = f.name;
              a.click();
            })
          }
        >
          {f.name}
        </button>
      ))}
      <p role="status">{msg}</p>
    </details>
  );
}
