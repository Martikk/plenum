"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, BookOpen, HardHat, Keyboard, PiggyBank, X } from "lucide-react";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { partsCount, annualMaintFee, deriveStatus, economics, fmtDate, fmtDateTime, invoiceSubtotal, money, offDuring, offOn, relTime, ymd, backlogHours } from "@/lib/logic";
import { useCan } from "@/lib/perms";
import { Avatar } from "@/components/ui";
import type { Contract, WorkOrder } from "@/lib/types";

/** Parts counter "to order / on order / in" (GPP n/n/n) for a work order's tracked materials. */
export function PartsCount({ w }: { w: WorkOrder }) {
  const n = partsCount(w.materials);
  if (!n.any) return null;
  const label = `Parts: ${n.order} to order, ${n.onOrder} on order, ${n.ready} in`;
  return <span className="num text-[11.5px] whitespace-nowrap" title={label} aria-label={label} style={{ color: n.order ? "var(--warn)" : "var(--text-3)" }}>Parts {n.order}/{n.onOrder}/{n.ready}</span>;
}

const TECH_TYPES = ["Primary Tech", "Secondary Tech", "Team Leader"];

/** Hours of tech roles scheduled for a person in the current Mon–Sun week. */
export function useWeekLoad() {
  const wos = useStore((s) => s.workOrders);
  return useMemo(() => {
    const now = new Date(); const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)); const sun = new Date(mon.getTime() + 7 * 864e5);
    const m = new Map<number, number>();
    for (const w of wos) if (!w.closed) for (const r of w.roles) if (r.personId && r.start && r.end) {
      const a = new Date(r.start); if (a >= mon && a < sun) m.set(r.personId, (m.get(r.personId) ?? 0) + (new Date(r.end).getTime() - a.getTime()) / 36e5);
    }
    return m;
  }, [wos]);
}
/** Label for a staff option in pickers: "Name · 14h this wk · off today". */
export function useStaffLabel() {
  const load = useWeekLoad(); const timeOff = useStore((s) => s.timeOff);
  return (p: { id: number; name: string; title?: string }) => {
    const h = load.get(p.id) ?? 0; const off = offOn(timeOff, p.id, ymd(new Date()));
    return `${p.name}${p.title ? ` · ${p.title}` : ""} · ${h.toFixed(0)}h this wk${off ? " · off today" : ""}`;
  };
}

/** Last two days of changes across all records (or only the ones I'm on). */
export function ActivityFeed() {
  const s = useStore(); const L = useLookups();
  const [mine, setMine] = useState(s.persona === "tech");
  const me = PERSONAS[s.persona]?.personId;
  const since = new Date(Date.now() - 2 * 864e5).toISOString(); const nowIso = new Date(Date.now() + 60e3).toISOString();
  const rows = s.workOrders.filter((w) => !mine || w.roles.some((r) => r.personId === me) || (w.watchers ?? []).includes(me))
    .flatMap((w) => w.history.filter((h) => h.at > since && h.at <= nowIso).map((h) => ({ w, h }))).sort((a, b) => b.h.at.localeCompare(a.h.at)).slice(0, 15);
  return (
    <section className="card">
      <div className="px-4 h-11 flex items-center gap-2 border-b border-line font-semibold"><Activity size={15} />Activity
        <span className="ml-auto flex gap-1 font-normal">{[["All", false], ["Mine", true]].map(([l, v]) => <button key={String(l)} className={`text-[12px] px-2 py-0.5 rounded-full border ${mine === v ? "border-primary text-primary bg-primary-soft" : "border-line"}`} onClick={() => setMine(v as boolean)}>{l as string}</button>)}</span></div>
      {!rows.length ? <p className="p-4 text-ink-3">Nothing in the last two days.</p> : <ul className="divide-y divide-line">{rows.map(({ w, h }) => (
        <li key={`${w.id}-${h.id}`} className="px-4 py-2 text-[13px]">
          <Link href={`/work-orders/view?id=${w.id}`} className="num font-semibold text-primary">#{w.id}</Link> <span className="text-ink-2">{L.building(w.buildingId)?.name}</span> · {h.text.length > 90 ? h.text.slice(0, 90) + "…" : h.text}
          <div className="text-[12px] text-ink-3">{h.by} · {relTime(h.at)}</div>
        </li>))}</ul>}
    </section>
  );
}

