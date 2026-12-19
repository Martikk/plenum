import type {
  Building, Project, ContractRole, ContractType, Role, DocKind, DocSlot, DocTemplate, Issue, Contract, Equipment as EQ, MaterialEntry, MaterialStatus, Person, PriceItem as PI, RoleStatus, TimeEntry, TimeType, WOStatus, WorkOrder, Invoice, Org, Procedure, UnitCheck, WoMilestone, Stamp,
} from "./types";
type ME = MaterialEntry;
import { TECH_ROLES } from "./types";

/**
 * Calculation settings. Defaults are assumptions (see docs/spec-notes.md "Still open");
 * management can change them in Settings. `export let` keeps ES live bindings, so
 * applySettings() updates every importer.
 */
export interface CalcSettings {
  pst: number; gst: number; marginThreshold: number;
  renewalMargin?: number;
  operationsPush?: boolean;
  /** M-075/M-672: GP% alert threshold per contract type; a type not set uses marginThreshold. */
  marginThresholds?: Partial<Record<ContractType, number>>;
  labourCost: { Journeyman: number; Apprentice: number; Office: number };
  /** Saved messages for the email composer; {contact}, {site}, {wo} and {company} are filled in (T-23). */
  emailPresets?: EmailPreset[];
  /** Reusable note snippets offered in the note box. */
  noteTemplates?: string[];
  /** Days a sent quote stays approvable. */
  quoteValidDays?: number;
  /** Business units (e.g. "HVAC Service", "Plumbing", "Projects"); contracts belong to one. */
  businessUnits?: string[];
  /** Per business unit (keyed by its name): its own letterhead on quotes, invoices, statements and field reports, and a
   *  short code used in exports (T-22). Anything left blank falls back to the company details. */
  unitProfiles?: Record<string, UnitProfile>;
  /** Automatic emails (sent only when an email provider is configured on the server). */
  autoEmail?: { quoteFollowUp?: boolean; visitReminder?: boolean; weeklyReport?: boolean; weeklyTo?: string[];
    /** Customer emails when a work order is scheduled and when the work is done (only for work orders opened after statusSince). */
    statusEmails?: boolean; statusSince?: string;
    /** Daily list of work orders nobody is assigned to after staleDays days. */
    staleAlert?: boolean; staleTo?: string[]; staleDays?: number;
    /** A second quote follow-up this many days after the first (T-25). */
    quoteFollowUp2?: boolean;
    /** Unpaid-invoice reminders: sent invoices past their payment terms, again every invoiceReminderDays (T-25). */
    invoiceReminder?: boolean; invoiceReminderDays?: number;
    /** M-639: a morning email listing open work orders whose margin fell below the threshold (each work order once; marginAlertAt). */
    marginAlert?: boolean; marginTo?: string[];
    /** M-631: a morning email to each person following records: new work and notes on them in the last day. */
    watchDigest?: boolean };
  /** Assistant features (summaries, drafts) — sends record text to the AI provider, so the company opts in. */
  aiEnabled?: boolean;
  /** Books closed through this date (YYYY-MM-DD): time and invoices dated on or before it can't change. */
  booksClosedThrough?: string | null;
  /** Dispatch zones (areas of the service territory); each building belongs to one. */
  zones?: string[];
  /** Letterhead and terms printed on quotes, invoices, statements and reports. */
  company?: CompanyInfo;
  /** General-ledger account per invoice line kind, exported with invoices. */
  glCodes?: Record<string, string>;
  /** Read-only freeze switched on by an admin (e.g. during a data migration); set only through /api/admin/freeze (M-689). */
  freeze?: { at: string; by: string; note?: string };
  /** Pick-lists for equipment records. */
  equipmentTypes?: string[]; manufacturers?: string[];
  /** Short codes for equipment types ("Rooftop Unit" → RTU) and the refrigerant list (T-37). */
  equipmentTypeCodes?: Record<string, string>; refrigerants?: string[];
  /** M-664: reference lists offered on equipment (supply voltages, filter sizes and types). */
  voltages?: string[]; filterSizes?: string[]; filterTypes?: string[];
  /** Alert the office when a tech has been on site (Responding) longer than this without an update. */
  safetyCheckHours?: number;
  /** Lone-worker alerts sent by the server (WorkSafeBC working alone), so nobody depends on an office browser being open:
   *  on site past safetyCheckHours with no update, day not closed by dayEndHour, a day closed as "not safe".
   *  Push to the tech and the office; email to the tech and to `to` when an email provider is configured. */
  safetyAlerts?: { enabled?: boolean; dayEndHour?: number; to?: string[] };
  /** Which roles must use two-factor sign-in. */
  require2fa?: "none" | "management" | "office" | "all";
  /** Custom access groups; users not in a group get their role's defaults. */
  accessGroups?: AccessGroup[];
  /** Remind the office to chase a sent quote after this many days without a decision. */
  quoteFollowUpDays?: number;
  /** QuickBooks Online export: date format of the QBO company, tax code for GST lines, product/service per line kind. */
  qbo?: { dateFormat: "dd/MM/yyyy" | "MM/dd/yyyy" | "yyyy-MM-dd"; taxCode: string; /** Tax code for lines marked "no GST" (default "Exempt"). */ taxCodeExempt?: string; items?: Record<string, string>; termsDays?: number;
    /** M-491: QuickBooks account card payments are deposited to (default "Undeposited Funds"). */ cardDepositAccount?: string;
    /** Bills (supplier invoices): expense account per material type, tax codes, payment terms. */
    billAccounts?: Record<string, string>; billTaxCode?: string; billTaxCodeExempt?: string; billTermsDays?: number;
    /** QuickBooks "Location" column: the site (default) or the contract's business unit code. */
    location?: "site" | "unit" };
  /** Payroll export: earning code per time type, pay period length and a first day of any period. */
  payroll?: { codes?: Partial<Record<TimeType, string>>; periodDays?: number; periodAnchor?: string };
}
export interface CompanyInfo { name: string; address: string; phone: string; email?: string; gstNo: string; paymentTerms: string; footer?: string; /** PNG/JPEG data URL (M-652). */ logo?: string }
export interface EmailPreset { name: string; subject?: string; body: string }
/** Fill a preset's fields; unknown fields stay as typed. */
export const fillPreset = (text: string, v: Record<string, string | undefined>) => text.replace(/\{(contact|site|wo|company)\}/g, (m, k: string) => v[k] ?? m);
export interface UnitProfile { code?: string; name?: string; address?: string; phone?: string; email?: string; gstNo?: string; paymentTerms?: string; footer?: string; logo?: string }
/** The letterhead for a business unit: its own details where filled in, the company's otherwise. */
export function companyForUnit(company: CompanyInfo, profiles: Record<string, UnitProfile> | undefined, unit: string | undefined): CompanyInfo {
  const p = unit ? profiles?.[unit] : undefined;
  if (!p) return company;
  const pick = (k: keyof UnitProfile & keyof CompanyInfo) => (p[k]?.trim() ? p[k]!.trim() : company[k]);
  const logo = p.logo || company.logo;
  return { ...company, ...(logo ? { logo } : {}), name: pick("name") ?? company.name, address: pick("address") ?? "", phone: pick("phone") ?? "", email: pick("email"), gstNo: pick("gstNo") ?? "", paymentTerms: pick("paymentTerms") ?? "", footer: pick("footer") };
}
/** A business unit as it appears in export files: its code when set, else its name. */
export const unitCode = (profiles: Record<string, UnitProfile> | undefined, unit: string | undefined) => (unit ? profiles?.[unit]?.code?.trim() || unit : "");
export const DEFAULT_COMPANY: CompanyInfo = { name: "Plenum Demo Mechanical Ltd.", address: "100 – 1234 Example St, Vancouver BC", phone: "604-555-0100", gstNo: "GST # 00000 0000 RT0001", paymentTerms: "Payment due within 30 days.", footer: "Thank you for your business." };
export const DEFAULT_SETTINGS: CalcSettings = {
  pst: 0.07, gst: 0.05, marginThreshold: 0.2, labourCost: { Journeyman: 58, Apprentice: 34, Office: 40 },
  businessUnits: ["HVAC Service", "Plumbing", "Projects"], zones: ["Vancouver", "North Shore", "Burnaby / Tri-Cities", "Richmond"], glCodes: { Labour: "4000", Parts: "4100", "Per Agreement": "4200", "Truck Charge": "4300", Progress: "4500", Holdback: "2150" },
  equipmentTypes: ["Rooftop Unit", "Make-up Air Unit", "Boiler", "Domestic Hot Water Tank", "Heat Pump", "Split System", "Exhaust Fan", "Chiller", "Cooling Tower", "Pump", "Backflow Preventer", "Sump Pump",
    "Air Conditioning Unit", "Air Separator", "Backflow", "Boiler Pump", "Circulation Pump", "Duplex Sump Pump Station", "Electric Water Heater", "Expansion Tank", "Fan Coil", "HRV",
    "Pool Expansion Tank", "Pressure Reducing Valve", "Pressurization Fan", "Recirc Pump", "Supply Fan"],
  manufacturers: ["Trane", "Carrier", "Daikin", "Lennox", "York", "Lochinvar", "Viessmann", "A. O. Smith", "Bell & Gossett", "Greenheck", "Mitsubishi Electric"],
};
export let PST = DEFAULT_SETTINGS.pst;
export let GST = DEFAULT_SETTINGS.gst;
export let MARGIN_THRESHOLD = DEFAULT_SETTINGS.marginThreshold;
let MARGIN_BY_TYPE: Partial<Record<ContractType, number>> = {};
/** The GP% below which a job on this contract type is flagged (per-type setting, else the general one). */
export const marginThresholdFor = (type?: ContractType) => (type && MARGIN_BY_TYPE[type] != null ? MARGIN_BY_TYPE[type]! : MARGIN_THRESHOLD);
/** Recommended thresholds a new company starts with (HVAC norms 2026: service and maintenance ~40%+, installations
 *  ~25–30% on fully loaded cost). The demo keeps DEFAULT_SETTINGS so its numbers stay the same everywhere. */
export const RECOMMENDED_MARGINS: Pick<CalcSettings, "marginThreshold" | "marginThresholds"> = { marginThreshold: 0.4, marginThresholds: { Installation: 0.25 } };
export let LABOUR_COST = { ...DEFAULT_SETTINGS.labourCost };
export function applySettings(s: CalcSettings | undefined) {
  if (!s) return;
  PST = s.pst; GST = s.gst; MARGIN_THRESHOLD = s.marginThreshold; MARGIN_BY_TYPE = { ...(s.marginThresholds ?? {}) }; LABOUR_COST = { ...s.labourCost };
}

const TIME_MULT: Record<TimeType, number> = {
  Regular: 1, "OT 1.5": 1.5, "OT 2.0": 2, "Call Out 1.5": 1.5, "Call Out 2.0": 2,
};

/** Bind a verified import to the original record and its current crew. No names or contact details. */
export function assignmentKey(w: WorkOrder): string {
  const crew = w.roles.filter(r => TECH_ROLES.includes(r.type) && r.type !== "Service Coordinator")
    .sort((a,b) => a.id-b.id)
    .map(r => [r.id,r.type,r.personId,r.status,!!r.quoteOnly]);
  return JSON.stringify([w.id,w.kind,crew]);
}

export function verifiedProgress(w: WorkOrder) {
  const p = w.verifiedProgress;
  return p && !w.closed && !w.voided && p.assignmentKey === assignmentKey(w) ? p : undefined;
}

/** Never accept a new source status from a client or resurrect one after reassignment. */
export function retainProgress(before: WorkOrder | null, changed: WorkOrder): WorkOrder {
  if (!before?.verifiedProgress && !changed.verifiedProgress) return changed;
  const next = { ...changed, verifiedProgress: before ? verifiedProgress(before) : undefined };
  if (!verifiedProgress(next)) delete next.verifiedProgress;
  return next;
}

/**
 * WO status is derived from the statuses of tech roles (spec: "status is not set directly").
 * A crew with completed and outstanding assignments is incomplete.
 * Historical estimator roles belong to the quote, even after conversion.
 */
export function deriveStatus(wo: WorkOrder): WOStatus {
  if (wo.closed) return "Closed";
  const progress = verifiedProgress(wo);
  if (progress) return progress.status;
  const tech = wo.roles.filter((r) => (wo.kind === "QO" || !r.quoteOnly) && TECH_ROLES.includes(r.type) && r.type !== "Service Coordinator");
  const active = tech.filter((r) => r.status !== "Declined" && r.status !== "Holding" && r.status !== "Posted" && r.personId);
  if (active.length === 0) return "Unassigned";
  const has = (s: RoleStatus) => active.some((r) => r.status === s);
  if (active.every((r) => r.status === "Complete")) return "Complete";
  if (has("Incomplete")) return "Incomplete";
  if (has("Responding")) return "Responding";
  if (has("Complete")) return "Incomplete";
  return "Assigned";
}

