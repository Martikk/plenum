"use client";
import { useState } from "react";
import { ChevronDown, ChevronUp, Download } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { invoiceTotal, fmtDateTime, unitCode } from "@/lib/logic";
import { downloadCSV } from "@/lib/csv";
import { Field } from "@/components/ui";
import { useSync,qboSend,apiEnabled, qboPrepareReexport, qboStamp } from "@/lib/api";
import { DEFAULT_QBO, fmtQboDate, qboCardPaymentRows, qboCreditRows, qboCustomer, qboDue, qboHeldBack, qboInvoiceRows, QBO_CREDIT_HEADERS, QBO_INVOICE_HEADERS, QBO_PAYMENT_HEADERS, type QboCfg } from "@/lib/qbo";
import type { Invoice, WorkOrder } from "@/lib/types";

type Qbo = QboCfg;
const LINE_KINDS = ["Labour", "Parts", "Per Agreement", "Retainer", "Truck Charge", "Work Noted Above", "Progress", "Holdback", "Less previous billing", "Holdback release"];
export { fmtQboDate };

/** Invoices page: QuickBooks Online import files (Sales → Invoices → Import; credit memos; Customers → Import).
 *  What goes into a file is stamped, so the next export of the same period only has what's new (T-15). */
export function QboExport({ collapsible = false }: { collapsible?: boolean } = {}) {
  const mode=useSync(s=>s.qboMode);
  const s = useStore(); const L = useLookups(); const can = useCan();
  const q = { ...DEFAULT_QBO, ...(s.settings.qbo ?? {}) };
  const [from, setFrom] = useState(""); const [to, setTo] = useState(""); const [again, setAgain] = useState(false); const [withInternal, setWithInternal] = useState(false);
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(!collapsible);
  if (!can("invoices.approve")) return null;
  const internal = (i: Invoice) => !!L.contract(L.wo(i.woId)?.contractId)?.internal;
  const filter = { from, to, includeExported: again, internal, includeInternal: withInternal };
  const invs = qboDue(s.invoices, filter);
  const held = qboHeldBack(s.invoices, filter);
  const credits = invs.filter((i) => i.credit).length;
  // D-15: on the review page the export sits behind one button so the queue comes first.
  if (!open) return <button className="btn btn-sm" aria-expanded={false} onClick={() => setOpen(true)}><Download size={13} />QuickBooks Online ({invs.length}) <ChevronDown size={13} aria-hidden /></button>;
  const look = { wo: L.wo, org: L.org, building: L.building, unit: (w?: WorkOrder) => unitCode(s.settings.unitProfiles, L.contract(w?.contractId)?.businessUnit) };
  const suffix = `${from ? `-${from}` : ""}${to ? `-${to}` : ""}`;
  const exportFiles = async () => {
    setBusy(true); setMsg("");
    try {
      if (invs.some((i) => !i.credit)) downloadCSV(`qbo-invoices${suffix}`, QBO_INVOICE_HEADERS, qboInvoiceRows(invs, look, q));
      if (credits) downloadCSV(`qbo-credit-memos${suffix}`, QBO_CREDIT_HEADERS, qboCreditRows(invs, look, q));
      if (invs.some((i) => !i.credit && i.paidByCard)) downloadCSV(`qbo-card-payments${suffix}`, QBO_PAYMENT_HEADERS, qboCardPaymentRows(invs, look, q));
      const ids = invs.map((i) => i.id);
      const n = apiEnabled ? await qboStamp(ids) : (s.markQboExported(ids), ids.length);
      setMsg(`${invs.length} exported${n < invs.length ? ` (${invs.length - n} were already in QuickBooks)` : ""}. They won't be in the next export unless prepared for re-export.`);
    } catch (e) { setMsg(`Files downloaded, but the export wasn't recorded: ${(e as Error).message}. Don't import them twice.`); }
    finally { setBusy(false); }
  };
  const customersCsv = () => { const ids = new Set(invs.map((i) => qboCustomer(L.wo(i.woId), look)?.id)); downloadCSV("qbo-customers", ["Name", "Company", "Email", "Phone", "Billing Address", "Account No"],
    s.orgs.filter((o) => ids.has(o.id)).map((o) => [o.name, o.name, o.email, o.phone, o.address, o.accountCode])); };
  return (
    <section className="card p-3 mb-3 w-full" aria-label="QuickBooks Online export">
      <div className="flex flex-wrap items-end gap-2">
        {collapsible && <button className="btn btn-sm order-last ml-auto" aria-expanded={true} onClick={() => setOpen(false)}>Hide <ChevronUp size={13} aria-hidden /></button>}
        <div className="mr-2"><div className="font-semibold">QuickBooks Online</div><div className="text-[12px] text-ink-3">Sent and paid invoices not yet in QuickBooks; approved credit notes as credit memos. Internal-contract work stays out. Import customers first.</div></div>
        <Field label="From"><input type="date" className="field !py-1" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><input type="date" className="field !py-1" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <label className="inline-flex items-center gap-1.5 text-[12.5px] pb-1.5"><input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} />Include already exported</label>
        <label className="inline-flex items-center gap-1.5 text-[12.5px] pb-1.5"><input type="checkbox" checked={withInternal} onChange={(e) => setWithInternal(e.target.checked)} />Include internal contracts</label>
        <button className="btn btn-sm" disabled={!invs.length} onClick={customersCsv}><Download size={13} />Customers</button>
        <button className="btn btn-sm btn-primary" disabled={!invs.length || busy} onClick={exportFiles}><Download size={13} />Export {invs.length - credits} invoice{invs.length - credits === 1 ? "" : "s"}{credits ? ` + ${credits} credit${credits === 1 ? "" : "s"}` : ""}</button>
      </div>
      {apiEnabled&&mode!=="create"&&<p className="mt-2 text-ink-2">Direct invoice creation is off. Use the CSV export above.</p>}
      {apiEnabled&&mode==="create"&&can("invoices.edit")&&<details className="mt-3"><summary className="cursor-pointer text-primary">Create a QuickBooks invoice</summary>
      <p className="text-ink-2 text-sm">Creates a receivable in the connected company. Review customer, GST and amount before sending. Only new sent invoices are eligible.</p>
      {invs.filter(i=>i.status==="Sent"&&!i.credit&&!i.paidByCard&&!i.qboExportedAt&&!internal(i)).map(i=>{
        const customer=qboCustomer(L.wo(i.woId),look),total=invoiceTotal(i,s.settings.gst);
        return <div key={i.id} className="flex items-center gap-2 py-2 border-b border-line">#{i.id} · {customer?.name} · CAD {total.toFixed(2)}
        <button disabled={busy||!customer} className="btn btn-sm ml-auto" onClick={async()=>{
          if(!customer||!confirm("Create QuickBooks invoice #"+i.id+" for "+customer.name+" · CAD "+total.toFixed(2)+"?"))return;
          setBusy(true);try{setMsg("Created QuickBooks invoice ID "+await qboSend(i,customer.id,total))}catch(e){setMsg((e as Error).message)}finally{setBusy(false)}
        }}>Create in QuickBooks</button></div>
      })}</details>}
      {again && <p className="text-[12px] mt-2" style={{ color: "var(--warn)" }}>Includes invoices already in QuickBooks — importing them again creates duplicates.</p>}
      {(held.unsent > 0 || held.internal > 0) && <p className="text-[12px] mt-2 text-ink-3" aria-label="Left out of this export">Left out: {[held.unsent ? `${held.unsent} approved invoice${held.unsent === 1 ? "" : "s"} not sent to the customer yet` : "", held.internal ? `${held.internal} on internal contracts` : ""].filter(Boolean).join(" · ")}.</p>}
      {msg && <p role="status" className="text-[12.5px] mt-2 text-ink-2">{msg}</p>}
    </section>
  );
}

