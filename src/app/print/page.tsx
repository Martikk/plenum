"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileDown, Printer } from "lucide-react";
import { apiEnabled, downloadPdf } from "@/lib/api";
import { useLookups, useStore } from "@/lib/store";
import { invoiceDetailParts, invoicePo, ratesFor, companyForUnit, economics, fmtDate, invoiceGst, invoiceSubtotal, invoiceTotal, round2, materialSell, money2, GST, typeCode, timeRate, timeSell, ymd, filtersText, beltsText, unitFilters } from "@/lib/logic";
import { Logo } from "@/components/shell";
import { lineDetail, maintenanceTables } from "@/lib/docmodel";
import type { WorkOrder } from "@/lib/types";
import { useCompany, useUnitCompany } from "@/components/wave7";
import { docTextFor, DocSlotText } from "@/components/doc-templates";


function Header({ title, no, date, unit }: { title: string; no: string; date: string; unit?: string }) {
  const COMPANY = useUnitCompany(unit);
  return (
    <div className="flex justify-between items-start border-b-2 border-ink pb-4 mb-6">
      <div className="flex gap-3 items-center">
        {COMPANY.logo ? <img src={COMPANY.logo} alt={`${COMPANY.name} logo`} className="h-10 max-w-40 object-contain" /> : <Logo size={40} />}
        <div aria-label="Letterhead"><div className="text-[17px] font-semibold">{COMPANY.name}</div><div className="text-[12px] text-ink-2">{COMPANY.address} · {COMPANY.phone}{COMPANY.email ? ` · ${COMPANY.email}` : ""}</div></div>
      </div>
      <div className="text-right">
        <div className="text-[24px] font-semibold tracking-tight uppercase">{title}</div>
        <div className="num text-ink-2">#{no} · {date}</div>
      </div>
    </div>
  );
}

function Parties({ w, po = w.po }: { w: WorkOrder; po?: string }) {
  const L = useLookups();
  const o = L.org(w.orgId); const b = L.building(w.buildingId); const co = w.coOrgId ? L.org(w.coOrgId) : undefined;
  return (
    <div className="grid grid-cols-2 gap-6 mb-6 text-[13px]">
      <div><div className="label mb-1">Customer</div><div className="font-medium">{o?.name}{co && <> c/o {co.name}</>}</div>
        {co?.address && <div className="text-ink-2">{co.address}</div>}{o?.accountCode && <div className="text-ink-2">Account {o.accountCode}</div>}</div>
      <div><div className="label mb-1">Site</div><div className="font-medium">{b?.name}</div><div className="text-ink-2">{b?.address}, {b?.city}</div>{po && <div className="text-ink-2">PO <span className="font-mono">{po}</span></div>}</div>
    </div>
  );
}