/* ---------- Milestones (T-27) ---------- */
const REACHED: Record<WOStatus, ("assigned" | "responded" | "completed")[]> = {
  Unassigned: [], Assigned: ["assigned"], Responding: ["assigned", "responded"], Incomplete: ["assigned", "responded"], Complete: ["assigned", "responded", "completed"], Closed: [],
};
const qKey = (k: "assigned" | "responded" | "completed", quote: boolean): WoMilestone => (quote ? (`quote${k[0].toUpperCase()}${k.slice(1)}` as WoMilestone) : k);
type Stamps = Partial<Record<WoMilestone, Stamp>>;

/** First-time stamps for what this change reached. Stamps already on `before` win: a milestone is never moved. */
export function stampMilestones(before: WorkOrder | null, after: WorkOrder, at: string, by?: string, quoteBy?: string): WorkOrder {
  const m: Stamps = { ...(before?.milestones ?? {}) }; let changed = false;
  const put = (k: WoMilestone, who = by) => { if (!m[k]) { m[k] = who ? { at, by: who } : { at }; changed = true; } };
  const s = deriveStatus(after), s0 = before ? deriveStatus(before) : "Unassigned";
  if (s !== s0) for (const k of REACHED[s]) put(qKey(k, after.kind === "QO"));
  if (after.closed && !before?.closed) put("closed");
  if (after.quoteStatus !== before?.quoteStatus) {
    if (after.quoteStatus === "Sent") put("quoteSent");
    if (after.quoteStatus === "Approved") put("quoteApproved", quoteBy ?? by);
    if (after.quoteStatus === "Declined") put("quoteDeclined", quoteBy ?? by);
  }
  const same = JSON.stringify(after.milestones ?? {}) === JSON.stringify(m);
  return !changed && same ? after : { ...after, milestones: m };
}

const PORTAL_DECISION = /^Quote (approved|declined)(?: on portal)? by (.+?)(?: on portal)?(?: · .*)?$/;
/** Rebuild milestones from a record's history (for records saved before stamps existed). Existing stamps are kept. */
export function backfillMilestones(w: WorkOrder): WorkOrder {
  const m: Stamps = {};
  const put = (k: WoMilestone, at: string, by?: string) => { if (!m[k]) m[k] = by ? { at, by } : { at }; };
  const hist = [...(w.history ?? [])].filter((h) => typeof h?.at === "string" && typeof h.text === "string").sort((a, b) => a.at.localeCompare(b.at));
  let quote = w.kind === "QO" || hist.some((h) => h.text === "Approved quote converted to work order");
  for (const h of hist) {
    if (h.text === "Approved quote converted to work order") { quote = false; continue; }
    const st = /^WO status (\w+) → (\w+)$/.exec(h.text);
    if (st) { const to = st[2] as WOStatus; for (const k of REACHED[to] ?? []) put(qKey(k, quote), h.at, h.by); if (to === "Closed") put("closed", h.at, h.by); continue; }
    if (h.text.startsWith("Quote sent")) { put("quoteSent", h.at, h.by); continue; }
    const q = /^Quote → (Approved|Declined)$/.exec(h.text);
    if (q) { put(q[1] === "Approved" ? "quoteApproved" : "quoteDeclined", h.at, h.by); continue; }
    const p = PORTAL_DECISION.exec(h.text);
    if (p) put(p[1] === "approved" ? "quoteApproved" : "quoteDeclined", h.at, p[2]);
  }
  if (w.quoteSentAt) put("quoteSent", w.quoteSentAt);
  return { ...w, milestones: { ...m, ...(w.milestones ?? {}) } };
}

/** When the work order was first invoiced: its earliest invoice that isn't a credit note or cancelled. */
export function invoicedAt(woId: number, invoices: Invoice[]): string | undefined {
  return invoices.filter((i) => i.woId === woId && !i.credit && i.status !== "Cancelled").map((i) => i.date).sort()[0];
}

/** Next quote revision letter: none → B (the first issue is A), then C, D … Z. */
export const nextRevision = (r?: string) => (!r ? "B" : r >= "Z" ? "Z" : String.fromCharCode(r.charCodeAt(0) + 1));

export function typeCode(c: Contract | undefined, kind: "QO" | "WO") {
  if (!c) return `(?-?-${kind})`;
  const s = c.serviceType === "Hydronics" ? "Y" : c.serviceType[0];
  return `(${c.type[0]}-${s}-${kind})`;
}

export function contractName(c: Contract, orgName: string) {
  return `${c.type}-${c.serviceType} | ${orgName}${c.nameSuffix ? ` – ${c.nameSuffix}` : ""}`;
}

function personCost(p: Person | undefined) {
  return LABOUR_COST[p?.group ?? "Journeyman"];
}
/** The contract as this job prices it: per-job rate overrides replace the contract's rates (T-28). */
export function ratesFor(w: Pick<WorkOrder, "rateOverride">, c: Contract): Contract {
  const o = w.rateOverride; if (!o || (o.journeyman == null && o.apprentice == null)) return c;
  return { ...c, rates: { ...c.rates, ...(o.journeyman != null ? { journeyman: o.journeyman } : {}), ...(o.apprentice != null ? { apprentice: o.apprentice } : {}) } };
}
/** Building and contract can change only while the work order has no invoice (cancelled ones don't count). */
export const canRelink = (woId: number, invoices: Invoice[]) => !invoices.some((i) => i.woId === woId && i.status !== "Cancelled");

/**
 * Next free start for a technician (T-50): from now rounded up to the half hour, inside working hours (08:00–16:00,
 * weekdays), not overlapping their scheduled roles. After hours it moves to the next working morning. Local time.
 */
export function nextFreeSlot(personId: number | undefined, workOrders: WorkOrder[], now = new Date(), hours = 2): { start: string; end: string } {
  const DAY_START = 8, DAY_END = 16;
  const busy = personId == null ? [] : workOrders.flatMap((w) => w.roles).filter((r) => r.personId === personId && r.start && r.end && r.status !== "Declined" && r.status !== "Complete")
    .map((r) => [new Date(r.start!).getTime(), new Date(r.end!).getTime()] as const);
  const t = new Date(now); t.setSeconds(0, 0); const m = t.getMinutes(); t.setMinutes(m === 0 || m === 30 ? m : m < 30 ? 30 : 60);
  for (let i = 0; i < 2000; i++) {
    const wd = t.getDay(); const h = t.getHours() + t.getMinutes() / 60;
    if (wd === 0 || wd === 6 || h + hours > DAY_END) { t.setDate(t.getDate() + 1); t.setHours(DAY_START, 0, 0, 0); continue; }
    if (h < DAY_START) { t.setHours(DAY_START, 0, 0, 0); continue; }
    const s = t.getTime(), e = s + hours * 36e5;
    const clash = busy.find(([a, b]) => a < e && b > s);
    if (!clash) return { start: new Date(s).toISOString(), end: new Date(e).toISOString() };
    t.setTime(clash[1]); const mm = t.getMinutes(); if (mm % 30) t.setMinutes(mm + (30 - (mm % 30)), 0, 0);
  }
  return { start: t.toISOString(), end: new Date(t.getTime() + hours * 36e5).toISOString() };
}

