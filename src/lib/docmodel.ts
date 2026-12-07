/**
 * What goes on a customer document (invoice, quote, field report, statement), as plain data. The server turns it into
 * the PDF that is attached to the email and kept in the work order's files (T-24); it mirrors the print page.
 * Pure: no browser, no database.
 */
import { ratesFor, companyForUnit, DEFAULT_COMPANY, docTextFor, economics, fmtDate, GST, invoiceGst, invoiceSubtotal, invoiceTotal, round2, materialSell, money2, timeRate, timeSell, typeCode, type CalcSettings, type CompanyInfo } from "./logic";
import type { Building, Contract, DocTemplate, Equipment, Invoice, Org, Person, WorkOrder } from "./types";

export interface DocData { settings: CalcSettings; workOrders: WorkOrder[]; invoices: Invoice[]; contracts: Contract[]; buildings: Building[]; orgs: Org[]; people: Person[]; equipment: Equipment[]; docTemplates: DocTemplate[] }
export interface DocTable { label?: string; head: string[]; right: number[]; rows: string[][]; note?: string }
export type DocBlock = { label?: string; text: string } | { table: DocTable };
export interface DocModel {
  kind: "invoice" | "quote" | "report" | "statement"; title: string; no: string; date: string; letterhead: CompanyInfo;
  parties: { label: string; lines: string[] }[]; blocks: DocBlock[]; totals?: { label: string; value: string; strong?: boolean }[];
  after: DocBlock[]; signatures?: string[]; footer?: string; woId?: number; fileName: string;
}

const tx = (label: string | undefined, text: string | undefined): DocBlock[] => (text && text.trim() ? [{ label, text }] : []);
const totals = (sub: number, gst = round2(sub * GST)) => [{ label: "Subtotal", value: money2(sub) }, { label: `GST ${round2(GST * 100)}%`, value: money2(gst) }, { label: "Total CAD", value: money2(sub + gst), strong: true }];
/** "2 × $85.00" when the line is quantity × rate; "no GST" when the line is exempt. */
export const lineDetail = (l: { qty?: number; rate?: number; noGst?: boolean }) => [l.qty != null && l.rate != null ? `${l.qty} × ${money2(l.rate)}` : "", l.noGst ? "no GST" : ""].filter(Boolean).join(" · ");
const unitOf = (d: DocData, w?: WorkOrder) => d.contracts.find((c) => c.id === w?.contractId)?.businessUnit;
const head = (d: DocData, unit?: string) => companyForUnit(d.settings.company ?? DEFAULT_COMPANY, d.settings.unitProfiles, unit);
const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "-");

function parties(d: DocData, w: WorkOrder) {
  const o = d.orgs.find((x) => x.id === w.orgId); const co = w.coOrgId ? d.orgs.find((x) => x.id === w.coOrgId) : undefined; const b = d.buildings.find((x) => x.id === w.buildingId);
  return [
    { label: "Customer", lines: [`${o?.name ?? ""}${co ? ` c/o ${co.name}` : ""}`, ...(co?.address ? [co.address] : []), ...(o?.accountCode ? [`Account ${o.accountCode}`] : [])] },
    { label: "Site", lines: [b?.name ?? "", b ? `${b.address}, ${b.city}` : "", ...(w.po ? [`PO ${w.po}`] : [])] },
  ];
}

