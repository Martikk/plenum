export type ContractType = "Installation" | "Maintenance" | "Service";
export type ServiceType =
  | "Consult" | "Controls" | "Fleet" | "HVAC" | "Hydronics" | "Meetings"
  | "Piping" | "Plumbing" | "Standby" | "Tools" | "Training";
/** GPP's 11 service types, most used first (the order of the new-contract select). */
export const SERVICE_TYPES: ServiceType[] = ["HVAC", "Plumbing", "Controls", "Hydronics", "Piping", "Consult", "Fleet", "Meetings", "Standby", "Tools", "Training"];

export type BillType =
  | "Billable"
  | "Non-Billable All-Inclusive"
  | "Non-Billable Warranty"
  | "Non-Billable Training"
  | "Non-Billable Other";

export type Urgency = "High" | "Medium" | "Low";

export type RoleType =
  | "Primary Tech" | "Secondary Tech" | "Team Leader" | "Internal"
  | "Service Coordinator"
  | "Invoice Contact" | "Key Contact" | "Property Contact" | "PO# Contact" | "Quote Contact" | "Copy To";

export const TECH_ROLES: RoleType[] = ["Primary Tech", "Secondary Tech", "Team Leader", "Internal", "Service Coordinator"];

export const ROLE_STATUSES = ["Holding", "Posted", "Assigned", "Declined", "Responding", "Incomplete", "Complete"] as const;
export type RoleStatus = (typeof ROLE_STATUSES)[number];

/** Derived WO status (observed in GPP search filter "WO/QO Status"). */
export type WOStatus = "Unassigned" | "Assigned" | "Responding" | "Incomplete" | "Complete" | "Closed";

/** Quote workflow per "Business Model for Dispatch" — Option B Middle Ground. */
export type QuoteStatus =
  | "Draft"            // tech initiating
  | "Pricing"          // Service Coordinator sourcing materials / subtrade cost
  | "Sent"             // "Date Sent" → visible on Customer Portal
  | "Approved"
  | "Declined";

/** Work-order and quote milestones (GPP "WO Assigned / Responded / Complete / Invoiced", quote dates). */
export type WoMilestone = "assigned" | "responded" | "completed" | "closed" | "quoteAssigned" | "quoteResponded" | "quoteCompleted" | "quoteSent" | "quoteApproved" | "quoteDeclined";
export interface Stamp { at: string; by?: string }
export const DECLINE_REASONS = ["Price too high", "Went with another contractor", "Work no longer needed", "Timing / budget", "Doing it in-house", "No response from customer", "Other"] as const;
export type DeclineReason = (typeof DECLINE_REASONS)[number];

/** Invoice statuses observed in GPP. */
export type InvoiceStatus =
  | "Draft" | "Review Reqd" | "Changes Reqd" | "PO Requested" | "Approved" | "Sent" | "Paid" | "Cancelled";

export type MaterialType =
  | "Equipment" | "Materials" | "Parts" | "Supplies" | "Tools" | "Subtrade" | "Quote Fee"
  | "Truck Charge" | "Other" | "Filters from Stock" | "Refrigerant Purchased" | "Refrigerant from Stock"
  | "Truck Stock Purchased" | "Truck Stock from Stock";

export type TimeType = "Regular" | "OT 1.5" | "OT 2.0" | "Call Out 1.5" | "Call Out 2.0";

export type Skill =
  | "Backflow Ticket" | "Boiler / Hydronic Specialist" | "Carpentry" | "Controls Tech" | "Drainage Tech"
  | "Gas Fitter A" | "Gas Fitter B" | "HVAC Apprentice" | "HVAC Journeyman" | "Plumber Apprentice"
  | "Plumber Journeyman" | "Refrigeration Mechanic" | "Service Coordinator" | "Island Department" | "Warehouse Assistant";