/** Building search with * wildcards ("lyn*elem", "*plaza"): name, address or city. */
export function matchBuilding(q: string, b: Pick<Building, "name" | "address" | "city">) {
  const s = q.trim().toLowerCase(); if (!s) return true;
  const hay = `${b.name} ${b.address} ${b.city}`.toLowerCase();
  if (!s.includes("*")) return s.split(/\s+/).every((w) => hay.includes(w));
  const re = new RegExp(s.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*"));
  return re.test(b.name.toLowerCase()) || re.test(hay);
}

function personRate(p: Person | undefined, c: Contract) {
  return p?.group === "Apprentice" ? c.rates.apprentice : c.rates.journeyman;
}
/** Billable sell of one time entry at contract rates (no quote markup). */
export function timeSell(t: TimeEntry, p: Person | undefined, c: Contract) {
  return t.hours * personRate(p, c) * TIME_MULT[t.type];
}
export function timeRate(t: TimeEntry, p: Person | undefined, c: Contract) {
  return personRate(p, c) * TIME_MULT[t.type];
}

export function materialSell(m: MaterialEntry, c: Contract) {
  if (m.sellPrice != null) return m.sellPrice * m.qty;
  if (m.unitCost == null) return 0;
  const mk =
    m.type === "Subtrade" ? (c.type === "Installation" ? c.installationMarkup : c.subtradeMarkup)
    : c.type === "Installation" ? c.installationMarkup
    : c.materialMarkup;
  return m.unitCost * m.qty * (1 + mk);
}
export function materialCost(m: MaterialEntry, withPst: boolean) {
  if (m.unitCost == null) return 0;
  const base = m.unitCost * m.qty;
  return withPst && !m.pstExempt ? base * (1 + PST) : base;
}

export interface Econ {
  hours: number; labourCost: number; labourSell: number;
  matCost: number; matCostPst: number; matSell: number;
  totalCostPst: number; sell: number; margin: number | null;
  missingCost: number; // count of material lines without a cost
}

export function timeCost(t: TimeEntry, person:Person|undefined) {
  return t.hours * personCost(person) * TIME_MULT[t.type];
}
function econ(time: TimeEntry[], mats: MaterialEntry[], c: Contract, people: Person[] | ReadonlyMap<number, Person>, quoted: boolean, sellOverride?: number): Econ {
  const pm = Array.isArray(people) ? new Map(people.map((p) => [p.id, p])) : people;
  let hours = 0, labourCost = 0, labourSell = 0;
  for (const t of time) {
    const p = pm.get(t.personId);
    hours += t.hours;
    labourCost += timeCost(t,p);
    labourSell += t.hours * personRate(p, c) * TIME_MULT[t.type];
  }
  if (quoted) labourSell *= 1 + c.quoteMarkup;
  let matCost = 0, matCostPst = 0, matSell = 0, missingCost = 0;
  for (const m of mats) {
    matCost += materialCost(m, false);
    matCostPst += materialCost(m, true);
    matSell += materialSell(m, c);
    if (m.unitCost == null || m.unitCost === 0) missingCost++;
  }
  const totalCostPst = labourCost + matCostPst;
  const sell = sellOverride ?? labourSell + matSell;
  return {
    hours, labourCost, labourSell, matCost, matCostPst, matSell, totalCostPst, sell,
    margin: sell > 0 ? (sell - totalCostPst) / sell : null, missingCost,
  };
}

/** Contract parties: the roles grid, or older contracts' default people read as Property Contacts on new work orders only. */
export function contractRoles(c: Contract): ContractRole[] {
  return c.defaultRoles ?? (c.defaultRolePersonIds ?? []).map((personId) => ({ personId, type: "Property Contact" as const, active: true, newWOs: true, pm: false }));
}
/** Roles a new work order gets from its contract (GPP: only parties flagged for new WOs; PM WOs only those flagged for PM). */
export function rolesFromContract(c: Contract, kind: "new" | "pm", nid: () => number): Role[] {
  return contractRoles(c).filter((r) => r.active && (kind === "pm" ? r.pm : r.newWOs))
    .map((r) => ({ id: nid(), type: r.type, personId: r.personId, status: "Assigned" as RoleStatus }));
}
/** Time + materials at contract sell rates against the job's pre-authorized amount. */
export function preAuthCheck(wo: WorkOrder, c: Contract, people: Person[]): { limit: number; used: number; over: number } | null {
  if (!(wo.preAuth && wo.preAuth > 0)) return null;
  const used = econ(wo.time, wo.materials, c, people, false).sell;
  return { limit: wo.preAuth, used, over: Math.max(0, Math.round((used - wo.preAuth) * 100) / 100) };
}

export function economics(wo: WorkOrder, contract: Contract, people: Person[] | ReadonlyMap<number, Person>, invoices: Invoice[]) {
  const c = ratesFor(wo, contract);
  const quote = econ(wo.quotedTime, wo.quotedMaterials, c, people, true, wo.quotedSellOverride);
  const actual = econ(wo.time, wo.materials, c, people, false);
  const invoiced = invoices.filter((i) => i.woId === wo.id && i.status !== "Cancelled")
    .reduce((s, i) => s + invoiceSubtotal(i), 0);
  const billable = wo.billType === "Billable";
  // Finished jobs: invoiced amount is the truth. Jobs in progress (incl. progress billing): forecast at T&M sell.
  const done = wo.closed || deriveStatus(wo) === "Complete";
  const actualSell = !billable ? 0 : done && invoiced > 0 ? invoiced : Math.max(actual.sell, invoiced);
  const actualMargin = actualSell > 0 ? (actualSell - actual.totalCostPst) / actualSell : null;
  // WIP: cost of work not yet invoiced — GPP shows it with and without PST on parts (M-511).
  const wip = invoiced > 0 ? 0 : Math.max(0, actual.totalCostPst);
  const wipNoPst = invoiced > 0 ? 0 : Math.max(0, actual.labourCost + actual.matCost);
  return { quote, actual: { ...actual, sell: actualSell, margin: actualMargin }, invoiced, wip, wipNoPst };
}

type InvoiceAmounts = Pick<Invoice,"lines"> & Partial<Pick<Invoice,"id"|"woId"|"issuedAmounts">>;
export const invoiceLineKey = (i: InvoiceAmounts) => JSON.stringify(i.lines.map(l=>[l.amount,!!l.noGst]));
export function issuedAmounts(i: InvoiceAmounts) {
  const v = i.issuedAmounts;
  if (!v || v.invoiceId !== i.id || v.woId !== i.woId || v.lineKey !== invoiceLineKey(i)) return undefined;
  if (![v.subtotal,v.tax,v.total].every(Number.isSafeInteger) || v.subtotal + v.tax !== v.total) return undefined;
  return v;
}
export const invoiceSubtotal = (i: InvoiceAmounts) => {
  const original = issuedAmounts(i);
  return original ? original.subtotal / 100 : i.lines.reduce((s, l) => s + l.amount, 0);
};
export function invoiceRounding(i: InvoiceAmounts) {
  const original = issuedAmounts(i);
  return original ? (original.subtotal - i.lines.reduce((s,l)=>s+Math.round(l.amount*100),0)) / 100 : 0;
}
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
/** GST on the taxable lines only, rounded once per invoice (T-26). */
export const invoiceGst = (i: InvoiceAmounts, rate = GST) => {
  const original = issuedAmounts(i);
  if (original) return original.tax / 100;
  // Round the magnitude once, then restore the sign so a credit reverses its invoice.
  const cents = i.lines.reduce((s,l)=>s+(l.noGst?0:Math.round(l.amount*100)),0);
  const tax = Math.round(Math.abs(cents)*rate);
  return tax && cents < 0 ? -tax/100 : tax/100;
};
export const invoiceTotal = (i: InvoiceAmounts, rate = GST) => {
  const original = issuedAmounts(i);
  return original ? original.total / 100 : round2(invoiceSubtotal(i) + invoiceGst(i, rate));
};
/** A line's amount from quantity × rate. */
export const lineAmount = (qty: number, rate: number) => round2(qty * rate);

export const money = (n: number) =>
  n.toLocaleString("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
export const money2 = (n: number) =>
  n.toLocaleString("en-CA", { style: "currency", currency: "CAD", minimumFractionDigits: 2 });
export const pct = (n: number | null) => (n == null ? "—" : `${(n * 100).toFixed(1)}%`);

export function fmtDate(iso?: string) {
  if (!iso) return "—";
  // Calendar dates have no UTC offset. Keep them on the selected local day.
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + "T12:00:00" : iso);
  return d.toLocaleDateString("en-CA", { month: "short", day: "numeric" });
}
export function fmtDateTime(iso?: string) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("en-CA", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}
export function relTime(iso: string, now = new Date()) {
  const diff = (now.getTime() - new Date(iso).getTime()) / 36e5;
  if (diff < 0) { const f = -diff; return f < 1 ? `in ${Math.max(1, Math.round(f * 60))}m` : f < 24 ? `in ${Math.round(f)}h` : `in ${Math.round(f / 24)}d`; }
  if (diff < 1) return `${Math.max(1, Math.round(diff * 60))}m ago`;
  if (diff < 24) return `${Math.round(diff)}h ago`;
  return `${Math.round(diff / 24)}d ago`;
}

/**
 * Progress billing position for a work order.
 * value: firm-price → quoted sell; estimate → max(quoted, T&M actual).
 * gross: sum of "Progress"/"Work Noted Above"/labour/parts lines on non-cancelled invoices (before holdback).
 */
/** M-506 (GPP "Create Invoice"): invoice lines built from the job's actuals — labour per person and time type at contract
 *  rates (qty × rate), each material at its sell price — less anything already billed on the work order. */
export function actualsInvoiceLines(wo: WorkOrder, c: Contract, people: Person[], invoices: Invoice[]): Invoice["lines"] {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const lab = new Map<string, { p?: Person; type: TimeEntry["type"]; hours: number; rate: number }>();
  for (const t of wo.time) {
    if (!(t.hours > 0)) continue;
    const p = people.find((x) => x.id === t.personId); const rate = r2(timeRate(t, p, c)); const k = `${t.personId}|${t.type}|${rate}`;
    const g = lab.get(k) ?? { p, type: t.type, hours: 0, rate }; g.hours += t.hours; lab.set(k, g);
  }
  const lines: Invoice["lines"] = [...lab.values()].map((g) => ({ kind: "Labour" as const, description: `${g.p?.group === "Apprentice" ? "Apprentice" : "Journeyman"}${g.p ? ` (${g.p.name})` : ""}${g.type !== "Regular" ? ` · ${g.type}` : ""}`,
    qty: r2(g.hours), rate: g.rate, amount: r2(g.hours * g.rate) }));
  for (const m of wo.materials) {
    if (!(m.qty > 0)) continue; const total = r2(materialSell(m, c)); if (!total) continue;
    const rate = r2(total / m.qty); // amount must equal qty × rate (server rule), so it follows the rounded rate
    lines.push({ kind: "Parts", description: m.item || m.type, qty: m.qty, rate, amount: r2(m.qty * rate) });
  }
  if (!lines.length) lines.push({ kind: "Work Noted Above", description: "Per work performed", amount: 0 });
  const billed = r2(billing(wo, c, people, invoices).gross);
  if (billed > 0) lines.push({ kind: "Less previous billing", description: "Less billings to date", amount: -billed });
  return lines;
}
export function billing(wo: WorkOrder, c: Contract, people: Person[], invoices: Invoice[]) {
  const e = economics(wo, c, people, invoices);
  const quoted = e.quote.sell;
  const value = wo.estimate === "Estimate" ? Math.max(quoted, e.actual.sell) : quoted || e.actual.sell;
  const live = invoices.filter((i) => i.woId === wo.id && i.status !== "Cancelled");
  let gross = 0, held = 0, released = 0;
  for (const i of live) for (const l of i.lines) {
    if (l.kind === "Holdback") held += -l.amount;
    else if (l.kind === "Holdback release") released += l.amount;
    else if (l.kind === "Less previous billing") gross += l.amount; // negative: offsets the full-value line on a final invoice
    else gross += l.amount;
  }
  return { value, gross, held, released, outstandingHoldback: held - released, remaining: Math.max(0, value - gross), pct: value > 0 ? gross / value : 0, count: live.filter((i) => i.progress).length };
}

/** Time off covering `date` (YYYY-MM-DD) for a person, including company-wide stat holidays (personId 0). */
/** Only approved time off (or office entries with no status) blocks scheduling; requests wait for a decision. */
export const timeOffBlocks = (t: { status?: string }) => !t.status || t.status === "Approved";
type OffLike = { personId: number; start: string; end: string; kind: string; note?: string; status?: string; startTime?: string; endTime?: string };
const hm = (s?: string) => (s && /^\d{2}:\d{2}$/.test(s) ? Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)) : null);
/** Minutes after midnight [from, to) that a time off covers on a date (M-221 partial days), or null when it doesn't touch the date. */
export function offWindow(t: OffLike, date: string): [number, number] | null {
  if (date < t.start || date > t.end) return null;
  return [date === t.start ? hm(t.startTime) ?? 0 : 0, date === t.end ? hm(t.endTime) ?? 1440 : 1440];
}
/** True when the time off covers only part of the date. */
export const offPartial = (t: OffLike, date: string) => { const w = offWindow(t, date); return !!w && (w[0] > 0 || w[1] < 1440); };
/** "13:00–24:00" style label for the part of a date that is off. */
export const offHours = (t: OffLike, date: string) => { const w = offWindow(t, date); const f = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; return w ? `${f(w[0])}–${f(w[1])}` : ""; };
/** Time off that overlaps a booking from startMin to endMin (minutes after midnight) on a date: a partial day leaves the rest of the day free. */
export function offDuring(timeOff: OffLike[], personId: number, date: string, startMin: number, endMin: number) {
  return timeOff.filter(timeOffBlocks).find((t) => { if (t.personId !== personId && t.personId !== 0) return false; const w = offWindow(t, date); return !!w && startMin < w[1] && endMin > w[0]; });
}
export function offOn<T extends OffLike>(timeOff: T[], personId: number, date: string) {
  timeOff = timeOff.filter(timeOffBlocks);
  return timeOff.find((t) => (t.personId === personId || t.personId === 0) && t.start <= date && date <= t.end);
}
/** M-629: only the task's creator removes it (GPP), or someone who manages users. Older tasks fall back to the creator's name. */
export const canDeleteTask = (t: { createdById?: number; createdBy?: string }, me: { id: number; name?: string }, admin: boolean) =>
  admin || (t.createdById != null ? t.createdById === me.id : !!me.name && t.createdBy === me.name);
/** M-492: which detail tables an invoice prints. A print link's &detail=1/0 wins, then the invoice's own choice, then the
 *  contract (invoiceDetail, less the labour or materials table it leaves out). */
export function invoiceDetailParts(inv: { detail?: "none" | "labour" | "materials" | "both" }, c: { invoiceDetail?: boolean; invoiceNoLabourDetail?: boolean; invoiceNoMaterialDetail?: boolean } | undefined, forced?: boolean) {
  if (forced != null) return { labour: forced, parts: forced };
  if (inv.detail) return { labour: inv.detail === "labour" || inv.detail === "both", parts: inv.detail === "materials" || inv.detail === "both" };
  const on = !!c?.invoiceDetail;
  return { labour: on && !c?.invoiceNoLabourDetail, parts: on && !c?.invoiceNoMaterialDetail };
}
/** M-489: the PO an invoice is billed under: its own, else the work order's. */
export const invoicePo = (i: { po?: string } | undefined, w: { po?: string } | undefined) => i?.po?.trim() || w?.po?.trim() || undefined;
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Quick date entry: "t" today, "tm" tomorrow, "+3" in 3 days, "+2w" in 2 weeks, "mon".."sun" next weekday, "15" the 15th (this or next month), or ISO. */
export function quickDate(input: string, now = new Date()): string | null {
  const v = input.trim().toLowerCase();
  if (!v) return null;
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const out = (x: Date) => ymd(x);
  if (v === "t" || v === "today") return out(d);
  if (v === "tm" || v === "tomorrow") { d.setDate(d.getDate() + 1); return out(d); }
  let m = v.match(/^\+(\d{1,3})\s*([dwm]?)$/);
  if (m) { const n = Number(m[1]); if (m[2] === "w") d.setDate(d.getDate() + 7 * n); else if (m[2] === "m") d.setMonth(d.getMonth() + n); else d.setDate(d.getDate() + n); return out(d); }
  const days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const wi = days.indexOf(v.slice(0, 3));
  if (wi >= 0 && /^[a-z]+$/.test(v)) { const add = ((wi - d.getDay() + 7) % 7) || 7; d.setDate(d.getDate() + add); return out(d); }
  m = v.match(/^(\d{1,2})$/);
  if (m) { const day = Number(m[1]); if (day < 1 || day > 31) return null; const x = new Date(d.getFullYear(), d.getMonth(), day); if (x < d) x.setMonth(x.getMonth() + 1); return out(x); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v).getTime())) return v;
  return null;
}

/** Card-on-file state: "expired", "soon" (expires this month or next), or null. */
export function cardState(c?: { expires: string }, now = new Date()): "expired" | "soon" | null {
  if (!c?.expires || !/^\d{4}-\d{2}$/.test(c.expires)) return null;
  const [y, m] = c.expires.split("-").map(Number);
  const months = (y - now.getFullYear()) * 12 + (m - 1 - now.getMonth()); // 0 = this month
  if (months < 0) return "expired";
  return months <= 1 ? "soon" : null;
}

