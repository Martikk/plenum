"use client";
import { useCan } from "@/lib/perms";
import { useCallback, useEffect, useState } from "react";
import { FileText, Image as ImageIcon, Loader2, MessageSquarePlus, Paperclip, Trash2 } from "lucide-react";
import { apiEnabled, files, recordFiles, type RecordKind, type RecordNote, type FileRow } from "@/lib/api";
import { fmtDateTime } from "@/lib/logic";
import { NotifyPicker } from "@/components/notify-picker";

/** "Files & notes" on a customer, building, unit, contract, project or invoice card (T-36): photos and PDFs (site
 *  photos, floor plans, nameplates, signed contracts, COIs) and dated notes, plus who changed the record and when. */
export function RecordFiles({ kind, id, title = "Files & notes" }: { kind: RecordKind; id: number; title?: string }) {
  const office = useCan()("office.records"); // M-685: the permission the server checks, not the role
  const [tell, setTell] = useState<number[]>([]);
  const canAdd = office || kind === "building" || kind === "equipment";
  const [fl, setFl] = useState<FileRow[]>([]); const [notes, setNotes] = useState<RecordNote[]>([]);
  const [changes, setChanges] = useState<{ version: number; at: string; email: string | null }[]>([]);
  const [text, setText] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const r = await recordFiles.list(kind, id); setFl(r.files); setNotes(r.notes); } catch (e) { setErr((e as Error).message); }
    if (office) recordFiles.versions(kind, id).then(setChanges).catch(() => setChanges([]));
  }, [kind, id, office]);
  useEffect(() => { if (apiEnabled) void load(); }, [load]);
  if (!apiEnabled) return null;
  const open = async (f: FileRow) => window.open(await files.url(f.id), "_blank");
  return (
    <section aria-label={title} className="card">
      <div className="px-4 h-11 flex items-center gap-2 border-b border-line"><Paperclip size={15} /><h2 className="font-semibold">{title}</h2>
        <span className="text-ink-3 text-[12.5px]">{fl.length} file{fl.length === 1 ? "" : "s"} · {notes.length} note{notes.length === 1 ? "" : "s"}</span>
        {canAdd && (
          <label className="ml-auto btn btn-sm cursor-pointer">{busy ? <Loader2 size={13} className="animate-spin" /> : <Paperclip size={13} />}Add file
            <input type="file" className="sr-only" accept="application/pdf,image/*" aria-label={`Add a file to this ${kind}`} onChange={async (e) => {
              const x = e.target.files?.[0]; if (!x) return; setBusy(true); setErr(null);
              try { await recordFiles.upload(kind, id, x); await load(); } catch (er) { setErr((er as Error).message); } finally { setBusy(false); e.target.value = ""; }
            }} />
          </label>
        )}
      </div>
      {err && <p role="alert" className="px-4 pt-2 text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
      {fl.length > 0 && (
        <ul className="px-4 pt-3 flex flex-wrap gap-2" aria-label="Files">
          {fl.map((f) => (
            <li key={f.id} className="inline-flex items-center gap-1 rounded-md border border-line px-2 h-8 text-[13px]">
              {f.mime.startsWith("image/") ? <ImageIcon size={13} /> : <FileText size={13} />}
              <button className="text-primary hover:underline" onClick={() => void open(f)}>{f.name}</button>
              <span className="text-ink-3 text-[11.5px]">{fmtDateTime(f.created_at)}</span>
              {office && <button aria-label={`Remove ${f.name}`} className="text-ink-3 hover:text-ink" onClick={async () => { if (!confirm(`Remove ${f.name}?`)) return; await files.remove(f.id); await load(); }}><Trash2 size={12} /></button>}
            </li>
          ))}
        </ul>
      )}
      {canAdd && (
        <div className="px-4 pt-3 flex gap-2">
          <input className="field flex-1 min-w-0" aria-label={`Note on this ${kind}`} placeholder="Add a note (gate code changed, PM retired, keys with caretaker…)" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn shrink-0" disabled={!text.trim()} onClick={async () => { setErr(null); try { await recordFiles.note(kind, id, text.trim(), tell); setText(""); setTell([]); await load(); } catch (e) { setErr((e as Error).message); } }}><MessageSquarePlus size={15} />Add note</button>
        </div>
      )}
      {canAdd && (
        <div className="px-1"><NotifyPicker value={tell} onChange={setTell} /></div>
      )}
      <ol className="p-2 pt-2" aria-label="Notes and changes">
        {[...notes.map((n) => ({ at: n.at, key: `n${n.id}`, el: (
          <><span className="text-ink">{n.text}</span> <span className="text-ink-3 text-[12px]">· {n.by ?? "—"}</span>
            {office && <button aria-label="Remove note" className="ml-1 text-ink-3 hover:text-ink align-middle" onClick={async () => { await recordFiles.removeNote(n.id); await load(); }}><Trash2 size={11} /></button>}</>) })),
          ...changes.map((c) => ({ at: c.at, key: `v${c.version}`, el: <span className="text-ink-3">Record changed (version {c.version}) · {c.email ?? "—"}</span> }))]
          .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60).map((r) => (
            <li key={r.key} className="px-2 py-1.5 text-[13px] flex gap-3 border-b border-line last:border-0"><span className="num text-ink-3 text-[12px] w-32 shrink-0">{fmtDateTime(r.at)}</span><span className="min-w-0">{r.el}</span></li>
          ))}
        {notes.length === 0 && changes.length === 0 && <li className="px-2 py-2 text-[13px] text-ink-3">No notes yet.</li>}
      </ol>
    </section>
  );
}
