"use client";
import {PoNumber} from "@/components/po-number";
import {Suspense} from "react";
import {useSearchParams} from "next/navigation";
import {Sheet,validDay} from "@/components/sheet";
import { orderQueue } from "@/lib/purchasing";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, Check, CreditCard, Download, PackageCheck, ShoppingCart, Truck } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { BILL_HEADERS, billRows, billSupplier, supplierOrg, DEFAULT_BILL, etaLate, fmtDate, materialStage, money2, needsBill, ymd } from "@/lib/logic";
import { downloadCSV } from "@/lib/csv";
import { useCan } from "@/lib/perms";
import { PurchaseRegister } from "@/components/po-register";
import { Empty, Field, PageHeader } from "@/components/ui";
import type { MaterialEntry, Org, WorkOrder } from "@/lib/types";

type Row = { w: WorkOrder; m: MaterialEntry };
type Tab = "verify" | "returns" | "quantity" | "order" | "onorder" | "pickup" | "invoice" | "qb" | "exported";
const TABS: [Tab, string, (r: Row) => boolean][] = [
  ["order", "To order", ({ m }) => orderQueue(m) === "order"],
  ["verify", "Verify before reorder", ({m}) => orderQueue(m) === "verify"],
  ["returns", "Returns to review", ({ m }) => orderQueue(m) === "returns"],
  ["quantity", "Check quantity", ({ m }) => orderQueue(m) === "quantity"],
  ["onorder", "On order", ({ m }) => m.qty >= 0 && materialStage(m) === "ordered"],
  ["pickup", "For pickup", ({ m }) => m.qty >= 0 && (m.status === "Tech to Pickup" || m.status === "Office Received")],
  ["invoice", "Needs supplier invoice", ({ m }) => needsBill(m) && !m.reconciledAt],
  ["qb", "Ready for QuickBooks", ({ m }) => !!m.reconciledAt && !!m.vendorInvoice && !m.billExportedAt && !m.paidByCard],
  ["exported", "Exported", ({ m }) => !!m.billExportedAt],
];
const today = () => ymd(new Date());