/** Office: where every tech is right now, today's load and open work. */
/** One status grid for the office (T-33): a status dot per technician, what they're on or next, jobs and hours today,
 *  open work, and whether they closed their day (safe / not safe). */
export function TechStatus() {
  const s = useStore(); const [q, setQ] = useState("");
  if (s.persona === "tech") return null;
  const cmap = new Map(s.contracts.map((c) => [c.id, c]));
  const now = Date.now(); const today = ymd(new Date()); const limit = (s.settings.safetyCheckHours ?? 4) * 36e5;
  const allTechs = s.people.filter((p) => p.kind === "staff" && p.group !== "Office");
  const techs = allTechs.filter((p) => !q.trim() || `${p.name} ${p.group ?? ""} ${p.initials}`.toLowerCase().includes(q.trim().toLowerCase()));
  const rows = techs.map((p) => {
    const roles = s.workOrders.filter((w) => !w.closed).flatMap((w) => w.roles.filter((r) => r.personId === p.id && TECH_TYPES.includes(r.type)).map((r) => ({ w, r })));
    const onsite = roles.find((x) => x.r.status === "Responding");
    const todays = roles.filter((x) => x.r.start?.slice(0, 10) === today && x.r.status !== "Complete");
    const next = roles.filter((x) => x.r.start && new Date(x.r.start).getTime() > now && x.r.status !== "Complete").sort((a, b) => a.r.start!.localeCompare(b.r.start!))[0];
    const hours = s.workOrders.flatMap((w) => w.time).filter((t) => t.personId === p.id && t.date === today).reduce((a, t) => a + t.hours, 0);
    const wip = roles.filter((x) => ["Incomplete", "Responding", "Assigned", "Holding"].includes(x.r.status)).length;
    // WIP $: work done but not billed yet on open work orders where this tech is the Primary Tech (GPP Technician Status).
    const wipDollars = s.workOrders.filter((w) => w.kind === "WO" && !w.closed && w.billType === "Billable" && w.roles.some((r) => r.type === "Primary Tech" && r.personId === p.id))
      .reduce((a, w) => { const c = cmap.get(w.contractId); if (!c) return a; const e = economics(w, c, s.people, s.invoices); return a + Math.max(0, e.actual.sell - e.invoiced); }, 0);
    const overdue = onsite && onsite.r.start && now - new Date(onsite.r.start).getTime() > limit && !onsite.w.history.some((h) => now - new Date(h.at).getTime() < limit);
    const day = s.dayDone.find((x) => x.personId === p.id && x.date === today);
    // A partial day off (M-221) shows as Off only during its hours.
    const nowD = new Date(); const nowMin = nowD.getHours() * 60 + nowD.getMinutes();
    const off = offDuring(s.timeOff, p.id, today, nowMin, nowMin + 1);
    const st: [string, string] = day && !day.safe ? ["Not safe", "var(--danger)"] : overdue ? ["No check-in", "var(--danger)"] : day ? ["Done", "var(--ok)"] : off ? ["Off", "var(--border-strong)"]
      : onsite ? ["On site", "var(--s-responding)"] : todays.length ? ["Scheduled", "var(--primary)"] : ["Free", "var(--text-3)"];
    const backlog = backlogHours(s.workOrders, p.id);
    return { p, onsite, todays, next, hours, wip, wipDollars, off, overdue, day, st, backlog };
  });
  const closed = rows.filter((r) => r.day).length;
  return (
    <section tabIndex={0} className="card overflow-x-auto" aria-labelledby="ts-h">
      <div className="px-4 h-11 flex items-center gap-2 border-b border-line"><HardHat size={15} /><h2 id="ts-h" className="font-semibold">Technicians now</h2>
        <input className="field !h-7 !w-40 ml-auto text-[12.5px]" placeholder="Filter technicians" aria-label="Filter technicians" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="text-[12.5px] text-ink-3 num">Day done {closed}/{techs.length} closed</span></div>
      <table className="tbl text-[13px]"><thead><tr><th>Tech</th><th>Status</th><th>Now / next</th><th className="text-right">Today</th><th className="text-right">Hours logged</th><th className="text-right">Open</th><th className="text-right" title="Quoted hours not yet worked on their open jobs">Hrs load</th><th className="text-right">WIP $</th><th>Day</th></tr></thead>
        <tbody>{rows.map(({ p, onsite, todays, next, hours, wip, wipDollars, off, overdue, day, st, backlog }) => (
          <tr key={p.id} style={overdue || (day && !day.safe) ? { background: "var(--danger-bg)" } : undefined}>
            <td><span className="inline-flex items-center gap-2"><Avatar initials={p.initials} />{p.name}</span></td>
            <td className="whitespace-nowrap"><span className="inline-flex items-center gap-1.5"><span aria-hidden className="w-2.5 h-2.5 rounded-full" style={{ background: st[1] }} />{st[0]}</span></td>
            <td>{off ? <span className="text-ink-3">Off today{off.kind ? ` · ${off.kind}` : ""}</span> : onsite ? <><Link className="text-primary" href={`/work-orders/view?id=${onsite.w.id}`}>On site #{onsite.w.id}</Link> <span className="text-ink-3">since {onsite.r.start ? new Date(onsite.r.start).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false }) : "—"}</span>{overdue && <span className="ml-1 font-medium" style={{ color: "var(--danger)" }}>no check-in</span>}</>
              : next ? <span className="text-ink-2">Next {fmtDateTime(next.r.start)}</span> : <span className="text-ink-3">Free</span>}</td>
            <td className="text-right num">{todays.length}</td><td className="text-right num">{hours ? hours.toFixed(1) : "—"}</td><td className="text-right num">{wip}</td><td className="text-right num">{backlog ? backlog.toFixed(1) : "—"}</td><td className="text-right num">{wipDollars ? money(Math.round(wipDollars)) : "—"}</td>
            <td className="whitespace-nowrap">{day ? <span style={{ color: day.safe ? "var(--ok)" : "var(--danger)" }}>{day.safe ? `closed ${new Date(day.at).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false })}` : "NOT safe"}</span> : <span className="text-ink-3">open</span>}</td>
          </tr>))}</tbody></table>
    </section>
  );
}

