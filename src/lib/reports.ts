/**
 * Management reports as plain data. The same function runs in the browser (demo mode) and on the server
 * (API mode, over the full history including the archive), so both always agree.
 * Synchronous on purpose: the server applies the company's settings and computes without yielding.
 */
import { backfillMilestones, deriveStatus, economics, invoicedAt, invoiceSubtotal, MARGIN_THRESHOLD, marginThresholdFor, round2 } from "./logic";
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
  /** threshold: that type's GP% alert threshold (absent from older servers: use marginThreshold). */
  byType: { type: ContractType; n: number; sell: number; gm: number | null; threshold?: number }[];
  byCustomer: { orgId: number; name: string; n: number; revenue: number; gm: number | null }[];
  lowJobs: { id: number; building: string; sell: number; margin: number }[];
  callbacks: { id: number; building: string; request: string; techs: string }[];
  /** billHrs: billable hours logged that month by contract type (GPP "Billable Hours Mix Per Month"); absent from older servers. */
  monthly: { key: string; invoiced: number; gm: number | null; n: number; billHrs?: { Service: number; Maintenance: number; Installation: number } }[];
  hours: { total: number; byTimeType: [string, number][]; byBilling: [string, number][]; byContractType: [string, number][] };
  techs: { personId: number; name: string; jobs: number; hours: number; billPct: number | null; revenue: number; perHour: number | null; callbacksAfter: number }[];
  /** Milestone-based figures (T-27); absent from older servers. */
  ops?: ReportOps;
}
export interface ReportOps {
  /** Quotes sent in the period and what became of them (pull-through = approved ÷ sent). */
  pull: { sent: number; approved: number; declined: number; waiting: number; rate: number | null; approvedValue: number; byReason: [string, number][] };
  /** Average hours between milestones, work orders created in the period. */
  times: { key: string; label: string; avgH: number | null; n: number }[];
  /** Work in progress now: cost incl. PST of open work orders not yet invoiced. */
  wip: number; wipN: number;
  /** Estimated (quoted) vs actual hours, work orders created in the period. */
  estH: number; actH: number;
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
    return { type, n: rs.length, sell, gm: ratio(sell - cst, sell), threshold: marginThresholdFor(type) };
  });
  const cust = new Map<number, { n: number; revenue: number; cost: number }>();
  for (const w of period) {
    const c = cust.get(w.orgId) ?? { n: 0, revenue: 0, cost: 0 }; c.n++;
    if (billable(w)) { c.revenue += actual(w)!.sell; c.cost += actual(w)!.totalCostPst; }
    cust.set(w.orgId, c);
  }
  const byCustomer = [...cust.entries()].map(([orgId, c]) => ({ orgId, name: org.get(orgId)?.name ?? `#${orgId}`, n: c.n, revenue: c.revenue, gm: ratio(c.revenue - c.cost, c.revenue) }))
    .sort((a, b) => b.revenue - a.revenue || b.n - a.n).slice(0, 25);
  const lowJobs = bill.map((w) => ({ id: w.id, building: building.get(w.buildingId)?.name ?? "", sell: actual(w)!.sell, margin: actual(w)!.margin ?? 0, type: contract.get(w.contractId)?.type }))
    .filter((x) => x.margin < marginThresholdFor(x.type)).sort((a, b) => a.margin - b.margin).slice(0, 20);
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
    const billHrs = { Service: 0, Maintenance: 0, Installation: 0 };
    for (const w of src.workOrders) if (w.kind === "WO" && w.billType === "Billable") {
      const ct = contract.get(w.contractId)?.type;
      if (ct) for (const x of w.time) if (x.date?.slice(0, 7) === key) billHrs[ct] += x.hours;
    }
    return { key, invoiced, gm: ratio(sell - cost, sell), n, billHrs };
  });

  // Hours by date logged (not by when the work order was created).
  const entries = src.workOrders.flatMap((w) => w.time.filter((x) => x.date && t(x.date) >= f && t(x.date) < e).map((x) => ({ w, x })));
  const total = entries.reduce((a, y) => a + y.x.hours, 0);
  const group = (key: (y: (typeof entries)[number]) => string): [string, number][] => { const m = new Map<string, number>(); for (const y of entries) m.set(key(y), (m.get(key(y)) ?? 0) + y.x.hours); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const hours = { total, byTimeType: group((y) => y.x.type), byBilling: group((y) => (y.w.billType === "Billable" ? "Billable" : "Non-billable")), byContractType: group((y) => contract.get(y.w.contractId)?.type ?? "—") };

  const laterCallbacks = src.workOrders.filter((w) => w.callback);
  const techs = src.people.filter((p) => p.kind === "staff" && p.group !== "Office" && !p.kpiExclude).map((p) => {
    let h = 0, billH = 0, revenue = 0;
    for (const { w, x } of entries) if (x.personId === p.id) {
      h += x.hours;
      if (w.billType === "Billable") { billH += x.hours; const a = actual(w); const wh = w.time.reduce((s, y) => s + y.hours, 0); if (a && wh) revenue += a.sell * (x.hours / wh); }
    }
    const jobs = period.filter((w) => w.roles.some((r) => r.personId === p.id && r.status === "Complete"));
    const callbacksAfter = jobs.filter((w) => laterCallbacks.some((c) => c.buildingId === w.buildingId && c.createdAt > w.createdAt)).length;
    return { personId: p.id, name: p.name, jobs: jobs.length, hours: h, billPct: ratio(billH, h), revenue, perHour: ratio(revenue, billH), callbacksAfter };
  }).sort((a, b) => b.revenue - a.revenue);

  // Milestones (T-27): stored stamps, or rebuilt from history for records that predate them (e.g. the archive).
  const ms = (w: WorkOrder) => w.milestones ?? backfillMilestones(w).milestones ?? {};
  const sentQ = src.workOrders.filter((w) => { const s = ms(w).quoteSent?.at ?? w.quoteSentAt; return !!s && t(s) >= f && t(s) < e; });
  const won = (w: WorkOrder) => !!ms(w).quoteApproved || w.quoteStatus === "Approved";
  const lost = sentQ.filter((w) => !won(w) && (!!ms(w).quoteDeclined || w.quoteStatus === "Declined"));
  const reasons = new Map<string, number>(); for (const w of lost) reasons.set(w.declineReason ?? "No reason given", (reasons.get(w.declineReason ?? "No reason given") ?? 0) + 1);
  const quoteSell = (w: WorkOrder) => { const c = contract.get(w.contractId); return c ? economics(w, c, src.people, src.invoices).quote.sell : 0; };
  const approvedQ = sentQ.filter(won);
  const span = (a?: string, b?: string) => (a && b && t(b) >= t(a) ? (t(b) - t(a)) / 36e5 : null);
  const avg = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return { avgH: v.length ? v.reduce((a, x) => a + x, 0) / v.length : null, n: v.length }; };
  const inv = (w: WorkOrder) => { const d = invoicedAt(w.id, src.invoices); return d ? d + "T23:59:59Z" : undefined; };
  const times = [
    { key: "assign", label: "Created → assigned", f: (w: WorkOrder) => span(w.createdAt, ms(w).assigned?.at) },
    { key: "respond", label: "Assigned → responded", f: (w: WorkOrder) => span(ms(w).assigned?.at, ms(w).responded?.at) },
    { key: "complete", label: "Responded → completed", f: (w: WorkOrder) => span(ms(w).responded?.at, ms(w).completed?.at) },
    { key: "invoice", label: "Completed → invoiced", f: (w: WorkOrder) => span(ms(w).completed?.at, inv(w)) },
    { key: "close", label: "Completed → closed", f: (w: WorkOrder) => span(ms(w).completed?.at, ms(w).closed?.at) },
    { key: "quote", label: "Quote sent → decided", f: (w: WorkOrder) => span(ms(w).quoteSent?.at, ms(w).quoteApproved?.at ?? ms(w).quoteDeclined?.at) },
  ].map((x) => ({ key: x.key, label: x.label, ...avg((x.key === "quote" ? sentQ : period).map(x.f)) }));
  const open = src.workOrders.filter((w) => w.kind === "WO" && !w.closed);
  let wip = 0, wipN = 0;
  for (const w of open) { const c = contract.get(w.contractId); if (!c) continue; const x = economics(w, c, src.people, src.invoices).wip; if (x > 0) { wip += x; wipN++; } }
  const ops: ReportOps = {
    pull: { sent: sentQ.length, approved: approvedQ.length, declined: lost.length, waiting: sentQ.length - approvedQ.length - lost.length, rate: ratio(approvedQ.length, sentQ.length),
      approvedValue: approvedQ.reduce((a, w) => a + quoteSell(w), 0), byReason: [...reasons.entries()].sort((a, b) => b[1] - a[1]) },
    times, wip, wipN,
    estH: period.reduce((a, w) => a + w.quotedTime.reduce((s, x) => s + x.hours, 0), 0), actH: period.reduce((a, w) => a + w.time.reduce((s, x) => s + x.hours, 0), 0),
  };

  return {
    from, to, days, generatedAt: new Date(now).toISOString(), source, marginThreshold: MARGIN_THRESHOLD,
    summary: summarize(f, e), prev: summarize(f - days * DAY, f), byType, byCustomer, lowJobs, callbacks, monthly, hours, techs, ops,
  };
}

