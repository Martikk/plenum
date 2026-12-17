/**
 * QuickBooks Online import files (Sales → Invoices → Import; credit notes as credit memos). Pure: the browser builds the
 * files, the server stamps what went in (/api/qbo/exported) so the next export of the same period is empty (T-15).
 */
import { GST, invoicePo, invoiceTotal, type CalcSettings } from "./logic";
import type { Building, Invoice, InvoiceLine, Org, WorkOrder } from "./types";

export type QboCfg = NonNullable<CalcSettings["qbo"]>;
export const DEFAULT_QBO: QboCfg = { dateFormat: "dd/MM/yyyy", taxCode: "GST", termsDays: 30, items: {} };
export interface QboLookups { wo: (id?: number) => WorkOrder | undefined; org: (id?: number) => Org | undefined; building: (id?: number) => Building | undefined;
  /** Business-unit code of a work order's contract (for Location when the settings ask for it). */
  unit?: (w?: WorkOrder) => string }
export interface QboFilter { from?: string; to?: string; includeExported?: boolean;
  /** M-410: is this invoice for work on an internal contract? Those stay out unless includeInternal. */
  internal?: (i: Invoice) => boolean; includeInternal?: boolean }

/** M-712: an invoice goes to QuickBooks once the customer has it (Sent or Paid) — an approved but unsent one would put
 *  a receivable in the books the customer never got. Credit notes go once approved (they're issued, not mailed). */
export const qboStampable = (i: Pick<Invoice, "status" | "credit">) => (i.credit ? ["Approved", "Sent", "Paid"] : ["Sent", "Paid"]).includes(i.status);

