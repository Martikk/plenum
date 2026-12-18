/**
 * Advanced search: every register is described here as filters + columns (no UI). The search page renders any of them
 * with the same features: filters kept in the URL, sorting, group-by totals ("report"), selection, CSV, saved searches.
 */
import { roleSkills, timeOffDays, invoicePo, materialSell, buildingsNear, contractRoles, deriveStatus, duplicateBuildingIds, duplicateOrgIds, pmPeriodOf, streetNumber, economics, orgCategories, etaLate, invoiceGst, invoiceSubtotal, invoiceTotal, materialStage, needsBill, normSize, quoteFollowUp, unitDone, unitFilters } from "./logic";
import { BUILDING_POSITIONS, DECLINE_REASONS, MATERIAL_STATUSES, ORG_POSITIONS, ORG_STATUSES, SKILLS } from "./types";
import { TECH_ROLES } from "./types";
import type { Building, Contract, Equipment, Invoice, MaterialEntry, Org, Person, PriceItem, Procedure, Project, Role, Task, TimeEntry, TimeOff, WorkOrder } from "./types";
import type { RecordHistory } from "./api";

export interface Ctx {
  workOrders: WorkOrder[]; invoices: Invoice[]; contracts: Contract[]; people: Person[]; buildings: Building[]; orgs: Org[]; equipment: Equipment[];
  settings: { businessUnits?: string[]; quoteFollowUpDays?: number; zones?: string[]; equipmentTypes?: string[] };
  timeOff?: TimeOff[]; procedures?: Procedure[]; priceBook?: PriceItem[];
  /** Notes and files on other records, loaded from the server for the History & notes register (M-692). */
  recordHistory?: RecordHistory; projects?: Project[]; tasks?: Task[];
}
type V = string | number | boolean | null | undefined;
export type FieldType = "text" | "ids" | "select" | "date" | "num" | "bool";
export interface Field<R> { key: string; label: string; type: FieldType; group?: string; options?: (c: Ctx) => [string, string][]; get: (r: R, c: H) => V | V[] }
export interface Column<R> { key: string; label: string; get: (r: R, c: H) => V; kind?: "num" | "money" | "pct" | "date"; sum?: boolean; href?: (r: R) => string; group?: boolean }
export interface Entity<R> { key: string; label: string; /** Name of the matching GamePlanPro "Find" screen (Classic layout). */ gpp?: string; rows: (c: H) => R[]; id: (r: R) => number | string; fields: Field<R>[]; columns: Column<R>[]; sort: string; desc?: boolean; history?: boolean;
  /** Extra "Report by" columns: one summed column as a share of another (e.g. productivity = billable ÷ actual hours). */
  ratios?: { key: string; label: string; num: string; den: string }[];
  /** Extra "Report by" columns counting distinct values across a group's rows (M-565: complexes over contracts). */
  distinct?: { key: string; label: string; values: (r: R, c: H) => (string | number)[] }[] }

/** M-212: a date confirmation is overdue when it was asked for 24 h+ ago, or the visit starts within 24 h, and nobody confirmed. */
export const confirmLate = (r: { confirmRequestedAt?: string; confirmedAt?: string; start?: string }, now = Date.now()) =>
  !!r.confirmRequestedAt && !r.confirmedAt && (now - Date.parse(r.confirmRequestedAt) >= 864e5 || (!!r.start && Date.parse(r.start) - now < 864e5));
/** Context with lookups and cached economics, built once per search. */
export interface H extends Ctx {
  org: (id?: number) => Org | undefined; building: (id?: number) => Building | undefined; person: (id?: number) => Person | undefined;
  contract: (id?: number) => Contract | undefined; equip: (id?: number) => Equipment | undefined; econ: (w: WorkOrder) => ReturnType<typeof economics> | null;
  invoicedFor: (woId: number) => number; wo: (id: number) => WorkOrder | undefined;
}
export function helpers(c: Ctx): H {
  const m = <T extends { id: number }>(a: T[]) => { const x = new Map(a.map((i) => [i.id, i])); return (id?: number) => (id == null ? undefined : x.get(id)); };
  const cache = new Map<number, ReturnType<typeof economics> | null>();
  const contract = m(c.contracts); const wo = m(c.workOrders);
  const inv = new Map<number, number>(); for (const i of c.invoices) if (i.status !== "Cancelled") inv.set(i.woId, (inv.get(i.woId) ?? 0) + invoiceSubtotal(i));
  return { ...c, org: m(c.orgs), building: m(c.buildings), person: m(c.people), contract, equip: m(c.equipment), wo: (id) => wo(id),
    econ: (w) => { if (!cache.has(w.id)) { const k = contract(w.contractId); cache.set(w.id, k ? economics(w, k, c.people, c.invoices) : null); } return cache.get(w.id)!; },
    invoicedFor: (id) => inv.get(id) ?? 0 };
}

