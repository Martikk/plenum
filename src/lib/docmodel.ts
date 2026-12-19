/**
 * What goes on a customer document (invoice, quote, field report, statement), as plain data. The server turns it into
 * the PDF that is attached to the email and kept in the work order's files (T-24); it mirrors the print page.
 * Pure: no browser, no database.
 */
import { issuedAmounts, invoiceRounding, invoiceDetailParts, invoicePo, ratesFor, companyForUnit, DEFAULT_COMPANY, docTextFor, economics, fmtDate, GST, invoiceGst, invoiceSubtotal, invoiceTotal, round2, materialSell, money2, timeRate, timeSell, typeCode, orgFamily, type CalcSettings, type CompanyInfo } from "./logic";
import type { Building, Contract, DocTemplate, Equipment, Invoice, Org, Person, WorkOrder } from "./types";

export interface DocData { settings: CalcSettings; workOrders: WorkOrder[]; invoices: Invoice[]; contracts: Contract[]; buildings: Building[]; orgs: Org[]; people: Person[]; equipment: Equipment[]; docTemplates: DocTemplate[] }
export interface DocTable { label?: string; head: string[]; right: number[]; rows: string[][]; note?: string; /** column shares of the width, summing to 1 */ widths?: number[] }
export type DocBlock = { label?: string; text: string } | { table: DocTable };
export interface DocModel {
  kind: "invoice" | "quote" | "report" | "statement" | "building"; title: string; no: string; date: string; letterhead: CompanyInfo;
  parties: { label: string; lines: string[] }[]; blocks: DocBlock[]; totals?: { label: string; value: string; strong?: boolean }[];
  after: DocBlock[]; signatures?: string[]; footer?: string; woId?: number; fileName: string;
}

const tx = (label: string | undefined, text: string | undefined): DocBlock[] => (text && text.trim() ? [{ label, text }] : []);
const totals = (sub: number, gst = round2(sub * GST)) => [{ label: "Subtotal", value: money2(sub) }, { label: `GST ${round2(GST * 100)}%`, value: money2(gst) }, { label: "Total CAD", value: money2(sub + gst), strong: true }];
/** "2 × $85.00" when the line is quantity × rate; "no GST" when the line is exempt. */
export const lineDetail = (l: { qty?: number; rate?: number; noGst?: boolean }) => [l.qty != null && l.rate != null ? `${l.qty} × ${money2(l.rate)}` : "", l.noGst ? "no GST" : ""].filter(Boolean).join(" · ");
const unitOf = (d: DocData, w?: WorkOrder) => d.contracts.find((c) => c.id === w?.contractId)?.businessUnit;
const head = (d: DocData, unit?: string) => companyForUnit(d.settings.company ?? DEFAULT_COMPANY, d.settings.unitProfiles, unit);
/** Units on the work order, for the invoice (M-504). */
const eqBlock = (d: DocData, w: WorkOrder): DocBlock[] => { const eq = w.equipmentIds.map((x) => d.equipment.find((q) => q.id === x)).filter((q): q is Equipment => !!q); return eq.length ? [{ label: "Equipment", text: eq.map((q) => [q.tag, q.type, q.location].filter(Boolean).join(" · ")).join("\n") }] : []; };
const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "-");