export function fmtQboDate(iso: string, f: QboCfg["dateFormat"]) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return f === "dd/MM/yyyy" ? `${d}/${m}/${y}` : f === "MM/dd/yyyy" ? `${m}/${d}/${y}` : `${y}-${m}-${d}`;
}
const location = (w: WorkOrder | undefined, b: Building | undefined, L: QboLookups, q: QboCfg) => (q.location === "unit" ? L.unit?.(w) ?? "" : b?.name ?? "");
const plusDays = (iso: string, n: number) => { const d = new Date(iso.slice(0, 10) + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** Invoices and credit notes that go into the next export: sent/paid invoices and approved credits (qboStampable), in
 *  the date range, not yet in QuickBooks (or prepared for re-export), unless includeExported asks for everything again;
 *  internal-contract work only when includeInternal. */
export function qboDue(invoices: Invoice[], f: QboFilter): Invoice[] {
  return invoices.filter((i) => qboStampable(i) && inRange(i, f) && (f.includeExported || !i.qboExportedAt || i.qboReexport)
    && (f.includeInternal || !f.internal?.(i))).sort((a, b) => a.id - b.id);
}
const inRange = (i: Invoice, f: QboFilter) => (!f.from || i.date >= f.from) && (!f.to || i.date <= f.to);
/** What the export leaves out on purpose, so the screen can say so: approved invoices not sent yet, internal work. */
export function qboHeldBack(invoices: Invoice[], f: QboFilter): { unsent: number; internal: number } {
  const fresh = invoices.filter((i) => i.status !== "Cancelled" && inRange(i, f) && (f.includeExported || !i.qboExportedAt || i.qboReexport));
  return { unsent: fresh.filter((i) => !i.credit && i.status === "Approved" && (f.includeInternal || !f.internal?.(i))).length,
    internal: f.includeInternal ? 0 : fresh.filter((i) => qboStampable(i) && f.internal?.(i)).length };
}

/** The customer QuickBooks bills: the care-of organization when there is one (T-12). */
/** ItemQuantity and ItemRate: the line's own when it is quantity × rate, else 1 × amount. */
const qtyRate = (l: InvoiceLine, amt: number): (string | number)[] => (l.qty != null && l.rate != null ? [l.qty, (Math.sign(amt || 1) * Math.abs(l.rate)).toFixed(2)] : [1, amt.toFixed(2)]);

export const qboCustomer = (w: WorkOrder | undefined, L: QboLookups) => L.org(w?.coOrgId ?? w?.orgId);

export const QBO_INVOICE_HEADERS = ["*InvoiceNo", "*Customer", "*InvoiceDate", "*DueDate", "Terms", "Location", "Memo", "Item(Product/Service)", "ItemDescription", "ItemQuantity", "ItemRate", "*ItemAmount", "*ItemTaxCode", "ItemTaxAmount", "Service Date"];
export const QBO_CREDIT_HEADERS = ["*CreditMemoNo", "*Customer", "*CreditMemoDate", "Location", "Memo", "Item(Product/Service)", "ItemDescription", "ItemQuantity", "ItemRate", "*ItemAmount", "*ItemTaxCode", "ItemTaxAmount"];

export function qboInvoiceRows(invs: Invoice[], L: QboLookups, q: QboCfg): (string | number)[][] {
  const terms = q.termsDays ?? 30;
  return invs.filter((i) => !i.credit).flatMap((i) => {
    const w = L.wo(i.woId); const o = qboCustomer(w, L); const b = L.building(w?.buildingId);
    return i.lines.map((l) => [i.id, o?.name ?? "", fmtQboDate(i.date, q.dateFormat), fmtQboDate(plusDays(i.date, terms), q.dateFormat), `Net ${terms}`, location(w, b, L, q), `WO #${i.woId}${invoicePo(i, w) ? ` · PO ${invoicePo(i, w)}` : ""}${i.paidByCard ? " · Paid by credit card" : ""}`,
      q.items?.[l.kind] || l.kind, l.description, ...qtyRate(l, l.amount), l.amount.toFixed(2), l.noGst ? (q.taxCodeExempt || "Exempt") : q.taxCode, (l.noGst ? 0 : l.amount * GST).toFixed(2), fmtQboDate(i.date, q.dateFormat)]);
  });
}

/** Credit notes as QuickBooks credit memos: amounts positive (a credit memo reduces what the customer owes), numbered C<id>. */
export function qboCreditRows(invs: Invoice[], L: QboLookups, q: QboCfg): (string | number)[][] {
  return invs.filter((i) => i.credit).flatMap((i) => {
    const w = L.wo(i.woId); const o = qboCustomer(w, L); const b = L.building(w?.buildingId);
    return i.lines.map((l) => { const amt = -l.amount; return [`C${i.id}`, o?.name ?? "", fmtQboDate(i.date, q.dateFormat), location(w, b, L, q), `Credit against invoice ${i.creditFor ?? ""} · WO #${i.woId}`.replace("invoice  ·", "invoice ·"),
      q.items?.[l.kind] || l.kind, l.description, ...qtyRate(l, amt), amt.toFixed(2), l.noGst ? (q.taxCodeExempt || "Exempt") : q.taxCode, (l.noGst ? 0 : amt * GST).toFixed(2)]; });
  });
}

/** M-491: invoices the customer paid by credit card, as QuickBooks payments (Receive payment import) against the invoice. */
export const QBO_PAYMENT_HEADERS = ["*PaymentDate", "*Customer", "PaymentMethod", "DepositToAccount", "InvoiceNo", "*Amount", "Memo"];
export function qboCardPaymentRows(invs: Invoice[], L: QboLookups, q: QboCfg): (string | number)[][] {
  return invs.filter((i) => !i.credit && i.paidByCard).map((i) => {
    const w = L.wo(i.woId);
    return [fmtQboDate(i.cardPaidOn ?? i.date, q.dateFormat), qboCustomer(w, L)?.name ?? "", "Credit Card", q.cardDepositAccount || "Undeposited Funds", i.id, invoiceTotal(i).toFixed(2), `Card payment · WO #${i.woId}`];
  });
}
