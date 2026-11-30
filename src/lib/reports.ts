/**
 * Management reports as plain data. The same function runs in the browser (demo mode) and on the server
 * (API mode, over the full history including the archive), so both always agree.
 * Synchronous on purpose: the server applies the company's settings and computes without yielding.
 */
import { deriveStatus, economics, invoiceSubtotal, MARGIN_THRESHOLD } from "./logic";
import type { Building, Contract, ContractType, Invoice, Org, Person, WorkOrder } from "./types";

export interface ReportInput { workOrders: WorkOrder[]; invoices: Invoice[]; contracts: Contract[]; people: Person[]; buildings: Building[]; orgs: Org[] }
export interface ReportSummary {
  n: number; revenue: number; cost: number; gm: number | null; open: number;
  respMedianH: number | null; respN: number; callbacks: number; cbRate: number | null;
  quotes: number; sent: number; approved: number; declined: number; win: number | null;
}
export interface ReportData {
  from: string; to: string; days: number; generatedAt: string; source: "server" | "browser"; marginThreshold: number;
  summary: ReportSummary; prev: ReportSummary;
  byType: { type: ContractType; n: number; sell: number; gm: number | null }[];
  byCustomer: { orgId: number; name: string; n: number; revenue: number; gm: number | null }[];
  lowJobs: { id: number; building: string; sell: number; margin: number }[];
  callbacks: { id: number; building: string; request: string; techs: string }[];
  monthly: { key: string; invoiced: number; gm: number | null; n: number }[];
  hours: { total: number; byTimeType: [string, number][]; byBilling: [string, number][]; byContractType: [string, number][] };
  techs: { personId: number; name: string; jobs: number; hours: number; billPct: number | null; revenue: number; perHour: number | null; callbacksAfter: number }[];
}

const DAY = 864e5;
const t = (iso: string) => new Date(iso).getTime();
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const median = (a: number[]) => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); const m = Math.floor(b.length / 2); return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

