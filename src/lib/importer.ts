import { ymd } from "./logic";
/**
 * CSV import for migrating from GamePlanPro search-result exports (or any CSV with similar headers).
 * Pure functions: parse → auto-map columns → build typed records + per-row errors.
 */
import type { Building, Contract, ContractType, Equipment, MaterialType, Org, Person, PriceItem, Project, ProjectStatus, ServiceType, Urgency, WorkOrder } from "./types";

export type ImportKind = "org" | "building" | "equipment" | "contact" | "contract" | "wo" | "price" | "project";

/** RFC 4180-ish parser: quotes, escaped quotes, CR/LF, tab or comma (auto-detected). */
export function parseCSV(text: string): string[][] {
  const t = text.replace(/^﻿/, "");
  const firstLine = t.slice(0, t.indexOf("\n") >>> 0 || t.length);
  const sep = (firstLine.match(/\t/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? "\t" : ",";
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

/** Target fields per kind, with header aliases (GPP export headers first). */
export const FIELDS: Record<ImportKind, { key: string; label: string; required?: boolean; aliases: string[] }[]> = {
  org: [
    { key: "id", label: "ID", required: true, aliases: ["id", "org id"] },
    { key: "name", label: "Name", required: true, aliases: ["organization", "org name", "name", "customer"] },
    { key: "accountCode", label: "Account code", aliases: ["account code", "accnt code", "acct"] },
    { key: "category", label: "Category", aliases: ["category", "type"] },
    { key: "parent", label: "Parent organization", aliases: ["parent", "parent org", "parent organization", "parent org name"] },
    { key: "shortName", label: "Short name", aliases: ["org name short", "short name"] },
    { key: "phone", label: "Phone", aliases: ["phone", "main phone"] },
    { key: "email", label: "Email", aliases: ["email", "e-mail"] },
  ],
  building: [
    { key: "id", label: "ID", required: true, aliases: ["id", "building id", "bldg id"] },
    { key: "name", label: "Name", required: true, aliases: ["bldg name", "building name", "name", "building"] },
    { key: "unit", label: "Unit", aliases: ["unit"] },
    { key: "streetNo", label: "Street #", aliases: ["street#", "street #", "street no"] },
    { key: "street", label: "Street", aliases: ["street", "address"] },
    { key: "city", label: "City", aliases: ["city"] },
    { key: "org", label: "Organization", required: true, aliases: ["org (customer)", "organization", "org", "customer"] },
    { key: "access", label: "Access notes", aliases: ["bldg access", "access", "bldg desc"] },
  ],
  equipment: [
    { key: "id", label: "ID", required: true, aliases: ["id", "equip id"] },
    { key: "tag", label: "Tag", aliases: ["tag"] },
    { key: "type", label: "Type", required: true, aliases: ["type", "equip type", "equipment"] },
    { key: "mms", label: "Mfg/Model/Serial", aliases: ["mfg/model/serial"] },
    { key: "location", label: "Location", aliases: ["location", "area served"] },
    { key: "building", label: "Building", required: true, aliases: ["building", "bldg", "building name"] },
    { key: "manufacturer", label: "Manufacturer", aliases: ["manufacturer", "mfg", "make"] },
    { key: "model", label: "Model", aliases: ["model", "model #", "model no"] },
    { key: "serial", label: "Serial", aliases: ["serial", "serial #", "serial no", "serial number"] },
  ],
  contact: [
    { key: "id", label: "ID", required: true, aliases: ["id", "person id"] },
    { key: "name", label: "Name", aliases: ["person", "name", "contact", "full name"] }, // or First + Last name (GPP, M-293)
    { key: "email", label: "Email", aliases: ["email", "e-mail"] },
    { key: "phone", label: "Phone", aliases: ["phone", "mobile", "cell"] },
    { key: "title", label: "Title", aliases: ["title", "position", "role"] },
    { key: "first", label: "First name", aliases: ["first name", "first"] },
    { key: "last", label: "Last name", aliases: ["last name", "last", "surname"] },
    { key: "salutation", label: "Salutation", aliases: ["salutation"] },
    { key: "org", label: "Organization", aliases: ["organization", "org", "company"] },
  ],
  contract: [
    { key: "id", label: "ID", required: true, aliases: ["id", "contract id"] },
    { key: "contract", label: "Contract name", required: true, aliases: ["contract", "name"] },
    { key: "org", label: "Customer", required: true, aliases: ["customer", "organization", "org"] },
    { key: "buildings", label: "Building(s)", aliases: ["building(s)", "buildings", "building"] },
    { key: "start", label: "Start", aliases: ["start", "start date"] },
    { key: "end", label: "End", aliases: ["end", "end date"] },
    { key: "status", label: "Status", aliases: ["status"] },
  ],
  // Open work orders only (closed history stays in GPP): request, site, contract, assigned tech.
  wo: [
    { key: "id", label: "WO #", required: true, aliases: ["wo id", "wo #", "wo", "work order", "id"] },
    { key: "building", label: "Building", required: true, aliases: ["building", "bldg", "building name", "site"] },
    { key: "contract", label: "Contract", aliases: ["contract", "contract id", "contract name"] }, // empty → the building's active contract
    { key: "request", label: "Customer request", required: true, aliases: ["customer request", "request", "description", "problem", "work requested"] },
    { key: "urgency", label: "Urgency", aliases: ["urgency", "priority"] },
    { key: "created", label: "Created", aliases: ["date created", "created", "created date", "open date"] },
    { key: "po", label: "PO", aliases: ["po", "po #", "po number", "purchase order"] },
    { key: "tech", label: "Assigned tech", aliases: ["primary tech", "tech", "assigned", "assigned to", "technician"] },
    { key: "start", label: "Scheduled", aliases: ["scheduled", "start", "scheduled date", "appointment"] },
    { key: "name", label: "Work order name", aliases: ["work order name", "wo name"] },
    { key: "location", label: "Location", aliases: ["location", "wo location", "site location"] },
  ],
  // M-578 / M-585: GPP projects with their status mapped onto Plenum's
  project: [
    { key: "id", label: "ID", required: true, aliases: ["id", "project id"] },
    { key: "name", label: "Project", required: true, aliases: ["project", "project name", "name"] },
    { key: "status", label: "Status", aliases: ["status", "project status"] },
    { key: "org", label: "Customer", aliases: ["customer", "organization", "org"] },
    { key: "start", label: "Start", aliases: ["start", "start date", "date start"] },
    { key: "due", label: "Due", aliases: ["due", "due date", "date due"] },
    { key: "description", label: "Description", aliases: ["project desc", "description", "desc"] },
    { key: "parent", label: "Parent project", aliases: ["parent", "parent project"] },
    { key: "budget", label: "Budget", aliases: ["budget"] },
  ],
  price: [
    { key: "id", label: "ID", required: true, aliases: ["id", "part id", "item id"] },
    { key: "name", label: "Item", required: true, aliases: ["item", "description", "name", "part"] },
    { key: "sku", label: "SKU", aliases: ["sku", "part #", "part number", "item #"] },
    { key: "cost", label: "Unit cost", required: true, aliases: ["unit cost", "cost", "price"] },
    { key: "vendor", label: "Vendor", aliases: ["vendor", "supplier", "vendor id"] },
    { key: "type", label: "Type", aliases: ["type", "material type"] },
    // M-372: GPP Filter Definitions / belt lists — size or belt code, filter media, a cost override that wins over cost
    { key: "category", label: "Catalog (filter / belt)", aliases: ["catalog", "category", "kind"] },
    { key: "size", label: "Size / belt code", aliases: ["size", "filter size", "dimension", "dimensions", "belt code", "belt"] },
    { key: "filterType", label: "Filter type", aliases: ["filter type", "media", "efficiency", "merv"] },
    { key: "costOverride", label: "Cost override", aliases: ["cost override", "override cost", "override"] },
  ],
};

/** A blank CSV with the expected headers (first alias of each field), to fill in or to compare with a GPP export. */
export function templateCSV(kind: ImportKind): string {
  const cols = FIELDS[kind].map((f) => f.label);
  const ex: Record<ImportKind, string[]> = {
    org: ["1001", "Example Strata Corp", "4101", "Customer", "", "Example", "604-555-0100", "office@example.com"], building: ["2001", "Example Tower", "", "123", "Example St", "Vancouver", "Example Strata Corp [1001]", "Lockbox at gate"],
    equipment: ["3001", "RTU-1", "Rooftop Unit", "Trane/YSC120", "Roof", "Example Tower [2001]", "", "", "SN-0001"], contact: ["4001", "Jane Example", "jane@example.com", "604-555-0100", "Strata Manager", "", "", "", "Example Strata Corp [1001]"],
    contract: ["5001", "Service-HVAC | Example Strata Corp (S-H) | Example Tower", "Example Strata Corp [1001]", "Example Tower [2001]", "2026-01-01", "", "Active"],
    wo: ["60001", "Example Tower [2001]", "5001", "No heat in suite 1204", "High", "2026-11-28", "PO-123", "Marco Bellini", "2026-12-04 09:00", "", "Suite 1204, north riser"],
    project: ["8001", "Boiler replacement 2027", "Started", "Example Strata Corp [1001]", "2027-03-01", "2027-06-30", "Two boilers, new venting", "", "250000"],
    price: ["7001", "Pleated filter 20x25x2 MERV 8", "F20252M8", "9.40", "Example Supply", "Parts", "filter", "20x25x2", "MERV 8", ""],
  };
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return "\ufeff" + [cols, ex[kind]].map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export function autoMap(kind: ImportKind, headers: string[]): Record<string, number> {
  const map: Record<string, number> = {};
  const used = new Set<number>();
  for (const f of FIELDS[kind]) {
    for (const a of f.aliases) {
      const i = headers.findIndex((h, j) => !used.has(j) && norm(h) === a);
      if (i >= 0) { map[f.key] = i; used.add(i); break; }
    }
  }
  return map;
}

/** "FirstService Residential [610]" → 610; otherwise exact (case-insensitive) name match. */
function resolveRef<T extends { id: number; name: string }>(raw: string, list: T[]): number | null {
  const m = raw.match(/\[(\d+)\]\s*$/);
  if (m) return list.some((x) => x.id === Number(m[1])) ? Number(m[1]) : null;
  const n = norm(raw);
  return list.find((x) => norm(x.name) === n)?.id ?? null;
}

const SERVICE: ServiceType[] = ["Consult", "Controls", "Fleet", "HVAC", "Hydronics", "Meetings", "Piping", "Plumbing", "Standby", "Tools", "Training"];
const TYPES: ContractType[] = ["Installation", "Maintenance", "Service"];

export interface Ctx { orgs: Org[]; buildings: Building[]; template: Contract; contracts?: Contract[]; staff?: Person[]; projects?: Project[] }
export interface Result { items: (Org | Building | Equipment | Person | Contract | WorkOrder | PriceItem | Project)[]; errors: { row: number; message: string }[]; }

/** GPP project statuses → Plenum (M-578): Draft → Planning, Started → Active, Hold → On hold, Complete / Closed → Done. */
export const PROJECT_STATUS_MAP: Record<string, ProjectStatus> = { draft: "Planning", planning: "Planning", new: "Planning", started: "Active", active: "Active", "in progress": "Active", open: "Active",
  hold: "On hold", "on hold": "On hold", complete: "Done", completed: "Done", closed: "Done", done: "Done", cancelled: "Cancelled", canceled: "Cancelled" };
const URG: Record<string, Urgency> = { high: "High", urgent: "High", emergency: "High", "1": "High", medium: "Medium", normal: "Medium", "2": "Medium", low: "Low", "3": "Low" };
const MAT: MaterialType[] = ["Parts", "Materials", "Equipment", "Supplies", "Tools", "Subtrade", "Other"];
/** "2026-11-28", "11/28/2026", "28-Nov-2026", with optional time → ISO; null if unreadable. */
export function parseDate(s: string): string | null {
  const t = s.trim(); if (!t) return null;
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (!m) { const u = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/); if (u) m = [u[0], u[3], u[1], u[2], u[4], u[5]] as unknown as RegExpMatchArray; }
  if (!m) { const d = new Date(t); return isNaN(+d) ? null : d.toISOString(); }
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), m[4] ? Number(m[4]) : 12, m[5] ? Number(m[5]) : 0);
  return isNaN(+d) || Number(m[2]) > 12 ? null : d.toISOString();
}

export function build(kind: ImportKind, rows: string[][], map: Record<string, number>, ctx: Ctx): Result {
  const items: Result["items"] = []; const errors: Result["errors"] = [];
  // Records created earlier in the same file can be referenced by later rows
  const orgs = [...ctx.orgs]; const buildings = [...ctx.buildings]; const projects = [...(ctx.projects ?? [])];
  rows.forEach((r, idx) => {
    const v = (k: string) => (map[k] != null ? (r[map[k]] ?? "").trim() : "");
    const rowNo = idx + 2; // 1-based + header line
    const id = Number(v("id"));
    if (!Number.isInteger(id) || id <= 0) { errors.push({ row: rowNo, message: `Bad ID "${v("id")}"` }); return; }
    for (const f of FIELDS[kind]) if (f.required && f.key !== "id" && !v(f.key)) { errors.push({ row: rowNo, message: `${f.label} is empty` }); return; }

    if (kind === "org") {
      const parentId = v("parent") ? resolveRef(v("parent"), orgs) : undefined;
      if (parentId === null) { errors.push({ row: rowNo, message: `Parent organization not found: "${v("parent")}" — list parents above their sub-organizations` }); return; }
      const o: Org = { id, name: v("name"), category: v("category") || "Customer", accountCode: v("accountCode") || undefined, parentId, shortName: v("shortName") || undefined, phone: v("phone") || undefined, email: v("email") || undefined };
      items.push(o); orgs.push(o);
    } else if (kind === "building") {
      const orgId = resolveRef(v("org"), orgs);
      if (!orgId) { errors.push({ row: rowNo, message: `Organization not found: "${v("org")}" — import organizations first` }); return; }
      const addr = [v("unit") && `${v("unit")} –`, v("streetNo"), v("street")].filter(Boolean).join(" ") || v("name");
      const b: Building = { id, name: v("name"), address: addr, city: v("city"), orgId, access: v("access") || undefined };
      items.push(b); buildings.push(b);
    } else if (kind === "equipment") {
      const buildingId = resolveRef(v("building"), buildings);
      if (!buildingId) { errors.push({ row: rowNo, message: `Building not found: "${v("building")}"` }); return; }
      const [mfg, mdl, sn] = v("mms").split("/").map((x) => x.trim());
      const manufacturer = v("manufacturer") || mfg, model = v("model") || mdl, serial = v("serial") || sn;
      items.push({ id, buildingId, type: v("type"), tag: v("tag") || "NoTag", manufacturer: manufacturer || undefined, model: model || undefined, serial: serial || undefined, location: v("location") || undefined } as Equipment);
    } else if (kind === "contact") {
      const name = v("name") || [v("first"), v("last")].filter(Boolean).join(" ");
      if (!name) { errors.push({ row: rowNo, message: "Name is empty (fill Name, or First and Last name)" }); return; }
      const orgId = v("org") ? resolveRef(v("org"), orgs) : undefined;
      if (orgId === null) { errors.push({ row: rowNo, message: `Organization not found: "${v("org")}" — import organizations first` }); return; }
      const initials = name.split(/\s+/).map((x) => x[0]?.toUpperCase() ?? "").join("").slice(0, 2) || "?";
      items.push({ id, name, initials, kind: "contact", title: v("title") || undefined, email: v("email") || undefined, phone: v("phone") || undefined, salutation: v("salutation") || undefined, orgId } as Person);
    } else if (kind === "contract") {
      // GPP name: "Service-Plumbing | Org (S-P) | Building"
      const head = v("contract").split("|")[0].trim();
      const [t, s] = head.split("-").map((x) => x.trim());
      const type = TYPES.find((x) => x.toLowerCase() === t?.toLowerCase());
      const serviceType = SERVICE.find((x) => x.toLowerCase() === s?.toLowerCase());
      if (!type || !serviceType) { errors.push({ row: rowNo, message: `Can't read type from "${head}" (expected e.g. Service-HVAC)` }); return; }
      const orgId = resolveRef(v("org"), orgs);
      if (!orgId) { errors.push({ row: rowNo, message: `Customer not found: "${v("org")}"` }); return; }
      const buildingIds = v("buildings").split(/[;,]\s*/).map((n) => resolveRef(n, buildings)).filter((x): x is number => !!x);
      const start = v("start") || ymd(new Date());
      items.push({
        ...ctx.template, id, type, serviceType, orgId, buildingIds, start, end: v("end") || undefined,
        active: !/inactive|closed/i.test(v("status")), lockRates: false, ratesTemplate: false, poRequired: false,
      } as Contract);
    } else if (kind === "wo") {
      const buildingId = resolveRef(v("building"), buildings);
      if (!buildingId) { errors.push({ row: rowNo, message: `Building not found: "${v("building")}" — import buildings first` }); return; }
      const contracts = ctx.contracts ?? [];
      const cRaw = v("contract"); const cId = Number(cRaw.match(/\[(\d+)\]\s*$/)?.[1] ?? cRaw);
      const contract = contracts.find((c) => c.id === cId) ?? contracts.find((c) => c.active && c.buildingIds.includes(buildingId));
      if (!contract) { errors.push({ row: rowNo, message: `Contract not found: "${cRaw}" — import contracts first` }); return; }
      const b = buildings.find((x) => x.id === buildingId)!;
      const created = v("created") ? parseDate(v("created")) : new Date().toISOString();
      if (!created) { errors.push({ row: rowNo, message: `Can't read date "${v("created")}"` }); return; }
      const techName = v("tech"); const tech = techName ? (ctx.staff ?? []).find((p) => norm(p.name) === norm(techName)) : undefined;
      if (techName && !tech) { errors.push({ row: rowNo, message: `Technician not found: "${techName}" — add them as staff first, or leave the column empty` }); return; }
      const start = v("start") ? parseDate(v("start")) : null;
      const roles = [{ id: id * 10 + 1, type: "Primary Tech" as const, personId: tech?.id, status: (tech ? "Assigned" : "Posted") as "Assigned" | "Posted", ...(tech && start ? { start, end: new Date(Date.parse(start) + 2 * 3600e3).toISOString() } : {}) }];
      items.push({
        id, kind: "WO", name: v("name") || `${b.name}-${id}-WO`, contractId: contract.id, buildingId, orgId: b.orgId, createdAt: created, urgency: URG[norm(v("urgency"))] ?? "Medium",
        customerRequest: v("location") ? `${v("request")}\nLocation: ${v("location")}` : v("request"), po: v("po") || undefined, equipmentIds: [], roles, time: [], quotedTime: [], materials: [], quotedMaterials: [],
        estimate: "Firm Price", pricePending: false, billType: "Billable",
        history: [{ id: id * 10 + 2, at: new Date().toISOString(), by: "Import", kind: "Change", text: "Imported from GamePlanPro" }],
      } as WorkOrder);
    } else if (kind === "project") {
      const status = v("status") ? PROJECT_STATUS_MAP[norm(v("status"))] : "Planning";
      if (!status) { errors.push({ row: rowNo, message: `Unknown project status "${v("status")}" (Draft, Started, Hold, Complete, Closed, Cancelled)` }); return; }
      const orgId = v("org") ? resolveRef(v("org"), orgs) : undefined;
      if (orgId === null) { errors.push({ row: rowNo, message: `Customer not found: "${v("org")}" — import organizations first` }); return; }
      const parentId = v("parent") ? resolveRef(v("parent"), projects) : undefined;
      if (parentId === null) { errors.push({ row: rowNo, message: `Parent project not found: "${v("parent")}" — list parents above their sub-projects` }); return; }
      const day = (k: string) => { if (!v(k)) return undefined; const d = parseDate(v(k)); return d ? ymd(new Date(d)) : null; };
      const start = day("start"), due = day("due");
      if (start === null || due === null) { errors.push({ row: rowNo, message: `Can't read date "${start === null ? v("start") : v("due")}"` }); return; }
      const budget = v("budget") ? Number(v("budget").replace(/[$,\s]/g, "")) : undefined;
      if (budget !== undefined && !(Number.isFinite(budget) && budget >= 0)) { errors.push({ row: rowNo, message: `Bad budget "${v("budget")}"` }); return; }
      const pr: Project = { id, name: v("name"), status, orgId, start, due, description: v("description") || undefined, parentId, budget, woIds: [], milestones: [], wiki: "", updatedAt: new Date().toISOString(), updatedBy: "Import" };
      items.push(pr); projects.push(pr);
    } else if (kind === "price") {
      const raw = v("costOverride") || v("cost"); // GPP: the override is what's charged when set
      const cost = Number(raw.replace(/[$,\s]/g, ""));
      if (!Number.isFinite(cost) || cost < 0) { errors.push({ row: rowNo, message: `Bad unit cost "${raw}"` }); return; }
      const type = MAT.find((t) => t.toLowerCase() === norm(v("type"))) ?? "Parts";
      // M-372: filters and belts join the equipment catalog — said so in a Catalog column, or read from the size (20x25x2 = filter, A42 / 3VX500 = belt)
      const size = v("size").replace(/\s+/g, "").replace(/[×X]/g, "x");
      const cat = /^filt/i.test(v("category")) ? "filter" : /^belt/i.test(v("category")) ? "belt"
        : !size ? undefined : /^\d+(\.\d+)?x\d+(\.\d+)?(x\d+(\.\d+)?)?$/.test(size) ? "filter" : /^[A-Z]{1,3}\d{2,4}$/i.test(size) ? "belt" : undefined;
      if (v("category") && !cat && !/^(none|other|part|-)?$/i.test(v("category"))) { errors.push({ row: rowNo, message: `Catalog must be filter or belt, not "${v("category")}"` }); return; }
      items.push({ id, name: v("name"), sku: v("sku") || undefined, unitCost: Math.round(cost * 100) / 100, vendor: v("vendor") || undefined, type, updatedAt: new Date().toISOString(),
        ...(cat ? { category: cat, size: cat === "belt" ? size.toUpperCase() : size, filterType: cat === "filter" ? v("filterType") || undefined : undefined } : {}) } as PriceItem);
    }
  });
  return { items, errors };
}
