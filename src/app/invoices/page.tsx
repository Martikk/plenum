"use client";
import {RecordSheet} from "@/components/record-sheet";
import { RecordFiles } from "@/components/record-files";
import { AccountIssueBanner } from "@/components/contract-parties";
import { BuildingLink } from "@/components/building-ui";
import { LockMark } from "@/components/period-lock";
import { apiEnabled, storePdf, whenSaved } from "@/lib/api";
import { InvoiceEmail } from "@/components/email";
import { QboExport, QboStatus } from "@/components/qbo";
import { qboStampable } from "@/lib/qbo";
import { useCan } from "@/lib/perms";
import Link from "next/link";
import { useArchive } from "@/lib/archive";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import clsx from "clsx";
import { Receipt, Download, FileDown, CheckCircle2, XCircle, Send, Undo2, UserRoundCog, Plus, Trash2, Copy } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { downloadCSV } from "@/lib/csv";
import { INVOICE_STATUS_FILTERS, invoiceStatusKeys } from "@/lib/search-defs";
import { issuedAmounts, invoiceRounding, invoicePo, economics, fmtDate, invoiceGst, invoiceSubtotal, invoiceTotal, lineAmount, money2, GST, marginThresholdFor, round2, unitCode, ymd } from "@/lib/logic";
import { Chip, Empty, InvoiceStatusBadge, MarginMeter, PageHeader } from "@/components/ui";
import type { Invoice, InvoiceLine, InvoiceStatus } from "@/lib/types";
import { ClassicCard, ClassicSearch, CRow, LayoutSwitch, RO, useLayout, type Layout } from "@/components/classic";

const FILTERS: (InvoiceStatus | "queue" | "all")[] = ["queue", "Draft", "Review Reqd", "Changes Reqd", "PO Requested", "Approved", "Sent", "Paid", "Cancelled", "all"];

/** "Lines with GL codes" (GPP Export - Invoice, M-716): one row per line of sent and paid invoices in a date range, with the
 *  GL account, contract, business-unit code, progress flag, PO, quantity/price and the invoice total. */
function GlExport() {
  const s = useStore(); const L = useLookups();
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");
  const run = () => {
    const gl = s.settings.glCodes ?? {};
    const invs = s.invoices.filter((i) => (i.status === "Sent" || i.status === "Paid") && (!from || i.date.slice(0, 10) >= from) && (!to || i.date.slice(0, 10) <= to)).sort((a, b) => a.id - b.id);
    downloadCSV("invoice-lines-gl", ["Invoice", "Date", "Status", "Customer account", "Customer", "Line kind", "GL account", "Description", "Amount", "GST", "Qty", "Unit price", "WO", "Contract", "BU code", "Progress bill", "PO", "Invoice total"],
      invs.flatMap((i) => { const w = L.wo(i.woId); const o = L.org(w?.orgId); const c = L.contract(w?.contractId); const tot = invoiceTotal(i).toFixed(2);
        return i.lines.map((l) => [i.id, i.date, i.status, o?.accountCode, o?.name, l.kind, gl[l.kind] ?? "", l.description, l.amount.toFixed(2), (l.noGst ? 0 : round2(l.amount * GST)).toFixed(2),
          l.qty ?? 1, (l.rate ?? l.amount).toFixed(2), i.woId, c?.id ?? "", unitCode(s.settings.unitProfiles, c?.businessUnit), i.progress ? "Yes" : "No", invoicePo(i, w) ?? "", tot]); }));
  };
  return (
    <span className="inline-flex items-center gap-1.5" role="group" aria-label="Invoice lines export">
      <input type="date" className="field !h-8 !w-auto" aria-label="Lines from" value={from} onChange={(e) => setFrom(e.target.value)} />
      <input type="date" className="field !h-8 !w-auto" aria-label="Lines to" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
      <button className="btn btn-sm" onClick={run}><Download size={13} />Lines with GL codes (sent & paid)</button>
    </span>);
}

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-2 items-start">
      {ok ? <CheckCircle2 size={16} style={{ color: "var(--ok)" }} className="mt-0.5 shrink-0" /> : <XCircle size={16} style={{ color: "var(--danger)" }} className="mt-0.5 shrink-0" />}
      <span className={clsx(!ok && "font-medium")}>{children}</span>
    </li>
  );
}