export const reportDefaults = (days: number, now = Date.now()) => ({ from: ymd(now - (days - 1) * DAY), to: ymd(now) });

/* ---------- Sales report (per salesperson, credited through the contract's sales rep) ---------- */
export interface SalesRow { repId: number | null; rep: string; orgs: number; orgNames: string[]; woService: number; woMaint: number; woInstall: number; openQuotes: number; openQuoteValue: number; ytd: number; ytdPrior: number; revenue12m: number }
/** Year-to-date as of `asOf` (YYYY-MM-DD) vs the same span of the previous year; revenue = invoiced (credits netted), by invoice date. */
export function computeSales(src: ReportInput, asOf: string): SalesRow[] {
  const year = Number(asOf.slice(0, 4)); const md = asOf.slice(5);
  const ytdFrom = `${year}-01-01`, priorFrom = `${year - 1}-01-01`, priorTo = `${year - 1}-${md}`;
  const from12 = new Date(Date.parse(asOf + "T00:00:00Z") - 365 * DAY).toISOString().slice(0, 10);
  const contract = new Map(src.contracts.map((c) => [c.id, c]));
  const wo = new Map(src.workOrders.map((w) => [w.id, w]));
  const person = new Map(src.people.map((p) => [p.id, p]));
  const org = new Map(src.orgs.map((o) => [o.id, o]));
  const rows = new Map<number | null, SalesRow>();
  const row = (id: number | null) => { let r = rows.get(id); if (!r) { r = { repId: id, rep: id == null ? "— no sales rep —" : person.get(id)?.name ?? `#${id}`, orgs: 0, orgNames: [], woService: 0, woMaint: 0, woInstall: 0, openQuotes: 0, openQuoteValue: 0, ytd: 0, ytdPrior: 0, revenue12m: 0 }; rows.set(id, r); } return r; };
  const repOf = (contractId: number) => contract.get(contractId)?.salesRepId ?? null;
  const orgSets = new Map<number | null, Set<number>>();
  for (const c of src.contracts) if (c.active) { const k = c.salesRepId ?? null; orgSets.set(k, (orgSets.get(k) ?? new Set()).add(c.orgId)); row(k); }
  for (const w of src.workOrders) {
    const r = row(repOf(w.contractId)); const type = contract.get(w.contractId)?.type;
    if (w.kind === "WO" && w.createdAt.slice(0, 10) >= ytdFrom && w.createdAt.slice(0, 10) <= asOf) { if (type === "Service") r.woService++; else if (type === "Maintenance") r.woMaint++; else if (type === "Installation") r.woInstall++; }
    if (w.kind === "QO" && !w.closed && ["Draft", "Pricing", "Sent"].includes(w.quoteStatus ?? "Draft")) {
      r.openQuotes++; const c = contract.get(w.contractId); if (c) r.openQuoteValue += economics(w, c, src.people, src.invoices).quote.sell;
    }
  }
  for (const i of src.invoices) {
    if (i.status === "Cancelled" || i.status === "Draft") continue;
    const w = wo.get(i.woId); if (!w) continue;
    const r = row(repOf(w.contractId)); const amt = invoiceSubtotal(i);
    if (i.date >= ytdFrom && i.date <= asOf) r.ytd += amt;
    if (i.date >= priorFrom && i.date <= priorTo) r.ytdPrior += amt;
    if (i.date > from12 && i.date <= asOf) r.revenue12m += amt;
  }
  for (const [k, set] of orgSets) { const r = row(k); r.orgs = set.size; r.orgNames = [...set].map((id) => org.get(id)?.name ?? `#${id}`).sort(); }
  return [...rows.values()].filter((r) => r.orgs || r.ytd || r.ytdPrior || r.openQuotes || r.woService + r.woMaint + r.woInstall).sort((a, b) => b.ytd - a.ytd || a.rep.localeCompare(b.rep));
}

