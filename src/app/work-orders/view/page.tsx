"use client";
import { validPlan } from "@/lib/pm-terms";
import {checkPriority} from "@/lib/contact-actions";
import {QuoteHint} from "@/components/advice";
import { StackLabels } from "@/components/stack-tables";
import { AccountIssueBanner, PreAuthNote, WOBillingFields } from "@/components/contract-parties";
import { BuildingLink } from "@/components/building-ui";
import { SiteCodes } from "@/components/site-codes";
import { useArchive } from "@/lib/archive";
import { ArchivedScope } from "@/components/archived-scope";
import {useAddMaterial} from "@/components/use-add-material";
import {PurchaseDialog} from "@/components/po-draft";
import { PoNumber } from "@/components/po-number";
import { PurchasingCell } from "@/components/purchasing-cell";
import { UnitTasks } from "@/components/unit-tasks";
import { useCan, hasPerm } from "@/lib/perms";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useState } from "react";
import clsx from "clsx";
import {
  ArrowLeft, Building2, KeyRound, MessageSquarePlus, PauseCircle, CheckCheck, Receipt, Trash2, Plus, AlertTriangle,
  Calculator, Send, ThumbsUp, FileDown, Copy, CheckCircle2, Clock, ArrowRightLeft, Check, ScrollText, Wrench, Phone, Mail, ClipboardList, Maximize2, MapPin, Bell,
} from "lucide-react";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import {
  billing, deriveStatus, verifiedProgress, economics, ratesFor, fmtDate, fmtDateTime, invoiceSubtotal, materialSell, money, money2, pct, typeCode, marginThresholdFor, PST,
  ymd, underWarranty, customerVisit, peopleAtBuilding,
} from "@/lib/logic";
import { WarrantyBadge } from "@/components/equipment-ui";
import {
  Avatar, Empty, Field, InvoiceStatusBadge, MarginMeter, QuoteStatusBadge, RoleStatusBadge, UrgencyTag, WOStatusBadge,
} from "@/components/ui";
import type { MaterialType, QuoteStatus, RoleStatus, RoleType, TimeType, WorkOrder } from "@/lib/types";
import { SCHEDULE_COLORS, SKILLS, TECH_ROLES } from "@/lib/types";
import type { Skill } from "@/lib/types";
import { roleSkills } from "@/lib/logic";
import {OfficeLinks} from "@/components/shared-office";
import { WOFiles } from "@/components/files";
import { CloseJob } from "@/components/close-job";
import { EmailButton } from "@/components/email";
import { WoAssistant } from "@/components/assistant";
import { SignaturePad } from "@/components/signature";
import { LockMark } from "@/components/period-lock";
import { SiteIssues } from "@/components/issues-ui";
import { DocTextPicker } from "@/components/doc-templates";
import { Tasks } from "@/components/tasks";
import { DeclineQuote, Milestones, ReviseQuote } from "@/components/milestones";
import { Checklists } from "@/components/checklists";
import { CROW, CRow, LayoutSwitch, RO, useLayout, type Layout } from "@/components/classic";
import { findPrice } from "@/lib/price";
import { MaterialGrid } from "@/components/actual-grid";
import { MaterialDetails, QuoteFromWO, RelinkButton, VoidButton, VoidedBanner, WoRates } from "@/components/wo-r9";
import { offerUndo } from "@/components/undo";
import { NotifyPicker } from "@/components/notify-picker";
import { Fragment } from "react";

const ROLE_STATUSES: RoleStatus[] = ["Holding", "Posted", "Assigned", "Declined", "Responding", "Incomplete", "Complete"];
const MAT_TYPES: MaterialType[] = ["Equipment", "Materials", "Parts", "Supplies", "Tools", "Subtrade", "Quote Fee", "Truck Charge", "Other", "Filters from Stock", "Refrigerant Purchased", "Refrigerant from Stock", "Truck Stock Purchased", "Truck Stock from Stock"];
const TIME_TYPES: TimeType[] = ["Regular", "OT 1.5", "OT 2.0", "Call Out 1.5", "Call Out 2.0"];

import { NoteTemplateChips, PendingWorkOnWO, WatchButton } from "@/components/wave6";
import { HandoffRole, Versions } from "@/components/wave7";
import { SiteArticles, useStaffLabel } from "@/components/wave8";
import { CardWarning, PastWork } from "@/components/wave9";
import { AlertBanner, EncryptedNote, FlagChip, PmProposal, WhatsNew, useLastSeen } from "@/components/wo-extra";
import { addEncryptedNote, apiEnabled, pull, useSync } from "@/lib/api";
import type { NoteFlag } from "@/lib/types";
const tabsModern = ["overview","roles","materials","time","invoices","files","history"] as const;
type Tab = typeof tabsModern[number];

function ProgressNote({ w }: { w: WorkOrder }) {
  const progress = verifiedProgress(w);
  if (!progress) return null;
  return <p className="mt-2 text-sm text-ink-2">
    <strong>Verified progress · {progress.status}</strong> · {fmtDate(progress.checkedAt)}
    {progress.status === "Complete" ? " · No technician listed in the original record." : " · Follow-up on hold. Check Roles before closing."}
  </p>;
}

export default function Page() {
  return <Suspense><StackLabels /><RoutedDetail /></Suspense>;
}

function RoutedDetail() {
  const params = useSearchParams();
  return <WODetail key={params.toString()} />;
}

