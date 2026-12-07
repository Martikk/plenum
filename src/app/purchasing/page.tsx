"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, Check, CreditCard, Download, PackageCheck, ShoppingCart, Truck } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { BILL_HEADERS, billRows, billSupplier, supplierOrg, DEFAULT_BILL, etaLate, fmtDate, materialStage, money, needsBill, ymd } from "@/lib/logic";
import { downloadCSV } from "@/lib/csv";
import { useCan } from "@/lib/perms";
import { Empty, Field, PageHeader } from "@/components/ui";
import type { MaterialEntry, Org, WorkOrder } from "@/lib/types";

type Row = { w: WorkOrder; m: MaterialEntry };
type Tab = "order" | "onorder" | "pickup" | "invoice" | "qb" | "exported";
const TABS: [Tab, string, (r: Row) => boolean][] = [
  ["order", "To order", ({ m }) => materialStage(m) === "to-order"],
  ["onorder", "On order", ({ m }) => materialStage(m) === "ordered"],
  ["pickup", "For pickup", ({ m }) => m.status === "Tech to Pickup" || m.status === "Office Received"],
  ["invoice", "Needs supplier invoice", ({ m }) => needsBill(m) && !m.reconciledAt],
  ["qb", "Ready for QuickBooks", ({ m }) => !!m.reconciledAt && !!m.vendorInvoice && !m.billExportedAt && !m.paidByCard],
  ["exported", "Exported", ({ m }) => !!m.billExportedAt],
];
const today = () => ymd(new Date());