/* ---------- Access groups ---------- */
export const PERMS = [
  ["invoices.edit", "Create and edit draft invoices"],
  ["invoices.approve", "Approve, send and close invoices"],
  ["payroll.approve", "View pay rates, approve hours and export gross payroll"],
  ["invoices.credit", "Raise credit notes"],
  ["quotes.send", "Send quotes to customers"],
  ["schedule.others", "Schedule and reassign anyone"],
  ["schedule.self", "Self-schedule onto own row"],
  ["timeoff.approve", "Approve or reject time off"],
  ["issues.manage", "Manage all issues and safety reports"],
  ["office.records", "Edit customers, buildings, notices, procedures, knowledge base, maintenance profiles"],
  ["pricebook.edit", "Edit the price book"],
  ["contracts.edit", "Edit contracts, rates and budgets"],
  ["maintenance.fees", "Change fixed maintenance fees"],
  ["records.merge", "Merge duplicate customers and buildings"],
  ["audit.view", "See the activity log and usage metrics"],
  ["users.manage", "Manage user accounts and access groups"],
  ["settings.edit", "Change settings, taxes and documents"],
  ["notes.private", "Read and write private (management-only) notes"],
] as const;
export type Perm = (typeof PERMS)[number][0];
const ALL = PERMS.map((p) => p[0]) as Perm[];
const OFFICE_BASE: Perm[] = ["invoices.edit", "quotes.send", "schedule.others", "schedule.self", "timeoff.approve", "issues.manage", "office.records", "pricebook.edit"];
/** What each built-in role can do when the user is not in a custom access group. */
export const ROLE_PERMS: Record<string, Perm[]> = {
  dispatcher: OFFICE_BASE, coordinator: [...OFFICE_BASE, "invoices.credit"], manager: ALL, ceo: ALL, tech: [], customer: [],
};
/** `ownWorkOnly`: the login sees only work orders it is on, and their sites (GPP "Contractor"); for the Tech role. */
export interface AccessGroup { id: string; name: string; perms: Perm[]; ownWorkOnly?: boolean }
/**
 * GPP security group → Plenum login (T-21). Role = built-in role; group = access group to create (Admin › Access groups)
 * with these permissions. Used for the cutover checklist and shown in Admin.
 */
export const GPP_GROUPS: { gpp: string; role: string; group?: { name: string; perms: Perm[]; ownWorkOnly?: boolean }; note: string }[] = [
  { gpp: "System Admin", role: "manager", note: "Everything, incl. users and settings" },
  { gpp: "Manager", role: "manager", note: "Everything" },
  { gpp: "Office Staff", role: "dispatcher", note: "Dispatch, records, invoices draft, quotes" },
  { gpp: "Invoicing", role: "coordinator", group: { name: "Invoicing", perms: ["invoices.edit", "invoices.approve", "invoices.credit", "office.records"] }, note: "Invoice review, approve, credits" },
  { gpp: "Accounting Clerk", role: "coordinator", group: { name: "Accounting clerk", perms: ["invoices.edit", "invoices.approve", "invoices.credit", "audit.view"] }, note: "Invoices and exports, no scheduling" },
  { gpp: "Estimator", role: "coordinator", group: { name: "Estimator", perms: ["quotes.send", "office.records", "pricebook.edit"] }, note: "Quotes and price book" },
  { gpp: "Field Leader", role: "tech", group: { name: "Field leader", perms: ["schedule.self", "quotes.send"] }, note: "Tech who self-schedules and sends quotes" },
  { gpp: "Technician", role: "tech", note: "Own jobs on the phone" },
  { gpp: "Contractor", role: "tech", group: { name: "Contractor", perms: [], ownWorkOnly: true }, note: "Sees only work orders they are on" },
  { gpp: "Vacation Manager", role: "dispatcher", group: { name: "Vacation manager", perms: ["timeoff.approve", "schedule.others"] }, note: "Approves time off" },
  { gpp: "Posted Issues Manager", role: "dispatcher", group: { name: "Issues manager", perms: ["issues.manage", "office.records"] }, note: "Manages all issues" },
  { gpp: "Safety Manager", role: "dispatcher", group: { name: "Safety manager", perms: ["issues.manage", "audit.view"] }, note: "Safety issues and audit; lone-worker alerts via Settings" },
  { gpp: "Instructor", role: "tech", note: "Training: use the test copy (Admin › Test copy)" },
  { gpp: "Guest", role: "tech", group: { name: "Guest (read only)", perms: [], ownWorkOnly: true }, note: "Read-mostly; sees only jobs they are put on" },
  { gpp: "Customer", role: "customer", note: "Customer portal login" },
  { gpp: "Programmer", role: "manager", note: "No equivalent needed: platform support has its own access" },
  { gpp: "System", role: "—", note: "Source system account: not migrated" },
];
/** Effective permissions. Management roles always keep users.manage + settings.edit so nobody can lock the company out. */
export function effectivePerms(role: string, groupId: string | null | undefined, groups: AccessGroup[] | undefined): Perm[] {
  if (role === "customer") return [];
  const g = groupId ? groups?.find((x) => x.id === groupId) : undefined;
  const base = g ? g.perms.filter((p) => ALL.includes(p)) : ROLE_PERMS[role] ?? [];
  return role === "manager" || role === "ceo" ? [...new Set([...base, "users.manage", "settings.edit"] as Perm[])] : base;
}

/** Quote follow-up state: "chase" (sent, no decision for N days), "expiring" (≤3 days left), "expired", "stale-draft" (draft/pricing older than 5 days), or null. */
export function quoteFollowUp(q: { kind: string; quoteStatus?: string; quoteSentAt?: string; validUntil?: string; createdAt: string; closed?: boolean; followUps?: { at: string }[] }, days = 7, now = new Date()): "chase" | "expiring" | "expired" | "stale-draft" | null {
  if (q.kind !== "QO" || q.closed) return null;
  const today = ymd(now);
  if (q.quoteStatus === "Sent") {
    if (q.validUntil && q.validUntil < today) return "expired";
    if (q.validUntil && (new Date(q.validUntil + "T23:59:59").getTime() - now.getTime()) < 3 * 864e5) return "expiring";
    // M-127: a logged follow-up restarts the clock.
    const last = [q.quoteSentAt, ...(q.followUps ?? []).map((f) => f.at)].filter(Boolean).sort().pop();
    if (last && now.getTime() - new Date(last).getTime() > days * 864e5) return "chase";
  }
  if ((q.quoteStatus === "Draft" || q.quoteStatus === "Pricing") && now.getTime() - new Date(q.createdAt).getTime() > 5 * 864e5) return "stale-draft";
  return null;
}

/* ---------- Offline: three-way merge of a work order ---------- */
type Rec = Record<string, unknown>;
const J = (x: unknown) => JSON.stringify(x ?? null);
const BY_ID = ["time", "materials", "history", "quotedTime", "quotedMaterials", "roles"] as const;
/** Apply list edits made between base→mine onto theirs, matched by item id: additions, edits and removals. */
function mergeList(base: { id: number }[] = [], mine: { id: number }[] = [], theirs: { id: number }[] = []) {
  const b = new Map(base.map((x) => [x.id, x])); const m = new Map(mine.map((x) => [x.id, x]));
  let out = theirs.filter((x) => !(b.has(x.id) && !m.has(x.id)));                         // I deleted it
  out = out.map((x) => (m.has(x.id) && b.has(x.id) && J(m.get(x.id)) !== J(b.get(x.id)) ? m.get(x.id)! : x)); // I edited it
  for (const x of mine) if (!b.has(x.id) && !out.some((y) => y.id === x.id)) out.push(x);  // I added it
  return out;
}
/**
 * Rebase offline edits onto the server's newer copy. base = what the device last got from the server,
 * mine = the device's edited copy, theirs = the server's current copy. Lists merge item-by-item;
 * other fields take my value only where I changed it; checklist ticks are kept from both sides.
 */
export function rebaseWorkOrder<T extends object>(baseIn: T, mineIn: T, theirsIn: T): T {
  const base = baseIn as unknown as Rec, mine = mineIn as unknown as Rec, theirs = theirsIn as unknown as Rec;
  const out: Rec = structuredClone(theirs);
  for (const k of BY_ID) if (J(mine[k]) !== J(base[k])) out[k] = mergeList(base[k] as { id: number }[], mine[k] as { id: number }[], theirs[k] as { id: number }[]);
  if (Array.isArray(out.history)) (out.history as { at: string }[]).sort((a, c) => c.at.localeCompare(a.at));
  if (J(mine.checklists) !== J(base.checklists)) {
    type CL = { procedureId: number; items: { text: string; done: boolean }[] };
    const t = (theirs.checklists as CL[] | undefined) ?? []; const m = (mine.checklists as CL[] | undefined) ?? [];
    out.checklists = [...t.map((c) => { const mc = m.find((x) => x.procedureId === c.procedureId); return mc ? { ...c, items: c.items.map((it, i) => ({ ...it, done: it.done || !!mc.items[i]?.done })) } : c; }),
      ...m.filter((c) => !t.some((x) => x.procedureId === c.procedureId))];
  }
  // Per-unit tasks: units I changed offline win; within a unit, items I changed win (two techs on different units both keep theirs).
  if (J(mine.unitChecks) !== J(base.unitChecks)) {
    type UC = Record<string, UnitCheck>;
    const b = (base.unitChecks as UC | undefined) ?? {}, m = (mine.unitChecks as UC | undefined) ?? {}, t = (theirs.unitChecks as UC | undefined) ?? {};
    const merged: UC = { ...t };
    for (const [k, mu] of Object.entries(m)) {
      if (J(mu) === J(b[k])) continue;
      const tu = t[k];
      merged[k] = !tu || J(tu) === J(b[k]) ? mu : { ...tu, items: tu.items.map((it, i) => (J(mu.items[i]) !== J(b[k]?.items[i]) && mu.items[i] ? mu.items[i] : it)) };
    }
    out.unitChecks = merged;
  }
  for (const k of Object.keys({ ...base, ...mine })) {
    if ((BY_ID as readonly string[]).includes(k) || k === "checklists" || k === "unitChecks" || k === "_v") continue;
    if (J(mine[k]) !== J(base[k])) out[k] = mine[k];
  }
  return out as unknown as T;
}

/* ---------- Plans (multi-company) ---------- */
/** Seat limits per plan; prices are set when a payment provider is connected. null = unlimited. */
export const PLANS: Record<string, { label: string; seats: number | null; blurb: string }> = {
  trial: { label: "Free trial", seats: 5, blurb: "14 days, up to 5 staff logins" },
  starter: { label: "Starter", seats: 5, blurb: "Up to 5 staff logins" },
  team: { label: "Team", seats: 15, blurb: "Up to 15 staff logins" },
  business: { label: "Business", seats: null, blurb: "Unlimited staff logins" },
  demo: { label: "Demo", seats: null, blurb: "Demonstration company" },
};

/* ---------- Tasks per piece of equipment ---------- */
/** "Measure pre-charge pressure [psi 12–15]" → a reading in psi, expected 12–15. "[A ≤ 8]", "[°F ≥ 120]", "[psi]" also work. */
export function parseStep(step: string): { text: string; unit?: string; min?: number; max?: number } {
  const m = step.match(/^(.*?)\s*\[([^\]]+)\]\s*$/);
  if (!m) return { text: step };
  const inner = m[2].trim();
  const r = inner.match(/^(.*?)\s*(-?\d+(?:\.\d+)?)\s*[–-]\s*(-?\d+(?:\.\d+)?)$/);
  if (r) return { text: m[1], unit: r[1].trim() || undefined, min: Number(r[2]), max: Number(r[3]) };
  const lt = inner.match(/^(.*?)\s*(?:≤|<=|<)\s*(-?\d+(?:\.\d+)?)$/); if (lt) return { text: m[1], unit: lt[1].trim() || undefined, max: Number(lt[2]) };
  const gt = inner.match(/^(.*?)\s*(?:≥|>=|>)\s*(-?\d+(?:\.\d+)?)$/); if (gt) return { text: m[1], unit: gt[1].trim() || undefined, min: Number(gt[2]) };
  return { text: m[1], unit: inner };
}
export const outOfRange = (v: number | null | undefined, min?: number, max?: number) => v != null && ((min != null && v < min) || (max != null && v > max));
export const specText = (min?: number, max?: number, unit?: string) =>
  min != null && max != null ? `${min}–${max}${unit ? " " + unit : ""}` : max != null ? `≤ ${max}${unit ? " " + unit : ""}` : min != null ? `≥ ${min}${unit ? " " + unit : ""}` : "";