/** Maintenance annual fee from the contract's active PM profiles (M-416). */
export function AnnualFee({ c }: { c: Contract }) {
  const s = useStore(); const a = annualMaintFee(s.profiles, c.id);
  if (!a.profiles) return null;
  return (
    <p className="card px-4 py-3 text-[13.5px] mb-4" aria-label="Maintenance annual fee">
      Maintenance annual fee <b className="num">{money(a.fee)}</b> <span className="text-ink-3">from {a.profiles} active profile{a.profiles === 1 ? "" : "s"}{a.unpriced ? ` · ${a.unpriced} without a price` : ""}</span>
      {" "}<Link className="text-primary" href="/maintenance">Profiles</Link>
    </p>
  );
}

/** Revenue against the contract's not-to-exceed budget. */
export function BudgetBar({ c }: { c: Contract }) {
  const s = useStore();
  if (!c.budget) return null;
  const used = s.workOrders.filter((w) => w.contractId === c.id && w.kind === "WO").reduce((a, w) => a + economics(w, c, s.people, s.invoices).actual.sell, 0);
  const pct = used / c.budget; const tone = pct >= 1 ? "var(--danger)" : pct >= 0.9 ? "var(--warn)" : "var(--primary)";
  return (
    <div className="card p-4 mt-4">
      <div className="flex items-center gap-2 mb-2"><PiggyBank size={15} /><span className="font-semibold">Budget</span><span className="ml-auto num text-[13px]">{money(used)} of {money(c.budget)} · <b style={{ color: tone }}>{(pct * 100).toFixed(0)}%</b></span></div>
      <div className="h-2.5 rounded-full bg-sunken overflow-hidden" role="meter" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget used"><div className="h-full rounded-full" style={{ width: `${Math.min(100, pct * 100)}%`, background: tone }} /></div>
      {pct >= 0.9 && <p className="text-[12.5px] mt-2" style={{ color: tone }}>{pct >= 1 ? "Over budget — get a change order before more work." : "90% of budget used — warn the customer before it runs out."}</p>}
    </div>
  );
}