/** GPP's 15 skills (T-41); "Boiler / Hydronic Specialist" is GPP's "Boiler Tech / Hydronic Heating Specialist". */
export const SKILLS: Skill[] = ["Backflow Ticket", "Boiler / Hydronic Specialist", "Carpentry", "Controls Tech", "Drainage Tech", "Gas Fitter A", "Gas Fitter B", "HVAC Apprentice", "HVAC Journeyman", "Island Department", "Plumber Apprentice", "Plumber Journeyman", "Refrigeration Mechanic", "Service Coordinator", "Warehouse Assistant"];
/** GPP spellings the importer maps onto Plenum's skill names. */
export const SKILL_ALIASES: Record<string, Skill> = { "Boiler Tech / Hydronic Heating Specialist": "Boiler / Hydronic Specialist" };

export interface Org { id: number; name: string; /** Staff following this organization (M-631). */ watchers?: number[]; /** Stamped by the server on create. */ createdAt?: string; category: string; /** More categories besides the main one (M-261). */ categories?: string[]; accountCode?: string; parentId?: number; phone?: string; email?: string; address?: string;
  /** Suppliers: the vendor name/code QuickBooks knows them by (bills must match it exactly). */
  vendorCode?: string;
  /** Short name used in tight lists and exports (GPP Org Name Short, M-258). */
  shortName?: string;
  /** Opt-outs from automatic emails: no unpaid-invoice reminders / no quote follow-ups to this customer (T-25). */
  noInvoiceReminder?: boolean; noQuoteReminder?: boolean;
  /** GPP org status (T-34): only Active customers can be picked for new records; Unlinkable = kept but not for new links. */
  status?: OrgStatus;
  /** Structured mailing address (T-34); `address` keeps the one-line form used on prints. */
  mail?: MailAddress;
  /** Website, a second phone and the physical (street) address when it differs from the mailing one (M-264/266/273). */
  web?: string; phone2?: string; physical?: MailAddress; }
export const ORG_STATUSES = ["Active", "Unlinkable", "Inactive", "Defunct"] as const;
export type OrgStatus = (typeof ORG_STATUSES)[number];
export interface MailAddress { street1: string; street2?: string; city: string; province: string; postal: string; country: string }

export interface Building {
  /** Staff following this record (M-631): new work and notes reach them in the bell and the daily digest. */
  watchers?: number[];
  id: number; name: string; address: string; city: string; orgId: number;
  /** Stamped by the server when the record is created. */
  createdAt?: string;
  access?: string; keysRequired?: boolean;
  /** Dispatch zone (from Settings) and map position (decimal degrees). */
  zone?: string; lat?: number; lng?: number;
  /** Encrypted access codes are on file (the codes themselves are fetched on request, never stored here). */
  hasCodes?: boolean;
  /** Civic address parts beyond street + city (D-20): province, postal code, an extra address line (other entrance, unit range). */
  province?: string; postal?: string; extraAddress?: string;
  /** M-332: further alternate civic addresses (other entrances, a second street front), after extraAddress. */
  moreAddresses?: string[];
  /** A parent building (e.g. tower within a complex) and whether belts are included in maintenance. */
  parentBuildingId?: number; beltsIncluded?: boolean;
  /** Free-text description of the building (M-326): "12-storey residential tower, 2 rooftop units", searchable. */
  description?: string;
  /** M-339: no longer serviced (sold, demolished, lost the account): kept with its history, left out of new-work pickers. */
  inactive?: boolean;
}

export interface Equipment {
  replacesId?: number;
  id: number; buildingId: number; type: string; tag: string; manufacturer?: string; model?: string;
  /** Stamped by the server when the record is created. */
  createdAt?: string;
  location?: string; lastInspected?: string;
  serial?: string; areaServed?: string; installedYear?: number;
  refrigerant?: string; refrigerantLbs?: number;     // e.g. R-410A, 18.5 lb
  filters?: string; belts?: string;                   // e.g. "4 × 20x25x2 MERV 8", "2 × A42"
  notes?: string;
  filtersChangedAt?: string;
  /** Structured filters and belts (sizes / codes from the catalog in the price book); the text fields above stay for display. */
  filterItems?: { size: string; type?: string; qty: number }[];
  beltItems?: { code: string; qty: number }[];
  tonnage?: number; quantity?: number; customerRef?: string;
  /** Warranty runs to this date (T-37): 'Under warranty' on the unit and its work orders. */
  warrantyUntil?: string;
  /** Order on the building's equipment list (GPP Sort). */
  sort?: number;
  /** Inactive = removed / replaced; kept for history, left out of maintenance and filter orders. */
  status?: "Active" | "Inactive";
  /** Work to do on the next visit to this unit ("replace belt next PM"). */
  pendingWork?: { id: number; text: string; by: string; at: string; doneAt?: string; doneBy?: string; doneWO?: number }[];
  /** Electrical and build data (M-354…357): supply voltage, phase, economizer fitted, year manufactured. */
  voltage?: string; phase?: "1" | "3"; economizer?: boolean; mfgYear?: number;
  /** Motor horsepower (M-352). */
  hp?: number;
}