/** `from`/`to` are dates (YYYY-MM-DD), both inclusive. */
export function computeReport(src: ReportInput, from: string, to: string, source: ReportData["source"], now = Date.now()): ReportData {
  // Day boundaries in UTC, like the stored timestamps, so browser and server agree.
  const f = t(from + "T00:00:00Z"), e = t(to + "T00:00:00Z") + DAY;
  const days = Math.max(1, Math.round((e - f) / DAY));
  const contract = new Map(src.contracts.map((c) => [c.id, c]));
  const building = new Map(src.buildings.map((b) => [b.id, b]));
  const person = new Map(src.people.map((p) => [p.id, p]));
  const org = new Map(src.orgs.map((o) => [o.id, o]));
  const econCache = new Map<number, ReturnType<typeof economics>["actual"] | null>();
  const actual = (w: WorkOrder) => {
    if (!econCache.has(w.id)) { const c = contract.get(w.contractId); econCache.set(w.id, c ? economics(w, c, src.people, src.invoices).actual : null); }
    return econCache.get(w.id)!;
  };
  const inRange = (w: WorkOrder, a: number, b: number) => { const x = t(w.createdAt); return x >= a && x < b; };
  const billable = (w: WorkOrder) => w.billType === "Billable" && (actual(w)?.sell ?? 0) > 0;

  const summarize = (a: number, b: number): ReportSummary => {
    const wos = src.workOrders.filter((w) => w.kind === "WO" && inRange(w, a, b));
    let revenue = 0, cost = 0;
    for (const w of wos) if (billable(w)) { revenue += actual(w)!.sell; cost += actual(w)!.totalCostPst; }
    const resp = wos.map((w) => { const s = w.roles.map((r) => r.start).filter(Boolean).map((x) => t(x!)); return s.length ? (Math.min(...s) - t(w.createdAt)) / 36e5 : null; }).filter((x): x is number => x != null && x >= 0);
    const qos = src.workOrders.filter((w) => (w.kind === "QO" || w.quoteSentAt) && inRange(w, a, b));
    const st = (w: WorkOrder) => (w.kind === "WO" ? "Approved" : w.quoteStatus);
    const approved = qos.filter((q) => st(q) === "Approved").length, declined = qos.filter((q) => st(q) === "Declined").length;
    const callbacks = wos.filter((w) => w.callback).length;
    return {
      n: wos.length, revenue, cost, gm: ratio(revenue - cost, revenue), open: wos.filter((w) => { const s = deriveStatus(w); return s !== "Closed" && s !== "Complete"; }).length,
      respMedianH: median(resp), respN: resp.length, callbacks, cbRate: ratio(callbacks, wos.length),
      quotes: qos.length, sent: approved + declined + qos.filter((q) => st(q) === "Sent").length, approved, declined, win: ratio(approved, approved + declined),
    };
  };

  const period = src.workOrders.filter((w) => w.kind === "WO" && inRange(w, f, e));
  const bill = period.filter(billable);
  const byType = (["Service", "Maintenance", "Installation"] as ContractType[]).map((type) => {
    const rs = bill.filter((w) => contract.get(w.contractId)?.type === type);
    const sell = rs.reduce((x, w) => x + actual(w)!.sell, 0), cst = rs.reduce((x, w) => x + actual(w)!.totalCostPst, 0);
    return { type, n: rs.length, sell, gm: ratio(sell - cst, sell) };
  });
  const cust = new Map<number, { n: number; revenue: number; cost: number }>();
  for (const w of period) {
    const c = cust.get(w.orgId) ?? { n: 0, revenue: 0, cost: 0 }; c.n++;
    if (billable(w)) { c.revenue += actual(w)!.sell; c.cost += actual(w)!.totalCostPst; }
    cust.set(w.orgId, c);
  }
  const byCustomer = [...cust.entries()].map(([orgId, c]) => ({ orgId, name: org.get(orgId)?.name ?? `#${orgId}`, n: c.n, revenue: c.revenue, gm: ratio(c.revenue - c.cost, c.revenue) }))
    .sort((a, b) => b.revenue - a.revenue || b.n - a.n).slice(0, 25);
  const lowJobs = bill.map((w) => ({ id: w.id, building: building.get(w.buildingId)?.name ?? "", sell: actual(w)!.sell, margin: actual(w)!.margin ?? 0 }))
    .filter((x) => x.margin < MARGIN_THRESHOLD).sort((a, b) => a.margin - b.margin).slice(0, 20);
  const techInitials = (w: WorkOrder) => w.roles.filter((r) => r.personId && (r.type === "Primary Tech" || r.type === "Secondary Tech")).map((r) => person.get(r.personId!)?.initials ?? "").filter(Boolean).join(", ");
  const callbacks = period.filter((w) => w.callback).map((w) => ({ id: w.id, building: building.get(w.buildingId)?.name ?? "", request: (w.customerRequest ?? "").slice(0, 200), techs: techInitials(w) }));

  // 12 calendar months ending with the month of `to`: invoiced amount (by invoice date) and margin of work created that month.
  const [ty, tm] = to.split("-").map(Number);
  const monthly = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(ty, tm - 1 - 11 + i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const invoiced = src.invoices.filter((x) => x.status !== "Cancelled" && x.status !== "Draft" && x.date.slice(0, 7) === key).reduce((a, x) => a + invoiceSubtotal(x), 0);
    let sell = 0, cost = 0, n = 0;
    for (const w of src.workOrders) if (w.kind === "WO" && w.createdAt.slice(0, 7) === key) { n++; if (w.billType === "Billable") { const a = actual(w); if (a) { sell += a.sell; cost += a.totalCostPst; } } }
    return { key, invoiced, gm: ratio(sell - cost, sell), n };
  });

  // Hours by date logged (not by when the work order was created).
  const entries = src.workOrders.flatMap((w) => w.time.filter((x) => x.date && t(x.date) >= f && t(x.date) < e).map((x) => ({ w, x })));
  const total = entries.reduce((a, y) => a + y.x.hours, 0);
  const group = (key: (y: (typeof entries)[number]) => string): [string, number][] => { const m = new Map<string, number>(); for (const y of entries) m.set(key(y), (m.get(key(y)) ?? 0) + y.x.hours); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const hours = { total, byTimeType: group((y) => y.x.type), byBilling: group((y) => (y.w.billType === "Billable" ? "Billable" : "Non-billable")), byContractType: group((y) => contract.get(y.w.contractId)?.type ?? "—") };

  const laterCallbacks = src.workOrders.filter((w) => w.callback);
  const techs = src.people.filter((p) => p.kind === "staff" && p.group !== "Office").map((p) => {
    let h = 0, billH = 0, revenue = 0;
    for (const { w, x } of entries) if (x.personId === p.id) {
      h += x.hours;
      if (w.billType === "Billable") { billH += x.hours; const a = actual(w); const wh = w.time.reduce((s, y) => s + y.hours, 0); if (a && wh) revenue += a.sell * (x.hours / wh); }
    }
    const jobs = period.filter((w) => w.roles.some((r) => r.personId === p.id && r.status === "Complete"));
    const callbacksAfter = jobs.filter((w) => laterCallbacks.some((c) => c.buildingId === w.buildingId && c.createdAt > w.createdAt)).length;
    return { personId: p.id, name: p.name, jobs: jobs.length, hours: h, billPct: ratio(billH, h), revenue, perHour: ratio(revenue, billH), callbacksAfter };
  }).sort((a, b) => b.revenue - a.revenue);

  return {
    from, to, days, generatedAt: new Date(now).toISOString(), source, marginThreshold: MARGIN_THRESHOLD,
    summary: summarize(f, e), prev: summarize(f - days * DAY, f), byType, byCustomer, lowJobs, callbacks, monthly, hours, techs,
  };
}

export const reportDefaults = (days: number, now = Date.now()) => ({ from: ymd(now - (days - 1) * DAY), to: ymd(now) });