const norm = (t: string) => t.trim().toLowerCase().replace(/\s+/g, " ");
/** The procedure for a type of equipment (by name or alias). */
export function procedureForType(procs: Procedure[], type: string | undefined): Procedure | undefined {
  if (!type) return undefined;
  const t = norm(type);
  return procs.find((p) => p.equipmentType && norm(p.equipmentType) === t) ?? procs.find((p) => p.aliases?.some((a) => norm(a) === t));
}
/** A fresh task list for one unit, from its procedure. */
export function newUnitCheck(p: Procedure): UnitCheck {
  return { procedureId: p.id, name: p.name, items: p.steps.map((st) => { const x = parseStep(st); return { text: x.text, done: false, ...(x.unit !== undefined || x.min != null || x.max != null ? { unit: x.unit, min: x.min, max: x.max, value: null } : {}) }; }) };
}
export const unitDone = (c?: UnitCheck) => !!c && c.items.length > 0 && c.items.every((i) => i.done);
/** Visit progress: units whose tasks are all done / units that have tasks. */
export function unitProgress(w: WorkOrder, typeOf: (eqId: number) => string | undefined, procs: Procedure[]) {
  const withTasks = w.equipmentIds.filter((id) => procedureForType(procs, typeOf(id)));
  return { done: withTasks.filter((id) => unitDone(w.unitChecks?.[id])).length, total: withTasks.length,
    out: Object.values(w.unitChecks ?? {}).reduce((a, c) => a + c.items.filter((i) => i.out).length, 0) };
}

/** Starting PM tasks per equipment type (Allied's list for technician training, May 2025). Readings carry units. */
export const PM_LIBRARY: Omit<Procedure, "id">[] = [
  { name: "Air conditioning unit PM", equipmentType: "Air Conditioning Unit", steps: ["Check and record refrigerant levels [psi]", "Clean condenser and evaporator coils", "Replace air filters"] },
  { name: "Air separator PM", equipmentType: "Air Separator", steps: ["Inspect for trapped air or corrosion", "Check automatic air vent operation", "Flush debris if isolation valves are present"] },
  { name: "Backflow test", equipmentType: "Backflow", steps: ["Perform certified backflow testing", "Record pressure differential reading [psi]", "Flush system after testing"] },
  { name: "Boiler PM", equipmentType: "Boiler", aliases: ["Heating Boiler"], steps: ["Clean heat exchanger and burner", "Test flame sensor and ignitor", "Verify operation of all safety controls", "System pressure [psi]", "Temperature setting [°F]", "Record combustion efficiency [%]"] },
  { name: "Boiler pump PM", equipmentType: "Boiler Pump", steps: ["Inspect for leaks at shaft seal", "Test for abnormal vibration or noise"] },
  { name: "Circulation pump PM", equipmentType: "Circulation Pump", steps: ["Check amperage draw [A]", "Inspect gaskets and flanges for leaks", "Confirm correct flow direction"] },
  { name: "Duplex sump pump station PM", equipmentType: "Duplex Sump Pump Station", steps: ["Test alternator control", "Check float switch operation", "Flush out sump pit and test both pumps"] },
  { name: "Electric water heater PM", equipmentType: "Electric Water Heater", steps: ["Test upper and lower heating elements", "Inspect anode rod (if accessible)", "Drain and flush to remove sediment"] },
  { name: "Exhaust fan PM", equipmentType: "Exhaust Fan", steps: ["Inspect and clean blades", "Check belt tension and wear", "Lubricate motor (if applicable)"] },
  { name: "Expansion tank PM", equipmentType: "Expansion Tank", steps: ["Measure pre-charge pressure [psi]", "Inspect tank for corrosion", "Verify proper installation and isolation valve operation"] },
  { name: "Fan coil PM", equipmentType: "Fan Coil", steps: ["Clean or replace filters", "Test for proper heating/cooling output", "Inspect condensate line and pan"] },
  { name: "HRV PM", equipmentType: "HRV", aliases: ["Heat Recovery Ventilator"], steps: ["Clean or replace core and filters", "Verify balanced airflow", "Inspect duct connections and seals"] },
  { name: "Pool expansion tank PM", equipmentType: "Pool Expansion Tank", steps: ["Confirm pre-charge pressure [psi]", "Test diaphragm integrity", "Check for corrosion and leaks"] },
  { name: "Pressure reducing valve PM", equipmentType: "Pressure Reducing Valve", aliases: ["PRV"], steps: ["Inlet pressure [psi]", "Outlet pressure [psi]", "Inspect for weeping or leaks", "Confirm setting against spec"] },
  { name: "Pressurization fan PM", equipmentType: "Pressurization Fan", steps: ["Measure system pressure differential [in. w.c.]", "Inspect motor and housing", "Check fan speed and direction"] },
  { name: "Recirc pump PM", equipmentType: "Recirc Pump", steps: ["Test for proper operation via thermostat", "Check timer or controller setting", "Listen for noise indicating wear"] },
  { name: "Supply fan PM", equipmentType: "Supply Fan", steps: ["Check VFD or contactor operation", "Inspect shaft alignment", "Clean filters and confirm airflow direction"] },
];

/* ---------- Purchasing (materials) ---------- */
export type MatStage = "to-order" | "ordered" | "pickup" | "received" | "untracked";
export function materialStage(m: ME): MatStage {
  switch (m.status) {
    case "On hold": return "untracked";
    case "Tech to Order": case "Office to Order": return "to-order";
    case "Ordered-Tech": case "Ordered-Office": return "ordered";
    case "Tech to Pickup": return "pickup";
    case "Taken from Truck": case "Tech Received": case "Office Received": return "received";
    default: return m.received ? "received" : "untracked";
  }
}
/** GPP parts counter (to order / on order / in) over a work order's tracked material lines (M-532). */
export function partsCount(ms: ME[]) {
  const n = { order: 0, onOrder: 0, ready: 0 };
  for (const m of ms) { const st = materialStage(m); if (st === "to-order") n.order++; else if (st === "ordered") n.onOrder++; else if (st === "pickup" || (st === "received" && m.status)) n.ready++; }
  return { ...n, any: n.order + n.onOrder + n.ready > 0 };
}
export const etaLate = (m: ME, today = ymd(new Date())) => materialStage(m) === "ordered" && !!m.eta && m.eta < today;
/** Bought from a supplier (not truck stock): needs the supplier's invoice to be reconciled. */
export const needsBill = (m: ME) => m.status !== "Taken from Truck" && !/from Stock/i.test(m.type) && materialStage(m) === "received" && !m.paidByCard;
/** Apply a status, stamping order / receipt dates the first time. */
export function withStatus(m: ME, status: MaterialStatus, now = new Date()): ME {
  const d = ymd(now);
  const next: ME = { ...m, status };
  if (status.startsWith("Ordered") && !m.orderedAt) next.orderedAt = d;
  if (["Taken from Truck", "Tech Received", "Office Received"].includes(status) && !m.received) next.received = d;
  return next;
}
export const DEFAULT_BILL = { billAccounts: {} as Record<string, string>, billTaxCode: "GST/PST BC", billTaxCodeExempt: "GST", billTermsDays: 30 };
/**
 * QuickBooks bill import rows (same columns as GPP's "QuickBooks Export - Bill"): one bill per supplier invoice,
 * one line per material. Amounts before tax; the tax code tells QuickBooks which taxes apply.
 */
export function billRows(items: { m: ME; woId: number; site: string; unit?: string; supplier?: string }[], q: { dateFormat: string } & Partial<typeof DEFAULT_BILL>) {
  const cfg = { ...DEFAULT_BILL, ...q };
  const fmt = (iso: string) => { const [y, mo, d] = iso.slice(0, 10).split("-"); return q.dateFormat === "MM/dd/yyyy" ? `${mo}/${d}/${y}` : q.dateFormat === "yyyy-MM-dd" ? `${y}-${mo}-${d}` : `${d}/${mo}/${y}`; };
  const due = (iso: string) => new Date(Date.parse(iso.slice(0, 10) + "T12:00:00Z") + cfg.billTermsDays * 864e5).toISOString().slice(0, 10);
  return items.filter(({ m }) => m.vendorInvoice && m.unitCost != null).map(({ m, woId, site, unit, supplier }) => {
    const date = m.vendorInvoiceDate ?? m.received ?? ymd(new Date());
    return [m.vendorInvoice!, supplier ?? m.vendor ?? "", fmt(date), fmt(due(date)), `Net ${cfg.billTermsDays}`, unit ?? "", `WO #${woId} · ${site}`,
      cfg.billAccounts[m.type] ?? "Job Materials", `${m.qty} × ${m.item}`, (Math.round(m.qty * (m.unitCost ?? 0) * 100) / 100).toFixed(2), m.pstExempt ? cfg.billTaxCodeExempt : cfg.billTaxCode];
  });
}
/** The supplier organization a material line was bought from: the picked one, else a Supplier org whose name or vendor
 *  code matches the free text (lines entered before suppliers were organizations, T-18). */
export function supplierOrg(m: Pick<ME, "vendor" | "vendorOrgId">, orgs: Org[]): Org | undefined {
  if (m.vendorOrgId) return orgs.find((o) => o.id === m.vendorOrgId);
  const v = m.vendor?.trim().toLowerCase(); if (!v) return undefined;
  const sup = orgs.filter((o) => o.category === "Supplier");
  return sup.find((o) => o.vendorCode?.toLowerCase() === v) ?? sup.find((o) => o.name.toLowerCase() === v) ?? sup.find((o) => o.name.toLowerCase().replace(/\s*\(.*\)$/, "") === v);
}
/** What the bill's Supplier column says: the org's vendor code, else its name, else the free text. */
export const billSupplier = (m: Pick<ME, "vendor" | "vendorOrgId">, orgs: Org[]) => { const o = supplierOrg(m, orgs); return o ? (o.vendorCode?.trim() || o.name) : (m.vendor ?? ""); };
export const BILL_HEADERS = ["BillNo", "Supplier", "BillDate", "DueDate", "Terms", "Location", "Memo", "Account", "LineDescription", "LineAmount", "LineTaxCode"];