/** On an invoice: when it went to QuickBooks, and (Approve invoices) prepare it for re-export after a correction. */
export function QboStatus({ inv }: { inv: Invoice }) {
  const s = useStore(); const can = useCan(); const [err, setErr] = useState("");
  if (!inv.qboExportedAt) return null;
  return (
    <div className="text-[12.5px] rounded-md p-2 bg-sunken flex flex-wrap items-center gap-2" role="note" aria-label="QuickBooks">
      <span className="flex-1 min-w-48">In QuickBooks since {fmtDateTime(inv.qboExportedAt)}{inv.qboExportedBy ? ` (${inv.qboExportedBy})` : ""}.{inv.qboReexport ? " Prepared for re-export: it goes into the next file." : " Lines are frozen."}</span>
      {!inv.qboReexport && can("invoices.approve") && <button className="btn btn-sm" onClick={async () => { setErr(""); try { if (apiEnabled) await qboPrepareReexport(inv.id); else s.updateInvoice(inv.id, { qboReexport: true }); } catch (e) { setErr((e as Error).message); } }}>Prepare for re-export</button>}
      {err && <span role="alert" style={{ color: "var(--danger)" }}>{err}</span>}
    </div>
  );
}

/** Settings: how the QBO company is set up. */
const MAT_KINDS = ["Equipment", "Materials", "Parts", "Supplies", "Tools", "Subtrade", "Refrigerant Purchased", "Other"];
export function QboSettings() {
  const s = useStore(); const can = useCan();
  const [q, setQ] = useState<Qbo>({ ...DEFAULT_QBO, ...(s.settings.qbo ?? {}) });
  const [ok, setOk] = useState(false);
  if (!can("settings.edit")) return null;
  return (
    <section className="card p-5">
      <h2 className="font-semibold mb-1">QuickBooks Online export</h2>
      <p className="text-[12.5px] text-ink-3 mb-3">Match your QuickBooks company: its date format, the sales tax code for GST, and the Products/Services names. Blank item names use the line type (e.g. &quot;Labour&quot;).</p>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Date format in QuickBooks"><select className="field" value={q.dateFormat} onChange={(e) => setQ({ ...q, dateFormat: e.target.value as Qbo["dateFormat"] })}><option>dd/MM/yyyy</option><option>MM/dd/yyyy</option><option>yyyy-MM-dd</option></select></Field>
        <Field label="Tax code for GST lines"><input className="field" value={q.taxCode} onChange={(e) => setQ({ ...q, taxCode: e.target.value })} /></Field>
        <Field label="Tax code for no-GST lines"><input className="field" placeholder="Exempt" value={q.taxCodeExempt ?? ""} onChange={(e) => setQ({ ...q, taxCodeExempt: e.target.value || undefined })} /></Field>
        <Field label="Payment terms (days)"><input className="field num" value={q.termsDays ?? 30} onChange={(e) => setQ({ ...q, termsDays: Number(e.target.value) || 30 })} /></Field>
        <Field label="Card payments deposit to"><input className="field" placeholder="Undeposited Funds" value={q.cardDepositAccount ?? ""} onChange={(e) => setQ({ ...q, cardDepositAccount: e.target.value || undefined })} /></Field>
        <Field label="Location column"><select className="field" value={q.location ?? "site"} onChange={(e) => setQ({ ...q, location: e.target.value as "site" | "unit" })}><option value="site">Site name</option><option value="unit">Business unit code</option></select></Field>
      </div>
      <div className="label mt-3 mb-1">Product/Service per invoice line type</div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">{LINE_KINDS.map((k) => <Field key={k} label={k}><input className="field !py-1" placeholder={k} value={q.items?.[k] ?? ""} onChange={(e) => setQ({ ...q, items: { ...(q.items ?? {}), [k]: e.target.value } })} /></Field>)}</div>
      <div className="label mt-4 mb-1">Supplier bills (Purchasing → Ready for QuickBooks)</div>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Bill terms (days)"><input className="field num" value={q.billTermsDays ?? 30} onChange={(e) => setQ({ ...q, billTermsDays: Number(e.target.value) || 30 })} /></Field>
        <Field label="Tax code (GST + PST)"><input className="field" value={q.billTaxCode ?? "GST/PST BC"} onChange={(e) => setQ({ ...q, billTaxCode: e.target.value })} /></Field>
        <Field label="Tax code (PST-exempt lines)"><input className="field" value={q.billTaxCodeExempt ?? "GST"} onChange={(e) => setQ({ ...q, billTaxCodeExempt: e.target.value })} /></Field>
      </div>
      <div className="label mt-3 mb-1">Expense account per material type (blank = &quot;Job Materials&quot;)</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">{MAT_KINDS.map((k) => <Field key={k} label={k}><input className="field !py-1" placeholder="Job Materials" value={q.billAccounts?.[k] ?? ""} onChange={(e) => setQ({ ...q, billAccounts: { ...(q.billAccounts ?? {}), [k]: e.target.value } })} /></Field>)}</div>
      <div className="flex items-center gap-3 mt-3"><button className="btn btn-primary" disabled={!q.taxCode.trim()} onClick={() => { s.setSettings({ ...s.settings, qbo: { ...q, items: Object.fromEntries(Object.entries(q.items ?? {}).filter(([, v]) => v.trim())), billAccounts: Object.fromEntries(Object.entries(q.billAccounts ?? {}).filter(([, v]) => v.trim())) } }); setOk(true); setTimeout(() => setOk(false), 2000); }}>Save</button>{ok && <span style={{ color: "var(--ok)" }}>Saved</span>}</div>
    </section>
  );
}
