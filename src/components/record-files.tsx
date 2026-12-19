"use client";
import { MediaArchive } from "./media-archive";
import {OfficeLinks} from "./shared-office";
import { useCan } from "@/lib/perms";
import { useCallback, useEffect, useState } from "react";
import { FileText, Image as ImageIcon, Loader2, MessageSquarePlus, Paperclip, Trash2 } from "lucide-react";
import { apiEnabled, files, recordFiles, type RecordKind, type RecordNote, type FileRow } from "@/lib/api";
import { fmtDateTime } from "@/lib/logic";
import { NotifyPicker } from "@/components/notify-picker";
import { useStore } from "@/lib/store";
import { fieldChanges } from "@/lib/field-diff";

function ChangeList({ what, label }: { what: string[]; label: string }) {
  if (!what.length) return null;
  return <ul className="list-disc pl-5 text-ink-2" aria-label={label}>{what.slice(0, 12).map((x) => <li key={x}>{x}</li>)}{what.length > 12 && <li>and {what.length - 12} more</li>}</ul>;
}

/** "Files & notes" on a customer, building, unit, contract, project or invoice card (T-36): photos and PDFs (site
 *  photos, floor plans, nameplates, signed contracts, COIs) and dated notes, plus who changed the record and when. */
export function RecordFiles({ kind, id, title = "Files & notes" }: { kind: RecordKind; id: number; title?: string }) {
  const office = useCan()("office.records"); // M-685: the permission the server checks, not the role
  const [tell, setTell] = useState<number[]>([]);
  const canAdd = office || kind === "building" || kind === "equipment";
  const [fl, setFl] = useState<FileRow[]>([]); const [notes, setNotes] = useState<RecordNote[]>([]);
  const [changes, setChanges] = useState<{ version: number; at: string; email: string | null; data?: Record<string, unknown> }[]>([]);
  const s = useStore();
  const coll = { org: s.orgs, building: s.buildings, equipment: s.equipment, contract: s.contracts, project: s.projects, invoice: s.invoices, person: s.people, profile: s.profiles }[kind] as { id: number }[];
  const current = coll.find((x) => x.id === id) as unknown as Record<string, unknown> | undefined;
  const [text, setText] = useState(""); const [flag, setFlag] = useState<"" | "alert" | "pending">(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { const r = await recordFiles.list(kind, id); setFl(r.files); setNotes(r.notes); } catch (e) { setErr((e as Error).message); }
    if (office) recordFiles.versions(kind, id).then(setChanges).catch(() => setChanges([]));
  }, [kind, id, office]);
  useEffect(() => { if (apiEnabled) void load(); }, [load]);
  const links=office&&kind!=="project"?<OfficeLinks scope={kind[0].toUpperCase()+kind.slice(1)+" "+id}/>:null;
  if (!apiEnabled) return links;
  const openFlagged = notes.filter((n) => n.flag && !n.resolvedAt).sort((a, b) => Number(b.flag === "alert") - Number(a.flag === "alert") || b.at.localeCompare(a.at));
  const open = async (f: FileRow) => window.open(await files.url(f.id), "_blank");
  return (
    <section aria-label={title} className="card">{links}
      <MediaArchive kind={kind} id={id}/>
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
          <select className="field !w-auto shrink-0" aria-label="Note flag" value={flag} onChange={(e) => setFlag(e.target.value as typeof flag)}><option value="">Plain note</option><option value="pending">Pending</option><option value="alert">Alert</option></select>
          <button className="btn shrink-0" disabled={!text.trim()} onClick={async () => { setErr(null); try { await recordFiles.note(kind, id, text.trim(), tell, flag || undefined); setText(""); setTell([]); setFlag(""); await load(); } catch (e) { setErr((e as Error).message); } }}><MessageSquarePlus size={15} />Add note</button>
        </div>
      )}
      {canAdd && (
        <div className="px-1"><NotifyPicker value={tell} onChange={setTell} /></div>
      )}
      {openFlagged.length > 0 && (
        <ul className="mx-4 mt-3 rounded-lg border p-2 space-y-1.5" aria-label="Open alert and pending notes" style={{ borderColor: openFlagged.some((n) => n.flag === "alert") ? "var(--danger)" : "var(--warn-border)", background: openFlagged.some((n) => n.flag === "alert") ? "var(--danger-bg)" : "var(--warn-bg)" }}>
          {openFlagged.map((n) => (
            <li key={n.id} className="flex items-start gap-2 text-[13px]">
              <span className="flex-1 min-w-0 flex items-start gap-2" role={n.flag === "alert" ? "alert" : undefined}>
                <span className="text-[11px] font-semibold uppercase px-1.5 rounded shrink-0" style={{ color: n.flag === "alert" ? "var(--danger)" : "var(--warn)" }}>{n.flag === "alert" ? "Alert" : "Pending"}</span>
                <span className="min-w-0"><span className="text-ink">{n.text}</span> <span className="text-ink-3 text-[12px]">· {n.by ?? "—"} · {fmtDateTime(n.at)}</span></span></span>
              {canAdd && <button className="btn btn-sm shrink-0" onClick={async () => { setErr(null); try { await recordFiles.resolve(n.id); await load(); } catch (e) { setErr((e as Error).message); } }}>Resolve</button>}
            </li>))}
        </ul>
      )}
      {changes.length > 0 && (() => { const what = fieldChanges(changes[0].data, current); return what.length > 0 && <div className="px-4 pt-3 text-[13px] text-ink-3">Latest change (current version):<ChangeList what={what} label="Changes in the current version" /></div>; })()}
      <ol className="p-2 pt-2" aria-label="Notes and changes">
        {[...notes.map((n) => ({ at: n.at, key: `n${n.id}`, el: (
          <>{n.flag && <span className="text-[11px] font-semibold uppercase mr-1" style={{ color: n.flag === "alert" ? "var(--danger)" : "var(--warn)" }}>{n.flag}{n.resolvedAt ? " · resolved" : ""}</span>}<span className="text-ink">{n.text}</span> <span className="text-ink-3 text-[12px]">· {n.by ?? "—"}{n.resolvedAt ? ` · resolved ${fmtDateTime(n.resolvedAt)}${n.resolvedBy ? ` by ${n.resolvedBy}` : ""}` : ""}</span>
            {office && <button aria-label="Remove note" className="ml-1 text-ink-3 hover:text-ink align-middle" onClick={async () => { await recordFiles.removeNote(n.id); await load(); }}><Trash2 size={11} /></button>}</>) })),
          // a stored version is the record as one save left it (by c.email at c.at); what that save changed is the
          // difference from the version before it. The oldest kept version has nothing to compare with.
          ...changes.map((c, i) => { const what = changes[i + 1] ? fieldChanges(changes[i + 1].data, c.data) : []; return { at: c.at, key: `v${c.version}`, el: <span className="text-ink-3">Record changed (version {c.version}) · {c.email ?? "—"}<ChangeList what={what} label={`Changes in version ${c.version}`} /></span> }; })]
          .sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60).map((r) => (
            <li key={r.key} className="px-2 py-1.5 text-[13px] flex gap-3 border-b border-line last:border-0"><span className="num text-ink-3 text-[12px] w-32 shrink-0">{fmtDateTime(r.at)}</span><span className="min-w-0">{r.el}</span></li>
          ))}
        {notes.length === 0 && changes.length === 0 && <li className="px-2 py-2 text-[13px] text-ink-3">No notes yet.</li>}
      </ol>
    </section>
  );
}
