"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { Bell, ThumbsUp, ThumbsDown, Calculator, XCircle, Eye, AlertTriangle, CalendarPlus } from "lucide-react";
import { PERSONAS, useStore } from "@/lib/store";
import type {Invoice,WorkOrder} from "@/lib/types";
import {hasPerm} from "@/lib/perms";
import { deriveStatus, economics, relTime, marginThresholdFor, quoteFollowUp, ymd } from "@/lib/logic";
import { apiEnabled, seenNotes, type PortalApproval } from "@/lib/api";

interface Note { id: string; at: string; icon: React.ReactNode; tone: string; text: string; href: string }

const KEY = "plenum-seen";
const readSeen = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { return new Set(); } };

/** Notifications are derived from current data per role; "seen" is remembered per login on the server (M-650), with
 *  this browser's copy as the fallback when offline or in the local demo. */
export function Notifications({inline=false}:{inline?:boolean}={}) {
  const s = useStore();
  const [approvals, setApprovals] = useState<PortalApproval[]>([]);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  useEffect(() => {
    const local = readSeen(); setSeen(local);
    if (!apiEnabled) return;
    let live = true;
    // Read on another device counts here too; anything read here while offline is sent up.
    seenNotes.get().then((r) => { if (!live) return; setApprovals(r.approvals ?? []); const all = new Set([...local, ...r.seen]); setSeen(all); const up = [...local].filter((x) => !r.seen.includes(x)).slice(-100); if (up.length) seenNotes.add(up).catch(() => {}); }).catch(() => {});
    const refresh = () => {
      if (!document.hidden) seenNotes.get().then(r => {
        if (live) setApprovals(r.approvals ?? []);
      }).catch(() => {});
    };
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { live = false; clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, []);
  const remember = (next: Set<string>, added: string[]) => {
    setSeen(next); try { localStorage.setItem(KEY, JSON.stringify([...next].slice(-500))); } catch {}
    window.dispatchEvent(new CustomEvent("plenum-alerts-read",{detail:next}));
    if (apiEnabled && added.length) seenNotes.add(added.slice(-100)).catch(() => {});
  };

  useEffect(()=>{
    const read=(e:Event)=>setSeen((e as CustomEvent<Set<string>>).detail);
    window.addEventListener("plenum-alerts-read",read);
    return ()=>window.removeEventListener("plenum-alerts-read",read);
  },[]);
  const canSchedule=hasPerm(s,"schedule.others");
  const canApprove=hasPerm(s,"invoices.approve")&&hasPerm(s,"invoices.edit");
  const notes = useMemo(() => {
    const out: Note[] = [];
    const persona = s.persona; const me = PERSONAS[persona]?.personId;
    const office = persona !== "tech";
    if (office) for (const file of approvals) {
      out.push({ id: `doc${file.id}`, at: file.at, icon: <ThumbsUp size={14} />, tone: "complete",
        text: `Document approved on portal · #${file.wo_id} · ${file.name}`,
        href: `/work-orders/view?id=${file.wo_id}&tab=files` });
    }
    const week = Date.now() - 7 * 864e5;
    const sites=new Map(s.buildings.map(b=>[b.id,b.name]))
    const bname=(id:number)=>sites.get(id)??""
    const contracts=new Map(s.contracts.map(c=>[c.id,c]))
    const people=new Map(s.people.map(p=>[p.id,p]))
    const byJob=new Map<number,Invoice[]>()
    const byContract=new Map<number,WorkOrder[]>()
    if(persona==="manager"||persona==="ceo"){
      for(const invoice of s.invoices){
        const list=byJob.get(invoice.woId)??[]
        list.push(invoice)
        byJob.set(invoice.woId,list)
      }
      for(const job of s.workOrders)if(job.kind==="WO"&&!job.voided&&contracts.get(job.contractId)?.budget){
        const list=byContract.get(job.contractId)??[]
        list.push(job)
        byContract.set(job.contractId,list)
      }
    }
    // M-631: buildings, organizations and contracts I follow.
    const wB = new Map(s.buildings.filter((b) => b.watchers?.includes(me)).map((b) => [b.id, b.name]));
    const wO = new Map(s.orgs.filter((o) => o.watchers?.includes(me)).map((o) => [o.id, o.name]));
    const wC = new Set(s.contracts.filter((c) => c.watchers?.includes(me)).map((c) => c.id));
    const via = (w: { buildingId: number; orgId: number; contractId: number }) => wB.get(w.buildingId) ?? wO.get(w.orgId) ?? (wC.has(w.contractId) ? `contract #${w.contractId}` : undefined);
    const myName = s.people.find((p) => p.id === me)?.name;

    for (const w of s.workOrders) {
      if(w.voided)continue;
      const href = `/work-orders/view?id=${w.id}`;
      if (office && w.kind === "WO" && !w.closed) {
        const lim = (s.settings.safetyCheckHours ?? 4) * 36e5;
        for (const r of w.roles) if (r.status === "Responding" && r.start && Date.now() - new Date(r.start).getTime() > lim && !w.history.some((h) => Date.now() - new Date(h.at).getTime() < lim)) {
          const nm = s.people.find((p) => p.id === r.personId)?.name ?? "Tech";
          out.push({ id: `sf${r.id}-${Math.floor(Date.now() / lim)}`, at: new Date().toISOString(), icon: <AlertTriangle size={14} />, tone: "declined", text: `Safety check: ${nm} on site at #${w.id} ${bname(w.buildingId)} for over ${s.settings.safetyCheckHours ?? 4} h with no update`, href });
        }
      }
      if (w.kind === "QO") {
        const fu = quoteFollowUp(w, s.settings.quoteFollowUpDays ?? 7);
        const mineQ = w.roles.some((r) => r.type === "Primary Tech" && r.personId === me);
        const forMe = persona === "coordinator" || persona === "manager" || persona === "ceo" || mineQ;
        if (fu && forMe) {
          const days = w.quoteSentAt ? Math.floor((Date.now() - new Date(w.quoteSentAt).getTime()) / 864e5) : 0;
          const text = fu === "chase" ? `Follow up quote #${w.id} · ${bname(w.buildingId)}: sent ${days} days ago, no decision yet`
            : fu === "expiring" ? `Quote #${w.id} · ${bname(w.buildingId)} expires ${w.validUntil} — chase or extend it`
            : fu === "expired" ? `Quote #${w.id} · ${bname(w.buildingId)} expired ${w.validUntil} — re-price or close it`
            : `Quote #${w.id} · ${bname(w.buildingId)} still in ${w.quoteStatus} after 5+ days`;
          out.push({ id: `qf${w.id}-${fu}-${w.validUntil ?? ""}`, at: w.quoteSentAt ?? w.createdAt, icon: <Calculator size={14} />, tone: fu === "expired" ? "declined" : "responding", text, href });
        }
      }
      if ((w.watchers ?? []).includes(me)) {
        const myName = s.people.find((p) => p.id === me)?.name;
        for (const h of w.history.slice(0, 5)) if (h.by !== myName && new Date(h.at).getTime() > week)
          out.push({ id: `wt${w.id}-${h.id}`, at: h.at, icon: <Eye size={14} />, tone: "assigned", text: `Watching #${w.id}: ${h.text.length > 70 ? h.text.slice(0, 70) + "…" : h.text} (${h.by})`, href });
      }
      const followed = !(w.watchers ?? []).includes(me) ? via(w) : undefined;
      if (followed) {
        if (new Date(w.createdAt).getTime() > week)
          out.push({ id: `we${w.id}`, at: w.createdAt, icon: <Eye size={14} />, tone: "assigned", text: `Watching ${followed}: new ${w.kind === "QO" ? "quote" : "work order"} #${w.id}${w.customerRequest ? ` · ${w.customerRequest.slice(0, 60)}` : ""}`, href });
        for (const h of w.history.slice(0, 5)) if (h.kind === "Note" && h.by !== myName && new Date(h.at).getTime() > week)
          out.push({ id: `wn${w.id}-${h.id}`, at: h.at, icon: <Eye size={14} />, tone: "assigned", text: `Watching ${followed}: note on #${w.id}: ${h.text.length > 60 ? h.text.slice(0, 60) + "…" : h.text} (${h.by})`, href });
      }
      if (office) for (const h of w.history) {
        if (h.by === "Customer Portal" && h.kind === "Status" && /^Quote (approved|declined) on portal /i.test(h.text) && new Date(h.at).getTime() > week) {
          const ok = /^Quote approved/i.test(h.text);
          out.push({ id: `p${h.id}`, at: h.at, icon: ok ? <ThumbsUp size={14} /> : <ThumbsDown size={14} />, tone: ok ? "complete" : "declined", text: `Quote #${w.id} ${ok ? "approved" : "declined"} on portal · ${bname(w.buildingId)}`, href });
        }
      }
      for (const r of w.roles) {
        if (!r.start || w.closed) continue;
        const soon = new Date(r.start).getTime() - Date.now();
        if (persona === "tech" && r.personId === me && r.confirmRequestedAt && !r.confirmedAt) out.push({ id: `cr${r.id}-${r.confirmRequestedAt}`, at: r.confirmRequestedAt, icon: <CalendarPlus size={14} />, tone: "responding", text: `Please confirm your visit: #${w.id} ${bname(w.buildingId)}`, href: `/my?visit=${w.id}-${r.id}` });
        if (persona === "dispatcher" && r.confirmRequestedAt && !r.confirmedAt && soon > 0 && soon < 48 * 36e5) out.push({ id: `uc${r.id}-${r.start}`, at: r.confirmRequestedAt, icon: <AlertTriangle size={14} />, tone: "responding", text: `Visit not confirmed yet: #${w.id} ${bname(w.buildingId)} (${s.people.find((p) => p.id === r.personId)?.name})`, href });
      }
      if (canSchedule && !w.voided && !w.closed && w.requestedOnline && deriveStatus(w) === "Unassigned") {
        out.push({ id: `rq${w.id}`, at: w.requestedOnline.at, icon: <CalendarPlus size={14} />, tone: "posted", text: `New portal request #${w.id} · ${bname(w.buildingId)} (${w.urgency})`, href });
      }
      if (w.kind==="QO" && w.quoteStatus==="Pricing" && !w.closed && !w.voided && w.roles.some(r=>r.personId===me&&r.type==="Service Coordinator"&&r.status==="Assigned") && (!w.pricingAlertAt||Date.parse(w.pricingAlertAt)>=Date.now())) {
        out.push({id:`price-${w.id}-${me}`,at:w.createdAt,icon:<Calculator size={14}/>,tone:"assigned",text:`Pricing requested for quote #${w.id} · ${bname(w.buildingId)}`,href})
      }
      if ((persona === "coordinator" || persona === "manager") && w.kind === "QO" && w.quoteStatus === "Pricing" && w.pricingAlertAt && new Date(w.pricingAlertAt) < new Date()) {
        out.push({ id: `pa${w.id}-${w.pricingAlertAt}`, at: w.pricingAlertAt, icon: <Calculator size={14} />, tone: "responding", text: `Pricing overdue on quote #${w.id} · ${bname(w.buildingId)}`, href });
      }
      if (persona === "dispatcher" && w.kind === "WO") for (const r of w.roles) if (r.status === "Declined") {
        out.push({ id: `d${r.id}`, at: w.createdAt, icon: <XCircle size={14} />, tone: "declined", text: `${r.type} declined on #${w.id} · reassign`, href: `/dispatch?job=${w.id}&role=${r.id}` });
      }
      if (persona === "tech" && w.kind === "WO" && !w.closed) for (const r of w.roles) if (r.personId === me && r.status === "Assigned" && r.start && new Date(r.start) > new Date(Date.now() - 864e5)) {
        out.push({ id: `a${r.id}-${r.start}`, at: w.history.find(h => h.kind === "Change" && h.text.startsWith("Scheduled "))?.at ?? w.createdAt, icon: <CalendarPlus size={14} />, tone: "assigned", text: `You're booked: #${w.id} ${bname(w.buildingId)}, ${new Date(r.start).toLocaleString("en-CA", { weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false })}`, href: `/my?visit=${w.id}-${r.id}` });
      }
      if ((persona === "manager" || persona === "ceo") && w.kind === "WO" && w.billType === "Billable" && deriveStatus(w) !== "Closed") {
        const c = contracts.get(w.contractId);
        if (c) { const e = economics(w, c, people, byJob.get(w.id)??[]); if (e.actual.sell > 0 && (e.actual.margin ?? 1) < marginThresholdFor(c.type)) out.push({ id: `m${w.id}`, at: w.createdAt, icon: <AlertTriangle size={14} />, tone: "responding", text: `GP ${((e.actual.margin ?? 0) * 100).toFixed(1)}% on #${w.id} · ${bname(w.buildingId)}`, href }); }
      }
    }
    if (persona === "manager" || persona === "ceo") for (const c of s.contracts) if (c.budget) {
      const used = (byContract.get(c.id)??[]).reduce((a, w) => a + economics(w, c, people, byJob.get(w.id)??[]).actual.sell, 0);
      if (used >= 0.9 * c.budget) out.push({ id: `bg${c.id}-${used >= c.budget ? 100 : 90}`, at: new Date().toISOString(), icon: <AlertTriangle size={14} />, tone: "responding", text: `Contract #${c.id} at ${Math.round((used / c.budget) * 100)}% of budget`, href: `/contracts/view?id=${c.id}` });
    }
    const today = ymd(new Date());
    if (office) for (const d of s.dayDone) if (d.date === today && !d.safe) {
      out.push({ id: `unsafe${d.id}`, at: d.at, icon: <AlertTriangle size={14} />, tone: "declined", text: `Safety: ${s.people.find((p) => p.id === d.personId)?.name} closed the day NOT safe${d.note ? ` — ${d.note}` : ""}`, href: "/" });
    }
    for (const t of s.tasks) if (t.assigneeId === me && !t.done && t.due && t.due <= today) {
      out.push({ id: `t${t.id}-${t.due}`, at: t.due + "T08:00:00", icon: <AlertTriangle size={14} />, tone: t.due < today ? "declined" : "responding", text: `${t.due < today ? "Overdue" : "Due today"}: ${t.text}`, href: t.woId ? `/work-orders/view?id=${t.woId}` : "/" });
    }
    if (canApprove) for (const i of s.invoices) if (i.status === "Review Reqd") {
      out.push({ id: `i${i.id}-rr`, at: i.date, icon: <Eye size={14} />, tone: "posted", text: `Invoice ${i.id} waiting for your review`, href: `/invoices?open=${i.id}` });
    }
    return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
  }, [canSchedule, canApprove, approvals, s.workOrders, s.invoices, s.contracts, s.people, s.buildings, s.orgs, s.persona, s.tasks, s.dayDone, s.settings.quoteFollowUpDays, s.settings.safetyCheckHours]);

  const unread = notes.filter((n) => !seen.has(n.id)).length;
  const markAll = () => { const added = notes.map((n) => n.id).filter((x) => !seen.has(x)); remember(new Set([...seen, ...added]), added); };

  const panel=(<div className={inline?"card overflow-hidden":"absolute right-0 mt-1 w-[360px] max-w-[calc(100vw-24px)] card shadow-pop z-50 overflow-hidden"}>
            <div className="flex items-center justify-between px-3 h-10 border-b border-line">
              <span className="font-semibold">Notifications</span>
              {unread > 0 && <button className="text-[12.5px] text-primary" onClick={markAll}>Mark all read</button>}
            </div>
            <div className="max-h-[60vh] overflow-auto">
              {notes.length === 0 && <p className="p-4 text-ink-3">Nothing needs your attention.</p>}
              {notes.map((n) => (
                <Link key={n.id} href={n.href} onClick={() => { setOpen(false);
                  if (n.href.startsWith("/my?visit=") && location.pathname+location.search === n.href) window.dispatchEvent(new Event("plenum-show-visit"));
                  if (!seen.has(n.id)) remember(new Set(seen).add(n.id), [n.id]); }}
                  className={clsx("flex gap-2.5 px-3 py-2.5 border-b border-line last:border-0 hover:bg-sunken/60", !seen.has(n.id) && "bg-primary-soft/40")}>
                  <span className="mt-0.5 grid place-items-center w-6 h-6 rounded-full shrink-0" style={{ background: `var(--s-${n.tone}-bg)`, color: `var(--s-${n.tone})` }}>{n.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className={clsx("block text-[13px]", !seen.has(n.id) && "font-medium")}>{n.text}</span>
                    <span className="block text-[11.5px] text-ink-3">{relTime(n.at)}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>);
  if(inline)return panel;
  return (
    <div className="relative">
      <button className="btn btn-ghost !px-2 relative" aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`} onClick={() => setOpen(!open)}>
        <Bell size={17} />
        {unread > 0 && <span className="absolute -top-0.5 -right-0.5 num text-[10.5px] font-semibold rounded-full min-w-4 h-4 px-1 grid place-items-center" style={{ background: "var(--danger)", color: "var(--primary-fg)" }}>{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          {panel}
        </>
      )}
    </div>
  );
}