/** Maintenance (PM) results per unit: tasks done and readings against their range (GPP Maintenance Report, M-624). */
export function maintenanceTables(equipment: Equipment[], w: WorkOrder): DocTable[] {
  const fmtV = (i: { value?: number | null; unit?: string; min?: number; max?: number; out?: boolean }) => i.value == null ? "" : `${i.value}${i.unit ? ` ${i.unit}` : ""}${i.out ? " — out of range" : ""}`;
  const range = (i: { min?: number; max?: number }) => i.min != null || i.max != null ? `${i.min ?? ""}–${i.max ?? ""}` : "";
  const units = Object.entries(w.unitChecks ?? {}).map(([eid, c]) => { const q = equipment.find((e) => e.id === Number(eid));
    return { label: `${q ? [q.tag, q.type, q.location].filter(Boolean).join(" · ") : `Unit ${eid}`} — ${c.name}`, head: ["Task / reading", "Done", "Value", "Range"], right: [], widths: [0.5, 0.1, 0.25, 0.15],
      rows: c.items.map((i) => [i.text, i.done ? "Yes" : "No", fmtV(i), range(i)]) }; });
  const lists = (w.checklists ?? []).map((c) => ({ label: `Checklist — ${c.name}`, head: ["Task", "Done", "Note"], right: [], widths: [0.55, 0.1, 0.35], rows: c.items.map((i) => [i.text, i.done ? "Yes" : "No", i.note ?? ""]) }));
  return [...units, ...lists];
}

function parties(d: DocData, w: WorkOrder, po = w.po) {
  const o = d.orgs.find((x) => x.id === w.orgId); const co = w.coOrgId ? d.orgs.find((x) => x.id === w.coOrgId) : undefined; const b = d.buildings.find((x) => x.id === w.buildingId);
  return [
    { label: "Customer", lines: [`${o?.name ?? ""}${co ? ` c/o ${co.name}` : ""}`, ...(co?.address ? [co.address] : []), ...(o?.accountCode ? [`Account ${o.accountCode}`] : [])] },
    { label: "Site", lines: [b?.name ?? "", b ? `${b.address}, ${b.city}` : "", ...(po ? [`PO ${po}`] : [])] },
  ];
}

export function invoiceDoc(d: DocData, id: number, opts: { detail?: boolean } = {}): DocModel | null {
  const inv = d.invoices.find((i) => i.id === id); const w = d.workOrders.find((x) => x.id === inv?.woId);
  if (!inv || !w) return null;
  const c = d.contracts.find((k) => k.id === w.contractId); const L = head(d, unitOf(d, w)); const sub = invoiceSubtotal(inv); const rounding = invoiceRounding(inv);
  const dt = docTextFor(d, L, "invoice", w, sub);
  const dp = invoiceDetailParts(inv, c, opts.detail); const detail = (dp.labour || dp.parts) && !w.invoiceOnly && c;
  const person = (pid?: number) => d.people.find((p) => p.id === pid);
  const title = inv.credit ? "Credit note" : inv.progress ? "Progress invoice" : "Invoice";
  return {
    kind: "invoice", title, no: String(inv.id), date: fmtDate(inv.date), letterhead: L, parties: parties(d, w, invoicePo(inv, w)), woId: w.id,
    blocks: [...(inv.creditFor ? [{ text: `Issued against invoice #${inv.creditFor}` }] : []), ...tx(undefined, dt.intro), { label: "Work order", text: `#${w.id} ${typeCode(c, "WO")}` }, ...tx(undefined, inv.note), ...tx("Your request", w.customerRequest), ...tx("Caller", w.caller), ...eqBlock(d, w), ...tx("Work performed", w.workPerformed),
      { table: { head: ["Item", "Description", "Amount"], right: [2], rows: inv.lines.map((l) => [l.kind, [l.description, lineDetail(l)].filter(Boolean).join("\n"), money2(l.amount)]).concat(rounding ? [["Rounding", "Original invoice subtotal", money2(rounding)]] : []) } }],
    totals: totals(sub, invoiceGst(inv)).map((row,i) => i === 1 && issuedAmounts(inv) ? {...row, label:"GST"} : row),
    after: [
      ...(detail ? [...(!dp.labour ? [] : [{ table: { label: "Detail · labour", head: ["Date", "Technician", "Type", "Hours", "Rate", "Amount"], right: [3, 4, 5], rows: w.time.map((t) => [t.date ? fmtDate(t.date) : "", person(t.personId)?.name ?? "", t.type, t.hours.toFixed(2), money2(timeRate(t, person(t.personId), ratesFor(w, c!))), money2(timeSell(t, person(t.personId), ratesFor(w, c!)))]) } }]),
        ...(w.materials.length && dp.parts ? [{ table: { label: "Detail · materials", head: ["Item", "Type", "Qty", "Amount"], right: [2, 3], rows: w.materials.map((m) => [m.item, m.type, String(m.qty), money2(materialSell(m, c!))]), note: "Detail is for reference; the invoice total above is the amount due." } }] : [])] : []),
      ...tx("Note", c?.invoiceNote), ...tx("Terms", dt.terms), ...tx(undefined, dt.closing)],
    footer: [L.paymentTerms, L.gstNo ? `${L.gstNo}.` : "", L.footer].filter(Boolean).join(" "),
    fileName: safe(`${title} ${inv.id}.pdf`),
  };
}

