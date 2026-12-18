"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CalendarClock, Calculator, Eye, Inbox, Send, Truck } from "lucide-react";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { deriveStatus, economics, fmtDateTime, invoiceSubtotal, money, relTime, MARGIN_THRESHOLD, marginThresholdFor } from "@/lib/logic";
import { orderQueue } from "@/lib/purchasing";
import { materialStage, ymd } from "@/lib/logic";
import { Notices } from "@/components/notices";
import {Dashboard,Portfolio} from "@/components/dashboard";
import {RoleDesk} from "@/components/role-desk";
import { Tasks } from "@/components/tasks";
import { PendingNotes } from "@/components/wo-extra";
import { ActivityFeed, TechStatus } from "@/components/wave8";
import { GettingStarted } from "@/components/tenancy";
import { Avatar, InvoiceStatusBadge, MarginMeter, RoleStatusBadge, UrgencyTag, WOStatusBadge } from "@/components/ui";
import type { WorkOrder } from "@/lib/types";
import { LayoutSwitch, useLayout } from "@/components/classic";
import { ClassicHome } from "@/components/classic-home";

function Stat({ href, icon, label, value, tone }: { href: string; icon: React.ReactNode; label: string; value: number; tone: string }) {
  return (
    <Link href={href} className="card p-4 hover:border-line-strong transition-colors group">
      <div className="flex items-center justify-between">
        <span className="grid place-items-center w-8 h-8 rounded-lg" style={{ background: `var(--s-${tone}-bg)`, color: `var(--s-${tone})` }}>{icon}</span>
        <ArrowRight size={15} className="text-ink-3 opacity-0 group-hover:opacity-100 transition-opacity" />
      </div>
      <div className="num text-[28px] font-semibold mt-3 leading-none">{value}</div>
      <div className="text-ink-2 mt-1.5">{label}</div>
    </Link>
  );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center justify-between px-4 h-12 border-b border-line">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function Home() {
  const [layout, setLayout] = useLayout();
  return <><RoleDesk/>{layout === "classic" ? <ClassicHome setLayout={setLayout} /> : <Today setLayout={setLayout} />}</>;
}