export interface Person {
  /** Stamped by the server on create. */
  createdAt?: string;
  id: number; name: string; initials: string; kind: "staff" | "contact";
  group?: "Journeyman" | "Apprentice" | "Office";
  title?: string; skills?: Skill[];
  /** Senior techs allowed to self-schedule and send quotes (Option B). */
  canSelfSchedule?: boolean; canSendQuotes?: boolean;
  /** M-550: leave this person out of technician productivity (owner, trainee, subtrade). */
  kpiExclude?: boolean;
  /** Staff: the team leader this person reports to in the field (M-290). */
  teamLeaderId?: number;
  email?: string; phone?: string;
  orgId?: number;            // customer contacts: their organization
  /** GPP Salutation (Mr., Ms., Dr.…), kept from the import (M-293). */
  salutation?: string;
  notes?: string;
  /** Set when personal details were removed on request (PIPEDA); the record stays so past work keeps its history. */
  anonymizedAt?: string;
  /** Staff: payroll employee number (payroll export). */
  employeeNo?: string;
  /** Mobile (texts, after-hours) and a second / main line, besides the direct phone (T-35). */
  mobile?: string; phone2?: string;
  /** Positions at organizations and buildings (T-35): one contact can be Strata Manager at several orgs, Site Contact
   *  at a building, etc. `orgId` above stays the primary organization. */
  positions?: Position[];
  /** Second email, a postal address (contacts) and the signature added to emails this staff member sends (M-298/299/301). */
  email2?: string; mail?: MailAddress; signature?: string;
}
export interface Position {
  id: number; orgId?: number; buildingId?: number; position: string; title?: string; status: "Active" | "Inactive";
  since?: string; until?: string;
}
export const ORG_POSITIONS = ["Property Manager", "Strata Manager", "Assistant Property Manager", "Building Manager", "Owner", "Council President", "Council Member", "Treasurer", "Accounts Payable", "Billing Contact", "Quote Contact", "Facilities Manager", "Maintenance Supervisor", "Operations Manager", "Purchasing", "Head Office", "Other"];
export const BUILDING_POSITIONS = ["Property Manager", "Site Contact", "Caretaker", "Resident Manager", "Building Manager", "Concierge", "Security", "Key Holder", "Council Member", "Maintenance", "Other"];