export function quoteDoc(d: DocData, woId: number): DocModel | null {
  const w = d.workOrders.find((x) => x.id === woId); const c = d.contracts.find((k) => k.id === w?.contractId);
  if (!w || !c) return null;
  const L = head(d, unitOf(d, w)); const e = economics(w, c, d.people, d.invoices);
  const hours = w.quotedTime.reduce((a, t) => a + t.hours, 0);
  const lines = [{ d: `Labour — ${hours.toFixed(1)} h`, a: e.quote.labourSell }, ...w.quotedMaterials.map((m) => ({ d: `${m.item}${m.qty > 1 ? ` × ${m.qty}` : ""}`, a: materialSell(m, c) }))];
  const sub = w.quotedSellOverride ?? lines.reduce((a, l) => a + l.a, 0);
  const dt = docTextFor(d, L, "quote", w, sub);
  const eq = w.equipmentIds.map((x) => d.equipment.find((q) => q.id === x)).filter((q): q is Equipment => !!q);
  return {
    kind: "quote", title: "Quote", no: `${w.id}${w.quoteRevision ? ` rev ${w.quoteRevision}` : ""}`, date: fmtDate(w.quoteSentAt ?? w.createdAt), letterhead: L, parties: parties(d, w), woId: w.id,
    blocks: [{ text: `Quote type ${typeCode(c, "QO")} · Urgency ${w.urgency}${w.caller ? ` · Requested by ${w.caller}` : ""}` }, ...tx(undefined, dt.intro), { label: "Your request", text: w.customerRequest }, ...tx("Work recommended", w.workRecommended), ...tx("Scope of work", dt.scope),
      // M-606: units with manufacturer, model and serial, as on GPP's quote print.
      ...(eq.length ? [{ table: { head: ["Tag", "Type", "Manufacturer", "Model", "Serial #", "Location"], right: [], rows: eq.map((q) => [q.tag, q.type, q.manufacturer ?? "", q.model ?? "", q.serial ?? "", q.location ?? ""]) } }] : []),
      { table: { head: ["Description", "Amount"], right: [1], rows: lines.map((l) => [l.d, money2(l.a)]) } }],
    totals: totals(sub),
    after: [{ text: `${w.estimate === "Estimate" ? "This is a non-binding estimate; final price is based on time and materials." : "Firm price for the scope above."} ${w.validUntil ? `Valid until ${fmtDate(w.validUntil)}. ` : ""}${dt.terms ? "" : "Work outside the scope above is billed at contract rates."}`.trim() },
      ...tx("Exclusions", dt.exclusions), ...tx("Terms", dt.terms), ...tx(undefined, dt.closing)],
    signatures: ["Accepted by (name, signature)", "Date"], fileName: safe(`Quote ${w.id}.pdf`),
  };
}