const opt = (xs: string[]): [string, string][] => xs.map((x) => [x, x]);
const uniq = (xs: V[]) => [...new Set(xs.filter((x) => x != null && x !== "").map(String))].sort();
const orgOpts = (c: Ctx) => c.orgs.map((o) => [String(o.id), o.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]));
const bldgOpts = (c: Ctx) => c.buildings.map((b) => [String(b.id), b.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]));
/** Organizations that are a parent of another (GPP "Org Lineage"); a record matches its own org and every ancestor. */
const parentOpts = (c: Ctx) => c.orgs.filter((o) => c.orgs.some((x) => x.parentId === o.id)).map((o) => [String(o.id), o.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]));
const lineage = (c: H, orgId?: number) => { const out: string[] = []; let o = c.org(orgId); const seen = new Set<number>(); while (o && !seen.has(o.id)) { seen.add(o.id); out.push(String(o.id)); o = c.org(o.parentId); } return out; };
let dupCache: { src: unknown; ids: Set<number> } | null = null;
let dupPCache: { src: unknown; ids: Set<number> } | null = null;
/** People with the same name (case and spacing ignored) or the same email (GPP Duplicates, M-290). */
const dupPeople = (c: Ctx) => {
  if (dupPCache?.src === c.people) return dupPCache.ids;
  const by = new Map<string, number[]>(); const add = (k: string, id: number) => { if (k) by.set(k, [...(by.get(k) ?? []), id]); };
  for (const p of c.people) { if (p.anonymizedAt) continue; add(`n:${p.name.toLowerCase().replace(/\s+/g, " ").trim()}`, p.id); if (p.email) add(`e:${p.email.toLowerCase().trim()}`, p.id); }
  const ids = new Set([...by.values()].filter((v) => new Set(v).size > 1).flat()); dupPCache = { src: c.people, ids }; return ids;
};
const dupBldgs = (c: Ctx) => { if (dupCache?.src !== c.buildings) dupCache = { src: c.buildings, ids: duplicateBuildingIds(c.buildings) }; return dupCache.ids; };
const staffOpts = (c: Ctx) => c.people.filter((p) => p.kind === "staff").map((p) => [String(p.id), p.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]));
const cityOpts = (c: Ctx) => opt(uniq(c.buildings.map((b) => b.city)));
const STATUSES = ["Unassigned", "Assigned", "Responding", "Incomplete", "Complete", "Closed"];
const QSTAT = ["Draft", "Pricing", "Sent", "Approved", "Declined"];
const status = (w: WorkOrder) => (w.kind === "QO" ? w.quoteStatus ?? "Draft" : deriveStatus(w));
/** Every calendar day a role's booking touches (start..end, at most a year), so a date range matches bookings that overlap it (GPP "Sched Range", M-209). */
export const roleDays = (r: Role): string[] => {
  if (!r.start) return [];
  const a = r.start.slice(0, 10); const b = (r.end && r.end.slice(0, 10) > a ? r.end : r.start).slice(0, 10);
  const out: string[] = []; const d = new Date(a + "T00:00:00Z");
  for (let i = 0; i < 366; i++) { const x = d.toISOString().slice(0, 10); if (x > b) break; out.push(x); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
};
const techIds = (w: WorkOrder) => w.roles.filter((r) => TECH_ROLES.includes(r.type) && r.personId).map((r) => r.personId!);

/* ---------------- Work orders & quotes ---------------- */
const wo: Entity<WorkOrder> = {
  key: "wo", label: "Work orders & quotes", gpp: "Work Orders & Quotes", history: true, sort: "created", desc: true,
  rows: (c) => c.workOrders, id: (w) => w.id,
  fields: [
    { key: "ids", label: "ID(s)", type: "ids", get: (w) => w.id },
    { key: "q", label: "Text (request, work, notes, materials, PO, site)", type: "text", get: (w, c) => [w.name, w.customerRequest, w.workPerformed, w.workRecommended, w.internalInstructions, w.po, w.caller, c.building(w.buildingId)?.name, c.building(w.buildingId)?.address, c.org(w.orgId)?.name, ...w.materials.map((m) => m.item), ...w.history.filter((h) => h.kind === "Note").map((h) => h.text)].join(" ") },
    { key: "kind", label: "WO / Quote", type: "select", options: () => [["WO", "Work order"], ["QO", "Quote"]], get: (w) => w.kind },
    { key: "status", label: "Status", type: "select", options: () => opt([...STATUSES, ...QSTAT]), get: status },
    { key: "unit", label: "Business unit", type: "select", options: (c) => opt(c.settings.businessUnits ?? uniq(c.contracts.map((k) => k.businessUnit))), get: (w, c) => c.contract(w.contractId)?.businessUnit },
    { key: "zone", label: "Zone", type: "select", options: (c) => opt(c.settings.zones ?? uniq(c.buildings.map((b) => b.zone))), get: (w, c) => c.buildings.find((b) => b.id === w.buildingId)?.zone },
    { key: "ctype", label: "Contract type", type: "select", options: () => opt(["Service", "Maintenance", "Installation"]), get: (w, c) => c.contract(w.contractId)?.type },
    { key: "service", label: "Service type", type: "select", options: (c) => opt(uniq(c.contracts.map((k) => k.serviceType))), get: (w, c) => c.contract(w.contractId)?.serviceType },
    { key: "bill", label: "Bill type", type: "select", options: () => [...opt(["Billable", "Non-Billable All-Inclusive", "Non-Billable Warranty", "Non-Billable Training", "Non-Billable Other"]), ["nb", "Any non-billable"]], get: (w) => [w.billType, ...(w.billType.startsWith("Non") ? ["nb"] : [])] },
    { key: "urgency", label: "Urgency", type: "select", options: () => opt(["High", "Medium", "Low"]), get: (w) => w.urgency },
    { key: "internal", label: "Internal (contract)", type: "bool", get: (w, c) => !!c.contract(w.contractId)?.internal },
    { key: "kpiExcl", label: "KPI exclusion (contract)", type: "bool", get: (w, c) => !!c.contract(w.contractId)?.kpiExclude },
    // M-060: GPP's Estimate Type also has PM proposal (a quote that becomes a maintenance profile) and Not quoted (no quote, no estimate).
    { key: "estimate", label: "Estimate type", type: "select", options: () => [["Firm Price", "Firm Price"], ["Estimate", "Estimate"], ["pm", "PM proposal"], ["none", "Not quoted"]],
      get: (w) => [w.estimate, ...(w.pmProposal ? ["pm"] : []), ...(w.kind === "WO" && !w.quoteId && !w.quotedTime.length && !w.quotedMaterials.length ? ["none"] : [])] },
    { key: "org", label: "Customer", type: "select", group: "Where", options: orgOpts, get: (w) => String(w.orgId) },
    { key: "coOrg", label: "C/O Org", type: "select", group: "Where", options: orgOpts, get: (w) => (w.coOrgId != null ? String(w.coOrgId) : null) },
    { key: "parentOrg", label: "Parent org", type: "select", group: "Where", options: parentOpts, get: (w, c) => lineage(c, w.orgId) },
    { key: "near", label: "Within 5 km of building", type: "select", group: "Where", options: bldgOpts, get: (w, c) => buildingsNear(c.buildings, w.buildingId).map(String) },
    { key: "building", label: "Building", type: "select", group: "Where", options: (c) => c.buildings.map((b) => [String(b.id), b.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1])), get: (w) => String(w.buildingId) },
    { key: "complex", label: "Complex (parent building)", type: "select", group: "Where",
      options: (c) => c.buildings.filter((b) => c.buildings.some((x) => x.parentBuildingId === b.id)).map((b) => [String(b.id), b.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1])),
      get: (w, c) => { const out: string[] = []; let b = c.building(w.buildingId); for (let i = 0; b && i < 20; i++) { out.push(String(b.id)); b = b.parentBuildingId != null ? c.building(b.parentBuildingId) : undefined; } return out; } },
    { key: "bldg", label: "Building / address", type: "text", group: "Where", get: (w, c) => `${c.building(w.buildingId)?.name ?? ""} ${c.building(w.buildingId)?.address ?? ""}` },
    // M-072: GPP's GPS from/to — the building's map position, as a latitude / longitude box.
    { key: "lat", label: "GPS latitude", type: "num", group: "Where", get: (w, c) => c.building(w.buildingId)?.lat ?? null },
    { key: "lng", label: "GPS longitude", type: "num", group: "Where", get: (w, c) => c.building(w.buildingId)?.lng ?? null },
    { key: "city", label: "City", type: "select", group: "Where", options: cityOpts, get: (w, c) => c.building(w.buildingId)?.city },
    { key: "tag", label: "Equipment tag", type: "text", group: "Where", get: (w, c) => w.equipmentIds.map((id) => c.equip(id)?.tag ?? "").join(" ") },
    { key: "etype", label: "Equipment type", type: "select", group: "Where", options: (c) => opt(uniq(c.equipment.map((e) => e.type))), get: (w, c) => w.equipmentIds.map((id) => c.equip(id)?.type) },
    { key: "po", label: "PO #", type: "text", group: "Where", get: (w) => w.po },
    { key: "tech", label: "Technician (assigned)", type: "select", group: "People", options: staffOpts, get: (w) => techIds(w).map(String) },
    { key: "rep", label: "Sales rep (contract)", type: "select", group: "People", options: staffOpts, get: (w, c) => String(c.contract(w.contractId)?.salesRepId ?? "") },
    { key: "worked", label: "Logged time", type: "select", group: "People", options: staffOpts, get: (w) => w.time.map((t) => String(t.personId)) },
    { key: "leader", label: "Team leader", type: "select", group: "People", options: staffOpts, get: (w) => w.roles.filter((r) => r.type === "Team Leader").map((r) => String(r.personId)) },
    { key: "unassigned", label: "Has unassigned tech role", type: "bool", group: "People", get: (w) => w.roles.some((r) => TECH_ROLES.includes(r.type) && !r.personId) },
    { key: "caller", label: "Caller", type: "text", group: "People", get: (w) => w.caller },
    { key: "open", label: "Open (work not finished)", type: "bool", group: "Flags", get: (w) => { const x = status(w); return x !== "Complete" && x !== "Closed"; } },
    { key: "callback", label: "Callback", type: "bool", group: "Flags", get: (w) => !!w.callback },
    { key: "hold", label: "On hold", type: "bool", group: "Flags", get: (w) => !!w.onHold },
    { key: "pricePending", label: "Price pending", type: "bool", group: "Flags", get: (w) => !!w.pricePending },
    { key: "online", label: "Requested online", type: "bool", group: "Flags", get: (w) => !!w.requestedOnline },
    { key: "invoiceOnly", label: "Invoice-only PM", type: "bool", group: "Flags", get: (w) => !!w.invoiceOnly },
    { key: "pm", label: "From a maintenance profile", type: "bool", group: "Flags", get: (w) => w.profileId != null },
    { key: "pmRun", label: "Maint run (month)", type: "select", group: "Flags", options: (c) => opt(uniq(c.workOrders.map(pmPeriodOf)).sort().reverse()), get: (w) => pmPeriodOf(w) },
    { key: "alert", label: "Has open alert note", type: "bool", group: "Flags", get: (w) => w.history.some((h) => h.flag === "Alert" && !h.resolvedAt) },
    { key: "reconciled", label: "Supplier bills reconciled", type: "select", group: "Money", options: () => [["all", "All parts reconciled"], ["some", "Some reconciled"], ["none", "None reconciled"], ["noparts", "No bought parts"]],
      get: (w) => { const m = w.materials.filter((x) => x.status !== "Taken from Truck"); const n = m.filter((x) => x.reconciledAt).length; return !m.length ? "noparts" : n === m.length ? "all" : n ? "some" : "none"; } },
    { key: "pending", label: "Has pending note", type: "bool", group: "Flags", get: (w) => w.history.some((h) => h.flag === "Pending" && !h.resolvedAt) },
    { key: "outOfSpec", label: "Reading out of spec", type: "bool", group: "Flags", get: (w) => Object.values(w.unitChecks ?? {}).some((u) => u.items.some((i) => i.out)) },
    { key: "unitsDone", label: "All unit tasks done", type: "bool", group: "Flags", get: (w) => { const u = Object.values(w.unitChecks ?? {}); return u.length > 0 && u.every(unitDone); } },
    { key: "hasLabour", label: "Has labour", type: "bool", group: "Money", get: (w) => w.time.length > 0 },
    { key: "hasMaterial", label: "Has material", type: "bool", group: "Money", get: (w) => w.materials.length > 0 },
    { key: "missingCost", label: "Material without cost", type: "bool", group: "Money", get: (w) => [...w.materials, ...w.quotedMaterials].some((m) => m.unitCost == null || m.unitCost === 0) },
    { key: "invoice", label: "Invoice", type: "select", group: "Money", options: () => [["has", "Has invoice"], ["none", "Has no invoice"], ["progress", "Progress billed"]],
      get: (w, c) => { const mine = c.invoices.filter((i) => i.woId === w.id && i.status !== "Cancelled"); return mine.length ? ["has", ...(mine.some((i) => i.progress) ? ["progress"] : [])] : ["none"]; } },
    { key: "notInvoiced", label: "Complete but not invoiced", type: "bool", group: "Money", get: (w, c) => w.kind === "WO" && w.billType === "Billable" && ["Complete", "Closed"].includes(deriveStatus(w)) && c.invoicedFor(w.id) === 0 },
    { key: "gm", label: "GP %", type: "num", group: "Money", get: (w, c) => { const e = c.econ(w); const m = w.kind === "QO" ? e?.quote.margin : e?.actual.margin; return m == null ? null : Math.round(m * 1000) / 10; } },
    { key: "quoted", label: "Quoted amount $", type: "num", group: "Money", get: (w, c) => c.econ(w)?.quote.sell ?? null },
    { key: "sell", label: "Actual sell $", type: "num", group: "Money", get: (w, c) => c.econ(w)?.actual.sell ?? null },
    { key: "invoiced", label: "Invoiced $", type: "num", group: "Money", get: (w, c) => c.invoicedFor(w.id) },
    { key: "followup", label: "Quote follow-up", type: "select", group: "Quote", options: () => [["chase", "Needs chasing"], ["expiring", "Expiring"], ["expired", "Expired"], ["stale-draft", "Stuck in draft"]], get: (w, c) => quoteFollowUp(w, c.settings.quoteFollowUpDays ?? 7) },
    { key: "quoteSent", label: "Quote sent", type: "date", group: "Dates", get: (w) => w.quoteSentAt?.slice(0, 10) },
    { key: "lastFollowUp", label: "Last quote follow-up", type: "date", group: "Dates", get: (w) => w.followUps?.[w.followUps.length - 1]?.at.slice(0, 10) },
    { key: "quoteApproved", label: "Quote approved", type: "date", group: "Dates", get: (w) => w.milestones?.quoteApproved?.at.slice(0, 10) },
    { key: "completed", label: "Work complete", type: "date", group: "Dates", get: (w) => w.milestones?.completed?.at.slice(0, 10) },
    { key: "closedOn", label: "Closed", type: "date", group: "Dates", get: (w) => w.milestones?.closed?.at.slice(0, 10) },
    { key: "updated", label: "Updated", type: "date", group: "Dates", get: (w) => w.history.reduce((a, h) => (h.at > a ? h.at : a), w.createdAt).slice(0, 10) },
    { key: "declineReason", label: "Decline reason", type: "select", group: "Quote", options: () => opt([...DECLINE_REASONS]), get: (w) => w.declineReason },
    { key: "created", label: "Created", type: "date", group: "Dates", get: (w) => w.createdAt.slice(0, 10) },
    { key: "gpAlerted", label: "GP% alerted", type: "date", group: "Dates", get: (w) => w.marginAlertAt?.slice(0, 10) },
    { key: "due", label: "Due", type: "date", group: "Dates", get: (w) => w.due?.slice(0, 10) },
    { key: "visit", label: "Visit scheduled", type: "date", group: "Dates", get: (w) => w.roles.map((r) => r.start?.slice(0, 10)) },
  ],
  columns: [
    { key: "id", label: "ID", get: (w) => w.id, href: (w) => `/work-orders/view?id=${w.id}` },
    { key: "kind", label: "Kind", get: (w) => w.kind, group: true },
    { key: "created", label: "Created", get: (w) => w.createdAt.slice(0, 10), kind: "date" },
    { key: "customer", label: "Customer", get: (w, c) => c.org(w.orgId)?.name, group: true },
    { key: "building", label: "Building", get: (w, c) => c.building(w.buildingId)?.name, group: true },
    { key: "city", label: "City", get: (w, c) => c.building(w.buildingId)?.city, group: true },
    { key: "ctype", label: "Contract type", get: (w, c) => c.contract(w.contractId)?.type, group: true },
    { key: "unit", label: "Business unit", get: (w, c) => c.contract(w.contractId)?.businessUnit, group: true },
    { key: "request", label: "Request", get: (w) => w.customerRequest },
    { key: "urgency", label: "Urgency", get: (w) => w.urgency, group: true },
    { key: "status", label: "Status", get: status, group: true },
    { key: "techs", label: "Techs", get: (w, c) => techIds(w).map((id) => c.person(id)?.initials).join(", ") },
    { key: "followUps", label: "Follow-ups", get: (w) => w.followUps?.length ?? 0, kind: "num" },
    { key: "quoted", label: "Quoted", get: (w, c) => c.econ(w)?.quote.sell ?? null, kind: "money", sum: true },
    { key: "sell", label: "Sell", get: (w, c) => c.econ(w)?.actual.sell ?? null, kind: "money", sum: true },
    { key: "invoiced", label: "Invoiced", get: (w, c) => c.invoicedFor(w.id), kind: "money", sum: true },
    { key: "gm", label: "GP %", get: (w, c) => { const e = c.econ(w); return (w.kind === "QO" ? e?.quote.margin : e?.actual.margin) ?? null; }, kind: "pct" },
    { key: "po", label: "PO", get: (w) => w.po },
    { key: "bill", label: "Bill type", get: (w) => w.billType, group: true },
    { key: "contract", label: "Contract ID", get: (w) => w.contractId },
    { key: "closed", label: "Closed", get: (w) => w.milestones?.closed?.at.slice(0, 10) ?? null, kind: "date" },
    { key: "wipnet", label: "WIP", get: (w, c) => (w.kind === "WO" && !w.closed ? c.econ(w)?.wipNoPst ?? null : null), kind: "money", sum: true },
    { key: "wip", label: "WIP with PST", get: (w, c) => (w.kind === "WO" && !w.closed ? c.econ(w)?.wip ?? null : null), kind: "money", sum: true },
    { key: "estH", label: "Est. h", get: (w) => w.quotedTime.reduce((a, t) => a + t.hours, 0), kind: "num", sum: true },
    { key: "actH", label: "Actual h", get: (w) => w.time.reduce((a, t) => a + t.hours, 0), kind: "num", sum: true },
    { key: "gpAlerted", label: "GP% alerted", get: (w) => w.marginAlertAt?.slice(0, 10) ?? "", kind: "date" },
  ],
};