/** Reports: billing pipeline — completed work not yet invoiced, then invoices by stage, with dollars. */
export function BillingPipeline() {
  const s = useStore(); const L = useLookups();
  const toBill = s.workOrders.filter((w) => w.kind === "WO" && w.billType === "Billable" && ["Complete", "Closed"].includes(deriveStatus(w)) && !s.invoices.some((i) => i.woId === w.id && i.status !== "Cancelled"));
  const toBillAmt = toBill.reduce((a, w) => { const c = L.contract(w.contractId); return a + (c ? economics(w, c, s.people, s.invoices).actual.sell : 0); }, 0);
  const stages: [string, (st: string) => boolean][] = [["Draft", (x) => x === "Draft"], ["In review", (x) => x === "Review Reqd" || x === "Changes Reqd" || x === "PO Requested"], ["Approved", (x) => x === "Approved"], ["Sent (unpaid)", (x) => x === "Sent"], ["Paid", (x) => x === "Paid"]];
  const st = stages.map(([l, f]) => { const inv = s.invoices.filter((i) => f(i.status)); return { l, n: inv.length, amt: inv.reduce((a, i) => a + invoiceSubtotal(i), 0) }; });
  const max = Math.max(toBillAmt, ...st.map((x) => x.amt), 1);
  const bar = (l: string, n: number, amt: number, href?: string) => (
    <div key={l} className="grid grid-cols-[140px_1fr_110px] items-center gap-3 text-[13px] py-1">
      <span>{href ? <Link className="text-primary" href={href}>{l}</Link> : l} <span className="text-ink-3 num">({n})</span></span>
      <div className="h-2.5 rounded-full bg-sunken overflow-hidden"><div className="h-full rounded-full" style={{ width: `${(amt / max) * 100}%`, background: "var(--primary)" }} /></div>
      <span className="num text-right">{money(amt)}</span>
    </div>
  );
  return (
    <section className="card p-4">
      <h2 className="font-semibold mb-1">Billing pipeline</h2>
      <p className="text-[12.5px] text-ink-3 mb-2">All open records, before tax. &quot;Ready to invoice&quot; = completed billable work with no invoice yet, at time-and-materials value.</p>
      {bar("Ready to invoice", toBill.length, toBillAmt, "/work-orders?f=Complete")}
      {st.map((x) => bar(x.l, x.n, x.amt, "/invoices"))}
    </section>
  );
}

/** Reports: open work by contract type with value to date (GPP Performance Insights "Work Order Backlog"). */
export function WorkBacklog() {
  const s = useStore(); const L = useLookups();
  const open = s.workOrders.filter((w) => w.kind === "WO" && !w.closed && deriveStatus(w) !== "Complete");
  const val = (ws: typeof open) => ws.reduce((a, w) => { const c = L.contract(w.contractId); return a + (c ? economics(w, c, s.people, s.invoices).actual.sell : 0); }, 0);
  const ofType = (t: string) => open.filter((w) => L.contract(w.contractId)?.type === t);
  const done = s.workOrders.filter((w) => w.kind === "WO" && w.billType === "Billable" && ["Complete", "Closed"].includes(deriveStatus(w)) && !s.invoices.some((i) => i.woId === w.id && i.status !== "Cancelled"));
  const rows: [string, typeof open, string][] = [
    ["Active Service", ofType("Service"), "/search?e=wo&f.ctype=Service&f.kind=WO"],
    ["Active Maintenance", ofType("Maintenance"), "/search?e=wo&f.ctype=Maintenance&f.kind=WO"],
    ["Active Install", ofType("Installation"), "/search?e=wo&f.ctype=Installation&f.kind=WO"],
    ["Incomplete Service", ofType("Service").filter((w) => deriveStatus(w) === "Incomplete"), "/search?e=wo&f.ctype=Service&f.status=Incomplete"],
    ["Completed, not invoiced", done, "/work-orders?f=Complete"],
  ];
  return (
    <section className="card p-4" aria-label="Work order backlog">
      <div className="flex items-baseline gap-2 mb-1"><h2 className="font-semibold">Work order backlog</h2><span className="text-[12px] text-ink-3">live</span><span className="ml-auto num text-[20px] font-semibold">{open.length}</span></div>
      <p className="text-[12.5px] text-ink-3 mb-2">Open work orders split into service, maintenance and install, with time-and-materials value logged so far (before tax).</p>
      <table className="tbl text-[13px]"><thead><tr><th>Backlog</th><th className="text-right">Work orders</th><th className="text-right">Value to date</th></tr></thead>
        <tbody>{rows.map(([l, ws, href]) => <tr key={l}><td><Link className="text-primary" href={href}>{l}</Link></td><td className="text-right num">{ws.length}</td><td className="text-right num">{money(val(ws))}</td></tr>)}</tbody></table>
    </section>);
}