/* ---------- Statutory holidays (British Columbia) ---------- */
function easter(y: number) { // Anonymous Gregorian algorithm
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
const nthWeekday = (y: number, m: number, wd: number, n: number) => { const d = new Date(Date.UTC(y, m - 1, 1)); d.setUTCDate(1 + ((wd - d.getUTCDay() + 7) % 7) + (n - 1) * 7); return d; };
/** BC general holidays (Employment Standards Act) for a year. */
export function bcStatHolidays(y: number): { date: string; name: string }[] {
  const gf = easter(y); gf.setUTCDate(gf.getUTCDate() - 2);
  const victoria = new Date(Date.UTC(y, 4, 24)); victoria.setUTCDate(24 - ((victoria.getUTCDay() + 6) % 7)); // Monday on or before May 24
  return [
    { date: `${y}-01-01`, name: "New Year's Day" }, { date: iso(nthWeekday(y, 2, 1, 3)), name: "Family Day" }, { date: iso(gf), name: "Good Friday" },
    { date: iso(victoria), name: "Victoria Day" }, { date: `${y}-07-01`, name: "Canada Day" }, { date: iso(nthWeekday(y, 8, 1, 1)), name: "B.C. Day" },
    { date: iso(nthWeekday(y, 9, 1, 1)), name: "Labour Day" }, { date: `${y}-09-30`, name: "National Day for Truth and Reconciliation" },
    { date: iso(nthWeekday(y, 10, 1, 2)), name: "Thanksgiving Day" }, { date: `${y}-11-11`, name: "Remembrance Day" }, { date: `${y}-12-25`, name: "Christmas Day" },
  ];
}

/* ---------- Overtime / call-out classification ---------- */
/**
 * Split hours worked on a day into pay types (GPP's classes): Mon–Fri first 8 h Regular, 8–12 h OT 1.5, over 12 h OT 2.0;
 * Saturday, Sunday and statutory holidays first 8 h Call Out 1.5, over 8 h Call Out 2.0. `already` = hours already logged that day.
 */
export function splitHours(date: string, already: number, add: number, holidays: Set<string>): { type: TimeType; hours: number }[] {
  const dow = new Date(date + "T12:00:00Z").getUTCDay();
  const special = dow === 0 || dow === 6 || holidays.has(date);
  const bands: [number, TimeType][] = special ? [[8, "Call Out 1.5"], [Infinity, "Call Out 2.0"]] : [[8, "Regular"], [12, "OT 1.5"], [Infinity, "OT 2.0"]];
  const out: { type: TimeType; hours: number }[] = [];
  let from = already, left = add;
  for (const [upTo, type] of bands) {
    if (left <= 0) break;
    const room = upTo - from; if (room <= 0) continue;
    const h = Math.min(room, left); out.push({ type, hours: Math.round(h * 100) / 100 }); from += h; left -= h;
  }
  return out;
}

/* ---------- Equipment catalog: filters and belts in the price book ---------- */
/** "20 X 25 x 2" → "20x25x2" so sizes typed differently still match. */
export const normSize = (s?: string) => (s ?? "").toLowerCase().replace(/[×*]/g, "x").replace(/\s+/g, "").replace(/"/g, "");
export function findFilterPrice(book: PI[], size: string, type?: string) {
  const f = book.filter((p) => p.category === "filter" && normSize(p.size) === normSize(size));
  return (type ? f.find((p) => normSize(p.filterType) === normSize(type)) : undefined) ?? f[0];
}
export const findBeltPrice = (book: PI[], code: string) => book.find((p) => p.category === "belt" && normSize(p.size) === normSize(code));
/** Text shown on the unit ("4 × 20x25x2 MERV 8; 2 × 16x20x2") from the structured list. */
export const filtersText = (items: NonNullable<EQ["filterItems"]>) => items.map((f) => `${f.qty} × ${f.size}${f.type ? ` ${f.type}` : ""}`).join("; ");
export const beltsText = (items: NonNullable<EQ["beltItems"]>) => items.map((b) => `${b.qty} × ${b.code}`).join("; ");
/** Structured filters of a unit, or parsed from the old free-text field ("4 × 20x25x2 MERV 8"). */
export function unitFilters(e: EQ): { size: string; type?: string; qty: number }[] {
  if (e.filterItems?.length) return e.filterItems;
  if (!e.filters || /washable/i.test(e.filters)) return [];
  return e.filters.split(/;|,(?![^(]*\))/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = x.match(/^(\d+)\s*[×x*]\s*(\S+)\s*(.*)$/i);
    return m ? { qty: Number(m[1]), size: m[2], type: m[3].trim() || undefined } : { qty: 1, size: x.split(/\s+/)[0], type: x.split(/\s+/).slice(1).join(" ") || undefined };
  });
}
export const unitActive = (e: EQ) => e.status !== "Inactive";

/* ---------- Zones, map, projects ---------- */
/** Reads a position from "49.28, -123.12" or a Google / Apple / OpenStreetMap link. Null if none or out of range. */
export function parseLatLng(text: string): { lat: number; lng: number } | null {
  const t = (text ?? "").trim(); if (!t) return null;
  const num = "(-?\\d{1,3}(?:\\.\\d+)?)";
  const pats = [new RegExp(`!3d${num}!4d${num}`), new RegExp(`@${num},${num}`), new RegExp(`[?&](?:q|ll|query|destination|mlat)=${num}(?:,|%2C|&mlon=)${num}`, "i"), new RegExp(`#map=\\d+/${num}/${num}`), new RegExp(`^${num}\\s*[,; ]\\s*${num}$`)];
  for (const re of pats) {
    const m = t.match(re); if (!m) continue;
    const lat = Number(m[1]), lng = Number(m[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)) return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
  }
  return null;
}
export const hasPos = (b?: Pick<Building, "lat" | "lng">): b is Building & { lat: number; lng: number } => b?.lat != null && b?.lng != null;

/** Web-Mercator world pixel coordinates at zoom z (256-px tiles). */
export function worldPx(lat: number, lng: number, z: number) {
  const n = 256 * 2 ** z, r = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return { x: ((lng + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
}
/** Highest zoom (≤ maxZ) at which all points fit in w×h with padding; returns zoom and the world-pixel top-left of the view. */
export function fitView(pts: { lat: number; lng: number }[], w: number, h: number, pad = 40, maxZ = 15) {
  const list = pts.length ? pts : [{ lat: 49.25, lng: -123.1 }];
  for (let z = maxZ; z >= 1; z--) {
    const px = list.map((p) => worldPx(p.lat, p.lng, z));
    const x0 = Math.min(...px.map((p) => p.x)), x1 = Math.max(...px.map((p) => p.x)), y0 = Math.min(...px.map((p) => p.y)), y1 = Math.max(...px.map((p) => p.y));
    if (x1 - x0 <= w - 2 * pad && y1 - y0 <= h - 2 * pad) return { z: pts.length ? z : 10, left: (x0 + x1) / 2 - w / 2, top: (y0 + y1) / 2 - h / 2 };
  }
  const p = worldPx(list[0].lat, list[0].lng, 1); return { z: 1, left: p.x - w / 2, top: p.y - h / 2 };
}
/** Straight-line distance in km (for "how far apart are today's stops"). */
export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, d = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(d(b.lat - a.lat) / 2) ** 2 + Math.cos(d(a.lat)) * Math.cos(d(b.lat)) * Math.sin(d(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Roll-up of a project's work orders: progress, hours, cost, value, invoiced, budget use and late milestones. */
// Use historical job totals only for the entries covered by the original ledger.
// Edits or deletions need reconciliation. Additional lines use current rates.
export const timeCostKey = (t: TimeEntry) => JSON.stringify([t.personId,t.type,t.hours]);
export const materialCostKey = (m: MaterialEntry) => JSON.stringify([m.qty,m.unitCost,!!m.pstExempt]);

export function projectMaterialStage(m: MaterialEntry) {
  if (m.received || m.reconciledAt || m.paidByCard) return "used";
  const stage=materialStage(m);
  return stage==="to-order"?"planned":stage==="ordered"||stage==="pickup"?"ordered":"used";
}
export function projectRollup(p: Project, ctx: { workOrders: WorkOrder[]; contracts: Contract[]; people: Person[]; invoices: Invoice[] }, today = ymd(new Date())) {
  const wos = [...new Set(p.woIds)].map((id) => ctx.workOrders.find((w) => w.id === id)).filter((w): w is WorkOrder => !!w);
  const jobs=wos.filter(w=>w.kind==="WO");
  let hours=0, value=0, quotedHours=0, labour=0, materials=0, outstanding=0, planned=0, missing=0, pendingReview=0;
  const lines=jobs.map(w=>{
    const c=ctx.contracts.find(k=>k.id===w.contractId);
    const ledger=p.importedCosts?.[w.id];
    const pastTime=ledger ? w.time.filter(t=>Object.hasOwn(ledger.time,t.id)) : [];
    const pastParts=ledger ? w.materials.filter(m=>Object.hasOwn(ledger.materials,m.id)) : [];
    const changed=!!ledger && (
      pastTime.length!==Object.keys(ledger.time).length ||
      pastParts.length!==Object.keys(ledger.materials).length ||
      pastTime.some(t=>timeCostKey(t)!==ledger.time[t.id]) ||
      pastParts.some(m=>materialCostKey(m)!==ledger.materials[m.id])
    );
    const current=ledger ? {...w,time:w.time.filter(t=>!Object.hasOwn(ledger.time,t.id))} : w;
    const actual=c?economics(current,c,ctx.people,ctx.invoices).actual:null;
    const jobLabour=(ledger?.labourCents??0)/100+(actual?.labourCost??0);
    const invoices=ctx.invoices.filter(i=>i.woId===w.id&&i.status!=="Cancelled");
    const issued=invoices.filter(i=>i.status==="Sent"||i.status==="Paid");
    const revenue=issued.reduce((n,i)=>n+Math.round(invoiceSubtotal(i)*100),0)/100;
    const paid=issued.filter(i=>i.status==="Paid").reduce((n,i)=>n+Math.round(invoiceSubtotal(i)*100),0)/100;
    let used=(ledger?.materialCents??0)/100, ordered=0, unplaced=0;
    for(const m of w.materials){
      if(ledger && Object.hasOwn(ledger.materials,m.id))continue;
      const stage=projectMaterialStage(m), cost=materialCost(m,true);
      if(m.qty&&m.unitCost==null)missing++;
      if(stage==="planned")unplaced+=cost;
      else if(stage==="ordered")ordered+=cost;
      else used+=cost;
    }
    labour+=jobLabour; materials+=used; outstanding+=ordered; planned+=unplaced;
    hours+=pastTime.reduce((n,t)=>n+t.hours,0)+(actual?.hours??0);quotedHours+=w.quotedTime.reduce((n,t)=>n+t.hours,0);
    if(c&&w.billType==="Billable")value+=billing(w,c,ctx.people,ctx.invoices).value;
    pendingReview+=invoices.filter(i=>!issued.includes(i)).reduce((n,i)=>n+invoiceSubtotal(i),0);
    return {w,revenue,paid,labour:jobLabour,materials:used,ordered,unplaced,profit:round2(revenue-jobLabour-used),changed,unknown:changed||!c||current.time.some(t=>!ctx.people.some(person=>person.id===t.personId))};
  });
  const incomplete=wos.length!==p.woIds.length||lines.some(x=>x.unknown);
  const cost=labour+materials, invoiced=lines.reduce((n,x)=>n+x.revenue,0), collected=lines.reduce((n,x)=>n+x.paid,0);
  const profit=incomplete||missing?null:round2(invoiced-cost);
  const done = jobs.filter((w) => w.closed || deriveStatus(w) === "Complete").length;
  const late = (p.milestones ?? []).filter((m) => !m.done && m.due && m.due < today);
  const msDone = (p.milestones ?? []).filter((m) => m.done).length;
  return { wos,jobs,lines,profit,missing,incomplete,collected,pendingReview,outstanding,planned, labour, materials, done, open: jobs.length - done, hours, quotedHours, cost, value, invoiced, margin: invoiced > 0 && profit!=null ? profit / invoiced : null,
    budgetUsed: p.budget ? cost / p.budget : null, late, msDone, overdue: !!p.due && p.due < today && p.status !== "Done" && p.status !== "Cancelled" };
}

/* ---------- Document templates ---------- */
export const DOC_SLOTS: Record<DocKind, DocSlot[]> = { quote: ["intro", "scope", "exclusions", "terms", "closing"], invoice: ["intro", "terms", "closing"], wo: ["intro", "closing"], project: ["scope"] };
export const SLOT_LABEL: Record<DocSlot, string> = { intro: "Opening", scope: "Scope of work", exclusions: "Exclusions", terms: "Terms", closing: "Closing note" };
export const DOC_LABEL: Record<DocKind, string> = { quote: "Quote", invoice: "Invoice", wo: "Field report", project: "Project description" };
export const MERGE_FIELDS = ["customer", "site", "address", "wo", "po", "date", "valid_until", "total", "contact", "company", "phone"] as const;

/** Template for a slot: the one picked on the record (0 = none), else the best-matching default (business unit beats contract type beats generic). */
export function pickTemplate(tpls: DocTemplate[], doc: DocKind, slot: DocSlot, picked?: Partial<Record<DocSlot, number>>, c?: Pick<Contract, "businessUnit" | "type">): DocTemplate | undefined {
  const chosen = picked?.[slot];
  if (chosen === 0) return undefined;
  if (chosen != null) { const t = tpls.find((x) => x.id === chosen && x.doc === doc && x.slot === slot); if (t) return t; }
  let best: DocTemplate | undefined, score = -1;
  for (const t of tpls) {
    if (!t.isDefault || t.doc !== doc || t.slot !== slot) continue;
    if (t.businessUnit && t.businessUnit !== c?.businessUnit) continue;
    if (t.contractType && t.contractType !== c?.type) continue;
    const sc = (t.businessUnit ? 2 : 0) + (t.contractType ? 1 : 0);
    if (sc > score || (sc === score && best && t.id < best.id)) { best = t; score = sc; }
  }
  return best;
}
/** Fills {field} placeholders; unknown or empty fields are left visible so a missing value is noticed. */
export function mergeFields(body: string, vals: Partial<Record<(typeof MERGE_FIELDS)[number], string>>): string {
  return body.replace(/\{([a-z_]+)\}/g, (m, k: string) => { const v = (vals as Record<string, string | undefined>)[k]; return v ? v : m; });
}

/* ---------- Issues ---------- */
export const ISSUE_OPEN = (i: Pick<Issue, "status">) => i.status === "Open" || i.status === "In progress";
const SEV_RANK = { Safety: 0, High: 1, Medium: 2, Low: 3 } as const;
/** Open first, then by severity (safety first), then oldest. */
export const issueOrder = (a: Issue, b: Issue) => Number(ISSUE_OPEN(b)) - Number(ISSUE_OPEN(a)) || SEV_RANK[a.severity] - SEV_RANK[b.severity] || a.reportedAt.localeCompare(b.reportedAt);
export const issueOverdue = (i: Issue, today = ymd(new Date())) => ISSUE_OPEN(i) && !!i.due && i.due < today;

/* ---------- Closed accounting period ---------- */
const d10 = (x?: string) => (x ?? "").slice(0, 10);
/** Time entries in a closed period can't be added, removed or changed. Returns an error message or null. */
export function lockedTimeChange(before: WorkOrder | null, after: WorkOrder, lock?: string | null): string | null {
  if (!lock) return null;
  const key = (t: TimeEntry) => JSON.stringify([t.personId, t.date, t.hours, t.type, t.note ?? ""]);
  const was = new Map((before?.time ?? []).map((t) => [t.id, t])); const now = new Map(after.time.map((t) => [t.id, t]));
  for (const id of new Set([...was.keys(), ...now.keys()])) {
    const a = was.get(id), b = now.get(id);
    if (a && b && key(a) === key(b)) continue;
    const dates = [a?.date, b?.date].filter((x): x is string => !!x).map(d10);
    if (dates.some((dt) => dt <= lock)) return `Books are closed through ${lock}: time dated on or before it can't be added, changed or removed`;
  }
  return null;
}
/** Invoices dated in a closed period: only recording payment (Sent → Paid, or paid by card with its date) is allowed. */
export function lockedInvoiceChange(before: Invoice | null, after: Invoice, lock?: string | null): string | null {
  if (!lock) return null;
  const msg = `Books are closed through ${lock}: invoices dated on or before it can't change (record payment only, or issue a credit note dated later)`;
  if (!before) return d10(after.date) <= lock ? msg : null;
  if (d10(before.date) > lock && d10(after.date) > lock) return null;
  // Compare content only: transport fields (_v version, _archived) aren't part of the invoice.
  const strip = (x: Invoice) => JSON.stringify(Object.fromEntries(Object.entries(x).filter(([k]) => !["status", "paidByCard", "cardPaidOn"].includes(k) && !k.startsWith("_")).sort(([p], [q]) => p.localeCompare(q))));
  const onlyPaid = strip(before) === strip(after) && (before.status === after.status || (before.status === "Sent" && after.status === "Paid"));
  return onlyPaid ? null : msg;
}
export const isLocked = (date: string | undefined, lock?: string | null) => !!lock && !!date && d10(date) <= lock;

export interface DocState { contracts: Contract[]; buildings: Building[]; orgs: Org[]; people: Person[]; docTemplates: DocTemplate[] }
/** Text blocks for a printed document: the picked or default template per slot, with merge fields filled. */
export function docTextFor(s: DocState, company: { name: string; phone: string }, doc: DocKind, w: WorkOrder | undefined, total?: number): Partial<Record<DocSlot, string>> {
  if (!w) return {};
  const c = s.contracts.find((k) => k.id === w.contractId);
  const b = s.buildings.find((x) => x.id === w.buildingId);
  const contactRole = w.roles.find((r) => (r.type === "Quote Contact" || r.type === "Property Contact" || r.type === "Key Contact") && r.personId);
  const vals = {
    customer: s.orgs.find((o) => o.id === w.orgId)?.name, site: b?.name, address: b ? `${b.address}, ${b.city}` : undefined, wo: String(w.id), po: w.po,
    date: fmtDate(new Date().toISOString()), valid_until: w.validUntil ? fmtDate(w.validUntil + (w.validUntil.length === 10 ? "T12:00" : "")) : undefined,
    total: total != null ? money2(total) : undefined, contact: s.people.find((p) => p.id === contactRole?.personId)?.name || s.orgs.find((o) => o.id === w.orgId)?.name || "Customer", company: company.name, phone: company.phone,
  };
  const out: Partial<Record<DocSlot, string>> = {};
  for (const slot of DOC_SLOTS[doc]) { const t = pickTemplate(s.docTemplates, doc, slot, w.docText, c); if (t) out[slot] = mergeFields(t.body, vals); }
  return out;
}

/** M-314: an organization and every organization under it, at any depth (itself included). Card roll-ups and
 *  statements use the same set, so the balance on the card matches the statement. Safe against parent loops. */
export function orgFamily<T extends { id: number; parentId?: number }>(orgs: T[], id: number): Set<number> {
  const ids = new Set([id]); let grew = true;
  while (grew) { grew = false; for (const x of orgs) if (x.parentId && ids.has(x.parentId) && !ids.has(x.id)) { ids.add(x.id); grew = true; } }
  return ids;
}

/* ---------- Organization status and mailing address (T-34) ---------- */
/** Organizations that can be picked for a new link (contract, contact, building…): Active ones, plus the one already chosen. */
export function linkableOrgs<T extends { id: number; status?: string }>(orgs: T[], keepId?: number): T[] {
  return orgs.filter((o) => !o.status || o.status === "Active" || o.id === keepId);
}
export const orgLinkable = (o?: { status?: string } | null) => !!o && (!o.status || o.status === "Active");
export const PROVINCES = ["BC", "AB", "SK", "MB", "ON", "QC", "NB", "NS", "PE", "NL", "YT", "NT", "NU"];
/** Canadian postal code A1A 1A1 (US ZIP 12345 / 12345-6789 also accepted for US addresses). */
export function postalOk(postal: string, country: string): boolean {
  const p = postal.trim().toUpperCase();
  return country === "USA" ? /^\d{5}(-\d{4})?$/.test(p) : /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z] ?\d[ABCEGHJ-NPRSTV-Z]\d$/.test(p);
}
export const normPostal = (p: string) => { const x = p.trim().toUpperCase().replace(/\s+/g, ""); return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(x) ? `${x.slice(0, 3)} ${x.slice(3)}` : p.trim().toUpperCase(); };
export function fmtMail(m?: { street1: string; street2?: string; city: string; province: string; postal: string; country: string }): string {
  if (!m) return "";
  return [m.street1, m.street2, `${m.city} ${m.province} ${m.postal}`.trim(), m.country === "Canada" ? "" : m.country].filter(Boolean).join(", ");
}
export function mailError(m: unknown): string | null {
  if (m == null) return null;
  const x = m as Record<string, unknown>;
  const str = (k: string, max: number, req = true) => (x[k] == null || x[k] === "" ? !req : typeof x[k] === "string" && (x[k] as string).length <= max);
  if (!str("street1", 120) || !str("street2", 120, false) || !str("city", 80) || !str("province", 40) || !str("country", 60)) return "Mailing address needs street, city, province and country";
  if (typeof x.postal !== "string" || !postalOk(x.postal, String(x.country))) return "Postal code looks wrong (A1A 1A1)";
  return null;
}

/* ---------- Positions and hand-over (T-35) ---------- */
type PosPerson = { id: number; name?: string; kind?: string; orgId?: number; positions?: { id: number; orgId?: number; buildingId?: number; position: string; title?: string; status: string; since?: string; until?: string }[] };
/** People at an organization: its primary contacts plus anyone holding an active position there. */
export function peopleAtOrg<T extends PosPerson>(people: T[], orgId: number): { p: T; positions: string[] }[] {
  return people.filter((p) => p.orgId === orgId || p.positions?.some((x) => x.orgId === orgId && x.status === "Active"))
    .map((p) => ({ p, positions: (p.positions ?? []).filter((x) => x.orgId === orgId && x.status === "Active").map((x) => x.position) }));
}
export function peopleAtBuilding<T extends PosPerson>(people: T[], buildingId: number): { p: T; positions: string[] }[] {
  return people.filter((p) => p.positions?.some((x) => x.buildingId === buildingId && x.status === "Active"))
    .map((p) => ({ p, positions: (p.positions ?? []).filter((x) => x.buildingId === buildingId && x.status === "Active").map((x) => x.position) }));
}
/** New WO at a building: its active Property Manager / Site Contact join as Property Contact, unless the contract
 *  already names a Property or Key Contact (contract roles override the building default — GPP rule). */
export function buildingDefaultRoles(people: PosPerson[], buildingId: number, existing: { type: string; personId?: number }[], nid: () => number): { id: number; type: "Property Contact"; personId: number; status: "Assigned" }[] {
  if (existing.some((r) => r.type === "Property Contact" || r.type === "Key Contact")) return [];
  const at = peopleAtBuilding(people, buildingId);
  const pick = at.find((x) => x.positions.includes("Property Manager")) ?? at.find((x) => x.positions.includes("Site Contact"));
  return pick && !existing.some((r) => r.personId === pick.p.id) ? [{ id: nid(), type: "Property Contact", personId: pick.p.id, status: "Assigned" }] : [];
}
/** What a hand-over from one contact to another moves: active positions and contract roles. */
export function handoverPlan(fromId: number, people: PosPerson[], contracts: { id: number; defaultRoles?: { personId: number; active: boolean }[]; defaultRolePersonIds?: number[] }[]) {
  const from = people.find((p) => p.id === fromId);
  const positions = (from?.positions ?? []).filter((x) => x.status === "Active");
  const cs = contracts.filter((c) => (c.defaultRoles ?? []).some((r) => r.personId === fromId && r.active) || (!c.defaultRoles && (c.defaultRolePersonIds ?? []).includes(fromId)));
  return { positions, contracts: cs };
}
export function positionsError(list: unknown): string | null {
  if (list == null) return null;
  if (!Array.isArray(list) || list.length > 60) return "Up to 60 positions";
  for (const x of list as Record<string, unknown>[]) {
    if (!x || !Number.isInteger(x.id) || typeof x.position !== "string" || !x.position.trim() || x.position.length > 60) return "Each position needs a name";
    if ((x.orgId == null) === (x.buildingId == null)) return "A position is at an organization or a building";
    if (x.status !== "Active" && x.status !== "Inactive") return "Position status is Active or Inactive";
    if (x.title != null && (typeof x.title !== "string" || x.title.length > 80)) return "Position title is up to 80 characters";
  }
  return null;
}

/* ---------- Equipment reference data (T-37) ---------- */
export const DEFAULT_REFRIGERANTS = ["R-410A", "R-32", "R-454B", "R-22", "R-134a", "R-407A", "R-407C", "R-407F", "R-404A", "R-417A", "R-421A", "R-422A", "R-422D", "R-438A", "R-448A", "R-290", "R-600A", "R-717", "R-744", "R-1234YF", "R-1234ZE", "R-513A", "R-507A"];
export const DEFAULT_VOLTAGES = ["120", "120/208", "208", "240", "277", "347", "460", "480", "575", "600"];
export const refrigerantList = (settings: { refrigerants?: string[] }, current?: string) => {
  const list = settings.refrigerants?.length ? settings.refrigerants : DEFAULT_REFRIGERANTS;
  return current && !list.includes(current) ? [current, ...list] : list;
};
export const underWarranty = (e: { warrantyUntil?: string }, today = ymd(new Date())) => !!e.warrantyUntil && e.warrantyUntil >= today;
/** "Rooftop Unit | RTU" lines ⇄ names + short codes. */
export function parseTypeLines(text: string): { types: string[]; codes: Record<string, string> } {
  const types: string[] = []; const codes: Record<string, string> = {};
  for (const l of text.split("\n").map((x) => x.trim()).filter(Boolean)) {
    const [n, c] = l.split("|").map((x) => x.trim());
    if (!n || types.includes(n)) continue;
    types.push(n.slice(0, 80)); if (c) codes[n.slice(0, 80)] = c.toUpperCase().slice(0, 10);
  }
  return { types, codes };
}
export const typeLines = (types: string[] = [], codes: Record<string, string> = {}) => types.map((t) => (codes[t] ? `${t} | ${codes[t]}` : t)).join("\n");

/** The customer's answer to a scheduled visit (T-40), valid only for the time it was given for. */
export function customerVisit(r: { start?: string; customerConfirmedAt?: string; customerConfirmedStart?: string; customerChange?: { at: string; note?: string; start?: string } }): { kind: "confirmed" | "change"; at: string; note?: string } | null {
  if (!r.start) return null;
  if (r.customerConfirmedAt && r.customerConfirmedStart === r.start) return { kind: "confirmed", at: r.customerConfirmedAt };
  if (r.customerChange && r.customerChange.start === r.start) return { kind: "change", at: r.customerChange.at, note: r.customerChange.note };
  return null;
}

/* ---------- Possible duplicates (M-696) ---------- */
/** Normalized name for duplicate checks: case, punctuation, "the", company suffixes and extra spaces don't count. */
export const dupKey = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9 ]+/g, " ").replace(/\b(the|ltd|limited|inc|incorporated|corp|corporation|co|company|llc)\b/g, " ").replace(/\s+/g, " ").trim();
/** Ids whose key is shared with at least one other record. */
export function duplicateIds<T extends { id: number }>(rows: T[], key: (r: T) => string): Set<number> {
  const m = new Map<string, number[]>();
  for (const r of rows) { const k = key(r); if (!k) continue; m.set(k, [...(m.get(k) ?? []), r.id]); }
  return new Set([...m.values()].filter((v) => v.length > 1).flat());
}

/** M-222: working days in a time-off entry: weekdays, less company stat holidays (a stat holiday itself counts its weekdays). */
export function timeOffDays(t: { personId: number; start: string; end: string }, all: { personId: number; start: string; end: string; status?: string }[] = []): number {
  const stats = all.filter((x) => x.personId === 0 && x !== t && (!x.status || x.status === "Approved"));
  let n = 0;
  for (let d = new Date(t.start + "T12:00:00Z"); d <= new Date(t.end + "T12:00:00Z") && n < 400; d = new Date(d.getTime() + 864e5)) {
    const day = d.getUTCDay(); const iso = d.toISOString().slice(0, 10);
    if (day === 0 || day === 6) continue;
    if (t.personId !== 0 && stats.some((x) => x.start <= iso && iso <= x.end)) continue;
    n++;
  }
  return n;
}
/** M-025: quoted hours not yet worked by a person on open work orders where they hold an unfinished role (GPP "Hrs Load"). */
export function backlogHours(wos: { kind: string; closed?: boolean; roles: { personId?: number; status: string }[]; quotedTime?: { personId: number; hours: number }[]; time: { personId: number; hours: number }[] }[], personId: number): number {
  let h = 0;
  for (const w of wos) {
    if (w.kind !== "WO" || w.closed || !w.roles.some((r) => r.personId === personId && r.status !== "Complete" && r.status !== "Declined")) continue;
    const q = (w.quotedTime ?? []).filter((t) => t.personId === personId).reduce((a, t) => a + t.hours, 0);
    const d = w.time.filter((t) => t.personId === personId).reduce((a, t) => a + t.hours, 0);
    h += Math.max(0, q - d);
  }
  return Math.round(h * 10) / 10;
}
/** M-332: a building's alternate addresses, in order. */
export const buildingAltAddresses = (b: { extraAddress?: string; moreAddresses?: string[] }) => [b.extraAddress, ...(b.moreAddresses ?? [])].filter((x): x is string => !!x?.trim());
/** M-332: lines typed one per line → the stored fields (blank lines dropped). */
export function altAddressFields(text: string): { extraAddress?: string; moreAddresses?: string[] } {
  const l = text.split("\n").map((x) => x.trim()).filter(Boolean);
  return { extraAddress: l[0], moreAddresses: l.length > 1 ? l.slice(1) : undefined };
}
/** Building civic address and parent checks (D-20); null when fine. */
export function buildingFieldsError(b: { id?: number; province?: unknown; postal?: unknown; extraAddress?: unknown; moreAddresses?: unknown; parentBuildingId?: unknown; beltsIncluded?: unknown; description?: unknown }, parentOf?: (id: number) => number | undefined): string | null {
  if (b.description != null && !(typeof b.description === "string" && b.description.length <= 1000)) return "Description is up to 1,000 characters";
  if (b.province != null && !(typeof b.province === "string" && PROVINCES.includes(b.province))) return "Pick a province";
  if (b.postal != null && !(typeof b.postal === "string" && postalOk(b.postal, "Canada"))) return "Postal code looks wrong (A1A 1A1)";
  if (b.extraAddress != null && !(typeof b.extraAddress === "string" && b.extraAddress.length <= 200)) return "Extra address is up to 200 characters";
  if (b.moreAddresses != null && !(Array.isArray(b.moreAddresses) && b.moreAddresses.length <= 10 && b.moreAddresses.every((x) => typeof x === "string" && x.length <= 200))) return "Up to 10 more addresses of up to 200 characters";
  if (b.beltsIncluded != null && typeof b.beltsIncluded !== "boolean") return "Belts included is yes/no";
  if (b.parentBuildingId != null) {
    if (!Number.isInteger(b.parentBuildingId)) return "Pick a parent building";
    if (b.parentBuildingId === b.id) return "A building can't be its own parent";
    let up = parentOf?.(b.parentBuildingId as number); for (let i = 0; up != null && i < 20; i++, up = parentOf?.(up)) if (up === b.id) return "That parent would make a loop";
  }
  return null;
}

/** An organization's main category plus any extra ones (M-261). */
export const orgCategories = (o: { category: string; categories?: string[] }) => [...new Set([o.category, ...(o.categories ?? [])].filter(Boolean))];
export function orgCategoriesError(v: unknown): string | null {
  if (v == null) return null;
  if (!Array.isArray(v) || v.length > 10 || v.some((x) => typeof x !== "string" || !x.trim() || x.length > 60)) return "Up to 10 extra categories, each up to 60 characters";
  return null;
}

/** A letterhead logo: PNG or JPEG data URL up to about 100 KB (M-652). */
export const LOGO_MAX = 140_000;
export const logoError = (v: unknown): string | null => v == null || v === "" ? null
  : typeof v === "string" && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= LOGO_MAX ? null : "Logo must be a PNG or JPEG up to 100 KB";

/** Extra record fields from GPP (R14): equipment electrical data, org web / phone 2 / physical address, contact second
 *  email / address / signature, contract flags, time-off paid date. Null when fine. */
export function recordExtrasError(kind: string, b: Record<string, unknown>): string | null {
  const str = (v: unknown, n: number) => v == null || (typeof v === "string" && v.length <= n);
  const bool = (v: unknown) => v == null || typeof v === "boolean";
  if (kind === "equipment") {
    if (!str(b.voltage, 20)) return "Voltage is up to 20 characters";
    if (b.phase != null && b.phase !== "1" && b.phase !== "3") return "Phase is 1 or 3";
    if (!bool(b.economizer)) return "Economizer is yes/no";
    if (b.mfgYear != null && !(Number.isInteger(b.mfgYear) && (b.mfgYear as number) >= 1900 && (b.mfgYear as number) <= 2100)) return "Year manufactured is a year";
    if (b.hp != null && !(typeof b.hp === "number" && b.hp > 0 && b.hp <= 5000)) return "Horsepower is a number above 0";
    if (b.notes != null && !str(b.notes, 4000)) return "Notes are up to 4,000 characters";
  }
  if (kind === "org") {
    if (!str(b.shortName, 40)) return "Short name is up to 40 characters";
    if (b.web != null && !(typeof b.web === "string" && b.web.length <= 200 && /^(https?:\/\/)?[^\s/]+\.[^\s]+$/i.test(b.web))) return "Website must be an address like example.com";
    if (!str(b.phone2, 40)) return "Phone numbers are up to 40 characters";
    if (b.physical != null) { const e = mailError(b.physical); if (e) return `Physical address: ${e}`; }
  }
  if (kind === "contact" || kind === "person" || kind === "staff") {
    if (b.email2 != null && !(typeof b.email2 === "string" && b.email2.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email2))) return "Second email is not an email address";
    if (b.mail != null) { const e = mailError(b.mail); if (e) return `Address: ${e}`; }
    if (!str(b.signature, 1000)) return "Signature is up to 1,000 characters";
  }
  if (kind === "contract") {
    if (!str(b.nameSuffix, 40)) return "Name suffix is up to 40 characters";
    if (!["creditApproved", "autoRenew", "internal", "kpiExclude"].every((k) => bool(b[k]))) return "Contract flags are yes/no";
  }
  if (kind === "timeoff" && b.paidDate != null && !(typeof b.paidDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.paidDate))) return "Paid date must be a date";
  if (kind === "task") {
    if (b.dueTime != null && !(typeof b.dueTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.dueTime))) return "Due time is HH:MM";
    if ((b.remind || b.dueTime) && !(typeof b.due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.due))) return "A reminder needs a due date";
    if (b.remind != null && typeof b.remind !== "boolean") return "Reminder is yes/no";
  }
  if (kind === "timeoff") {
    const t = (v: unknown) => v == null || (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v));
    if (!t(b.startTime) || !t(b.endTime)) return "Times are HH:MM";
    if (b.start === b.end && typeof b.startTime === "string" && typeof b.endTime === "string" && b.endTime <= b.startTime) return "Back time must be after the off time";
  }
  return null;
}
/** Street number at the start of a free-text address ("1234 Main St" → 1234; "Unit 5, 88 Oak" → 88). */
export function streetNumber(address: string): number | null {
  const m = address.replace(/^(unit|suite|apt|#)\s*[\w-]+\s*[,-]?\s*/i, "").match(/^(\d+)/);
  return m ? Number(m[1]) : null;
}
/** Buildings that look like the same place: same normalized street address and city (GPP Duplicates filter). */
export function duplicateBuildingIds(bs: { id: number; address: string; city: string }[]): Set<number> {
  const key = (b: { address: string; city: string }) => `${b.address.toLowerCase().replace(/\b(street|st|avenue|ave|road|rd|drive|dr|boulevard|blvd)\b/g, "").replace(/[^a-z0-9]/g, "")}|${b.city.toLowerCase().trim()}`;
  const by = new Map<string, number[]>(); for (const b of bs) { if (!b.address.trim()) continue; const k = key(b); by.set(k, [...(by.get(k) ?? []), b.id]); }
  return new Set([...by.values()].filter((v) => v.length > 1).flat());
}
/** Ids of the buildings within `km` of building `id` (itself included); none when it has no map position. */
export function buildingsNear(bs: { id: number; lat?: number; lng?: number }[], id: number, km = 5): number[] {
  const o = bs.find((b) => b.id === id); if (!o || o.lat == null || o.lng == null) return [];
  return bs.filter((b) => b.lat != null && b.lng != null && kmBetween({ lat: o.lat!, lng: o.lng! }, { lat: b.lat, lng: b.lng }) <= km).map((b) => b.id);
}
/** PM work order's maintenance run: the stored period, or the one written in its generated instructions (older WOs). */
export const pmPeriodOf = (w: { pmPeriod?: string; profileId?: number; internalInstructions?: string }) =>
  w.pmPeriod ?? (w.profileId != null ? w.internalInstructions?.match(/maintenance profile #\d+ for (\d{4}-\d{2})/)?.[1] : undefined);
/** Contract's maintenance annual fee (GPP Contract Fees › Annual Fee, M-416): price per visit × visits a year over its
 *  active profiles. `unpriced` counts active profiles with no price, so a low total can be explained. */
export function annualMaintFee(profiles: { contractId: number; active: boolean; price?: number; months: number[] }[], contractId: number) {
  const mine = profiles.filter((p) => p.contractId === contractId && p.active);
  return { fee: round2(mine.reduce((a, p) => a + (p.price ?? 0) * p.months.length, 0)), profiles: mine.length, unpriced: mine.filter((p) => p.price == null).length };
}
/** Due date of a PM visit generated for "YYYY-MM": the profile's due day, kept inside the month; default the last day (M-449). */
export function pmDueDate(ym: string, dueDay?: number) {
  const [y, m] = ym.split("-").map(Number); const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${ym}-${String(Math.min(dueDay && dueDay >= 1 ? Math.floor(dueDay) : last, last)).padStart(2, "0")}`;
}
/** Organizations whose names match once case, punctuation and "Ltd / Inc" are ignored (GPP Duplicates filter). */
export function duplicateOrgIds(orgs: { id: number; name: string }[]): Set<number> {
  const key = (n: string) => n.toLowerCase().replace(/\b(ltd|inc|corp|co|limited|the)\b/g, "").replace(/[^a-z0-9]/g, "");
  const by = new Map<string, number[]>(); for (const o of orgs) { const k = key(o.name); if (k) by.set(k, [...(by.get(k) ?? []), o.id]); }
  return new Set([...by.values()].filter((v) => v.length > 1).flat());
}

/** M-137: every skill a role asks for (the original single skill plus any added ones). */
export function roleSkills(r: { skill?: string; skills?: string[] }): string[] {
  return [...new Set([r.skill, ...(r.skills ?? [])].filter((x): x is string => !!x))];
}
/** Skills of a role that the person lacks (empty = fits). */
export function missingSkills(r: { skill?: string; skills?: string[] }, p?: { skills?: string[] }): string[] {
  return roleSkills(r).filter((k) => !(p?.skills ?? []).includes(k));
}
