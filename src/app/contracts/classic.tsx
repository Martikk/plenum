"use client";
import { EntityWatchButton } from "@/components/wave6";
/* Contracts in the Classic (GamePlanPro) layout: search screen and contract card (Main, Fees, Roles, Buildings,
 * Quotes, Work Orders, Invoices). Editing is management-only, as in the modern view. */
import { AccountIssueBanner, ContractBilling, ContractParties } from "@/components/contract-parties";
import { contractRoles } from "@/lib/logic";
import { BuildingLink } from "@/components/building-ui";
import { CopyContract } from "@/components/copy-record";
import { MergeInto } from "@/components/admin-tools";
import Link from "next/link";
import { useState } from "react";
import { FileSignature, FileText, Plus, Save } from "lucide-react";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { economics, fmtDate, money, pct, typeCode } from "@/lib/logic";
import type { Contract, Invoice, WorkOrder } from "@/lib/types";
import { MarginMeter } from "@/components/ui";
import { ContractBuildings, NewContract } from "@/components/contract-tools";
import { RateLog } from "@/components/wave6";
import { AnnualFee, BudgetBar } from "@/components/wave8";
import { CardWarning } from "@/components/wave9";
import { CGroup, ClassicCard, ClassicSearch, CRow, RO, type Layout } from "@/components/classic";
import { InvGrid, WoGrid } from "@/components/classic-records";

const num = (v: string) => (v.trim() === "" || isNaN(Number(v)) ? null : Number(v));
const cardOk = (d: Contract) => !d.cardOnFile || (!d.cardOnFile.brand && !d.cardOnFile.last4 && !d.cardOnFile.expires) || (!!d.cardOnFile.brand && /^\d{4}$/.test(d.cardOnFile.last4) && /^\d{4}-\d{2}$/.test(d.cardOnFile.expires));

