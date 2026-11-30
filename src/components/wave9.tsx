"use client";
import { useArchive } from "@/lib/archive";
import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CreditCard, History, TrendingDown, TrendingUp } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { cardState, deriveStatus, economics, fmtDate, money, pct } from "@/lib/logic";
import { WOStatusBadge } from "@/components/ui";
import type { Contract, WorkOrder } from "@/lib/types";

/** Warning chip when the card on file is expired or about to expire. */
export function CardWarning({ c, compact }: { c?: Contract; compact?: boolean }) {
  const st = cardState(c?.cardOnFile);
  if (!c?.cardOnFile || !st) return null;
  const txt = st === "expired" ? `Card on file (${c.cardOnFile.brand} ••${c.cardOnFile.last4}) expired ${c.cardOnFile.expires}` : `Card on file (${c.cardOnFile.brand} ••${c.cardOnFile.last4}) expires ${c.cardOnFile.expires}`;
  return <span className={`inline-flex items-center gap-1 ${compact ? "text-[12px]" : "text-[13px]"} font-medium`} style={{ color: st === "expired" ? "var(--danger)" : "var(--warn)" }}><CreditCard size={13} />{txt} — get an updated card before invoicing</span>;
}

/** Previous work at the site / on the units: helps spot duplicates and repeat problems. */
export function PastWork({ buildingId, equipmentIds, exclude, title = "Previous work here" }: { buildingId: number; equipmentIds: number[]; exclude?: number; title?: string }) {
  const s = useStore();
  useArchive(buildingId ? { buildingId, limit: 50 } : null);
  const rows = s.workOrders.filter((w) => w.id !== exclude && w.kind === "WO" && (w.buildingId === buildingId || w.equipmentIds.some((e) => equipmentIds.includes(e))))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
  if (!rows.length) return null;
  const open = rows.filter((w) => !w.closed && !["Complete", "Closed"].includes(deriveStatus(w)));
  return (
    <div className="card p-4">
      <h3 className="font-semibold flex items-center gap-1.5 mb-1"><History size={15} />{title}</h3>
      {open.length > 0 && <p className="text-[12.5px] mb-1.5 flex items-center gap-1" style={{ color: "var(--warn)" }}><AlertTriangle size={13} />{open.length} still open here — check it isn&apos;t the same problem before creating another.</p>}
      <ul className="space-y-1.5 text-[13px]">{rows.map((w) => {
        const sameUnit = w.equipmentIds.some((e) => equipmentIds.includes(e));
        return (
          <li key={w.id} className="flex items-start gap-2">
            <Link className="num font-semibold text-primary shrink-0" href={`/work-orders/view?id=${w.id}`}>#{w.id}</Link>
            <span className="flex-1 min-w-0"><span className="text-ink-3">{fmtDate(w.createdAt)}{sameUnit ? " · same unit" : ""} · </span>{w.customerRequest}</span>
            <WOStatusBadge s={deriveStatus(w)} size="sm" />
          </li>);
      })}</ul>
    </div>
  );
}

