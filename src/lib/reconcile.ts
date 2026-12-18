import { parseCSV } from "./importer";
import { invoiceTotal, needsBill, ymd } from "./logic";
import type { Invoice, WorkOrder } from "./types";
export const columns = [
  "type",
  "reference",
  "date",
  "number",
  "amount",
  "currency",
  "vendor",
  "order",
];
export function matchLedger(
  text: string,
  invoices: Invoice[],
  jobs: WorkOrder[],
  lock?: string | null,
) {
  const [head, ...data] = parseCSV(text);
  if (
    !head ||
    head.map((x) => x.trim().toLowerCase()).join() !== columns.join()
  )
    throw Error("Use the template columns in order.");
  if (!data.length || data.length > 5000) throw Error("Choose 1–5000 rows.");
  const rows = data.map((row) => row.map((x) => x.trim().toUpperCase()));
  const count = new Map<string, number>();
  const keys = ([type, ref, , num, , , vendor, order]: string[]) =>
    type === "PAYMENT"
      ? ["ref:" + ref, "invoice:" + num]
      : ["bill:" + vendor + ":" + num, "order:" + vendor + ":" + order];
  for (const row of rows)
    for (const k of keys(row)) count.set(k, (count.get(k) || 0) + 1);
  return rows.map((row) => {
    const [type, reference, date, number, amount, currency, vendor, order] =
      row;
    const cents = Math.round(Number(amount) * 100);
    const invoice = invoices.find((i) => String(i.id) === number);
    const lines =
      type === "BILL"
        ? jobs.flatMap((w) =>
            w.kind === "WO"
              ? w.materials
                  .filter(
                    (m) =>
                      m.vendor?.trim().toUpperCase() === vendor &&
                      m.orderRef?.trim().toUpperCase() === order,
                  )
                  .map((m) => ({ w, m }))
              : [],
          )
        : [];
    function reason() {
      if (
        row.length !== 8 ||
        !["PAYMENT", "BILL"].includes(type) ||
        currency !== "CAD" ||
        !number ||
        !/^\d{1,9}(\.\d{1,2})?$/.test(amount) ||
        !cents
      )
        return "Check columns, type or CAD amount";
      if (
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date ||
        date > ymd(new Date()) ||
        (lock && date <= lock)
      )
        return "Invalid or closed date";
      if (keys(row).some((k) => count.get(k) !== 1))
        return "Duplicate or split entry";
      if (type === "PAYMENT") {
        if (!/^[A-Z0-9_-]{1,80}$/.test(reference))
          return "Check transaction ID";
        if (invoices.some((i) => i.settlement?.reference === reference))
          return "Transaction already used";
        if (
          !invoice ||
          !["Sent", "Paid"].includes(invoice.status) ||
          invoice.credit ||
          invoice.settlement
        )
          return "No unmatched sent or paid invoice";
        if (date < invoice.date || (lock && invoice.date <= lock))
          return "Check invoice date";
        if (Math.round(invoiceTotal(invoice) * 100) !== cents)
          return "Total including GST differs";
      } else {
        if (!vendor || !order || !lines.length || number.length > 60)
          return "Check vendor, bill and order";
        if (
          jobs.some((w) =>
            w.materials.some(
              (m) =>
                m.vendor?.trim().toUpperCase() === vendor &&
                m.vendorInvoice?.trim().toUpperCase() === number,
            ),
          )
        )
          return "Bill already recorded";
        if (
          new Set(lines.map((x) => x.w.id)).size !== 1 ||
          lines.some(
            ({ w, m }) =>
              w.closed ||
              m.unitCost == null ||
              m.qty <= 0 ||
              m.reconciledAt ||
              m.vendorInvoice ||
              m.billExportedAt ||
              !needsBill(m),
          )
        )
          return "Check order, receipt and costs";
        if (
          lines.reduce(
            (n, { m }) => n + Math.round(m.unitCost! * m.qty * 100),
            0,
          ) !== cents
        )
          return "Pre-tax order subtotal differs";
      }
      return "";
    }
    return {
      type,
      number,
      reference,
      date,
      cents,
      vendor,
      order,
      reason: reason(),
      refs: lines.map(({ w, m }) => ({ woId: w.id, matId: m.id })),
    };
  });
}
