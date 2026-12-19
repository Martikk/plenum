"use client";
import { validPlan } from "@/lib/pm-terms";
import { useCan, hasPerm } from "@/lib/perms";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertOctagon, CalendarRange, Check, Eye } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtDateTime, money2 } from "@/lib/logic";
import { Field } from "@/components/ui";
import type { HistoryItem, NoteFlag, WorkOrder } from "@/lib/types";
import { apiEnabled, useSync, readEncryptedNote, recordFiles, type RecordAlert } from "@/lib/api";

export const FLAG_STYLE: Record<NoteFlag, { bg: string; fg: string; label: string }> = {
  Public: { bg: "var(--primary-soft)", fg: "var(--primary)", label: "Public · customer sees it" },
  Pending: { bg: "var(--warn-bg)", fg: "var(--warn)", label: "Pending" },
  Alert: { bg: "var(--danger-bg)", fg: "var(--danger)", label: "Alert" },
  Private: { bg: "var(--s-posted-bg)", fg: "var(--s-posted)", label: "Private · management only" },
  Encrypted: { bg: "var(--s-holding-bg)", fg: "var(--s-holding)", label: "Encrypted" },
};

/** An encrypted note: the text stays on the server until someone allowed asks for it; it hides again after a minute. */
export function EncryptedNote({ woId, h }: { woId: number; h: HistoryItem }) {
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (text == null) return; const t = setTimeout(() => setText(null), 60_000); return () => clearTimeout(t); }, [text]);
  if (text != null) return <span className="inline-flex flex-wrap items-baseline gap-2"><span className="whitespace-pre-wrap">{text}</span><button className="btn btn-sm btn-ghost" onClick={() => setText(null)}>Hide</button></span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="text-ink-3">Encrypted note</span>
      <button className="btn btn-sm" disabled={busy} aria-label={`Show encrypted note from ${h.by}`} onClick={async () => { setBusy(true); setErr(null); try { setText((await readEncryptedNote(woId, h.id)).text); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>{busy ? "Opening…" : "Show"}</button>
      {err && <span role="alert" className="text-[12.5px]" style={{ color: "var(--danger)" }}>{err}</span>}
    </span>);
}

export function FlagChip({ h }: { h: HistoryItem }) {
  if (!h.flag) return null;
  const st = FLAG_STYLE[h.flag];
  return <span className="text-[11.5px] font-medium px-1.5 py-0.5 rounded" style={{ background: st.bg, color: st.fg, opacity: h.resolvedAt ? 0.55 : 1 }}>{h.flag === "Public" ? "Public" : h.flag}{h.resolvedAt ? " · resolved" : ""}</span>;
}

/** Unresolved Alert notes, pinned above the work order. */
export function AlertBanner({ w }: { w: WorkOrder }) {
  const s = useStore();
  const alerts = w.history.filter((h) => h.kind === "Note" && h.flag === "Alert" && !h.resolvedAt);
  // M-633: open alert notes on the site, the customer or the units on this job (access hazards, keys, dogs).
  const [site, setSite] = useState<RecordAlert[]>([]);
  const units = (w.equipmentIds ?? []).join(",");
  useEffect(() => {
    if (!apiEnabled) return;
    recordFiles.alerts({ building: [w.buildingId], org: [w.orgId], equipment: units ? units.split(",").map(Number) : [] }).then(setSite).catch(() => setSite([]));
  }, [w.buildingId, w.orgId, units]);
  if (!alerts.length && !site.length) return null;
  const where = (a: RecordAlert) => a.kind === "building" ? { label: "Site", href: `/buildings?id=${a.entityId}` } : a.kind === "org" ? { label: "Customer", href: `/orgs?id=${a.entityId}` } : { label: "Unit", href: `/equipment?id=${a.entityId}` };
  return (
    <div className="rounded-lg p-3 mb-4 border space-y-1.5" style={{ borderColor: "var(--danger)", background: "var(--danger-bg)" }} role="alert">
      {site.map((a) => (
        <div key={`r${a.id}`} className="flex items-start gap-2">
          <AlertOctagon size={16} className="mt-0.5 shrink-0" style={{ color: "var(--danger)" }} />
          <div className="flex-1"><Link className="text-[11.5px] font-semibold uppercase mr-1 underline" href={where(a).href}>{where(a).label} alert</Link><span className="font-medium">{a.text}</span> <span className="text-[12px] text-ink-3">{a.by} · {fmtDateTime(a.at)}</span></div>
        </div>
      ))}
      {alerts.map((h) => (
        <div key={h.id} className="flex items-start gap-2">
          <AlertOctagon size={16} className="mt-0.5 shrink-0" style={{ color: "var(--danger)" }} />
          <div className="flex-1"><span className="font-medium">{h.text}</span> <span className="text-[12px] text-ink-3">{h.by} · {fmtDateTime(h.at)}</span></div>
          {hasPerm(s, "office.records") && <button className="btn btn-sm" onClick={() => s.resolveNote(w.id, h.id)}><Check size={14} />Clear</button>}
        </div>
      ))}
    </div>
  );
}

/** Office queue of Pending notes across all open records. */
export function PendingNotes() {
  const s = useStore();
  if (s.persona === "tech") return null;
  const rows = s.workOrders.flatMap((w) => w.history.filter((h) => h.kind === "Note" && h.flag === "Pending" && !h.resolvedAt).map((h) => ({ w, h })))
    .sort((a, b) => a.h.at.localeCompare(b.h.at));
  if (!rows.length) return null;
  return (
    <section className="card">
      <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Pending notes <span className="ml-2 num text-ink-3">{rows.length}</span></div>
      <ul className="divide-y divide-line">{rows.slice(0, 12).map(({ w, h }) => (
        <li key={`${w.id}-${h.id}`} className="px-4 py-2.5 flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <Link href={`/work-orders/view?id=${w.id}`} className="num font-semibold text-primary">#{w.id}</Link> <span>{h.text}</span>
            <div className="text-[12px] text-ink-3">{h.by} · {fmtDateTime(h.at)}</div>
          </div>
          <button className="btn btn-sm" onClick={() => s.resolveNote(w.id, h.id)}><Check size={14} />Resolve</button>
        </li>))}
      </ul>
    </section>
  );
}

const SEEN_KEY = "plenum-seen-v1";
/** Returns the time this persona last opened the record (before this visit) and records now. */
export function useLastSeen(woId: number, persona: string): string | null {
  const tenant=useSync(x=>x.tenant?.id)
  const user=useSync(x=>x.user?.email)
  const preview=useSync(x=>x.previewAt)
  const [prev, setPrev] = useState<string | null>(null);
  useEffect(() => {
    if(!woId||preview)return;
    let map: Record<string, string> = {};
    try { map = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}"); } catch {}
    const k = [tenant??"demo",user??persona,woId].join(":");
    setPrev(map[k] ?? null);
    map[k] = new Date().toISOString();
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(map)); } catch {}
  }, [woId, persona,tenant,user,preview]);
  return prev;
}

