"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, Download, Filter, X } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { deriveStatus, findFilterPrice, money, money2, normSize, unitActive, unitFilters } from "@/lib/logic";
import { downloadCSV } from "@/lib/csv";
import { Field } from "./ui";
import type { MaintProfile } from "@/lib/types";

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Edit a profile's billing mode, price, procedure, months, hours and preferred tech. */
export function ProfileEditor({ p, onClose }: { p: MaintProfile; onClose: () => void }) {
  const s = useStore();
  const [f, setF] = useState(p);
  const techs = s.people.filter((x) => x.kind === "staff" && x.group !== "Office");
  const units = s.equipment.filter((e) => e.buildingId === p.buildingId);
  const contract = s.contracts.find((c) => c.id === p.contractId);
  return (
    <div className="card p-4 grid sm:grid-cols-4 gap-3 items-end">
      <div className="sm:col-span-4 flex items-center justify-between"><h3 className="font-semibold">{p.name}</h3><button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={14} /></button></div>
      <Field label="Name" className="sm:col-span-2"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Hours per visit"><input type="number" step="0.5" className="field num" value={f.hours} onChange={(e) => { const h = Number(e.target.value); setF({ ...f, hours: h, techHours: f.techHours ? [h, ...f.techHours.slice(1)] : undefined }); }} /></Field>
      <Field label="PO" hint={contract?.poDefault ? `Empty: contract default ${contract.poDefault}` : undefined}><input className="field" value={f.po ?? ""} onChange={(e) => setF({ ...f, po: e.target.value || undefined })} /></Field>
      <Field label="Procedure"><select className="field" value={f.procedureId ?? ""} onChange={(e) => setF({ ...f, procedureId: e.target.value ? Number(e.target.value) : undefined })}>
        <option value="">— none —</option>{s.procedures.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      <label className="flex items-center gap-2 text-[13.5px] pb-2"><input type="checkbox" checked={!!f.invoiceOnly} onChange={(e) => setF({ ...f, invoiceOnly: e.target.checked })} />Invoice-only (fixed price)</label>
      <Field label="Due day" hint="Day of the month the visit is due; empty = last day"><input type="number" min={1} max={31} className="field num !w-24" value={f.dueDay ?? ""} onChange={(e) => setF({ ...f, dueDay: e.target.value === "" ? undefined : Math.min(31, Math.max(1, Math.round(Number(e.target.value)))) })} /></Field>
      <Field label="Price per visit (CAD)" hint={f.invoiceOnly ? "Billed at this price" : "Maintenance fee per visit (Reports → Maintenance premiums)"}><input type="number" step="0.01" className="field num" value={f.price ?? ""} onChange={(e) => setF({ ...f, price: e.target.value === "" ? undefined : Number(e.target.value) })} /></Field>
      <fieldset className="sm:col-span-4"><legend className="label mb-1">Technicians</legend>
        <div className="space-y-1.5">{[0, 1, 2].map((i) => {
          const role = ["Primary tech", "Apprentice / second tech", "Additional tech"][i];
          if (i > 0 && !f.techIds[i - 1]) return null;
          const setTech = (pid: number, hrs?: number) => {
            const ids = [...f.techIds]; const hs = f.techIds.map((_, k) => f.techHours?.[k] ?? (k === 0 ? f.hours : 0));
            if (pid) { ids[i] = pid; hs[i] = hrs ?? hs[i] ?? (i === 0 ? f.hours : 0); } else { ids.splice(i); hs.splice(i); }
            setF({ ...f, techIds: ids, techHours: hs, hours: hs[0] ?? f.hours });
          };
          return (
            <div key={i} className="flex flex-wrap gap-2 items-end">
              <label className="block"><span className="text-[12px] text-ink-2">{role}</span>
                <select className="field mt-0.5 !w-auto" value={f.techIds[i] ?? 0} onChange={(e) => setTech(Number(e.target.value))}>
                  <option value={0}>— {i === 0 ? "unassigned" : "none"} —</option>{techs.filter((t) => t.id === f.techIds[i] || !f.techIds.includes(t.id)).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              {f.techIds[i] ? <label className="block"><span className="text-[12px] text-ink-2">Hours</span>
                <input type="number" step="0.5" min={0} className="field mt-0.5 !w-24 num" value={f.techHours?.[i] ?? (i === 0 ? f.hours : 0)} onChange={(e) => setTech(f.techIds[i], Number(e.target.value))} aria-label={`${role} hours`} /></label> : null}
            </div>);
        })}</div>
      </fieldset>
      <fieldset className="sm:col-span-4"><legend className="label mb-1">Units ({f.equipmentIds.length} of {units.length} at this building)</legend>
        {units.length === 0 ? <p className="text-[13px] text-ink-3">No equipment on file for this building.</p> : (
          <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1">{units.map((e) => (
            <label key={e.id} className="flex items-start gap-2 text-[13px]"><input type="checkbox" className="mt-0.5" checked={f.equipmentIds.includes(e.id)}
              onChange={(ev) => setF({ ...f, equipmentIds: ev.target.checked ? [...f.equipmentIds, e.id] : f.equipmentIds.filter((x) => x !== e.id) })} />
              <span><span className="font-mono">{e.tag}</span> {e.type}{e.filters ? <span className="text-ink-3"> · filters {e.filters}</span> : null}{e.belts ? <span className="text-ink-3"> · belts {e.belts}</span> : null}</span></label>))}</div>)}
      </fieldset>
      <Field label="Instructions (printed on each visit's work order)" className="sm:col-span-2"><textarea className="field min-h-16" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <Field label="Filter order instructions" className="sm:col-span-2"><textarea className="field min-h-16" value={f.filterInstructions ?? ""} onChange={(e) => setF({ ...f, filterInstructions: e.target.value || undefined })} placeholder="e.g. order from supplier X, deliver to site" /></Field>
      <Field label="Months" className="sm:col-span-4">
        <div className="flex flex-wrap gap-1.5">{M.map((m, i) => {
          const on = f.months.includes(i + 1);
          return <button key={m} type="button" onClick={() => setF({ ...f, months: on ? f.months.filter((x) => x !== i + 1) : [...f.months, i + 1].sort((a, b) => a - b) })}
            className="h-7 px-2.5 rounded-full border text-[13px] font-medium" style={on ? { background: "var(--primary-soft)", borderColor: "var(--primary)", color: "var(--primary)" } : { borderColor: "var(--border-strong)" }}>{m}</button>;
        })}</div>
      </Field>
      <div className="sm:col-span-4 flex justify-end gap-2">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!f.name.trim() || !f.months.length || (f.invoiceOnly && !f.price)} onClick={() => { s.updateProfile(p.id, f); onClose(); }}><Check size={14} />Save</button>
      </div>
    </div>
  );
}