/** Reports: preventive maintenance done on time, last six months. */
export function PmHealth() {
  const s = useStore();
  const months = Array.from({ length: 6 }, (_, i) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 5 + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; });
  const rows = months.map((ym) => {
    const m = Number(ym.slice(5));
    const due = s.profiles.filter((p) => p.active && p.months.includes(m));
    const gen = due.filter((p) => p.generated.includes(ym));
    const wos = s.workOrders.filter((w) => w.profileId && w.createdAt.slice(0, 7) === ym);
    const done = wos.filter((w) => ["Complete", "Closed"].includes(deriveStatus(w)) || w.closed);
    return { ym, due: due.length, gen: gen.length, done: done.length, rate: due.length ? done.length / due.length : null };
  });
  return (
    <section tabIndex={0} className="card overflow-x-auto">
      <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Maintenance health</div>
      <table className="tbl text-[13px]"><thead><tr><th>Month</th><th className="text-right">Visits due</th><th className="text-right">Generated</th><th className="text-right">Completed</th><th className="text-right">Done</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.ym}><td>{new Date(r.ym + "-01T12:00").toLocaleDateString("en-CA", { month: "short", year: "numeric" })}</td><td className="text-right num">{r.due}</td><td className="text-right num">{r.gen}</td><td className="text-right num">{r.done}</td>
          <td className="text-right num" style={{ color: r.rate == null ? undefined : r.rate >= 0.9 ? "var(--ok)" : r.rate >= 0.6 ? "var(--warn)" : "var(--danger)" }}>{r.rate == null ? "—" : `${Math.round(r.rate * 100)}%`}</td></tr>)}</tbody></table>
    </section>
  );
}

/** Site notes from the knowledge base, shown on a work order: articles tagged with the building name. */
export function SiteArticles({ w }: { w: WorkOrder }) {
  const s = useStore(); const L = useLookups();
  const b = L.building(w.buildingId);
  const list = s.articles.filter((a) => b && a.tags.some((t) => t.toLowerCase() === b.name.toLowerCase()));
  if (!list.length) return null;
  return (
    <div className="card p-4">
      <h3 className="font-semibold flex items-center gap-1.5 mb-1"><BookOpen size={15} />Site notes</h3>
      <ul className="space-y-1">{list.map((a) => <li key={a.id}><Link className="text-primary" href={`/knowledge?id=${a.id}`}>{a.title}</Link> <span className="text-[12px] text-ink-3">· updated {fmtDate(a.updatedAt)}</span></li>)}</ul>
    </div>
  );
}

