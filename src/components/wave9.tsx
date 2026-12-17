"use client";
import { useArchive } from "@/lib/archive";
import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CreditCard, History, TrendingDown, TrendingUp } from "lucide-react";
import { useStore } from "@/lib/store";
import { cardState, deriveStatus, fmtDate, money, pct, timeOffBlocks, ymd } from "@/lib/logic";
import { WOStatusBadge } from "@/components/ui";
import type { Contract, Person, WorkOrder } from "@/lib/types";
import { SCHEDULE_COLORS } from "@/lib/types";
import type { ReportData, ReportSummary } from "@/lib/reports";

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
  // GPP shows work orders and quotes at the building in separate grids (M-173): pick the kind, see all of them.
  const [kind, setKind] = useState<"WO" | "QO">("WO"); const [all, setAll] = useState(false);
  useArchive(buildingId ? { buildingId, limit: 50 } : null);
  const every = s.workOrders.filter((w) => w.id !== exclude && !w.voided && w.kind === kind && (w.buildingId === buildingId || w.equipmentIds.some((e) => equipmentIds.includes(e))))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const rows = all ? every : every.slice(0, 6);
  const hasQuotes = s.workOrders.some((w) => w.id !== exclude && w.kind === "QO" && w.buildingId === buildingId);
  if (!rows.length && kind === "WO" && !hasQuotes) return null;
  const open = rows.filter((w) => !w.closed && !["Complete", "Closed"].includes(deriveStatus(w)));
  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <h3 className="font-semibold flex items-center gap-1.5"><History size={15} />{title}</h3>
        {(hasQuotes || kind === "QO") && <div role="group" aria-label="Show" className="ml-auto flex gap-1 text-[12.5px]">
          {(["WO", "QO"] as const).map((k) => <button key={k} className={`btn btn-sm ${kind === k ? "btn-primary" : ""}`} aria-pressed={kind === k} onClick={() => { setKind(k); setAll(false); }}>{k === "WO" ? "Work orders" : "Quotes"}</button>)}
        </div>}
      </div>
      {!rows.length && <p className="text-[13px] text-ink-3">None.</p>}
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
      {every.length > 6 && <button className="mt-2 text-[12.5px] text-primary" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${every.length}`}</button>}
    </div>
  );
}

export type ColorMode = "status" | "urgency" | "type" | "unit" | "city" | "tech" | "wo";
const PAL = ["assigned", "posted", "complete", "incomplete", "responding", "holding"];
/** What the city / technician colours are keyed on: the cities and techs in a fixed order, so a colour stays the same while you scroll. */
export interface ColorKeys { cities?: string[]; techs?: { id: number; name: string }[]; city?: string; personId?: number }
const pick = (i: number) => (i < 0 ? "declined" : PAL[i % PAL.length]);
/** Block colours for the dispatch board. Status keeps the role-status palette; the others map onto the same accessible tokens. */
export function blockTone(mode: ColorMode, w: WorkOrder, roleStatus: string, c?: Contract, units: string[] = [], k: ColorKeys = {}): string {
  if (mode === "urgency") return w.urgency === "High" ? "declined" : w.urgency === "Medium" ? "responding" : "assigned";
  if (mode === "type") return c?.type === "Maintenance" ? "complete" : c?.type === "Installation" ? "posted" : "assigned";
  if (mode === "unit") { const i = units.indexOf(c?.businessUnit ?? ""); return i < 0 ? "holding" : PAL[i % PAL.length]; }
  if (mode === "city") return pick((k.cities ?? []).indexOf(k.city ?? ""));
  if (mode === "tech") return pick((k.techs ?? []).findIndex((t) => t.id === k.personId));
  if (mode === "wo") return w.scheduleColor && SCHEDULE_COLORS.some(([, t]) => t === w.scheduleColor) ? w.scheduleColor : PAL[w.id % PAL.length];
  return roleStatus === "Complete" ? "complete" : roleStatus === "Responding" ? "responding" : roleStatus === "Incomplete" ? "incomplete" : "assigned";
}
export const COLOR_OPTIONS: [ColorMode, string][] = [["status", "Status"], ["urgency", "Urgency"], ["type", "Contract type"], ["unit", "Business unit"], ["city", "City"], ["tech", "Technician"], ["wo", "Work order"]];
export function ColorLegend({ mode, units, keys = {} }: { mode: ColorMode; units: string[]; keys?: ColorKeys }) {
  if (mode === "wo") return <span className="text-[12px] text-ink-2">Each work order has its own colour, so all of its visits and techs match. Pick one on the work order (Schedule Colour).</span>;
  const items: [string, string][] = mode === "urgency" ? [["High", "declined"], ["Medium", "responding"], ["Low", "assigned"]]
    : mode === "type" ? [["Service", "assigned"], ["Maintenance", "complete"], ["Installation", "posted"]]
    : mode === "unit" ? [...units.map((u, i) => [u, PAL[i % PAL.length]] as [string, string]), ["No unit", "holding"]]
    : mode === "city" ? (keys.cities ?? []).map((c, i) => [c, PAL[i % PAL.length]] as [string, string])
    : mode === "tech" ? (keys.techs ?? []).map((t, i) => [t.name, PAL[i % PAL.length]] as [string, string])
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
    const today = ymd(now);
    // M-137: a role can ask for several skills; with "required" only people holding all of them qualify, otherwise the best match wins.
    const suggest = (skill?: string | string[], required?: boolean) => { const want = (Array.isArray(skill) ? skill : [skill]).filter((x): x is string => !!x);
      const has = (p: Person) => want.filter((k) => (p.skills ?? []).includes(k as never)).length;
      return techs
      .filter((p) => !s.timeOff.some((t) => timeOffBlocks(t) && t.personId === p.id && t.start <= today && t.end >= today))
      .filter((p) => !want.length || !required || has(p) === want.length)
      .sort((a, b) => has(b) - has(a) || (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0))[0]; };
    return { load, suggest, capacity: 40 };
  }, [s.workOrders, s.people, s.timeOff]);
}

/** Reports: where the hours go — time type, billable vs not, contract type (time logged in the period). */
export function HoursStructure({ h }: { h: ReportData["hours"] }) {
  const blocks: [string, [string, number][]][] = [["Time type", h.byTimeType], ["Billing", h.byBilling], ["Contract type", h.byContractType]];
  const total = h.total || 1;
  return (
    <section className="card p-4">
      <h2 className="font-semibold mb-3">Hours structure <span className="text-ink-3 font-normal text-[13px]">· {h.total.toFixed(1)} h logged</span></h2>
      {!h.total ? <p className="text-ink-3">No dated time in this period.</p> : <div className="grid sm:grid-cols-3 gap-4">{blocks.map(([title, rows]) => (
        <div key={title}><div className="label mb-1">{title}</div>{rows.map(([k, v]) => (
          <div key={k} className="text-[13px] py-0.5"><div className="flex justify-between"><span>{k}</span><span className="num">{v.toFixed(1)} h · {Math.round((v / total) * 100)}%</span></div>
            <div className="h-1.5 rounded-full bg-sunken overflow-hidden"><div className="h-full" style={{ width: `${(v / total) * 100}%`, background: "var(--primary)" }} /></div></div>))}</div>))}</div>}
    </section>
  );
}

/** Reports: per-technician output for the period. */
export function TechPerformance({ rows }: { rows: ReportData["techs"] }) {
  return (
    <section tabIndex={0} className="card overflow-x-auto">
      <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Technician performance</div>
      <table className="tbl text-[13px]"><thead><tr><th>Tech</th><th className="text-right">Jobs done</th><th className="text-right">Hours</th><th className="text-right">Billable</th><th className="text-right">Revenue</th><th className="text-right">$ / billable h</th><th className="text-right">Callbacks after</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.personId}><td>{r.name}</td><td className="text-right num">{r.jobs}</td><td className="text-right num">{r.hours.toFixed(1)}</td><td className="text-right num">{r.billPct == null ? "—" : pct(r.billPct)}</td>
          <td className="text-right num">{money(r.revenue)}</td><td className="text-right num">{r.perHour == null ? "—" : money(r.perHour)}</td><td className="text-right num" style={r.callbacksAfter ? { color: "var(--warn)" } : undefined}>{r.callbacksAfter}</td></tr>)}</tbody></table>
      <p className="px-4 py-2 text-[12px] text-ink-3">Revenue is each work order&apos;s billable value shared by hours logged. Callbacks after = later callback work orders at a site where this tech completed a job.</p>
    </section>
  );
}

/** Reports: headline KPIs against the previous period of the same length. */
export function KpiCompare({ cur, prev, days }: { cur: ReportSummary; prev: ReportSummary; days: number }) {
  const tile = (label: string, a: number | null, b: number | null, fmt: (n: number) => string, goodUp = true) => {
    const delta = a != null && b != null && b !== 0 ? (a - b) / Math.abs(b) : null;
    const good = delta == null ? null : goodUp ? delta >= 0 : delta <= 0;
    return (
      <div className="bg-surface p-3"><div className="label">{label}</div><div className="num text-[18px] font-semibold mt-0.5">{a == null ? "—" : fmt(a)}</div>
        <div className="text-[12px] flex items-center gap-1" style={{ color: good == null ? "var(--text-3)" : good ? "var(--ok)" : "var(--danger)" }}>
          {delta == null ? "no prior data" : <>{delta >= 0 ? <TrendingUp size={12} aria-hidden /> : <TrendingDown size={12} aria-hidden />}{delta >= 0 ? "+" : ""}{(delta * 100).toFixed(0)}% vs previous {days} days</>}</div></div>
    );
  };
  if (!prev.n && !prev.revenue && !prev.quotes) return <p className="text-[12.5px] text-ink-3 px-1">No work in the previous {days} days to compare with.</p>;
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