function Block({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="mb-5"><div className="label mb-1">{label}</div><div className="whitespace-pre-wrap">{children}</div></div>;
}

function Totals({ sub, gst = round2(sub * GST) }: { sub: number; gst?: number }) {
  return (
    <div className="flex justify-end mt-4"><table className="text-[13px] num w-64">
      <tbody>
        <tr><td className="py-1 text-ink-2">Subtotal</td><td className="text-right">{money2(sub)}</td></tr>
        <tr><td className="py-1 text-ink-2">GST {round2(GST * 100)}%</td><td className="text-right">{money2(gst)}</td></tr>
        <tr className="border-t-2 border-ink font-semibold text-[15px]"><td className="py-1.5">Total CAD</td><td className="text-right">{money2(sub + gst)}</td></tr>
      </tbody>
    </table></div>
  );
}

function Doc() {
  const q = useSearchParams();
  const doc = q.get("doc"); const id = Number(q.get("id"));
  const s = useStore(); const L = useLookups();
  const BASE = useCompany();
  // Each document's letterhead follows its contract's business unit (T-22); a statement takes ?unit= or its invoices' one unit.
  const unitOfWo = (woId?: number) => L.contract(L.wo(woId)?.contractId)?.businessUnit;
  const stUnits = doc === "statement" ? [...new Set(s.invoices.filter((i) => i.status === "Sent" && !i.paidByCard).filter((i) => { const o = L.wo(i.woId)?.orgId; const org = s.orgs.find((x) => x.id === o); return o === Number(q.get("org")) || org?.parentId === Number(q.get("org")); }).map((i) => unitOfWo(i.woId)))] : [];
  const unit = doc === "invoice" ? unitOfWo(s.invoices.find((i) => i.id === id)?.woId) : doc === "statement" ? (q.get("unit") ?? (stUnits.length === 1 ? stUnits[0] : undefined)) : unitOfWo(id);
  const COMPANY = companyForUnit(BASE, s.settings.unitProfiles, unit);

  if (doc === "invoice") {
    const inv = s.invoices.find((i) => i.id === id);
    if (!inv) return <p>Invoice not found.</p>;
    const w = L.wo(inv.woId)!;
    const dt = docTextFor(s, COMPANY, "invoice", w, invoiceSubtotal(inv));
    // The contract decides the default; "&detail=1" / "&detail=0" overrides it for this print.
    // "&detail=1" / "&detail=0" wins for this print; then the invoice's own choice (M-492); then the contract (M-413).
    const dp = invoiceDetailParts(inv, L.contract(w.contractId), q.get("detail") == null ? undefined : q.get("detail") === "1");
    const showLabour = dp.labour; const showParts = dp.parts; const detail = showLabour || showParts;
    return (
      <>
        <Header unit={unit} title={inv.credit ? "Credit note" : inv.progress ? "Progress invoice" : "Invoice"} no={String(inv.id)} date={fmtDate(inv.date)} />
        {inv.creditFor && <p className="-mt-4 mb-4 text-[13px] text-ink-2">Issued against invoice #{inv.creditFor}</p>}
        {!w.invoiceOnly && <div className="-mt-3 mb-4 print:hidden"><a className="text-[13px] text-primary underline" href={`/print?doc=invoice&id=${inv.id}&detail=${detail ? "0" : "1"}`}>{detail ? "Hide labour & material detail" : "Include labour & material detail"}</a>{L.contract(w.contractId)?.invoiceDetail && <span className="ml-2 text-[12px] text-ink-3">Detail is on for this contract.</span>}</div>}
        <Parties w={w} po={invoicePo(inv, w)} />
        <DocSlotText text={dt.intro} />
        <Block label="Work order">#{w.id} {typeCode(L.contract(w.contractId), "WO")}</Block>
        {inv.note?.trim() && <div className="mb-5 whitespace-pre-wrap" aria-label="Invoice note">{inv.note}</div>}
        {w.customerRequest?.trim() && <Block label="Your request">{w.customerRequest}</Block>}
        {w.caller?.trim() && <Block label="Caller">{w.caller}</Block>}
        {w.equipmentIds.length > 0 && <Block label="Equipment">{w.equipmentIds.map((x) => L.equip(x)).filter(Boolean).map((q) => <div key={q!.id}>{[q!.tag, q!.type, q!.location].filter(Boolean).join(" · ")}</div>)}</Block>}
        {w.workPerformed && <Block label="Work performed">{w.workPerformed}</Block>}
        <table className="w-full text-[13px] border-collapse">
          <thead><tr className="border-b border-ink text-left"><th className="py-1.5">Item</th><th>Description</th><th className="text-right">Amount</th></tr></thead>
          <tbody>{inv.lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1.5 pr-4">{l.kind}</td><td>{l.description}{lineDetail(l) && <div className="text-[12px] text-ink-3 num">{lineDetail(l)}</div>}</td><td className="text-right num">{money2(l.amount)}</td></tr>)}</tbody>
        </table>
        <Totals sub={invoiceSubtotal(inv)} gst={invoiceGst(inv)} />
        {(showLabour || showParts) && !w.invoiceOnly && (() => { const c = ratesFor(w, L.contract(w.contractId)!); return (
          <div className="mt-8">
            {showLabour && <>
            <div className="label mb-1">Detail · labour</div>
            <table className="w-full text-[12.5px] border-collapse mb-4">
              <thead><tr className="border-b border-ink text-left"><th className="py-1">Date</th><th>Technician</th><th>Type</th><th className="text-right">Hours</th><th className="text-right">Rate</th><th className="text-right">Amount</th></tr></thead>
              <tbody>{w.time.map((t) => { const p = L.person(t.personId); return <tr key={t.id} className="border-b border-line"><td className="py-1 num">{t.date ? fmtDate(t.date) : ""}</td><td>{p?.name}</td><td>{t.type}</td><td className="text-right num">{t.hours.toFixed(2)}</td><td className="text-right num">{money2(timeRate(t, p, c))}</td><td className="text-right num">{money2(timeSell(t, p, c))}</td></tr>; })}</tbody>
            </table></>}
            {showParts && w.materials.length > 0 && <><div className="label mb-1">Detail · materials</div>
            <table className="w-full text-[12.5px] border-collapse">
              <thead><tr className="border-b border-ink text-left"><th className="py-1">Item</th><th>Type</th><th className="text-right">Qty</th><th className="text-right">Amount</th></tr></thead>
              <tbody>{w.materials.map((m) => <tr key={m.id} className="border-b border-line"><td className="py-1">{m.item}</td><td>{m.type}</td><td className="text-right num">{m.qty}</td><td className="text-right num">{money2(materialSell(m, c))}</td></tr>)}</tbody>
            </table></>}
            <p className="mt-2 text-[11.5px] text-ink-3">Detail is for reference; the invoice total above is the amount due.</p>
          </div>); })()}
        {L.contract(w.contractId)?.invoiceNote && <div className="mt-6"><Block label="Note">{L.contract(w.contractId)?.invoiceNote}</Block></div>}
        <div className="mt-8"><DocSlotText text={dt.terms} label="Terms" /><DocSlotText text={dt.closing} /></div>
        <p className="mt-10 text-[12px] text-ink-2">{COMPANY.paymentTerms} {COMPANY.gstNo}. {COMPANY.footer}</p>
      </>
    );
  }

  if (doc === "statement" || doc === "quotestatement") {
    // ?contract= narrows the statement to one contract (T-38); its customer is the account.
    const ctr = Number(q.get("contract")) ? s.contracts.find((c) => c.id === Number(q.get("contract"))) : undefined;
    const org = s.orgs.find((o) => o.id === (ctr ? ctr.orgId : Number(q.get("org"))));
    if (!org) return <p>Organization not found.</p>;
    // M-428/M-430: ?ids= limits the statement to the quotes or invoices picked on the contract card.
    const picked = (q.get("ids") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
    const pick = picked.length ? new Set(picked) : null;
    if (doc === "quotestatement") return <QuoteStatement org={org} contractId={ctr?.id} unit={unit} pick={pick} />;
    const ids = new Set([org.id, ...s.orgs.filter((o) => o.parentId === org.id).map((o) => o.id)]);
    const today = new Date(); const ageOf = (d: string) => Math.floor((today.getTime() - new Date(d).getTime()) / 864e5);
    const only = q.get("unit");
    // M-491: an invoice paid by credit card is settled — it isn't owing on the statement.
    const rows = s.invoices.filter((i) => i.status === "Sent" && !i.paidByCard && (!pick || pick.has(i.id)) && ids.has(L.wo(i.woId)?.orgId ?? -1) && (!only || unitOfWo(i.woId) === only) && (!ctr || L.wo(i.woId)?.contractId === ctr.id)).sort((a, b) => a.date.localeCompare(b.date))
      .map((i) => { const w = L.wo(i.woId)!; const total = invoiceTotal(i); return { i, w, total, age: ageOf(i.date) }; });
    const buckets = [["Current (0–30)", 0, 30], ["31–60", 31, 60], ["61–90", 61, 90], ["Over 90", 91, 1e9]] as const;
    const sum = rows.reduce((a, r) => a + r.total, 0);
    return (
      <>
        <Header unit={unit} title="Statement" no={org.accountCode ?? String(org.id)} date={fmtDate(ymd(today))} />
        <div className="mb-6 text-[13px]"><div className="label mb-1">Account</div><div className="font-medium">{org.name}</div>{ctr && <div className="text-ink-2">Contract #{ctr.id} · {ctr.type}-{ctr.serviceType}</div>}{org.address && <div className="text-ink-2">{org.address}</div>}{org.email && <div className="text-ink-2">{org.email}</div>}</div>
        <table className="w-full text-[13px] border-collapse">
          <thead><tr className="border-b border-ink text-left"><th className="py-1.5">Date</th><th>Invoice</th><th>Site · work order</th><th>PO</th><th className="text-right">Days</th><th className="text-right">Amount incl. GST</th></tr></thead>
          <tbody>{rows.map(({ i, w, total, age }) => (
            <tr key={i.id} className="border-b border-line"><td className="py-1.5 num">{fmtDate(i.date)}</td><td className="num">{i.credit ? "Credit " : ""}#{i.id}</td><td>{L.building(w.buildingId)?.name} · #{w.id}</td><td className="font-mono">{w.po ?? ""}</td><td className="text-right num">{age}</td><td className="text-right num">{money2(total)}</td></tr>))}
            {!rows.length && <tr><td colSpan={6} className="py-3 text-ink-2">No outstanding invoices. Thank you.</td></tr>}
          </tbody>
        </table>
        <div className="grid grid-cols-5 gap-px bg-line border border-line mt-6 text-[13px] num">
          {buckets.map(([label, lo, hi]) => <div key={label} className="bg-surface p-2"><div className="label">{label}</div><div className="font-semibold mt-0.5">{money2(rows.filter((r) => r.age >= lo && r.age <= hi).reduce((a, r) => a + r.total, 0))}</div></div>)}
          <div className="bg-surface p-2"><div className="label">Balance due</div><div className="font-semibold mt-0.5 text-[15px]">{money2(sum)}</div></div>
        </div>
        <p className="mt-10 text-[12px] text-ink-2">Please remit within 30 days of invoice date. {COMPANY.gstNo}. Questions about this statement: {COMPANY.phone}.</p>
      </>
    );
  }

  if (doc === "building") return <BuildingReport id={id} unit={unit} />;
  if (doc === "equipment") return <EquipmentSheet id={id} />;
  if (doc === "equiplist") return <CustomerEquipmentList org={Number(q.get("org")) || undefined} building={Number(q.get("building")) || undefined} unit={unit} />;

  if (doc === "worksheet") return <Worksheet id={id} />;
  const w = L.wo(id);
  if (!w) return <p>Record not found.</p>;
  const c = L.contract(w.contractId)!;

  if (doc === "quote") {
    const e = economics(w, c, s.people, s.invoices);
    const labourHours = w.quotedTime.reduce((a, t) => a + t.hours, 0);
    const lines = [
      { d: `Labour — ${labourHours.toFixed(1)} h`, a: e.quote.labourSell },
      ...w.quotedMaterials.map((m) => ({ d: `${m.item}${m.qty > 1 ? ` × ${m.qty}` : ""}`, a: materialSell(m, c) })),
    ];
    const sub = w.quotedSellOverride ?? lines.reduce((a, l) => a + l.a, 0);
    const dt = docTextFor(s, COMPANY, "quote", w, sub);
    return (
      <>
        <Header unit={unit} title="Quote" no={`${w.id}${w.quoteRevision ? ` rev ${w.quoteRevision}` : ""}`} date={fmtDate(w.quoteSentAt ?? w.createdAt)} />
        <Parties w={w} />
        {/* M-606: GPP's quote header — contract-type quote number, urgency and who called it in. */}
        <div className="grid grid-cols-3 gap-6 -mt-3 mb-5 text-[12.5px]" aria-label="Quote details">
          <div><div className="label">Quote type</div><div className="font-mono">{typeCode(c, "QO")}</div></div>
          <div><div className="label">Urgency</div><div>{w.urgency}</div></div>
          <div><div className="label">Requested by</div><div>{w.caller || "—"}</div></div>
        </div>
        <DocSlotText text={dt.intro} />
        <Block label="Your request">{w.customerRequest}</Block>
        {w.workRecommended && <Block label="Work recommended">{w.workRecommended}</Block>}
        <DocSlotText text={dt.scope} label="Scope of work" />
        {w.equipmentIds.length > 0 && (
          <div className="mb-5"><div className="label mb-1">Equipment</div>
            <table className="w-full text-[12.5px] border-collapse" aria-label="Equipment on this quote">
              <thead><tr className="border-b border-line text-left"><th className="py-1">Tag</th><th>Type</th><th>Manufacturer</th><th>Model</th><th>Serial #</th><th>Location</th></tr></thead>
              <tbody>{w.equipmentIds.map((x) => L.equip(x)).filter((q): q is NonNullable<typeof q> => !!q).map((q) => (
                <tr key={q.id} className="border-b border-line"><td className="py-1 font-mono">{q.tag}</td><td>{q.type}</td><td>{q.manufacturer ?? ""}</td><td>{q.model ?? ""}</td><td className="font-mono">{q.serial ?? ""}</td><td>{q.location ?? ""}</td></tr>))}</tbody>
            </table></div>)}
        <table className="w-full text-[13px] border-collapse">
          <thead><tr className="border-b border-ink text-left"><th className="py-1.5">Description</th><th className="text-right">Amount</th></tr></thead>
          <tbody>{lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1.5">{l.d}</td><td className="text-right num">{money2(l.a)}</td></tr>)}</tbody>
        </table>
        <Totals sub={sub} />
        <p className="mt-6 text-[12px] text-ink-2">{w.estimate === "Estimate" ? "This is a non-binding estimate; final price is based on time and materials." : "Firm price for the scope above."} {w.validUntil ? `Valid until ${fmtDate(w.validUntil)}. ` : ""}{dt.terms ? "" : "Work outside the scope above is billed at contract rates."}</p>
        <div className="mt-4"><DocSlotText text={dt.exclusions} label="Exclusions" /><DocSlotText text={dt.terms} label="Terms" /><DocSlotText text={dt.closing} /></div>
        <div className="grid grid-cols-2 gap-10 mt-14 text-[12px]">
          <div className="border-t border-ink pt-1">Accepted by (name, signature)</div>
          <div className="border-t border-ink pt-1">Date</div>
        </div>
      </>
    );
  }

  // Field report (work order) — no prices
  const dt = docTextFor(s, COMPANY, "wo", w);
  const techs = w.roles.filter((r) => r.personId && ["Primary Tech", "Secondary Tech", "Team Leader"].includes(r.type)).map((r) => L.person(r.personId)!.name);
  return (
    <>
      {w.equipmentIds.length === 0 && <div role="note" className="mb-4 rounded px-3 py-2 text-[13px] print:hidden" style={{ background: "var(--warn-bg)", color: "var(--warn)" }}>No equipment is on this work order. Add the units worked on before sending the report to the customer.</div>}
      <Header unit={unit} title={Object.keys(w.unitChecks ?? {}).length ? "Maintenance report" : "Field report"} no={String(w.id)} date={fmtDate(new Date().toISOString())} />
      <Parties w={w} />
      <DocSlotText text={dt.intro} />
      <Block label="Request">{w.customerRequest}</Block>
      <Block label="Work performed">{w.workPerformed || "—"}</Block>
      {techs.length > 0 && <Block label="Technicians">{[...new Set(techs)].join(", ")}</Block>}
      {w.equipmentIds.length > 0 && <Block label="Equipment serviced">{w.equipmentIds.map((x) => { const q = L.equip(x)!; return `${q.tag} ${q.type}${q.location ? ` (${q.location})` : ""}`; }).join(", ")}</Block>}
      {w.time.length > 0 && (
        <Block label="Time on site">
          {w.time.map((t) => `${fmtDate(t.date)} — ${L.person(t.personId)?.name}: ${t.hours.toFixed(1)} h${t.type !== "Regular" ? ` (${t.type})` : ""}`).join("\n")}
        </Block>
      )}
      {w.materials.length > 0 && <Block label="Materials used">{w.materials.map((m) => `${m.qty} × ${m.item}`).join("\n")}</Block>}
      {maintenanceTables(s.equipment, w).map((t) => (
        <section key={t.label} aria-label={t.label} className="mb-5"><div className="label mb-1">{t.label}</div>
          <table className="w-full text-[13px] border-collapse"><thead><tr className="border-b border-ink text-left">{t.head.map((h) => <th key={h} className="py-1.5">{h}</th>)}</tr></thead>
            <tbody>{t.rows.map((r, i) => <tr key={i} className="border-b border-line">{r.map((c, j) => <td key={j} className="py-1.5 pr-2">{c}</td>)}</tr>)}</tbody></table></section>))}
      <DocSlotText text={dt.closing} />
      <div className="grid grid-cols-2 gap-10 mt-14 text-[12px] items-end">
        <div>{w.signature && <> <img src={w.signature.image} alt={`Signature of ${w.signature.name}`} className="h-16" /></>}
          <div className="border-t border-ink pt-1">Customer signature{w.signature ? ` — ${w.signature.name}, ${fmtDate(w.signature.at)}` : ""}</div></div>
        <div className="border-t border-ink pt-1">Technician{techs.length ? ` — ${[...new Set(techs)].join(", ")}` : ""}</div>
      </div>
    </>
  );
}

/** Open quotes for a customer or one contract (GPP Quote Statement, T-38). */
function QuoteStatement({ org, contractId, unit, pick }: { org: { id: number; name: string; address?: string; accountCode?: string }; contractId?: number; unit?: string; pick?: Set<number> | null }) {
  const s = useStore(); const L = useLookups();
  const ids = new Set([org.id, ...s.orgs.filter((o) => o.parentId === org.id).map((o) => o.id)]);
  const rows = s.workOrders.filter((w) => w.kind === "QO" && ids.has(w.orgId) && (!contractId || w.contractId === contractId) && (pick ? pick.has(w.id) : !["Approved", "Declined"].includes(w.quoteStatus ?? "")))
    .sort((a, b) => a.id - b.id).map((w) => { const c = L.contract(w.contractId); return { w, amt: c ? economics(w, c, s.people, s.invoices).quote.sell : 0 }; });
  const sum = rows.reduce((a, r) => a + r.amt, 0);
  return (
    <>
      <Header unit={unit} title="Quote statement" no={org.accountCode ?? String(org.id)} date={fmtDate(ymd(new Date()))} />
      <div className="mb-6 text-[13px]"><div className="label mb-1">Account</div><div className="font-medium">{org.name}</div>{contractId && <div className="text-ink-2">Contract #{contractId}</div>}{org.address && <div className="text-ink-2">{org.address}</div>}</div>
      <table className="w-full text-[13px] border-collapse">
        <thead><tr className="border-b border-ink text-left"><th className="py-1.5">Quote</th><th>Date</th><th>Site</th><th>Description</th><th>Status</th><th className="text-right">Amount</th></tr></thead>
        <tbody>{rows.map(({ w, amt }) => (
          <tr key={w.id} className="border-b border-line"><td className="py-1.5 num">#{w.id}{w.quoteRevision ? ` rev ${w.quoteRevision}` : ""}</td><td className="num">{fmtDate(w.quoteSentAt ?? w.createdAt)}</td><td>{L.building(w.buildingId)?.name}</td><td>{w.customerRequest}</td><td>{w.quoteStatus ?? "Draft"}</td><td className="text-right num">{money2(amt)}</td></tr>))}
          {!rows.length && <tr><td colSpan={6} className="py-3 text-ink-2">No open quotes.</td></tr>}</tbody>
        <tfoot><tr className="border-t border-ink font-semibold"><td colSpan={5} className="py-1.5">Total before tax</td><td className="text-right num">{money2(sum)}</td></tr></tfoot>
      </table>
    </>
  );
}

/** Customer-facing building report (GPP BldgPrint, T-37): equipment, work performed in the period and work recommended. */
function BuildingReport({ id, unit }: { id: number; unit?: string }) {
  const s = useStore(); const L = useLookups(); const q = useSearchParams();
  const b = L.building(id);
  if (!b) return <p>Building not found.</p>;
  const from = q.get("from") ?? ymd(new Date(Date.now() - 365 * 864e5));
  const wos = s.workOrders.filter((w) => w.buildingId === id && w.kind === "WO");
  const done = wos.filter((w) => w.closed || w.workPerformed).filter((w) => (w.time.map((t) => t.date ?? "").sort().pop() || w.createdAt.slice(0, 10)) >= from).sort((a, z) => z.id - a.id);
  const recommended = [...wos.filter((w) => w.workRecommended?.trim()).map((w) => ({ id: w.id, text: w.workRecommended!, kind: "From work order" })),
    ...s.workOrders.filter((w) => w.kind === "QO" && w.buildingId === id && !["Approved", "Declined"].includes(w.quoteStatus ?? "")).map((w) => ({ id: w.id, text: w.customerRequest, kind: `Quote${w.quoteStatus ? ` · ${w.quoteStatus}` : ""}` }))];
  const eq = s.equipment.filter((e) => e.buildingId === id && e.status !== "Inactive").sort((a, z) => (a.sort ?? 9999) - (z.sort ?? 9999) || a.tag.localeCompare(z.tag, undefined, { numeric: true }));
  return (
    <>
      <Header unit={unit} title="Building report" no={String(b.id)} date={fmtDate(ymd(new Date()))} />
      <div className="mb-6 text-[13px]"><div className="font-medium">{b.name}</div><div className="text-ink-2">{b.address}, {b.city}</div><div className="text-ink-2">{L.org(b.orgId)?.name}</div><div className="text-ink-3 mt-1">Work since {fmtDate(from)}</div></div>
      <h2 className="font-semibold text-[14px] mb-1">Work recommended</h2>
      {recommended.length ? <ul className="text-[13px] mb-5 list-disc pl-5">{recommended.map((r) => <li key={`${r.kind}${r.id}`}>{r.text} <span className="text-ink-3">({r.kind} #{r.id})</span></li>)}</ul> : <p className="text-[13px] text-ink-2 mb-5">Nothing outstanding.</p>}
      <h2 className="font-semibold text-[14px] mb-1">Work performed</h2>
      <table className="w-full text-[13px] border-collapse mb-5">
        <thead><tr className="border-b border-ink text-left"><th className="py-1.5">WO</th><th>Request</th><th>Work performed</th></tr></thead>
        <tbody>{done.map((w) => <tr key={w.id} className="border-b border-line align-top"><td className="py-1.5 num">#{w.id}</td><td className="pr-3">{w.customerRequest}</td><td className="whitespace-pre-line">{w.workPerformed || "—"}</td></tr>)}
          {!done.length && <tr><td colSpan={3} className="py-3 text-ink-2">No work in this period.</td></tr>}</tbody>
      </table>
      <h2 className="font-semibold text-[14px] mb-1">Equipment ({eq.length})</h2>
      <table className="w-full text-[13px] border-collapse">
        <thead><tr className="border-b border-ink text-left"><th className="py-1.5">Tag</th><th>Type</th><th>Make / model</th><th>Serial</th><th>Location</th><th>Last inspected</th></tr></thead>
        <tbody>{eq.map((e) => <tr key={e.id} className="border-b border-line"><td className="py-1.5 font-mono">{e.tag}</td><td>{e.type}</td><td>{[e.manufacturer, e.model].filter(Boolean).join(" ")}</td><td className="font-mono">{e.serial ?? ""}</td><td>{e.location ?? ""}</td><td className="num">{e.lastInspected ? fmtDate(e.lastInspected) : ""}</td></tr>)}</tbody>
      </table>
    </>
  );
}

/** M-367: customer equipment list (GPP Admin › Equipment List) — every active unit at a building, or at all buildings of an
 *  organization and its sub-organizations, with nameplate, filters and belts. */
function CustomerEquipmentList({ org, building, unit }: { org?: number; building?: number; unit?: string }) {
  const s = useStore(); const L = useLookups();
  const orgIds = org != null ? new Set([org, ...s.orgs.filter((o) => o.parentId === org).map((o) => o.id)]) : null;
  const bIds = new Set(s.buildings.filter((b) => (building != null ? b.id === building : orgIds?.has(b.orgId))).map((b) => b.id));
  const who = building != null ? L.building(building)?.name : org != null ? L.org(org)?.name : undefined;
  if (!who) return <p>Pick a building or an organization.</p>;
  const eq = s.equipment.filter((e) => bIds.has(e.buildingId) && e.status !== "Inactive")
    .sort((a, z) => (L.building(a.buildingId)?.name ?? "").localeCompare(L.building(z.buildingId)?.name ?? "") || (a.sort ?? 9999) - (z.sort ?? 9999) || a.tag.localeCompare(z.tag, undefined, { numeric: true }));
  return (
    <>
      <Header unit={unit} title="Equipment list" no={String(building ?? org)} date={fmtDate(ymd(new Date()))} />
      <div className="mb-4 text-[13px]"><div className="font-medium">{who}</div><div className="text-ink-2">{eq.length} unit{eq.length === 1 ? "" : "s"}{building == null ? ` at ${bIds.size} building${bIds.size === 1 ? "" : "s"}` : ""}</div></div>
      <table className="w-full text-[12.5px] border-collapse" aria-label="Equipment list">
        <thead><tr className="border-b border-ink text-left">{building == null && <th className="py-1.5">Building</th>}<th className="py-1.5">Tag</th><th>Type</th><th>Make / model</th><th>Serial</th><th>Location</th><th>Filters</th><th>Belts</th><th>Warranty</th></tr></thead>
        <tbody>{eq.map((e) => <tr key={e.id} className="border-b border-line align-top">{building == null && <td className="py-1.5 pr-2">{L.building(e.buildingId)?.name}</td>}<td className="py-1.5 font-mono pr-2">{e.tag}</td><td className="pr-2">{e.type}</td><td className="pr-2">{[e.manufacturer, e.model].filter(Boolean).join(" ")}</td><td className="font-mono pr-2">{e.serial}</td><td className="pr-2">{e.location}</td><td className="pr-2">{filtersText(unitFilters(e)) || e.filters}</td><td className="pr-2">{e.beltItems?.length ? beltsText(e.beltItems) : e.belts}</td><td className="whitespace-nowrap">{e.warrantyUntil?.slice(0, 10)}</td></tr>)}
          {!eq.length && <tr><td colSpan={9} className="py-3 text-ink-2">No active equipment.</td></tr>}</tbody>
      </table>
    </>
  );
}

/** Unit spec sheet (GPP EquipPrint, M-366): specifications, filters and belts, open next-visit work and recent work orders. */
/** M-605/M-721: equipment worksheet for a quote (or work order) — the units with their nameplate data and room to write
 *  condition, readings and parts on site. No units on the record: every active unit at the building. */
function Worksheet({ id }: { id: number }) {
  const s = useStore(); const L = useLookups();
  const w = L.wo(id);
  if (!w) return <p>Record not found.</p>;
  const b = L.building(w.buildingId); const c = L.contract(w.contractId);
  const units = (w.equipmentIds.length ? w.equipmentIds.map((x) => s.equipment.find((e) => e.id === x)) : s.equipment.filter((e) => e.buildingId === w.buildingId && e.status !== "Inactive"))
    .filter((e): e is NonNullable<typeof e> => !!e).sort((a, z) => (a.sort ?? 0) - (z.sort ?? 0) || a.tag.localeCompare(z.tag));
  return (
    <>
      <Header unit={c?.businessUnit} title="Equipment worksheet" no={`${w.kind === "QO" ? "Quote" : "WO"} #${w.id}`} date={fmtDate(ymd(new Date()))} />
      <Block label="Site">{b ? `${b.name}, ${b.address}${b.city ? `, ${b.city}` : ""}` : "—"}</Block>
      <Block label="Scope">{w.customerRequest || "—"}</Block>
      {units.length === 0 ? <p className="text-[13px] text-ink-3">No units recorded at this building.</p> : (
        <table className="w-full text-[12.5px] border-collapse" aria-label="Units">
          <thead><tr className="border-b border-ink text-left"><th className="py-1.5">Tag</th><th>Type</th><th>Make / model</th><th>Serial #</th><th>Refrigerant</th><th>V / ph</th><th>Filters</th><th className="w-[30%]">Condition / readings / parts</th></tr></thead>
          <tbody>{units.map((e) => (
            <tr key={e.id} className="border-b border-line align-top">
              <td className="py-2 font-mono">{e.tag}</td><td>{e.type}</td><td>{[e.manufacturer, e.model].filter(Boolean).join(" ")}</td><td className="font-mono">{e.serial}</td>
              <td>{e.refrigerant}{e.refrigerantLbs ? ` · ${e.refrigerantLbs} lb` : ""}</td><td>{[e.voltage, e.phase && `${e.phase}ph`].filter(Boolean).join(" / ")}</td>
              <td>{filtersText(unitFilters(e)) || e.filters}</td><td className="h-14" /></tr>))}
          </tbody>
        </table>)}
      <p className="mt-6 text-[12px] text-ink-2">Checked by ____________________ · Date ____________</p>
    </>
  );
}

function EquipmentSheet({ id }: { id: number }) {
  const s = useStore(); const L = useLookups();
  const e = s.equipment.find((x) => x.id === id);
  if (!e) return <p>Equipment not found.</p>;
  const b = L.building(e.buildingId);
  const unit = L.contract(s.contracts.find((k) => k.active && k.buildingIds.includes(e.buildingId))?.id)?.businessUnit;
  const spec: [string, string | number | undefined][] = [
    ["Type", e.type], ["Manufacturer", e.manufacturer], ["Model", e.model], ["Serial #", e.serial], ["Year mfg", e.mfgYear], ["Installed", e.installedYear],
    ["Location", e.location], ["Area served", e.areaServed], ["Refrigerant", e.refrigerant ? `${e.refrigerant}${e.refrigerantLbs ? ` · ${e.refrigerantLbs} lb` : ""}` : undefined],
    ["Tonnage", e.tonnage], ["Horsepower", e.hp], ["Voltage / phase", e.voltage || e.phase ? `${e.voltage ?? ""}${e.phase ? ` · ${e.phase}-phase` : ""}` : undefined],
    ["Economizer", e.economizer == null ? undefined : e.economizer ? "Yes" : "No"], ["Quantity", e.quantity], ["Customer ref #", e.customerRef], ["Warranty until", e.warrantyUntil ? fmtDate(e.warrantyUntil) : undefined],
    ["Last inspected", e.lastInspected ? fmtDate(e.lastInspected) : undefined], ["Status", e.status ?? "Active"],
  ];
  const wos = s.workOrders.filter((w) => w.kind === "WO" && !w.voided && w.equipmentIds.includes(e.id)).sort((a, z) => z.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  const pending = (e.pendingWork ?? []).filter((p) => !p.doneAt);
  return (
    <>
      <Header unit={unit} title="Equipment" no={e.tag} date={fmtDate(ymd(new Date()))} />
      <Block label="Site">{b ? `${b.name}, ${b.address}${b.city ? `, ${b.city}` : ""}` : "—"}</Block>
      <table className="w-full text-[13px] border-collapse mb-4"><tbody>
        {spec.filter(([, v]) => v != null && v !== "").map(([k, v]) => <tr key={k} className="border-b border-line"><th className="py-1 pr-4 text-left font-medium w-44">{k}</th><td>{v}</td></tr>)}
      </tbody></table>
      {(e.filters || e.belts) && <Block label="Filters and belts">{[e.filters && `Filters: ${e.filters}`, e.belts && `Belts: ${e.belts}`].filter(Boolean).join(" · ")}{e.filtersChangedAt ? ` · filters changed ${e.filtersChangedAt}` : ""}</Block>}
      {pending.length > 0 && <Block label="Work for the next visit">{pending.map((p) => p.text).join("; ")}</Block>}
      {e.notes && <Block label="Notes">{e.notes}</Block>}
      {wos.length > 0 && <>
        <div className="text-[11px] uppercase tracking-wide text-ink-2 mt-4 mb-1">Recent work</div>
        <table className="w-full text-[13px] border-collapse"><thead><tr className="border-b border-ink text-left"><th className="py-1.5">WO</th><th>Date</th><th>Work</th></tr></thead>
          <tbody>{wos.map((w) => <tr key={w.id} className="border-b border-line align-top"><td className="py-1.5 num">{w.id}</td><td className="num whitespace-nowrap pr-3">{fmtDate(w.createdAt)}</td><td>{w.workPerformed || w.customerRequest}</td></tr>)}</tbody></table>
      </>}
    </>
  );
}

/** The same PDF that is attached when the document is emailed (made on the server). */
function PdfButton() {
  const q = useSearchParams(); const [err, setErr] = useState<string | null>(null);
  const doc = q.get("doc"); const kind = doc === "wo" ? "report" : doc;
  if (!apiEnabled || !kind || !["invoice", "quote", "report", "statement", "building"].includes(kind)) return null;
  const id = Number(kind === "statement" ? q.get("org") : q.get("id"));
  const extra: Record<string, string> = {}; if (q.get("unit")) extra.unit = q.get("unit")!; if (q.get("detail")) extra.detail = q.get("detail")!; if (q.get("from")) extra.from = q.get("from")!; if (q.get("contract")) extra.contract = q.get("contract")!; if (q.get("ids")) extra.ids = q.get("ids")!;
  return <>{err && <span role="alert" className="text-[13px] self-center" style={{ color: "var(--danger)" }}>{err}</span>}
    <button className="btn" onClick={() => { setErr(null); downloadPdf(kind as "invoice", id, extra).catch((e) => setErr((e as Error).message)); }}><FileDown size={15} />Download PDF</button></>;
}

export default function Print() {
  useEffect(() => {
    // Documents are always printed in light theme
    const el = document.documentElement; const prev = el.getAttribute("data-theme");
    el.setAttribute("data-theme", "light");
    return () => { if (prev) el.setAttribute("data-theme", prev); else el.removeAttribute("data-theme"); };
  }, []);
  return (
    <div className="bg-white text-[#111] min-h-screen print:p-0 py-6">
      <div className="max-w-[800px] mx-auto px-8 py-8 bg-white print:shadow-none shadow-pop rounded-md print:rounded-none" style={{ colorScheme: "light" }}>
        <div className="flex justify-end gap-2 mb-4 print:hidden">
          <button className="btn" onClick={() => history.back()}>Back</button>
          <Suspense><PdfButton /></Suspense>
          <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} />Print / Save as PDF</button>
        </div>
        <Suspense><Doc /></Suspense>
      </div>
    </div>
  );
}
