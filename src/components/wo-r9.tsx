"use client";
// Parity R9 (T-28/T-29): void with a reason and restore, move to another building/contract while nothing is invoiced,
// per-work-order labour rates, a quote prefilled from a work order, and the per-material details row.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowRightLeft, Ban, FilePlus2, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { canRelink, fmtDateTime, matchBuilding, money } from "@/lib/logic";
import type { Contract, MaterialEntry, WorkOrder } from "@/lib/types";
import { Field } from "./ui";

const noInvoiceWhy = "This work order has an invoice — cancel it first.";

/** Red banner on a voided work order, with Restore for the office. */
export function VoidedBanner({ w }: { w: WorkOrder }) {
  const s = useStore(); const can = useCan();
  if (!w.voided) return null;
  return (
    <div role="alert" className="card px-4 py-3 mb-4 flex flex-wrap items-center gap-3" style={{ background: "var(--danger-bg)", color: "var(--danger)", borderColor: "var(--danger)" }}>
      <Ban size={16} aria-hidden />
      <span className="flex-1 text-[13.5px]"><b>Voided</b> by {w.voided.by} on {fmtDateTime(w.voided.at)}: {w.voided.reason}. Hidden from lists, reports and the archive search; kept in the audit trail.</span>
      {can("office.records") && <button className="btn btn-sm" onClick={() => s.unvoidWO(w.id)}><RotateCcw size={14} />Restore</button>}
    </div>
  );
}

/** Header action: void with a reason (office; not once invoiced). */
export function VoidButton({ w }: { w: WorkOrder }) {
  const s = useStore(); const can = useCan(); const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null); const [reason, setReason] = useState(""); const [open, setOpen] = useState(false);
  if (!can("office.records") || w.voided) return null;
  const ok = canRelink(w.id, s.invoices);
  const r = reason.trim();
  return (
    <>
      <button className="btn" disabled={!ok} title={ok ? "Void: remove from every list, keep in the audit trail" : noInvoiceWhy} onClick={() => { setReason(""); setOpen(true); ref.current?.showModal(); }}><Ban size={15} />Void</button>
      {/* Contents only while open, so the closed dialog adds no fields to the page. */}
      <dialog ref={ref} aria-label="Void work order" className="card p-5 w-full max-w-md backdrop:bg-black/40" onClose={() => setOpen(false)}>{open && <>
        <h2 className="font-semibold mb-1">Void #{w.id}?</h2>
        <p className="text-[13px] text-ink-2 mb-3">It leaves every list, report and search. The office can restore it from its page; the history and audit trail keep it.</p>
        <Field label="Reason (required)"><textarea className="field min-h-20" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Duplicate of #43010 — customer called twice" /></Field>
        <div className="flex justify-end gap-2 mt-4">
          <button className="btn" onClick={() => ref.current?.close()}>Cancel</button>
          <button className="btn btn-primary" disabled={r.length < 3} onClick={() => { s.voidWO(w.id, r); ref.current?.close(); router.refresh(); }}>Void work order</button>
        </div>
      </>}</dialog>
    </>
  );
}