const GO: Record<string, [string, string]> = { t: ["/", "Today"], d: ["/dispatch", "Dispatch"], w: ["/work-orders", "Work orders"], q: ["/quotes", "Quotes"], i: ["/invoices", "Invoices"], m: ["/maintenance", "Maintenance"], r: ["/reports", "Reports"], k: ["/knowledge", "Knowledge base"], s: ["/search", "Advanced search"], j: ["/my", "My jobs"] };
/** New-record shortcuts and the header "New" menu share this list. */
export const NEW: Record<string, [string, string]> = { w: ["/work-orders/new", "New work order"], q: ["/quotes/new", "New quote"], b: ["/buildings?new=1", "New building"], e: ["/equipment?new=1", "New equipment"] };
/** Ctrl+Alt + letter, as in GamePlanPro (the screens that exist in Plenum). */
const CTRL_ALT: Record<string, [string, string]> = { l: ["/my#my-hours", "My hours (time summary)"], c: ["/dispatch", "Schedule"] };
/** Ctrl+Alt+I: focus the note box on the open record; on a work order, open its History tab first. */
function makeNote() {
  const focus = () => { const el = document.querySelector<HTMLInputElement>("[data-note-input]"); if (el) { el.focus(); el.scrollIntoView({ block: "center" }); return true; } return false; };
  if (focus()) return;
  const tab = [...document.querySelectorAll<HTMLButtonElement>("main button, [role=tablist] button")].find((b) => /^History/.test(b.textContent?.trim() ?? ""));
  if (tab) { tab.click(); setTimeout(focus, 150); }
}
/** Click the first visible button on the page whose text matches (Copy To New, Save search …). */
function clickButton(re: RegExp) {
  const b = [...document.querySelectorAll<HTMLButtonElement>("main button")].find((x) => x.offsetParent !== null && !x.disabled && re.test(x.textContent?.trim() ?? ""));
  if (b) { b.click(); return true; } return false;
}
/** Keyboard shortcuts: g + letter to navigate, n + letter for a new record, ? for help. */
export function Hotkeys() {
  const office=useCan()("office.records");
  const router = useRouter();
  const [help, setHelp] = useState(false);
  useEffect(() => {
    let g = 0, nk = 0;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // GPP's Ctrl+Alt shortcuts (M-037): I = make a note on the open record, L = time summary, C = schedule. Work in fields too.
      if (e.ctrlKey && e.altKey && !e.metaKey) {
        const c = e.code.replace(/^Key/, "").toLowerCase();
        if (c === "i") { e.preventDefault(); makeNote(); return; }
        // O = Copy To New on the open record; S = save the current Advanced search (or open Advanced search).
        if (c === "o") { e.preventDefault(); clickButton(/^Copy( To New| to new.*)?$/i); return; }
        if (c === "s") { e.preventDefault(); if (!clickButton(/^Save search$/)) router.push("/search"); return; }
        if (CTRL_ALT[c]) { e.preventDefault(); router.push(CTRL_ALT[c][0]); return; }
        // M-667: Ctrl+Alt+1..9 opens the saved search given that shortcut (your own first, then shared ones).
        const dg = /^Digit([1-9])$/.exec(e.code);
        if (dg) { const st = useStore.getState(); const me = PERSONAS[st.persona]?.personId; const n = Number(dg[1]);
          const hit = st.savedSearches.find((x) => x.shortcut === n && x.ownerId === me) ?? st.savedSearches.find((x) => x.shortcut === n && x.shared);
          if (hit) { e.preventDefault(); router.push(`/search?${hit.qs}`); return; } }
      }
      if (e.metaKey || e.ctrlKey || e.altKey || t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t.isContentEditable) return;
      const k = e.key.toLowerCase();
      if (Date.now() - g < 1200 && GO[k]) { e.preventDefault(); g = 0; router.push(GO[k][0]); return; }
      if (Date.now() - nk < 1200 && NEW[k] && (office||k==="q")) { e.preventDefault(); nk = 0; router.push(NEW[k][0]); return; }
      if (k === "g") { g = Date.now(); return; }
      // "n" then w / q / b / e: new work order, quote, building, equipment (T-50).
      if (k === "n") { e.preventDefault(); nk = Date.now(); return; }
      if (e.key === "?") { e.preventDefault(); setHelp((x) => !x); return; }
      if (k === "escape") setHelp(false);
    };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [router,office]);
  if (!help) return null;
  const Row = ({ k, l }: { k: string; l: string }) => <div className="flex justify-between gap-6 py-1"><span>{l}</span><span className="font-mono text-[12px] px-1.5 rounded border border-line">{k}</span></div>;
  return (
    <div className="fixed inset-0 z-50 bg-black/30 grid place-items-center px-4" onClick={() => setHelp(false)}>
      <div className="card p-5 w-full max-w-sm" role="dialog" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center mb-2"><Keyboard size={16} className="mr-2" /><h2 className="font-semibold flex-1">Keyboard shortcuts</h2><button className="btn btn-ghost btn-sm" onClick={() => setHelp(false)} aria-label="Close"><X size={14} /></button></div>
        <div className="text-[13px]"><Row k="⌘K or /" l="Search" /><Row k="Ctrl Alt I" l="Make a note on this record" /><Row k="Ctrl Alt 1–9" l="Open a saved search (set the digit with its edit button)" /><Row k="Ctrl Alt O" l="Copy To New (this record)" /><Row k="Ctrl Alt S" l="Save this search / open Advanced search" />{Object.entries(CTRL_ALT).map(([k, [, l]]) => <Row key={`ca${k}`} k={`Ctrl Alt ${k.toUpperCase()}`} l={l} />)}{Object.entries(NEW).filter(([k])=>office||k==="q").map(([k, [, l]]) => <Row key={k} k={`n ${k}`} l={l} />)}{Object.entries(GO).map(([k, [, l]]) => <Row key={k} k={`g ${k}`} l={l} />)}<Row k="?" l="This help" /></div>
      </div>
    </div>
  );
}
