"use client";
/* Home in the Classic (GamePlanPro) layout: the GPP tab bar (Your Assignments, Roles in Pool, Roles On Hold,
 * Cust Requests, Unassigned Orders, Technicians), the Company Notices grid and the assignments grid
 * grouped by contract type, with GPP's columns. Same data and actions as the modern home. */
import { useCan } from "@/lib/perms";
import Link from "next/link";
import clsx from "clsx";
import { useState, type ReactNode } from "react";
import { Download, Hand, Maximize2, Plus, Trash2 } from "lucide-react";
import { downloadCSV } from "@/lib/csv";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { deriveStatus, fmtDate, fmtDateTime, missingSkills, roleSkills, ymd } from "@/lib/logic";
import type { Notice, Role, WorkOrder } from "@/lib/types";
import { NoticeAttach, NoticeFile } from "./notices";
import { RoleStatusBadge, UrgencyTag, WOStatusBadge } from "@/components/ui";
import { PartsCount, TechStatus } from "@/components/wave8";
import { PendingNotes } from "@/components/wo-extra";
import { GettingStarted } from "@/components/tenancy";
import { LayoutSwitch, type Layout } from "@/components/classic";

type Item = { w: WorkOrder; r?: Role };
const TECH = ["Primary Tech", "Secondary Tech", "Team Leader"];
const hrs = (r?: Role) => (r?.start && r.end ? (new Date(r.end).getTime() - new Date(r.start).getTime()) / 36e5 : 0);
const fmtH = (h: number) => (Math.round(h * 100) / 100).toString();

/** Client-side filter box in a grid header (GPP grids' filter row). */
function FilterBox({ label, q, setQ }: { label: string; q: string; setQ: (v: string) => void }) {
  return <input className="field !h-7 !w-44 !py-0 text-[12.5px]" style={{ color: "var(--text)" }} placeholder="Filter" aria-label={label} value={q} onChange={(e) => setQ(e.target.value)} />;
}
const words = (q: string) => q.trim().toLowerCase().split(/\s+/).filter(Boolean);
const hit = (hay: string, q: string) => { const h = hay.toLowerCase(); return words(q).every((w) => h.includes(w)); };

function Grid({ title, count, action, children }: { title: string; count: number; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="border border-line rounded-md overflow-hidden bg-surface min-w-0" aria-label={title}>
      <div className="flex items-center gap-3 px-3 h-10" style={{ background: "#37474f", color: "#fff" }}>
        <h2 className="font-semibold text-[14.5px]">{title} ({count})</h2>
        <div className="ml-auto flex items-center gap-2">{action}</div>
      </div>
      <div className="overflow-x-auto">{children}</div>
    </section>);
}

