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
  return (
    <div className="card p-4 grid sm:grid-cols-4 gap-3 items-end">
      <div className="sm:col-span-4 flex items-center justify-between"><h3 className="font-semibold">{p.name}</h3><button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close"><X size={14} /></button></div>
      <Field label="Name" className="sm:col-span-2"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Hours per visit"><input type="number" step="0.5" className="field num" value={f.hours} onChange={(e) => setF({ ...f, hours: Number(e.target.value) })} /></Field>
      <Field label="Preferred tech"><select className="field" value={f.techIds[0] ?? 0} onChange={(e) => setF({ ...f, techIds: Number(e.target.value) ? [Number(e.target.value)] : [] })}>
        <option value={0}>— unassigned —</option>{techs.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
      <Field label="Procedure"><select className="field" value={f.procedureId ?? ""} onChange={(e) => setF({ ...f, procedureId: e.target.value ? Number(e.target.value) : undefined })}>
        <option value="">— none —</option>{s.procedures.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      <label className="flex items-center gap-2 text-[13.5px] pb-2"><input type="checkbox" checked={!!f.invoiceOnly} onChange={(e) => setF({ ...f, invoiceOnly: e.target.checked })} />Invoice-only (fixed price)</label>
      <Field label="Price per visit (CAD)" hint={f.invoiceOnly ? "Billed at this price" : "Maintenance fee per visit (Reports → Maintenance premiums)"}><input type="number" step="0.01" className="field num" value={f.price ?? ""} onChange={(e) => setF({ ...f, price: e.target.value === "" ? undefined : Number(e.target.value) })} /></Field>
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