/* ---------------- Roles assigned ---------------- */
type RoleRow = { w: WorkOrder; r: Role };
const roles: Entity<RoleRow> = {
  key: "role", label: "Roles assigned", gpp: "Roles", history: true, sort: "start", desc: true,
  rows: (c) => c.workOrders.flatMap((w) => w.roles.map((r) => ({ w, r }))), id: (x) => `${x.w.id}-${x.r.id}`,
  fields: [
    { key: "person", label: "Person", type: "select", options: (c) => c.people.map((p) => [String(p.id), p.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1])), get: (x) => String(x.r.personId ?? "") },
    { key: "type", label: "Role", type: "select", options: () => opt(["Primary Tech", "Secondary Tech", "Team Leader", "Internal", "Service Coordinator", "Invoice Contact", "Key Contact", "Property Contact", "PO# Contact", "Quote Contact", "Copy To"]), get: (x) => x.r.type },
    { key: "status", label: "Role status", type: "select", options: () => opt(["Holding", "Posted", "Assigned", "Declined", "Responding", "Incomplete", "Complete"]), get: (x) => x.r.status },
    { key: "assigned", label: "Assigned to someone", type: "bool", get: (x) => !!x.r.personId },
    { key: "scheduled", label: "Scheduled", type: "bool", get: (x) => !!x.r.start },
    { key: "start", label: "Scheduled start", type: "date", get: (x) => x.r.start?.slice(0, 10) },
    { key: "range", label: "Scheduled during (overlaps)", type: "date", get: (x) => roleDays(x.r) },
    { key: "confirm", label: "Date confirmation", type: "select", options: () => [["requested", "Requested, not confirmed"], ["late", "Requested, overdue (asked 24 h+ ago or starts within 24 h)"], ["confirmed", "Confirmed"]],
      get: (x) => (x.r.confirmedAt ? "confirmed" : x.r.confirmRequestedAt ? (confirmLate(x.r) ? ["requested", "late"] : "requested") : null) },
    { key: "skill", label: "Skill required", type: "select", options: (c) => opt(uniq(c.workOrders.flatMap((w) => w.roles.flatMap((r) => roleSkills(r))))), get: (x) => roleSkills(x.r) },
    { key: "instr", label: "Instructions", type: "text", get: (x) => x.r.instruction },
    { key: "woIds", label: "WO ID(s)", type: "ids", get: (x) => x.w.id },
    { key: "kind", label: "WO / Quote", type: "select", options: () => [["WO", "Work order"], ["QO", "Quote"]], get: (x) => x.w.kind },
    { key: "ctype", label: "Contract type", type: "select", options: () => opt(["Service", "Maintenance", "Installation"]), get: (x, c) => c.contract(x.w.contractId)?.type },
    { key: "unit", label: "Business unit", type: "select", options: (c) => opt(c.settings.businessUnits ?? uniq(c.contracts.map((k) => k.businessUnit))), get: (x, c) => c.contract(x.w.contractId)?.businessUnit },
    { key: "service", label: "Service type", type: "select", options: (c) => opt(uniq(c.contracts.map((k) => k.serviceType))), get: (x, c) => c.contract(x.w.contractId)?.serviceType },
    { key: "desc", label: "WO description (request, work)", type: "text", get: (x) => [x.w.name, x.w.customerRequest, x.w.workPerformed, x.w.workRecommended].join(" ") },
    { key: "addr", label: "Building / address", type: "text", get: (x, c) => { const b = c.building(x.w.buildingId); return b ? `${b.name} ${b.address} ${b.city}` : ""; } },
    { key: "lat", label: "GPS latitude", type: "num", get: (x, c) => c.building(x.w.buildingId)?.lat ?? null },
    { key: "lng", label: "GPS longitude", type: "num", get: (x, c) => c.building(x.w.buildingId)?.lng ?? null },
    { key: "created", label: "Role created date", type: "date", get: (x) => x.r.createdAt?.slice(0, 10) },
    { key: "org", label: "Customer", type: "select", options: orgOpts, get: (x) => String(x.w.orgId) },
    { key: "city", label: "City", type: "select", options: cityOpts, get: (x, c) => c.building(x.w.buildingId)?.city },
    { key: "wostatus", label: "WO status", type: "select", options: () => opt([...STATUSES, ...QSTAT]), get: (x) => status(x.w) },
  ],
  columns: [
    { key: "wo", label: "WO", get: (x) => x.w.id, href: (x) => `/work-orders/view?id=${x.w.id}` },
    { key: "person", label: "Person", get: (x, c) => c.person(x.r.personId)?.name ?? "— unassigned —", group: true },
    { key: "type", label: "Role", get: (x) => x.r.type, group: true },
    { key: "status", label: "Status", get: (x) => x.r.status, group: true },
    { key: "start", label: "Start", get: (x) => x.r.start?.slice(0, 16).replace("T", " "), kind: "date" },
    { key: "end", label: "End", get: (x) => x.r.end?.slice(0, 16).replace("T", " "), kind: "date" },
    { key: "hours", label: "Hours", get: (x) => (x.r.start && x.r.end ? Math.round((Date.parse(x.r.end) - Date.parse(x.r.start)) / 36e5 * 10) / 10 : null), kind: "num", sum: true },
    { key: "customer", label: "Customer", get: (x, c) => c.org(x.w.orgId)?.name, group: true },
    { key: "building", label: "Building", get: (x, c) => c.building(x.w.buildingId)?.name },
    { key: "confirm", label: "Confirmed", get: (x) => (x.r.confirmedAt ? "yes" : x.r.confirmRequestedAt ? "asked" : "") },
    { key: "due", label: "Due", get: (x) => x.w.due ?? "", kind: "date" },
    { key: "others", label: "Others", get: (x, c) => [...new Set(x.w.roles.filter((y) => y.id !== x.r.id && y.personId && y.personId !== x.r.personId).map((y) => c.person(y.personId)?.name).filter(Boolean))].join(", ") },
  ],
};

/* ---------------- Time entries ---------------- */
type TimeRow = { w: WorkOrder; t: TimeEntry; est: boolean };
const time: Entity<TimeRow> = {
  key: "time", label: "Time entries", gpp: "Time Entries", history: true, sort: "date", desc: true,
  ratios: [{ key: "prod", label: "Productivity", num: "billH", den: "actH" }],
  rows: (c) => c.workOrders.flatMap((w) => [...w.time.map((t) => ({ w, t, est: false })), ...w.quotedTime.map((t) => ({ w, t, est: true }))]), id: (x) => `${x.w.id}-${x.est ? "q" : "a"}-${x.t.id}`,
  fields: [
    { key: "ids", label: "Time ID(s)", type: "ids", get: (x) => x.t.id },
    { key: "est", label: "Actual / estimated", type: "select", options: () => [["actual", "Actual"], ["est", "Estimated (quote)"]], get: (x) => (x.est ? "est" : "actual") },
    { key: "prep", label: "Work vs quote prep", type: "select", options: () => [["work", "Work order labour"], ["prep", "Quote prep"]], get: (x) => (x.est ? null : x.w.kind === "QO" ? "prep" : "work") },
    { key: "kind", label: "Quote vs WO", type: "select", options: () => [["WO", "Work order"], ["QO", "Quote"]], get: (x) => x.w.kind },
    { key: "contractIds", label: "Contract ID(s)", type: "ids", get: (x) => x.w.contractId },
    { key: "service", label: "Service type", type: "select", options: (c) => opt(uniq(c.contracts.map((k) => k.serviceType))), get: (x, c) => c.contract(x.w.contractId)?.serviceType },
    { key: "estimate", label: "Estimate type", type: "select", options: () => [["Firm Price", "Firm price"], ["Estimate", "Estimate"], ["none", "Not quoted nor estimated"]], get: (x) => x.w.estimate ?? (x.w.kind === "QO" ? null : "none") },
    { key: "worker", label: "Worker", type: "select", options: staffOpts, get: (x) => String(x.t.personId) },
    { key: "type", label: "Entry type", type: "select", options: () => opt(["Regular", "OT 1.5", "OT 2.0", "Call Out 1.5", "Call Out 2.0"]), get: (x) => x.t.type },
    { key: "date", label: "Work date", type: "date", get: (x) => x.t.date },
    { key: "created", label: "Created date", type: "date", get: (x) => x.t.createdAt?.slice(0, 10) },
    { key: "note", label: "Note", type: "text", get: (x) => x.t.note },
    { key: "hours", label: "Hours", type: "num", get: (x) => x.t.hours },
    { key: "bill", label: "Bill type", type: "select", options: () => [...opt(["Billable", "Non-Billable All-Inclusive", "Non-Billable Warranty", "Non-Billable Training", "Non-Billable Other"]), ["nb", "Any non-billable"]], get: (x) => [x.w.billType, ...(x.w.billType.startsWith("Non") ? ["nb"] : [])] },
    { key: "woIds", label: "WO ID(s)", type: "ids", get: (x) => x.w.id },
    { key: "ctype", label: "Contract type", type: "select", options: () => opt(["Service", "Maintenance", "Installation"]), get: (x, c) => c.contract(x.w.contractId)?.type },
    { key: "unit", label: "Business unit", type: "select", options: (c) => opt(c.settings.businessUnits ?? uniq(c.contracts.map((k) => k.businessUnit))), get: (x, c) => c.contract(x.w.contractId)?.businessUnit },
    { key: "org", label: "Customer", type: "select", options: orgOpts, get: (x) => String(x.w.orgId) },
    { key: "wostatus", label: "WO status", type: "select", options: () => opt(STATUSES), get: (x) => status(x.w) },
  ],
  columns: [
    { key: "id", label: "ID", get: (x) => x.t.id },
    { key: "createdBy", label: "Entered by", get: (x, c) => (x.t.createdById != null ? c.person(x.t.createdById)?.name ?? "" : "") },
    { key: "date", label: "Date", get: (x) => x.t.date ?? "", kind: "date" },
    { key: "worker", label: "Worker", get: (x, c) => c.person(x.t.personId)?.name, group: true },
    { key: "type", label: "Type", get: (x) => x.t.type, group: true },
    { key: "est", label: "Act/Est", get: (x) => (x.est ? "Estimated" : "Actual"), group: true },
    { key: "hours", label: "Hours", get: (x) => x.t.hours, kind: "num", sum: true },
    // M-564: GPP Productivity Report / User Totals — actual, billable and overtime hours per worker (Report by Worker).
    { key: "actH", label: "Actual h", get: (x) => (x.est ? 0 : x.t.hours), kind: "num", sum: true },
    { key: "billH", label: "Billable h", get: (x) => (!x.est && x.w.kind === "WO" && x.w.billType === "Billable" ? x.t.hours : 0), kind: "num", sum: true },
    { key: "otH", label: "OT h", get: (x) => (!x.est && x.t.type !== "Regular" ? x.t.hours : 0), kind: "num", sum: true },
    { key: "wo", label: "WO", get: (x) => x.w.id, href: (x) => `/work-orders/view?id=${x.w.id}`, group: true },
    { key: "customer", label: "Customer", get: (x, c) => c.org(x.w.orgId)?.name, group: true },
    { key: "ctype", label: "Contract type", get: (x, c) => c.contract(x.w.contractId)?.type, group: true },
    { key: "bill", label: "Bill type", get: (x) => x.w.billType, group: true },
    { key: "note", label: "Note", get: (x) => x.t.note },
    { key: "created", label: "Created", get: (x) => x.t.createdAt?.slice(0, 10) ?? "", kind: "date" },
  ],
};

