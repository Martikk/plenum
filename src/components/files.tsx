"use client";
import { MediaArchive, useArchiveConnected } from "./media-archive";
import {SavedJobFiles} from "./saved-job-files";
import OfflineFiles from "./offline-files";
import { useCan } from "@/lib/perms";
import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Camera, Copy, Upload, Trash2, Globe, Lock, FileText, Loader2 } from "lucide-react";
import { apiEnabled, files, useSync, type FileRow } from "@/lib/api";

export function Thumb({ id, mime, name, portal, className }: { id: number; mime: string; name: string; portal?: boolean; className?: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => { files.url(id, portal).then(setSrc).catch(() => setSrc(null)); }, [id, portal]);
  const open = () => src && window.open(src, "_blank");
  if (!mime.startsWith("image/")) {
    return <button onClick={open} className={clsx("grid place-items-center bg-sunken rounded-md text-ink-2 p-2", className)} title={name}><FileText size={22} /><span className="text-[11px] truncate max-w-full">{name}</span></button>;
  }
  return src
    ? <button onClick={open} className={clsx("block overflow-hidden rounded-md bg-sunken", className)} title={name}> <img src={src} alt={name} className="w-full h-full object-cover" /></button>
    : <div className={clsx("grid place-items-center rounded-md bg-sunken", className)}><Loader2 size={16} className="animate-spin text-ink-3" /></div>;
}

/** `linkedId`: the quote made from this work order, or the work order this quote came from (M-181): the office can copy its files over. */
export function WOFiles({ woId, compact, linkedId }: { woId: number; compact?: boolean; linkedId?: number }) {
  const office = useCan()("office.records"); // M-685: the permission the server checks, not the role
  const [rows, setRows] = useState<FileRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null); const [msg, setMsg] = useState<string | null>(null);
  const [pub, setPub] = useState(true);
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const offline = useSync((x) => x.offline);
  const connected = useArchiveConnected();
  const [archive, setArchive] = useState<{id:number; rows:{name:string; url:string}[]}>();
  useEffect(() => {
    if (connected || !apiEnabled || !office || offline || !woId) return;
    let active = true;
    files.archived(woId).then(rows => { if (active) setArchive({id:woId, rows}); })
      .catch(() => { if (active) setErr("Could not load archived files."); });
    return () => { active = false; };
  }, [woId, office, offline, connected]);
  const load = useCallback(() => { if(!offline) files.list(woId).then(list=>{setRows(list);setErr(null)}).catch((e) => setErr(e.message)); }, [woId,offline]);
  useEffect(() => { if (apiEnabled) load(); }, [load]);

  if (!apiEnabled) return <p className="text-ink-3 text-[13px]">Photo and file upload needs the API backend.</p>;
  if (offline) return <><SavedJobFiles woId={woId}/><OfflineFiles woId={woId} refresh={load} /></>;

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true); setErr(null);
    try { for (const f of Array.from(list)) await files.upload(woId, f, pub); load(); }
    catch (e) { setErr((e as Error).message); }
    finally { setBusy(false); if (cam.current) cam.current.value = ""; if (pick.current) pick.current.value = ""; }
  };

  return (
    <div className={clsx(!compact && "card p-4")}>
      <SavedJobFiles woId={woId} rows={rows}/><OfflineFiles woId={woId} refresh={load}/>
      <MediaArchive kind="wo" id={woId}/>
      {!connected && office && archive?.id === woId && archive.rows.length > 0 && (
        <details className="mb-3 text-[13px]">
          <summary className="cursor-pointer font-medium">Archived files ({archive.rows.length}) · Office only</summary>
          <p className="text-ink-3 my-2">Originals open in the external archive. Access may require sign-in.</p>
          {archive.rows.map((file, i) => (
            <a key={i} className="flex gap-2 py-2 underline break-all" href={file.url} rel="noopener noreferrer" target="_blank">
              <FileText size={16} className="shrink-0" />{file.name}
            </a>
          ))}
        </details>
      )}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => upload(e.target.files)} />
        <input ref={pick} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => upload(e.target.files)} />
        <button className="btn" disabled={busy} onClick={() => cam.current?.click()}><Camera size={15} />Take photo</button>
        <button className="btn" disabled={busy} onClick={() => pick.current?.click()}><Upload size={15} />Upload</button>
        <label className="inline-flex items-center gap-1.5 text-[13px] text-ink-2 ml-1">
          <input type="checkbox" disabled={busy} checked={pub} onChange={(e) => setPub(e.target.checked)} />Show to customer
        </label>
        {office && linkedId != null && <button className="btn" disabled={busy} title="Copy the photos and files of the linked record to this one (files already here by name are skipped)"
          onClick={async () => { setBusy(true); setErr(null); try { const r = await files.copyFrom(woId, linkedId); setMsg(r.copied ? `${r.copied} file${r.copied === 1 ? "" : "s"} copied from #${linkedId}.` : `Nothing new to copy from #${linkedId}.`); load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>
          <Copy size={15} />Copy files from #{linkedId}</button>}
        {busy && <Loader2 size={16} className="animate-spin text-ink-3" />}
        {msg && <span role="status" className="text-[13px] text-ink-2">{msg}</span>}
      </div>
      {err && <p className="text-[13px] mb-2" style={{ color: "var(--danger)" }}>{err}</p>}
      {rows.length === 0 ? <p className="text-ink-3 text-[13px]">No files uploaded yet.</p> : (
        <div className={clsx("grid gap-2", compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4 lg:grid-cols-6")}>
          {rows.map((f) => (
            <figure key={f.id} className="relative group min-w-0">
              <Thumb id={f.id} mime={f.mime} name={f.name} className="w-full aspect-square" />
              <div className="text-xs mt-1 truncate text-ink-2" title={f.name}>#{f.id} · {f.name}</div>
              {f.approved_at && <div className="text-xs mt-1" style={{color:"var(--ok)"}}>Customer approved · {new Date(f.approved_at).toLocaleDateString()}</div>}
              <figcaption className="flex flex-wrap items-center gap-1 mt-1 text-[11.5px] text-ink-3">
                <button title={f.public ? "Visible on customer portal — click to hide" : "Internal — click to show to customer"}
                  onClick={() => files.setPublic(f.id, !f.public).then(load).catch((e) => setErr(e.message))}
                  className="inline-flex min-h-10 items-center gap-0.5" style={{ color: f.public ? "var(--ok)" : undefined }}>
                  {f.public ? <Globe size={12} /> : <Lock size={12} />}{f.public ? "Public" : "Internal"}
                </button>
                <span className="flex-1" />
                <button className="min-h-10 px-2" aria-label={`Delete ${f.name}`} title="Delete" onClick={() => confirm("Delete this file?") && files.remove(f.id).then(load).catch((e) => setErr(e.message))}><Trash2 size={12} /></button>
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {!compact && <p className="text-[12px] text-ink-3 mt-3">Public photos appear on the customer&apos;s service report once the work is complete. Photos are resized on the device before upload.</p>}
    </div>
  );
}