export function invoiceDoc(d: DocData, id: number, opts: { detail?: boolean } = {}): DocModel | null {
  const inv = d.invoices.find((i) => i.id === id); const w = d.workOrders.find((x) => x.id === inv?.woId);
  if (!inv || !w) return null;
  const c = d.contracts.find((k) => k.id === w.contractId); const L = head(d, unitOf(d, w)); const sub = invoiceSubtotal(inv);
  const dt = docTextFor(d, L, "invoice", w, sub);
  const detail = (opts.detail ?? !!c?.invoiceDetail) && !w.invoiceOnly && c;
  const person = (pid?: number) => d.people.find((p) => p.id === pid);
  const title = inv.credit ? "Credit note" : inv.progress ? "Progress invoice" : "Invoice";
  return {
    kind: "invoice", title, no: String(inv.id), date: fmtDate(inv.date), letterhead: L, parties: parties(d, w), woId: w.id,
    blocks: [...(inv.creditFor ? [{ text: `Issued against invoice #${inv.creditFor}` }] : []), ...tx(undefined, dt.intro), { label: "Work order", text: `#${w.id} ${typeCode(c, "WO")}` }, ...tx(undefined, inv.note), ...tx("Your request", w.customerRequest), ...tx("Work performed", w.workPerformed),
      { table: { head: ["Item", "Description", "Amount"], right: [2], rows: inv.lines.map((l) => [l.kind, [l.description, lineDetail(l)].filter(Boolean).join("\n"), money2(l.amount)]) } }],
    totals: totals(sub, invoiceGst(inv)),
    after: [
      ...(detail ? [{ table: { label: "Detail · labour", head: ["Date", "Technician", "Type", "Hours", "Rate", "Amount"], right: [3, 4, 5], rows: w.time.map((t) => [t.date ? fmtDate(t.date) : "", person(t.personId)?.name ?? "", t.type, t.hours.toFixed(2), money2(timeRate(t, person(t.personId), ratesFor(w, c!))), money2(timeSell(t, person(t.personId), ratesFor(w, c!)))]) } },
        ...(w.materials.length ? [{ table: { label: "Detail · materials", head: ["Item", "Type", "Qty", "Amount"], right: [2, 3], rows: w.materials.map((m) => [m.item, m.type, String(m.qty), money2(materialSell(m, c!))]), note: "Detail is for reference; the invoice total above is the amount due." } }] : [])] : []),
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
    blocks: [...tx(undefined, dt.intro), { label: "Your request", text: w.customerRequest }, ...tx("Work recommended", w.workRecommended), ...tx("Scope of work", dt.scope),
      ...(eq.length ? [{ label: "Equipment", text: eq.map((q) => `${q.tag} ${q.type}`).join(", ") }] : []),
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
    kind: "report", title: "Field report", no: String(w.id), date: fmtDate(today.toISOString()), letterhead: L, parties: parties(d, w), woId: w.id,
    blocks: [...tx(undefined, dt.intro), { label: "Request", text: w.customerRequest }, { label: "Work performed", text: w.workPerformed || "—" },
      ...(techs.length ? [{ label: "Technicians", text: techs.join(", ") }] : []),
      ...(eq.length ? [{ label: "Equipment serviced", text: eq.map((q) => `${q.tag} ${q.type}${q.location ? ` (${q.location})` : ""}`).join(", ") }] : []),
      ...(w.time.length ? [{ label: "Time on site", text: w.time.map((t) => `${fmtDate(t.date)} — ${name(t.personId)}: ${t.hours.toFixed(1)} h${t.type !== "Regular" ? ` (${t.type})` : ""}`).join("\n") }] : []),
      ...(w.materials.length ? [{ label: "Materials used", text: w.materials.map((m) => `${m.qty} × ${m.item}`).join("\n") }] : [])],
    after: tx(undefined, dt.closing),
    signatures: [`Customer signature${w.signature ? ` — ${w.signature.name}, ${fmtDate(w.signature.at)}` : ""}`, `Technician${techs.length ? ` — ${techs.join(", ")}` : ""}`],
    fileName: safe(`Field report ${w.id}.pdf`),
  };
}

export function statementDoc(d: DocData, orgId: number, unit?: string, today = new Date()): DocModel | null {
  const org = d.orgs.find((o) => o.id === orgId); if (!org) return null;
  const ids = new Set([org.id, ...d.orgs.filter((o) => o.parentId === org.id).map((o) => o.id)]);
  const wo = (id: number) => d.workOrders.find((w) => w.id === id);
  const sent = d.invoices.filter((i) => i.status === "Sent" && ids.has(wo(i.woId)?.orgId ?? -1));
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
      rows: rows.length ? rows.map(({ i, w, total, age }) => [fmtDate(i.date), `${i.credit ? "Credit " : ""}#${i.id}`, `${d.buildings.find((b) => b.id === w.buildingId)?.name ?? ""} · #${w.id}`, w.po ?? "", String(age), money2(total)]) : [["No outstanding invoices. Thank you.", "", "", "", "", ""]] } }],
    totals: [...buckets.map(([label, lo, hi]) => ({ label, value: money2(rows.filter((r) => r.age >= lo && r.age <= hi).reduce((a, r) => a + r.total, 0)) })), { label: "Balance due", value: money2(sum), strong: true }],
    after: [], footer: `Please remit within 30 days of invoice date. ${L.gstNo}. Questions about this statement: ${L.phone}.`,
    fileName: safe(`Statement ${org.accountCode ?? org.id} ${ymd}.pdf`),
  };
}