/** Purchasing desk: parts to order, on order (ETA), waiting for pickup, supplier invoices to reconcile, bills for QuickBooks. */
export default function Purchasing() {return <Suspense fallback={<p>Opening purchasing…</p>}><PurchasingRoute/></Suspense>}
function PurchasingRoute(){const params=useSearchParams();return <PurchasingDesk key={params.toString()}/>}
function PurchasingDesk() {
  const s = useStore(); const L = useLookups(); const can = useCan();
  const [lateOnly, setLateOnly] = useState(false);
  const [tab, setTab] = useState<Tab>("order");
  const [filters, setFilters] = useState({ search: "", project: useSearchParams().get("project")||"", tech: "", supplier: "", owner: "", cost: "" });
  useEffect(() => {
    const project = new URLSearchParams(window.location.search).get("project");
    const query = new URLSearchParams(window.location.search);
    const queue = TABS.find(([name]) => name === query.get("tab"));
    if (queue) setTab(queue[0]);
    setLateOnly(queue?.[0] === "onorder" && query.get("late") === "1");
    const term = query.get("material") || query.get("wo");
    if (term) setFilters(prev => ({ ...prev, search: term }));
    if (project) setFilters(prev => ({ ...prev, project }));
  }, []);
  const [limit, setLimit] = useState(100);
  function filter(key: keyof typeof filters, value: string) {
    setFilters(prev => ({ ...prev, [key]: value }));
    setSel(new Set());
    setLimit(100);
  }
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [form, setForm] = useState({ vendor: "", orderRef: "", eta: "", inv: "", invDate: today() });
  const [msg, setMsg] = useState<string | null>(null);
  const all = useMemo(() => s.workOrders.filter((w) => w.kind === "WO").flatMap((w) => w.materials.map((m) => ({ w, m }))), [s.workOrders]);
  const suppliers = useMemo(() => Array.from(new Set(all.map(r => r.m.vendor).filter((x): x is string => !!x))).sort(), [all]);
  const filtered = useMemo(() => {
    const project = filters.project ? new Set(s.projects.find(p => p.id === Number(filters.project))?.woIds ?? []) : null;
    const q = filters.search.trim().toLowerCase();
    return all.filter(({w,m}) => (!project || project.has(w.id))
      && (!filters.tech || m.personId === Number(filters.tech))
      && (!filters.supplier || m.vendor === filters.supplier)
      && (!filters.cost || (filters.cost === "missing" ? m.unitCost == null : m.unitCost === 0))
      && (!q || [w.id, m.id, L.building(w.buildingId)?.name, m.item, m.orderRef, m.vendorInvoice, m.note, m.vendor].join(" ").toLowerCase().includes(q)));
  }, [all, filters, s.projects, L]);
  const lists = useMemo(() => Object.fromEntries(TABS.map(([k, , f]) => [k, filtered.filter(f).filter(r => k !== "order" || !filters.owner || r.m.status === filters.owner)])) as Record<Tab, Row[]>, [filtered, filters.owner]);
  if (!can("office.records")) return <Empty>Purchasing is for the office.</Empty>;

  const rows = lists[tab].filter(r => !lateOnly || (!r.w.closed && etaLate(r.m))).sort((a, b) => (tab === "onorder" ? (a.m.eta ?? "9999").localeCompare(b.m.eta ?? "9999") : b.w.id - a.w.id));
  const key = (r: Row) => `${r.w.id}:${r.m.id}`;
  const reviewOnly = tab === "returns" || tab === "verify" || tab === "quantity";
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
      <PurchaseRegister key={filters.project} project={filters.project} rows={filters.project?all.filter(r=>s.projects.find(p=>p.id===Number(filters.project))?.woIds.includes(r.w.id)):all}/>
      <PageHeader title="Purchasing" sub="Parts from order to supplier invoice: what to order, what's on the way (ETA), what's waiting for pickup, which supplier invoices still need matching, and bills ready for QuickBooks." />
      <div className="flex flex-wrap gap-2">
        <input className="field !w-60" type="search" aria-label="Search purchases" placeholder="WO, site, item, PO or invoice" value={filters.search} onChange={e => filter("search", e.target.value)} />
        <select className="field !w-44" aria-label="Supplier filter" value={filters.supplier} onChange={e => filter("supplier", e.target.value)}>
          <option value="">All suppliers</option>{suppliers.map(name => <option key={name}>{name}</option>)}
        </select>
        <select className="field !w-44" aria-label="Project filter" value={filters.project} onChange={e => filter("project", e.target.value)}>
          <option value="">All projects</option>{s.projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="field !w-44" aria-label="Technician filter" value={filters.tech} onChange={e => filter("tech", e.target.value)}>
          <option value="">All technicians</option>{s.people.filter(p => p.kind === "staff").map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className="field !w-40" aria-label="Cost filter" value={filters.cost} onChange={e => filter("cost", e.target.value)}>
          <option value="">All costs</option><option value="missing">Missing cost</option><option value="zero">Zero cost</option>
        </select>
        {tab === "order" && <select className="field !w-44" aria-label="Order responsibility" value={filters.owner} onChange={e => filter("owner", e.target.value)}>
          <option value="">All responsibilities</option><option>Office to Order</option><option>Tech to Order</option>
        </select>}
        {Object.values(filters).some(Boolean) && <button className="btn" onClick={() => { setFilters({search:"",project:"",tech:"",supplier:"",owner:"",cost:""}); setSel(new Set()); setLimit(100); }}>Clear filters</button>}
      </div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Purchasing queues">
        {TABS.map(([k, label]) => {
          const n = lists[k].length; const late = k === "onorder" ? lists[k].filter((r) => etaLate(r.m)).length : 0;
          return (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setLateOnly(false); setLimit(100); setSel(new Set()); }}
              className={clsx("inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-[13px] font-medium", tab === k ? "bg-primary-soft border-primary text-primary" : "border-line-strong text-ink-2 hover:bg-sunken")}>
              {label}<span className="num text-[11.5px] rounded-full px-1.5 bg-sunken text-ink-3">{n}</span>
              {late > 0 && <span className="num text-[11.5px] rounded-full px-1.5" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>{late} late</span>}
            </button>);
        })}
      </div>

      {tab === "returns" && <p className="text-ink-2">Negative quantities in loaded work orders. Use the PO archive for older jobs. Check the supplier invoice and work order before confirming a credit. Amounts exclude tax.</p>}
      {tab === "onorder" && <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={lateOnly} onChange={e => { setLateOnly(e.target.checked); setSel(new Set()); setLimit(100); }} />Late deliveries on open jobs only</label>}
      {tab==="verify" && <p className="text-ink-2">Review held items and possible repeat orders. Check the notes, receipts and bills on the work order before releasing a hold.</p>}
      {["order","onorder"].includes(tab)&&<Sheet name="Edit purchases" columns={["ETA","Order reference"]} rows={rows.filter(r=>!r.w.closed).map(r=>({id:key(r),label:"#"+r.w.id+" "+r.m.item,cells:[r.m.eta||"",r.m.orderRef||""]}))} validate={([date,ref])=>!validDay(date)?"Use YYYY-MM-DD":ref.length>100?"Reference too long":""} save={items=>items.forEach(({id,cells})=>{const [woId,matId]=id.split(":").map(Number);s.updateMaterials([{woId,matId}],{eta:cells[0]||undefined,orderRef:cells[1]||undefined})})}/>}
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
              {!reviewOnly && <th className="w-8"><input type="checkbox" aria-label={`Select all ${rows.length} matching lines`} title={`Select all ${rows.length} matching lines`} checked={rows.every((r) => sel.has(key(r)))} onChange={(e) => setSel(e.target.checked ? new Set(rows.map(key)) : new Set())} /></th>}
              <th>WO</th><th>Site</th><th>Material</th><th className="text-right">Qty</th><th>Status</th><th>Supplier</th>{(tab === "onorder" || tab === "order") && <th>ETA</th>}
              {["verify", "returns", "invoice", "qb", "exported"].includes(tab) && <th>Supplier inv.</th>}<th className="text-right">Unit cost</th><th className="text-right">Ext.</th><th>Tech</th>
            </tr></thead>
            <tbody>{rows.slice(0, limit).map((r) => { const late = etaLate(r.m); return (
              <tr key={key(r)} className={clsx(sel.has(key(r)) && "bg-primary-soft/40")}>
                {!reviewOnly && <td><input type="checkbox" aria-label={`Select ${r.m.item} on ${r.w.id}`} checked={sel.has(key(r))} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(key(r)); else n.delete(key(r)); setSel(n); }} /></td>}
                <td><Link className="num text-primary font-medium" href={`/work-orders/view?id=${r.w.id}&tab=materials`}>{r.w.id}</Link></td>
                <td className="max-w-48 truncate">{L.building(r.w.buildingId)?.name}</td>
                <td><PoNumber m={r.m}/>{r.m.item}
                  {tab === "returns" && r.m.note && r.m.status !== "On hold" && <div className="text-xs text-ink-2 max-w-64 whitespace-pre-wrap">{r.m.note}</div>}{r.m.status === "On hold" && <div className="text-sm font-medium">On hold · {r.m.note || "Confirm with technician"}</div>}<div className="text-[11.5px] text-ink-3">{r.m.type}{r.m.orderRef ? ` · order ${r.m.orderRef}` : ""}</div></td>
                <td className="text-right num">{r.m.qty}</td>
                <td className="whitespace-nowrap">{r.m.status ?? (r.m.received ? "Received" : "—")}</td>
                <td>{r.m.vendor ?? <span className="text-ink-3">—</span>}</td>
                {(tab === "onorder" || tab === "order") && <td className="num whitespace-nowrap" style={late ? { color: "var(--danger)", fontWeight: 600 } : undefined}>{r.m.eta ? <>{late && <AlertTriangle size={12} className="inline mr-1 -mt-0.5" aria-label="late" />}{fmtDate(r.m.eta + "T12:00:00")}</> : "—"}</td>}
                {["verify", "returns", "invoice", "qb", "exported"].includes(tab) && <td className="font-mono">{r.m.vendorInvoice ?? "—"}{r.m.vendorInvoiceDate && <div className="text-[11.5px] text-ink-3 font-sans">{fmtDate(r.m.vendorInvoiceDate + "T12:00:00")}</div>}</td>}
                <td className="text-right num" style={r.m.unitCost == null ? { color: "var(--warn)" } : undefined}>{r.m.unitCost == null ? "missing" : money2(r.m.unitCost)}</td>
                <td className="text-right num">{r.m.unitCost == null ? "" : money2(r.m.unitCost * r.m.qty)}</td>
                <td>{tab === "returns" ? L.person(r.m.personId)?.name ?? "—" : L.person(r.m.personId)?.initials ?? ""}</td>
              </tr>); })}</tbody>
          </table>
        )}
      </section>
      {rows.length > limit && <button className="btn" onClick={() => setLimit(limit + 100)}>Show more · {limit} of {rows.length} lines</button>}
      {tab === "qb" && <p className="text-[12.5px] text-ink-3">The CSV uses the QuickBooks bill format (BillNo, Supplier, BillDate, DueDate, Terms, Location, Memo, Account, LineDescription, LineAmount, LineTaxCode) — one bill per supplier invoice. Expense accounts and tax codes: Settings → QuickBooks.</p>}
    </div>
  );
}

/** A supplier typed or picked on the order form: link the Supplier organization when it matches, keep the text either way. */
const supplierPatch = (text: string, orgs: Org[]) => { const o = supplierOrg({ vendor: text }, orgs); return o ? { vendor: o.name, vendorOrgId: o.id } : { vendor: text.trim(), vendorOrgId: undefined }; };