export interface Contract {
  /** Stamped by the server on create (M-388). */
  createdAt?: string;
  /** Staff following this record (M-631): new work and notes reach them in the bell and the daily digest. */
  watchers?: number[];
  id: number; type: ContractType; serviceType: ServiceType; orgId: number; buildingIds: number[];
  start: string; end?: string; active: boolean;
  allInclusive: boolean; poRequired: boolean; poDefault?: string; poNote?: string;
  rates: { journeyman: number; apprentice: number; travel: number; travelHoursCap: number };
  installationMarkup: number; subtradeMarkup: number; quoteMarkup: number; materialMarkup: number;
  responseTimeHrs?: number; lockRates: boolean; ratesTemplate: boolean;
  businessUnit?: string;
  /** GPP contract flags (M-395/406/409/410/411): name suffix, credit approved, auto-renews at the end date, internal
   *  (own work, e.g. shop or warranty) and left out of KPIs. */
  nameSuffix?: string; creditApproved?: boolean; autoRenew?: boolean; internal?: boolean; kpiExclude?: boolean;
  /** Salesperson credited with this account (staff person id) — Sales report. */
  salesRepId?: number;
  /** Not-to-exceed budget for the contract (project); revenue is tracked against it. */
  budget?: number;
  /** Card on file for this account (no card number is stored, only what's needed to warn before it lapses). */
  cardOnFile?: { brand: string; last4: string; expires: string /* YYYY-MM */ };
  /** Every change to rates or markups: who, when, what it was before. */
  rateLog?: { at: string; by: string; note: string; before: { journeyman: number; apprentice: number; travel: number; materialMarkup: number } }[];
  /** Older contracts: people added to new work orders as Property Contact. Replaced by defaultRoles (contractRoles() reads both). */
  defaultRolePersonIds?: number[];
  /** Contract parties (GPP Roles grid): who, as what, and whether they are added to new work orders and to PM work orders. */
  defaultRoles?: ContractRole[];
  /** Print invoices with the labour & material detail by default. */
  invoiceDetail?: boolean;
  /** With invoice detail on: leave out the labour table / the materials table (GPP "Invoice Labour Detail" /
   *  "Invoice Material Detail" unchecked, M-413). Unset = printed. */
  invoiceNoLabourDetail?: boolean; invoiceNoMaterialDetail?: boolean;
  /** Billed "in care of" another organization (e.g. Strata Plan X c/o the management company). */
  coOrgId?: number;
  /** Pre-authorized amount per work order: techs see it; the office is warned when time + materials pass it. */
  preAuth?: number;
  /** Printed on every invoice for this contract. */
  invoiceNote?: string;
  /** Shown to whoever reviews invoices for this contract (e.g. "attach the service report, upload to the portal"). */
  invoiceProcedure?: string;
  /** Account problem (credit hold, overdue): banner on new work orders, the work order and dispatch. */
  accountIssue?: boolean; accountIssueNote?: string;
}

export interface ContractRole { personId: number; type: RoleType; active: boolean; newWOs: boolean; pm: boolean }

export interface Role {
  /** Completed during estimating. Keep for history after conversion. */
  quoteOnly?: boolean;
  id: number; type: RoleType; personId?: number; status: RoleStatus;
  /** M-211: when the role was added (server stamp; roles from before R26 have none). */
  createdAt?: string;
  start?: string; end?: string; instruction?: string; skill?: Skill; skillRequired?: boolean;
  /** M-137: further skills the job needs (GPP lists several per role); `skillRequired` makes all of them mandatory. */
  skills?: Skill[];
  /** Role alert (T-8, M-628): "late" (default) emails when `status` isn't reached by `by`; "reached" emails once it is.
   *  `to`: people to email (staff or customer contacts; 0 = whoever holds the role). None = coordinators + safety list. */
  remindIfNotStatus?: { status: RoleStatus; by: string; when?: "late" | "reached"; to?: number[] };
  /** Date confirmation: office asks, the assignee confirms the scheduled visit. */
  confirmRequestedAt?: string; confirmedAt?: string;
  /** The customer's answer in the portal (T-40): confirmed the time, or asked for another one. */
  customerConfirmedAt?: string; customerConfirmedStart?: string; customerChange?: { at: string; note?: string; start?: string };
}

export interface TimeEntry {
  id: number; personId: number; date?: string; hours: number; type: TimeType; note?: string;
  /** M-567: when the entry was first recorded (server stamp; entries from before R24 have none). */
  createdAt?: string;
  /** M-158: person who entered it (server stamp from the signed-in user; older entries have none). */
  createdById?: number;
}