/* ---------------- Material entries ---------------- */
type MatRow = { w: WorkOrder; m: MaterialEntry; est: boolean };
const ext = (m: MaterialEntry) => (m.unitCost == null ? null : Math.round(m.unitCost * m.qty * 100) / 100);
const material: Entity<MatRow> = {
  key: "material", label: "Material entries", gpp: "Material Entries", history: true, sort: "wo", desc: true,
  rows: (c) => c.workOrders.flatMap((w) => [...w.materials.map((m) => ({ w, m, est: false })), ...w.quotedMaterials.map((m) => ({ w, m, est: true }))]), id: (x) => `${x.w.id}-${x.est ? "q" : "a"}-${x.m.id}`,
  fields: [
    { key: "inProcess", label: "In process (order to pickup)", type:"bool", get: (x)=>["to-order","ordered","pickup"].includes(materialStage(x.m)) },
    { key: "currentKind", label: "Current order type", type: "select", options: () => [["WO","Work order"],["QO","Quote"]], get: (x) => x.w.kind },
    { key: "materialIds", label: "Material ID(s)", type: "ids", get: (x) => x.m.id },
    { key: "leader", label: "Team leader", type: "select", options: staffOpts, get: (x) => x.w.roles.filter((r) => r.type === "Team Leader").map((r) => String(r.personId)) },
    { key: "extSell", label: "Extended sell price $", type: "num", get: (x,c) => { const k = c.contract(x.w.contractId); return k ? Math.round(materialSell(x.m,k)*100)/100 : null; } },
    { key: "item", label: "Part / material", type: "text", get: (x) => x.m.item },
    { key: "est", label: "Actual / estimated", type: "select", options: () => [["actual", "Actual"], ["est", "Estimated (quote)"]], get: (x) => (x.est ? "est" : "actual") },
    { key: "type", label: "Type", type: "select", options: (c) => opt(uniq(c.workOrders.flatMap((w) => w.materials.map((m) => m.type)))), get: (x) => x.m.type },
    { key: "vendor", label: "Vendor", type: "text", get: (x) => x.m.vendor },
    { key: "worker", label: "Worker", type: "select", options: staffOpts, get: (x) => String(x.m.personId ?? "") },
    { key: "status", label: "Status", type: "select", options: () => opt([...MATERIAL_STATUSES]), get: (x) => x.m.status },
    { key: "stage", label: "Purchasing stage", type: "select", options: () => [["to-order", "To order"], ["ordered", "On order"], ["pickup", "For pickup"], ["received", "Received"], ["untracked", "No status"]], get: (x) => materialStage(x.m) },
    { key: "late", label: "ETA overdue", type: "bool", get: (x) => etaLate(x.m) },
    { key: "eta", label: "ETA", type: "date", get: (x) => x.m.eta },
    { key: "orderRef", label: "Order / PO #", type: "text", get: (x) => x.m.orderRef },
    { key: "vinv", label: "Supplier invoice #", type: "text", get: (x) => x.m.vendorInvoice },
    { key: "vinvDate", label: "Supplier invoice date", type: "date", get: (x) => x.m.vendorInvoiceDate },
    { key: "reconciled", label: "Reconciled", type: "bool", get: (x) => !!x.m.reconciledAt },
    { key: "needsBill", label: "Needs supplier invoice", type: "bool", get: (x) => needsBill(x.m) && !x.m.reconciledAt },
    { key: "card", label: "Paid by company card", type: "bool", get: (x) => !!x.m.paidByCard },
    { key: "exported", label: "Exported to QuickBooks", type: "bool", get: (x) => !!x.m.billExportedAt },
    { key: "received", label: "Received", type: "bool", get: (x) => !!x.m.received },
    { key: "receivedOn", label: "Received date", type: "date", get: (x) => x.m.received?.slice(0, 10) },
    { key: "noCost", label: "Missing cost", type: "bool", get: (x) => x.m.unitCost == null || x.m.unitCost === 0 },
    { key: "pstExempt", label: "PST exempt", type: "bool", get: (x) => !!x.m.pstExempt },
    { key: "extCost", label: "Extended cost $", type: "num", get: (x) => ext(x.m) },
    { key: "woIds", label: "WO ID(s)", type: "ids", get: (x) => x.w.id },
    { key: "ctype", label: "Contract type", type: "select", options: () => opt(["Service", "Maintenance", "Installation"]), get: (x, c) => c.contract(x.w.contractId)?.type },
    { key: "contractIds", label: "Contract ID(s)", type: "ids", get: (x) => x.w.contractId },
    { key: "bu", label: "Business unit", type: "select", options: (c) => opt(uniq(c.contracts.map((k) => k.businessUnit).filter((v): v is string => !!v))), get: (x, c) => c.contract(x.w.contractId)?.businessUnit },
    { key: "service", label: "Contract service", type: "select", options: (c) => opt(uniq(c.contracts.map((k) => k.serviceType))), get: (x, c) => c.contract(x.w.contractId)?.serviceType },
    { key: "note", label: "Internal note", type: "text", get: (x) => x.m.note },
    { key: "created", label: "Created date", type: "date", get: (x) => x.m.createdAt?.slice(0, 10) },
    { key: "org", label: "Customer", type: "select", options: orgOpts, get: (x) => String(x.w.orgId) },
  ],
  columns: [
    { key: "wo", label: "WO", get: (x) => x.w.id, href: (x) => `/work-orders/view?id=${x.w.id}`, group: true },
    { key: "item", label: "Material", get: (x) => x.m.item, href: (x) => `/work-orders/view?id=${x.w.id}&tab=materials` + (x.est ? "" : `&grid=1&material=${x.m.id}`), group: true },
    { key: "type", label: "Type", get: (x) => x.m.type, group: true },
    { key: "est", label: "Act/Est", get: (x) => (x.est ? "Estimated" : "Actual"), group: true },
    { key: "qty", label: "Qty", get: (x) => x.m.qty, kind: "num", sum: true },
    { key: "unitCost", label: "Unit cost", get: (x) => x.m.unitCost, kind: "money" },
    { key: "extCost", label: "Ext cost", get: (x) => ext(x.m), kind: "money", sum: true },
    { key: "vendor", label: "Vendor", get: (x) => x.m.vendor, group: true },
    { key: "worker", label: "Worker", get: (x, c) => c.person(x.m.personId)?.name, group: true },
    { key: "status", label: "Status", get: (x) => x.m.status ?? "", group: true },
    { key: "eta", label: "ETA", get: (x) => x.m.eta ?? "", kind: "date" },
    { key: "vinv", label: "Supplier inv.", get: (x) => x.m.vendorInvoice, group: true },
    { key: "received", label: "Received", get: (x) => x.m.received?.slice(0, 10) ?? "", kind: "date" },
    { key: "customer", label: "Customer", get: (x, c) => c.org(x.w.orgId)?.name, group: true },
    { key: "note", label: "Note", get: (x) => x.m.note },
    { key: "sell", label: "Sell (ext.)", get: (x, c) => { const k = c.contract(x.w.contractId); return k ? materialSell(x.m, k) : null; }, kind: "money" },
    { key: "vinvDate", label: "Supp. inv. date", get: (x) => x.m.vendorInvoiceDate ?? "", kind: "date" },
    { key: "reconciledOn", label: "Reconciled", get: (x) => x.m.reconciledAt?.slice(0, 10) ?? "", kind: "date" },
    { key: "created", label: "Created", get: (x) => x.m.createdAt?.slice(0, 10) ?? "", kind: "date" },
  ],
};

/* ---------------- Invoices ---------------- */
/** Invoice status filter values: the real statuses plus GPP's two composites (M-479). */
export const INVOICE_STATUS_FILTERS = ["Draft", "Review Reqd", "Changes Reqd", "PO Requested", "PO Required", "Approved", "Sent", "Sent or Paid", "Paid", "Cancelled"] as const;
/** The status filter values an invoice answers to: its own status, "Sent or Paid" when sent or paid, and "PO Required"
 *  while its contract requires a PO and the work order has none (and it isn't sent, paid or cancelled yet). */