export function ClassicHome({ setLayout }: { setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups();
  const me = PERSONAS[s.persona].personId;
  const office = s.persona !== "tech";
  const open = s.workOrders.filter((w) => w.kind === "WO" && !w.closed);
  const roles = (f: (r: Role, w: WorkOrder) => boolean): Item[] => open.flatMap((w) => w.roles.filter((r) => f(r, w)).map((r) => ({ w, r })));
  const mine = roles((r) => r.personId === me && r.status !== "Complete" && r.status !== "Declined");
  const pool = roles((r) => r.status === "Posted" && !r.personId && TECH.includes(r.type));
  const hold = roles((r) => r.status === "Holding");
  const requests: Item[] = open.filter((w) => w.requestedOnline).map((w) => ({ w }));
  const unassigned: Item[] = open.filter((w) => deriveStatus(w) === "Unassigned" && !w.onHold).map((w) => ({ w }));
  const techCount = s.people.filter((p) => p.kind === "staff" && p.group !== "Office").length;
  const tabs = [
    { key: "mine", label: "Your Assignments", n: mine.length },
    { key: "pool", label: "Roles in Pool", n: pool.length },
    { key: "hold", label: "Roles On Hold", n: hold.length },
    { key: "req", label: "Cust Requests", n: requests.length },
    { key: "un", label: "Unassigned Orders", n: unassigned.length },
    ...(office ? [{ key: "techs", label: "Technicians", n: techCount }] : []),
  ];
  const [tab, setTab] = useState(mine.length || !office ? "mine" : "un");
  const [all, setAll] = useState(false);
  const [q, setQ] = useState<Record<string, string>>({});
  const hay = ({ w, r }: Item) => [w.id, L.building(w.buildingId)?.name, L.building(w.buildingId)?.address, L.building(w.buildingId)?.city, w.customerRequest, deriveStatus(w), r?.type, r?.status, r?.skill,
    L.person(r?.personId)?.name, ...w.roles.map((x) => L.person(x.personId)?.name), L.contract(w.contractId)?.type].filter(Boolean).join(" ");
  const csv = (title: string, items: Item[]) => downloadCSV(`plenum-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`,
    ["WO ID", "Status", "Building", "Address", "City", "Summary", "Sched Start", "Sched End", "Due", "Role", "Role status", "Assigned", "Created"],
    items.map(({ w, r }) => { const b = L.building(w.buildingId); return [w.id, deriveStatus(w), b?.name, b?.address, b?.city, w.customerRequest, r?.start ?? "", r?.end ?? "", w.due ?? "", r?.type ?? "", r?.status ?? "", L.person(r?.personId)?.name ?? "", w.createdAt.slice(0, 10)]; }));

  const lists: Record<string, { title: string; items: Item[]; empty: string }> = {
    mine: { title: "Your Active Assignments", items: mine, empty: "Nothing assigned to you." },
    pool: { title: "Roles in Pool", items: pool, empty: "No posted roles waiting for a tech." },
    hold: { title: "Roles On Hold", items: hold, empty: "No roles on hold." },
    req: { title: "Customer Requests", items: requests, empty: "No open requests from the customer portal." },
    un: { title: "Unassigned Orders", items: unassigned, empty: "Every open work order has a tech." },
  };
  const body = (k: string) => k === "techs" ? <div className="space-y-3"><TechStatus /></div> : (() => {
    const x = lists[k]; const items = (q[k] ?? "").trim() ? x.items.filter((it) => hit(hay(it), q[k])) : x.items;
    return <Grid title={x.title} count={items.length} action={<>
      <FilterBox label={`Filter ${x.title}`} q={q[k] ?? ""} setQ={(v) => setQ({ ...q, [k]: v })} />
      <button className="btn btn-sm" disabled={!items.length} onClick={() => csv(x.title, items)} aria-label={`${x.title} CSV`}><Download size={13} />CSV</button>
      {k === "mine" ? <Link href="/dispatch" className="btn btn-sm">Schedule</Link> : k === "un" && office ? <Link href="/dispatch" className="btn btn-sm">Dispatch</Link> : null}</>}>
      <WoTable items={items} empty={x.items.length ? "Nothing matches the filter." : x.empty} pool={k === "pool"} held={k === "hold" || k === "pool"} me={me} /></Grid>;
  })();

  return (
    <div className="classic-home space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h1 className="text-[22px] font-semibold">Home</h1>
        <span className="text-ink-2">{new Date().toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" })} · {L.person(me)?.name}</span>
        <LayoutSwitch layout="classic" setLayout={setLayout} className="ml-auto" />
      </div>
      <GettingStarted />
      <div className="flex border border-line rounded-md bg-sunken overflow-x-auto">
        <div className="flex flex-1" role="tablist" aria-label="Home lists">
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={!all && tab === t.key} onClick={() => { setAll(false); setTab(t.key); }}
              className={clsx("flex-1 min-w-[120px] h-10 px-2 text-[13.5px] whitespace-nowrap border-r border-line", !all && tab === t.key ? "bg-surface font-semibold border-t-2 border-t-ink" : "text-ink-2 hover:bg-raised")}>
              {t.label} <span className="num text-ink-3">({t.n})</span></button>))}
        </div>
        <button aria-pressed={all} aria-label="Expand all lists" title="Show every list on one page" onClick={() => setAll(!all)} className={clsx("w-14 h-10 shrink-0 grid place-items-center", all ? "bg-surface" : "hover:bg-raised")}><Maximize2 size={14} /></button>
      </div>
      <PendingNotes />
      <NoticesGrid />
      {all ? tabs.map((t) => <div key={t.key}>{body(t.key)}</div>) : body(tab)}
    </div>);
}