export type ColorMode = "status" | "urgency" | "type" | "unit";
const PAL = ["assigned", "posted", "complete", "incomplete", "responding", "holding"];
/** Block colours for the dispatch board. Status keeps the role-status palette; the others map onto the same accessible tokens. */
export function blockTone(mode: ColorMode, w: WorkOrder, roleStatus: string, c?: Contract, units: string[] = []): string {
  if (mode === "urgency") return w.urgency === "High" ? "declined" : w.urgency === "Medium" ? "responding" : "assigned";
  if (mode === "type") return c?.type === "Maintenance" ? "complete" : c?.type === "Installation" ? "posted" : "assigned";
  if (mode === "unit") { const i = units.indexOf(c?.businessUnit ?? ""); return i < 0 ? "holding" : PAL[i % PAL.length]; }
  return roleStatus === "Complete" ? "complete" : roleStatus === "Responding" ? "responding" : roleStatus === "Incomplete" ? "incomplete" : "assigned";
}
export function ColorLegend({ mode, units }: { mode: ColorMode; units: string[] }) {
  const items: [string, string][] = mode === "urgency" ? [["High", "declined"], ["Medium", "responding"], ["Low", "assigned"]]
    : mode === "type" ? [["Service", "assigned"], ["Maintenance", "complete"], ["Installation", "posted"]]
    : mode === "unit" ? [...units.map((u, i) => [u, PAL[i % PAL.length]] as [string, string]), ["No unit", "holding"]]
    : [["Assigned", "assigned"], ["On site", "responding"], ["Incomplete", "incomplete"], ["Complete", "complete"]];
  return <span className="inline-flex flex-wrap gap-x-3 gap-y-1 text-[12px]">{items.map(([l, t]) => <span key={l} className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded-sm border-l-[3px]" style={{ background: `var(--s-${t}-bg)`, borderColor: `var(--s-${t})` }} />{l}</span>)}</span>;
}

/** Hours scheduled this week per tech and the least-loaded tech who fits a role. */
export function useBalance() {
  const s = useStore();
  return useMemo(() => {
    const now = new Date(); const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)); const sun = new Date(mon.getTime() + 7 * 864e5);
    const load = new Map<number, number>();
    for (const w of s.workOrders) if (!w.closed) for (const r of w.roles) if (r.personId && r.start && r.end) { const a = new Date(r.start); if (a >= mon && a < sun) load.set(r.personId, (load.get(r.personId) ?? 0) + (new Date(r.end).getTime() - a.getTime()) / 36e5); }
    const techs = s.people.filter((p) => p.kind === "staff" && p.group !== "Office");
    const today = now.toISOString().slice(0, 10);
    const suggest = (skill?: string, required?: boolean) => techs
      .filter((p) => !s.timeOff.some((t) => t.personId === p.id && t.start <= today && t.end >= today))
      .filter((p) => !skill || !required || (p.skills ?? []).includes(skill as never))
      .sort((a, b) => Number(!!skill && (b.skills ?? []).includes(skill as never)) - Number(!!skill && (a.skills ?? []).includes(skill as never)) || (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0))[0];
    return { load, suggest, capacity: 40 };
  }, [s.workOrders, s.people, s.timeOff]);
}

/** Reports: where the hours go — time type, billable vs not, contract type. */
export function HoursStructure({ since }: { since: number }) {
  const s = useStore(); const L = useLookups();
  const entries = s.workOrders.flatMap((w) => w.time.filter((t) => t.date && new Date(t.date).getTime() >= since).map((t) => ({ w, t })));
  const total = entries.reduce((a, x) => a + x.t.hours, 0) || 1;
  const group = (key: (x: (typeof entries)[number]) => string) => { const m = new Map<string, number>(); for (const x of entries) m.set(key(x), (m.get(key(x)) ?? 0) + x.t.hours); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const blocks: [string, [string, number][]][] = [
    ["Time type", group((x) => x.t.type)],
    ["Billing", group((x) => (x.w.billType === "Billable" ? "Billable" : "Non-billable"))],
    ["Contract type", group((x) => L.contract(x.w.contractId)?.type ?? "—")],
  ];
  return (
    <section className="card p-4">
      <h2 className="font-semibold mb-3">Hours structure <span className="text-ink-3 font-normal text-[13px]">· {(total === 1 && !entries.length ? 0 : total).toFixed(1)} h logged</span></h2>
      {!entries.length ? <p className="text-ink-3">No dated time in this period.</p> : <div className="grid sm:grid-cols-3 gap-4">{blocks.map(([title, rows]) => (
        <div key={title}><div className="label mb-1">{title}</div>{rows.map(([k, h]) => (
          <div key={k} className="text-[13px] py-0.5"><div className="flex justify-between"><span>{k}</span><span className="num">{h.toFixed(1)} h · {Math.round((h / total) * 100)}%</span></div>
            <div className="h-1.5 rounded-full bg-sunken overflow-hidden"><div className="h-full" style={{ width: `${(h / total) * 100}%`, background: "var(--primary)" }} /></div></div>))}</div>))}</div>}
    </section>
  );
}

/** Reports: per-technician output for work orders in the period. */
export function TechPerformance({ since }: { since: number }) {
  const s = useStore(); const L = useLookups();
  const techs = s.people.filter((p) => p.kind === "staff" && p.group !== "Office");
  const rows = techs.map((p) => {
    let hours = 0, billable = 0, revenue = 0;
    for (const w of s.workOrders) for (const t of w.time) if (t.personId === p.id && t.date && new Date(t.date).getTime() >= since) {
      hours += t.hours; if (w.billType === "Billable") { billable += t.hours; const c = L.contract(w.contractId); const e = c ? economics(w, c, s.people, s.invoices).actual : null; const wh = w.time.reduce((a, x) => a + x.hours, 0); if (e && wh) revenue += e.sell * (t.hours / wh); }
    }
    const jobs = s.workOrders.filter((w) => w.kind === "WO" && new Date(w.createdAt).getTime() >= since && w.roles.some((r) => r.personId === p.id && r.status === "Complete"));
    const callbacks = jobs.filter((w) => s.workOrders.some((x) => x.callback && x.buildingId === w.buildingId && x.createdAt > w.createdAt)).length;
    return { p, hours, billPct: hours ? billable / hours : null, revenue, perHour: billable ? revenue / billable : null, jobs: jobs.length, callbacks };
  }).sort((a, b) => b.revenue - a.revenue);
  return (
    <section className="card overflow-x-auto">
      <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Technician performance</div>
      <table className="tbl text-[13px]"><thead><tr><th>Tech</th><th className="text-right">Jobs done</th><th className="text-right">Hours</th><th className="text-right">Billable</th><th className="text-right">Revenue</th><th className="text-right">$ / billable h</th><th className="text-right">Callbacks after</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.p.id}><td>{r.p.name}</td><td className="text-right num">{r.jobs}</td><td className="text-right num">{r.hours.toFixed(1)}</td><td className="text-right num">{r.billPct == null ? "—" : pct(r.billPct)}</td>
          <td className="text-right num">{money(r.revenue)}</td><td className="text-right num">{r.perHour == null ? "—" : money(r.perHour)}</td><td className="text-right num" style={r.callbacks ? { color: "var(--warn)" } : undefined}>{r.callbacks}</td></tr>)}</tbody></table>
      <p className="px-4 py-2 text-[12px] text-ink-3">Revenue is each work order&apos;s billable value shared by hours logged. Callbacks after = later callback work orders at a site where this tech completed a job.</p>
    </section>
  );
}