export function ClassicContractSearch({ setLayout }: { setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups(); const can = useCan();
  const [adding, setAdding] = useState(false);
  return <>
    {adding && <NewContract onClose={() => setAdding(false)} />}
    <ClassicSearch title="Contracts" setLayout={setLayout} rows={[...s.contracts].sort((a, b) => b.id - a.id)} rowKey={(c) => c.id} href={(c) => `/contracts/view?id=${c.id}`}
      actions={can("contracts.edit") && <button className="btn btn-sm btn-primary" aria-expanded={adding} onClick={() => setAdding(!adding)}><Plus size={14} />New contract</button>}
      fields={[
        { label: "Contract ID", kind: "text", get: (c) => String(c.id) },
        { label: "Business Unit", kind: "select", get: (c) => c.businessUnit },
        { label: "Building Name", kind: "text", get: (c) => c.buildingIds.map((b) => L.building(b)?.name).join(" ") },
        { label: "Org", kind: "text", get: (c) => L.org(c.orgId)?.name },
        { label: "Contract Type", kind: "select", get: (c) => c.type, options: ["Service", "Maintenance", "Installation"] },
        { label: "Service Type", kind: "select", get: (c) => c.serviceType },
        { label: "Status", kind: "select", get: (c) => (c.active ? "Active" : "Inactive"), options: ["Active", "Inactive"] },
      ]}
      cols={[
        { h: "ID", c: (c) => <Link className="num text-primary font-medium" href={`/contracts/view?id=${c.id}`}>{c.id}</Link> },
        { h: "Contract", c: (c) => <>{c.type}-{c.serviceType} <span className="font-mono text-[12px] text-ink-3">{typeCode(c, "WO").replace("-WO", "")}</span></> },
        { h: "Customer", c: (c) => L.org(c.orgId)?.name },
        { h: "Building(s)", c: (c) => c.buildingIds.map((b, i) => <span key={b}>{i ? ", " : ""}<BuildingLink id={b} /></span>) },
        { h: "Journeyman", right: true, c: (c) => money(c.rates.journeyman) },
        { h: "Start", c: (c) => <span className="num">{fmtDate(c.start)}</span> },
        { h: "End", c: (c) => <span className="num">{c.end ? fmtDate(c.end) : ""}</span> },
        { h: "Status", c: (c) => (c.active ? "Active" : "Inactive") },
      ]} />
  </>;
}

export function ClassicContractCard({ c, setLayout }: { c: Contract; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups();
  const o = L.org(c.orgId);
  const wos = s.workOrders.filter((w) => w.contractId === c.id);
  const invs = s.invoices.filter((i) => wos.some((w) => w.id === i.woId));
  const totals = wos.filter((w) => w.kind === "WO").reduce((a, w) => { const e = economics(w, c, s.people, s.invoices); return { sell: a.sell + e.actual.sell, cost: a.cost + e.actual.totalCostPst }; }, { sell: 0, cost: 0 });
  const gm = totals.sell > 0 ? (totals.sell - totals.cost) / totals.sell : null;
  return <ClassicCard icon={FileSignature} id={c.id} title={`${c.type}-${c.serviceType} | ${o?.name ?? ""}`} sub={`[${c.buildingIds.map((b) => L.building(b)?.name).join(" · ")}]`}
    back={{ href: "/contracts", label: "Contracts" }} sections="Contract sections" setLayout={setLayout}
    badges={<><span className="text-[12.5px] px-2 py-0.5 rounded-full bg-sunken">{c.active ? "Active" : "Inactive"}</span><span className="text-[12.5px] text-ink-2">Revenue <span className="num">{money(totals.sell)}</span></span><MarginMeter margin={gm} type={c.type} /></>}
    tabs={[
      { key: "main", label: "Main", render: () => <><AccountIssueBanner c={c} /><CardWarning c={c} /><ContractForm key={JSON.stringify(c)} c={c} part="main" /><div className="mt-4 flex flex-wrap items-start gap-2"><CopyContract c={c} className="btn btn-sm" /><EntityWatchButton kind="contract" id={c.id} watchers={c.watchers} /><MergeInto kind="contract" keepId={c.id} /></div></> },
      { key: "fees", label: "Fees", render: () => <div className="space-y-4"><ContractForm key={JSON.stringify(c)} c={c} part="fees" /><AnnualFee c={c} /><BudgetBar c={c} /><RateLog c={c} /></div> },
      { key: "roles", label: "Roles", count: contractRoles(c).length, render: () => <ContractParties c={c} /> },
      { key: "billing", label: "Billing", render: () => <ContractBilling key={JSON.stringify(c)} c={c} /> },
      { key: "buildings", label: "Buildings", count: c.buildingIds.length, render: () => <ContractBuildings c={c} /> },
      { key: "quotes", label: "Quotes", count: wos.filter((w) => w.kind === "QO").length, render: () => <><BulkStatus c={c} wos={wos} kind="quotes" /><StatementGrid c={c} kind="quotes" wos={wos.filter((w) => w.kind === "QO")} invs={[]} /></> },
      { key: "wos", label: "Work Orders", count: wos.filter((w) => w.kind === "WO").length, render: () => <WoGrid rows={wos.filter((w) => w.kind === "WO")} label="Work orders" empty="No work orders." /> },
      { key: "invoices", label: "Invoices", count: invs.length, render: () => <><BulkStatus c={c} wos={wos} kind="invoices" /><StatementGrid c={c} kind="invoices" wos={[]} invs={invs} /></> },
    ]} />;
}

/** M-428/M-430: pick quotes or invoices on the contract card for the Quote / Invoice statement (none picked = all open ones). */
function StatementGrid({ c, kind, wos, invs }: { c: Contract; kind: "quotes" | "invoices"; wos: WorkOrder[]; invs: Invoice[] }) {
  const [sel, setSel] = useState<Set<number>>(new Set());
  const set = (id: number, v: boolean) => setSel((prev) => { const n = new Set(prev); if (v) n.add(id); else n.delete(id); return n; });
  const ids = [...sel].sort((a, b) => a - b).join(",");
  const label = kind === "quotes" ? "Quote statement" : "Invoice statement";
  const bar = <div className="flex flex-wrap items-center gap-2 mb-2" role="group" aria-label={label}>
    <Link className="btn btn-sm" href={`/print?doc=${kind === "quotes" ? "quotestatement" : "statement"}&contract=${c.id}${ids ? `&ids=${ids}` : ""}`}><FileText size={13} />{label}{sel.size ? ` (${sel.size} selected)` : " (all open)"}</Link>
    {sel.size > 0 && <button className="btn btn-sm" onClick={() => setSel(new Set())}>Clear selection</button>}
  </div>;
  if (kind === "quotes") return <>{wos.length > 0 && bar}<WoGrid rows={wos} label="Quotes" empty="No quotes." pick={{ on: sel, set, what: "quote" }} /></>;
  return <>{invs.length > 0 && bar}<InvGrid rows={invs} label="Invoices" pick={{ on: sel, set, what: "invoice", can: (id) => invs.find((i) => i.id === id)?.status === "Sent" }} /></>;
}

/** M-433: GPP "Set Quotes To Sent / Approved" and "Set Invoices To Sent" on the contract card. Only records that are ready move:
 * quotes in Draft/Pricing with every cost filled → Sent (needs "can send quotes"); Sent quotes → Approved;
 * Approved invoices → Sent (sent another way; needs invoice approval rights). */
function BulkStatus({ c, wos, kind }: { c: Contract; wos: WorkOrder[]; kind: "quotes" | "invoices" }) {
  const s = useStore(); const L = useLookups(); const can = useCan();
  const [msg, setMsg] = useState<string | null>(null);
  const me = L.person(PERSONAS[s.persona].personId);
  const qos = wos.filter((w) => w.kind === "QO");
  const toSend = qos.filter((w) => (w.quoteStatus ?? "Draft") === "Draft" || w.quoteStatus === "Pricing").filter((w) => economics(w, c, s.people, s.invoices).quote.missingCost === 0);
  const toApprove = qos.filter((w) => w.quoteStatus === "Sent");
  const invs = s.invoices.filter((i) => i.status === "Approved" && wos.some((w) => w.id === i.woId));
  const run = (label: string, n: number, f: () => void) => { if (!n || !window.confirm(`${label}: ${n} record${n === 1 ? "" : "s"}?`)) return; f(); setMsg(`${label}: ${n} updated.`); };
  if (kind === "quotes") {
    if (!can("quotes.send")) return null;
    return <div className="flex flex-wrap items-center gap-2 mb-3" role="group" aria-label="Quote actions">
      {me?.canSendQuotes && <button className="btn btn-sm" disabled={!toSend.length} onClick={() => run("Set quotes to Sent", toSend.length, () => toSend.forEach((w) => s.setQuoteStatus(w.id, "Sent")))}>Set quotes to Sent ({toSend.length})</button>}
      <button className="btn btn-sm" disabled={!toApprove.length} onClick={() => run("Set quotes to Approved", toApprove.length, () => toApprove.forEach((w) => s.setQuoteStatus(w.id, "Approved")))}>Set quotes to Approved ({toApprove.length})</button>
      {msg && <span role="status" className="text-[13px]" style={{ color: "var(--ok)" }}>{msg}</span>}
    </div>;
  }
  if (!can("invoices.approve")) return null;
  return <div className="flex flex-wrap items-center gap-2 mb-3" role="group" aria-label="Invoice actions">
    <button className="btn btn-sm" disabled={!invs.length} onClick={() => run("Set invoices to Sent", invs.length, () => invs.forEach((i) => s.setInvoiceStatus(i.id, "Sent", "Sent outside Plenum")))}>Set approved invoices to Sent ({invs.length})</button>
    {msg && <span role="status" className="text-[13px]" style={{ color: "var(--ok)" }}>{msg}</span>}
  </div>;
}

function ContractForm({ c, part }: { c: Contract; part: "main" | "fees" }) {
  const s = useStore(); const L = useLookups(); const can = useCan(); const mgmt = can("contracts.edit");
  const [d, setD] = useState(c);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = JSON.stringify(d) !== JSON.stringify(c);
  const ratesOff = !mgmt || c.lockRates;
  const box = (k: "allInclusive" | "poRequired" | "lockRates" | "ratesTemplate" | "active" | "invoiceDetail" | "creditApproved" | "autoRenew" | "internal" | "kpiExclude", label: string) => (
    <CRow label={label}><input type="checkbox" aria-label={label} className="mt-2.5" disabled={!mgmt} checked={!!d[k]} onChange={(e) => setD({ ...d, [k]: e.target.checked })} /></CRow>);
  const rate = (k: keyof Contract["rates"], label: string) => (
    <CRow label={label}><input aria-label={label} className="field num" disabled={ratesOff} defaultValue={d.rates[k]} onChange={(e) => { const n = num(e.target.value); if (n != null && n >= 0) setD({ ...d, rates: { ...d.rates, [k]: n } }); }} /></CRow>);
  const mk = (k: "materialMarkup" | "subtradeMarkup" | "installationMarkup" | "quoteMarkup", label: string) => (
    <CRow label={label}><input aria-label={label} className="field num" disabled={ratesOff} defaultValue={Math.round(d[k] * 1000) / 10} onChange={(e) => { const n = num(e.target.value); if (n != null && n >= 0 && n < 500) setD({ ...d, [k]: n / 100 }); }} /></CRow>);
  const save = () => {
    const out = d.cardOnFile && !d.cardOnFile.brand && !d.cardOnFile.last4 && !d.cardOnFile.expires ? { ...d, cardOnFile: undefined } : d;
    s.saveContract(out); setMsg("Saved"); setTimeout(() => setMsg(null), 2000);
  };
  const footer = mgmt && <CRow label=""><div className="flex items-center gap-2">
    <button className="btn btn-primary flex-1 justify-center" disabled={!dirty || !cardOk(d)} onClick={save}><Save size={14} />Save</button>
    {dirty && <button className="btn" onClick={() => setD(c)}>Undo</button>}{msg && <span role="status" className="text-[13px] text-ink-2">{msg}</span>}</div></CRow>;
  if (part === "fees") return (
    <div className="space-y-4">
      <CGroup title="Rates">
        {rate("journeyman", "Journeyman Rate")}{rate("apprentice", "Apprentice Rate")}{rate("travel", "Travel Rate")}{rate("travelHoursCap", "Travel Max Hrs")}
        <CRow label="Response Time Hrs"><input aria-label="Response Time Hrs" className="field num" disabled={!mgmt} defaultValue={d.responseTimeHrs ?? ""} onChange={(e) => { const n = num(e.target.value); setD({ ...d, responseTimeHrs: n != null && n > 0 ? n : undefined }); }} /></CRow>
      </CGroup>
      <CGroup title="Markups (%)">
        {mk("materialMarkup", "Material Markup")}{mk("subtradeMarkup", "Subtrade Markup")}{mk("installationMarkup", "Installation Markup")}{mk("quoteMarkup", "Quote Markup")}
      </CGroup>
      {box("lockRates", "Lock Rates")}{box("ratesTemplate", "Rates Template")}
      {c.lockRates && <p className="text-[12.5px] text-ink-3">Rates are locked on this contract. Untick Lock Rates and save to change them.</p>}
      {!mgmt && <p className="text-[12.5px] text-ink-3">Only management can change contracts.</p>}
      {footer}
    </div>);
  const units = [...new Set([...(s.settings.businessUnits ?? []), ...(d.businessUnit ? [d.businessUnit] : [])])];
  return (
    <div className="space-y-0.5">
      <CRow label="Contract Name"><RO>{c.type}-{c.serviceType} | {L.org(c.orgId)?.name}</RO></CRow>
      <CRow label="Business Unit">{units.length ? <select aria-label="Business Unit" className="field" disabled={!mgmt} value={d.businessUnit ?? ""} onChange={(e) => setD({ ...d, businessUnit: e.target.value || undefined })}><option value="">— none —</option>{units.map((u) => <option key={u}>{u}</option>)}</select> : <RO>{c.businessUnit}</RO>}</CRow>
      <CRow label="Customer" href={`/orgs?id=${c.orgId}`}><RO>{L.org(c.orgId)?.name}</RO></CRow>
      <CRow label="Contract Type"><RO>{c.type}</RO></CRow>
      <CRow label="Service Type"><RO>{c.serviceType}</RO></CRow>
      {box("allInclusive", "All-Inclusive")}
      {box("poRequired", "PO Required")}
      {box("invoiceDetail", "Invoice Detail")}
      {(["invoiceNoLabourDetail", "invoiceNoMaterialDetail"] as const).map((k) => { const label = k === "invoiceNoLabourDetail" ? "Invoice Labour Detail" : "Invoice Material Detail"; return (
        <CRow key={k} label={label}><input type="checkbox" aria-label={label} className="mt-2.5" disabled={!mgmt || !d.invoiceDetail} checked={!!d.invoiceDetail && !d[k]} onChange={(e) => setD({ ...d, [k]: e.target.checked ? undefined : true })} /></CRow>); })}
      <CRow label="Name Suffix"><input aria-label="Name Suffix" className="field" maxLength={40} disabled={!mgmt} value={d.nameSuffix ?? ""} placeholder="e.g. Phase 2" onChange={(e) => setD({ ...d, nameSuffix: e.target.value || undefined })} /></CRow>
      {box("creditApproved", "Credit Approved")}
      {box("autoRenew", "Auto-Renew")}
      {box("internal", "Internal")}
      {box("kpiExclude", "KPI Exclusion")}
      <CRow label="PO Default"><input aria-label="PO Default" className="field font-mono" disabled={!mgmt} value={d.poDefault ?? ""} onChange={(e) => setD({ ...d, poDefault: e.target.value || undefined })} /></CRow>
      <CRow label="PO Note" wide><textarea aria-label="PO Note" className="field min-h-16" disabled={!mgmt} value={d.poNote ?? ""} onChange={(e) => setD({ ...d, poNote: e.target.value || undefined })} /></CRow>
      <CRow label="Card on File" wide><div className="flex gap-2 flex-wrap">
        <input aria-label="Card brand" className="field !w-28" disabled={!mgmt} placeholder="Visa" value={d.cardOnFile?.brand ?? ""} onChange={(e) => setD({ ...d, cardOnFile: { brand: e.target.value, last4: d.cardOnFile?.last4 ?? "", expires: d.cardOnFile?.expires ?? "" } })} />
        <input aria-label="Card last 4" className="field !w-20 font-mono" disabled={!mgmt} maxLength={4} placeholder="1234" value={d.cardOnFile?.last4 ?? ""} onChange={(e) => setD({ ...d, cardOnFile: { brand: d.cardOnFile?.brand ?? "", last4: e.target.value.replace(/\D/g, ""), expires: d.cardOnFile?.expires ?? "" } })} />
        <input aria-label="CC Expiry" type="month" className="field !w-40" disabled={!mgmt} value={d.cardOnFile?.expires ?? ""} onChange={(e) => setD({ ...d, cardOnFile: { brand: d.cardOnFile?.brand ?? "", last4: d.cardOnFile?.last4 ?? "", expires: e.target.value } })} /></div>
        {!cardOk(d) && <p className="text-[12px] mt-1" style={{ color: "var(--warn)" }}>Fill brand, last 4 digits and expiry — or clear all three. Never enter the full card number.</p>}</CRow>
      <CRow label="Start Date"><input aria-label="Start Date" type="date" className="field" disabled={!mgmt} value={d.start} onChange={(e) => e.target.value && setD({ ...d, start: e.target.value })} /></CRow>
      <CRow label="End Date"><input aria-label="End Date" type="date" className="field" disabled={!mgmt} value={d.end ?? ""} onChange={(e) => setD({ ...d, end: e.target.value || undefined })} /></CRow>
      {box("active", "Active")}
      <CRow label="Sales Rep"><select aria-label="Sales Rep" className="field" disabled={!mgmt} value={d.salesRepId ?? ""} onChange={(e) => setD({ ...d, salesRepId: e.target.value ? Number(e.target.value) : undefined })}><option value="">— none —</option>{s.people.filter((p) => p.kind === "staff").sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></CRow>
      <CRow label="Budget"><input aria-label="Budget" className="field num" disabled={!mgmt} defaultValue={d.budget ?? ""} placeholder="no budget" onChange={(e) => { const n = num(e.target.value); setD({ ...d, budget: n != null && n > 0 ? n : undefined }); }} /></CRow>
      <CRow label="Markup shown"><RO>{pct(c.type === "Installation" ? c.installationMarkup : c.materialMarkup)} material · {money(c.rates.journeyman)}/h journeyman</RO></CRow>
      {footer}
    </div>);
}