/** Move to another building and/or contract (only while nothing is invoiced); labour re-prices at the new contract's rates. */
export function RelinkButton({ w }: { w: WorkOrder }) {
  const s = useStore(); const can = useCan(); const L = useLookups();
  const ref = useRef<HTMLDialogElement>(null);
  const [bq, setBq] = useState(""); const [bid, setBid] = useState(w.buildingId); const [cid, setCid] = useState<number | "">(w.contractId); const [open, setOpen] = useState(false);
  if (!can("office.records") || w.voided || w.closed) return null;
  const ok = canRelink(w.id, s.invoices);
  const matches = bq.trim() ? s.buildings.filter((b) => matchBuilding(bq, b)).slice(0, 6) : [];
  const contracts = s.contracts.filter((c) => c.active && c.buildingIds.includes(bid));
  const target = contracts.find((c) => c.id === cid);
  const same = bid === w.buildingId && cid === w.contractId;
  const cur = L.contract(w.contractId);
  return (
    <>
      <button className="btn" disabled={!ok} title={ok ? "Change building or contract" : noInvoiceWhy} onClick={() => { setBq(""); setBid(w.buildingId); setCid(w.contractId); setOpen(true); ref.current?.showModal(); }}><ArrowRightLeft size={15} />Move</button>
      <dialog ref={ref} aria-label="Change building or contract" className="card p-5 w-full max-w-lg backdrop:bg-black/40" onClose={() => setOpen(false)}>{open && <>
        <h2 className="font-semibold mb-3">Change building or contract</h2>
        <Field label="Building" hint={`Now: ${L.building(bid)?.name ?? "—"}. Type to search; * matches anything.`}>
          <input className="field" aria-label="Search buildings" value={bq} onChange={(e) => setBq(e.target.value)} />
        </Field>
        {matches.length > 0 && <ul className="mt-1 mb-2 border border-line rounded-md divide-y divide-line" aria-label="Matching buildings">
          {matches.map((b) => <li key={b.id}><button type="button" className="w-full text-left px-3 py-1.5 hover:bg-sunken text-[13px]" onClick={() => { setBid(b.id); setBq(""); const c = s.contracts.find((x) => x.active && x.buildingIds.includes(b.id)); setCid(c?.id ?? ""); }}>
            <b>{b.name}</b> <span className="text-ink-3">— {b.address}, {b.city}</span></button></li>)}</ul>}
        <Field label="Contract" hint={!contracts.length ? "No active contract covers this building." : undefined}>
          <select className="field" value={cid} onChange={(e) => setCid(e.target.value ? Number(e.target.value) : "")}>
            <option value="">— Pick —</option>
            {contracts.map((c) => <option key={c.id} value={c.id}>#{c.id} {c.type}-{c.serviceType} · {L.org(c.orgId)?.name} · J {money(c.rates.journeyman)}/h</option>)}
          </select>
        </Field>
        {target && cur && target.id !== cur.id && <p className="text-[12.5px] text-ink-2 mt-2">Rates change from {money(cur.rates.journeyman)}/{money(cur.rates.apprentice)} to {money(target.rates.journeyman)}/{money(target.rates.apprentice)} per hour (journeyman/apprentice); the customer becomes {L.org(target.orgId)?.name}.</p>}
        {bid !== w.buildingId && w.equipmentIds.length > 0 && <p className="text-[12.5px] mt-1" style={{ color: "var(--warn)" }}>Equipment from the old building is unlinked.</p>}
        <div className="flex justify-end gap-2 mt-4">
          <button className="btn" onClick={() => ref.current?.close()}>Cancel</button>
          <button className="btn btn-primary" disabled={!target || same} onClick={() => { s.relinkWO(w.id, bid, target!.id); ref.current?.close(); }}>Move work order</button>
        </div>
      </>}</dialog>
    </>
  );
}

/** New quote from this work order (same site, request, equipment and rates), linked both ways. */
export function QuoteFromWO({ w }: { w: WorkOrder }) {
  const s = useStore(); const can = useCan(); const router = useRouter();
  if (w.kind !== "WO" || w.voided) return null;
  if (w.quoteId) return <Link className="btn" href={`/work-orders/view?id=${w.quoteId}`}><FilePlus2 size={15} />Quote #{w.quoteId}</Link>;
  if (!can("office.records")) return null;
  return <button className="btn" title="New quote for follow-up work, prefilled from this work order" onClick={() => router.push(`/work-orders/view?id=${s.quoteFromWO(w.id)}`)}><FilePlus2 size={15} />Quote from WO</button>;
}

/** Contract card rows: journeyman/apprentice at this work order's rates, editable by people who edit contracts. */
export function WoRates({ w, c }: { w: WorkOrder; c: Contract }) {
  const s = useStore(); const can = useCan();
  const [edit, setEdit] = useState(false);
  const o = w.rateOverride ?? {};
  const [f, setF] = useState({ journeyman: o.journeyman != null ? String(o.journeyman) : "", apprentice: o.apprentice != null ? String(o.apprentice) : "" });
  const mayEdit = can("contracts.edit") && !w.closed && !w.voided;
  const row = (k: "journeyman" | "apprentice", label: string) => (
    <><dt className="text-ink-3">{label}</dt><dd className="num text-right">{o[k] != null ? <><s className="text-ink-3 mr-1">{money(c.rates[k])}</s><b>{money(o[k]!)}</b></> : money(c.rates[k])}/h</dd></>
  );
  if (!edit) return (
    <>
      {row("journeyman", "Journeyman")}{row("apprentice", "Apprentice")}
      {(mayEdit || w.rateOverride) && <dd className="col-span-2 text-[12px] -mt-0.5 mb-1 flex items-center gap-2">
        {w.rateOverride && <span className="px-1.5 rounded bg-primary-soft text-primary">Rates for this work order only</span>}
        {mayEdit && <button className="text-primary inline-flex items-center gap-1 ml-auto" onClick={() => { setF({ journeyman: o.journeyman != null ? String(o.journeyman) : "", apprentice: o.apprentice != null ? String(o.apprentice) : "" }); setEdit(true); }}><SlidersHorizontal size={12} />Override rates</button>}
      </dd>}
    </>
  );
  const val = (x: string) => (x.trim() === "" ? undefined : Number(x));
  const bad = [f.journeyman, f.apprentice].some((x) => x.trim() !== "" && !(Number(x) >= 0 && Number(x) <= 1000));
  return (
    <dd className="col-span-2 mb-2">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Journeyman $/h"><input type="number" min={0} max={1000} step="0.5" className="field num" placeholder={String(c.rates.journeyman)} value={f.journeyman} onChange={(e) => setF({ ...f, journeyman: e.target.value })} /></Field>
        <Field label="Apprentice $/h"><input type="number" min={0} max={1000} step="0.5" className="field num" placeholder={String(c.rates.apprentice)} value={f.apprentice} onChange={(e) => setF({ ...f, apprentice: e.target.value })} /></Field>
      </div>
      <p className="text-[12px] text-ink-3 mt-1">Empty = the contract rate. Applies to this work order&apos;s labour, its invoice and printouts.</p>
      <div className="flex gap-2 mt-2">
        <button className="btn btn-sm btn-primary" disabled={bad} onClick={() => {
          const j = val(f.journeyman), a = val(f.apprentice);
          s.updateWO(w.id, { rateOverride: j == null && a == null ? undefined : { ...(j != null ? { journeyman: j } : {}), ...(a != null ? { apprentice: a } : {}) } });
          setEdit(false);
        }}>Save rates</button>
        <button className="btn btn-sm" onClick={() => setEdit(false)}>Cancel</button>
      </div>
    </dd>
  );
}

/** Material line details (T-29): who used it, an internal note, PST exempt and a manual price. */
export function MaterialDetails({ w, m, list, cols }: { w: WorkOrder; m: MaterialEntry; list: "materials" | "quotedMaterials"; cols: number }) {
  const s = useStore();
  const techs = s.people.filter((p) => p.kind === "staff" && p.group !== "Office");
  const up = (patch: Partial<MaterialEntry>) => s.updateEntry(w.id, list, m.id, patch as Record<string, unknown>);
  return (
    <tr className="bg-sunken/40">
      <td colSpan={cols} className="!py-2">
        <div className="grid sm:grid-cols-[180px_1fr_auto_150px] gap-3 items-end" role="group" aria-label={`Details for ${m.item}`}>
          <Field label="Worker"><select className="field" value={m.personId ?? ""} onChange={(e) => up({ personId: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">—</option>{techs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Internal note" hint="Never printed."><input className="field" maxLength={500} defaultValue={m.note ?? ""} key={`n${m.id}-${m.note ?? ""}`} onBlur={(e) => e.target.value !== (m.note ?? "") && up({ note: e.target.value || undefined })} /></Field>
          <label className="inline-flex items-center gap-1.5 text-[13px] pb-2"><input type="checkbox" checked={!!m.pstExempt} onChange={(e) => up({ pstExempt: e.target.checked || undefined })} />PST exempt</label>
          <Field label="Override price (each)"><input type="number" min={0} step="0.01" className="field num" placeholder="from markup" defaultValue={m.sellPrice ?? ""} key={`p${m.id}-${m.sellPrice ?? ""}`}
            onBlur={(e) => { const v = e.target.value === "" ? undefined : Number(e.target.value); if (v !== m.sellPrice && (v == null || (v >= 0 && v <= 1e6))) up({ sellPrice: v }); }} /></Field>
        </div>
      </td>
    </tr>
  );
}