/** Where a part is in purchasing (GPP's material status list). */
export const MATERIAL_STATUSES = ["Taken from Truck", "Tech to Order", "Office to Order", "Ordered-Tech", "Ordered-Office", "Tech to Pickup", "Tech Received", "Office Received", "On hold"] as const;
export type MaterialStatus = (typeof MATERIAL_STATUSES)[number];
export interface MaterialEntry {
  stockSource?: string;
  id: number; type: MaterialType; item: string; qty: number;
  unitCost: number | null; // purchase cost pre-tax; null = missing
  sellPrice?: number;      // manual sell price per unit; otherwise derived
  vendor?: string; pstExempt?: boolean;
  /** Supplier organization (category Supplier); `vendor` stays as the free-text fallback. */
  vendorOrgId?: number; personId?: number; received?: string;
  /** Purchasing: status, supplier order and its expected date. */
  status?: MaterialStatus; orderRef?: string; orderedAt?: string; eta?: string;
  /** Supplier's invoice (bill) matched to this line; reconciled = cost checked against it. */
  vendorInvoice?: string; vendorInvoiceDate?: string; reconciledAt?: string; reconciledBy?: string;
  /** Paid on the company credit card (no bill to enter in accounting). */
  paidByCard?: boolean;
  /** When this line went out in a QuickBooks bill export. */
  billExportedAt?: string;
  /** Internal note on the line (office and techs only; never printed). */
  note?: string;
  /** When the line was added. */
  createdAt?: string;
}

export interface InvoiceLine { kind: "Labour" | "Parts" | "Per Agreement" | "Retainer" | "Truck Charge" | "Work Noted Above" | "Progress" | "Holdback" | "Less previous billing" | "Holdback release"; description: string; amount: number;
  /** Quantity × rate (T-26): when both are set, amount = qty × rate. */
  qty?: number; rate?: number;
  /** Not subject to GST (e.g. a pass-through charge). */
  noGst?: boolean; }

export interface Invoice {
  /** Issued amounts retained during migration. Never inherited by new invoices. */
  issuedAmounts?: { invoiceId: number; woId: number; subtotal: number; tax: number; total: number; lineKey: string };
  settlement?: {reference:string;date:string;cents:number};
  id: number; woId: number; date: string; status: InvoiceStatus; progress: boolean;
  lines: InvoiceLine[]; reviewNote?: string;
  /** Printed under the invoice header (T-26). */
  note?: string;
  /** The customer paid by credit card (filter in Invoices). */
  paidByCard?: boolean;
  /** M-492: detail tables on this invoice's PDF; unset = the contract's default. */
  detail?: "none" | "labour" | "materials" | "both";
  /** M-489: PO for this invoice; empty = the work order's PO (progress bills can each carry their own). */
  po?: string;
  /** M-491: the day the card payment went through (goes into the QuickBooks card-payments file). */
  cardPaidOn?: string;
  credit?: boolean; creditFor?: number; // credit note against invoice `creditFor`
  /** Last automatic "unpaid invoice" reminder (set by the server; T-25). */
  remindedAt?: string; reminders?: number;
  /** Put in a QuickBooks export file (set by the server when the file is made). Exported invoices are skipped by later
   *  exports and their lines are frozen, until someone with Approve invoices prepares a re-export. */
  qboExportedAt?: string; qboExportedBy?: string; qboReexport?: boolean;
}

export type NoteFlag = "Public" | "Pending" | "Alert" | "Private" | "Encrypted";
export interface HistoryItem { id: number; at: string; by: string; kind: "Note" | "Change" | "Email Sent" | "Alert" | "File" | "Status"; text: string;
  /** Notes only: Public → shown to the customer on the portal; Pending → open item for the office until resolved; Alert → banner on the work order. */
  flag?: NoteFlag; resolvedAt?: string; resolvedBy?: string;
  /** Notes only: staff told about this note (push, and email when they have one) (T-32). */
  notify?: number[] }

/** M-124: colours a work order can be given on the schedule (name → status-palette token, accessible in light and dark). */
export const SCHEDULE_COLORS = [["Blue", "assigned"], ["Purple", "posted"], ["Orange", "responding"], ["Magenta", "incomplete"], ["Red", "declined"], ["Green", "complete"], ["Grey", "holding"]] as const;
export type ScheduleColor = (typeof SCHEDULE_COLORS)[number][1];