export function reportDoc(d: DocData, woId: number, today = new Date()): DocModel | null {
  const w = d.workOrders.find((x) => x.id === woId); if (!w) return null;
  const L = head(d, unitOf(d, w)); const dt = docTextFor(d, L, "wo", w);
  const name = (pid?: number) => d.people.find((p) => p.id === pid)?.name ?? "";
  const techs = [...new Set(w.roles.filter((r) => r.personId && ["Primary Tech", "Secondary Tech", "Team Leader"].includes(r.type)).map((r) => name(r.personId)))];
  const eq = w.equipmentIds.map((x) => d.equipment.find((q) => q.id === x)).filter((q): q is Equipment => !!q);
  return {
    kind: "report", title: Object.keys(w.unitChecks ?? {}).length ? "Maintenance report" : "Field report", no: String(w.id), date: fmtDate(today.toISOString()), letterhead: L, parties: parties(d, w), woId: w.id,
    blocks: [...tx(undefined, dt.intro), { label: "Request", text: w.customerRequest }, { label: "Work performed", text: w.workPerformed || "—" },
      ...(techs.length ? [{ label: "Technicians", text: techs.join(", ") }] : []),
      ...(eq.length ? [{ label: "Equipment serviced", text: eq.map((q) => `${q.tag} ${q.type}${q.location ? ` (${q.location})` : ""}`).join(", ") }] : []),
      ...(w.time.length ? [{ label: "Time on site", text: w.time.map((t) => `${fmtDate(t.date)} — ${name(t.personId)}: ${t.hours.toFixed(1)} h${t.type !== "Regular" ? ` (${t.type})` : ""}`).join("\n") }] : []),
      ...(w.materials.length ? [{ label: "Materials used", text: w.materials.map((m) => `${m.qty} × ${m.item}`).join("\n") }] : []),
      ...maintenanceTables(d.equipment, w).map((table) => ({ table }))],
    after: tx(undefined, dt.closing),
    signatures: [`Customer signature${w.signature ? ` — ${w.signature.name}, ${fmtDate(w.signature.at)}` : ""}`, `Technician${techs.length ? ` — ${techs.join(", ")}` : ""}`],
    fileName: safe(`${Object.keys(w.unitChecks ?? {}).length ? "Maintenance report" : "Field report"} ${w.id}.pdf`),
  };
}

export function statementDoc(d: DocData, orgId: number, unit?: string, today = new Date(), only: { contractId?: number; ids?: number[] } = {}): DocModel | null {
  const org = d.orgs.find((o) => o.id === orgId); if (!org) return null;
  const ids = orgFamily(d.orgs, org.id);   // M-314: every level under the account, like the on-screen statement
  const wo = (id: number) => d.workOrders.find((w) => w.id === id);
  const sent = d.invoices.filter((i) => i.status === "Sent" && !i.paidByCard && ids.has(wo(i.woId)?.orgId ?? -1)
    && (!only.contractId || wo(i.woId)?.contractId === only.contractId) && (!only.ids?.length || only.ids.includes(i.id)));
  const units = [...new Set(sent.map((i) => unitOf(d, wo(i.woId))))];
  const u = unit ?? (units.length === 1 ? units[0] : undefined);
  const rows = sent.filter((i) => !unit || unitOf(d, wo(i.woId)) === unit).sort((a, b) => a.date.localeCompare(b.date))
    .map((i) => { const w = wo(i.woId)!; const total = invoiceTotal(i); const age = Math.floor((today.getTime() - new Date(i.date).getTime()) / 864e5); return { i, w, total, age }; });
  const L = head(d, u); const ymd = today.toISOString().slice(0, 10);
  const buckets = [["Current (0–30)", 0, 30], ["31–60", 31, 60], ["61–90", 61, 90], ["Over 90", 91, 1e9]] as const;
  const sum = rows.reduce((a, r) => a + r.total, 0);
  return {
    kind: "statement", title: "Statement", no: org.accountCode ?? String(org.id), date: fmtDate(ymd), letterhead: L,
    parties: [{ label: "Account", lines: [org.name, ...(org.address ? [org.address] : []), ...(org.email ? [org.email] : [])] }],
    blocks: [{ table: { head: ["Date", "Invoice", "Site · work order", "PO", "Days", "Amount incl. GST"], right: [4, 5],
      rows: rows.length ? rows.map(({ i, w, total, age }) => [fmtDate(i.date), `${i.credit ? "Credit " : ""}#${i.id}`, `${d.buildings.find((b) => b.id === w.buildingId)?.name ?? ""} · #${w.id}`, invoicePo(i, w) ?? "", String(age), money2(total)]) : [["No outstanding invoices. Thank you.", "", "", "", "", ""]] } }],
    totals: [...buckets.map(([label, lo, hi]) => ({ label, value: money2(rows.filter((r) => r.age >= lo && r.age <= hi).reduce((a, r) => a + r.total, 0)) })), { label: "Balance due", value: money2(sum), strong: true }],
    after: [], footer: `Please remit within 30 days of invoice date. ${L.gstNo}. Questions about this statement: ${L.phone}.`,
    fileName: safe(`Statement ${org.accountCode ?? org.id} ${ymd}.pdf`),
  };
}