/** Purchasing desk: parts to order, on order (ETA), waiting for pickup, supplier invoices to reconcile, bills for QuickBooks. */
export default function Purchasing() {
  const s = useStore(); const L = useLookups(); const can = useCan();
  const [tab, setTab] = useState<Tab>("order");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [form, setForm] = useState({ vendor: "", orderRef: "", eta: "", inv: "", invDate: today() });
  const [msg, setMsg] = useState<string | null>(null);
  const all = useMemo(() => s.workOrders.filter((w) => w.kind === "WO").flatMap((w) => w.materials.map((m) => ({ w, m }))), [s.workOrders]);
  const lists = useMemo(() => Object.fromEntries(TABS.map(([k, , f]) => [k, all.filter(f)])) as Record<Tab, Row[]>, [all]);
  if (!can("office.records")) return <Empty>Purchasing is for the office.</Empty>;

  const rows = [...lists[tab]].sort((a, b) => (tab === "onorder" ? (a.m.eta ?? "9999").localeCompare(b.m.eta ?? "9999") : b.w.id - a.w.id));
  const key = (r: Row) => `${r.w.id}:${r.m.id}`;
  const chosen = rows.filter((r) => sel.has(key(r)));
  const refs = (rs: Row[]) => rs.map((r) => ({ woId: r.w.id, matId: r.m.id }));
  const done = (t: string) => { setSel(new Set()); setMsg(t); setTimeout(() => setMsg(null), 3000); };
  const q = { ...DEFAULT_BILL, dateFormat: "dd/MM/yyyy", ...(s.settings.qbo ?? {}) };
  const exportBills = (rs: Row[], mark: boolean) => {
    const lines = billRows(rs.map(({ w, m }) => ({ m, woId: w.id, site: L.building(w.buildingId)?.name ?? "", unit: L.contract(w.contractId)?.businessUnit, supplier: billSupplier(m, s.orgs) })), q);
    downloadCSV(`qbo-bills-${today()}`, BILL_HEADERS, lines, false);
    if (mark) s.updateMaterials(refs(rs), { billExportedAt: new Date().toISOString() });
    done(`${lines.length} bill line${lines.length === 1 ? "" : "s"} exported${mark ? " and marked" : ""}.`);
  };
  const missingCost = chosen.filter((r) => r.m.unitCost == null);

  return (
    <div className="space-y-4">
      <PageHeader title="Purchasing" sub="Parts from order to supplier invoice: what to order, what's on the way (ETA), what's waiting for pickup, which supplier invoices still need matching, and bills ready for QuickBooks." />
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Purchasing queues">
        {TABS.map(([k, label]) => {
          const n = lists[k].length; const late = k === "onorder" ? lists[k].filter((r) => etaLate(r.m)).length : 0;
          return (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setSel(new Set()); }}
              className={clsx("inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-[13px] font-medium", tab === k ? "bg-primary-soft border-primary text-primary" : "border-line-strong text-ink-2 hover:bg-sunken")}>
              {label}<span className="num text-[11.5px] rounded-full px-1.5 bg-sunken text-ink-3">{n}</span>
              {late > 0 && <span className="num text-[11.5px] rounded-full px-1.5" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>{late} late</span>}
            </button>);
        })}
      </div>

      {chosen.length > 0 && (
        <section className="card p-3 flex flex-wrap items-end gap-2" aria-label="Actions on selected lines">
          <span className="text-[13px] font-medium self-center">{chosen.length} selected</span>
          {tab === "order" && <>
            <Field label="Supplier"><input className="field !w-44" list="supplier-orgs" value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} placeholder="e.g. Emco Burnaby" /></Field>
            <datalist id="supplier-orgs">{s.orgs.filter((o) => o.category === "Supplier").map((o) => <option key={o.id} value={o.name} />)}</datalist>
            <Field label="Order / PO #"><input className="field !w-32 font-mono" value={form.orderRef} onChange={(e) => setForm({ ...form, orderRef: e.target.value })} /></Field>
            <Field label="ETA"><input type="date" className="field !w-40" value={form.eta} onChange={(e) => setForm({ ...form, eta: e.target.value })} /></Field>
            <button className="btn btn-primary" onClick={() => { for (const r of chosen) s.updateMaterials(refs([r]), { status: r.m.status === "Tech to Order" ? "Ordered-Tech" : "Ordered-Office", ...(form.vendor ? supplierPatch(form.vendor, s.orgs) : {}), ...(form.orderRef ? { orderRef: form.orderRef } : {}), ...(form.eta ? { eta: form.eta } : {}) }); done("Marked as ordered."); }}><ShoppingCart size={14} />Mark ordered</button>
          </>}
          {tab === "onorder" && <>
            <Field label="New ETA"><input type="date" className="field !w-40" value={form.eta} onChange={(e) => setForm({ ...form, eta: e.target.value })} /></Field>
            <button className="btn" disabled={!form.eta} onClick={() => { s.updateMaterials(refs(chosen), { eta: form.eta }); done("ETA updated."); }}>Set ETA</button>
            <button className="btn btn-primary" onClick={() => { s.updateMaterials(refs(chosen), { status: "Office Received" }); done("Received at the office — techs see them under For pickup."); }}><PackageCheck size={14} />Received at office</button>
            <button className="btn" onClick={() => { s.updateMaterials(refs(chosen), { status: "Tech Received" }); done("Marked as received by the tech."); }}><Truck size={14} />Delivered to tech / site</button>
          </>}
          {tab === "pickup" && <button className="btn btn-primary" onClick={() => { s.updateMaterials(refs(chosen), { status: "Tech Received" }); done("Picked up."); }}><Check size={14} />Picked up</button>}
          {tab === "invoice" && <>
            <Field label="Supplier invoice #"><input className="field !w-40 font-mono" value={form.inv} onChange={(e) => setForm({ ...form, inv: e.target.value })} /></Field>
            <Field label="Invoice date"><input type="date" className="field !w-40" value={form.invDate} onChange={(e) => setForm({ ...form, invDate: e.target.value })} /></Field>
            <button className="btn btn-primary" disabled={!form.inv.trim() || missingCost.length > 0} title={missingCost.length ? "Enter the cost on those lines first" : undefined}
              onClick={() => { s.updateMaterials(refs(chosen), { vendorInvoice: form.inv.trim(), vendorInvoiceDate: form.invDate, reconciledAt: new Date().toISOString() }); done(`Reconciled with ${form.inv.trim()}.`); setForm({ ...form, inv: "" }); }}><Check size={14} />Reconcile</button>
            <button className="btn" onClick={() => { s.updateMaterials(refs(chosen), { paidByCard: true }); done("Marked as paid by company card — no bill needed."); }}><CreditCard size={14} />Paid by card</button>
            {missingCost.length > 0 && <span className="text-[12.5px] self-center inline-flex items-center gap-1" style={{ color: "var(--warn)" }}><AlertTriangle size={13} />{missingCost.length} line{missingCost.length === 1 ? "" : "s"} without cost</span>}
          </>}
          {tab === "qb" && <button className="btn btn-primary" onClick={() => exportBills(chosen, true)}><Download size={14} />Export bills (QuickBooks CSV)</button>}
          {tab === "exported" && <button className="btn" onClick={() => exportBills(chosen, false)}><Download size={14} />Export again</button>}
        </section>
      )}
      {msg && <p role="status" className="text-[13px]" style={{ color: "var(--ok)" }}>{msg}</p>}

      <section className="card overflow-x-auto">
        {rows.length === 0 ? <Empty>Nothing here.</Empty> : (
          <table className="tbl text-[13px]">
            <thead><tr>
              <th className="w-8"><input type="checkbox" aria-label="Select all" checked={rows.every((r) => sel.has(key(r)))} onChange={(e) => setSel(e.target.checked ? new Set(rows.map(key)) : new Set())} /></th>
              <th>WO</th><th>Site</th><th>Material</th><th className="text-right">Qty</th><th>Status</th><th>Supplier</th>{(tab === "onorder" || tab === "order") && <th>ETA</th>}
              {["invoice", "qb", "exported"].includes(tab) && <th>Supplier inv.</th>}<th className="text-right">Unit cost</th><th className="text-right">Ext.</th><th>Tech</th>
            </tr></thead>
            <tbody>{rows.map((r) => { const late = etaLate(r.m); return (
              <tr key={key(r)} className={clsx(sel.has(key(r)) && "bg-primary-soft/40")}>
                <td><input type="checkbox" aria-label={`Select ${r.m.item} on ${r.w.id}`} checked={sel.has(key(r))} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(key(r)); else n.delete(key(r)); setSel(n); }} /></td>
                <td><Link className="num text-primary font-medium" href={`/work-orders/view?id=${r.w.id}`}>{r.w.id}</Link></td>
                <td className="max-w-48 truncate">{L.building(r.w.buildingId)?.name}</td>
                <td>{r.m.item}<div className="text-[11.5px] text-ink-3">{r.m.type}{r.m.orderRef ? ` · order ${r.m.orderRef}` : ""}</div></td>
                <td className="text-right num">{r.m.qty}</td>
                <td className="whitespace-nowrap">{r.m.status ?? (r.m.received ? "Received" : "—")}</td>
                <td>{r.m.vendor ?? <span className="text-ink-3">—</span>}</td>
                {(tab === "onorder" || tab === "order") && <td className="num whitespace-nowrap" style={late ? { color: "var(--danger)", fontWeight: 600 } : undefined}>{r.m.eta ? <>{late && <AlertTriangle size={12} className="inline mr-1 -mt-0.5" aria-label="late" />}{fmtDate(r.m.eta + "T12:00:00")}</> : "—"}</td>}
                {["invoice", "qb", "exported"].includes(tab) && <td className="font-mono">{r.m.vendorInvoice ?? "—"}{r.m.vendorInvoiceDate && <div className="text-[11.5px] text-ink-3 font-sans">{fmtDate(r.m.vendorInvoiceDate + "T12:00:00")}</div>}</td>}
                <td className="text-right num" style={r.m.unitCost == null ? { color: "var(--warn)" } : undefined}>{r.m.unitCost == null ? "missing" : money(r.m.unitCost)}</td>
                <td className="text-right num">{r.m.unitCost == null ? "" : money(r.m.unitCost * r.m.qty)}</td>
                <td>{L.person(r.m.personId)?.initials ?? ""}</td>
              </tr>); })}</tbody>
          </table>
        )}
      </section>
      {tab === "qb" && <p className="text-[12.5px] text-ink-3">The CSV has the same columns as GPP&apos;s QuickBooks bill export (BillNo, Supplier, BillDate, DueDate, Terms, Location, Memo, Account, LineDescription, LineAmount, LineTaxCode) — one bill per supplier invoice. Expense accounts and tax codes: Settings → QuickBooks.</p>}
    </div>
  );
}

/** A supplier typed or picked on the order form: link the Supplier organization when it matches, keep the text either way. */
const supplierPatch = (text: string, orgs: Org[]) => { const o = supplierOrg({ vendor: text }, orgs); return o ? { vendor: o.name, vendorOrgId: o.id } : { vendor: text.trim(), vendorOrgId: undefined }; };