export function invoiceStatusKeys(i: Invoice, k?: Contract, w?: WorkOrder): string[] {
  const out: string[] = [i.status];
  if (i.status === "Sent" || i.status === "Paid") out.push("Sent or Paid");
  if (k?.poRequired && !invoicePo(i, w) && !["Sent", "Paid", "Cancelled"].includes(i.status)) out.push("PO Required");
  return out;
}
const invoice: Entity<Invoice> = {
  key: "invoice", label: "Invoices & credits", gpp: "Invoices/Credits", sort: "date", desc: true,
  rows: (c) => c.invoices, id: (i) => i.id,
  fields: [
    { key: "ids", label: "Invoice #(s)", type: "ids", get: (i) => i.id },
    { key: "credit", label: "Invoice / credit", type: "select", options: () => [["inv", "Invoice"], ["cr", "Credit"]], get: (i) => (i.credit ? "cr" : "inv") },
    { key: "status", label: "Status", type: "select", options: () => opt([...INVOICE_STATUS_FILTERS]), get: (i, c) => invoiceStatusKeys(i, c.contract(c.wo(i.woId)?.contractId), c.wo(i.woId)) },
    { key: "progress", label: "Progress billed", type: "bool", get: (i) => !!i.progress },
    { key: "date", label: "Invoice date", type: "date", get: (i) => i.date },
    { key: "amount", label: "Amount $ (before tax)", type: "num", get: (i) => invoiceSubtotal(i) },
    { key: "woIds", label: "WO ID(s)", type: "ids", get: (i) => i.woId },
    { key: "org", label: "Customer", type: "select", options: orgOpts, get: (i, c) => String(c.wo(i.woId)?.orgId ?? "") },
    { key: "coOrg", label: "C/O Org", type: "select", options: orgOpts, get: (i, c) => String(c.wo(i.woId)?.coOrgId ?? "") },
    { key: "parentOrg", label: "Parent Org", type: "select", options: orgOpts, get: (i, c) => String(c.org(c.wo(i.woId)?.orgId)?.parentId ?? "") },
    { key: "acct", label: "Accounting code", type: "text", get: (i, c) => c.org(c.wo(i.woId)?.orgId)?.accountCode },
    { key: "service", label: "Service type", type: "select", options: (c) => opt(uniq(c.contracts.map((k) => k.serviceType))), get: (i, c) => c.contract(c.wo(i.woId)?.contractId)?.serviceType },
    { key: "woClosed", label: "WO closed date", type: "date", get: (i, c) => c.wo(i.woId)?.milestones?.closed?.at.slice(0, 10) },
    { key: "po", label: "PO #", type: "text", get: (i, c) => invoicePo(i, c.wo(i.woId)) },
    { key: "ctype", label: "Contract type", type: "select", options: () => opt(["Service", "Maintenance", "Installation"]), get: (i, c) => c.contract(c.wo(i.woId)?.contractId)?.type },
    { key: "unit", label: "Business unit", type: "select", options: (c) => opt(c.settings.businessUnits ?? uniq(c.contracts.map((k) => k.businessUnit))), get: (i, c) => c.contract(c.wo(i.woId)?.contractId)?.businessUnit },
    { key: "bldg", label: "Building", type: "text", group: "Where", get: (i, c) => c.building(c.wo(i.woId)?.buildingId)?.name },
    { key: "loc", label: "Location (address or city)", type: "text", group: "Where", get: (i, c) => { const b = c.building(c.wo(i.woId)?.buildingId); return b ? `${b.address} ${b.city}` : ""; } },
    { key: "rep", label: "Sales rep (contract)", type: "select", group: "Where", options: staffOpts, get: (i, c) => String(c.contract(c.wo(i.woId)?.contractId)?.salesRepId ?? "") },
  ],
  columns: [
    { key: "id", label: "Invoice #", get: (i) => i.id, href: (i) => `/print?doc=invoice&id=${i.id}` },
    { key: "date", label: "Date", get: (i) => i.date, kind: "date" },
    { key: "status", label: "Status", get: (i) => i.status, group: true },
    { key: "kind", label: "Kind", get: (i) => (i.credit ? "Credit" : i.progress ? "Progress" : "Invoice"), group: true },
    { key: "customer", label: "Customer", get: (i, c) => c.org(c.wo(i.woId)?.orgId)?.name, group: true },
    { key: "wo", label: "WO", get: (i) => i.woId, href: (i) => `/work-orders/view?id=${i.woId}` },
    { key: "ctype", label: "Contract type", get: (i, c) => c.contract(c.wo(i.woId)?.contractId)?.type, group: true },
    { key: "amount", label: "Subtotal", get: (i) => invoiceSubtotal(i), kind: "money", sum: true },
    { key: "gst", label: "GST", get: (i) => invoiceGst(i), kind: "money", sum: true },
    { key: "total", label: "Incl GST", get: (i) => invoiceTotal(i), kind: "money", sum: true },
    { key: "parent", label: "Parent", get: (i, c) => c.org(c.org(c.wo(i.woId)?.orgId)?.parentId)?.name, group: true },
    { key: "coOrg", label: "C/O", get: (i, c) => c.org(c.wo(i.woId)?.coOrgId)?.name, group: true },
    { key: "building", label: "Building", get: (i, c) => c.building(c.wo(i.woId)?.buildingId)?.name, group: true },
  ],
};

/* ---------------- Equipment ---------------- */
const equipment: Entity<Equipment> = {
  key: "equipment", label: "Equipment", sort: "tag",
  rows: (c) => c.equipment, id: (e) => e.id,
  fields: [
    { key: "fSize", label: "Filter size", type: "select", group: "Filters & belts", options: (c) => opt(uniq(c.equipment.flatMap((e) => (e.filterItems ?? []).map((x) => x.size)))), get: (e) => (e.filterItems ?? []).map((x) => x.size) },
    { key: "fType", label: "Filter type", type: "select", group: "Filters & belts", options: (c) => opt(uniq(c.equipment.flatMap((e) => (e.filterItems ?? []).map((x) => x.type ?? "")).filter(Boolean))), get: (e) => (e.filterItems ?? []).map((x) => x.type ?? "") },
    { key: "ids", label: "ID(s)", type: "ids", get: (e) => e.id },
    { key: "tag", label: "Tag", type: "text", get: (e) => e.tag },
    { key: "type", label: "Equipment type", type: "select", options: (c) => opt(uniq(c.equipment.map((e) => e.type))), get: (e) => e.type },
    { key: "mfr", label: "Manufacturer", type: "select", options: (c) => opt(uniq(c.equipment.map((e) => e.manufacturer))), get: (e) => e.manufacturer },
    { key: "model", label: "Model", type: "text", get: (e) => e.model },
    { key: "serial", label: "Serial #", type: "text", get: (e) => e.serial },
    { key: "dupSerial", label: "Duplicate serial", type: "bool", get: (e, c) => !!e.serial && c.equipment.filter((x) => x.serial && x.serial.trim().toLowerCase() === e.serial!.trim().toLowerCase()).length > 1 },
    { key: "location", label: "Location / area", type: "text", get: (e) => `${e.location ?? ""} ${e.areaServed ?? ""}` },
    { key: "refrigerant", label: "Refrigerant", type: "select", options: (c) => opt(uniq(c.equipment.map((e) => e.refrigerant))), get: (e) => e.refrigerant },
    { key: "status", label: "Status", type: "select", options: () => [["Active", "Active"], ["Inactive", "Inactive"]], get: (e) => e.status ?? "Active" },
    { key: "filterSize", label: "Filter size", type: "text", get: (e) => unitFilters(e).map((f) => `${f.size} ${normSize(f.size)}`).join(" ") },
    { key: "tonnage", label: "Tonnage", type: "num", get: (e) => e.tonnage },
    { key: "qty", label: "Quantity", type: "num", get: (e) => e.quantity ?? 1 },
    { key: "hp", label: "Horsepower", type: "num", get: (e) => e.hp },
    { key: "notes", label: "Notes", type: "text", get: (e) => e.notes },
    { key: "custRef", label: "Customer ref #", type: "text", get: (e) => e.customerRef },
    { key: "filters", label: "Filters", type: "text", get: (e) => e.filters },
    { key: "belts", label: "Belts", type: "text", get: (e) => e.belts },
    { key: "year", label: "Year installed", type: "num", get: (e) => e.installedYear },
    { key: "mfgYear", label: "Year mfg", type: "num", get: (e) => e.mfgYear },
    { key: "voltage", label: "Voltage", type: "text", get: (e) => e.voltage },
    { key: "phase", label: "Phase", type: "select", options: () => [["1", "1-phase"], ["3", "3-phase"]], get: (e) => e.phase },
    { key: "economizer", label: "Economizer", type: "bool", get: (e) => !!e.economizer },
    { key: "pending", label: "Has work for next visit", type: "bool", get: (e) => (e.pendingWork ?? []).some((p) => !p.doneAt) },
    { key: "bldg", label: "Building", type: "text", get: (e, c) => `${c.building(e.buildingId)?.name ?? ""} ${c.building(e.buildingId)?.address ?? ""}` },
    { key: "org", label: "Customer", type: "select", options: orgOpts, get: (e, c) => String(c.building(e.buildingId)?.orgId ?? "") },
    { key: "inspected", label: "Last inspected", type: "date", get: (e) => e.lastInspected },
    { key: "created", label: "Created date", type: "date", get: (e) => e.createdAt?.slice(0, 10) },
  ],
  columns: [
    { key: "tag", label: "Tag", get: (e) => e.tag, href: (e) => `/equipment?id=${e.id}` },
    { key: "type", label: "Type", get: (e) => e.type, group: true },
    { key: "mfr", label: "Manufacturer", get: (e) => e.manufacturer, group: true },
    { key: "model", label: "Model", get: (e) => e.model },
    { key: "serial", label: "Serial", get: (e) => e.serial },
    { key: "location", label: "Location", get: (e) => e.location },
    { key: "building", label: "Building", get: (e, c) => c.building(e.buildingId)?.name, group: true },
    { key: "customer", label: "Customer", get: (e, c) => c.org(c.building(e.buildingId)?.orgId)?.name, group: true },
    { key: "refrigerant", label: "Refrigerant", get: (e) => e.refrigerant, group: true },
    { key: "filters", label: "Filters", get: (e) => e.filters },
    { key: "belts", label: "Belts", get: (e) => e.belts },
    { key: "tonnage", label: "Tons", get: (e) => e.tonnage, kind: "num", sum: true },
    { key: "status", label: "Status", get: (e) => e.status ?? "Active", group: true },
    { key: "created", label: "Created", get: (e) => e.createdAt?.slice(0, 10) ?? "", kind: "date" },
  ],
};