export interface WorkOrder {
  /** Source progress for migrated records with no technician or an unresolved follow-up. */
  verifiedProgress?: { status: "Complete" | "Incomplete"; assignmentKey: string; checkedAt: string };
  id: number; kind: "QO" | "WO"; name: string;
  /** M-124: manual colour on the schedule (Colour by › Work order); unset = an automatic colour per work order. */
  scheduleColor?: ScheduleColor;
  contractId: number; buildingId: number; orgId: number; equipmentIds: number[];
  createdAt: string; due?: string; urgency: Urgency; billType: BillType;
  /** M-110: time of day on the due date ("HH:MM", GPP Date Due is a date-time); empty = any time that day. */
  dueTime?: string;
  estimate: "Firm Price" | "Estimate"; pricePending: boolean;
  po?: string; caller?: string; previousWoId?: number;
  /** Billed in care of this organization (copied from the contract; editable until invoiced). */
  coOrgId?: number;
  /** Pre-authorized spend for this job (copied from the contract; editable). */
  preAuth?: number;
  customerRequest: string; workRecommended?: string; internalInstructions?: string; workPerformed?: string;
  quoteStatus?: QuoteStatus; quoteSentAt?: string; pricingAlertAt?: string;
  /** Margin-alert email sent for this work order (M-639, server-stamped). */
  marginAlertAt?: string;
  /** First time each milestone was reached (T-27); set by the server, never moved once set. */
  milestones?: Partial<Record<WoMilestone, Stamp>>;
  /** Quote revision letter, bumped when a sent quote is sent again; printed after the quote number. */
  quoteRevision?: string;
  /** Per-job labour rates instead of the contract's (T-28); needs the Edit contracts permission. */
  rateOverride?: { journeyman?: number; apprentice?: number };
  /** Voided by mistake or as a duplicate: hidden from lists, kept for the audit trail (T-28). */
  voided?: { at: string; by: string; reason: string };
  /** Quote made from this work order (or the work order a quote was made from). */
  quoteId?: number;
  /** Why the customer declined the quote (set when it is marked Declined). */
  declineReason?: DeclineReason; declineNote?: string;
  closed?: boolean; onHold?: boolean;
  /** Document text picked for this record per slot (template id; 0 = leave the slot out). Unset slots use the default template. */
  docText?: Partial<Record<DocSlot, number>>;
  /** Customer's sign-off captured on the tech's phone (PNG data URL, kept small). */
  signature?: { name: string; at: string; image: string; by?: string };
  /** Automatic emails already sent for this record (so each goes once). */
  autoFollowUpAt?: string; visitReminderFor?: string;
  /** M-127: manual quote follow-ups logged by the office. */
  followUps?: { at: string; by: string; how: string }[];
  /** Second automatic quote follow-up sent (T-25). */
  autoFollowUp2At?: string;
  /** Status emails already sent to the customer ("Assigned", "Complete"). */
  statusMailed?: string[];
  requestedOnline?: { by: string; phone?: string; preferred?: string; at: string };
  /** Return visit for the same problem (service quality KPI). */
  callback?: boolean; copiedFrom?: number;
  invoiceOnly?: boolean; profileId?: number;
  /** Maintenance run this PM work order was generated for, "YYYY-MM" (M-084). */
  pmPeriod?: string;
  /** PM proposal: an approved quote becomes a maintenance profile instead of a work order. */
  /** Quote is approvable until this date (portal refuses after it). */
  validUntil?: string;
  /** Staff person ids following this record (notified of changes). */
  watchers?: number[];
  pmProposal?: { months: number[]; hours: number; pricePerVisit: number; procedureId?: number };
  checklists?: Checklist[];
  /** Per piece of equipment (key = equipment id): its type's tasks and readings for this visit. */
  unitChecks?: Record<string, UnitCheck>;
  roles: Role[];
  quotedTime: TimeEntry[]; time: TimeEntry[];
  quotedMaterials: MaterialEntry[]; materials: MaterialEntry[];
  quotedSellOverride?: number;
  history: HistoryItem[];
}