export function WhatsNew({ w, since, me }: { w: WorkOrder; since: string | null; me?: string }) {
  if (!since) return null;
  const fresh = w.history.filter((h) => h.at > since && h.by !== me);
  if (!fresh.length) return null;
  return (
    <div className="rounded-lg p-3 mb-4 border border-line bg-primary-soft">
      <div className="font-medium flex items-center gap-1.5 mb-1"><Eye size={15} />{fresh.length} update{fresh.length === 1 ? "" : "s"} since you last opened this ({fmtDateTime(since)})</div>
      <ul className="text-[13px] space-y-0.5">{fresh.slice(0, 5).map((h) => <li key={h.id}><span className="text-ink-3">{h.kind} · {h.by}:</span> {h.text}</li>)}</ul>
    </div>
  );
}

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** On a quote: mark it as a PM proposal; once approved it becomes a maintenance profile. */
export function PmProposal({ w }: { w: WorkOrder }) {
  const s = useStore();
  const pp = w.pmProposal;
  const d: NonNullable<typeof pp> = pp ?? { months: [3, 9], hours: 2, pricePerVisit: 0 };
  const office = useCan()("office.records");
  const save = (v: WorkOrder["pmProposal"]) => s.updateWO(w.id, { pmProposal: v });
  if (!office && !pp) return null;
  const profile = s.profiles.find((p) => p.buildingId === w.buildingId && p.contractId === w.contractId && w.closed);
  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-semibold flex items-center gap-1.5"><CalendarRange size={15} />PM proposal</h3>
        {office && !w.closed && <label className="text-[13px] inline-flex items-center gap-1.5"><input type="checkbox" checked={!!pp} onChange={(e) => save(e.target.checked ? d : undefined)} />This quote proposes a maintenance plan</label>}
      </div>
      {!pp ? <p className="text-[12.5px] text-ink-3">Choose a recurring plan to create a maintenance profile after approval.</p> : <>
        <div className="flex flex-wrap gap-1 mb-3">{M.map((m, i) => { const on = d.months.includes(i + 1); return (
          <button key={m} disabled={!office || w.closed} className="px-2 py-1 rounded text-[12.5px] border" style={{ background: on ? "var(--primary)" : "transparent", color: on ? "var(--primary-fg)" : undefined, borderColor: on ? "var(--primary)" : "var(--border)" }}
            onClick={() => save({ ...d, months: on ? d.months.filter((x) => x !== i + 1) : [...d.months, i + 1].sort((a, b) => a - b) })}>{m}</button>); })}</div>
        <div className="grid grid-cols-3 gap-3 items-end">
          <Field label="Hours / visit"><input type="number" step="0.01" min="0.01" className="field num" disabled={!office || w.closed} value={d.hours || ""} onChange={(e) => save({ ...d, hours: Number(e.target.value) || 0 })} /></Field>
          <Field label="Price / visit"><input type="number" step="0.01" min="0.01" className="field num" disabled={!office || w.closed} value={d.pricePerVisit || ""} onChange={(e) => save({ ...d, pricePerVisit: Number(e.target.value) || 0 })} /></Field>
          <Field label="Procedure"><select className="field" disabled={!office || w.closed} value={d.procedureId ?? ""} onChange={(e) => save({ ...d, procedureId: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">None</option>{s.procedures.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        </div>
        <p className="text-[13px] text-ink-2 mt-2">{d.months.length} visit(s)/yr · annual value <b className="num">{money2(d.months.length * d.pricePerVisit)}</b></p>
        {!w.closed && (validPlan(pp) ? <small>Changes save automatically.</small> : <p role="alert">Select at least one month and enter positive hours and a price per visit in CAD, to the nearest cent.</p>)}
        {w.closed && <p className="text-[13px] mt-2">Converted to a maintenance profile{profile ? <> · <Link className="text-primary" href="/maintenance">{profile.name}</Link></> : null}.</p>}
      </>}
    </div>
  );
}