/** M-499: GPP's "Create PDF" — the invoice as it stands now, kept in the invoice's files. */
function StorePdf({ inv, small, onDone }: { inv: Invoice; small?: boolean; onDone?: () => void }) {
  const can = useCan(); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  if (!apiEnabled || !can("invoices.edit")) return null;
  return (<>
    <button className={`btn ${small ? "btn-sm" : "btn-ghost btn-sm"}`} disabled={busy} onClick={async () => {
      setBusy(true); setMsg("");
      try { await new Promise<void>((ok) => whenSaved(ok)); const r = await storePdf("invoice", inv.id); setMsg(`Saved ${r.name}`); onDone?.(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
    }}><FileDown size={small ? 14 : 13} />{busy ? "Saving…" : "Save PDF to files"}</button>
    {msg && <span role="status" className="text-[12px] text-ink-3">{msg}</span>}
  </>);
}

function Review({ inv }: { inv: Invoice }) {
  const s = useStore(); const [filesKey, setFilesKey] = useState(0);
  const L = useLookups();
  const w = L.wo(inv.woId);
  const c = L.contract(w?.contractId);
  const b = L.building(w?.buildingId);
  const can = useCan();
  const [note, setNote] = useState("");
  const [emailing, setEmailing] = useState(false);
  if (!w || !c || !b) return <div className="card p-4" role="status">
    <strong>Invoice #{inv.id} · Review unavailable</strong>
    <p>The linked {!w ? "work order" : !c ? "contract" : "building"} is missing or outside your access.</p>
    <Link className="text-primary" href={`/work-orders/view?id=${inv.woId}`}>Check WO #{inv.woId} →</Link>
  </div>;

  const e = economics(w, c, s.people, s.invoices);
  // Approve, then email the customer: the invoice becomes Sent only once the email has really gone out.
  const approveAndEmail = () => { if (inv.status !== "Approved") { if (!checksOk()) return; s.setInvoiceStatus(inv.id, "Approved", note || undefined); } setEmailing(true); };
  const approveOnly = () => { if (checksOk()) s.setInvoiceStatus(inv.id, "Approved", note || undefined); };
  const cancelInvoice = () => { if (window.confirm(`Cancel invoice ${inv.id}? It stays on record as Cancelled and can't be sent.`)) s.setInvoiceStatus(inv.id, "Cancelled", note || inv.reviewNote); };
  const locked = !!s.settings.booksClosedThrough && inv.date.slice(0,10) <= s.settings.booksClosedThrough;
  const canEdit = can("invoices.edit") && !locked;
  const canApprove = can("invoices.edit") && can("invoices.approve");
  const canCredit = can("invoices.edit") && can("invoices.credit");
  const sub = invoiceSubtotal(inv);
  const thisMargin = sub > 0 ? (sub - e.actual.totalCostPst) / sub : null;
  const editable = canEdit && (!inv.qboExportedAt || !!inv.qboReexport) && ["Draft", "Review Reqd", "Changes Reqd"].includes(inv.status);
  const setLine = (i: number, patch: Partial<InvoiceLine>) => s.updateInvoice(inv.id, { lines: inv.lines.map((l, j) => (j === i ? clean({ ...l, ...patch }) : l)) });
  // Quantity × rate: once both are set the amount follows them; typing an amount yourself drops them (T-26).
  const clean = (l: InvoiceLine): InvoiceLine => { const { qty, rate, noGst, ...rest } = l; const qr = qty != null && rate != null && isFinite(qty) && isFinite(rate);
    return { ...rest, ...(qty != null ? { qty } : {}), ...(rate != null ? { rate } : {}), ...(qr ? { amount: lineAmount(qty, rate) } : {}), ...(noGst ? { noGst } : {}) }; };
  const num = (v: string) => (v.trim() === "" ? undefined : Number(v));

  const checks = inv.credit ? [
    { ok: sub <= 0, t: sub <= 0 ? `Credit total ${money2(sub)}` : "A credit note must total zero or less" },
    { ok: !!inv.creditFor, t: inv.creditFor ? `Against invoice ${inv.creditFor}` : "Not linked to an invoice" },
  ] : [
    { ok: !c.poRequired || !!invoicePo(inv, w), t: c.poRequired ? (invoicePo(inv, w) ? `PO ${invoicePo(inv, w)} present` : "PO required by contract — missing") : "PO not required" },
    { ok: !!w.workPerformed?.trim(), t: w.workPerformed?.trim() ? "Work performed is written" : "Work performed is empty" },
    { ok: e.actual.missingCost === 0, t: e.actual.missingCost === 0 ? "All material costs entered" : `${e.actual.missingCost} material line(s) without cost` },
    { ok: sub > 0, t: sub > 0 ? "Invoice has a non-zero amount" : "Invoice amount is $0" },
    { ok: (thisMargin ?? 0) >= marginThresholdFor(c.type), t: `GP on this invoice ${(thisMargin == null ? 0 : thisMargin * 100).toFixed(1)}% (threshold ${Math.round(marginThresholdFor(c.type) * 100)}%${c.type === "Installation" && marginThresholdFor(c.type) !== marginThresholdFor() ? " for installations" : ""})` },
  ];
  const failing = checks.filter((x) => !x.ok).length;
  // Approving with failing checks asks first, listing them (T-49).
  function checksOk() {
    const bad = checks.filter((x) => !x.ok);
    return !bad.length || window.confirm(`${bad.length} pre-send check${bad.length > 1 ? "s are" : " is"} failing:\n\n${bad.map((x) => `• ${x.t}`).join("\n")}\n\nApprove anyway?`);
  }

  return (
    <div className="card overflow-hidden min-w-0">
      <div role="status" className="px-4 py-3 text-sm bg-primary-soft border-b border-line">
        {locked ? "Closed period. Only payment records can change." :
          !canEdit ? "View only. An invoice editor can make changes." :
          inv.status === "PO Requested" ? "Enter the customer PO below, then return this invoice to review." :
          inv.status === "Changes Reqd" ? "Review the note, update the invoice and resubmit it." :
          inv.status === "Approved" ? "Approved. Confirm delivery before marking this invoice sent." :
          inv.status === "Sent" ? (canApprove ? "Confirm payment against the bank record before marking paid." : "An invoice approver can record payment.") :
          ["Paid","Cancelled"].includes(inv.status) ? inv.status :
          failing ? `${failing} checks need attention before approval.` :
          canApprove ? "Checks passed. Review the lines before approval." : "Checks passed. An invoice approver must authorize delivery."}
        {canEdit && inv.qboExportedAt && !inv.qboReexport && <p>Prepare a QuickBooks re-export before editing lines.</p>}
        {!inv.credit && !w.workPerformed?.trim() && <Link className="block text-primary underline" href={`/work-orders/view?id=${w.id}`}>Review work performed →</Link>}
        {!inv.credit && e.actual.missingCost > 0 && <Link className="block text-primary underline" href={`/work-orders/view?id=${w.id}&tab=materials`}>Check missing material costs →</Link>}
      </div>
      <div className="p-4 border-b border-line flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2"><span className="num text-ink-3">{inv.credit ? "Credit note" : "Invoice"}</span><span className="num font-semibold text-[18px]">{inv.id}</span><InvoiceStatusBadge s={inv.status} />{inv.creditFor && <span className="text-[12.5px] text-ink-3">against <a className="text-primary num" href={`/invoices?open=${inv.creditFor}`}>{inv.creditFor}</a></span>}</div>
          <div className="text-ink-2 mt-0.5"><Link href={`/work-orders/view?id=${w.id}`} className="text-primary num">WO #{w.id}</Link> · <BuildingLink id={b.id} /> · {L.org(w.orgId)?.name}{w.coOrgId && <> c/o {L.org(w.coOrgId)?.name}</>}</div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]"><InvoiceDate inv={inv} /></div>
          {can("office.records")&&s.projects.filter(p=>p.woIds.includes(w.id)).map(p=><Link key={p.id} className="block text-primary mt-2" href={"/projects?id="+p.id+"&view=Financials"}>Project finances · {p.name} →</Link>)}
          {inv.status === "Paid" && !inv.credit && !inv.settlement && canApprove && <Link className="block mt-2 text-primary underline" href="/reconcile">Paid · Match to bank statement</Link>}
          {inv.settlement&&<p className="mt-2 text-ink-2">Matched payment · {money2(inv.settlement.cents / 100)} · {inv.settlement.date} · {inv.settlement.reference}</p>}
          <div className="mt-2 empty:hidden"><QboStatus inv={inv} /></div>
          {c.accountIssue && <div className="mt-2"><AccountIssueBanner c={c} /></div>}
          {c.invoiceProcedure && <div role="note" aria-label="Invoice procedure" className="mt-2 rounded-md p-2 bg-sunken text-[13px] whitespace-pre-wrap"><span className="label block">Invoice procedure (contract)</span>{c.invoiceProcedure}</div>}
        </div>
        <div className="text-right">
          <div className="num text-[22px] font-semibold">{money2(invoiceTotal(inv))}</div>
          <div className="flex flex-wrap items-center justify-end gap-1"><Link href={`/print?doc=invoice&id=${inv.id}`} className="text-[12.5px] text-primary inline-flex items-center gap-1"><FileDown size={13} />PDF</Link><StorePdf inv={inv} onDone={() => setFilesKey((k) => k + 1)} /></div>
          <div className="text-[12px] text-ink-3 num">{money2(sub)} + GST {money2(invoiceGst(inv))}</div>
          {issuedAmounts(inv) && <p className="text-xs text-ink-2 mt-1">Original invoice totals · CAD
            {invoiceRounding(inv) !== 0 && <span className="block">Subtotal rounding {money2(invoiceRounding(inv))}</span>}
          </p>}
        </div>
      </div>

      <div className="grid lg:grid-cols-[1fr_300px]">
        <div className="p-4 space-y-4 min-w-0">
          <div>
            <div className="label mb-1">Work performed (goes to customer)</div>
            <p className={clsx("rounded-md p-3 bg-sunken", !w.workPerformed && "text-ink-3 italic")}>{w.workPerformed || "Not filled in by tech"}</p>
          </div>
          <div>
            <div className="label mb-1">Customer request</div>
            <p className={clsx("rounded-md p-3 bg-sunken whitespace-pre-wrap", !w.customerRequest && "text-ink-3 italic")}>{w.customerRequest || "None"}</p>
          </div>
          {editable ? <label className="block"><span className="label mb-1 block">Note printed on the invoice</span>
            <textarea className="field" rows={2} maxLength={1000} aria-label="Note printed on the invoice" value={inv.note ?? ""} onChange={(ev) => s.updateInvoice(inv.id, { note: ev.target.value || undefined })} /></label>
            : inv.note ? <div><div className="label mb-1">Note printed on the invoice</div><p className="whitespace-pre-wrap">{inv.note}</p></div> : null}
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Invoice lines"><table className="tbl border border-line rounded-lg">
            <thead><tr><th>Line</th><th>Description</th><th className="text-right">Qty</th><th className="text-right">Rate</th><th className="text-right">Amount</th><th>GST</th><th></th></tr></thead>
            <tbody>
              {inv.lines.map((l, i) => (
                <tr key={i}>
                  <td className="whitespace-nowrap">{editable ? (
                    <select className="field !py-1" aria-label={`Line ${i + 1} item`} value={l.kind} onChange={(ev) => setLine(i, { kind: ev.target.value as InvoiceLine["kind"] })}>
                      {["Labour", "Parts", "Per Agreement", "Retainer", "Truck Charge", "Work Noted Above", "Progress", "Holdback", "Less previous billing", "Holdback release"].map((k) => <option key={k}>{k}</option>)}</select>) : l.kind}</td>
                  <td>{editable ? <input className="field !py-1" aria-label={`Line ${i + 1} description`} value={l.description} onChange={(ev) => setLine(i, { description: ev.target.value })} /> : l.description}</td>
                  <td className="text-right">{editable ? <input type="number" step="any" className="field !py-1 !w-20 text-right num" aria-label={`Line ${i + 1} quantity`} value={l.qty ?? ""} onChange={(ev) => setLine(i, { qty: num(ev.target.value) })} /> : <span className="num">{l.qty ?? ""}</span>}</td>
                  <td className="text-right">{editable ? <input type="number" step="any" className="field !py-1 !w-24 text-right num" aria-label={`Line ${i + 1} rate`} value={l.rate ?? ""} onChange={(ev) => setLine(i, { rate: num(ev.target.value) })} /> : <span className="num">{l.rate != null ? money2(l.rate) : ""}</span>}</td>
                  <td className="text-right">{editable ? <input type="number" className="field !py-1 !w-28 text-right num" aria-label={`Line ${i + 1} amount`} value={l.amount} readOnly={l.qty != null && l.rate != null} title={l.qty != null && l.rate != null ? "Quantity × rate" : undefined} onChange={(ev) => setLine(i, { amount: Number(ev.target.value) })} /> : <span className="num">{money2(l.amount)}</span>}</td>
                  <td className="text-center">{editable ? <input type="checkbox" aria-label={`Line ${i + 1} GST`} checked={!l.noGst} onChange={(ev) => setLine(i, { noGst: !ev.target.checked })} /> : <span className="text-[12.5px]">{l.noGst ? "No" : "Yes"}</span>}</td>
                  <td>{editable && <button className="btn btn-ghost btn-sm" aria-label="Remove line" onClick={() => s.updateInvoice(inv.id, { lines: inv.lines.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {editable && <button className="btn btn-sm" onClick={() => s.updateInvoice(inv.id, { lines: [...inv.lines, { kind: "Labour", description: "", amount: 0 }] })}><Plus size={14} />Line</button>}

          <div className="grid sm:grid-cols-4 gap-px bg-line rounded-lg overflow-hidden border border-line">
            {[["Hours worked", `${e.actual.hours.toFixed(1)} h`], ["Labour cost", money2(e.actual.labourCost)], ["Materials +PST", money2(e.actual.matCostPst)], ["Quoted sell", e.quote.sell ? money2(e.quote.sell) : "—"]].map(([k, v]) => (
              <div key={k} className="bg-surface p-3"><div className="label">{k}</div><div className="num font-semibold mt-0.5">{v}</div></div>
            ))}
          </div>
        </div>

        <aside className="p-4 border-t lg:border-t-0 lg:border-l border-line bg-sunken/30 space-y-4">
          <div>
            <div className="font-semibold mb-2">Pre-send checks</div>
            <ul className="space-y-1.5 text-[13px]">{checks.map((x) => <Check key={x.t} ok={x.ok}>{x.t}</Check>)}</ul>
          </div>
          <div><div className="label mb-1">Margin on this invoice</div><MarginMeter margin={thisMargin} type={c.type} /></div>
          {!inv.credit && !w.invoiceOnly && <label className="block text-[13px]"><span className="label">Detail on the PDF</span><select className="field" aria-label="Detail on the PDF" value={inv.detail ?? ""} disabled={!canEdit} onChange={(ev) => s.updateInvoice(inv.id, { detail: (ev.target.value || undefined) as Invoice["detail"] })}>
            <option value="">Contract default ({c.invoiceDetail ? [!c.invoiceNoLabourDetail && "labour", !c.invoiceNoMaterialDetail && "materials"].filter(Boolean).join(" & ") || "none" : "none"})</option><option value="none">None</option><option value="labour">Labour only</option><option value="materials">Materials only</option><option value="both">Labour &amp; materials</option></select></label>}
          {!inv.credit && <label className="block text-[13px]"><span className="label">PO # on this invoice</span><input className="field font-mono" aria-label="Invoice PO #" maxLength={60} placeholder={w.po ? `Work order PO: ${w.po}` : "Same as the work order"} value={inv.po ?? ""} disabled={!canEdit} onChange={(ev) => s.updateInvoice(inv.id, { po: ev.target.value || undefined })} /></label>}
          {!inv.credit && <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={!!inv.paidByCard} disabled={!can("invoices.edit")} onChange={(ev) => s.updateInvoice(inv.id, { paidByCard: ev.target.checked || undefined, cardPaidOn: ev.target.checked ? inv.cardPaidOn ?? ymd(new Date()) : undefined })} />Paid by credit card
            {inv.paidByCard && <input type="date" className="field !h-8 !w-auto" aria-label="Card payment date" value={inv.cardPaidOn ?? ""} disabled={!can("invoices.edit")} onChange={(ev) => s.updateInvoice(inv.id, { cardPaidOn: ev.target.value || undefined })} />}</label>}
          {inv.reviewNote && <div className="text-[13px] rounded-md p-2 border" style={{ background: "var(--warn-bg)", borderColor: "var(--warn-border)", color: "var(--warn)" }}>Note: {inv.reviewNote}</div>}

          {canEdit && (inv.status === "Draft" || inv.status === "Changes Reqd") && <button className={clsx("btn w-full justify-center", !canApprove && "btn-primary")} onClick={() => s.setInvoiceStatus(inv.id, "Review Reqd", note || undefined)}>{inv.status === "Changes Reqd" ? "Resubmit for review" : "Submit for review"}</button>}
          {canEdit && (inv.status === "Review Reqd" || inv.status === "Changes Reqd" || (inv.status === "Draft" && canApprove)) && (
            <div className="space-y-2">
              <textarea className="field" aria-label="Review note" placeholder="Internal review note" value={note} onChange={(ev) => setNote(ev.target.value)} />
              {canApprove ? (<>
                {apiEnabled && <button className="btn btn-primary w-full justify-center" onClick={approveAndEmail}>
                  <Send size={15} />Approve &amp; email customer{failing ? ` (${failing} check${failing > 1 ? "s" : ""} failing)` : ""}
                </button>}
                <button className={clsx("btn w-full justify-center", !apiEnabled && "btn-primary")} onClick={approveOnly}>
                  <CheckCircle2 size={15} />{apiEnabled ? "Approve only" : "Approve"}{!apiEnabled && failing ? ` (${failing} check${failing > 1 ? "s" : ""} failing)` : ""}
                </button>
              </>) : <p className="text-[12.5px] text-ink-3">An invoice approver must approve and send.</p>}
              {inv.status !== "Draft" && <div className="grid grid-cols-2 gap-2">
                <button className="btn justify-center" onClick={() => s.setInvoiceStatus(inv.id, "Changes Reqd", note || "Changes requested")}><Undo2 size={15} />Changes</button>
                <button className="btn justify-center" onClick={() => s.setInvoiceStatus(inv.id, "Review Reqd", `Escalated to CEO${note ? `: ${note}` : ""}`)}><UserRoundCog size={15} />Flag for CEO</button>
              </div>}
              {c.poRequired && !invoicePo(inv, w) && <button className="btn w-full justify-center" onClick={() => s.setInvoiceStatus(inv.id, "PO Requested", "PO requested from customer")}>Mark PO requested</button>}
            </div>
          )}
          {canEdit && inv.status === "Approved" && canApprove && (
            <div className="space-y-2">
              <p className="text-[12.5px] text-ink-2">Approved — not sent to the customer yet.</p>
              {apiEnabled && <button className="btn btn-primary w-full justify-center" onClick={approveAndEmail}><Send size={15} />Email to customer</button>}
              <button className="btn w-full justify-center" onClick={() => s.setInvoiceStatus(inv.id, "Sent", "Sent outside Drevark")}>Mark as sent (sent another way)</button>
            </div>
          )}
          {canEdit && canApprove && !inv.credit && ["Draft", "Review Reqd", "Changes Reqd", "PO Requested", "Approved"].includes(inv.status) && (
            <button className="btn btn-ghost w-full justify-center" style={{ color: "var(--danger)" }} onClick={cancelInvoice}><XCircle size={15} />Cancel invoice</button>
          )}
          {emailing && <InvoiceEmail w={w} invoiceId={inv.id} onClose={() => setEmailing(false)} onSent={() => s.setInvoiceStatus(inv.id, "Sent")} />}
          {canApprove && inv.status === "Sent" && <button className="btn w-full justify-center" onClick={() => s.setInvoiceStatus(inv.id, "Paid")}>{inv.credit ? "Mark applied" : "Mark paid"}</button>}
          {!inv.credit && (inv.status === "Sent" || inv.status === "Paid") && canCredit && (
            <button className="btn w-full justify-center" onClick={() => { const id = s.createCredit(inv.id); whenSaved(() => { window.location.href = `/invoices?open=${id}`; }); }}>Raise credit note</button>
          )}
          {can("invoices.edit") && <button className="btn w-full justify-center" onClick={() => { const id = s.copyInvoice(inv.id); whenSaved(() => { window.location.href = `/invoices?open=${id}`; }); }}><Copy size={14} />Copy To New</button>}
          {s.invoices.filter((x) => x.creditFor === inv.id).map((c) => <p key={c.id} className="text-[12.5px] text-ink-2">Credit note <a className="text-primary num" href={`/invoices?open=${c.id}`}>{c.id}</a> · {c.status}</p>)}
          {canEdit && inv.status === "PO Requested" && <button disabled={c.poRequired && !invoicePo(inv,w)} className="btn w-full justify-center" onClick={() => s.setInvoiceStatus(inv.id, "Review Reqd")}>PO received → back to review</button>}
        </aside>
      </div>
      <div className="mt-4"><RecordFiles key={filesKey} kind="invoice" id={inv.id} title="Invoice files & notes" /></div>
    </div>
  );
}

function InvoicesInner({ initial }: { initial?: InvoiceStatus }) {
  const s = useStore();
  const L = useLookups();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  const [f, setF] = useState<(typeof FILTERS)[number]>(initial ?? "queue");
  const [sel, setSel] = useState<number | null>(()=>Number(params.get("open")) || null);
  const [coOnly, setCoOnly] = useState(false); const [notQbo, setNotQbo] = useState(false); const [card, setCard] = useState(false);
  useEffect(() => { const o = params.get("open"); if (o) { setSel(Number(o)); setF("all"); } }, [params]);

  const inQueue = (i: Invoice) => ["Draft", "Review Reqd", "Changes Reqd", "PO Requested", "Approved"].includes(i.status);
  const terms = query.trim().toLowerCase().replace(/#/g, "").split(/\s+/);
  const list = s.invoices.filter(i => {
    if (!query.trim()) return true;
    const w = L.wo(i.woId), b = L.building(w?.buildingId);
    const hay = [i.id, "WO", i.woId, b?.name, b?.address, L.org(w?.orgId)?.name, L.org(w?.coOrgId)?.name, invoicePo(i,w)].join(" ").toLowerCase();
    return terms.every(t => hay.includes(t));
  }).filter((i) => (f === "all" ? true : f === "queue" ? inQueue(i) : i.status === f) && (!coOnly || !!L.wo(i.woId)?.coOrgId) && (!card || !!i.paidByCard) && (!notQbo || (qboStampable(i) && !L.contract(L.wo(i.woId)?.contractId)?.internal && (!i.qboExportedAt || !!i.qboReexport)))).sort((a, b) => b.id - a.id);
  // Keep an active review open when its status changes, including during email composition.
  // An explicit change of filter always releases the previous selection.
  const current = sel ? s.invoices.find((i) => i.id === sel) : list[0];
  const firstId = list[0]?.id;
  useEffect(() => {
    if (sel == null && firstId) setSel(firstId);
  }, [sel, firstId]);
  const outside = current && !list.some(i => i.id === current.id);

  return (
    <div>
      <PageHeader title="Invoices" sub="Find the work order, verify charges and resolve exceptions before approval." actions={<button className="btn" onClick={() => downloadCSV("invoices", ["Invoice", "Status", "Date", "WO", "Building", "Organization", "PO", "Progress", "Subtotal", "GST", "Total"],
        list.map((i) => { const w = L.wo(i.woId); const sub = invoiceSubtotal(i); return [i.id, i.status, i.date, i.woId, L.building(w?.buildingId)?.name, L.org(w?.orgId)?.name, invoicePo(i,w), i.progress ? "yes" : "", sub.toFixed(2), invoiceGst(i).toFixed(2), invoiceTotal(i).toFixed(2)]; }))}><Download size={15} />CSV</button>} />
      <div className="flex flex-wrap justify-end gap-2 -mt-2 mb-2"><QboExport collapsible /><GlExport /></div>
      <input className="field mb-3" type="search" aria-label="Search invoices in current filter" placeholder="Filter by invoice, WO, customer, site or PO" value={query} onChange={e=>{setQuery(e.target.value); setSel(null)}}/>
      <div className="flex flex-wrap gap-2 mb-3">
        {FILTERS.map((k) => <Chip key={k} active={f === k} onClick={() => {setSel(null);setF(k)}} count={s.invoices.filter((i) => (k === "all" ? true : k === "queue" ? inQueue(i) : i.status === k)).length}>{k === "queue" ? "Before sending" : k === "all" ? "All" : k}</Chip>)}
        <label className="inline-flex items-center gap-1.5 text-[13px] ml-auto"><input type="checkbox" checked={coOnly} onChange={(e) => {setSel(null);setCoOnly(e.target.checked)}} />Billed c/o only</label>
        <label className="inline-flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={card} onChange={(e) => {setSel(null);setCard(e.target.checked)}} />Paid by card</label>
        <label className="inline-flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={notQbo} onChange={(e) => { setSel(null); setNotQbo(e.target.checked); if (e.target.checked) setF("all"); }} />Not yet in QuickBooks</label>
      </div>
      <RecordSheet kind="invoice" records={list.filter(i=>i.status==="Draft"&&!i.qboExportedAt)}/>
      <div className="grid xl:grid-cols-[380px_minmax(0,1fr)] gap-4 items-start">
        <div className="card overflow-y-auto max-h-[36vh] xl:max-h-[70vh]" key={f+query}>
          {list.length === 0 ? <Empty>{query.trim() ? "No matches in this filter." : f === "all" ? "No invoices yet." : f === "queue" ? "The review queue is empty." : `No invoices in ${f}.`}{(query || coOnly || card || notQbo || f !== "all") && <div className="mt-3"><button className="btn btn-sm" onClick={() => { setSel(null); setQuery(""); setF("all"); setCoOnly(false); setCard(false); setNotQbo(false); }}>Clear filters</button></div>}</Empty> : list.map((i) => {
            const w = L.wo(i.woId); const b = L.building(w?.buildingId);
            return (
              <button key={i.id} onClick={() => setSel(i.id)}
                className={clsx("w-full text-left px-4 py-3 border-b border-line last:border-0 flex gap-3 items-start", current?.id === i.id ? "bg-primary-soft" : "hover:bg-sunken/60")}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="num font-semibold">{i.id}</span><InvoiceStatusBadge s={i.status} size="sm" />{i.progress && <span className="text-[11px] text-ink-3">progress</span>}{i.credit && <span className="text-[11px] font-medium" style={{ color: "var(--s-incomplete)" }}>credit</span>}</div>
                  <div className="truncate text-ink-2 mt-0.5">{b?.name} · WO {i.woId}</div>
                </div>
                <div className="text-right"><div className="num font-semibold" title="Total including GST">{money2(invoiceTotal(i))}</div><div className="num text-[12px] text-ink-3">{fmtDate(i.date)} <LockMark date={i.date} /></div></div>
              </button>
            );
          })}
        </div>
        <div className="min-w-0">
          {outside && <div role="status" className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            Invoice #{current.id} is now outside this filter.
            <button className="btn btn-sm" onClick={() => setSel(null)}>Back to results</button>
          </div>}
          {current ? <Review key={current.id} inv={current} /> : <div className="card"><Empty>Select an invoice.</Empty></div>}
        </div>
      </div>
    </div>
  );
}

function Switcher() {
  const [layout, setLayout] = useLayout();
  const query = useSearchParams();
  const requested = query.get("open");
  const initial = query.get("review") === "1" ? "Review Reqd" : query.get("status") === "Sent" ? "Sent" : undefined;
  const open = Number(requested);
  const found = useStore(s => !requested || s.invoices.some(i => i.id === open));
  const valid = Number.isSafeInteger(open) && open > 0 && open <= 2147483647;
  const archive = useArchive(!found && valid ? {invoiceId:open} : null);
  if (requested !== null && !valid) return <Empty>Invalid invoice number. <Link href="/invoices">All invoices</Link></Empty>;
  if (!found) return <Empty>{archive.loading ? "Checking the invoice archive…" : archive.error || ("Invoice #" + open + " unavailable.")} <Link href="/invoices">All invoices</Link></Empty>;
  if (layout === "classic") return open ? <ClassicInvoiceCard key={open} id={open} setLayout={setLayout} /> : <ClassicInvoiceSearch key={initial} initial={initial} setLayout={setLayout} />;
  return <><LayoutSwitch layout={layout} setLayout={setLayout} className="float-right ml-3" /><InvoicesInner key={open || initial} initial={initial} /></>;
}
export default function Invoices() {
  return <Suspense><Switcher /></Suspense>;
}

/* ---------- Classic (GamePlanPro) layout: invoice search and invoice card ---------- */
function ClassicInvoiceSearch({ setLayout, initial }: { initial?: InvoiceStatus; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups();
  const wo = (i: Invoice) => L.wo(i.woId); const con = (i: Invoice) => L.contract(wo(i)?.contractId); const org = (i: Invoice) => L.org(wo(i)?.orgId);
  return <ClassicSearch initial={initial ? { Status: initial } : undefined} title="Invoices" setLayout={setLayout} rows={[...s.invoices].sort((a, b) => b.id - a.id)} rowKey={(i) => i.id} href={(i) => `/invoices?open=${i.id}`}
    extra={<div className="pt-2"><QboExport /></div>}
    match={{ Status: (i, v) => invoiceStatusKeys(i, con(i), wo(i)).includes(v) }}
    fields={[
      { label: "Invoice ID", kind: "text", get: (i) => String(i.id) },
      { label: "Invoice/Credit", kind: "select", get: (i) => (i.credit ? "Credit" : "Invoice"), options: ["Invoice", "Credit"] },
      { label: "Business Unit", kind: "select", get: (i) => con(i)?.businessUnit },
      { label: "Contract Type", kind: "select", get: (i) => con(i)?.type, options: ["Service", "Maintenance", "Installation"] },
      { label: "Client", kind: "text", get: (i) => org(i)?.name },
      { label: "WO ID", kind: "text", get: (i) => String(i.woId) },
      { label: "PO #", kind: "text", get: (i) => invoicePo(i, wo(i)) },
      { label: "Building", kind: "text", get: (i) => L.building(wo(i)?.buildingId)?.name },
      { label: "Location", kind: "text", get: (i) => { const b = L.building(wo(i)?.buildingId); return b ? `${b.address} ${b.city}` : undefined; }, placeholder: "Address or city" },
      { label: "Sales Rep", kind: "select", get: (i) => L.person(con(i)?.salesRepId)?.name },
      { label: "C/O Org", kind: "select", get: (i) => L.org(wo(i)?.coOrgId)?.name },
      { label: "Parent Org", kind: "select", get: (i) => L.org(org(i)?.parentId)?.name },
      { label: "Accnt Code", kind: "text", get: (i) => org(i)?.accountCode },
      { label: "Status", kind: "select", get: (i) => i.status, options: [...INVOICE_STATUS_FILTERS] },
      { label: "Paid by card", kind: "select", get: (i) => (i.paidByCard ? "Yes" : "No"), options: ["Yes", "No"] },
    ]}
    cols={[
      { h: "Invoice #", c: (i) => <Link className="num text-primary font-medium" href={`/invoices?open=${i.id}`}>{i.id}</Link> },
      { h: "Business Unit", c: (i) => con(i)?.businessUnit },
      { h: "Client", c: (i) => org(i)?.name },
      { h: "Accnt Code", c: (i) => <span className="font-mono text-[12.5px]">{org(i)?.accountCode}</span> },
      { h: "Parent", c: (i) => L.org(org(i)?.parentId)?.name },
      { h: "C/O", c: (i) => L.org(wo(i)?.coOrgId)?.name },
      { h: "Contract Type", c: (i) => con(i)?.type },
      { h: "WO", c: (i) => <Link className="num text-primary" href={`/work-orders/view?id=${i.woId}`}>{i.woId}</Link> },
      { h: "Building/Location", c: (i) => L.building(wo(i)?.buildingId)?.name },
      { h: "PO #", c: (i) => invoicePo(i, wo(i)) },
      { h: "Date", c: (i) => <span className="num">{fmtDate(i.date)}</span> },
      { h: "Sub Amount", right: true, c: (i) => money2(invoiceSubtotal(i)), total: (i) => invoiceSubtotal(i) },
      { h: "GST", right: true, c: (i) => money2(invoiceGst(i)), total: (i) => invoiceGst(i) },
      { h: "Incl GST", right: true, c: (i) => money2(invoiceTotal(i)), total: (i) => invoiceTotal(i) },
      { h: "Status", c: (i) => <InvoiceStatusBadge s={i.status} size="sm" /> },
    ]} />;
}

function ClassicInvoiceCard({ id, setLayout }: { id: number; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups(); const can = useCan();
  const inv = s.invoices.find((i) => i.id === id);
  if (!inv) return <Empty>Invoice not found. <Link className="text-primary" href="/invoices">All invoices</Link></Empty>;
  const w = L.wo(inv.woId); const c = L.contract(w?.contractId); const o = L.org(w?.orgId); const b = L.building(w?.buildingId);
  const sub = invoiceSubtotal(inv);
  const caller = w?.caller;
  return <ClassicCard icon={Receipt} id={inv.id} title={`${inv.credit ? "Credit" : "Invoice"} ● ${o?.name ?? ""} - ${inv.id}`} sub={b ? `[${b.address} ${b.city} ${b.name}]` : undefined}
    back={{ href: "/invoices", label: "Invoices" }} sections="Invoice sections" setLayout={setLayout}
    initial={["Draft", "Review Reqd", "Changes Reqd"].includes(inv.status) ? "review" : undefined}
    badges={<><InvoiceStatusBadge s={inv.status} />{inv.progress && <span className="text-[12px] text-ink-3">progress billing</span>}<LockMark date={inv.date} /></>}
    actions={<><Link className="btn btn-sm" href={`/print?doc=invoice&id=${inv.id}`}><FileDown size={14} />PDF</Link><StorePdf inv={inv} small />
      {can("invoices.edit") && <button className="btn btn-sm" onClick={() => { const nid = s.copyInvoice(inv.id); whenSaved(() => { window.location.href = `/invoices?open=${nid}`; }); }}><Copy size={14} />Copy To New</button>}</>}
    tabs={[
      { key: "main", label: "Main", render: () => (
        <div className="space-y-0.5">
          <CRow label="Invoice/Credit"><RO>{inv.credit ? `Credit${inv.creditFor ? ` against #${inv.creditFor}` : ""}` : "Invoice"}</RO></CRow>
          <CRow label="Status"><RO>{inv.status}</RO></CRow>
          <CRow label="Work Order" href={`/work-orders/view?id=${inv.woId}`}><RO>{inv.woId} {w?.name}</RO></CRow>
          <CRow label="Contract" href={c ? `/contracts/view?id=${c.id}` : undefined}><RO>{c ? `${c.type}-${c.serviceType}` : ""}</RO></CRow>
          <CRow label="Customer" href={o ? `/orgs?id=${o.id}` : undefined}><RO>{o?.name}</RO></CRow>
          <CRow label="Customer Acct Code"><RO>{o?.accountCode}</RO></CRow>
          <CRow label="Business Unit"><RO>{c?.businessUnit}</RO></CRow>
          <CRow label="Caller"><RO>{caller}</RO></CRow>
          <CRow label="PO #"><input className="field font-mono" aria-label="Invoice PO #" maxLength={60} placeholder={w?.po ? `WO: ${w.po}` : ""} value={inv.po ?? ""} disabled={!can("invoices.edit")} onChange={(ev) => s.updateInvoice(inv.id, { po: ev.target.value || undefined })} /></CRow>
          <CRow label="Invoice Date"><InvoiceDate inv={inv} classic /></CRow>
          <CRow label="Customer Request" wide><RO>{w?.customerRequest}</RO></CRow>
          <CRow label="Buildings" href={b ? `/buildings?id=${b.id}` : undefined}><RO>{b?.name}</RO></CRow>
          <CRow label="Sub Amount"><RO><span className="num">{money2(sub)}</span></RO></CRow>
          <CRow label={`GST @ ${round2(GST * 100)}%`}><RO><span className="num">{money2(invoiceGst(inv))}</span></RO></CRow>
          <CRow label="Amount Due"><RO><span className="num font-semibold">{money2(invoiceTotal(inv))}</span></RO></CRow>
          <CRow label="Paid by card"><RO>{inv.paidByCard ? `Yes${inv.cardPaidOn ? ` · ${fmtDate(inv.cardPaidOn + "T12:00")}` : ""}` : "No"}</RO></CRow>
        </div>) },
      { key: "review", label: "Lines & Review", count: inv.lines.length, render: () => <Review inv={inv} /> },
    ]} />;
}

/** Invoice date: editable until the invoice is sent; never into closed books (T-16; the server checks too). */
function InvoiceDate({ inv, classic }: { inv: Invoice; classic?: boolean }) {
  const s = useStore(); const can = useCan(); const [err, setErr] = useState("");
  const lock = s.settings.booksClosedThrough;
  const open = ["Draft", "Review Reqd", "Changes Reqd", "PO Requested", "Approved"].includes(inv.status) && can("invoices.edit") && !(lock && inv.date <= lock);
  if (!open) return classic ? <RO>{fmtDate(inv.date)}</RO> : <span className="text-ink-3">Dated {fmtDate(inv.date)}</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <label className="inline-flex items-center gap-2"><span className={classic ? "sr-only" : "text-ink-3"}>Invoice date</span>
        <input type="date" className="field !w-auto !py-1" aria-label="Invoice date" value={inv.date} min={lock ? nextDay(lock) : undefined}
          onChange={(e) => { const d = e.target.value; setErr(""); if (!d) return; if (lock && d <= lock) { setErr(`Books are closed through ${fmtDate(lock)}: pick a later date`); return; } s.updateInvoice(inv.id, { date: d }); }} /></label>
      {err && <span role="alert" className="text-[12.5px]" style={{ color: "var(--danger)" }}>{err}</span>}
    </span>
  );
}
const nextDay = (iso: string) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };
