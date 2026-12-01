import type { Project, Issue, DocTemplate, Article,
  Procedure, DayDone, Task, Notice, TimeOff, PriceItem, MaintProfile, Building, Contract, Equipment, Invoice, Org, Person, WorkOrder, Role, MaterialEntry, TimeEntry, HistoryItem,
} from "./types";
import { PM_LIBRARY } from "./logic";

/** All names, addresses and amounts below are fictional demo data. */

function at(dayOffset: number, hour = 9, min = 0) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, min, 0, 0);
  return d.toISOString();
}
const day = (o: number) => at(o, 12).slice(0, 10);
const ym = (o: number) => { const d = new Date(); d.setMonth(d.getMonth() + o); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

export const orgs: Org[] = [
  { id: 1, name: "Harbourline Property Management", category: "Property Management Company", accountCode: "4101", phone: "604-555-0110", email: "service@harbourline.example", address: "200 Burrard St, Vancouver" },
  { id: 2, name: "Strata VR2210 – The Larchway", category: "Customer", accountCode: "4102", parentId: 1 },
  { id: 3, name: "Cedarpoint Living", category: "Property Management Company", accountCode: "4103", phone: "604-555-0130" },
  { id: 4, name: "North Shore School District (demo)", category: "Educational Institution", accountCode: "4104" },
  { id: 5, name: "Fraser Commons Holdings", category: "Corporation", accountCode: "4105" },
  { id: 6, name: "Pacific Sheet Metal (demo)", category: "Subtrade" },
];

export const buildings: Building[] = [
  { id: 101, name: "The Larchway", address: "1180 Larch St", city: "Vancouver", orgId: 2, access: "Lockbox at P1 gate, code from concierge", keysRequired: true, zone: "Vancouver", lat: 49.2645, lng: -123.164 },
  { id: 102, name: "Harbour View Tower", address: "455 Esplanade W", city: "North Vancouver", orgId: 1, access: "Sign in at front desk", zone: "North Shore", lat: 49.3095, lng: -123.083 },
  { id: 103, name: "Cedarpoint – Building A", address: "2290 Kingsway", city: "Vancouver", orgId: 3, zone: "Vancouver", lat: 49.24, lng: -123.059 },
  { id: 104, name: "Cedarpoint – Building B", address: "2310 Kingsway", city: "Vancouver", orgId: 3, zone: "Vancouver" },
  { id: 105, name: "Lynn Creek Elementary", address: "88 Mountain Hwy", city: "North Vancouver", orgId: 4, access: "Custodian on site 7–15h", keysRequired: true, zone: "North Shore", lat: 49.318, lng: -123.023 },
  { id: 106, name: "Fraser Commons", address: "4700 No. 3 Rd", city: "Richmond", orgId: 5, zone: "Richmond", lat: 49.178, lng: -123.137 },
  { id: 107, name: "Brentwood Gardens", address: "1950 Willingdon Ave", city: "Burnaby", orgId: 1, zone: "Burnaby / Tri-Cities", lat: 49.265, lng: -123.005 },
  { id: 108, name: "Moody Landing", address: "120 Clarke St", city: "Port Moody", orgId: 3, zone: "Burnaby / Tri-Cities", lat: 49.278, lng: -122.855 },
];

export const equipment: Equipment[] = [
  { id: 501, buildingId: 101, type: "Boiler", tag: "B-1", manufacturer: "Viessmann", model: "Vitocrossal 300", location: "Mech room P1", lastInspected: day(-40), serial: "7543210-01", installedYear: 2014, areaServed: "Building heating loop" },
  { id: 502, buildingId: 101, type: "Boiler", tag: "B-2", manufacturer: "Viessmann", model: "Vitocrossal 300", location: "Mech room P1", lastInspected: day(-40), serial: "7543210-02", installedYear: 2014, areaServed: "Building heating loop" },
  { id: 503, buildingId: 101, type: "Domestic Hot Water Tank", tag: "DHW-1", manufacturer: "A.O. Smith", location: "Mech room P1" },
  { id: 504, buildingId: 102, type: "Make-up Air Unit", tag: "MUA-1", manufacturer: "Engineered Air", location: "Roof" },
  { id: 505, buildingId: 102, type: "Sump Pump", tag: "SP-1", location: "P3 parkade" },
  { id: 506, buildingId: 105, type: "Rooftop Unit", tag: "RTU-3", manufacturer: "Trane", model: "Voyager", location: "Roof – gym", serial: "21094KAL3F", refrigerant: "R-410A", refrigerantLbs: 18.5, filters: "4 × 20x25x2 MERV 8", belts: "2 × A42", areaServed: "Gymnasium", installedYear: 2026, tonnage: 12.5,
    filterItems: [{ qty: 4, size: "20x25x2", type: "MERV 8" }], beltItems: [{ qty: 2, code: "A42" }] },
  { id: 507, buildingId: 106, type: "Chiller", tag: "CH-1", manufacturer: "Daikin", location: "Roof", model: "AGZ-100", serial: "STNU180400101", refrigerant: "R-410A", refrigerantLbs: 96, areaServed: "Floors 1–6" },
  { id: 508, buildingId: 103, type: "Backflow Preventer (RP)", tag: "BF-2", location: "Water entry" },
  { id: 509, buildingId: 107, type: "Heat Pump", tag: "HP-12", manufacturer: "Mitsubishi", location: "Unit 1204", model: "MUZ-FS12", serial: "1023456T", refrigerant: "R-410A", refrigerantLbs: 2.6, filters: "Washable" },
  { id: 510, buildingId: 108, type: "Air Handling Unit", tag: "AHU-1", manufacturer: "Daikin", location: "Mech penthouse" },
  // The Larchway mechanical room: covered by the quarterly PM (per-unit tasks and readings)
  { id: 511, buildingId: 101, type: "Expansion Tank", tag: "ET-1", manufacturer: "Amtrol", model: "Extrol AX-80V", location: "Boiler room" },
  { id: 512, buildingId: 101, type: "Circulation Pump", tag: "P-1", manufacturer: "Grundfos", model: "Magna3 40-120F", location: "Boiler room · heating loop" },
  { id: 513, buildingId: 101, type: "Circulation Pump", tag: "P-2", manufacturer: "Grundfos", model: "Magna3 40-120F", location: "Boiler room · standby" },
  { id: 514, buildingId: 101, type: "Air Separator", tag: "AS-1", manufacturer: "Spirotherm", model: "VDT-200", location: "Boiler room" },
  { id: 515, buildingId: 101, type: "PRV", tag: "PRV-1", manufacturer: "Watts", model: "LF223", location: "Domestic water entry" },
];

export const people: Person[] = [
  // Field — Journeyman
  { id: 1, name: "Marco Bellini", initials: "MB", kind: "staff", group: "Journeyman", title: "Senior HVAC Tech", skills: ["HVAC Journeyman", "Refrigeration Mechanic", "Gas Fitter A"], canSelfSchedule: true, canSendQuotes: true },
  { id: 2, name: "Priya Nair", initials: "PN", kind: "staff", group: "Journeyman", title: "Senior Plumber", skills: ["Plumber Journeyman", "Backflow Ticket", "Gas Fitter B"], canSelfSchedule: true, canSendQuotes: true },
  { id: 3, name: "Tomasz Kowal", initials: "TK", kind: "staff", group: "Journeyman", title: "Hydronics Tech", skills: ["Boiler / Hydronic Specialist", "Gas Fitter A"] },
  { id: 4, name: "Jordan Fraser", initials: "JF", kind: "staff", group: "Journeyman", title: "Plumber", skills: ["Plumber Journeyman", "Drainage Tech"] },
  { id: 5, name: "Kenji Watanabe", initials: "KW", kind: "staff", group: "Journeyman", title: "Controls Tech", skills: ["Controls Tech", "HVAC Journeyman"] },
  { id: 6, name: "Sofia Restrepo", initials: "SR", kind: "staff", group: "Journeyman", title: "HVAC Tech", skills: ["HVAC Journeyman", "Refrigeration Mechanic"] },
  // Field — Apprentice
  { id: 7, name: "Liam O'Connell", initials: "LO", kind: "staff", group: "Apprentice", title: "HVAC Apprentice", skills: ["HVAC Apprentice"] },
  { id: 8, name: "Ava Thompson", initials: "AT", kind: "staff", group: "Apprentice", title: "Plumbing Apprentice", skills: ["Plumber Apprentice"] },
  // Office
  { id: 20, name: "Dana Whitfield", initials: "DW", kind: "staff", group: "Office", title: "Service Coordinator", skills: ["Service Coordinator"], canSendQuotes: true },
  { id: 21, name: "Rafael Ortiz", initials: "RO", kind: "staff", group: "Office", title: "Service Coordinator", skills: ["Service Coordinator"], canSendQuotes: true },
  { id: 22, name: "Morgan Hale", initials: "MH", kind: "staff", group: "Office", title: "Coordination Manager", canSendQuotes: true },
  { id: 23, name: "Chris Lindqvist", initials: "CL", kind: "staff", group: "Office", title: "CEO", canSendQuotes: true },
  // Customer contacts
  { id: 40, name: "Helen Cho", initials: "HC", kind: "contact", title: "Strata Manager", email: "helen.cho@example.com", phone: "604-555-0141", orgId: 2 },
  { id: 41, name: "Ravi Gill", initials: "RG", kind: "contact", title: "Building Manager", email: "ravi.gill@example.com", phone: "604-555-0172", orgId: 1 },
  { id: 42, name: "Erin Walsh", initials: "EW", kind: "contact", title: "Facilities Lead", email: "erin.walsh@example.com", phone: "604-555-0188", orgId: 5 },
];

const baseContract = {
  allInclusive: false, poRequired: false, lockRates: false, ratesTemplate: false,
  rates: { journeyman: 142, apprentice: 98, travel: 95, travelHoursCap: 1 },
  installationMarkup: 0.25, subtradeMarkup: 0.15, quoteMarkup: 0.1, materialMarkup: 0.35,
  defaultRolePersonIds: [] as number[], responseTimeHrs: 24, active: true,
};

export const contracts: Contract[] = [
  { ...baseContract, id: 1001, salesRepId: 22, businessUnit: "HVAC Service", type: "Service", serviceType: "HVAC", orgId: 1, buildingIds: [102, 107], start: day(-400), poRequired: true, poNote: "PO from Harbourline portal, format HPM-#####", defaultRolePersonIds: [41] },
  { ...baseContract, id: 1002, salesRepId: 20, businessUnit: "HVAC Service", type: "Maintenance", serviceType: "Hydronics", orgId: 2, buildingIds: [101], start: day(-700), allInclusive: true, defaultRolePersonIds: [40], ratesTemplate: true },
  { ...baseContract, id: 1003, salesRepId: 20, businessUnit: "Plumbing", cardOnFile: { brand: "Visa", last4: "4417", expires: ym(1) /* expires next month: shows the warning */ }, type: "Service", serviceType: "Plumbing", orgId: 2, buildingIds: [101], start: day(-700), defaultRolePersonIds: [40] },
  { ...baseContract, id: 1004, salesRepId: 22, businessUnit: "Plumbing", type: "Service", serviceType: "Plumbing", orgId: 3, buildingIds: [103, 104, 108], start: day(-200) },
  { ...baseContract, id: 1005, salesRepId: 23, businessUnit: "Projects", type: "Installation", serviceType: "HVAC", orgId: 4, buildingIds: [105], start: day(-60), poRequired: true, poDefault: "NSSD-24-0391", lockRates: true, budget: 42000, rates: { journeyman: 128, apprentice: 90, travel: 0, travelHoursCap: 0 }, defaultRolePersonIds: [42] },
  { ...baseContract, id: 1006, salesRepId: 22, businessUnit: "HVAC Service", type: "Service", serviceType: "HVAC", orgId: 5, buildingIds: [106], start: day(-300), ratesTemplate: true, rates: { journeyman: 148, apprentice: 102, travel: 98, travelHoursCap: 1 } },
  { ...baseContract, id: 1007, salesRepId: 20, businessUnit: "HVAC Service", type: "Service", serviceType: "Controls", orgId: 3, buildingIds: [108], start: day(-90) },
];

let rid = 9000, tid = 7000, mid = 8000, hid = 6000;
const role = (type: Role["type"], status: Role["status"], personId?: number, start?: string, end?: string, extra: Partial<Role> = {}): Role =>
  ({ id: rid++, type, status, personId, start, end, ...extra });
const t = (personId: number, hours: number, date?: string, type: TimeEntry["type"] = "Regular", note?: string): TimeEntry =>
  ({ id: tid++, personId, hours, date, type, note });
const m = (type: MaterialEntry["type"], item: string, qty: number, unitCost: number | null, extra: Partial<MaterialEntry> = {}): MaterialEntry =>
  ({ id: mid++, type, item, qty, unitCost, ...extra });
const h = (at: string, by: string, kind: HistoryItem["kind"], text: string): HistoryItem => ({ id: hid++, at, by, kind, text });

type WOInit = Omit<WorkOrder, "name" | "equipmentIds" | "quotedTime" | "time" | "quotedMaterials" | "materials" | "history" | "estimate" | "pricePending" | "billType"> &
  Partial<Pick<WorkOrder, "equipmentIds" | "quotedTime" | "time" | "quotedMaterials" | "materials" | "history" | "estimate" | "pricePending" | "billType">>;

function wo(x: WOInit): WorkOrder {
  const b = buildings.find((b) => b.id === x.buildingId)!;
  return {
    name: `${b.name}-${x.id}-${x.kind}`, equipmentIds: [], quotedTime: [], time: [], quotedMaterials: [], materials: [],
    history: [h(x.createdAt, "System", "Change", `${x.kind === "QO" ? "Quote" : "Work order"} created`)],
    estimate: "Firm Price", pricePending: false, billType: "Billable", ...x,
  };
}

export const workOrders: WorkOrder[] = [
  // ---- Today’s scheduled work
  wo({ id: 43012, kind: "WO", contractId: 1002, buildingId: 101, orgId: 2, createdAt: at(-3, 10), urgency: "Medium", billType: "Non-Billable All-Inclusive",
    customerRequest: "Quarterly boiler PM – B-1 and B-2, combustion analysis, check expansion tank pre-charge.", equipmentIds: [501, 502, 511, 512, 513, 514, 515],
    roles: [role("Primary Tech", "Responding", 3, at(0, 8), at(0, 12)), role("Secondary Tech", "Assigned", 7, at(0, 8), at(0, 12)), role("Property Contact", "Assigned", 40)],
    time: [t(3, 1.5, day(0)), t(7, 1.5, day(0))], quotedTime: [t(3, 4), t(7, 4)],
    materials: [m("Parts", "Expansion tank 4.4 gal", 1, 165, { status: "Office to Order", personId: 3 }), m("Parts", "Magna3 seal kit", 1, 212, { vendor: "Emco Burnaby", status: "Ordered-Tech", orderedAt: day(-1), eta: day(2), personId: 3 }),
      m("Parts", "Auto air vent 1/8\"", 2, 14, { vendor: "Emco Burnaby", status: "Tech to Pickup", received: undefined, personId: 7 })] }),
  wo({ id: 43015, kind: "WO", contractId: 1001, buildingId: 102, orgId: 1, createdAt: at(-1, 15), urgency: "High", po: "HPM-20811",
    customerRequest: "Sump pump SP-1 alarm in P3. Water pooling near storm drain.", equipmentIds: [505],
    roles: [role("Primary Tech", "Assigned", 4, at(0, 9), at(0, 11, 30), { instruction: "Bring 1/2 HP submersible from truck stock if failed" }), role("Key Contact", "Assigned", 41)] }),
  wo({ id: 43018, kind: "WO", contractId: 1005, buildingId: 105, orgId: 4, createdAt: at(-20, 9), urgency: "Medium", po: "NSSD-24-0391", estimate: "Estimate",
    customerRequest: "Gym RTU-3 replacement – phase 2: curb adapter, controls tie-in, start-up.", equipmentIds: [506],
    roles: [role("Team Leader", "Responding", 1, at(0, 7), at(0, 15, 30)), role("Primary Tech", "Responding", 6, at(0, 7), at(0, 15, 30)), role("Secondary Tech", "Assigned", 5, at(0, 12), at(0, 15, 30), { skill: "Controls Tech", skillRequired: true })],
    quotedTime: [t(1, 32), t(6, 32), t(5, 12)],
    quotedMaterials: [m("Equipment", "Trane 12.5T RTU", 1, 18400), m("Materials", "Curb adapter (custom)", 1, 2150), m("Subtrade", "Crane lift – 4h", 1, 3200), m("Materials", "Controls – BACnet module", 1, 640)],
    time: [t(1, 24, day(-6)), t(6, 26, day(-6)), t(5, 6, day(-2)), t(1, 8, day(-1), "OT 1.5")],
    materials: [m("Equipment", "Trane 12.5T RTU", 1, 18400, { vendor: "Trane Supply", status: "Office Received", orderRef: "TS-PO-2291", orderedAt: day(-20), received: day(-7), vendorInvoice: "TS-55120", vendorInvoiceDate: day(-6), reconciledAt: at(-5, 10), reconciledBy: "Dana Whitfield" }),
      m("Materials", "Curb adapter (custom)", 1, 2380, { vendor: "Pacific Sheet Metal", status: "Ordered-Office", orderRef: "PSM-7731", orderedAt: day(-10), eta: day(-1) }),
      m("Subtrade", "Crane lift – 4h", 1, 3600, { vendor: "Coastal Crane", status: "Tech Received", received: day(-6) }), m("Supplies", "Misc fasteners / sealant", 1, null, { status: "Taken from Truck", received: day(-6), personId: 1 })],
    history: [h(at(-20, 9), "System", "Change", "Work order created from quote 42990"), h(at(-1, 18), "System", "Alert", "GP% dropped below 20% after crane invoice")] }),
  wo({ id: 43021, kind: "WO", contractId: 1004, buildingId: 103, orgId: 3, createdAt: at(-2, 11), urgency: "Low",
    customerRequest: "Annual backflow test BF-2, submit test report to city.", equipmentIds: [508],
    roles: [role("Primary Tech", "Assigned", 2, at(0, 13), at(0, 14, 30), { skill: "Backflow Ticket", skillRequired: true })] }),
  wo({ id: 43024, kind: "WO", contractId: 1006, buildingId: 106, orgId: 5, createdAt: at(-1, 8), urgency: "High",
    customerRequest: "CH-1 tripping on high head pressure, tenants reporting warm suites.", equipmentIds: [507],
    roles: [role("Primary Tech", "Assigned", 6, at(0, 16), at(0, 18)), role("Secondary Tech", "Assigned", 7, at(0, 16), at(0, 18))] }),
  wo({ id: 43027, kind: "WO", contractId: 1007, buildingId: 108, orgId: 3, createdAt: at(-4, 14), urgency: "Medium",
    customerRequest: "AHU-1 not following schedule, BAS shows override stuck.", equipmentIds: [510],
    roles: [role("Primary Tech", "Assigned", 5, at(0, 8, 30), at(0, 11))] }),
  // ---- Unassigned / unscheduled
  wo({ id: 43030, kind: "WO", contractId: 1003, buildingId: 101, orgId: 2, createdAt: at(0, 7, 40), urgency: "High", due: day(0),
    customerRequest: "Unit 804 – no hot water since last night. Owner works from home.", roles: [role("Primary Tech", "Posted", undefined, undefined, undefined, { skill: "Plumber Journeyman" }), role("Property Contact", "Assigned", 40)] }),
  wo({ id: 43031, kind: "WO", contractId: 1001, buildingId: 107, orgId: 1, createdAt: at(-1, 16), urgency: "Medium", due: day(1), po: "HPM-20819",
    customerRequest: "HP-12 in unit 1204 blowing cold in heat mode.", equipmentIds: [509], roles: [role("Primary Tech", "Holding")] }),
  wo({ id: 43033, kind: "WO", contractId: 1004, buildingId: 104, orgId: 3, createdAt: at(-1, 10), urgency: "Low", due: day(3),
    customerRequest: "Slow drain in common-area washroom, 2nd floor.", roles: [role("Primary Tech", "Declined", 4)] }),
  wo({ id: 43034, kind: "WO", contractId: 1001, buildingId: 102, orgId: 1, createdAt: at(0, 8, 15), urgency: "High", due: day(0),
    customerRequest: "MUA-1 not starting – corridor pressurization alarm.", equipmentIds: [504], roles: [role("Primary Tech", "Holding")] }),
  // ---- Quotes in different stages (Option B workflow)
  wo({ id: 42990, kind: "QO", contractId: 1003, buildingId: 101, orgId: 2, createdAt: at(-2, 13), urgency: "Medium", quoteStatus: "Pricing", pricePending: true, pricingAlertAt: at(1, 12),
    customerRequest: "DHW-1 tank leaking at base.", workRecommended: "Replace 100 gal DHW tank, new expansion tank and mixing valve.", equipmentIds: [503],
    roles: [role("Primary Tech", "Complete", 2), role("Service Coordinator", "Assigned", 20, undefined, undefined, { instruction: "Source 100 gal commercial tank + mixing valve pricing" })],
    quotedTime: [t(2, 7), t(8, 7)], quotedMaterials: [m("Equipment", "100 gal commercial gas DHW tank", 1, null), m("Parts", "Thermostatic mixing valve 1-1/4\"", 1, null), m("Parts", "Expansion tank 14 gal", 1, 310)],
    history: [h(at(-2, 13), "Priya Nair", "Note", "Tank is 14 yrs old, base corroded. Photos attached."), h(at(-2, 14), "Priya Nair", "Status", "Requested pricing from Service Coordinator")] }),
  wo({ id: 42994, kind: "QO", contractId: 1006, buildingId: 106, orgId: 5, createdAt: at(-5, 9), urgency: "Medium", quoteStatus: "Sent", quoteSentAt: at(-3, 10), validUntil: day(27),
    customerRequest: "Chiller CH-1 condenser coil cleaning and refrigerant leak search.", workRecommended: "Chemical coil clean, electronic leak search, repair minor leaks if found.", equipmentIds: [507],
    roles: [role("Primary Tech", "Complete", 6), role("Quote Contact", "Assigned", 42)],
    quotedTime: [t(6, 6), t(7, 6)], quotedMaterials: [m("Supplies", "Coil cleaner (4 gal)", 1, 180), m("Refrigerant Purchased", "R-410A 25 lb", 1, 520)] }),
  wo({ id: 42997, kind: "QO", contractId: 1001, buildingId: 107, orgId: 1, createdAt: at(-1, 11), urgency: "Low", quoteStatus: "Draft",
    customerRequest: "Owner asking about adding a ductless head in den.", workRecommended: "Add 9k BTU head to existing multi-zone outdoor unit.",
    roles: [role("Primary Tech", "Assigned", 1)], quotedTime: [t(1, 6)], quotedMaterials: [m("Equipment", "9k ductless wall head", 1, 1120), m("Materials", "Line set + condensate pump", 1, 240)] }),
  wo({ id: 42999, kind: "QO", contractId: 1004, buildingId: 108, orgId: 3, createdAt: at(-8, 9), urgency: "Medium", quoteStatus: "Approved", quoteSentAt: at(-6, 9),
    customerRequest: "Replace 3 failed zone valves on heating loop.", workRecommended: "Replace zone valves Z2, Z5, Z7; rebalance loop.",
    roles: [role("Primary Tech", "Complete", 3)], quotedTime: [t(3, 5)], quotedMaterials: [m("Parts", "Zone valve 3/4\" w/ actuator", 3, 265)],
    history: [h(at(-4, 16), "Customer Portal", "Status", "Quote approved by Erin Walsh on portal")] }),
  // ---- Completed, awaiting invoice review
  wo({ id: 42970, kind: "WO", contractId: 1003, buildingId: 101, orgId: 2, createdAt: at(-9, 9), urgency: "Medium",
    customerRequest: "Replace leaking PRV on domestic cold main.", workPerformed: "Isolated main, replaced 2\" PRV, set to 65 psi, verified no leaks.",
    roles: [role("Primary Tech", "Complete", 2, at(-3, 8), at(-3, 13))], time: [t(2, 5, day(-3)), t(8, 5, day(-3))],
    materials: [m("Parts", "2\" PRV Watts LF223", 1, 1180, { vendor: "Andrew Sheret", status: "Tech Received", received: day(-3), vendorInvoice: "AS-30291", vendorInvoiceDate: day(-2), reconciledAt: at(-1, 15), reconciledBy: "Dana Whitfield" }), m("Supplies", "Fittings / dielectric unions", 1, 96, { status: "Taken from Truck", received: day(-3) })] }),
  wo({ id: 42975, kind: "WO", contractId: 1001, buildingId: 102, orgId: 1, createdAt: at(-7, 9), urgency: "High", po: "HPM-20790",
    customerRequest: "Garbage room exhaust fan seized.", workPerformed: "Replaced motor and belt, greased bearings, tested.",
    roles: [role("Primary Tech", "Complete", 6, at(-2, 13), at(-2, 16))], time: [t(6, 3, day(-2))],
    materials: [m("Parts", "1 HP motor 1725 rpm", 1, 420, { vendor: "Wolseley", status: "Tech Received", received: day(-2), personId: 6 }), m("Parts", "A-section belt", 2, 18, { status: "Taken from Truck", received: day(-2), personId: 6 })] }),
  wo({ id: 42978, kind: "WO", contractId: 1006, buildingId: 106, orgId: 5, createdAt: at(-6, 9), urgency: "Medium",
    customerRequest: "Thermostat replacement suites 301, 305.", workPerformed: "Replaced 2 thermostats, programmed per tenant schedule.",
    roles: [role("Primary Tech", "Complete", 7, at(-1, 9), at(-1, 11))], time: [t(7, 2, day(-1))],
    materials: [m("Parts", "Programmable thermostat", 2, 0)] }),
  // ---- Tomorrow
  wo({ id: 43036, kind: "WO", contractId: 1002, buildingId: 101, orgId: 2, createdAt: at(-1, 9), urgency: "Low", billType: "Non-Billable All-Inclusive",
    customerRequest: "Quarterly PM – DHW tank flush and anode check.", equipmentIds: [503],
    roles: [role("Primary Tech", "Assigned", 3, at(1, 8), at(1, 11))] }),
];

export const invoices: Invoice[] = [
  { id: 31010, woId: 42970, date: day(-1), status: "Review Reqd", progress: false,
    lines: [{ kind: "Labour", description: "Journeyman 5h + Apprentice 5h", amount: 1200 }, { kind: "Parts", description: "2\" PRV, fittings", amount: 1723 }, { kind: "Truck Charge", description: "Truck charge", amount: 45 }] },
  { id: 31011, woId: 42975, date: day(0), status: "Review Reqd", progress: false,
    lines: [{ kind: "Labour", description: "Journeyman 3h", amount: 426 }, { kind: "Parts", description: "Motor, belts", amount: 615 }] },
  { id: 31012, woId: 42978, date: day(0), status: "Draft", progress: false,
    lines: [{ kind: "Labour", description: "Apprentice 2h", amount: 196 }, { kind: "Parts", description: "Thermostats x2", amount: 0 }] },
  { id: 31002, woId: 43018, date: day(-10), status: "Sent", progress: true,
    lines: [{ kind: "Work Noted Above", description: "Progress billing #1 – 40% of RTU-3 replacement", amount: 14200 }] },
  { id: 30990, woId: 42999, date: day(-12), status: "Paid", progress: false,
    lines: [{ kind: "Per Agreement", description: "Deposit per approved quote", amount: 600 }] },
];


export const profiles: MaintProfile[] = [
  { id: 701, price: 650, name: "Quarterly boiler PM – The Larchway", contractId: 1002, buildingId: 101, months: [2, 5, 8, 11], hours: 4, techIds: [3, 7], equipmentIds: [501, 502, 511, 512, 513, 514, 515], description: "Combustion analysis B-1/B-2, expansion tank pre-charge, glycol check.", active: true, generated: [ym(-3)], procedureId: 1 },
  { id: 702, price: 380, name: "DHW flush & anode – The Larchway", contractId: 1002, buildingId: 101, months: [5, 11], hours: 3, techIds: [3], equipmentIds: [503], description: "Flush DHW-1, inspect anode, test T&P.", active: true, generated: [] },
  { id: 703, price: 240, name: "Annual backflow test – Cedarpoint A", contractId: 1004, buildingId: 103, months: [4], hours: 1.5, techIds: [2], equipmentIds: [508], description: "Test BF-2, submit report to municipality.", active: true, generated: [] },
  { id: 704, price: 520, name: "Semi-annual RTU PM – Lynn Creek", contractId: 1005, buildingId: 105, months: [4, 10, 11], hours: 3, techIds: [6], equipmentIds: [506], description: "Filters, belts, coil clean, economizer check.", active: true, generated: [], procedureId: 2 },
  { id: 705, name: "Monthly sump check – Harbour View", contractId: 1001, buildingId: 102, months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], hours: 1, techIds: [4], equipmentIds: [505], description: "Test float and alarm, clean pit screen.", active: true, generated: [ym(-1)], invoiceOnly: true, price: 185 },
];

const pi = (id: number, sku: string, name: string, type: PriceItem["type"], unitCost: number, vendor: string): PriceItem => ({ id, sku, name, type, unitCost, vendor, updatedAt: day(-20) });
export const priceBook: PriceItem[] = [
  pi(1, "WAT-LF223-2", "2\" PRV Watts LF223", "Parts", 1180, "Andrew Sheret"),
  pi(2, "TMV-125", "Thermostatic mixing valve 1-1/4\"", "Parts", 640, "Emco"),
  pi(3, "EXP-14", "Expansion tank 14 gal", "Parts", 310, "Andrew Sheret"),
  pi(4, "DHW-100G", "100 gal commercial gas DHW tank", "Equipment", 7850, "Emco"),
  pi(5, "ZV-075", "Zone valve 3/4\" w/ actuator", "Parts", 265, "Emco"),
  pi(6, "MTR-1HP", "1 HP motor 1725 rpm", "Parts", 420, "Wolseley"),
  pi(7, "BLT-A", "A-section belt", "Parts", 18, "Wolseley"),
  pi(8, "TSTAT-PRG", "Programmable thermostat", "Parts", 145, "Wolseley"),
  pi(9, "R410A-25", "R-410A 25 lb", "Refrigerant Purchased", 520, "Refrigerative Supply"),
  pi(10, "COIL-CLN-4", "Coil cleaner (4 gal)", "Supplies", 180, "Refrigerative Supply"),
  pi(11, "FLT-20x25x2", "Pleated filter 20x25x2 MERV 8", "Filters from Stock", 9.5, "Stock"),
  pi(12, "PMP-SUB-05", "1/2 HP submersible sump pump", "Parts", 465, "Andrew Sheret"),
  pi(13, "DUCT-9K", "9k ductless wall head", "Equipment", 1120, "Mitsubishi Electric"),
  pi(14, "LINESET-25", "Line set 1/4 x 3/8, 25 ft + condensate pump", "Materials", 240, "Refrigerative Supply"),
  pi(15, "TRUCK", "Truck charge", "Truck Charge", 0, "Internal"),
  // Equipment catalog: filters (size + type) and belts (code)
  { ...pi(16, "FLT-20252-M8", "Pleated filter 20x25x2 MERV 8", "Filters from Stock", 9.4, "Filtration Group"), category: "filter", size: "20x25x2", filterType: "MERV 8" },
  { ...pi(17, "FLT-16202-M8", "Pleated filter 16x20x2 MERV 8", "Filters from Stock", 7.8, "Filtration Group"), category: "filter", size: "16x20x2", filterType: "MERV 8" },
  { ...pi(18, "FLT-24242-M13", "Pleated filter 24x24x2 MERV 13", "Filters from Stock", 18.6, "Filtration Group"), category: "filter", size: "24x24x2", filterType: "MERV 13" },
  { ...pi(19, "BLT-A42", "V-belt A42", "Parts", 14.2, "Wolseley"), category: "belt", size: "A42" },
  { ...pi(20, "BLT-B55", "V-belt B55", "Parts", 21.5, "Wolseley"), category: "belt", size: "B55" },
];

export const notices: Notice[] = [
  { id: 1, text: "On-call this weekend: Marco Bellini (HVAC) and Priya Nair (plumbing). Call-out rates apply after 4 pm Friday.", alert: true, by: "Morgan Hale", createdAt: at(-1, 9), until: day(3) },
  { id: 2, text: "New price book is live — pick materials from the list so quotes don't go out with missing costs.", alert: false, by: "Dana Whitfield", createdAt: at(-3, 14) },
];

export const timeOff: TimeOff[] = [
  { id: 1, personId: 4, start: day(1), end: day(2), kind: "Vacation" },
  { id: 2, personId: 8, start: day(0), end: day(0), kind: "Training", note: "Backflow ticket course" },
  { id: 3, personId: 0, start: "2026-11-11", end: "2026-11-11", kind: "Stat holiday", note: "Remembrance Day" },
  { id: 4, personId: 0, start: "2026-12-25", end: "2026-12-25", kind: "Stat holiday", note: "Christmas Day" },
  { id: 7, personId: 6, start: day(9), end: day(13), kind: "Vacation", note: "Family trip", status: "Requested", requestedAt: at(-1, 9), requestedBy: "Sofia Restrepo" },
  { id: 5, personId: 0, start: "2026-12-26", end: "2026-12-26", kind: "Stat holiday", note: "Boxing Day" },
  { id: 6, personId: 0, start: "2027-01-01", end: "2027-01-01", kind: "Stat holiday", note: "New Year's Day" },
];

export const tasks: Task[] = [
  { id: 1, text: "Call Helen re: access to P1 mech room for boiler PM", assigneeId: 21, due: day(0), done: false, woId: 43012, createdBy: "Morgan Hale", createdAt: at(-2, 10) },
  { id: 2, text: "Chase crane subtrade invoice before progress bill #2", assigneeId: 20, due: day(-1), done: false, woId: 43018, createdBy: "Morgan Hale", createdAt: at(-4, 9) },
  { id: 3, text: "Order spare zone valves for truck stock", assigneeId: 3, due: day(3), done: false, createdBy: "Rafael Ortiz", createdAt: at(-1, 15) },
];

export const procedures: Procedure[] = [
  { id: 1, name: "Boiler PM (commercial)", equipmentType: "Boiler", aliases: ["Heating Boiler"], steps: [
    "Lock out / tag out, verify zero energy", "Clean heat exchanger and burner", "Test flame sensor and ignitor", "Verify operation of all safety controls",
    "System pressure [psi 12–25]", "Supply temperature setting [°F]", "Combustion analysis: O2 [% 3–6]", "Combustion analysis: CO [ppm ≤ 100]", "Record combustion efficiency [% ≥ 80]",
    "Test low-water cut-off and relief valve", "Inspect venting and condensate trap", "Return to service, verify operation" ] },
  { id: 2, name: "Rooftop unit PM", equipmentType: "Rooftop Unit", steps: [
    "Replace filters (record size)", "Inspect belts, adjust or replace", "Clean condenser coil", "Suction pressure [psi]", "Superheat [°F 8–15]",
    "Test economizer operation", "Compressor amp draw [A]", "Clear condensate drain" ] },
  { id: 3, name: "Backflow test (RP)", equipmentType: "Backflow Preventer (RP)", aliases: ["Backflow"], steps: [
    "Record serial and size", "Check valve #1 differential [psi ≥ 5]", "Check valve #2 differential [psi ≥ 1]", "Relief valve opening point [psi ≥ 2]", "Complete municipal test report" ] },
  ...PM_LIBRARY.filter((x) => !["Boiler", "Backflow"].includes(x.equipmentType!)).map((x, i) => ({ ...x, id: 10 + i })),
];

export const dayDone: DayDone[] = [];

export const articles: Article[] = [
  { id: 1, title: "Lockout / tagout on rooftop units", body: "1. Notify the site contact before isolating.\n2. Open and lock the unit disconnect; tag with your name and the date.\n3. Verify zero voltage at the load side with a tested meter.\n4. Only the person who applied the lock removes it.", tags: ["safety", "HVAC"], updatedAt: "2026-10-02T16:00:00Z", updatedBy: "Morgan Hale", pinned: true },
  { id: 2, title: "Refrigerant log: what to record", body: "Every time refrigerant is added or recovered: unit tag, refrigerant type, pounds added or recovered, cylinder number, leak check result. Enter it on the work order as a Refrigerant material line so the equipment record stays current.", tags: ["HVAC", "compliance"], updatedAt: "2026-09-18T19:30:00Z", updatedBy: "Dana Whitfield" },
  { id: 3, title: "The Larchway – boiler room access", body: "Lockbox at the P1 gate; concierge gives the code. Boiler room key is on the red tag inside the lockbox. Strata asks for 24 h notice for any domestic hot water shutdown — post the notice in the lobby elevator.", tags: ["site", "The Larchway"], updatedAt: "2026-11-01T17:10:00Z", updatedBy: "Dana Whitfield" },
];

export const projects: Project[] = [
  { id: 1, name: "Lynn Creek gym RTU replacement", status: "Active", ownerId: 22, orgId: 4, start: day(-30), due: day(21), budget: 32000, woIds: [43018],
    milestones: [{ id: 1, text: "Unit and curb ordered", due: day(-20), done: true }, { id: 2, text: "Crane lift and set", due: day(-6), done: true }, { id: 3, text: "Controls tie-in to BAS", due: day(-1) }, { id: 4, text: "Start-up, balancing and owner sign-off", due: day(14) }],
    wiki: "Scope: replace gym RTU-3 (12.5 T) with new Trane unit on a custom curb adapter.\n\nSite: school in session — crane lift only on a PD day; custodian on site 7–15h.\n\nContacts: district facilities lead (see contract 1005).\n\nOpen questions:\n- BACnet points list from the controls sub\n- Disposal of the old unit (recycler booked?)",
    updatedAt: at(-2, 9), updatedBy: "Morgan Hale" },
  { id: 2, name: "Cedarpoint mechanical upgrades 2027", status: "Planning", ownerId: 20, orgId: 3, due: day(120), woIds: [43021, 43033],
    milestones: [{ id: 1, text: "Walk-through with strata council", due: day(10) }, { id: 2, text: "Budget quote to council", due: day(30) }],
    wiki: "Bundle the backflow, drain and AHU findings at Cedarpoint A and B into one capital plan for the council's spring meeting.",
    updatedAt: at(-5, 14), updatedBy: "Dana Whitfield" },
];

export const issues: Issue[] = [
  { id: 1, title: "Expansion tank on B-1 loop waterlogged", detail: "Pre-charge reads 0 psi; tank is full of water. Relief valve weeping at 30 psi. Needs replacement before the cold snap.", kind: "Deficiency", severity: "High", status: "Open",
    buildingId: 101, equipmentIds: [501], woId: 43012, ownerId: 20, due: day(5), reportedAt: at(-1, 15), reportedBy: "Liam O'Connell", reportedById: 7 },
  { id: 2, title: "Roof access ladder cage loose", detail: "Two anchor bolts missing at the top section. Told the building manager; techs to use the interior hatch until fixed.", kind: "Deficiency", severity: "Safety", status: "In progress",
    buildingId: 102, ownerId: 22, due: day(-2), reportedAt: at(-6, 11), reportedBy: "Jordan Fraser", reportedById: 4 },
  { id: 3, title: "Owner unhappy with hot water wait time", detail: "Unit 804 called twice about the response time on the no-hot-water call.", kind: "Customer complaint", severity: "Medium", status: "Open",
    buildingId: 104, ownerId: 21, reportedAt: at(-1, 9), reportedBy: "Rafael Ortiz", reportedById: 21 },
  { id: 4, title: "Condensate line re-routed", kind: "Deficiency", severity: "Low", status: "Resolved", buildingId: 106, reportedAt: at(-30, 10), reportedBy: "Priya Nair", reportedById: 2,
    resolvedAt: at(-20, 14), resolvedBy: "Dana Whitfield", resolution: "Fixed on WO #42978." },
];