/** Filters needed for the month's PM visits (active units only), grouped by size and type, priced from the catalog. */
export function FiltersToOrder({ ym }: { ym: string }) {
  const s = useStore(); const L = useLookups();
  const month = Number(ym.slice(5));
  const rows = useMemo(() => {
    const units = s.profiles.filter((p) => p.active && p.months.includes(month)).flatMap((p) => p.equipmentIds.map((id) => ({ p, e: L.equip(id) }))).filter((x) => x.e && unitActive(x.e));
    const by = new Map<string, { size: string; type?: string; qty: number; units: string[]; cost: number | null }>();
    for (const { p, e } of units) for (const f of unitFilters(e!)) {
      const k = `${normSize(f.size)}|${(f.type ?? "").toLowerCase()}`;
      const r = by.get(k) ?? { size: f.size, type: f.type, qty: 0, units: [], cost: findFilterPrice(s.priceBook, f.size, f.type)?.unitCost ?? null };
      r.qty += f.qty; r.units.push(`${e!.tag} (${L.building(p.buildingId)?.name})`); by.set(k, r);
    }
    return [...by.values()].sort((a, b) => b.qty - a.qty);
  }, [s.profiles, s.priceBook, month, L]);
  const total = rows.reduce((a, r) => a + (r.cost ?? 0) * r.qty, 0); const unpriced = rows.filter((r) => r.cost == null).length;
  return (
    <section className="card p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold inline-flex items-center gap-1.5"><Filter size={15} className="text-ink-3" />Filters to order · {M[month - 1]}</h2>
        {rows.length > 0 && <button className="btn btn-sm" onClick={() => downloadCSV(`filters-${ym}`, ["Size", "Type", "Qty", "Unit cost", "Ext cost", "Units"], rows.map((r) => [r.size, r.type ?? "", r.qty, r.cost?.toFixed(2) ?? "", r.cost == null ? "" : (r.cost * r.qty).toFixed(2), r.units.join("; ")]))}><Download size={13} />CSV</button>}
      </div>
      {rows.length === 0 ? <p className="text-ink-3 text-[13px]">No filter sizes recorded on the units due this month. Add them on each unit&apos;s spec sheet (Equipment → Filters).</p> : (
        <table className="tbl"><thead><tr><th>Size</th><th>Type</th><th className="text-right">Qty</th><th className="text-right">Unit cost</th><th className="text-right">Ext.</th><th>Units</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.size + (r.type ?? "")}><td className="font-mono">{r.size}</td><td className="text-ink-2">{r.type ?? ""}</td><td className="text-right num font-semibold">{r.qty}</td>
            <td className="text-right num" style={r.cost == null ? { color: "var(--warn)" } : undefined}>{r.cost == null ? "not in catalog" : money2(r.cost)}</td><td className="text-right num">{r.cost == null ? "" : money2(r.cost * r.qty)}</td>
            <td className="text-ink-2 text-[12.5px]">{r.units.join(", ")}</td></tr>)}</tbody>
          <tfoot><tr className="font-semibold"><td colSpan={4}>Total{unpriced ? <span className="font-normal text-[12px]" style={{ color: "var(--warn)" }}> · {unpriced} size{unpriced === 1 ? "" : "s"} not in the price book</span> : null}</td><td className="text-right num">{money2(total)}</td><td /></tr></tfoot></table>
      )}
      {s.profiles.some((p) => p.active && p.months.includes(month) && p.filterInstructions) && (
        <div className="px-4 py-3 border-t border-line text-[13px]"><div className="label mb-1">Ordering instructions</div>
          <ul className="space-y-0.5">{s.profiles.filter((p) => p.active && p.months.includes(month) && p.filterInstructions).map((p) => <li key={p.id}><span className="font-medium">{p.name}:</span> {p.filterInstructions}</li>)}</ul></div>)}
    </section>
  );
}