/** Maintenance profile → generates PM work orders in the listed months (GPP "Maint Profiles"). */
export interface MaintProfile {
  handoverKey?: string;
  id: number; name: string; contractId: number; buildingId: number;
  months: number[];            // 1–12
  hours: number;               // estimated hours per visit
  techIds: number[];           // preferred techs, first becomes Primary Tech
  equipmentIds: number[];
  description: string;
  active: boolean;
  generated: string[];         // "YYYY-MM" periods already generated
  /** Invoice-only: the visit is billed at `price`; time and materials can't be entered on its work orders. */
  invoiceOnly?: boolean; price?: number;
  procedureId?: number;        // checklist attached to generated work orders
  /** Hours per visit for each tech in techIds (same order); missing → `hours` for the first tech. GPP: primary / apprentice / additional tech + hrs. */
  techHours?: number[];
  /** PO for the generated work orders (falls back to the contract's PO default). */
  po?: string;
  /** Instructions for whoever orders the filters (shown on Filters to order and on the work order). */
  filterInstructions?: string;
  /** Day of the month generated visits are due (1–31, kept inside the month); unset = the month's last day (M-449). */
  dueDay?: number;
  /** Stamped by the server when the profile is created (M-437). */
  createdAt?: string;
}

/** Price book entry: purchase cost used to fill material lines automatically. */
export interface PriceItem {
  id: number; sku?: string; name: string; type: MaterialType; unitCost: number; vendor?: string; updatedAt: string;
  /** Equipment catalog: filters (size + type, e.g. 20x25x2 · MERV 8) and belts (code, e.g. A42). */
  category?: "filter" | "belt"; size?: string; filterType?: string;
}

/** Company notice shown on everyone's home screen. */
export interface Notice { id: number; text: string; alert: boolean; by: string; createdAt: string; until?: string;
  /** One PDF or photo (e.g. the on-call schedule), stored as a company file (T-32). */
  file?: { id: number; name: string; mime: string } }

/** Time off / stat holiday. personId 0 = whole company (stat holiday). Dates inclusive, YYYY-MM-DD. */
export type TimeOffStatus = "Requested" | "Approved" | "Rejected" | "Withdrawn";
/** Time off for a person, or a company holiday (personId 0). No status = approved (entered by the office). */
export interface TimeOff {
  id: number; personId: number; start: string; end: string; kind: "Vacation" | "Sick" | "Training" | "Stat holiday" | "Other"; note?: string;
  /** Partial days (M-221): off from this time on the first day / until this time on the last day ("HH:MM"); whole days when unset. */
  startTime?: string; endTime?: string;
  /** M-225: don't email the notice for this save (push still goes). */
  skipEmail?: boolean;
  status?: TimeOffStatus; /** Paid out in payroll on this date (M-224). */ paidDate?: string; requestedAt?: string; requestedBy?: string; decidedAt?: string; decidedBy?: string; decisionNote?: string;
}

/** Task / reminder on a record (or standalone), assigned to a staff member. */
export interface Task { id: number; text: string; assigneeId: number; due?: string; done: boolean; woId?: number; createdBy: string; createdAt: string;
  /** M-629: who created it (person id, stamped by the server); only they (or a user administrator) can delete it. */
  createdById?: number;
  /** M-630 future reminder: time on the due date ("HH:MM") and an email to the assignee then; remindedAt is stamped by the server when it goes. */
  dueTime?: string; remind?: boolean; remindedAt?: string }

/** Procedure = reusable checklist; a copy is attached to a work order and ticked off in the field. */
/**
 * Procedure: steps for a type of equipment (or any work order). A step ending in [unit] or [unit min–max] is a reading
 * the tech enters, e.g. "Measure pre-charge pressure [psi 12–15]". `aliases`: other type names it applies to ("PRV").
 */
export interface Procedure { id: number; name: string; equipmentType?: string; aliases?: string[]; steps: string[] }
/** Tasks done on one piece of equipment during a visit (copied from its type's procedure when first opened). */
export interface UnitCheck {
  procedureId: number; name: string;
  items: { text: string; done: boolean; unit?: string; min?: number; max?: number; value?: number | null; out?: boolean; by?: string; at?: string }[];
}
export interface Checklist { procedureId: number; name: string; items: { text: string; done: boolean; by?: string; at?: string; note?: string }[] }

/** Technician closes the day: time check + safety check-in. */
export interface DayDone { id: number; personId: number; date: string; at: string; hours: number; note?: string; safe: boolean }

/** Knowledge base / project wiki article. Office writes, everyone reads. */
export interface Article { id: number; title: string; body: string; tags: string[]; updatedAt: string; updatedBy: string; pinned?: boolean }