/* ---------------- Buildings, organizations, people, contracts ---------------- */
const building: Entity<Building> = {
  key: "building", label: "Buildings", sort: "name",
  rows: (c) => c.buildings, id: (b) => b.id,
  fields: [
    { key: "ids", label: "ID(s)", type: "ids", get: (b) => b.id },
    { key: "name", label: "Name / address", type: "text", get: (b) => `${b.name} ${b.address} ${b.extraAddress ?? ""} ${(b.moreAddresses ?? []).join(" ")}` },
    { key: "desc", label: "Description", type: "text", get: (b) => b.description },
    { key: "streetNo", label: "Street #", type: "num", get: (b) => streetNumber(b.address) },
    { key: "city", label: "City", type: "select", options: cityOpts, get: (b) => b.city },
    { key: "province", label: "Province", type: "select", options: (c) => opt(uniq(c.buildings.map((b) => b.province))), get: (b) => b.province },
    { key: "org", label: "Customer", type: "select", options: orgOpts, get: (b) => String(b.orgId) },
    { key: "parentOrg", label: "Parent org", type: "select", options: parentOpts, get: (b, c) => lineage(c, b.orgId) },
    { key: "rep", label: "Sales rep (contract)", type: "select", options: staffOpts, get: (b, c) => c.contracts.filter((k) => k.buildingIds.includes(b.id) && k.salesRepId != null).map((k) => String(k.salesRepId)) },
    { key: "contacts", label: "Has contacts", type: "bool", get: (b, c) => c.people.some((p) => !p.anonymizedAt && (p.positions ?? []).some((x) => x.buildingId === b.id && x.status === "Active")) },
    { key: "dups", label: "Possible duplicates", type: "bool", get: (b, c) => dupBldgs(c).has(b.id) },
    { key: "near", label: "Within 5 km of building", type: "select", options: bldgOpts, get: (b, c) => buildingsNear(c.buildings, b.id).map(String) },
    { key: "ctype", label: "Has contract type", type: "select", options: () => opt(["Service", "Maintenance", "Installation"]), get: (b, c) => c.contracts.filter((k) => k.active && k.buildingIds.includes(b.id)).map((k) => k.type) },
    { key: "cbu", label: "Contract business unit", type: "select", options: (c) => opt(uniq(c.contracts.map((k) => k.businessUnit))), get: (b, c) => c.contracts.filter((k) => k.active && k.buildingIds.includes(b.id)).map((k) => k.businessUnit ?? "") },
    { key: "cstatus", label: "Contract status", type: "select", options: () => [["Active", "Active"], ["Inactive", "Inactive"]], get: (b, c) => c.contracts.filter((k) => k.buildingIds.includes(b.id)).map((k) => (k.active ? "Active" : "Inactive")) },
    { key: "noContract", label: "No active contract", type: "bool", get: (b, c) => !c.contracts.some((k) => k.active && k.buildingIds.includes(b.id)) },
    { key: "keys", label: "Keys required", type: "bool", get: (b) => !!b.keysRequired },
    { key: "zone", label: "Zone", type: "select", options: (c) => opt(c.settings.zones ?? uniq(c.buildings.map((b) => b.zone))), get: (b) => b.zone },
    { key: "noPos", label: "No map position", type: "bool", get: (b) => b.lat == null },
    { key: "created", label: "Created date", type: "date", get: (b) => b.createdAt?.slice(0, 10) },
    { key: "bstatus", label: "Building status", type: "select", options: () => [["Active", "Active"], ["Inactive", "Inactive"]], get: (b) => (b.inactive ? "Inactive" : "Active") },
  ],
  columns: [
    { key: "name", label: "Building", get: (b) => b.name, href: (b) => `/buildings?id=${b.id}#b${b.id}` },
    { key: "bstatus", label: "Status", get: (b) => (b.inactive ? "Inactive" : "Active"), group: true },
    { key: "address", label: "Address", get: (b) => b.address },
    { key: "city", label: "City", get: (b) => b.city, group: true },
    { key: "customer", label: "Customer", get: (b, c) => c.org(b.orgId)?.name, group: true },
    { key: "units", label: "Units", get: (b, c) => c.equipment.filter((e) => e.buildingId === b.id).length, kind: "num", sum: true },
    { key: "wos", label: "Work orders", get: (b, c) => c.workOrders.filter((w) => w.buildingId === b.id && w.kind === "WO").length, kind: "num", sum: true },
    { key: "created", label: "Created", get: (b) => b.createdAt?.slice(0, 10) ?? "", kind: "date" },
  ],
};
const org: Entity<Org> = {
  key: "org", label: "Organizations", sort: "name",
  rows: (c) => c.orgs, id: (o) => o.id,
  fields: [
    { key: "ids", label: "ID(s)", type: "ids", get: (o) => o.id },
    { key: "name", label: "Name", type: "text", get: (o) => `${o.name} ${o.shortName ?? ""}` },
    { key: "code", label: "Accounting code", type: "text", get: (o) => o.accountCode },
    { key: "vendorCode", label: "Vendor code", type: "text", get: (o) => o.vendorCode },
    { key: "lineage", label: "Org lineage (under)", type: "select", options: parentOpts, get: (o, c) => lineage(c, o.id) },
    { key: "category", label: "Type", type: "select", options: (c) => opt(uniq(c.orgs.flatMap((o) => orgCategories(o)))), get: (o) => orgCategories(o) },
    { key: "parent", label: "Parent", type: "select", options: orgOpts, get: (o) => String(o.parentId ?? "") },
    { key: "ctype", label: "Has contract type", type: "select", options: () => opt(["Service", "Maintenance", "Installation"]), get: (o, c) => c.contracts.filter((k) => k.active && k.orgId === o.id).map((k) => k.type) },
    { key: "city", label: "City", type: "select", options: cityOpts, get: (o, c) => c.buildings.filter((b) => b.orgId === o.id).map((b) => b.city) },
    { key: "dups", label: "Duplicates (similar name)", type: "bool", get: (o, c) => duplicateOrgIds(c.orgs).has(o.id) },
    { key: "web", label: "Website", type: "text", get: (o) => o.web },
    { key: "created", label: "Created date", type: "date", get: (o) => o.createdAt?.slice(0, 10) },
    { key: "status", label: "Status", type: "select", options: () => opt([...ORG_STATUSES]), get: (o) => o.status ?? "Active" },
  ],
  columns: [
    { key: "name", label: "Organization", get: (o) => o.name, href: (o) => `/orgs?id=${o.id}` },
    { key: "category", label: "Type", get: (o) => orgCategories(o).join(" · "), group: true },
    { key: "code", label: "Account code", get: (o) => o.accountCode },
    { key: "short", label: "Short name", get: (o) => o.shortName },
    { key: "parent", label: "Parent", get: (o, c) => c.org(o.parentId)?.name, group: true },
    { key: "buildings", label: "Buildings", get: (o, c) => c.buildings.filter((b) => b.orgId === o.id).length, kind: "num", sum: true },
    { key: "wos", label: "Work orders", get: (o, c) => c.workOrders.filter((w) => w.orgId === o.id && w.kind === "WO").length, kind: "num", sum: true },
  ],
};
const person: Entity<Person> = {
  key: "person", label: "People", sort: "name",
  rows: (c) => c.people, id: (p) => p.id,
  fields: [
    { key: "ids", label: "ID(s)", type: "ids", get: (p) => p.id },
    { key: "name", label: "Name", type: "text", get: (p) => p.name },
    { key: "kind", label: "Category", type: "select", options: () => [["staff", "Staff"], ["contact", "Customer contact"]], get: (p) => p.kind },
    { key: "group", label: "Group", type: "select", options: () => opt(["Journeyman", "Apprentice", "Office"]), get: (p) => p.group },
    { key: "skill", label: "Skill", type: "select", options: (c) => opt(uniq([...SKILLS, ...c.people.flatMap((p) => p.skills ?? [])])), get: (p) => p.skills ?? [] },
    { key: "org", label: "Organization", type: "select", options: orgOpts, get: (p) => [String(p.orgId ?? ""), ...(p.positions ?? []).filter((x) => x.orgId != null).map((x) => String(x.orgId))] },
    { key: "orgPos", label: "Org position", type: "select", options: () => opt(ORG_POSITIONS), get: (p) => (p.positions ?? []).filter((x) => x.orgId != null && x.status === "Active").map((x) => x.position) },
    { key: "orgType", label: "Org type", type: "select", options: (c) => opt(uniq(c.orgs.flatMap((o) => orgCategories(o)))), get: (p, c) => [p.orgId, ...(p.positions ?? []).map((x) => x.orgId)].flatMap((id) => { const o = c.org(id ?? undefined); return o ? orgCategories(o) : []; }) },
    { key: "bldgPos", label: "Building position", type: "select", options: () => opt(BUILDING_POSITIONS), get: (p) => (p.positions ?? []).filter((x) => x.buildingId != null && x.status === "Active").map((x) => x.position) },
    { key: "bldg", label: "Building", type: "select", options: bldgOpts, get: (p) => (p.positions ?? []).filter((x) => x.buildingId != null && x.status === "Active").map((x) => String(x.buildingId)) },
    { key: "dups", label: "Possible duplicates", type: "bool", get: (p, c) => dupPeople(c).has(p.id) },
    { key: "phone", label: "Phone", type: "text", get: (p) => p.phone },
    { key: "email", label: "Email", type: "text", get: (p) => p.email },
    { key: "woRole", label: "Work order role", type: "select", options: (c) => opt(uniq(c.workOrders.flatMap((w) => w.roles.map((r) => r.type)))), get: (p, c) => uniq(c.workOrders.flatMap((w) => w.roles.filter((r) => r.personId === p.id).map((r) => r.type))) },
    { key: "hasRole", label: "Has a role on any WO", type: "bool", get: (p, c) => c.workOrders.some((w) => w.roles.some((r) => r.personId === p.id)) },
    { key: "created", label: "Created date", type: "date", get: (p) => p.createdAt?.slice(0, 10) },
    { key: "leader", label: "Team leader", type: "select", options: staffOpts, get: (p) => String(p.teamLeaderId ?? "") },
  ],
  columns: [
    { key: "name", label: "Person", get: (p) => p.name, href: (p) => `/people?id=${p.id}` },
    { key: "kind", label: "Category", get: (p) => (p.kind === "staff" ? "Staff" : "Contact"), group: true },
    { key: "title", label: "Title", get: (p) => p.title, group: true },
    { key: "group", label: "Group", get: (p) => p.group, group: true },
    { key: "leader", label: "Team leader", get: (p, c) => c.person(p.teamLeaderId)?.name, group: true },
    { key: "org", label: "Organization", get: (p, c) => c.org(p.orgId)?.name, group: true },
    { key: "email", label: "Email", get: (p) => p.email },
    { key: "phone", label: "Phone", get: (p) => p.phone },
    { key: "wos", label: "WOs", get: (p, c) => c.workOrders.filter((w) => w.roles.some((r) => r.personId === p.id)).length, kind: "num", sum: true },
  ],
};
const contract: Entity<Contract> = {
  // M-565: GPP "Distinct Complex Count" / "Number of Contract Buildings" — a complex is the top parent building.
  distinct: [
    { key: "complexes", label: "Distinct complexes", values: (k, c) => k.buildingIds.map((id) => { let b = c.buildings.find((x) => x.id === id); for (let i = 0; b?.parentBuildingId != null && i < 20; i++) { const up = c.buildings.find((x) => x.id === b!.parentBuildingId); if (!up) break; b = up; } return b?.id ?? id; }) },
    { key: "bldgs", label: "Distinct buildings", values: (k) => k.buildingIds },
  ],
  key: "contract", label: "Contracts", sort: "id",
  rows: (c) => c.contracts, id: (k) => k.id,
  fields: [
    { key: "ids", label: "Contract ID(s)", type: "ids", get: (k) => k.id },
    { key: "unit", label: "Business unit", type: "select", options: (c) => opt(c.settings.businessUnits ?? uniq(c.contracts.map((k) => k.businessUnit))), get: (k) => k.businessUnit },
    { key: "type", label: "Contract type", type: "select", options: () => opt(["Service", "Maintenance", "Installation"]), get: (k) => k.type },
    { key: "service", label: "Service type", type: "select", options: (c) => opt(uniq(c.contracts.map((k) => k.serviceType))), get: (k) => k.serviceType },
    { key: "org", label: "Customer", type: "select", options: orgOpts, get: (k) => String(k.orgId) },
    { key: "bldg", label: "Building", type: "text", get: (k, c) => k.buildingIds.map((id) => c.building(id)?.name ?? "").join(" ") },
    { key: "rep", label: "Sales rep", type: "select", options: staffOpts, get: (k) => String(k.salesRepId ?? "") },
    { key: "leader", label: "Team leader", type: "select", options: staffOpts, get: (k) => contractRoles(k).filter((r) => r.type === "Team Leader" && r.active).map((r) => String(r.personId)) },
    { key: "contacts", label: "Has contacts", type: "bool", get: (k) => contractRoles(k).some((r) => r.active) },
    { key: "active", label: "Active", type: "bool", get: (k) => k.active },
    { key: "locked", label: "Locked rates", type: "bool", get: (k) => k.lockRates },
    { key: "template", label: "Rate template", type: "bool", get: (k) => k.ratesTemplate },
    { key: "poRequired", label: "PO required", type: "bool", get: (k) => k.poRequired },
    { key: "allIncl", label: "All-inclusive", type: "bool", get: (k) => k.allInclusive },
    { key: "card", label: "Card on file", type: "bool", get: (k) => !!k.cardOnFile },
    { key: "autoRenew", label: "Auto-renew", type: "bool", get: (k) => !!k.autoRenew },
    { key: "credit", label: "Credit approved", type: "bool", get: (k) => !!k.creditApproved },
    { key: "issue", label: "Account issue", type: "bool", get: (k) => !!k.accountIssue },
    { key: "created", label: "Created date", type: "date", get: (k) => k.createdAt?.slice(0, 10) },
    { key: "internal", label: "Internal", type: "bool", get: (k) => !!k.internal },
    { key: "kpiExcl", label: "KPI exclusion", type: "bool", get: (k) => !!k.kpiExclude },
    { key: "start", label: "Start date", type: "date", get: (k) => k.start },
    { key: "end", label: "End date", type: "date", get: (k) => k.end },
  ],
  columns: [
    { key: "id", label: "Contract", get: (k) => k.id, href: (k) => `/contracts/view?id=${k.id}` },
    { key: "type", label: "Type", get: (k) => k.type, group: true },
    { key: "service", label: "Service", get: (k) => k.serviceType, group: true },
    { key: "unit", label: "Business unit", get: (k) => k.businessUnit, group: true },
    { key: "customer", label: "Customer", get: (k, c) => c.org(k.orgId)?.name, group: true },
    { key: "buildings", label: "Buildings", get: (k) => k.buildingIds.length, kind: "num", sum: true },
    { key: "start", label: "Start", get: (k) => k.start, kind: "date" },
    { key: "end", label: "End", get: (k) => k.end ?? "", kind: "date" },
    { key: "active", label: "Status", get: (k) => (k.active ? "Active" : "Inactive"), group: true },
    { key: "rep", label: "Sales rep", get: (k, c) => c.person(k.salesRepId)?.name ?? "", group: true },
    { key: "journeyman", label: "Journeyman $/h", get: (k) => k.rates.journeyman, kind: "money" },
  ],
};