/** Planned vs done per profile for the period. */
export function MaintReport({ ym }: { ym: string }) {
  const s = useStore();
  const month = Number(ym.slice(5));
  const rows = s.profiles.filter((p) => p.months.includes(month)).map((p) => {
    const wos = s.workOrders.filter((w) => w.profileId === p.id && w.createdAt.slice(0, 7) === ym || (w.profileId === p.id && w.internalInstructions?.includes(ym)));
    const done = wos.filter((w) => ["Complete", "Closed"].includes(deriveStatus(w)));
    return { p, generated: p.generated.includes(ym), wos, done };
  });
  const planned = rows.filter((r) => r.p.active).length;
  const completed = rows.filter((r) => r.done.length > 0).length;
  const billed = rows.filter((r) => r.p.invoiceOnly).reduce((a, r) => a + (r.generated ? r.p.price ?? 0 : 0), 0);
  return (
    <section className="card p-4 min-w-0 overflow-x-auto">
      <div className="flex flex-wrap gap-x-3 items-center justify-between mb-2">
        <h2 className="font-semibold">Maintenance report · {M[month - 1]} {ym.slice(0, 4)}</h2>
        <span className="text-[12.5px] text-ink-2"><span className="num font-semibold">{completed}</span> of <span className="num font-semibold">{planned}</span> planned visits done{billed ? ` · ${money(billed)} fixed-price billing` : ""}</span>
      </div>
      <table className="tbl">
        <thead><tr><th>Profile</th><th>Generated</th><th>Work orders</th><th>Checklist</th><th>Status</th></tr></thead>
        <tbody>{rows.map(({ p, generated, wos, done }) => {
          const items = wos.flatMap((w) => w.checklists ?? []).flatMap((l) => l.items);
          const ticked = items.filter((i) => i.done).length;
          const st = !p.active ? "Inactive" : done.length ? "Done" : generated ? "In progress" : "Not generated";
          return (
            <tr key={p.id}>
              <td><div className="font-medium">{p.name}</div>{p.invoiceOnly && <div className="text-[12px] text-ink-3">Invoice-only · {money(p.price ?? 0)}</div>}</td>
              <td>{generated ? "Yes" : "—"}</td>
              <td>{wos.length ? wos.map((w) => <Link key={w.id} className="num text-primary mr-2" href={`/work-orders/view?id=${w.id}`}>#{w.id}</Link>) : "—"}</td>
              <td className="num">{items.length ? `${ticked}/${items.length}` : "—"}</td>
              <td style={{ color: st === "Done" ? "var(--ok)" : st === "Not generated" ? "var(--warn)" : "var(--text-2)" }}>{st}</td>
            </tr>
          );
        })}</tbody>
      </table>
    </section>
  );
}