export const docTemplates: DocTemplate[] = [
  { id: 1, name: "Standard quote opening", doc: "quote", slot: "intro", isDefault: true, body: "Dear {contact},\n\nThank you for the opportunity to quote on work at {site} ({address}). Our price for the scope below is {total} plus applicable taxes.", updatedAt: at(-60, 9), updatedBy: "Morgan Hale" },
  { id: 2, name: "HVAC exclusions", doc: "quote", slot: "exclusions", isDefault: true, businessUnit: "HVAC Service", body: "Excludes: electrical work beyond the unit disconnect, structural or roofing changes, crane permits and street-use fees, asbestos or hazardous material abatement, and BAS programming by others.", updatedAt: at(-60, 9), updatedBy: "Morgan Hale" },
  { id: 3, name: "Plumbing exclusions", doc: "quote", slot: "exclusions", isDefault: true, businessUnit: "Plumbing", body: "Excludes: drywall repair and painting, access through finished ceilings, flooring, and any work on fixtures owned by individual strata lots.", updatedAt: at(-60, 9), updatedBy: "Morgan Hale" },
  { id: 4, name: "Quote terms", doc: "quote", slot: "terms", isDefault: true, body: "Price valid until {valid_until}. Work is scheduled on acceptance and a PO where required. Changes to the scope are quoted separately before the work is done.", updatedAt: at(-60, 9), updatedBy: "Morgan Hale" },
  { id: 5, name: "Boiler replacement scope", doc: "quote", slot: "scope", body: "Isolate and drain the heating loop; remove and dispose of the existing boiler; supply and install the new boiler, venting and condensate neutraliser; refill, purge and commission; combustion analysis and owner orientation.", updatedAt: at(-60, 9), updatedBy: "Morgan Hale" },
  { id: 6, name: "Invoice thank-you", doc: "invoice", slot: "closing", isDefault: true, body: "Thank you, {customer}. Questions about this invoice: {phone}.", updatedAt: at(-60, 9), updatedBy: "Morgan Hale" },
  { id: 7, name: "Field report closing", doc: "wo", slot: "closing", isDefault: true, body: "Report a problem with this work within 30 days and we'll come back at no charge: {phone}.", updatedAt: at(-60, 9), updatedBy: "Morgan Hale" },
];