/** Reports: headline KPIs against the previous period of the same length. */
export function KpiCompare({ days }: { days: number }) {
  const s = useStore(); const L = useLookups();
  const calc = (from: number, to: number) => {
    const wos = s.workOrders.filter((w) => w.kind === "WO" && new Date(w.createdAt).getTime() >= from && new Date(w.createdAt).getTime() < to);
    let sell = 0, cost = 0;
    for (const w of wos) if (w.billType === "Billable") { const c = L.contract(w.contractId); if (c) { const e = economics(w, c, s.people, s.invoices).actual; sell += e.sell; cost += e.totalCostPst; } }
    const quotes = s.workOrders.filter((w) => w.kind === "QO" && new Date(w.createdAt).getTime() >= from && new Date(w.createdAt).getTime() < to);
    const decided = quotes.filter((q) => q.quoteStatus === "Approved" || q.quoteStatus === "Declined");
    return { n: wos.length, revenue: sell, gm: sell ? (sell - cost) / sell : null, callbacks: wos.filter((w) => w.callback).length, win: decided.length ? decided.filter((q) => q.quoteStatus === "Approved").length / decided.length : null };
  };
  const now = Date.now(); const cur = calc(now - days * 864e5, now + 864e5); const prev = calc(now - 2 * days * 864e5, now - days * 864e5);
  const tile = (label: string, a: number | null, b: number | null, fmt: (n: number) => string, goodUp = true) => {
    const delta = a != null && b != null && b !== 0 ? (a - b) / Math.abs(b) : null;
    const good = delta == null ? null : goodUp ? delta >= 0 : delta <= 0;
    return (
      <div className="bg-surface p-3"><div className="label">{label}</div><div className="num text-[18px] font-semibold mt-0.5">{a == null ? "—" : fmt(a)}</div>
        <div className="text-[12px] flex items-center gap-1" style={{ color: good == null ? "var(--text-3)" : good ? "var(--ok)" : "var(--danger)" }}>
          {delta == null ? "no prior data" : <>{delta >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{(delta * 100).toFixed(0)}% vs previous {days} days</>}</div></div>
    );
  };
  return (
    <section className="card overflow-hidden">
      <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Compared with the previous {days} days</div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-px bg-line">
        {tile("Work orders", cur.n, prev.n, (n) => String(n))}
        {tile("Billable revenue", cur.revenue, prev.revenue, money)}
        {tile("Gross margin", cur.gm, prev.gm, pct)}
        {tile("Quote win rate", cur.win, prev.win, pct)}
        {tile("Callbacks", cur.callbacks, prev.callbacks, (n) => String(n), false)}
      </div>
    </section>
  );
}