function Today({ setLayout }: { setLayout: (l: "modern" | "classic") => void }) {
  const [alerts,showAlerts]=useState(8);
  const s = useStore();
  const L = useLookups();
  const persona = s.persona;
  const me = PERSONAS[persona].personId;

  const d = useMemo(() => {
    const wos = s.workOrders.filter((w) => w.kind === "WO");
    const qos = s.workOrders.filter((w) => w.kind === "QO");
    const unassigned = wos.filter((w) => deriveStatus(w) === "Unassigned" && !w.onHold);
    const requests = unassigned.filter((w) => w.requestedOnline);
    const onsite = wos.filter((w) => deriveStatus(w) === "Responding");
    const pricing = qos.filter((q) => q.quoteStatus === "Pricing");
    const awaiting = qos.filter((q) => q.quoteStatus === "Sent");
    const review = s.invoices.filter((i) => i.status === "Review Reqd");
    const lowMargin = wos.filter((w) => {
      const c = L.contract(w.contractId); if (!c || w.billType !== "Billable") return false;
      const e = economics(w, c, s.people, s.invoices);
      return (e.actual.margin ?? 1) < marginThresholdFor(c.type) && e.actual.sell > 0;
    });
    const today = new Date().toDateString();
    const todays = wos.flatMap((w) => w.roles.filter((r) => r.start && new Date(r.start).toDateString() === today && r.personId).map((r) => ({ w, r })))
      .sort((a, b) => a.r.start!.localeCompare(b.r.start!));
    const mine = wos.filter((w) => w.roles.some((r) => r.personId === me && r.status !== "Complete" && r.status !== "Declined"));
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const risks = wos.flatMap(w => {
      if (w.closed || w.onHold) return [];
      const visit = w.roles.filter(r => r.personId && r.start && r.status !== "Complete" && r.status !== "Declined"
        && new Date(r.start).getTime() >= Date.now() && ymd(new Date(r.start)) <= ymd(tomorrow))
        .sort((a,b) => Date.parse(a.start!) - Date.parse(b.start!))[0];
      if (!visit) return [];
      const parts = w.materials.filter(m => orderQueue(m) === "order" || materialStage(m) === "ordered" || m.status === "Tech to Pickup");
      return parts.length ? [{w, start:visit.start!, parts}] : [];
    }).sort((a,b) => Date.parse(a.start) - Date.parse(b.start));
    return { risks, unassigned, requests, onsite, pricing, awaiting, review, lowMargin, todays, mine };
  }, [s.workOrders, s.invoices, s.people, me, L]);

  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const name = s.people.find((p) => p.id === me)?.name.split(" ")[0];

  const row = (w: WorkOrder, right?: React.ReactNode) => {
    const b = L.building(w.buildingId);
    return (
      <Link key={w.id} href={`/work-orders/view?id=${w.id}`} className="flex items-start gap-3 px-4 py-3 border-b border-line last:border-0 hover:bg-primary-soft/50">
        <span className="num font-semibold text-primary w-12 shrink-0">{w.id}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium truncate">{b?.name} <span className="text-ink-3 font-normal">· {b?.city}</span></span>
          <span className="block text-ink-2 truncate">{w.customerRequest}</span>
        </span>
        <span className="shrink-0 flex flex-col items-end gap-1">{right}</span>
      </Link>
    );
  };

  const queues: Record<Exclude<typeof persona, "ceo">, React.ReactNode> = {
    dispatcher: (
      <Section title={`Needs a tech (${d.unassigned.length})`} action={<Link href="/dispatch" className="btn btn-sm">Open dispatch board</Link>}>
        {d.unassigned.length === 0 ? <p className="p-4 text-ink-3">Everything is assigned.</p> :
          d.unassigned.sort((a, b) => Number(!!b.requestedOnline) - Number(!!a.requestedOnline) || (a.urgency === "High" ? -1 : 1) - (b.urgency === "High" ? -1 : 1)).map((w) =>
            row(w, <>{w.requestedOnline && <span className="text-[11.5px] font-medium px-1.5 rounded-full" style={{ background: "var(--s-posted-bg)", color: "var(--s-posted)" }}>Portal request</span>}<UrgencyTag u={w.urgency} /><span className="text-[12px] text-ink-3">{relTime(w.createdAt)}</span></>))}
      </Section>
    ),
    coordinator: (
      <Section title={`Quotes waiting for your pricing (${d.pricing.length})`} action={<Link href="/quotes" className="btn btn-sm">All quotes</Link>}>
        {d.pricing.length === 0 ? <p className="p-4 text-ink-3">No pricing requests.</p> :
          d.pricing.map((w) => {
            const missing = w.quotedMaterials.filter((m) => !m.unitCost).length;
            const overdue = w.pricingAlertAt && new Date(w.pricingAlertAt) < new Date();
            return row(w, <><span className="text-[12.5px] font-medium" style={{ color: "var(--warn)" }}>{missing} cost{missing === 1 ? "" : "s"} missing</span>
              <span className="text-[12px]" style={{ color: overdue ? "var(--danger)" : "var(--text-3)" }}>Tech alert {fmtDateTime(w.pricingAlertAt)}</span></>);
          })}
      </Section>
    ),
    tech: (
      <Section title={`My open jobs (${d.mine.length})`} action={<Link href="/dispatch" className="btn btn-sm">Schedule myself</Link>}>
        {d.mine.length === 0 ? <p className="p-4 text-ink-3">Nothing assigned.</p> :
          d.mine.map((w) => {
            const r = w.roles.find((r) => r.personId === me)!;
            return row(w, <><RoleStatusBadge s={r.status} size="sm" /><span className="text-[12px] text-ink-3">{r.start ? fmtDateTime(r.start) : "Not scheduled"}</span></>);
          })}
      </Section>
    ),
    manager: (
      <Section title={`Invoices to review (${d.review.length})`} action={<Link href="/invoices?review=1" className="btn btn-sm">Review queue</Link>}>
        {d.review.length === 0 ? <p className="p-4 text-ink-3">Queue is clear.</p> :
          d.review.map((i) => { const w = L.wo(i.woId)!; return row(w, <><span className="num font-semibold">{money(invoiceSubtotal(i))}</span><InvoiceStatusBadge s={i.status} size="sm" /></>); })}
      </Section>
    ),
  };

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">{greet}, {name}</h1>
          <p className="text-ink-2">{new Date().toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" })} · viewing as {PERSONAS[persona].label}</p>
        </div>
        <LayoutSwitch layout="modern" setLayout={setLayout} className="" />
      </div>

      {(()=>{const [label,count,href]={
        dispatcher:["Unassigned jobs",d.unassigned.length,"/dispatch"],
        coordinator:["Quotes to price",d.pricing.length,"/quotes"],
        tech:["My active jobs",d.mine.length,"/my"],
        manager:["Invoices waiting for review",d.review.length,"/invoices?review=1"],
        ceo:["Projects in progress",s.projects.filter(p=>p.status==="Active").length,"/projects"]
      }[persona];return <Link className="card flex items-center gap-4 p-4 hover:bg-primary-soft" href={String(href)}><strong className="text-primary text-3xl num">{count}</strong><span className="font-medium">{label}</span><span className="ml-auto text-primary">Review →</span></Link>})()}
      {persona!=="tech"&&<ServiceVolume/>}
      <GettingStarted />
      <Notices />
      <PendingNotes />

      <Dashboard widgets={{
        "Overview": (<div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Stat href="/work-orders?f=Unassigned" icon={<Inbox size={17} />} label="Unassigned work orders" value={d.unassigned.length} tone="holding" />
        <Stat href="/dispatch" icon={<Truck size={17} />} label="On site now" value={d.onsite.length} tone="responding" />
        <Stat href="/quotes" icon={<Calculator size={17} />} label="Quotes need pricing" value={d.pricing.length} tone="incomplete" />
        <Stat href="/quotes" icon={<Send size={17} />} label="Awaiting customer" value={d.awaiting.length} tone="assigned" />
        <Stat href="/invoices?review=1" icon={<Eye size={17} />} label="Invoices to review" value={d.review.length} tone="posted" />
      </div>),
        "Parts risks": (d.risks.length > 0 && <Section title={`Check parts before visits today and tomorrow (${d.risks.length})`} action={<Link className="btn btn-sm" href="/purchasing">Purchasing</Link>}>
        <div className="max-h-60 overflow-auto">{d.risks.map(({w, start, parts}) =>
          <Link key={w.id} href={`/work-orders/view?id=${w.id}&tab=materials`} className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-line hover:bg-sunken">
            <span className="text-primary font-medium">#{w.id}</span>
            <span>{fmtDateTime(start)}</span>
            <span className="truncate flex-1">{L.building(w.buildingId)?.name}</span>
            <span style={{color:"var(--warn)"}}>{parts.length} outstanding · {parts[0].status}</span>
          </Link>)}</div>
      </Section>),
        "Work queue": (queues[persona === "ceo" ? "manager" : persona]),
        "Projects": (<Portfolio/>),
        "Margin alerts": (<Section title="Margin alerts" action={<span className="text-[12px] text-ink-3">GP below {Math.round(MARGIN_THRESHOLD * 100)}%{marginThresholdFor("Installation") !== MARGIN_THRESHOLD ? ` (installations ${Math.round(marginThresholdFor("Installation") * 100)}%)` : ""}</span>}>
            {d.lowMargin.length === 0 ? <p className="p-4 text-ink-3">All billable jobs at or above threshold.</p> :
              d.lowMargin.slice(0,alerts).map((w) => {
                const e = economics(w, L.contract(w.contractId)!, s.people, s.invoices);
                return row(w, <><MarginMeter margin={e.actual.margin} /><span className="text-[12px] text-ink-3 num">{money(e.actual.totalCostPst)} cost · {money(e.actual.sell)} sell</span></>);
              })}
            {d.lowMargin.length>8&&<div className="flex gap-2 p-3 items-center border-t border-line">
              <span className="text-ink-2">{Math.min(alerts,d.lowMargin.length)} of {d.lowMargin.length} alerts</span>
              {alerts<d.lowMargin.length&&<button className="btn btn-sm" onClick={()=>showAlerts(n=>n+20)}>Show more</button>}
              {alerts>8&&<button className="btn btn-sm" onClick={()=>showAlerts(8)}>Show fewer</button>}
            </div>}
          </Section>),
        "Schedule": (<Section title="Today's schedule" action={<Link href="/dispatch" className="text-primary text-[13px] font-medium inline-flex items-center gap-1"><CalendarClock size={14} />Board</Link>}>
          {d.todays.length === 0 ? <p className="p-4 text-ink-3">Nothing scheduled today.</p> :
            <ul>
              {d.todays.map(({ w, r }) => {
                const p = L.person(r.personId)!;
                const b = L.building(w.buildingId);
                return (
                  <li key={r.id} className="border-b border-line last:border-0">
                    <Link href={`/work-orders/view?id=${w.id}`} className="flex gap-3 px-4 py-2.5 hover:bg-primary-soft/50 items-center">
                      <span className="num text-ink-2 w-11 text-[13px]">{new Date(r.start!).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false })}</span>
                      <Avatar initials={p.initials} title={p.name} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{b?.name}</span>
                        <span className="block truncate text-[12.5px] text-ink-3">{p.name} · {r.type} · #{w.id}</span>
                      </span>
                      <RoleStatusBadge s={r.status} size="sm" />
                    </Link>
                  </li>
                );
              })}
            </ul>}
        </Section>),
        "My tasks": (<Tasks mine title="My tasks & reminders" />),
        "Technicians": (<TechStatus />),
        "Activity": (<ActivityFeed />),
      }}/>

      {d.onsite.length > 0 && (
        <p className="text-[12.5px] text-ink-3">
          A work order&apos;s status follows its technicians: any tech <em>Responding</em> → the work order shows <WOStatusBadge s="Responding" size="sm" />.</p>
      )}
    </div>
  );
}


function ServiceVolume(){
 const s=useStore()
 const contracts=new Set(s.contracts.filter(c=>c.type==="Service").map(c=>c.id))
 const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-i);return ymd(d)})
 const jobs=s.workOrders.filter(w=>w.kind==="WO"&&contracts.has(w.contractId)&&w.createdAt).map(w=>({w,date:ymd(new Date(w.createdAt))})).filter(x=>days.includes(x.date))
 return <details className="card p-4"><summary className="cursor-pointer"><strong>New service work orders</strong> · {jobs.filter(x=>x.date===days[0]).length} today · {jobs.length} in 7 days</summary>
 <p className="text-xs text-ink-2 my-3">Loaded service contracts only. Counts work orders by creation date in local time. Phone calls without an order are excluded.</p>
 {days.map(day=>{const list=jobs.filter(x=>x.date===day);return <div key={day} className="flex flex-wrap gap-3 py-2 border-t border-line"><span className="num">{day}</span><strong>{list.length}</strong>{list.map(({w})=><Link className="text-primary" key={w.id} href={"/work-orders/view?id="+w.id}>#{w.id}</Link>)}</div>})}</details>
}
