"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Download, ExternalLink } from "lucide-react";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { downloadCSV } from "@/lib/csv";
import { money2, ymd } from "@/lib/logic";
import { EXPORTS, type ExportFilter, type ExportKey } from "@/lib/exports";
import { useArchive, useArchiveCutoff } from "@/lib/archive";
import { MATERIAL_STATUSES } from "@/lib/types";
import { Empty, Field, PageHeader } from "@/components/ui";

const OTHER = [
  ["Payroll (time by person)", "/reports", "Reports → Payroll CSV"],
  ["QuickBooks invoices & customers", "/settings", "Settings → QuickBooks Online"],
  ["QuickBooks bills (supplier invoices)", "/purchasing", "Purchasing → Export bills"],
  ["Invoices and GL lines", "/invoices", "Invoices → Export"],
  ["Work orders", "/work-orders", "Work orders → Export"],
  ["Contracts", "/contracts", "Contracts → Export"],
  ["Anything else, with your own filters and columns", "/search", "Advanced search → CSV"],
] as const;

/** One place for the accounting and inventory exports (GPP: Export - Inventory Purchase / Receipt / Materials). */
export default function Exports() {
  const s = useStore(); const can = useCan();
  const first = new Date(); first.setDate(1);
  const [kind, setKind] = useState<ExportKey>("purchase");
  const [f, setF] = useState<ExportFilter>({ from: ymd(new Date(first.getFullYear(), first.getMonth() - 1, 1)), to: ymd(new Date(first.getFullYear(), first.getMonth(), 0)), status: "", card: "", reconciled: "", unit: "" });
  const cutoff = useArchiveCutoff();
  // Parts bought in the period can sit on jobs created up to a year earlier; load those older jobs when the period reaches past what's in memory.
  const archFrom = ymd(new Date(Date.parse(f.from + "T12:00") - 365 * 864e5));
  const arch = useArchive(cutoff && f.from && f.from < cutoff ? { from: archFrom, to: f.to, limit: 5000 } : null);
  const def = EXPORTS[kind];
  const res = useMemo(() => def.run({ workOrders: s.workOrders, contracts: s.contracts, people: s.people, glCodes: s.settings.glCodes, unitProfiles: s.settings.unitProfiles }, f),
    [def, s.workOrders, s.contracts, s.people, s.settings.glCodes, s.settings.unitProfiles, f]);
  if (!can("office.records")) return <Empty>Exports are for the office.</Empty>;
  const set = (k: keyof ExportFilter) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const units = s.settings.businessUnits ?? [];

  return (
    <div className="space-y-4">
      <PageHeader title="Exports" sub="Inventory and job-cost exports for accounting, plus where to find every other export." />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Export">
        {(Object.keys(EXPORTS) as ExportKey[]).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} className={`btn ${kind === k ? "btn-primary" : ""}`} onClick={() => setKind(k)}>{EXPORTS[k].label}</button>))}
      </div>
      <section className="card p-4 space-y-3">
        <p className="text-[13px] text-ink-2">{def.sub}.</p>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
          <Field label="From"><input type="date" className="field" value={f.from} onChange={set("from")} /></Field>
          <Field label="To"><input type="date" className="field" value={f.to} min={f.from} onChange={set("to")} /></Field>
          <Field label="Status"><select className="field" value={f.status} onChange={set("status")}><option value="">Any</option>{MATERIAL_STATUSES.filter((x) => x !== "Taken from Truck" || kind === "materials").map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Part ID or description"><input className="field font-mono" value={f.part ?? ""} placeholder="e.g. 43010-2" onChange={set("part")} /></Field>
          <Field label="Paid by card"><select className="field" value={f.card} onChange={set("card")}><option value="">Any</option><option value="yes">Yes</option><option value="no">No</option></select></Field>
          <Field label="Reconciled"><select className="field" value={f.reconciled} onChange={set("reconciled")}><option value="">Any</option><option value="yes">Yes</option><option value="no">No</option></select></Field>
          {units.length > 0 && <Field label="Business unit"><select className="field" value={f.unit} onChange={set("unit")}><option value="">All</option>{units.map((u) => <option key={u}>{u}</option>)}</select></Field>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span role="status" className="text-[13.5px]"><b className="num">{res.count}</b> line{res.count === 1 ? "" : "s"} · {def.totalLabel} <b className="num">{money2(res.total)}</b></span>
          {arch.loading && <span className="text-[12.5px] text-ink-3">Loading older jobs…</span>}
          {arch.truncated && <span className="text-[12.5px]" style={{ color: "var(--warn)" }}>Too many older jobs to load at once — narrow the period.</span>}
          <button className="btn btn-primary ml-auto" disabled={!res.count} onClick={() => downloadCSV(`${def.file}-${f.from}-to-${f.to}`, res.headers, res.rows, false)}><Download size={15} />Download CSV</button>
        </div>
        {res.count === 0 ? <p className="text-ink-3 text-[13.5px]">Nothing in this period.</p> : (
          <div className="overflow-x-auto border border-line rounded-lg">
            <table className="w-full text-[12.5px] whitespace-nowrap">
              <thead><tr className="text-left label bg-sunken">{res.headers.map((h) => <th key={h} className="px-2 py-1.5">{h}</th>)}</tr></thead>
              <tbody>{res.rows.slice(0, 50).map((r, i) => <tr key={i} className="border-t border-line">{r.map((v, j) => <td key={j} className={`px-2 py-1 ${typeof v === "number" ? "num text-right" : ""}`}>{res.headers[j] === "Work order" ? <Link className="text-primary" href={`/work-orders/view?id=${v}`}>{v}</Link> : v}</td>)}</tr>)}</tbody>
            </table>
            {res.count > 50 && <p className="px-2 py-1.5 text-[12px] text-ink-3 border-t border-line">Showing 50 of {res.count}; the CSV has all of them.</p>}
          </div>)}
      </section>
      <section className="card p-4">
        <h2 className="font-semibold mb-2">Other exports</h2>
        <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-[13.5px]">
          {OTHER.map(([t, href, where]) => <li key={t} className="flex items-center gap-2"><Link className="text-primary inline-flex items-center gap-1" href={href}>{t}<ExternalLink size={12} /></Link><span className="text-ink-3 text-[12.5px]">{where}</span></li>)}
        </ul>
      </section>
    </div>
  );
}
