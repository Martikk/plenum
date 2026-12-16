/**
 * Accounting / inventory exports (GPP: Export - Inventory Purchase, Export - Inventory Receipt, Export - Materials).
 * Pure functions over the store data: each returns headers, rows and totals for a date range and filters.
 */
import { materialCost, materialSell, unitCode, type UnitProfile } from "./logic";
import type { Contract, MaterialEntry, Person, WorkOrder } from "./types";

export interface ExportCtx { workOrders: WorkOrder[]; contracts: Contract[]; people: Person[]; glCodes?: Record<string, string>; unitProfiles?: Record<string, UnitProfile> }
export interface ExportFilter { from: string; to: string; status?: string; card?: "" | "yes" | "no"; reconciled?: "" | "yes" | "no"; unit?: string;
  /** M-536: Part ID (work order-line, e.g. 43010-2, or just the work order) or words in the description. */
  part?: string }
export interface ExportResult { headers: string[]; rows: (string | number)[][]; total: number; count: number }

const day = (iso?: string) => (iso ?? "").slice(0, 10);
const inRange = (d: string, f: ExportFilter) => !!d && (!f.from || d >= f.from) && (!f.to || d <= f.to);
const r2 = (n: number) => Math.round(n * 100) / 100;
const partId = (w: WorkOrder, m: MaterialEntry) => `${w.id}-${m.id}`;

/** Date a work order was closed: the status-change note that moved it to Closed, if any. */
export function closedOn(w: WorkOrder): string | undefined {
  if (!w.closed) return undefined;
  const h = (w.history ?? []).find((x) => x.kind === "Status" && /→ Closed$/.test(x.text));
  // Older records may predate the status log: fall back to the latest history entry, then the last time entry.
  const latest = [...(w.history ?? [])].sort((a, b) => b.at.localeCompare(a.at))[0];
  const lastTime = (w.time ?? []).map((t) => t.date ?? "").filter(Boolean).sort().pop();
  return day(h?.at ?? latest?.at ?? lastTime) || undefined;
}

function lines(ctx: ExportCtx, f: ExportFilter) {
  const out: { w: WorkOrder; m: MaterialEntry; c?: Contract }[] = [];
  const part = f.part?.trim();
  for (const w of ctx.workOrders) {
    if (w.kind !== "WO") continue;
    const c = ctx.contracts.find((k) => k.id === w.contractId);
    if (f.unit && c?.businessUnit !== f.unit) continue;
    for (const m of w.materials ?? []) {
      if (f.status && m.status !== f.status) continue;
      if (f.card === "yes" && !m.paidByCard) continue; if (f.card === "no" && m.paidByCard) continue;
      if (f.reconciled === "yes" && !m.reconciledAt) continue; if (f.reconciled === "no" && m.reconciledAt) continue;
      if (part && !(partId(w, m) === part || (/^\d+$/.test(part) && String(w.id) === part) || m.item.toLowerCase().includes(part.toLowerCase()))) continue;
      out.push({ w, m, c });
    }
  }
  return out;
}

/** Parts bought from suppliers (ordered in the range). Taken-from-truck and stock lines aren't purchases. */
export function inventoryPurchase(ctx: ExportCtx, f: ExportFilter): ExportResult {
  const who = (id?: number) => ctx.people.find((p) => p.id === id)?.name ?? "";
  const sel = lines(ctx, f).filter(({ m }) => m.status !== "Taken from Truck" && inRange(day(m.orderedAt), f))
    .sort((a, b) => day(a.m.orderedAt).localeCompare(day(b.m.orderedAt)) || a.w.id - b.w.id);
  const rows = sel.map(({ w, m, c }) => [partId(w, m), day(m.orderedAt), m.item, m.vendor ?? "", w.contractId, "CAD", m.qty, m.unitCost ?? "", r2(materialCost(m, false)),
    who(m.personId), w.id, unitCode(ctx.unitProfiles, c?.businessUnit), m.orderRef ?? "", m.vendorInvoice ?? "", m.status ?? "", m.paidByCard ? "Yes" : "No", m.reconciledAt ? day(m.reconciledAt) : ""]);
  return { headers: ["Part ID", "Order date", "Description", "Vendor", "Contract ID", "Currency", "Order qty", "Unit cost", "Ext cost", "Owner", "Work order", "Business unit", "Supplier order #", "Supplier invoice #", "Status", "Paid by card", "Reconciled"],
    rows, total: r2(sel.reduce((t, { m }) => t + materialCost(m, false), 0)), count: rows.length };
}

/** Parts received (into the office or by the tech) in the range. */
export function inventoryReceipt(ctx: ExportCtx, f: ExportFilter): ExportResult {
  const sel = lines(ctx, f).filter(({ m }) => m.status !== "Taken from Truck" && inRange(day(m.received), f))
    .sort((a, b) => day(a.m.received).localeCompare(day(b.m.received)) || a.w.id - b.w.id);
  const rows = sel.map(({ w, m, c }) => [partId(w, m), day(m.received), m.item, m.vendor ?? "", m.qty, m.unitCost ?? "", r2(materialCost(m, false)), r2(materialCost(m, true)),
    m.status === "Office Received" ? "Office" : m.status === "Tech Received" ? "Tech" : "", w.id, w.contractId, unitCode(ctx.unitProfiles, c?.businessUnit), m.orderRef ?? "", m.vendorInvoice ?? ""]);
  return { headers: ["Part ID", "Received", "Description", "Vendor", "Qty", "Unit cost", "Ext cost", "Ext cost + PST", "Received by", "Work order", "Contract ID", "Business unit", "Supplier order #", "Supplier invoice #"],
    rows, total: r2(sel.reduce((t, { m }) => t + materialCost(m, false), 0)), count: rows.length };
}

/** Every material line of work orders closed in the range: cost, sell and GL account for job costing. */
export function materialsClosed(ctx: ExportCtx, f: ExportFilter): ExportResult {
  const gl = ctx.glCodes?.Parts ?? "";
  const sel = lines(ctx, f).map((x) => ({ ...x, closed: closedOn(x.w) })).filter((x) => x.closed && inRange(x.closed, f))
    .sort((a, b) => a.closed!.localeCompare(b.closed!) || a.w.id - b.w.id);
  const rows = sel.map(({ w, m, c, closed }) => [partId(w, m), w.id, w.contractId, closed!, m.qty, r2(materialCost(m, true)), m.pstExempt ? "Yes" : "No", c ? r2(materialSell(m, c)) : "", m.sellPrice != null ? "Yes" : "No",
    gl, m.item, unitCode(ctx.unitProfiles, c?.businessUnit), day(w.createdAt), m.type]);
  return { headers: ["Part ID", "Work order", "Contract ID", "Date closed", "Qty", "Cost + PST", "PST exempt", "Sell", "Sell overridden", "GL account", "Description", "Business unit", "WO created", "Type"],
    rows, total: r2(sel.reduce((t, { m }) => t + materialCost(m, true), 0)), count: rows.length };
}

export const EXPORTS = {
  purchase: { label: "Inventory purchase", sub: "Parts ordered from suppliers, by order date", file: "inventory-purchase", run: inventoryPurchase, totalLabel: "Ext cost" },
  receipt: { label: "Inventory receipt", sub: "Parts received, by received date", file: "inventory-receipt", run: inventoryReceipt, totalLabel: "Ext cost" },
  materials: { label: "Materials (closed jobs)", sub: "All material lines on work orders closed in the period", file: "materials-closed", run: materialsClosed, totalLabel: "Cost + PST" },
} as const;
export type ExportKey = keyof typeof EXPORTS;