function NoticesGrid() {
  const s = useStore();
  // M-685: posting and deleting notices needs office.records on the server — gate on the permission, not the role.
  const office = useCan()("office.records");
  const [f, setF] = useState<{ text: string; alert: boolean; until: string; file?: Notice["file"] } | null>(null);
  const today = ymd(new Date()); const [q, setQ] = useState(""); const [alertsOnly, setAlertsOnly] = useState(false);
  const list = s.notices.filter((n) => (!n.until || n.until >= today) && (!alertsOnly || n.alert) && (!q.trim() || hit(`${n.text} ${n.by} ${n.file?.name ?? ""}`, q))).sort((a, b) => Number(b.alert) - Number(a.alert) || b.createdAt.localeCompare(a.createdAt));
  return (
    <Grid title="Company Notices" count={list.length} action={<><FilterBox label="Filter notices" q={q} setQ={setQ} /><label className="inline-flex items-center gap-1 text-[12.5px]"><input type="checkbox" checked={alertsOnly} onChange={(e) => setAlertsOnly(e.target.checked)} />Alerts only</label>
      <button className="btn btn-sm" disabled={!list.length} onClick={() => downloadCSV("company-notices", ["ID", "Note", "Alert", "Until", "By", "Date", "File"], list.map((n) => [n.id, n.text, n.alert ? "Yes" : "", n.until ?? "", n.by, n.createdAt.slice(0, 10), n.file?.name ?? ""]))}>CSV</button>
      {office && !f && <button className="btn btn-sm" onClick={() => setF({ text: "", alert: false, until: "" })}><Plus size={13} />New notice</button>}</>}>
      {f && (
        <form className="p-3 space-y-2 border-b border-line" aria-label="New company notice" onSubmit={(e) => { e.preventDefault(); if (!f.text.trim()) return; s.saveNotice({ text: f.text.trim(), alert: f.alert, until: f.until || undefined, ...(f.file ? { file: f.file } : {}) }); setF(null); }}>
          <textarea className="field" aria-label="Note" placeholder="Notice for everyone (on-call schedule, safety bulletin, office closure…)" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
          <div className="flex flex-wrap items-center gap-3 text-[13px]">
            <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={f.alert} onChange={(e) => setF({ ...f, alert: e.target.checked })} />Alert</label>
            <label className="inline-flex items-center gap-1.5">Show until <input type="date" className="field !w-auto !py-1" value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} /></label>
            <NoticeAttach file={f.file} onChange={(file) => setF({ ...f, file })} />
            <span className="flex-1" />
            <button type="button" className="btn btn-sm" onClick={() => setF(null)}>Cancel</button>
            <button className="btn btn-primary btn-sm" disabled={!f.text.trim()}>Post</button>
          </div>
        </form>)}
      {!list.length ? <p className="p-3 text-ink-3 text-[13.5px]">{q.trim() ? "No notices match the filter." : "No notices."}</p> : (
        <table className="tbl" aria-label="Company notices">
          <thead><tr><th>ID</th><th>Note</th><th>Alert</th><th>Until</th><th>By</th><th>Date</th>{office && <th><span className="sr-only">Delete</span></th>}</tr></thead>
          <tbody>{list.map((n) => (
            <tr key={n.id} style={n.alert ? { background: "var(--warn-bg)" } : undefined}>
              <td className="num">{n.id}</td><td className="whitespace-pre-wrap min-w-[260px]">{n.text}{n.file && <div><NoticeFile file={n.file} /></div>}</td><td>{n.alert ? "Yes" : ""}</td>
              <td className="num">{n.until ? fmtDate(n.until) : ""}</td><td>{n.by}</td><td className="num">{fmtDate(n.createdAt)}</td>
              {office && <td><button className="text-ink-3 hover:text-ink" aria-label={`Delete notice ${n.id}`} onClick={() => confirm("Delete this notice for everyone?") && s.removeNotice(n.id)}><Trash2 size={14} /></button></td>}
            </tr>))}</tbody>
        </table>)}
    </Grid>);
}