/** Customer building report (GPP BldgPrint, M-624): work recommended, work performed since `from`, active equipment. Mirrors the print page. */
export function buildingDoc(d: DocData, buildingId: number, from: string, unit?: string, today = new Date()): DocModel | null {
  const b = d.buildings.find((x) => x.id === buildingId); if (!b) return null;
  const wos = d.workOrders.filter((w) => w.buildingId === b.id && w.kind === "WO");
  const done = wos.filter((w) => w.closed || w.workPerformed).filter((w) => (w.time.map((t) => t.date ?? "").sort().pop() || w.createdAt.slice(0, 10)) >= from).sort((a, z) => z.id - a.id);
  const rec = [...wos.filter((w) => w.workRecommended?.trim()).map((w) => `${w.workRecommended} (From work order #${w.id})`),
    ...d.workOrders.filter((w) => w.kind === "QO" && w.buildingId === b.id && !["Approved", "Declined"].includes(w.quoteStatus ?? "")).map((w) => `${w.customerRequest} (Quote${w.quoteStatus ? ` · ${w.quoteStatus}` : ""} #${w.id})`)];
  const eq = d.equipment.filter((e) => e.buildingId === b.id && e.status !== "Inactive").sort((a, z) => (a.sort ?? 9999) - (z.sort ?? 9999) || a.tag.localeCompare(z.tag, undefined, { numeric: true }));
  const org = d.orgs.find((o) => o.id === b.orgId); const ymd = today.toISOString().slice(0, 10);
  return {
    kind: "building", title: "Building report", no: String(b.id), date: fmtDate(ymd), letterhead: head(d, unit),
    parties: [{ label: "Building", lines: [b.name, `${b.address}, ${b.city}`, org?.name ?? "", `Work since ${fmtDate(from)}`] }],
    blocks: [{ label: "Work recommended", text: rec.length ? rec.map((r) => `• ${r}`).join("\n") : "Nothing outstanding." },
      { table: { label: "Work performed", head: ["WO", "Request", "Work performed"], right: [], widths: [0.1, 0.4, 0.5], rows: done.length ? done.map((w) => [`#${w.id}`, w.customerRequest, w.workPerformed || "—"]) : [["", "No work in this period.", ""]] } },
      { table: { label: `Equipment (${eq.length})`, head: ["Tag", "Type", "Make / model", "Serial", "Location", "Last inspected"], right: [], widths: [0.1, 0.18, 0.24, 0.16, 0.18, 0.14],
        rows: eq.map((e) => [e.tag, e.type, [e.manufacturer, e.model].filter(Boolean).join(" "), e.serial ?? "", e.location ?? "", e.lastInspected ? fmtDate(e.lastInspected) : ""]) } }],
    after: [], fileName: safe(`Building report ${b.id} ${ymd}.pdf`),
  };
}
