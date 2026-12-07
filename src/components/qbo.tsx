"use client";
import { useState } from "react";
import { Download } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { GST } from "@/lib/logic";
import { downloadCSV } from "@/lib/csv";
import { Field } from "@/components/ui";
import type { CalcSettings } from "@/lib/logic";

type Qbo = NonNullable<CalcSettings["qbo"]>;
const DEFAULT_QBO: Qbo = { dateFormat: "dd/MM/yyyy", taxCode: "GST", termsDays: 30, items: {} };
const LINE_KINDS = ["Labour", "Parts", "Per Agreement", "Retainer", "Truck Charge", "Work Noted Above", "Progress", "Holdback", "Less previous billing", "Holdback release"];

export function fmtQboDate(iso: string, f: Qbo["dateFormat"]) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return f === "dd/MM/yyyy" ? `${d}/${m}/${y}` : f === "MM/dd/yyyy" ? `${m}/${d}/${y}` : `${y}-${m}-${d}`;
}

/** Invoices page: QuickBooks Online import files (Sales → Invoices → Import; Customers → Import). */
export function QboExport() {
  const s = useStore(); const L = useLookups(); const can = useCan();
  const q = { ...DEFAULT_QBO, ...(s.settings.qbo ?? {}) };
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  if (!can("invoices.approve")) return null;
  const invs = s.invoices.filter((i) => ["Approved", "Sent", "Paid"].includes(i.status) && !i.credit && (!from || i.date >= from) && (!to || i.date <= to));
  const due = (iso: string) => { const d = new Date(iso + "T12:00"); d.setDate(d.getDate() + (q.termsDays ?? 30)); return d.toISOString().slice(0, 10); };
  const invoicesCsv = () => downloadCSV(`qbo-invoices${from ? `-${from}` : ""}${to ? `-${to}` : ""}`,
    ["*InvoiceNo", "*Customer", "*InvoiceDate", "*DueDate", "Terms", "Location", "Memo", "Item(Product/Service)", "ItemDescription", "ItemQuantity", "ItemRate", "*ItemAmount", "*ItemTaxCode", "ItemTaxAmount", "Service Date"],
    invs.flatMap((i) => { const w = L.wo(i.woId); const o = L.org(w?.coOrgId ?? w?.orgId); const b = L.building(w?.buildingId);
      return i.lines.map((l) => [i.id, o?.name, fmtQboDate(i.date, q.dateFormat), fmtQboDate(due(i.date), q.dateFormat), `Net ${q.termsDays ?? 30}`, b?.name, `WO #${i.woId}${w?.po ? ` · PO ${w.po}` : ""}`,
        q.items?.[l.kind] || l.kind, l.description, 1, l.amount.toFixed(2), l.amount.toFixed(2), q.taxCode, (l.amount * GST).toFixed(2), fmtQboDate(i.date, q.dateFormat)]); }));
  const customersCsv = () => { const ids = new Set(invs.map((i) => { const w = L.wo(i.woId); return w?.coOrgId ?? w?.orgId; })); downloadCSV("qbo-customers", ["Name", "Company", "Email", "Phone", "Billing Address", "Account No"],
    s.orgs.filter((o) => ids.has(o.id)).map((o) => [o.name, o.name, o.email, o.phone, o.address, o.accountCode])); };
  return (
    <div className="card p-3 mb-3 flex flex-wrap items-end gap-2">
      <div className="mr-2"><div className="font-semibold">QuickBooks Online</div><div className="text-[12px] text-ink-3">Approved, sent and paid invoices. Import customers first, then invoices. Credit notes are not included.</div></div>
      <Field label="From"><input type="date" className="field !py-1" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
      <Field label="To"><input type="date" className="field !py-1" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      <button className="btn btn-sm" disabled={!invs.length} onClick={customersCsv}><Download size={13} />Customers</button>
      <button className="btn btn-sm" disabled={!invs.length} onClick={invoicesCsv}><Download size={13} />Invoices ({invs.length})</button>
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
        <Field label="Payment terms (days)"><input className="field num" value={q.termsDays ?? 30} onChange={(e) => setQ({ ...q, termsDays: Number(e.target.value) || 30 })} /></Field>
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