/* ---------------- Time off (GPP "Find > Time Off") ---------------- */
const days = (t: TimeOff, c: H) => timeOffDays(t, c.timeOff ?? []);
const worker = (t: TimeOff, c: H) => (t.personId === 0 ? "Everyone (company)" : c.person(t.personId)?.name ?? "");
const timeoff: Entity<TimeOff> = {
  key: "timeoff", label: "Time off", gpp: "Time Off", sort: "start", desc: true,
  rows: (c) => c.timeOff ?? [], id: (t) => t.id,
  fields: [
    { key: "ids", label: "Vac ID", type: "ids", get: (t) => t.id },
    { key: "worker", label: "Worker", type: "select", options: (c) => [["0", "Everyone (company)"], ...staffOpts(c)], get: (t) => String(t.personId) },
    { key: "start", label: "Start Date", type: "date", get: (t) => t.start },
    { key: "end", label: "End Date", type: "date", get: (t) => t.end },
    { key: "kind", label: "Type", type: "select", options: () => opt(["Vacation", "Sick", "Training", "Stat holiday", "Other"]), get: (t) => t.kind },
    { key: "note", label: "Vac Note", type: "text", get: (t) => t.note },
    { key: "by", label: "Created By", type: "text", get: (t) => t.requestedBy },
    { key: "created", label: "Created Date", type: "date", get: (t) => t.requestedAt?.slice(0, 10) },
    { key: "paid", label: "Paid Date", type: "date", get: (t) => t.paidDate },
    { key: "status", label: "Status", type: "select", options: () => opt(["Requested", "Approved", "Declined"]), get: (t) => t.status ?? "Approved" },
  ],
  columns: [
    { key: "id", label: "ID", get: (t) => t.id },
    { key: "worker", label: "Time Off For Worker", get: worker, group: true },
    { key: "kind", label: "Type", get: (t) => t.kind, group: true },
    { key: "start", label: "Time Off Begin Date", get: (t) => t.start, kind: "date" },
    { key: "end", label: "Time Off End Date", get: (t) => t.end, kind: "date" },
    { key: "days", label: "Time Off Days", get: (t, c) => days(t, c), kind: "num", sum: true },
    { key: "note", label: "Note", get: (t) => t.note ?? "" },
    { key: "created", label: "Created", get: (t) => t.requestedAt?.slice(0, 10) ?? "", kind: "date" },
    { key: "by", label: "By", get: (t) => t.requestedBy ?? "", group: true },
    { key: "status", label: "Status", get: (t) => t.status ?? "Approved", group: true },
  ],
};

/* ---------------- Procedures done on jobs (GPP "Find > Procedures"): work order checklists and per-unit tasks ---------------- */
type ProcRow = { w: WorkOrder; procedureId: number; name: string; kind: "Work Order" | "Equipment"; eqId?: number; items: { done: boolean; by?: string; at?: string }[] };
const procRows = (c: H): ProcRow[] => c.workOrders.flatMap((w) => [
  ...(w.checklists ?? []).map((k) => ({ w, procedureId: k.procedureId, name: k.name, kind: "Work Order" as const, items: k.items })),
  ...Object.entries(w.unitChecks ?? {}).map(([eq, k]) => ({ w, procedureId: k.procedureId, name: k.name, kind: "Equipment" as const, eqId: Number(eq), items: k.items })),
]);
const procDone = (x: ProcRow) => x.items.length > 0 && x.items.every((i) => i.done);
const procs: Entity<ProcRow> = {
  key: "procedures", label: "Procedures", gpp: "Procedures", history: true, sort: "created", desc: true,
  rows: procRows, id: (x) => `${x.w.id}-${x.kind === "Equipment" ? `e${x.eqId}` : `p${x.procedureId}`}`,
  fields: [
    { key: "ids", label: "Proc ID", type: "ids", get: (x) => x.procedureId },
    { key: "name", label: "Proc Name", type: "text", get: (x) => x.name },
    { key: "etype", label: "Entity Type", type: "select", options: () => opt(["Work Order", "Equipment"]), get: (x) => x.kind },
    { key: "eid", label: "Entity ID", type: "ids", get: (x) => (x.kind === "Equipment" ? [x.eqId!, x.w.id] : x.w.id) },
    { key: "by", label: "Done By", type: "text", get: (x) => x.items.map((i) => i.by ?? "") },
    { key: "created", label: "Created Date", type: "date", get: (x) => x.w.createdAt.slice(0, 10) },
    { key: "status", label: "Status", type: "select", options: () => [["Done", "Done"], ["NotDone", "Not done"]], get: (x) => (procDone(x) ? "Done" : "NotDone") },
  ],
  columns: [
    { key: "id", label: "ID", get: (x) => x.procedureId },
    { key: "name", label: "Procedure Name", get: (x) => x.name, group: true },
    { key: "etype", label: "Entity Type", get: (x) => x.kind, group: true },
    { key: "entity", label: "Entity", get: (x, c) => (x.kind === "Equipment" ? `${c.equip(x.eqId)?.tag ?? x.eqId} (#${x.eqId})` : `WO ${x.w.id}`), href: (x) => (x.kind === "Equipment" ? `/equipment?id=${x.eqId}` : `/work-orders/view?id=${x.w.id}`) },
    { key: "wo", label: "WO", get: (x) => x.w.id, href: (x) => `/work-orders/view?id=${x.w.id}` },
    { key: "items", label: "Items Done", get: (x) => `${x.items.filter((i) => i.done).length}/${x.items.length}` },
    { key: "created", label: "Created", get: (x) => x.w.createdAt.slice(0, 10), kind: "date" },
    { key: "by", label: "By", get: (x) => [...new Set(x.items.map((i) => i.by).filter(Boolean))].join(", ") },
    { key: "status", label: "Status", get: (x) => (procDone(x) ? "Done" : "Not done"), group: true },
  ],
};

/* ---------------- Catalogs (GPP admin "Equipment Types", "Filter Definitions" / "Filter Types", "Belts") ---------------- */
const active = (c: H) => c.equipment.filter((e) => e.status !== "Inactive");
type ETypeRow = { id: number; name: string };
const etypes: Entity<ETypeRow> = {
  key: "etypes", label: "Equipment types", gpp: "Equipment Types", sort: "name",
  rows: (c) => [...new Set([...(c.settings.equipmentTypes ?? []), ...c.equipment.map((e) => e.type)])].filter(Boolean).sort().map((name, i) => ({ id: i + 1, name })),
  id: (x) => x.name,
  fields: [
    { key: "name", label: "Equip Type Name", type: "text", get: (x) => x.name },
    { key: "proc", label: "Has a procedure", type: "bool", get: (x, c) => (c.procedures ?? []).some((p) => p.equipmentType === x.name) },
    { key: "units", label: "Active units", type: "num", get: (x, c) => active(c).filter((e) => e.type === x.name).length },
  ],
  columns: [
    { key: "name", label: "Equipment Type", get: (x) => x.name, href: (x) => `/search?e=equipment&f.type=${encodeURIComponent(x.name)}` },
    { key: "units", label: "Active Units", get: (x, c) => active(c).filter((e) => e.type === x.name).length, kind: "num", sum: true },
    { key: "proc", label: "Procedure", get: (x, c) => (c.procedures ?? []).find((p) => p.equipmentType === x.name)?.name ?? "" },
    { key: "listed", label: "In Settings List", get: (x, c) => ((c.settings.equipmentTypes ?? []).includes(x.name) ? "Yes" : "No"), group: true },
  ],
};
const usedFilters = (c: H, size?: string, type?: string) => active(c).reduce((a, e) => a + (e.filterItems ?? []).filter((f) => f.size === size && (!type || !f.type || f.type === type)).reduce((n, f) => n + f.qty, 0), 0);
const filters: Entity<PriceItem> = {
  key: "filters", label: "Filter definitions", gpp: "Filter Definitions", sort: "size",
  rows: (c) => (c.priceBook ?? []).filter((p) => p.category === "filter"), id: (p) => p.id,
  fields: [
    { key: "ids", label: "Filter ID", type: "ids", get: (p) => p.id },
    { key: "name", label: "Filter Name", type: "text", get: (p) => p.name },
    { key: "size", label: "Filter Size", type: "text", get: (p) => p.size },
    { key: "ftype", label: "Filter Type", type: "select", options: (c) => opt(uniq(c.priceBook?.filter((p) => p.category === "filter").map((p) => p.filterType) ?? [])), get: (p) => p.filterType },
    { key: "cost", label: "Filter Cost", type: "num", get: (p) => p.unitCost },
    { key: "vendor", label: "Vendor", type: "text", get: (p) => p.vendor },
  ],
  columns: [
    { key: "id", label: "ID", get: (p) => p.id },
    { key: "name", label: "Filter", get: (p) => p.name },
    { key: "size", label: "Size", get: (p) => p.size ?? "" },
    { key: "type", label: "Type", get: (p) => p.filterType ?? "", group: true },
    { key: "cost", label: "Cost", get: (p) => p.unitCost, kind: "money" },
    { key: "vendor", label: "Vendor", get: (p) => p.vendor ?? "", group: true },
    { key: "used", label: "In Units (qty)", get: (p, c) => usedFilters(c, p.size, p.filterType), kind: "num", sum: true },
  ],
};
const belts: Entity<PriceItem> = {
  key: "belts", label: "Belts", gpp: "Belts", sort: "code",
  rows: (c) => (c.priceBook ?? []).filter((p) => p.category === "belt"), id: (p) => p.id,
  fields: [
    { key: "ids", label: "Belt ID", type: "ids", get: (p) => p.id },
    { key: "code", label: "Belt Name", type: "text", get: (p) => `${p.size ?? ""} ${p.name}` },
    { key: "vendor", label: "Vendor", type: "text", get: (p) => p.vendor },
  ],
  columns: [
    { key: "id", label: "ID", get: (p) => p.id },
    { key: "code", label: "Belt", get: (p) => p.size ?? p.name },
    { key: "name", label: "Description", get: (p) => p.name },
    { key: "cost", label: "Cost", get: (p) => p.unitCost, kind: "money" },
    { key: "vendor", label: "Vendor", get: (p) => p.vendor ?? "", group: true },
    { key: "used", label: "In Units (qty)", get: (p, c) => active(c).reduce((a, e) => a + (e.beltItems ?? []).filter((b) => b.code === p.size).reduce((n, b) => n + b.qty, 0), 0), kind: "num", sum: true },
  ],
};