export type ProjectStatus = "Planning" | "Active" | "On hold" | "Done" | "Cancelled";
/** M-586: GPP sub-project statuses. `done` stays the source of truth for Done (older records only have it). */
export const MILESTONE_STATUSES = ["Not started", "In progress", "On hold", "Done"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];
export interface Milestone { start?: string; afterId?: number; id: number; text: string; due?: string; done?: boolean; ownerId?: number; status?: Exclude<MilestoneStatus, "Done"> }
/** A project groups work orders (phases, change orders) with an owner, a due date, milestones and a wiki page. */
export const PROJECT_ITEMS = ["Change order", "RFI", "Submittal", "Deficiency", "Daily report", "Progress claim", "Warranty"] as const;
export type ProjectItem = {
  id: number; kind: typeof PROJECT_ITEMS[number]; text: string;
  state: "Open" | "Submitted" | "Accepted" | "Declined" | "Closed";
  due?: string; ownerId?: number; amountCents?: number;
};
export interface Reservation { id:string; resource:string; start:string; end:string; hours:number; note:string }
export interface CostPlan {code:string; budget:number; committed:number; remaining:number}
/** Imported ledger totals, in cents. Keys identify the exact entries covered by those totals. */
export interface ImportedJobCost {
  labourCents: number; materialCents: number;
  time: Record<number,string>; materials: Record<number,string>;
  zeroHours: number; zeroItems: number;
}
export interface Project {
  workplan?: import("./workplan").Action[];
  desk?: import("./project-desk").Entry[];
  progressIssues?: {from:string;through:string;interval:number;created:string;dates:Record<number,string>;next:string;photos:number}[];
  trades?: import("./trades").Trade[];
  followUps?: import("./follow-ups").FollowUp[];
  importedCosts?: Record<number,ImportedJobCost>;
  allocations?:Reservation[];
  forecast?:CostPlan[];
  baseValue?:number;
  handover?:{contract:number;month:number;interval:number;hours:number;tech:number;sites:number[]};
  register?: ProjectItem[];
  id: number; name: string; status: ProjectStatus; ownerId?: number; orgId?: number;
  start?: string; due?: string; budget?: number;
  woIds: number[]; milestones: Milestone[]; wiki: string;
  /** Short description shown on the card and searched (GPP "Project Desc"). */
  description?: string;
  /** Parent project: sub-projects roll up under it. */
  parentId?: number;
  createdAt?: string;
  updatedAt: string; updatedBy: string;
}

/* ---------- Issues (deficiencies, complaints, internal problems) ---------- */
export type IssueKind = "Deficiency" | "Customer complaint" | "Warranty" | "Internal";
export type IssueSeverity = "Low" | "Medium" | "High" | "Safety";
export type IssueStatus = "Open" | "In progress" | "Resolved" | "Won't fix";
export interface Issue {
  id: number; title: string; detail?: string; kind: IssueKind; severity: IssueSeverity; status: IssueStatus;
  buildingId?: number; equipmentIds?: number[]; woId?: number; quoteId?: number; ownerId?: number; due?: string;
  reportedAt: string; reportedBy: string; reportedById?: number;
  resolvedAt?: string; resolvedBy?: string; resolution?: string;
}

/* ---------- Document templates (text blocks on quotes, invoices, field reports) ---------- */
export type DocKind = "quote" | "invoice" | "wo" | "project";
export type DocSlot = "intro" | "scope" | "exclusions" | "terms" | "closing";
export interface DocTemplate {
  id: number; name: string; doc: DocKind; slot: DocSlot; body: string;
  /** Used automatically when no template is picked on the record; the most specific match (unit, contract type) wins. */
  isDefault?: boolean; businessUnit?: string; contractType?: ContractType;
  updatedAt: string; updatedBy: string;
}

/** A saved Advanced-search query: the register, its filters (query string) and whether the whole team sees it. */
export interface SavedSearch { id: number; ownerId: number; entity: string; name: string; qs: string; shared: boolean;
  /** M-667: what the search is for, and a Ctrl+Alt+digit (1–9) that opens it. */
  description?: string; shortcut?: number }