/* ---------- KPIs (daily snapshots on the server; window KPIs can be recomputed for past days) ---------- */
export const KPIS = [
  { key: "margin30", label: "30-day gross margin", unit: "pct", good: "up", window: true, help: "Billable work orders created in the last 30 days: (sell − cost) ÷ sell." },
  { key: "serviceQuoteAccuracy30", label: "30-day service quote accuracy", unit: "ratio", good: "one", window: true, help: "Quoted service jobs finished in the last 30 days: actual cost ÷ quoted cost. 1.00 = spot on; above 1 = under-quoted." },
  { key: "maintQuoteAccuracy30", label: "30-day maintenance quote accuracy", unit: "ratio", good: "one", window: true, help: "Same for maintenance work." },
  { key: "quoteClosing30", label: "30-day quote closing ratio", unit: "pct", good: "up", window: true, help: "Quotes sent in the last 30 days: approved ÷ (approved + declined)." },
  { key: "quoteFollowUp30", label: "30-day quote follow-up ratio", unit: "pct", good: "up", window: true, help: "Quotes sent 7–37 days ago that were decided or followed up (a note after sending)." },
  { key: "callbacks90", label: "90-day callbacks", unit: "count", good: "down", window: true, help: "Return visits for the same problem, created in the last 90 days." },
  { key: "notInvoiced", label: "Complete service WOs not invoiced", unit: "count", good: "down", window: false, help: "Billable work orders that are complete with no invoice yet." },
  { key: "notInvoicedValue", label: "Complete WOs not invoiced ($)", unit: "money", good: "down", window: false, help: "Sell value of billable work orders that are complete with no invoice yet." },
  { key: "unsentQuotes", label: "Unsent quotes ($)", unit: "money", good: "down", window: false, help: "Quoted value of open quotes not yet sent to the customer (draft or pricing)." },
  { key: "sentQuotesWaiting", label: "Sent quotes not approved ($)", unit: "money", good: "none", window: false, help: "Quoted value of quotes sent and still waiting for the customer." },
  { key: "incompleteService", label: "Incomplete service WOs", unit: "count", good: "down", window: false, help: "Service work orders waiting for a return visit." },
  { key: "unassigned", label: "Unassigned work orders", unit: "count", good: "down", window: false, help: "Work orders with nobody assigned." },
  { key: "openQuotes", label: "Open quotes", unit: "count", good: "none", window: false, help: "Quotes in draft, pricing or sent." },
  { key: "maintBuildings", label: "Active maintenance contract buildings", unit: "count", good: "up", window: false, help: "Buildings under an active maintenance contract." },
  // M-556 (GPP Performance Insights): revenue, billable hours, productivity, stale quotes, service WIP, pending PM proposals.
  { key: "revenue30", label: "30-day invoiced revenue", unit: "money", good: "up", window: true, help: "Invoices and credit notes dated in the last 30 days, before GST (cancelled ones left out)." },
  { key: "billableHours30", label: "30-day billable hours", unit: "count", good: "up", window: true, help: "Hours logged in the last 30 days on billable work orders." },
  { key: "productivity30", label: "30-day productivity", unit: "pct", good: "up", window: true, help: "Billable hours ÷ all hours logged on work orders in the last 30 days." },
  { key: "unsentQuotes7", label: "Unsent quotes over 7 days ($)", unit: "money", good: "down", window: false, help: "Quoted value of draft or pricing quotes created more than 7 days ago." },
  { key: "wipService", label: "Service WIP ($)", unit: "money", good: "down", window: false, help: "Cost incl. PST of open service work orders not invoiced yet." },
  { key: "pendingProposals", label: "Pending PM proposals", unit: "count", good: "none", window: false, help: "Maintenance proposals (quotes with a PM proposal) sent or in progress, not yet approved or declined." },
] as const;
export type KpiKey = (typeof KPIS)[number]["key"];