/* ---------------- History: notes, changes and files on every record (M-692) ---------------- */
const ENTITY_NAME: Record<string, string> = { org: "Organization", building: "Building", equipment: "Equipment", contract: "Contract", project: "Project", invoice: "Invoice", person: "Person", profile: "Maintenance profile" };
const ENTITY_HREF: Record<string, (id: number) => string> = { org: (id) => `/orgs?id=${id}`, building: (id) => `/buildings?id=${id}`, equipment: (id) => `/equipment?id=${id}`,
  contract: (id) => `/contracts/view?id=${id}`, project: (id) => `/projects?id=${id}`, invoice: (id) => `/invoices?open=${id}`, person: (id) => `/people?id=${id}`, profile: (id) => `/maintenance?id=${id}` };
type NoteRow = { id: string; entity: string; entityId: number; href: string; kind: string; text: string; flag?: string; access: string; by: string; at: string;
  file?: string; open: boolean; updatedBy?: string; updatedAt?: string; woId?: number; orgId?: number; reminder?: boolean };
/** Which customer a record belongs to, for the Customer filter. */
function orgOf(c: H, kind: string, id: number): number | undefined {
  if (kind === "org") return id;
  if (kind === "building") return c.building(id)?.orgId;
  if (kind === "equipment") return c.building(c.equip(id)?.buildingId)?.orgId;
  if (kind === "contract") return c.contract(id)?.orgId;
  if (kind === "invoice") return c.wo(c.invoices.find((i) => i.id === id)?.woId ?? 0)?.orgId;
  if (kind === "project") return c.projects?.find((p) => p.id === id)?.orgId;
  return undefined;
}
function noteRows(c: H): NoteRow[] {
  const out: NoteRow[] = c.workOrders.flatMap((w) => w.history.map((h): NoteRow => ({
    id: `wo-${w.id}-${h.id}`, entity: w.kind === "QO" ? "Quote" : "Work order", entityId: w.id, href: `/work-orders/view?id=${w.id}`, kind: h.kind, text: h.text, flag: h.flag,
    access: h.flag === "Public" ? "Public" : "Internal", by: h.by, at: h.at, open: (h.flag === "Pending" || h.flag === "Alert") && !h.resolvedAt,
    updatedBy: h.resolvedBy, updatedAt: h.resolvedAt, woId: w.id, orgId: w.orgId })));
  const rh = c.recordHistory;
  if (rh) {
    for (const n of rh.notes) out.push({ id: `n-${n.id}`, entity: ENTITY_NAME[n.kind] ?? n.kind, entityId: n.entityId, href: ENTITY_HREF[n.kind]?.(n.entityId) ?? "#", kind: "Note", text: n.text,
      flag: n.flag === "alert" ? "Alert" : n.flag === "pending" ? "Pending" : undefined, access: "Internal", by: n.by ?? "", at: n.at, open: !!n.flag && !n.resolvedAt, updatedAt: n.resolvedAt ?? undefined, orgId: orgOf(c, n.kind, n.entityId) });
    for (const f of rh.files) {
      const k = f.ownerKind; const wo = !k ? c.wo(f.woId) : undefined;
      out.push({ id: `f-${f.id}`, entity: k ? ENTITY_NAME[k] ?? k : wo?.kind === "QO" ? "Quote" : "Work order", entityId: k ? f.ownerId ?? 0 : f.woId,
        href: k ? ENTITY_HREF[k]?.(f.ownerId ?? 0) ?? "#" : `/work-orders/view?id=${f.woId}`, kind: "File", text: f.name, file: f.name, access: f.public ? "Public" : "Internal",
        by: f.by ?? "", at: f.at, open: false, woId: k ? undefined : f.woId, orgId: k ? orgOf(c, k, f.ownerId ?? 0) : wo?.orgId });
    }
  }
  // M-692: tasks are Plenum's reminder notes (GPP's Reminder filter).
  for (const t of c.tasks ?? []) {
    const w = t.woId ? c.wo(t.woId) : undefined;
    out.push({ id: `t-${t.id}`, entity: w ? (w.kind === "QO" ? "Quote" : "Work order") : "Task", entityId: t.woId ?? t.id, href: w ? `/work-orders/view?id=${w.id}` : "/", kind: "Reminder",
      text: `${t.text}${t.due ? ` (due ${t.due}${t.dueTime ? ` ${t.dueTime}` : ""})` : ""}`, access: "Internal", by: t.createdBy, at: t.createdAt, open: !t.done, reminder: true, woId: t.woId, orgId: w?.orgId });
  }
  return out;
}
const note: Entity<NoteRow> = {
  key: "history", label: "History & notes", gpp: "History", history: true, sort: "at", desc: true,
  rows: noteRows, id: (x) => x.id,
  fields: [
    { key: "text", label: "Text", type: "text", get: (x) => x.text },
    { key: "entity", label: "Entity Type", type: "select", options: () => opt(["Work order", "Quote", "Organization", "Building", "Equipment", "Contract", "Project", "Invoice", "Person", "Maintenance profile"]), get: (x) => x.entity },
    { key: "entityId", label: "Entity ID(s)", type: "ids", get: (x) => x.entityId },
    { key: "kind", label: "Type", type: "select", options: () => opt(["Note", "Change", "Status", "Alert", "File", "Email Sent", "Reminder"]), get: (x) => x.kind },
    { key: "file", label: "File Name", type: "text", get: (x) => x.file },
    { key: "access", label: "Access", type: "select", options: () => opt(["Public", "Internal"]), get: (x) => x.access },
    { key: "flag", label: "Flag", type: "select", options: () => opt(["Public", "Pending", "Alert", "Private"]), get: (x) => x.flag },
    { key: "open", label: "Unresolved (pending / alert / open reminder)", type: "bool", get: (x) => x.open },
    { key: "reminder", label: "Reminder", type: "bool", get: (x) => !!x.reminder },
    { key: "by", label: "By", type: "text", get: (x) => x.by },
    { key: "at", label: "Date", type: "date", get: (x) => x.at.slice(0, 10) },
    { key: "updatedBy", label: "Updated By", type: "text", group: "More", get: (x) => x.updatedBy },
    { key: "updatedAt", label: "Updated Date", type: "date", group: "More", get: (x) => x.updatedAt?.slice(0, 10) },
    { key: "woIds", label: "WO ID(s)", type: "ids", get: (x) => x.woId },
    { key: "org", label: "Customer", type: "select", options: orgOpts, get: (x) => (x.orgId != null ? String(x.orgId) : undefined) },
  ],
  columns: [
    { key: "at", label: "Date", get: (x) => x.at.slice(0, 16).replace("T", " "), kind: "date" },
    { key: "entity", label: "Entity", get: (x) => x.entity, group: true },
    { key: "entityId", label: "ID", get: (x) => x.entityId, href: (x) => x.href },
    { key: "kind", label: "Type", get: (x) => x.kind, group: true },
    { key: "flag", label: "Flag", get: (x) => x.flag ?? "", group: true },
    { key: "by", label: "By", get: (x) => x.by, group: true },
    { key: "text", label: "Text / file", get: (x) => x.text },
    { key: "updated", label: "Updated", get: (x) => (x.updatedAt ? `${x.updatedAt.slice(0, 10)} ${x.updatedBy ?? ""}`.trim() : "") },
    { key: "customer", label: "Customer", get: (x, c) => c.org(x.orgId)?.name, group: true },
    // M-693: GPP History grid columns File, Access, Alert, Pending.
    { key: "file", label: "File", get: (x) => x.file ?? "" },
    { key: "access", label: "Access", get: (x) => x.access, group: true },
    { key: "alert", label: "Alert", get: (x) => (x.flag === "Alert" ? "Yes" : "") },
    { key: "pending", label: "Pending", get: (x) => (x.flag === "Pending" ? "Yes" : "") },
  ],
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ENTITIES: Entity<any>[] = [wo, roles, time, material, invoice, equipment, building, org, person, contract, note, timeoff, procs, etypes, filters, belts];

/* ---------------- Matching ---------------- */
export type Filters = Record<string, string>;   // key → value; ranges use key.from / key.to
/** "43012, 43018-43020" → set of numbers. */
export function parseIds(s: string): Set<number> {
  const out = new Set<number>();
  for (const part of s.split(/[\s,;]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)-(\d+)$/);
    if (m) { const a = Number(m[1]), b = Number(m[2]); if (b >= a && b - a <= 10000) for (let i = a; i <= b; i++) out.add(i); }
    else if (/^\d+$/.test(part)) out.add(Number(part));
  }
  return out;
}
const asList = (v: V | V[]) => (Array.isArray(v) ? v : [v]);
export function matches<R>(e: Entity<R>, r: R, f: Filters, h: H): boolean {
  for (const fd of e.fields) {
    const v = f[fd.key], from = f[`${fd.key}.from`], to = f[`${fd.key}.to`];
    if (!v && !from && !to) continue;
    const got = fd.get(r, h);
    switch (fd.type) {
      case "text": { const hay = asList(got).filter((x) => x != null).join(" ").toLowerCase(); if (!v.toLowerCase().split(/\s+/).filter(Boolean).every((t) => hay.includes(t))) return false; break; }
      case "ids": { const ids = parseIds(v); if (ids.size && !asList(got).some((x) => ids.has(Number(x)))) return false; break; }
      case "select": { const hit = asList(got).some((x) => String(x ?? "") === v); if (f[`${fd.key}.not`] === "1" ? hit : !hit) return false; break; }
      case "bool": if ((v === "yes") !== !!got) return false; break;
      case "date": { const ds = asList(got).filter((x): x is string => typeof x === "string" && !!x); if (!ds.some((d) => (!from || d >= from) && (!to || d <= to))) return false; break; }
      case "num": { const n = typeof got === "number" ? got : null; if (n == null) return false; if (from !== undefined && from !== "" && n < Number(from)) return false; if (to !== undefined && to !== "" && n > Number(to)) return false; break; }
    }
  }
  return true;
}
export function runSearch<R>(e: Entity<R>, f: Filters, h: H, sort?: { key: string; desc: boolean }): R[] {
  const rows = e.rows(h).filter((r) => matches(e, r, f, h));
  const col = e.columns.find((c) => c.key === (sort?.key ?? e.sort)) ?? e.columns[0];
  const desc = sort ? sort.desc : !!e.desc;
  const val = (r: R) => col.get(r, h);
  return rows.sort((a, b) => { const x = val(a), y = val(b); const c = x == null || x === "" ? 1 : y == null || y === "" ? -1 : typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true }); return desc ? -c : c; });
}
/** Report mode: rows grouped by a column, with count and totals of the summable columns. */
export function groupRows<R>(e: Entity<R>, rows: R[], by: string, h: H) {
  const col = e.columns.find((c) => c.key === by)!;
  const sums = e.columns.filter((c) => c.sum);
  const g = new Map<string, { key: string; n: number; sums: Record<string, number>; sets: Record<string, Set<string | number>> }>();
  for (const r of rows) {
    const k = String(col.get(r, h) ?? "—") || "—";
    const x = g.get(k) ?? { key: k, n: 0, sums: Object.fromEntries(sums.map((s) => [s.key, 0])), sets: Object.fromEntries((e.distinct ?? []).map((d) => [d.key, new Set<string | number>()])) };
    x.n++; for (const s of sums) { const v = s.get(r, h); if (typeof v === "number") x.sums[s.key] += v; }
    for (const d of e.distinct ?? []) for (const v of d.values(r, h)) x.sets[d.key].add(v);
    g.set(k, x);
  }
  return [...g.values()].sort((a, b) => b.n - a.n);
}