function WODetail() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const s = useStore();
  const L = useLookups();
  const router = useRouter();
  const w = L.wo(Number(id));
  // Older closed work orders aren't loaded at sign-in: fetch this one on demand.
  const preview = useSync(state => !!state.previewAt);
  const arch = useArchive(!preview && !w && Number(id) > 0 ? { id: Number(id) } : null);
  const [tab, setTab] = useState<Tab>(tabsModern.find(key => key === params.get("tab")) ?? "overview");
  const canNote = useCan();
  const [layout, setLayout] = useLayout();
  const since = useLastSeen(w?.id ?? 0, s.persona);

  if (preview) return (
    <section className="card p-5" aria-busy="true">
      <h1 className="text-xl font-semibold">#{id} {w && L.building(w.buildingId)?.name}</h1>
      <p className="mt-2 text-sm text-ink-2">Checking the latest status, assignments and costs…</p>
    </section>
  );
  if (!w && arch.loading) return <Empty>Loading work order {id}…</Empty>;
  if (!w) return <Empty>Work order {id} not found. <Link className="text-primary" href="/work-orders">Back to list</Link></Empty>;
  const c = L.contract(w.contractId);
  const b = L.building(w.buildingId);
  const o = L.org(w.orgId);
  if (!c||!b||!o) return <section className="card p-5 max-w-3xl space-y-4">
    <Link className="text-primary" href="/my">My jobs</Link>
    <h1 className="text-xl font-semibold">#{w.id} · {w.name||w.kind}</h1>
    <p role="status">Missing linked records · {[!b&&"building",!c&&"contract",!o&&"customer"].filter(Boolean).join(", ")}. Check with dispatch before proceeding. Pricing unavailable.</p>
    <p>{[o?.name,b?.name,b?.address].filter(Boolean).join(" · ")}</p>
    <p className="whitespace-pre-wrap">{w.customerRequest}</p>
    {w.roles.map((r,i)=><p key={r.id||i}>{[r.type,L.person(r.personId)?.name,r.status,r.start&&fmtDateTime(r.start)].filter(Boolean).join(" · ")}</p>)}
    {w.kind==="WO"&&<><h2 className="font-semibold">Recorded materials</h2>{w.materials.map(m=><p key={m.id}>{m.item} · {m.qty}</p>)}<p>Recorded hours · {w.time.reduce((sum,t)=>sum+t.hours,0).toFixed(2)}</p></>}
    <button className="btn" onClick={()=>location.reload()}>Reload records</button>
  </section>;
  const e = economics(w, c, s.people, s.invoices);
  const st = deriveStatus(w);
  const isQ = w.kind === "QO";
  const invs = s.invoices.filter((i) => i.woId === w.id);

  const tabs: [Tab, string, number?][] = [
    ["overview", "Overview"], ["roles", "Roles", w.roles.length],
    ["materials", "Materials", (isQ ? w.quotedMaterials : w.materials).length + (isQ ? 0 : w.quotedMaterials.length ? 0 : 0)],
    ["time", "Time", (isQ ? w.quotedTime : w.time).length], ["invoices", "Invoices", invs.length], ["files", "Photos & files"], ["history", "History", w.history.length],
  ];

  const request = w.requestedOnline;
  const pendingVisit=!isQ&&!w.closed&&!w.voided&&!w.onHold&&hasPerm(s,"schedule.others")&&w.roles.find(r=>r.type==="Primary Tech"&&!r.quoteOnly&&r.status!=="Complete"&&(!r.personId||!r.start||r.status==="Holding"||r.status==="Declined"));
  const portalInfo = request && <section className="card p-4 mb-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
    <strong>Portal request · {request.by}</strong>
    {pendingVisit&&<Link className="btn btn-primary" href={`/dispatch?job=${w.id}&role=${pendingVisit.id}`}>Schedule visit</Link>}
    {request.phone && <a className="text-primary underline" href={`tel:${request.phone.replace(/[^+0-9]/g, "")}`}>{request.phone}</a>}
    {request.preferred && <span className="break-words min-w-0">Preferred time / access · {request.preferred}</span>}
  </section>;
  const priorityCheck=checkPriority(w)&&<div className="card p-3 mb-3" role="status" style={{borderColor:"var(--danger)"}}><strong style={{color:"var(--danger)"}}>Check priority</strong> · The request mentions “emergency”. The recorded priority is {w.urgency}. Confirm the response with dispatch.</div>
  if (layout === "classic") return <>{priorityCheck}{portalInfo}<WhatsNew w={w} since={since} me={L.person(PERSONAS[s.persona]?.personId)?.name}/><ClassicWO w={w} since={since} setLayout={setLayout} /></>;
  return (
    <div>
      <LayoutSwitch layout={layout} setLayout={setLayout} label="Work order layout" />
      <Link href={isQ ? "/quotes" : "/work-orders"} className="inline-flex items-center gap-1 text-ink-2 hover:text-ink mb-3"><ArrowLeft size={15} /> {isQ ? "Quotes" : "Work orders"}</Link>

      {priorityCheck}{portalInfo}
      <VoidedBanner w={w} />
      <AlertBanner w={w} />
      <WhatsNew w={w} since={since} me={L.person(PERSONAS[s.persona]?.personId)?.name} />
      {/* Header */}
      <div className="card p-4 mb-4">
        {/* Title on its own row; actions below it, so many buttons never squeeze the site name and address. */}
        <div className="flex flex-col gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11.5px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-sunken text-ink-2">{isQ ? "Quote" : "Work order"}</span>
              <span className="font-mono text-[12px] text-ink-3">{typeCode(c, w.kind)}</span>
              {isQ ? w.quoteStatus && <QuoteStatusBadge s={w.quoteStatus} /> : <WOStatusBadge s={st} />}
              <UrgencyTag u={w.urgency} />
              {w.onHold && <span className="text-[12px] font-medium px-2 py-0.5 rounded-full" style={{ background: "var(--warn-bg)", color: "var(--warn)" }}>On hold</span>}
              {w.billType !== "Billable" && <span className="text-[12px] text-ink-3">{w.billType}</span>}
              {w.callback && <span className="text-[12px] font-medium px-2 py-0.5 rounded-full" style={{ background: "var(--s-incomplete-bg)", color: "var(--s-incomplete)" }}>Callback</span>}
              {w.copiedFrom && <Link href={`/work-orders/view?id=${w.copiedFrom}`} className="text-[12px] text-ink-3 hover:text-primary">copy of #{w.copiedFrom}</Link>}
              {w.voided && <span className="text-[12px] font-semibold px-2 py-0.5 rounded-full" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>Voided</span>}
              {isQ && w.previousWoId && <Link href={`/work-orders/view?id=${w.previousWoId}`} className="text-[12px] text-ink-3 hover:text-primary">from WO #{w.previousWoId}</Link>}
            </div>
            <h1 className="text-[22px] font-semibold tracking-tight mt-1.5"><span className="num text-ink-3 mr-2">#{w.id}{isQ && w.quoteRevision ? <span className="text-[14px]"> rev {w.quoteRevision}</span> : null}</span><BuildingLink id={b.id} /></h1>
            <ProgressNote w={w} />
            {!isQ && <div className="mt-1"><CardWarning c={c} compact /></div>}
            <div className="mt-2 space-y-2 empty:hidden"><AccountIssueBanner c={c} />{!isQ && <PreAuthNote w={w} c={c} />}</div>
            {hasPerm(s, "office.records") && !w.voided && !s.projects.some(p => p.woIds.includes(w.id)) &&
              <Link href={`/projects?new=1&from=${w.id}`} className="inline-block mt-1 mr-2 text-[13px] font-medium text-primary hover:underline">Create project</Link>}
            {s.projects.filter((p) => p.woIds.includes(w.id)).map((p) => <Link key={p.id} href={`/projects?id=${p.id}`} className="inline-block mt-1 mr-2 text-[12.5px] px-1.5 py-0.5 rounded bg-primary-soft text-primary">Project: {p.name}</Link>)}
            <p className="text-ink-2">{b.address}, {b.city}{b.zone && b.zone !== b.city ? ` (${b.zone})` : ""} · {o.name}{w.po ? <> · PO <span className="font-mono">{w.po}</span></> : c.poRequired ? <span style={{ color: "var(--danger)" }}> · PO required</span> : null}</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Link className="btn" href={`/print?doc=${isQ ? "quote" : "wo"}&id=${w.id}`}><FileDown size={15} />{isQ ? "Quote PDF" : "Field report"}</Link>{isQ && <Link className="btn" href={`/print?doc=worksheet&id=${w.id}`}><FileDown size={15} />Worksheet</Link>}
            <QuoteFromWO w={w} />
            <EmailButton w={w} />
            {!isQ && !w.closed && canNote("invoices.edit") && <InvoiceButton w={w} />}
            <details>
              <summary className="btn cursor-pointer">More actions ▾</summary>
              <div className="flex flex-wrap gap-2 max-w-md py-2">
                {canNote("office.records") && <button className="btn" title="Copy to a new record (same site and scope, no actuals)" onClick={() => { const id = s.copyWO(w.id); router.push(`/work-orders/view?id=${id}`); }}><Copy size={15} />Copy</button>}
                <WatchButton w={w} />
                <RelinkButton w={w} />
                {canNote("office.records") && <button className="btn" onClick={() => s.toggleHold(w.id)}><PauseCircle size={15} />{w.onHold ? "Release hold" : "Hold"}</button>}
                {!isQ && canNote("schedule.others") && <button className="btn" onClick={() => s.completeAllRoles(w.id)}><CheckCheck size={15} />Complete all</button>}
                <CloseJob w={w} c={c} />
                <VoidButton w={w} />
              </div>
            </details>
          </div>
        </div>

        {/* Economics strip — estimate vs actual side by side */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-px bg-line rounded-lg overflow-hidden mt-4 border border-line">
          {[
            ["Sell", e.quote.sell, isQ ? null : e.actual.sell],
            ["Labour cost", e.quote.labourCost, isQ ? null : e.actual.labourCost],
            [`Materials cost +PST`, e.quote.matCostPst, isQ ? null : e.actual.matCostPst],
            ["Hours", e.quote.hours, isQ ? null : e.actual.hours],
          ].map(([label, q, a]) => (
            <div key={label as string} className="bg-surface p-3">
              <div className="label">{label as string}</div>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="num text-[17px] font-semibold">{a == null ? (label === "Hours" ? (q as number).toFixed(1) : money(q as number)) : label === "Hours" ? (a as number).toFixed(1) : money(a as number)}</span>
                {a != null && <span className="num text-[12px] text-ink-3">of {label === "Hours" ? (q as number).toFixed(1) : money(q as number)} quoted</span>}
                {a == null && <span className="text-[12px] text-ink-3">estimate</span>}
              </div>
            </div>
          ))}
          <div className="bg-surface p-3 col-span-2 md:col-span-1">
            <div className="label">Gross margin</div>
            <div className="mt-1.5"><MarginMeter margin={isQ ? e.quote.margin : w.billType === "Billable" ? e.actual.margin : null} type={c.type} uncertain={(isQ ? e.quote.missingCost : e.actual.missingCost) > 0} /></div>
            <div className="text-[12px] text-ink-3 mt-1">{isQ ? "expected" : `quoted ${pct(e.quote.margin)}`} · threshold {Math.round(marginThresholdFor(c.type) * 100)}%</div>
          </div>
        </div>
        {(isQ ? e.quote.missingCost : e.actual.missingCost) > 0 && (
          <div className="mt-3 flex items-center gap-2 rounded-md px-3 py-2 text-[13px] border" style={{ background: "var(--warn-bg)", color: "var(--warn)", borderColor: "var(--warn-border)" }}>
            <AlertTriangle size={15} /> {isQ ? e.quote.missingCost : e.actual.missingCost} material line(s) have no purchase cost — margin is overstated until they're filled.
            <button className="ml-auto underline font-medium" onClick={() => setTab("materials")}>Fix</button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-4 items-start">
        <div className="min-w-0">
          <div className="flex gap-1 border-b border-line mb-4 overflow-x-auto">
            {tabs.map(([k, label, n]) => (
              <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}
                className={clsx("px-3 h-10 -mb-px border-b-2 font-medium whitespace-nowrap", tab === k ? "border-primary text-primary" : "border-transparent text-ink-2 hover:text-ink")}>
                {label}{n ? <span className="ml-1.5 num text-[11.5px] text-ink-3">{n}</span> : null}
              </button>
            ))}
          </div>

          {tab === "overview" && <Overview w={w} />}
          {tab === "roles" && <Roles w={w} />}
          {tab === "materials" && <Materials w={w} />}
          {tab === "time" && <Time w={w} />}
          {tab === "invoices" && <Billing w={w} />}
          {tab === "files" && <><OfficeLinks scope={w.kind+" "+w.id}/><WOFiles woId={w.id} linkedId={w.quoteId} /></>}
          {tab === "history" && <HistoryPanel w={w} since={since} />}
        </div>

        {/* Context rail */}
        <aside className="space-y-3">
          <Tasks woId={w.id} />
          <Milestones w={w} />
          <div className="card p-4">
            <div className="flex items-center gap-2 font-semibold mb-2"><Building2 size={15} className="text-ink-3" />Site</div>
            <div className="font-medium"><BuildingLink id={b.id} /></div>
            <div className="text-ink-2">{b.address}, {b.city}</div>
            {b.lat != null && s.persona !== "tech" && <Link className="text-[12.5px] text-primary" href={`/search?e=wo&f.near=${b.id}&f.open=yes`}>Open work within 5 km</Link>}
            {b.access && <div className="mt-2 text-[13px] rounded-md p-2 bg-sunken flex gap-2"><KeyRound size={14} className="text-ink-3 mt-0.5 shrink-0" />{b.access}</div>}
            <SiteCodes b={b} />
          </div>
          <div className="card p-4">
            <div className="flex items-center gap-2 font-semibold mb-2"><ScrollText size={15} className="text-ink-3" />
              <Link href={`/contracts/view?id=${c.id}`} className="hover:text-primary">{c.type}-{c.serviceType} contract</Link></div>
            <dl className="grid grid-cols-2 gap-y-1 text-[13px]">
              <WoRates key={JSON.stringify(w.rateOverride ?? {})} w={w} c={c} />
              <dt className="text-ink-3">Material markup</dt><dd className="num text-right">{pct(c.type === "Installation" ? c.installationMarkup : c.materialMarkup)}</dd>
              <dt className="text-ink-3">Subtrade markup</dt><dd className="num text-right">{pct(c.type === "Installation" ? c.installationMarkup : c.subtradeMarkup)}</dd>
              <dt className="text-ink-3">Quote markup</dt><dd className="num text-right">{pct(c.quoteMarkup)}</dd>
            </dl>
            {c.poNote && <p className="text-[12.5px] text-ink-2 mt-2">{c.poNote}</p>}
            {c.allInclusive && <p className="text-[12.5px] mt-2" style={{ color: "var(--s-posted)" }}>All-inclusive: PM visits are non-billable.</p>}
          </div>
          {w.kind === "WO" ? <UnitTasks w={w} /> : w.equipmentIds.length > 0 && (
            <div className="card p-4">
              <div className="flex items-center gap-2 font-semibold mb-2"><Wrench size={15} className="text-ink-3" />Equipment</div>
              <ul className="space-y-1.5">{w.equipmentIds.map((id) => { const q = L.equip(id); if (!q) return <li key={id}>Equipment #{id} unavailable</li>; return (
                <li key={id} className="text-[13px]"><Link href={`/equipment?id=${id}`} className="hover:text-primary"><span className="font-mono text-ink-2 mr-1.5">{q.tag}</span>{q.type}</Link><div className="text-ink-3 text-[12px]">{[q.manufacturer, q.model, q.location].filter(Boolean).join(" · ")}</div></li>); })}</ul>
            </div>
          )}
          <div className="card p-4">
            <div className="font-semibold mb-2">Contacts</div>
            {w.roles.filter((r) => !TECH_ROLES.includes(r.type) && r.personId).map((r) => { const p = L.person(r.personId)!; return (
              <div key={r.id} className="text-[13px] mb-2 last:mb-0">
                <Link href={`/people?id=${p.id}`} className="block font-medium hover:text-primary">{p.name} <span className="text-ink-3 font-normal">· {r.type}</span></Link>
                {p.phone && <div className="text-ink-2 inline-flex items-center gap-1 mr-3"><Phone size={12} />{p.phone}</div>}
                {p.email && <div className="text-ink-2 inline-flex items-center gap-1"><Mail size={12} />{p.email}</div>}
              </div>); })}
            {w.roles.every((r) => TECH_ROLES.includes(r.type) || !r.personId) && <p className="text-ink-3 text-[13px]">No contacts on this {isQ ? "quote" : "work order"}.</p>}
            <BuildingContactsExtra w={w} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function QuoteFlow({ w }: { w: WorkOrder }) {
  const s = useStore();
  const L = useLookups();
  const me = L.person(PERSONAS[s.persona].personId)!;
  const e = economics(w, L.contract(w.contractId)!, s.people, s.invoices);
  const missing = e.quote.missingCost;
  const steps: QuoteStatus[] = ["Draft", "Pricing", "Sent", "Approved"];
  const [v, setV] = useState(w.quotedSellOverride != null ? String(w.quotedSellOverride) : "");
  const dirty=v!==String(w.quotedSellOverride??"");
  const cur = w.quoteStatus ?? "Draft";
  const idx = cur === "Declined" ? 2 : steps.indexOf(cur);
  const canSend = !!me.canSendQuotes;

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold">Quote workflow</h3>
      </div>
      <ol className="flex items-center gap-1 mb-4">
        {steps.map((st, i) => (
          <li key={st} className="flex-1 min-w-0 flex items-center gap-1" aria-current={i === idx ? "step" : undefined}>
            <span className={clsx("grid place-items-center w-6 h-6 rounded-full text-[12px] font-semibold shrink-0",
              i < idx ? "bg-primary text-primary-fg" : i === idx ? "ring-2 ring-primary text-primary bg-primary-soft" : "bg-sunken text-ink-3")}>
              {i < idx ? <Check size={13} /> : i + 1}
            </span>
            <span className={clsx("text-[12.5px] font-medium", i === idx ? "text-ink" : "text-ink-3 sr-only sm:not-sr-only")}>{{ Draft: "Tech drafts", Pricing: "Coordinator prices", Sent: "On customer portal", Approved: "Approved", Declined: "Declined" }[st]}</span>
            {i < steps.length - 1 && <span className="flex-1 h-px bg-line mx-1" />}
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-2 items-center">
        {cur === "Draft" && <>
          <button className="btn" onClick={() => s.setQuoteStatus(w.id, "Pricing")}><Calculator size={15} />Request pricing from coordinator</button>
          <button className="btn btn-primary" disabled={dirty || !canSend || missing > 0 || (!!w.pmProposal && !validPlan(w.pmProposal))} onClick={() => s.setQuoteStatus(w.id, "Sent")}><Send size={15} />Send to customer</button>
        </>}
        {cur === "Pricing" && <>
          <button className="btn btn-primary" disabled={dirty || !canSend || missing > 0 || (!!w.pmProposal && !validPlan(w.pmProposal))} onClick={() => s.setQuoteStatus(w.id, "Sent")}><Send size={15} />Mark "Date Sent" → portal</button>
          {canSend && missing > 0 && <span className="text-[12.5px]" style={{ color: "var(--warn)" }}>Fill {missing} missing cost(s) in Materials first</span>}
        </>}
        {cur === "Sent" && <>
          <button className="btn" disabled={(!!w.pmProposal && !validPlan(w.pmProposal)) || !!w.validUntil && w.validUntil < new Intl.DateTimeFormat("en-CA",{timeZone:"America/Vancouver"}).format(new Date())} onClick={() => s.setQuoteStatus(w.id, "Approved")}><ThumbsUp size={15} />Record approval (email/phone)</button>
          <DeclineQuote w={w} />
          <ReviseQuote w={w} />
          <LogFollowUp w={w} />
          <span className="text-[12.5px] text-ink-3">Sent {fmtDateTime(w.quoteSentAt)} · customer can also approve on the portal</span>
          <label className="text-[12.5px] inline-flex items-center gap-1.5" style={w.validUntil && w.validUntil < ymd(new Date()) ? { color: "var(--danger)" } : undefined}>{w.validUntil && w.validUntil < ymd(new Date()) ? "Expired" : "Valid until"}
            <input type="date" className="field !w-auto !py-0.5" value={w.validUntil ?? ""} onChange={(ev) => s.updateWO(w.id, { validUntil: ev.target.value || undefined })} /></label>
        </>}
        {cur === "Declined" && <><span className="text-[12.5px] text-ink-3">Declined{w.declineReason ? `: ${w.declineReason}` : ""}</span><ReviseQuote w={w} /></>}
        {cur === "Approved" && !w.closed && (w.pmProposal
          ? <button className="btn btn-primary" disabled={!validPlan(w.pmProposal)} onClick={() => s.proposalToProfile(w.id)}><ArrowRightLeft size={15} />Create maintenance profile</button>
          : <button className="btn btn-primary" onClick={() => s.convertQuote(w.id)}><ArrowRightLeft size={15} />Convert to work order</button>)}
        {!canSend && (cur === "Draft" || cur === "Pricing") && <span className="text-[12.5px] text-ink-3">Only senior techs and office can send quotes.</span>}
        {canSend && missing > 0 && cur === "Draft" && <span className="text-[12.5px]" style={{ color: "var(--warn)" }}>{missing} material cost(s) missing — request pricing or fill them in.</span>}
      </div>
      {!canSend&&hasPerm(s,"office.records")&&["Draft","Pricing"].includes(cur)&&<QuoteHint w={w}/>}
      {canSend && cur !== "Approved" && cur !== "Declined" && <QuotedPrice w={w} v={v} setV={setV} />}
      {w.pricingAlertAt && cur === "Pricing" && (
        <p className={clsx("mt-3 text-[12.5px]")} style={{ color: new Date(w.pricingAlertAt) < new Date() ? "var(--danger)" : "var(--text-3)" }}>
          Tech status alert fires {fmtDateTime(w.pricingAlertAt)} if pricing isn't done.
        </p>
      )}
    </div>
  );
}

/** GPP "Sell Override": a lump-sum price for the quote instead of the calculated one (print, email and portal use it). */
function QuotedPrice({ w,v,setV }: { w: WorkOrder;v:string;setV:(v:string)=>void }) {
  const s = useStore(); const L = useLookups(); const c = L.contract(w.contractId)!;
  const calc = economics({ ...w, quotedSellOverride: undefined }, c, s.people, s.invoices).quote;
  const e = economics(w, c, s.people, s.invoices).quote;

  const [err, setErr] = useState("");
  const save = () => {
    const t = v.replace(/[$,\s]/g, "");
    if (t === "") { setErr("");setV(""); if (w.quotedSellOverride != null) s.updateWO(w.id, { quotedSellOverride: undefined }); return; }
    const n = Number(t);
    if (!isFinite(n) || n < 0) { setErr("Enter an amount, e.g. 4850"); return; }
    setErr(""); const r = Math.round(n * 100) / 100; setV(String(r));
    if (r !== w.quotedSellOverride) s.updateWO(w.id, { quotedSellOverride: r });
  };
  return (
    <div className="mt-3 pt-3 border-t border-line flex flex-wrap items-end gap-3">
      {["Draft","Pricing"].includes(w.quoteStatus??"Draft")&&<QuoteHint w={w} onChoosePrice={price=>{setV(String(price));setErr("")}}/>}
      {v!==String(w.quotedSellOverride??"")&&<button type="button" className="btn btn-sm" onClick={save}>Apply price</button>}
      {v!==String(w.quotedSellOverride??"")&&<button className="btn btn-sm" onClick={()=>{setV(String(w.quotedSellOverride??""));setErr("")}}>Discard draft price</button>}
      <label className="block"><span className="label">Quoted price (override)</span>
        <input className="field mt-1 !w-36 num" inputMode="decimal" value={v} placeholder={money2(calc.sell)} aria-describedby="qp-help" aria-invalid={!!err}
          onChange={(ev) => setV(ev.target.value)} onKeyDown={(ev) => { if (ev.key === "Enter") save(); }} /></label>
      <p id="qp-help" className="text-[12.5px] text-ink-3 pb-1.5">
        Calculated {money2(calc.sell)}.{w.quotedSellOverride != null ? <> Customer sees {money2(w.quotedSellOverride)}{e.margin != null ? ` · margin ${(e.margin * 100).toFixed(0)}%` : ""}. <button className="text-primary underline" onClick={() => { setV(""); s.updateWO(w.id, { quotedSellOverride: undefined }); }}>Use calculated</button></> : " Leave empty to quote the calculated price."}
      </p>
      {err && <p role="alert" className="text-[12.5px] pb-1.5" style={{ color: "var(--danger)" }}>{err}</p>}
    </div>
  );
}

function Overview({ w }: { w: WorkOrder }) {
  const s = useStore();
  const L = useLookups();
  const c = L.contract(w.contractId)!;
  const up = (k: keyof WorkOrder) => (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => s.updateWO(w.id, { [k]: ev.target.value } as Partial<WorkOrder>);
  // Possible callback: completed work at the same site (same equipment if any) in the 30 days before this one.
  const prior = w.kind === "WO" ? s.workOrders.find((x) => x.id !== w.id && x.kind === "WO" && x.buildingId === w.buildingId
    && ["Complete", "Closed"].includes(deriveStatus(x))
    && (w.equipmentIds.length === 0 || x.equipmentIds.some((e) => w.equipmentIds.includes(e)))
    && new Date(x.createdAt) < new Date(w.createdAt) && new Date(w.createdAt).getTime() - new Date(x.createdAt).getTime() < 30 * 864e5) : undefined;
  return (
    <div className="space-y-4">
      {w.kind === "WO" && (prior || w.callback) && (
        <div className="card px-4 py-3 flex flex-wrap items-center gap-3" style={!w.callback ? { background: "var(--warn-bg)", borderColor: "var(--warn-border)" } : undefined}>
          {prior && <span className="text-[13.5px]">Possible return visit: <Link className="text-primary num" href={`/work-orders/view?id=${prior.id}`}>#{prior.id}</Link> at this site was completed {fmtDate(prior.createdAt)} ({prior.customerRequest.slice(0, 60)}{prior.customerRequest.length > 60 ? "…" : ""}).</span>}
          <label className="inline-flex items-center gap-1.5 text-[13.5px] font-medium ml-auto"><input type="checkbox" checked={!!w.callback} onChange={(e) => s.updateWO(w.id, { callback: e.target.checked })} />Callback (same problem came back)</label>
        </div>
      )}
      {w.invoiceOnly && <div className="card px-4 py-3 text-[13.5px]" style={{ background: "var(--s-posted-bg)", color: "var(--s-posted)" }}>Invoice-only PM visit: billed at the profile's fixed price. Time and materials are not entered on this work order.</div>}
      {w.kind === "QO" && <QuoteFlow key={w.id+"-"+w.quotedSellOverride} w={w} />}
      {w.kind === "QO" && <PmProposal w={w} />}
      <div className="card p-4 grid md:grid-cols-2 gap-4">
        <Field label="Customer request" className="md:col-span-2"><textarea className="field" value={w.customerRequest} onChange={up("customerRequest")} /></Field>
        {w.kind === "QO" ? (
          <Field label="Work recommended" className="md:col-span-2"><textarea className="field" value={w.workRecommended ?? ""} onChange={up("workRecommended")} /></Field>
        ) : (
          <Field label="Work performed" className="md:col-span-2" hint="Posted to the customer portal when the tech marks the role Complete."><textarea className="field" value={w.workPerformed ?? ""} onChange={up("workPerformed")} /></Field>
        )}
        {w.kind === "WO" && <ArchivedScope key={w.id} id={w.id} />}
        <Field label="Internal instructions" className="md:col-span-2"><textarea className="field" value={w.internalInstructions ?? ""} onChange={up("internalInstructions")} /></Field>
        <Field label="PO #" hint={c.poRequired ? "Required by contract" : c.poDefault ? `Default ${c.poDefault}` : undefined}>
          <input className="field font-mono" value={w.po ?? ""} onChange={up("po")} style={c.poRequired && !w.po ? { borderColor: "var(--danger)" } : undefined} />
        </Field>
        <Field label="Caller"><input className="field" value={w.caller ?? ""} onChange={up("caller")} /></Field>
        <WOBillingFields key={`${w.id}-${w.preAuth ?? ""}`} w={w} c={c} />
        <Field label="Bill type">
          <select className="field" value={w.billType} onChange={up("billType")}>
            {["Billable", "Non-Billable All-Inclusive", "Non-Billable Warranty", "Non-Billable Training", "Non-Billable Other"].map((x) => <option key={x}>{x}</option>)}
          </select>
        </Field>
        <Field label="Urgency">
          <select className="field" value={w.urgency} onChange={up("urgency")}>{!w.urgency && <option value="" disabled>Not set</option>}{["High", "Medium", "Low"].map((x) => <option key={x}>{x}</option>)}</select>
        </Field>
        <Field label="Pricing">
          <select className="field" value={w.estimate} onChange={up("estimate")}>{!w.estimate && <option value="" disabled>Not set</option>}<option>Firm Price</option><option>Estimate</option></select>
        </Field>
        <Field label="Due date"><input type="date" className="field" value={w.due ?? ""} onChange={(e) => s.updateWO(w.id, { due: e.target.value, ...(e.target.value ? {} : { dueTime: undefined }) })} /></Field>
        <Field label="Due time"><input type="time" className="field" disabled={!w.due} value={w.dueTime ?? ""} onChange={(e) => s.updateWO(w.id, { dueTime: e.target.value || undefined })} /></Field>
        <div className="md:col-span-2" aria-label="Equipment on this work order" role="group">
          <div className="label mb-1">Equipment on this job</div>
          {w.equipmentIds.length ? <div className="flex flex-wrap gap-2">{w.equipmentIds.map((id) => { const q = L.equip(id); return q && (
            <Link key={id} href={`/equipment?id=${id}`} className="inline-flex items-center gap-1.5 text-[13px] px-2 py-1 rounded border border-line hover:border-primary"><span className="font-mono text-ink-2">{q.tag}</span>{q.type}{q.location ? <span className="text-ink-3">· {q.location}</span> : null}{underWarranty(q) && <WarrantyBadge />}</Link>); })}</div>
            : <p className="text-[13px] text-ink-3">No equipment linked.</p>}
        </div>
      </div>
      <DocTextPicker w={w} />
      <SiteArticles w={w} />
      <WoAssistant w={w} />
      <SignaturePad w={w} />
      <SiteIssues w={w} />
      <PastWork buildingId={w.buildingId} equipmentIds={w.equipmentIds} exclude={w.id} />
      {w.kind === "WO" && <PendingWorkOnWO w={w} />}
      {w.kind === "WO" && <Checklists w={w} />}
    </div>
  );
}

/** M-137: the skills a tech role needs, and whether they are mandatory (only people with all of them can take it). */
function RoleSkillsEdit({ w, roleId }: { w: WorkOrder; roleId: number }) {
  const s = useStore(); const r = w.roles.find((x) => x.id === roleId)!; const list = roleSkills(r);
  const office = hasPerm(s, "office.records");
  const set = (skills: string[], req = !!r.skillRequired) => s.updateWO(w.id, { roles: w.roles.map((x) => (x.id === roleId ? { ...x, skill: undefined, skills: skills as Skill[], skillRequired: skills.length ? req : undefined } : x)) });
  if (!office) return list.length ? <div className="text-[12px] text-ink-3 font-normal whitespace-normal">{list.join(", ")}{r.skillRequired ? " · required" : ""}</div> : null;
  return (
    <details className="text-[12px] font-normal mt-0.5">
      <summary className="cursor-pointer text-ink-3 whitespace-normal">{list.length ? `${list.join(", ")}${r.skillRequired ? " · required" : ""}` : "Skills…"}</summary>
      <fieldset className="mt-1 grid gap-0.5 p-2 rounded-md border border-line bg-surface min-w-[220px]" aria-label={`Skills needed for ${r.type}`}>
        {SKILLS.map((k) => <label key={k} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={list.includes(k)} onChange={(e) => set(e.target.checked ? [...list, k] : list.filter((x) => x !== k))} />{k}</label>)}
        <label className="inline-flex items-center gap-1.5 mt-1 pt-1 border-t border-line font-medium"><input type="checkbox" disabled={!list.length} checked={!!r.skillRequired} onChange={(e) => set(list, e.target.checked)} />Mandatory</label>
      </fieldset>
    </details>
  );
}

function Roles({ w }: { w: WorkOrder }) {
  const s = useStore();
  const L = useLookups();
  const [type, setType] = useState<RoleType>("Secondary Tech");
  const [pid, setPid] = useState<number | "">("");
  const [ins, setIns] = useState("");
  const hasPrimary = w.roles.some((r) => r.type === "Primary Tech");
  const types: RoleType[] = (["Primary Tech", "Secondary Tech", "Team Leader", "Internal", "Service Coordinator", "Invoice Contact", "Key Contact", "Property Contact", "PO# Contact", "Quote Contact", "Copy To"] as RoleType[])
    .filter((t) => !(t === "Primary Tech" && hasPrimary));
  const staffish = TECH_ROLES.includes(type);
  const candidates = s.people.filter((p) => (staffish ? p.kind === "staff" : p.kind === "contact"));
  const staffLabel = useStaffLabel();
  return (
    <div className="card overflow-hidden">
      <table className="tbl tbl-stack">
        <thead><tr><th>Role</th><th>Person</th><th>Scheduled</th><th>Date confirmed</th><th>Status</th><th></th></tr></thead>
        <tbody>
          {w.roles.map((r, idx) => {
            const p = L.person(r.personId);
            const tech = TECH_ROLES.includes(r.type);
            return (
              <tr key={r.id}>
                <td className="font-medium whitespace-nowrap">{r.type}{r.quoteOnly && <div className="text-xs text-ink-3">Estimate only</div>}{tech && <RoleSkillsEdit w={w} roleId={r.id} />}</td>
                <td>{p ? <span className="inline-flex items-center gap-2"><Avatar initials={p.initials} />{p.name}</span> : <span className="text-ink-3">Unassigned</span>}
                  <RoleInstruction w={w} roleId={r.id} text={r.instruction} /></td>
                <td className="num whitespace-nowrap text-ink-2">{r.start ? <>{fmtDateTime(r.start)}<span className="text-ink-3"> – {new Date(r.end!).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false })}</span></> : tech && w.kind === "WO" && !r.quoteOnly && !w.closed && !w.onHold && !w.voided && r.status!=="Complete" && ["Primary Tech","Secondary Tech","Team Leader"].includes(r.type) && hasPerm(s,"schedule.others") ? <Link href={`/dispatch?job=${w.id}&role=${r.id}`} className="text-primary">Schedule</Link> : "—"}</td>
                <td className="whitespace-nowrap text-[12.5px]">
                  {tech && r.start ? (r.confirmedAt
                    ? <span className="inline-flex items-center gap-1" style={{ color: "var(--ok)" }}><CheckCircle2 size={13} />{fmtDateTime(r.confirmedAt)}</span>
                    : r.confirmRequestedAt
                      ? <span className="inline-flex items-center gap-1" style={{ color: "var(--warn)" }}><Clock size={13} />Asked {fmtDateTime(r.confirmRequestedAt)}{s.persona !== "tech" && <button className="ml-1 text-primary" onClick={() => s.confirmDate(w.id, r.id)}>Mark confirmed</button>}</span>
                      : hasPerm(s, "office.records") ? <button className="text-primary" onClick={() => s.requestConfirm(w.id, r.id)}>Ask to confirm</button> : <span className="text-ink-3">—</span>)
                    : <span className="text-ink-3">—</span>}
                  {tech && (() => { const cv = customerVisit(r); return cv && <div className="inline-flex items-center gap-1 mt-0.5" style={{ color: cv.kind === "confirmed" ? "var(--ok)" : "var(--danger)" }}>{cv.kind === "confirmed" ? "Customer confirmed" : `Customer asks to move${cv.note ? `: ${cv.note}` : ""}`}</div>; })()}
                </td>
                <td>
                  {tech ? (<>
                    <div className="flex items-center gap-2">
                      <RoleStatusBadge s={r.status} size="sm" />
                      <select className="field !w-auto !py-0.5 !text-[12.5px]" value={r.status} onChange={(ev) => s.setRoleStatus(w.id, r.id, ev.target.value as RoleStatus)} aria-label="Change status">
                        {ROLE_STATUSES.map((x) => <option key={x}>{x}</option>)}
                      </select>
                    </div>
                    {hasPerm(s, "office.records") && r.status !== "Complete" && <RoleAlert w={w} roleId={r.id} />}
                  </>) : <span className="text-ink-3 text-[12.5px]">Contact</span>}
                </td>
                <td className="text-right whitespace-nowrap">{r.personId && r.status !== "Complete" && <HandoffRole w={w} roleId={r.id} techOnly={tech} />}{s.persona !== "tech" && r.personId && r.status !== "Complete" && <button className="btn btn-ghost btn-sm" title="Take the person off; the role goes back to Posted" onClick={() => { s.clearAssignee(w.id, r.id); offerUndo(`${p?.name ?? "Assignee"} taken off ${r.type}`, () => s.restoreItem(w.id, "roles", r, idx)); }}>Clear</button>}<button className="btn btn-ghost btn-sm" onClick={() => { s.removeRole(w.id, r.id); offerUndo(`Removed ${r.type}${p ? ` (${p.name})` : ""}`, () => s.restoreItem(w.id, "roles", r, idx)); }} aria-label="Remove role"><Trash2 size={14} /></button></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="p-3 border-t border-line flex flex-wrap gap-2 items-end bg-sunken/40">
        <Field label="Add role"><select className="field" value={type} onChange={(e) => { setType(e.target.value as RoleType); setPid(""); }}>{types.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Person"><select className="field" value={pid} onChange={(e) => setPid(e.target.value ? Number(e.target.value) : "")}>
          <option value="">— Leave unassigned (Holding) —</option>{candidates.map((p) => <option key={p.id} value={p.id}>{staffish ? staffLabel(p) : `${p.name}${p.title ? ` · ${p.title}` : ""}`}</option>)}</select></Field>
        <Field label="Instruction" className="flex-1 min-w-48"><input className="field" maxLength={500} value={ins} onChange={(e) => setIns(e.target.value)} placeholder="What this person should do (optional)" /></Field>
        <button className="btn" onClick={() => { s.addRole(w.id, type, pid || undefined, ins); setPid(""); setIns(""); }}><Plus size={15} />Add</button>
        {hasPrimary && <span className="text-[12px] text-ink-3 pb-2">One Primary Tech per work order.</span>}
      </div>
    </div>
  );
}

/** A role's instruction, edited in place (T-30). */
function RoleInstruction({ w, roleId, text }: { w: WorkOrder; roleId: number; text?: string }) {
  const s = useStore(); const [edit, setEdit] = useState(false); const [v, setV] = useState(text ?? "");
  if (edit) return (
    <div className="mt-1 max-w-80">
      <textarea className="field !text-[12.5px] min-h-14" aria-label="Role instruction" maxLength={500} value={v} autoFocus onChange={(e) => setV(e.target.value)} />
      <div className="flex gap-2 mt-1"><button className="btn btn-sm btn-primary" onClick={() => { s.setRoleInstruction(w.id, roleId, v); setEdit(false); }}>Save</button><button className="btn btn-sm" onClick={() => { setV(text ?? ""); setEdit(false); }}>Cancel</button></div>
    </div>
  );
  return (
    <div className="text-[12px] text-ink-3 mt-1 max-w-80">{text}{!w.closed && <button className="ml-1 text-primary" onClick={() => { setV(text ?? ""); setEdit(true); }}>{text ? "Edit" : "Add instruction"}</button>}</div>
  );
}

/** GPP role alert: "alert if not <status> by <time>"; the server sends it to the coordinator (or office) and the tech. */
function RoleAlert({ w, roleId }: { w: WorkOrder; roleId: number }) {
  const s = useStore(); const L = useLookups(); const r = w.roles.find((x) => x.id === roleId)!;
  const [open, setOpen] = useState(false);
  const ra = r.remindIfNotStatus;
  const [st, setSt] = useState<RoleStatus>(ra?.status ?? "Responding");
  const [when, setWhen] = useState<"late" | "reached">(ra?.when ?? "late");
  const [by, setBy] = useState(ra?.by ? toLocalInput(ra.by) : "");
  const [to, setTo] = useState<number[]>(ra?.to ?? []); const [add, setAdd] = useState("");
  const set = (v: WorkOrder["roles"][number]["remindIfNotStatus"]) => s.updateWO(w.id, { roles: w.roles.map((x) => (x.id === roleId ? { ...x, remindIfNotStatus: v } : x)) });
  // M-628: anyone on the job or at the customer can be told — staff, and contacts of the work order's organization.
  const people = s.people.filter((p) => !p.anonymizedAt && (p.kind === "staff" || (p.orgId != null && (p.orgId === w.orgId || p.orgId === w.coOrgId))));
  const who = (id: number) => (id === 0 ? "Assignee" : L.person(id)?.name ?? `#${id}`);
  const recips = ra?.to?.length ? ` · to ${ra.to.map(who).join(", ")}` : "";
  if (!open) return (
    <div className="text-[12px] mt-1">{ra
      ? <span className="inline-flex items-center gap-1 flex-wrap" style={{ color: ra.when !== "reached" && new Date(ra.by) < new Date() ? "var(--danger)" : "var(--text-2)" }}><Bell size={12} />
          {ra.when === "reached" ? `Alert when ${ra.status}` : `Alert if not ${ra.status} by ${fmtDateTime(ra.by)}`}{recips}
          <button className="text-primary ml-1" onClick={() => setOpen(true)} aria-label={`Change alert for ${r.type}`}>Change</button>
          <button className="text-primary ml-1" onClick={() => set(undefined)} aria-label={`Remove alert for ${r.type}`}>Remove</button></span>
      : <button className="text-primary inline-flex items-center gap-1" onClick={() => setOpen(true)} aria-label={`Add alert for ${r.type}`}><Bell size={12} />Alert</button>}</div>);
  return (
    <div className="mt-1 flex flex-wrap items-end gap-1.5 text-[12px]" role="group" aria-label={`Alert for ${r.type}`}>
      <label className="block"><span className="sr-only">Alert mode</span><select className="field !w-auto !py-0.5 !text-[12px]" aria-label="Alert mode" value={when} onChange={(e) => setWhen(e.target.value as "late" | "reached")}>
        <option value="late">if not reached</option><option value="reached">when reached</option></select></label>
      <label className="block"><span className="sr-only">Status</span><select className="field !w-auto !py-0.5 !text-[12px]" aria-label="Alert status" value={st} onChange={(e) => setSt(e.target.value as RoleStatus)}>
        {(["Assigned", "Responding", "Complete"] as RoleStatus[]).map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
      {when === "late" && <label className="block"><span className="sr-only">by</span><input type="datetime-local" className="field !w-auto !py-0.5 !text-[12px]" value={by} onChange={(e) => setBy(e.target.value)} aria-label="Alert time" /></label>}
      <label className="block"><span className="sr-only">Email</span><select className="field !w-auto !py-0.5 !text-[12px]" aria-label="Add alert recipient" value={add} onChange={(e) => { const v = e.target.value; setAdd(""); if (v !== "" && !to.includes(Number(v)) && to.length < 20) setTo([...to, Number(v)]); }}>
        <option value="">{to.length ? "Add recipient…" : "Default recipients (coordinator)"}</option><option value="0">Assignee</option>
        {people.filter((p) => !to.includes(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}{p.kind !== "staff" ? " (customer)" : ""}</option>)}</select></label>
      {to.map((id) => <span key={id} className="inline-flex items-center gap-1 px-2 h-6 rounded-full bg-primary-soft text-primary">{who(id)}<button type="button" aria-label={`Don't alert ${who(id)}`} onClick={() => setTo(to.filter((x) => x !== id))}>×</button></span>)}
      <button className="btn btn-sm" disabled={when === "late" && !by} onClick={() => { set({ status: st, by: when === "late" ? new Date(by).toISOString() : "", ...(when === "reached" ? { when } : {}), ...(to.length ? { to } : {}) }); setOpen(false); }}>Set</button>
      <button className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button>
    </div>
  );
}
const toLocalInput = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

function Materials({ w }: { w: WorkOrder }) {
  const s = useStore();
  const L = useLookups();
  const c = L.contract(w.contractId)!;
  const [grid,setGrid]=useState(useSearchParams().get("grid")==="1");
  const createLine=useAddMaterial(w.id);
  const [issuePO,issue]=useState(false);
  const showQuoted = w.kind === "QO" || w.quotedMaterials.length > 0;
  const [form, setForm] = useState({ type: "Parts" as MaterialType, item: "", qty: 1, cost: "" as string, vendor: "" });
  const [open, setOpen] = useState<number | null>(null);
  const lists: [string, "quotedMaterials" | "materials"][] = w.kind === "QO" ? [["Quoted materials", "quotedMaterials"]] : [["Actual materials", "materials"], ...(showQuoted ? [["Quoted (for comparison)", "quotedMaterials"] as [string, "quotedMaterials"]] : [])];
  return (
    <div className="space-y-4">
      {createLine.error && <p role="alert">{createLine.error}</p>}
      {lists.map(([title, key]) => {
        const quoted = key === "quotedMaterials";
        const ro = w.kind === "WO" && quoted;
        const rows = w[key];
        return (
          <div key={key} className="card overflow-hidden">
            <div className="px-4 py-2 flex flex-wrap items-center border-b border-line font-semibold gap-2"><span className="mr-auto">{title}</span>{!quoted&&<PurchaseDialog w={w}/>}{!quoted&&w.invoiceOnly&&<small>Fixed-price visit · materials disabled</small>}{!quoted&&!w.invoiceOnly&&<button className="btn btn-sm" onClick={()=>setGrid(!grid)}>{grid?"Standard view":"Table / Group PO"}</button>}</div>
            {!quoted&&!w.invoiceOnly&&grid?<MaterialGrid w={w} types={MAT_TYPES}/>:<>
            <table className="tbl tbl-stack">
              <thead><tr><th>{quoted?"Type":"PO # / Type"}</th><th>Item</th>{!quoted && <th>Purchasing</th>}<th className="text-right">Qty</th><th className="text-right">Unit cost</th><th className="text-right">Cost +PST</th><th className="text-right">Sell</th><th></th></tr></thead>
              <tbody>
                {rows.map((m, idx) => {
                  const missing = m.unitCost == null || m.unitCost === 0;
                  return (
                    <Fragment key={m.id}>
                    <tr style={missing ? { background: "var(--warn-bg)" } : undefined}>
                      <td className="text-ink-2 whitespace-nowrap">{!quoted && <><PoNumber m={m}/><PurchaseDialog w={w} line={m}/><br/></>}{m.type}</td>
                      <td>{m.item}{m.vendor && <div className="text-[12px] text-ink-3">{m.vendor}</div>}
                        <div className="text-[12px] text-ink-3 flex flex-wrap gap-x-2">{m.personId && <span>{L.person(m.personId)?.name}</span>}{m.pstExempt && <span>PST exempt</span>}{m.sellPrice != null && <span>manual price</span>}{m.note && <span className="italic">“{m.note}”</span>}</div>
                        {!ro && <button className="text-[12px] text-primary" aria-expanded={open === m.id} onClick={() => setOpen(open === m.id ? null : m.id)}>{open === m.id ? "Hide details" : "Details"}</button>}</td>
                      {!quoted && <td><PurchasingCell woId={w.id} m={m} /></td>}
                      <td className="text-right num">{m.qty}</td>
                      <td className="text-right">
                        {ro ? <span className="num">{m.unitCost == null ? "—" : money2(m.unitCost)}</span> : (
                          <input type="number" min={0} step="0.01" className="field !w-28 text-right num !py-1" defaultValue={m.unitCost ?? ""} placeholder="missing"
                            onBlur={(ev) => ev.target.value !== "" && s.setMaterialCost(w.id, m.id, Number(ev.target.value), quoted)}
                            style={missing ? { borderColor: "var(--warn)" } : undefined} key={`${m.id}-${m.unitCost}`} />
                        )}
                        {!ro && missing && findPrice(s.priceBook, m.item) && (
                          <button className="block ml-auto mt-1 text-[12px] text-primary" onClick={() => s.setMaterialCost(w.id, m.id, findPrice(s.priceBook, m.item)!.unitCost, quoted)}>
                            Use price book {money2(findPrice(s.priceBook, m.item)!.unitCost)}</button>
                        )}
                      </td>
                      <td className="text-right num">{m.unitCost == null ? "—" : money2(m.unitCost * m.qty * (m.pstExempt ? 1 : 1 + PST))}</td>
                      <td className="text-right num">{money2(materialSell(m, c))}</td>
                      <td className="text-right whitespace-nowrap">{!ro && <button className="btn btn-ghost btn-sm" aria-label={`Copy ${m.item}`} title={m.status === "On hold" ? "Review hold before copying" : "Copy this line"} disabled={createLine.busy||!!w.closed||m.status === "On hold"} onClick={() => void createLine.add( { type: m.type, item: m.item, qty: m.qty, unitCost: m.unitCost, ...(m.sellPrice != null ? { sellPrice: m.sellPrice } : {}), ...(m.vendor ? { vendor: m.vendor } : {}), ...(m.vendorOrgId ? { vendorOrgId: m.vendorOrgId } : {}), ...(m.pstExempt ? { pstExempt: true } : {}), ...(m.personId ? { personId: m.personId } : {}), ...(m.note ? { note: m.note } : {}) }, quoted)}><Copy size={14} /></button>}{!ro && <button className="btn btn-ghost btn-sm" aria-label="Remove" onClick={() => { s.removeEntry(w.id, m.id, key); offerUndo(`Removed ${m.item}`, () => s.restoreItem(w.id, key, m, idx)); }}><Trash2 size={14} /></button>}</td>
                    </tr>
                    {open === m.id && !ro && <MaterialDetails w={w} m={m} list={key} cols={quoted ? 7 : 8} />}
                    </Fragment>
                  );
                })}
                {rows.length === 0 && <tr><td colSpan={quoted ? 7 : 8} className="text-center text-ink-3 py-6">{quoted||w.invoiceOnly?"No entries.":"Add a material or choose Create PO to order from a supplier. Unknown costs may stay blank."}</td></tr>}
              </tbody>
            </table>
            {!ro && !w.invoiceOnly && (
              <fieldset disabled={createLine.busy} className="p-3 border-t border-line flex flex-wrap gap-2 items-end bg-sunken/40">
                <Field label="Type"><select className="field" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as MaterialType })}>{MAT_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
                <Field label="Item" className="flex-1 min-w-48"><input className="field" list="pricebook" value={form.item} placeholder="Type or pick from price book"
                  onChange={(e) => { const hit = findPrice(s.priceBook, e.target.value); setForm(hit ? { ...form, item: hit.name, type: hit.type, cost: String(hit.unitCost), vendor: hit.vendor ?? "" } : { ...form, item: e.target.value }); }} /></Field>
                <Field label="Qty"><input type="number" className="field !w-20 num" value={form.qty} onChange={(e) => setForm({ ...form, qty: Number(e.target.value) })} /></Field>
                <Field label="Unit cost"><input type="number" className="field !w-28 num" placeholder="optional" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} /></Field>
                <Field label="Vendor"><input className="field !w-40" value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} /></Field>
                {!quoted && <label className="text-sm"><input type="checkbox" checked={issuePO} onChange={e=>issue(e.target.checked)}/> Assign PO #</label>}
                <button className="btn" disabled={createLine.busy || !form.item.trim() || !!w.closed || (form.cost!=="" && Number(form.cost)<0)} onClick={async () => { if(!quoted && issuePO && w.materials.some(m=>m.item.trim().toLowerCase()===form.item.trim().toLowerCase()) && !confirm("This item already exists on this job. Create a separate PO?"))return; if(await createLine.add( { type: form.type, item: form.item, qty: form.qty, unitCost: form.cost === "" ? null : Number(form.cost), vendor: form.vendor.trim() || undefined, ...(!quoted ? {status:"Tech to Order" as const}: {}) }, quoted, !quoted && issuePO)) {issue(false);setForm({ ...form, item: "", cost: "", vendor: "", qty:1 });} }}><Plus size={15} />{quoted?"Add":issuePO?"Add & get PO #":"Add material"}</button>
              </fieldset>
            )} </>}
          </div>
        );
      })}
      <datalist id="pricebook">{s.priceBook.map((p) => <option key={p.id} value={p.name}>{p.sku} · ${p.unitCost}</option>)}</datalist>
      <p className="text-[12.5px] text-ink-3">Highlighted rows have no purchase cost. Sell = cost × (1 + markup) from the contract{c.type === "Installation" ? " (Installation markup replaces subtrade markup)" : ""}, unless a manual price is set.</p>
    </div>
  );
}

function Time({ w }: { w: WorkOrder }) {
  const s = useStore();
  const L = useLookups();
  const quotedMode = w.kind === "QO";
  const techs = s.people.filter((p) => p.kind === "staff" && p.group !== "Office");
  const [f, setF] = useState({ personId: techs[0].id, hours: 1, type: "Auto" as TimeType | "Auto", date: ymd(new Date()), note: "" });
  const [split, setSplit] = useState<string | null>(null);
  const lists: [string, "quotedTime" | "time"][] = quotedMode ? [["Estimated time", "quotedTime"]] : [["Time entries", "time"], ...(w.quotedTime.length ? [["Quoted (estimate)", "quotedTime"] as [string, "quotedTime"]] : [])];
  return (
    <div className="space-y-4">
      {lists.map(([title, key]) => {
        const ro = !quotedMode && key === "quotedTime";
        return (
          <div key={key} className="card overflow-hidden">
            <div className="px-4 h-11 flex items-center justify-between border-b border-line"><span className="font-semibold">{title}</span>
              <span className="num text-ink-2">{w[key].reduce((a, t) => a + t.hours, 0).toFixed(1)} h</span></div>
            <table className="tbl tbl-stack">
              <thead><tr><th>Who</th><th>Date</th><th>Type</th><th className="text-right">Hours</th><th>Note</th>{key === "time" && <th>Entered by</th>}<th></th></tr></thead>
              <tbody>
                {w[key].map((t, idx) => { const p = L.person(t.personId)!; return (
                  <tr key={t.id}>
                    <td><span className="inline-flex items-center gap-2"><Avatar initials={p.initials} />{p.name}</span></td>
                    <td className="num text-ink-2">{t.date ? <>{fmtDate(t.date)} <LockMark date={t.date} /></> : <span className="text-ink-3">estimate</span>}</td>
                    <td>{t.type}</td><td className="text-right num">{t.hours.toFixed(1)}</td><td className="text-ink-2">{t.note}</td>
                    {key === "time" && <td className="text-ink-3 text-[12.5px]">{t.createdById != null ? L.person(t.createdById)?.name ?? "" : ""}</td>}
                    <td className="text-right">{!ro && <button className="btn btn-ghost btn-sm" aria-label="Remove" onClick={() => { s.removeEntry(w.id, t.id, key); offerUndo(`Removed ${t.hours} h for ${p.name}`, () => s.restoreItem(w.id, key, t, idx)); }}><Trash2 size={14} /></button>}</td>
                  </tr>); })}
                {w[key].length === 0 && <tr><td colSpan={key === "time" ? 7 : 6} className="text-center text-ink-3 py-6">No entries.</td></tr>}
              </tbody>
            </table>
            {!ro && !w.invoiceOnly && (
              <div className="p-3 border-t border-line flex flex-wrap gap-2 items-end bg-sunken/40">
                <Field label="Tech"><select className="field" value={f.personId} onChange={(e) => setF({ ...f, personId: Number(e.target.value) })}>{techs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
                {!quotedMode && <Field label="Date"><input type="date" className="field" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>}
                <Field label="Type"><select className="field" value={quotedMode && f.type === "Auto" ? "Regular" : f.type} onChange={(e) => setF({ ...f, type: e.target.value as TimeType | "Auto" })}>{!quotedMode && <option value="Auto">Auto (by day &amp; hours)</option>}{TIME_TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
                <Field label="Hours"><input type="number" step="0.25" className="field !w-20 num" value={f.hours} onChange={(e) => setF({ ...f, hours: Number(e.target.value) })} /></Field>
                <Field label="Internal note" className="flex-1 min-w-40"><input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
                <button className="btn" onClick={() => {
                  if (!quotedMode && f.type === "Auto") { const parts = s.addTimeAuto(w.id, f.personId, f.date, f.hours, f.note || undefined); setSplit(parts.map((p) => `${p.hours} h ${p.type}`).join(" + ")); setTimeout(() => setSplit(null), 4000); }
                  else s.addTime(w.id, { personId: f.personId, hours: f.hours, type: (f.type === "Auto" ? "Regular" : f.type) as TimeType, date: quotedMode ? undefined : f.date, note: f.note || undefined }, quotedMode);
                }}><Plus size={15} />Add</button>
                {split && <span role="status" className="text-[12.5px] self-center" style={{ color: "var(--ok)" }}>Added {split}</span>}
              </div>
            )}
          </div>
        );
      })}
      <p className="text-[12.5px] text-ink-3">An entry without a date is an estimate; with a date it's actual time.</p>
    </div>
  );
}

/** Header invoice action: opens the WO's draft if one is open, else builds the final invoice from time and materials. */
const OPEN_INVOICE = ["Draft", "Review Reqd", "Changes Reqd", "PO Requested", "Approved"];
function InvoiceButton({ w, small }: { w: WorkOrder; small?: boolean }) {
  const s = useStore(); const router = useRouter();
  const open = s.invoices.find((i) => i.woId === w.id && OPEN_INVOICE.includes(i.status));
  const go = () => router.push(`/invoices?open=${open ? open.id : s.createFinalInvoice(w.id)}`);
  return <button className={`btn btn-primary${small ? " btn-sm" : ""}`} onClick={go}><Receipt size={small ? 14 : 15} />{open ? `Open invoice ${open.id}` : "Create invoice"}</button>;
}

function Billing({ w }: { w: WorkOrder }) {
  const s = useStore(); const L = useLookups(); const router = useRouter();
  const c = L.contract(w.contractId)!;
  const invs = s.invoices.filter((i) => i.woId === w.id);
  const b = billing(w, c, s.people, s.invoices);
  const [pct, setPct] = useState(25);
  const [hb, setHb] = useState(c.type === "Installation" ? 10 : 0);
  const canBill = hasPerm(s, "invoices.edit") && w.kind === "WO";
  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div><div className="label">Contract value</div><div className="num text-[17px] font-semibold">{money2(b.value)}</div><div className="text-[12px] text-ink-3">{!w.estimate ? "Pricing not set" : w.estimate === "Estimate" ? "estimate: max(quoted, T&M)" : "firm price"}</div></div>
          <div><div className="label">Billed to date</div><div className="num text-[17px] font-semibold">{money2(b.gross)}</div><div className="text-[12px] text-ink-3">{(b.pct * 100).toFixed(0)}% · {b.count} progress</div></div>
          <div><div className="label">Remaining</div><div className="num text-[17px] font-semibold">{money2(b.remaining)}</div></div>
          <div><div className="label">Holdback held</div><div className="num text-[17px] font-semibold">{money2(b.outstandingHoldback)}</div>{b.released > 0 && <div className="text-[12px] text-ink-3">released {money2(b.released)}</div>}</div>
        </div>
        <div className="mt-3 h-2 rounded-full bg-sunken overflow-hidden" title={`${(b.pct * 100).toFixed(0)}% billed`}>
          <div className="h-full rounded-full" style={{ width: `${Math.min(1, b.pct) * 100}%`, background: "var(--primary)" }} />
        </div>
        {canBill && (
          <div className="mt-4 pt-4 border-t border-line flex flex-wrap items-end gap-3">
            <Field label="Progress %"><input type="number" min={1} max={100} className="field !w-24 num" value={pct} onChange={(e) => setPct(Number(e.target.value))} /></Field>
            <Field label="Holdback %"><input type="number" min={0} max={20} className="field !w-24 num" value={hb} onChange={(e) => setHb(Number(e.target.value))} /></Field>
            <button className="btn" disabled={b.remaining <= 0 || pct <= 0} onClick={() => { const id = s.createProgressInvoice(w.id, pct, hb); router.push(`/invoices?open=${id}`); }}>
              Progress invoice ({money2(Math.min(b.remaining, (b.value * pct) / 100))})</button>
            <button className="btn btn-primary" onClick={() => { const id = s.createFinalInvoice(w.id); router.push(`/invoices?open=${id}`); }}>Final invoice</button>
            <button className="btn" onClick={() => { const id = s.createActualsInvoice(w.id); router.push(`/invoices?open=${id}`); }}>Invoice from actuals</button>
            <button className="btn btn-ghost" onClick={() => { const id = s.createInvoice(w.id); router.push(`/invoices?open=${id}`); }}>Blank invoice</button>
          </div>
        )}
        {c.type === "Installation" && <p className="text-[12px] text-ink-3 mt-2">BC Builders Lien Act: 10% holdback is typical on Installation progress billing; it is released on the final invoice after the lien period.</p>}
      </div>
      <div className="card overflow-hidden">
        {invs.length === 0 ? <Empty>No invoices yet.</Empty> : (
          <table className="tbl tbl-stack"><thead><tr><th>Invoice</th><th>Date</th><th>Type</th><th className="text-right">Subtotal</th><th>Status</th></tr></thead>
            <tbody>{invs.map((i) => (
              <tr key={i.id} className="cursor-pointer" onClick={() => router.push(`/invoices?open=${i.id}`)}>
                <td className="num font-semibold text-primary">{i.id}</td><td className="num">{fmtDate(i.date)}</td>
                <td>{i.progress ? "Progress billing" : "Final"}</td><td className="text-right num">{money2(invoiceSubtotal(i))}</td><td><InvoiceStatusBadge s={i.status} size="sm" /></td>
              </tr>))}</tbody></table>
        )}
      </div>
    </div>
  );
}

/** Notes and changes on the record (with the note box), shared by the modern and the classic view. */
function HistoryPanel({ w, since }: { w: WorkOrder; since?: string | null }) {
  const s = useStore(); const canNote = useCan();
  const [note, setNote] = useState("");
  const [flag, setFlag] = useState<NoteFlag | "">("");
  const [noteErr, setNoteErr] = useState<string | null>(null);
  const [tell, setTell] = useState<number[]>([]);
  /** History type / flag filter (GPP History & Files "Type" dropdown, M-029). */
  const [kindF, setKindF] = useState("");
  const shown = w.history.filter((h) => !kindF || (kindF.startsWith("flag:") ? h.flag === kindF.slice(5) : h.kind === kindF));
  const privateNote = flag === "Private" || flag === "Encrypted";
  const add = async () => {
    const t = note.trim(); if (!t) return;
    setNoteErr(null);
    if (flag === "Encrypted") {
      try { await addEncryptedNote(w.id, t); await pull(); } catch (e) { setNoteErr((e as Error).message); return; }
    } else s.addNote(w.id, t, flag || undefined, privateNote ? undefined : tell);
    setNote(""); setFlag(""); setTell([]);
  };
  return (
            <div className="card">
              <div className="p-3 border-b border-line flex gap-2">
                <input data-note-input className="field flex-1 min-w-0" aria-label="Note" placeholder={flag === "Public" ? "Note the customer will see on the portal" : flag === "Private" ? "Private note — only people with the private-notes permission see it" : flag === "Encrypted" ? "Encrypted note — stored encrypted; you and people allowed to read private notes can open it" : "Add a note (visible to office)"} value={note} onChange={(ev) => setNote(ev.target.value)}
                  onKeyDown={(ev) => { if (ev.key === "Enter" && note.trim()) void add(); }} />
                <select className="field !w-28 shrink-0" aria-label="Note flag" value={flag} onChange={(ev) => setFlag(ev.target.value as NoteFlag | "")}>
                  <option value="">Internal</option><option value="Public">Public</option><option value="Pending">Pending</option><option value="Alert">Alert</option>{canNote("notes.private") && <option value="Private">Private</option>}{apiEnabled && <option value="Encrypted">Encrypted</option>}
                </select>
                <button className="btn shrink-0" disabled={!note.trim()} onClick={() => void add()}><MessageSquarePlus size={15} />Add</button>
              </div>
              {noteErr && <p role="alert" className="px-3 pt-2 text-[13px]" style={{ color: "var(--danger)" }}>{noteErr}</p>}
              {!privateNote && <NotifyPicker value={tell} onChange={setTell} />}
              <NoteTemplateChips onPick={(t) => setNote(t)} />
              {w.history.length > 0 && <div className="px-3 pt-2 flex items-center gap-2 text-[13px]">
                <select className="field !w-auto" aria-label="Filter history by type" value={kindF} onChange={(e) => setKindF(e.target.value)}>
                  <option value="">All types</option>
                  {(["Note", "Change", "Status", "Email Sent", "Alert", "File"] as const).filter((k) => w.history.some((h) => h.kind === k)).map((k) => <option key={k} value={k}>{k}</option>)}
                  {(["Public", "Pending", "Alert", "Private"] as const).filter((k) => w.history.some((h) => h.flag === k)).map((k) => <option key={`f${k}`} value={`flag:${k}`}>{k} notes</option>)}
                </select>
                {kindF && <span className="text-ink-3" aria-live="polite">{shown.length} of {w.history.length}</span>}
              </div>}
              <ol className="p-2">
                {shown.map((h) => (
                  <li key={h.id} className={clsx("flex gap-3 px-2 py-2.5 rounded-md", since && h.at > since && "bg-primary-soft")}>
                    <span className="mt-1.5 w-2 h-2 rounded-full shrink-0" style={{ background: h.kind === "Alert" ? "var(--danger)" : h.kind === "Status" ? "var(--primary)" : h.kind === "Note" ? "var(--s-posted)" : "var(--border-strong)" }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start gap-2 flex-wrap">{h.flag === "Encrypted" ? <EncryptedNote woId={w.id} h={h} /> : <span>{h.text}</span>}<FlagChip h={h} /></div>
                      <div className="text-[12px] text-ink-3">{h.kind} · {h.by} · {fmtDateTime(h.at)}{h.notify?.length ? <> · told {h.notify.map((id) => s.people.find((p) => p.id === id)?.name ?? `#${id}`).join(", ")}</> : null}{h.resolvedAt && <> · resolved by {h.resolvedBy} {fmtDateTime(h.resolvedAt)}</>}</div>
                    </div>
                    {(h.flag === "Pending" || h.flag === "Alert") && !h.resolvedAt && hasPerm(s, "office.records") && <button className="btn btn-sm self-start" onClick={() => s.resolveNote(w.id, h.id)}>Resolve</button>}
                  </li>
                ))}
              </ol>
              <Versions w={w} />
            </div>);
}

/* ---------------- Classic (GamePlanPro) layout ----------------
 * Same record and the same editing as the modern view, laid out the way GPP users know it: a header with the
 * WO number, a full-width tab bar (Main, Fees, Roles, Equipment, Materials, Time, Invoices, Past WOs, History & Files)
 * with "expand all", and a label-on-the-left form on Main. Chosen per person; remembered on this device. */
const tabsClassic = ["main","fees","roles","equipment","materials","time","invoices","past","history"] as const;
type CTab = typeof tabsClassic[number];
function ClassicWO({ w, since, setLayout }: { w: WorkOrder; since?: string | null; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups(); const can = useCan(); const router = useRouter();
  const initialTab=useSearchParams().get("tab"); const [tab, setTab] = useState<CTab>(initialTab === "files" ? "history" : tabsClassic.find(key => key === initialTab) ?? "main");
  const [all, setAll] = useState(false);
  const c = L.contract(w.contractId)!; const b = L.building(w.buildingId)!;
  const isQ = w.kind === "QO"; const st = deriveStatus(w);
  const invs = s.invoices.filter((i) => i.woId === w.id);
  const tabs: [CTab, string, number?][] = [["main", "Main"], ["fees", "Fees"], ["roles", "Roles", w.roles.length], ["equipment", "Equipment", w.equipmentIds.length],
    ["materials", "Materials", (isQ ? w.quotedMaterials : w.materials).length], ["time", "Time", (isQ ? w.quotedTime : w.time).length], ["invoices", "Invoices", invs.length],
    ["past", "Past WOs"], ["history", "History & Files", w.history.length]];
  const section = (k: CTab) => {
    switch (k) {
      case "main": return <ClassicMain w={w} goHistory={() => { setAll(false); setTab("history"); }} />;
      case "fees": return <ClassicFees w={w} />;
      case "roles": return <Roles w={w} />;
      case "equipment": return w.kind === "WO" ? <UnitTasks w={w} /> : <div className="card p-4 text-[13.5px]">{w.equipmentIds.length ? w.equipmentIds.map((id) => { const q = L.equip(id); return q && <div key={id}><Link className="text-primary" href={`/equipment?id=${id}`}><span className="font-mono">{q.tag}</span> {q.type}</Link></div>; }) : <span className="text-ink-3">No equipment on this quote.</span>}</div>;
      case "materials": return <Materials w={w} />;
      case "time": return <Time w={w} />;
      case "invoices": return <Billing w={w} />;
      case "past": return s.workOrders.some((x) => x.id !== w.id && x.buildingId === w.buildingId) ? <PastWork buildingId={w.buildingId} equipmentIds={w.equipmentIds} exclude={w.id} /> : <p className="text-ink-3 text-[13.5px]">No other work orders or quotes at this site.</p>;
      case "history": return <div className="space-y-4"><HistoryPanel w={w} since={since} /><><OfficeLinks scope={w.kind+" "+w.id}/><WOFiles woId={w.id} linkedId={w.quoteId} /></></div>;
    }
  };
  return (
    <div className="classic-wo">
      <LayoutSwitch layout="classic" setLayout={setLayout} label="Work order layout" />
      <Link href={isQ ? "/quotes" : "/work-orders"} className="inline-flex items-center gap-1 text-ink-2 hover:text-ink mb-3"><ArrowLeft size={15} /> {isQ ? "Quotes" : "Work orders"}</Link>
      <VoidedBanner w={w} />
      <AlertBanner w={w} />
      <div className="card p-4 flex flex-wrap items-start gap-3 mb-3">
        <div className="flex flex-col items-center shrink-0 pr-3 border-r border-line">
          <ClipboardList size={26} className="text-ink-2" aria-hidden />
          <span className="num font-semibold text-[17px] leading-none mt-1 px-2 py-0.5 rounded-full border border-line-strong bg-raised">{w.id}</span>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] font-semibold leading-tight">{c.type} {c.serviceType} • {isQ ? "Quote" : "Work Order"}</h1>
          <p className="text-ink-2 text-[16px]">[{b.address} {b.city} {b.name}]</p>
          <ProgressNote w={w} />
          <div className="flex flex-wrap items-center gap-2 mt-1">{isQ ? w.quoteStatus && <QuoteStatusBadge s={w.quoteStatus} /> : <WOStatusBadge s={st} />}<UrgencyTag u={w.urgency} />
            {w.onHold && <span className="text-[12px] font-medium px-2 py-0.5 rounded-full" style={{ background: "var(--warn-bg)", color: "var(--warn)" }}>On hold</span>}
            {hasPerm(s, "office.records") && !w.voided && !s.projects.some(p => p.woIds.includes(w.id)) &&
              <Link href={`/projects?new=1&from=${w.id}`} className="inline-block mt-1 mr-2 text-[13px] font-medium text-primary hover:underline">Create project</Link>}
            {s.projects.filter((p) => p.woIds.includes(w.id)).map((p) => <Link key={p.id} href={`/projects?id=${p.id}`} className="text-[12.5px] text-primary">Project: {p.name}</Link>)}</div>
        </div>
        <div className="flex flex-wrap gap-1.5 justify-end">
          <Link className="btn btn-sm" href={`/print?doc=${isQ ? "quote" : "wo"}&id=${w.id}`}><FileDown size={14} />{isQ ? "Quote PDF" : "Field report"}</Link>{isQ && <Link className="btn btn-sm" href={`/print?doc=worksheet&id=${w.id}`}><FileDown size={14} />Worksheet</Link>}
          <EmailButton w={w} />
          <span className="contents"><QuoteFromWO w={w} /><RelinkButton w={w} /><VoidButton w={w} /></span>{can("office.records") && <button className="btn btn-sm" onClick={() => { const id = s.copyWO(w.id); router.push(`/work-orders/view?id=${id}`); }}><Copy size={14} />Copy</button>}
          <CloseJob w={w} c={c} />
          {!isQ && !w.closed && can("invoices.edit") && <InvoiceButton w={w} small />}
        </div>
      </div>
      {/* GPP-style tab bar: equal cells across the full width, expand-all at the end */}
      <div className="flex border border-line rounded-t-md bg-sunken overflow-x-auto">
      <div className="flex flex-1" role="tablist" aria-label="Work order sections">
        {tabs.map(([k, label, n]) => (
          <button key={k} role="tab" aria-selected={!all && tab === k} onClick={() => { setAll(false); setTab(k); }}
            className={clsx("flex-1 min-w-[96px] h-9 px-2 text-[13.5px] whitespace-nowrap border-r border-line", !all && tab === k ? "bg-surface font-semibold border-t-2 border-t-ink -mb-px" : "text-ink-2 hover:bg-raised")}>
            {label}{n ? <span className="num text-[11px] text-ink-3 ml-1">{n}</span> : null}</button>))}
      </div>
        <button aria-pressed={all} title="Show every section on one page" onClick={() => setAll(!all)} className={clsx("w-14 h-9 shrink-0 grid place-items-center border-r border-line", all ? "bg-surface" : "hover:bg-raised")} aria-label="Expand all sections"><Maximize2 size={14} /></button>
        <span className="h-9 px-3 shrink-0 grid place-items-center text-[12px] text-ink-3 whitespace-nowrap" title="Changes save as you type">Saved automatically</span>
      </div>
      <div className="classic-panel border border-t-0 border-line rounded-b-md bg-surface p-4 space-y-6">
        {all ? tabs.map(([k, label]) => <section key={k} aria-label={label}><h2 className="font-semibold text-[15px] mb-2 pb-1 border-b border-line">{label}</h2>{section(k)}</section>) : section(tab)}
      </div>
    </div>
  );
}

function ClassicMain({ w, goHistory }: { w: WorkOrder; goHistory: () => void }) {
  const s = useStore(); const L = useLookups();
  const c = L.contract(w.contractId)!; const b = L.building(w.buildingId)!; const o = L.org(w.orgId);
  const up = (k: keyof WorkOrder) => (ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => s.updateWO(w.id, { [k]: ev.target.value || undefined } as Partial<WorkOrder>);
  const contacts = w.roles.filter((r) => !TECH_ROLES.includes(r.type) && r.personId).map((r) => ({ r, p: L.person(r.personId)! })).filter((x) => x.p);
  const pending = w.history.filter((h) => (h.flag === "Pending" || h.flag === "Alert") && !h.resolvedAt).length;
  const ta = "field min-h-28";
  return (
    <div className="space-y-0.5">
      <CRow label={w.kind === "QO" ? "Quote" : "Work Order"}><RO>{w.name}</RO></CRow>
      <CRow label="Status"><RO>{w.kind === "QO" ? `${w.quoteStatus ?? "Draft"}${w.quoteRevision ? ` · rev ${w.quoteRevision}` : ""}` : deriveStatus(w)}{w.closed ? ` · closed${w.milestones?.closed ? ` ${fmtDate(w.milestones.closed.at)}${w.milestones.closed.by ? ` by ${w.milestones.closed.by}` : ""}` : ""}` : ""}</RO></CRow>
      <CRow label="Milestones" wide><div className="py-1.5"><Milestones w={w} classic /></div></CRow>
      <CRow label="Caller"><input className="field" aria-label="Caller" value={w.caller ?? ""} onChange={up("caller")} /></CRow>
      <CRow label="Previous WO"><div className="flex items-center gap-2"><input className="field num" inputMode="numeric" aria-label="Previous WO" value={w.previousWoId ?? ""} onChange={(e) => s.updateWO(w.id, { previousWoId: Number(e.target.value) || undefined })} />{w.previousWoId ? <Link className="text-primary text-[13px] whitespace-nowrap" href={`/work-orders/view?id=${w.previousWoId}`}>Open</Link> : null}</div></CRow>
      <CRow label="PO #"><input className="field font-mono" aria-label="PO #" value={w.po ?? ""} onChange={up("po")} style={c.poRequired && !w.po ? { borderColor: "var(--danger)" } : undefined} placeholder={c.poRequired ? "Required by contract" : ""} /></CRow>
      <CRow label="Organization" href={o ? `/orgs?id=${o.id}` : undefined} wide><RO>{o?.name ?? "—"}</RO></CRow>
      <CRow label="c/o / Pre-auth"><div className="grid grid-cols-2 gap-2"><WOBillingFields key={`${w.id}-${w.preAuth ?? ""}`} w={w} c={c} classic /></div></CRow>
      <CRow label="Building Address" href={`/buildings?id=${b.id}#b${b.id}`} wide>
        <div className="flex items-center gap-2"><div className="flex-1 min-w-0"><RO>{b.address}, {b.city} · {b.name}</RO></div>
          <a className="btn btn-sm shrink-0" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.lat != null ? `${b.lat},${b.lng}` : `${b.address}, ${b.city}, BC`)}`}><MapPin size={13} />View on Map</a></div></CRow>
      <CRow label="Zone" wide><RO>{b.zone ?? "—"}</RO></CRow>
      <CRow label="Contract" href={`/contracts/view?id=${c.id}`} wide><RO>{typeCode(c, w.kind)} · {c.type}-{c.serviceType} · {o?.name} [{c.id}]</RO></CRow>
      <CRow label="Building Access" wide>
        <details className="rounded-md bg-sunken p-2"><summary className="cursor-pointer font-medium text-[13.5px]">Show Info</summary>
          <p className="mt-2 text-[13.5px]">{b.access || "No access notes."}{b.keysRequired ? " · Keys required" : ""}</p><SiteCodes b={b} /></details></CRow>
      <CRow label="Building Contacts" wide>
        {contacts.length ? <ul className="list-disc pl-5 text-[13.5px] pt-1.5 space-y-0.5">{contacts.map(({ r, p }) => (
          <li key={r.id}>{r.type}, <Link className="text-primary" href={`/people?id=${p.id}`}>{p.name}</Link>{p.phone && <>, <a className="text-primary" href={`tel:${p.phone}`}>{p.phone}</a></>}{p.email && <>, <a className="text-primary" href={`mailto:${p.email}`}>{p.email}</a></>}</li>))}</ul>
          : <p className="text-ink-3 text-[13.5px] pt-2">No contacts on this record (add them under Roles).</p>}
        <BuildingContactsExtra w={w} classic /></CRow>
      <CRow label="Bill Type"><select className="field" aria-label="Bill Type" value={w.billType} onChange={up("billType")}>{["Billable", "Non-Billable All-Inclusive", "Non-Billable Warranty", "Non-Billable Training", "Non-Billable Other"].map((x) => <option key={x}>{x}</option>)}</select></CRow>
      <CRow label="Date Due"><span className="flex gap-2"><input aria-label="Date Due" type="date" className="field" value={w.due ?? ""} onChange={(e) => s.updateWO(w.id, { due: e.target.value || undefined, ...(e.target.value ? {} : { dueTime: undefined }) })} />
        <input aria-label="Time Due" type="time" className="field !w-32" disabled={!w.due} value={w.dueTime ?? ""} onChange={(e) => s.updateWO(w.id, { dueTime: e.target.value || undefined })} /></span></CRow>
      <CRow label="Urgency"><select className="field" aria-label="Urgency" value={w.urgency} onChange={up("urgency")}>{!w.urgency && <option value="" disabled>Not set</option>}{["High", "Medium", "Low"].map((x) => <option key={x}>{x}</option>)}</select></CRow>
      {w.kind === "WO" && <CRow label="Schedule Colour"><span className="inline-flex items-center gap-2"><select className="field" aria-label="Schedule Colour" value={w.scheduleColor ?? ""} onChange={(e) => s.updateWO(w.id, { scheduleColor: (e.target.value || undefined) as WorkOrder["scheduleColor"] })}>
        <option value="">Automatic</option>{SCHEDULE_COLORS.map(([n, t]) => <option key={t} value={t}>{n}</option>)}</select>
        {w.scheduleColor && <span aria-hidden className="w-5 h-5 rounded-sm border-l-[3px] shrink-0" style={{ background: `var(--s-${w.scheduleColor}-bg)`, borderColor: `var(--s-${w.scheduleColor})` }} />}</span></CRow>}
      <CRow label="Pricing"><select className="field" aria-label="Pricing" value={w.estimate} onChange={up("estimate")}>{!w.estimate && <option value="" disabled>Not set</option>}<option>Firm Price</option><option>Estimate</option></select></CRow>
      <CRow label="Notes" wide><div className="rounded-md bg-sunken px-3 py-2 text-[13.5px]">{b.access ? "See building access above. " : ""}{pending ? <>{pending} note{pending === 1 ? "" : "s"} need review <button className="text-primary underline" onClick={goHistory}>View</button></> : "No notes need review."}</div></CRow>
      <CRow label="Customer Request" wide><textarea className={ta} aria-label="Customer Request" value={w.customerRequest} onChange={(e) => s.updateWO(w.id, { customerRequest: e.target.value })} /></CRow>
      {w.kind === "WO" && <ArchivedScope key={w.id} id={w.id} />}
      <CRow label="Internal Instructions" wide><textarea className={ta} aria-label="Internal Instructions" value={w.internalInstructions ?? ""} onChange={up("internalInstructions")} /></CRow>
      {w.kind === "QO"
        ? <CRow label="Work Recommended" wide><textarea className={ta} aria-label="Work Recommended" value={w.workRecommended ?? ""} onChange={up("workRecommended")} /></CRow>
        : <CRow label="Work Performed" wide><textarea className={ta} aria-label="Work Performed" value={w.workPerformed ?? ""} onChange={up("workPerformed")} /></CRow>}
      <div className={CROW}><div /><div className="max-w-[640px] space-y-3 pt-2">
        <WoAssistant w={w} />
        <details className="rounded-md"><summary className="btn btn-sm cursor-pointer list-none inline-flex" style={{ background: "var(--primary-soft)", color: "var(--primary)" }}>Detail Info</summary>
          <div className="space-y-3 mt-3">
            {w.kind === "QO" && <QuoteFlow key={w.id+"-"+w.quotedSellOverride} w={w} />}{w.kind === "QO" && <PmProposal w={w} />}
            <DocTextPicker w={w} /><SignaturePad w={w} /><SiteIssues w={w} /><SiteArticles w={w} />
            {w.kind === "WO" && <PendingWorkOnWO w={w} />}{w.kind === "WO" && <Checklists w={w} />}
            <Tasks woId={w.id} />
          </div></details>
      </div></div>
    </div>
  );
}

function ClassicFees({ w }: { w: WorkOrder }) {
  const s = useStore(); const L = useLookups();
  const c = L.contract(w.contractId)!;
  const e = economics(w, c, s.people, s.invoices);
  const isQ = w.kind === "QO";
  const m = (sell: number, cost: number) => (sell > 0 ? (sell - cost) / sell : null);
  const rows: [string, number | null, number | null, number | null][] = [
    ["Hours", e.quote.hours, e.actual.hours, null],
    ["Labour Cost", e.quote.labourCost, e.actual.labourCost, null],
    ["Labour Sell", e.quote.labourSell, e.actual.labourSell, m(e.actual.labourSell, e.actual.labourCost)],
    ["Parts Cost", e.quote.matCost, e.actual.matCost, null],
    ["Parts Cost with PST", e.quote.matCostPst, e.actual.matCostPst, null],
    ["Parts Sell", e.quote.matSell, e.actual.matSell, m(e.actual.matSell, e.actual.matCostPst)],
    ["Total Cost with PST", e.quote.totalCostPst, e.actual.totalCostPst, null],
    ["Total Sell", e.quote.sell, e.actual.sell, e.actual.margin],
    ["Total Invoices", null, e.invoiced, null],
    ["WIP", null, e.wipNoPst, null],
    ["WIP with PST", null, e.wip, null],
  ];
  const fmt = (label: string, v: number | null) => (v == null ? "" : label === "Hours" ? v.toFixed(2) : money2(v));
  const box = "field !bg-sunken !h-8 !py-1 text-right num";
  const r = ratesFor(w, c).rates;
  const rate: [string, string][] = [["Journeyman Rate", `${money2(r.journeyman)}/h${w.rateOverride?.journeyman != null ? " (this WO)" : ""}`], ["Apprentice Rate", `${money2(r.apprentice)}/h${w.rateOverride?.apprentice != null ? " (this WO)" : ""}`], ["Travel Rate", `${money2(c.rates.travel)}/h`], ["Travel Hours Cap", String(c.rates.travelHoursCap)],
    ["Response Time Hrs", c.responseTimeHrs != null ? String(c.responseTimeHrs) : "—"], ["Material Markup", pct(c.materialMarkup)], ["Subtrade Markup", pct(c.subtradeMarkup)], ["Installation Markup", pct(c.installationMarkup)], ["Quote Markup", pct(c.quoteMarkup)]];
  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <fieldset className="rounded-md border border-line bg-sunken/40 p-4 min-w-0 overflow-x-auto"><legend className="font-semibold px-1">Rates</legend>
        {rate.map(([k, v]) => <div key={k} className="grid grid-cols-[170px_1fr] gap-3 items-center py-1"><div className="text-right text-[13.5px] text-ink-2">{k}:</div><div className={clsx(box, "max-w-36")}>{v}</div></div>)}
        <p className="text-[12.5px] text-ink-3 mt-2">Rates come from the <Link className="text-primary" href={`/contracts/view?id=${c.id}`}>contract</Link>{c.lockRates ? " (locked)" : ""}{w.rateOverride ? "; labour rates marked “this WO” are overridden on this work order (Modern view → contract card)" : ""}.</p>
      </fieldset>
      <fieldset className="rounded-md border border-line bg-sunken/40 p-4 min-w-0 overflow-x-auto"><legend className="font-semibold px-1">Estimate vs Actual</legend>
        <div className="grid grid-cols-[150px_1fr_1fr_1fr] gap-2 items-center text-[13.5px]">
          <div /><div className="font-semibold text-right">{isQ ? "Quoted" : "Estimate"}</div><div className="font-semibold text-right">Actual</div><div className="font-semibold text-right">Margin</div>
          {rows.map(([k, q, a, mg]) => [
            <div key={k + "l"} className="text-right text-ink-2">{k}:</div>,
            <div key={k + "q"} className={box}>{fmt(k, q)}</div>,
            <div key={k + "a"} className={box}>{fmt(k, a)}</div>,
            <div key={k + "m"} className={box} style={mg != null && mg < marginThresholdFor(c.type) ? { background: "var(--danger-bg)", color: "var(--danger)", borderColor: "var(--danger)" } : undefined}>{mg == null ? "" : pct(mg)}</div>,
          ])}
        </div>
        {(isQ ? e.quote.missingCost : e.actual.missingCost) > 0 && <p className="text-[12.5px] mt-2" style={{ color: "var(--warn)" }}>{isQ ? e.quote.missingCost : e.actual.missingCost} material line(s) without a cost — margin is overstated.</p>}
      </fieldset>
    </div>
  );
}

/** M-127: record a phone/email/visit follow-up on a sent quote; it shows in History and restarts the "needs chasing" clock. */
function LogFollowUp({ w }: { w: WorkOrder }) {
  const s = useStore(); const n = w.followUps?.length ?? 0; const last = w.followUps?.[n - 1];
  return (
    <span className="inline-flex items-center gap-2">
      <button className="btn" onClick={() => { const how = window.prompt("Follow-up — how and what was said (e.g. Phoned Dana, deciding next week)"); if (how != null) s.logFollowUp(w.id, how); }}><Phone size={15} />Log follow-up</button>
      {last && <span className="text-[12.5px] text-ink-3">Followed up {n}× · last {fmtDate(last.at)} by {last.by}</span>}
    </span>
  );
}

/** M-108: people with an active position at the work order's building who aren't already a contact role on it. */
function BuildingContactsExtra({ w, classic }: { w: WorkOrder; classic?: boolean }) {
  const people = useStore((s) => s.people);
  const onWo = new Set(w.roles.map((r) => r.personId));
  const at = peopleAtBuilding(people, w.buildingId).filter(({ p }) => !onWo.has(p.id) && !p.anonymizedAt);
  if (!at.length) return null;
  return (
    <div className={classic ? "pt-1.5" : "mt-3 pt-2 border-t border-line"}>
      <div className="label mb-1">At the building</div>
      <ul className={classic ? "list-disc pl-5 text-[13.5px] space-y-0.5" : "space-y-1.5 text-[13px]"} aria-label="Building contacts">{at.map(({ p, positions }) => (
        <li key={p.id}>{positions.join(", ")}, <Link className="text-primary" href={`/people?id=${p.id}`}>{p.name}</Link>{p.phone && <>, <a className="text-primary" href={`tel:${p.phone}`}>{p.phone}</a></>}{p.email && <>, <a className="text-primary" href={`mailto:${p.email}`}>{p.email}</a></>}</li>))}</ul>
    </div>
  );
}
