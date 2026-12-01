"use client";
import { useEffect, useState } from "react";
import { Eye, EyeOff, LockKeyhole, Pencil } from "lucide-react";
import { apiEnabled, saveSecureCodes, secureCodes } from "@/lib/api";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import type { Building } from "@/lib/types";

const SHOW_FOR = 60; // seconds a revealed code stays on screen

/** Lockbox / alarm / gate codes: encrypted on the server, fetched only when someone asks, every reveal logged. */
export function SiteCodes({ b, compact }: { b: Building; compact?: boolean }) {
  const can = useCan(); const office = can("office.records");
  const [text, setText] = useState<string | null>(null);
  const [left, setLeft] = useState(0);
  const [edit, setEdit] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (left <= 0) { setText(null); return; } const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [left]);
  if (!apiEnabled) return null; // encrypted storage lives on the server
  if (!b.hasCodes && !office) return null;
  const reveal = async () => { setBusy(true); setErr(null); try { const r = await secureCodes(b.id); setText(r.text); setLeft(SHOW_FOR); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const save = async () => {
    setBusy(true); setErr(null);
    try { const r = await saveSecureCodes(b.id, edit ?? ""); useStore.setState((s) => ({ buildings: s.buildings.map((x) => (x.id === b.id ? { ...x, hasCodes: r.hasCodes || undefined } : x)) })); setEdit(null); setText(null); setLeft(0); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className={`${compact ? "mt-2" : "mt-2"} text-[13px] rounded-md p-2 border border-line`} aria-label={`Access codes for ${b.name}`} role="group">
      <div className="flex flex-wrap items-center gap-2">
        <LockKeyhole size={14} className="text-ink-3 shrink-0" />
        <span className="font-medium">Access codes</span>
        {edit == null && (b.hasCodes ? (text != null
          ? <button className="btn btn-sm btn-ghost" onClick={() => { setText(null); setLeft(0); }}><EyeOff size={13} />Hide <span className="num text-ink-3">{left}s</span></button>
          : <button className="btn btn-sm" disabled={busy} onClick={reveal}><Eye size={13} />Reveal</button>) : <span className="text-ink-3">none on file</span>)}
        {office && edit == null && <button className="btn btn-sm btn-ghost ml-auto" aria-label={`Edit access codes for ${b.name}`} disabled={busy} onClick={async () => { if (b.hasCodes) { try { setEdit((await secureCodes(b.id)).text); } catch (e) { setErr((e as Error).message); } } else setEdit(""); }}><Pencil size={12} />{b.hasCodes ? "Edit" : "Add"}</button>}
      </div>
      {text != null && <pre className="mt-1.5 whitespace-pre-wrap font-mono text-[13.5px] bg-sunken rounded p-2" aria-live="polite">{text}</pre>}
      {edit != null && (
        <div className="mt-1.5 space-y-1.5">
          <textarea className="field font-mono min-h-20" aria-label="Codes" value={edit} onChange={(e) => setEdit(e.target.value)} placeholder={"Lockbox at P1 gate: 4471\nAlarm panel: 0912#"} />
          <div className="flex gap-2"><button className="btn btn-sm btn-primary" disabled={busy} onClick={save}>{edit.trim() ? "Save codes" : "Remove codes"}</button><button className="btn btn-sm" onClick={() => setEdit(null)}>Cancel</button></div>
          <p className="text-[12px] text-ink-3">Stored encrypted. Everyone on staff can reveal them; each reveal is recorded in the activity log.</p>
        </div>)}
      {err && <p role="alert" className="mt-1" style={{ color: "var(--danger)" }}>{err}</p>}
    </div>
  );
}