/** GPP assignments grid: rows grouped by contract type ("Service Work Orders", …). */
function WoTable({ items, empty, pool, held, me }: { items: Item[]; empty: string; pool?: boolean; held?: boolean; me: number }) {
  const s = useStore(); const L = useLookups();
  if (!items.length) return <p className="p-3 text-ink-3 text-[13.5px]">{empty}</p>;
  const groups = new Map<string, Item[]>();
  for (const it of [...items].sort((a, b) => (a.r?.start ?? "9").localeCompare(b.r?.start ?? "9") || b.w.id - a.w.id)) {
    const g = `${L.contract(it.w.contractId)?.type ?? "Other"} Work Orders`;
    groups.set(g, [...(groups.get(g) ?? []), it]);
  }
  const meP = L.person(me);
  return (
    <table className="tbl" aria-label="Work orders">
      <thead><tr><th>WO ID / Status</th><th>Bldg Name / Location</th><th>Sched Start</th>{held && <><th>Sched End</th><th>Due Date</th></>}<th className="text-right">Est / Worked</th><th>Type</th><th>City</th><th>Other Techs</th><th>Team Leader</th><th>Status &amp; Parts</th><th>Role / Skills</th><th>Created</th></tr></thead>
      {[...groups].map(([g, rows]) => (
        <tbody key={g}>
          <tr><th colSpan={held ? 13 : 11} scope="colgroup" className="!bg-sunken text-left !text-[13px] !normal-case">{g} ({rows.length})</th></tr>
          {rows.map(({ w, r }) => {
            const b = L.building(w.buildingId); const c = L.contract(w.contractId);
            const est = r ? hrs(r) || w.quotedTime.reduce((a, t) => a + t.hours, 0) : w.quotedTime.reduce((a, t) => a + t.hours, 0);
            const worked = w.time.filter((t) => !r?.personId || t.personId === r.personId).reduce((a, t) => a + t.hours, 0);
            const others = w.roles.filter((x) => x !== r && x.personId && TECH.includes(x.type) && x.type !== "Team Leader").map((x) => L.person(x.personId)?.name).filter(Boolean);
            const lead = L.person(w.roles.find((x) => x.type === "Team Leader")?.personId)?.name;
            const parts = w.materials.filter((m) => m.status && !["Taken from Truck", "Tech Received", "Office Received"].includes(m.status)).length;
            const fits = !r || !missingSkills(r, meP).length;
            return (
              <tr key={`${w.id}-${r?.id ?? 0}`}>
                <td className="whitespace-nowrap"><Link className="num text-primary font-semibold" href={`/work-orders/view?id=${w.id}`}>{w.id}</Link>
                  <div className="mt-1">{r ? <RoleStatusBadge s={r.status} size="sm" /> : <WOStatusBadge s={deriveStatus(w)} size="sm" />}</div>
                  {r && r.personId === me && r.status === "Assigned" && <Link className="btn btn-sm mt-1" href={`/work-orders/view?id=${w.id}`} onClick={() => s.setRoleStatus(w.id, r.id, "Responding")}>Respond</Link>}
                  {pool && s.persona === "tech" && r && <button className="btn btn-sm btn-primary mt-1" disabled={!fits && !!r.skillRequired} onClick={() => s.claimRole(w.id, r.id)}><Hand size={13} />Take it</button>}</td>
                <td className="min-w-[240px]"><div className="font-medium">{b?.name}</div><div className="text-[12.5px] text-ink-2">Location: {b?.address}</div>
                  <div className="text-[12.5px] text-ink-2 line-clamp-2">Summary: {w.customerRequest}</div>
                  {w.requestedOnline && <div className="text-[12px] text-ink-3">Requested by {w.requestedOnline.by} · {fmtDate(w.requestedOnline.at)}</div>}</td>
                <td className="num whitespace-nowrap">{r?.start ? fmtDateTime(r.start) : ""}</td>
                {held && <><td className="num whitespace-nowrap">{r?.end ? fmtDateTime(r.end) : ""}</td><td className="num whitespace-nowrap">{w.due ? `${fmtDate(w.due.slice(0, 10) + "T12:00")}${w.dueTime ? ` ${w.dueTime}` : ""}` : ""}</td></>}
                <td className="num text-right whitespace-nowrap">{fmtH(est)} / {fmtH(worked)}{est > 0 && <div className="text-[12px] text-ink-3">Left: {fmtH(Math.max(0, est - worked))}</div>}</td>
                <td className="whitespace-nowrap">{c ? `${c.type}-${c.serviceType}` : ""}<div><UrgencyTag u={w.urgency} /></div></td>
                <td>{b?.city}</td>
                <td>{others.join(", ")}</td>
                <td>{lead}</td>
                <td className="whitespace-nowrap">{w.onHold ? "On hold" : deriveStatus(w)}{parts > 0 && <div className="text-[12px]" style={{ color: "var(--warn)" }}>{parts} part{parts === 1 ? "" : "s"} pending</div>}<div><PartsCount w={w} /></div></td>
                <td>{r ? <>{r.type}{roleSkills(r).length ? <div className="text-[12px] text-ink-3">{roleSkills(r).join(", ")}{r.skillRequired ? " (req.)" : ""}</div> : null}</> : ""}</td>
                <td className="num whitespace-nowrap">{fmtDate(w.createdAt)}</td>
              </tr>);
          })}
        </tbody>))}
    </table>);
}