/** Economics per work order object (objects are immutable: a change makes a new one), so day-by-day backfills don't recompute. */
const econMemo = new WeakMap<WorkOrder, ReturnType<typeof economics>>();
const econOf = (w: WorkOrder, c: Contract, src: ReportInput) => { let e = econMemo.get(w); if (!e) { e = economics(w, c, src.people, src.invoices); econMemo.set(w, e); } return e; };
/** KPI values as of a date. `windowOnly` skips the current-state KPIs (they can't be recomputed for the past). */
export function computeKpis(input: ReportInput, asOf: string, windowOnly = false): Partial<Record<KpiKey, number | null>> {
  // Contracts flagged "KPI Exclusion" (M-411) — e.g. shop or warranty work — don't count towards any KPI.
  const skip = new Set(input.contracts.filter((c) => c.kpiExclude).map((c) => c.id));
  const src = skip.size ? { ...input, workOrders: input.workOrders.filter((w) => !skip.has(w.contractId)) } : input;
  const end = Date.parse(asOf + "T00:00:00Z") + DAY;
  const since = (d: number) => end - d * DAY;
  const contract = new Map(src.contracts.map((c) => [c.id, c]));
  const inv = new Set(src.invoices.filter((i) => i.status !== "Cancelled").map((i) => i.woId));
  const created = (w: WorkOrder) => Date.parse(w.createdAt);
  const out: Partial<Record<KpiKey, number | null>> = {};
  // margin
  let sell = 0, cost = 0;
  for (const w of src.workOrders) if (w.kind === "WO" && w.billType === "Billable" && created(w) >= since(30) && created(w) < end) {
    const c = contract.get(w.contractId); if (!c) continue; const a = econOf(w, c, src).actual; sell += a.sell; cost += a.totalCostPst;
  }
  out.margin30 = sell > 0 ? (sell - cost) / sell : null;
  // quote accuracy: finished in the window (latest role end), had a quote
  const finished = (w: WorkOrder) => { const ends = w.roles.filter((r) => r.status === "Complete" && r.end).map((r) => Date.parse(r.end!)); return ends.length ? Math.max(...ends) : null; };
  const acc = (type: string) => {
    let q = 0, a = 0;
    for (const w of src.workOrders) {
      const c = contract.get(w.contractId); if (w.kind !== "WO" || c?.type !== type || (!w.quotedTime.length && !w.quotedMaterials.length)) continue;
      const f = finished(w); if (f == null || f < since(30) || f >= end) continue;
      const e = econOf(w, c, src); if (e.quote.totalCostPst > 0) { q += e.quote.totalCostPst; a += e.actual.totalCostPst; }
    }
    return q > 0 ? a / q : null;
  };
  out.serviceQuoteAccuracy30 = acc("Service"); out.maintQuoteAccuracy30 = acc("Maintenance");
  // quotes
  const sent = src.workOrders.filter((w) => w.quoteSentAt);
  const inWin = sent.filter((w) => Date.parse(w.quoteSentAt!) >= since(30) && Date.parse(w.quoteSentAt!) < end);
  const decision = (w: WorkOrder) => (w.kind === "WO" ? "Approved" : w.quoteStatus);
  const ap = inWin.filter((w) => decision(w) === "Approved").length, de = inWin.filter((w) => decision(w) === "Declined").length;
  out.quoteClosing30 = ap + de ? ap / (ap + de) : null;
  const due = sent.filter((w) => Date.parse(w.quoteSentAt!) >= since(37) && Date.parse(w.quoteSentAt!) < since(7));
  const followed = due.filter((w) => decision(w) === "Approved" || decision(w) === "Declined" || w.history.some((h) => h.kind === "Note" && h.at > w.quoteSentAt!));
  out.quoteFollowUp30 = due.length ? followed.length / due.length : null;
  out.callbacks90 = src.workOrders.filter((w) => w.callback && created(w) >= since(90) && created(w) < end).length;
  const startDay = new Date(since(30)).toISOString().slice(0, 10);
  out.revenue30 = round2(input.invoices.filter((i) => i.status !== "Cancelled" && !skip.has(src.workOrders.find((w) => w.id === i.woId)?.contractId ?? -1) && i.date.slice(0, 10) >= startDay && i.date.slice(0, 10) <= asOf)
    .reduce((a, i) => a + invoiceSubtotal(i), 0));
  let billH = 0, allH = 0;
  for (const w of src.workOrders) if (w.kind === "WO") for (const t of w.time) {
    const d = (t.date ?? t.createdAt ?? w.createdAt).slice(0, 10); if (d < startDay || d > asOf) continue;
    allH += t.hours; if (w.billType === "Billable") billH += t.hours;
  }
  out.billableHours30 = round2(billH); out.productivity30 = allH > 0 ? billH / allH : null;
  if (windowOnly) return out;
  out.notInvoiced = src.workOrders.filter((w) => w.kind === "WO" && w.billType === "Billable" && contract.get(w.contractId)?.type === "Service" && ["Complete", "Closed"].includes(deriveStatus(w)) && !inv.has(w.id)).length;
  // M-556: dollar KPIs — complete not invoiced (actual sell), unsent quotes and sent-but-waiting quotes (quoted sell).
  out.notInvoicedValue = src.workOrders.filter((w) => w.kind === "WO" && w.billType === "Billable" && ["Complete", "Closed"].includes(deriveStatus(w)) && !inv.has(w.id))
    .reduce((a, w) => { const c = contract.get(w.contractId); return c ? a + econOf(w, c, src).actual.sell : a; }, 0);
  const qSell = (w: WorkOrder) => { const c = contract.get(w.contractId); return c ? w.quotedSellOverride ?? econOf(w, c, src).quote.sell : 0; };
  out.unsentQuotes = src.workOrders.filter((w) => w.kind === "QO" && !w.closed && ["Draft", "Pricing"].includes(w.quoteStatus ?? "Draft")).reduce((a, w) => a + qSell(w), 0);
  out.sentQuotesWaiting = src.workOrders.filter((w) => w.kind === "QO" && !w.closed && w.quoteStatus === "Sent").reduce((a, w) => a + qSell(w), 0);
  out.incompleteService = src.workOrders.filter((w) => w.kind === "WO" && contract.get(w.contractId)?.type === "Service" && deriveStatus(w) === "Incomplete").length;
  out.unassigned = src.workOrders.filter((w) => w.kind === "WO" && !w.closed && deriveStatus(w) === "Unassigned").length;
  out.openQuotes = src.workOrders.filter((w) => w.kind === "QO" && !w.closed && ["Draft", "Pricing", "Sent"].includes(w.quoteStatus ?? "Draft")).length;
  out.unsentQuotes7 = src.workOrders.filter((w) => w.kind === "QO" && !w.closed && ["Draft", "Pricing"].includes(w.quoteStatus ?? "Draft") && created(w) < since(7)).reduce((a, w) => a + qSell(w), 0);
  out.wipService = round2(src.workOrders.filter((w) => w.kind === "WO" && !w.closed && contract.get(w.contractId)?.type === "Service").reduce((a, w) => a + econOf(w, contract.get(w.contractId)!, src).wip, 0));
  out.pendingProposals = src.workOrders.filter((w) => w.kind === "QO" && !w.closed && w.pmProposal && !["Approved", "Declined"].includes(w.quoteStatus ?? "Draft")).length;
  out.maintBuildings = new Set(src.contracts.filter((c) => c.active && c.type === "Maintenance").flatMap((c) => c.buildingIds)).size;
  return out;
}
