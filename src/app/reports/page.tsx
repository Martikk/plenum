"use client";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MaintenanceReports } from "@/components/maint-reports";
import { KpiHistory, SalesReport } from "@/components/sales-kpi";
import { AlertTriangle, ArrowUpRight, Download, Server } from "lucide-react";
import { PERSONAS, useStore } from "@/lib/store";
import { deriveStatus, money, quoteFollowUp } from "@/lib/logic";
import { apiEnabled, reports } from "@/lib/api";
import { confirmLate } from "@/lib/search-defs";
import { computeReport, reportDefaults, type ReportData } from "@/lib/reports";
import { downloadCSV } from "@/lib/csv";
import { Avatar, Chip, PageHeader } from "@/components/ui";
import { HoursMix, Trend } from "@/components/trend";
import { ContractReport, PayrollExport } from "@/components/wave6";
import { BillingPipeline, PmHealth, WorkBacklog } from "@/components/wave8";
import { HoursStructure, KpiCompare, TechPerformance } from "@/components/wave9";
import { ymd } from "@/lib/logic";
import { ReportAssistant } from "@/components/assistant";

type Range = 30 | 90 | 365 | "custom";

/** A headline number; with href it opens the records behind it in Advanced search. */
function Tile({ label, value, sub, href }: { label: string; value: string; sub?: React.ReactNode; href?: string }) {
  const body = <>
    <div className="label flex items-center gap-1">{label}{href && <ArrowUpRight size={12} className="text-ink-3" aria-hidden />}</div>
    <div className="num text-[26px] font-semibold mt-1 leading-tight">{value}</div>
    {sub && <div className="text-[12.5px] text-ink-3 mt-1">{sub}</div>}
  </>;
  return href ? <Link href={href} className="card p-4 block hover:border-primary hover:bg-primary-soft/40 transition-colors" aria-label={`${label}: ${value}. Show the records`}>{body}</Link> : <div className="card p-4">{body}</div>;
}

/** Horizontal bar, single hue; value text stays in ink tokens (dataviz rule). */
function Bar({ label, value, max, display, warn, title, threshold }: { label: React.ReactNode; value: number; max: number; display: string; warn?: boolean; title: string; threshold?: number }) {
  const w = max > 0 ? Math.max(0, value / max) : 0;
  return (
    <div className="grid grid-cols-[140px_1fr_96px] items-center gap-3 py-1.5 group" title={title}>
      <div className="truncate text-ink-2">{label}</div>
      <div className="relative h-5">
        <div className="absolute inset-y-0 left-0 rounded-r-[4px] transition-[filter] group-hover:brightness-110"
          style={{ width: `${w * 100}%`, background: warn ? "var(--warn)" : "var(--primary)", minWidth: value > 0 ? 3 : 0 }} />
        {threshold != null && <div className="absolute -inset-y-1 w-px bg-ink-3" style={{ left: `${(threshold / max) * 100}%` }} />}
      </div>
      <div className="num text-right font-medium inline-flex items-center justify-end gap-1">{warn && <AlertTriangle size={12} style={{ color: "var(--warn)" }} />}{display}</div>
    </div>
  );
}

function Panel({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4 min-w-0">
      <h2 className="font-semibold">{title}</h2>
      {sub && <p className="text-[12.5px] text-ink-3 mb-3">{sub}</p>}
      {children}
    </section>
  );
}

/** API mode: the server computes over all history (incl. archive). Demo mode: same function in the browser. */
function useReport(from: string, to: string) {
  const s = useStore();
  const [server, setServer] = useState<{ key: string; data?: ReportData & { workOrdersScanned?: number }; error?: string } | null>(null);
  const key = `${from}|${to}`;
  useEffect(() => {
    if (!apiEnabled || from > to) return;
    let live = true; setServer({ key });
    reports.get(from, to).then((data) => live && setServer({ key, data })).catch((e) => live && setServer({ key, error: (e as Error).message }));
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const local = useMemo(() => (apiEnabled || from > to ? null : computeReport(s, from, to, "browser")), [s, from, to]);
  if (!apiEnabled) return { data: local, loading: false, error: null };
  return { data: server?.key === key ? server.data ?? null : null, loading: !server || server.key !== key || (!server.data && !server.error), error: server?.key === key ? server.error ?? null : null };
}

function Overview({ tabs }: { tabs: React.ReactNode }) {
  const s = useStore();
  const [range, setRange] = useState<Range>(90);
  const [custom, setCustom] = useState(reportDefaults(90));
  const { from, to } = range === "custom" ? custom : reportDefaults(range);
  const { data: d, loading, error } = useReport(from, to);

  // This week's load is about the current schedule, not the period: computed from what's loaded.
  const techLoad = useMemo(() => {
    const now = new Date(); const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7)); monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday.getTime() + 7 * 864e5);
    return s.people.filter((p) => p.kind === "staff" && p.group !== "Office").map((p) => {
      const booked = s.workOrders.flatMap((w) => w.roles).filter((r) => r.personId === p.id && r.start && r.end && new Date(r.start) >= monday && new Date(r.start) < sunday)
        .reduce((a, r) => a + (new Date(r.end!).getTime() - new Date(r.start!).getTime()) / 36e5, 0);
      const logged = s.workOrders.flatMap((w) => w.time).filter((t) => t.personId === p.id && t.date && new Date(t.date) >= monday && new Date(t.date) < sunday).reduce((a, t) => a + t.hours, 0);
      return { p, booked, logged };
    });
  }, [s.workOrders, s.people]);

  const period = range === "custom" ? `${from} – ${to}` : range === 365 ? "12 months" : `${range} days`;
  const header = (
    <PageHeader title="Reports" sub="Work orders created in the selected period. Revenue = invoiced (finished jobs) or time-and-materials forecast (jobs in progress)."
      actions={<div className="flex flex-wrap items-center gap-1.5">
        {([30, 90, 365, "custom"] as Range[]).map((r) => <Chip key={r} active={range === r} onClick={() => setRange(r)}>{r === 365 ? "12 months" : r === "custom" ? "Custom" : `${r} days`}</Chip>)}
        {range === "custom" && <span className="inline-flex items-center gap-1 text-[13px]">
          <input type="date" className="field !h-8 !w-auto" aria-label="From" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} />–
          <input type="date" className="field !h-8 !w-auto" aria-label="To" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} /></span>}
      </div>} />
  );
  if (error) return <div className="space-y-4"><>{header}{tabs}</><p role="alert" style={{ color: "var(--danger)" }}>{error}</p></div>;
  if (!d) return <div className="space-y-4"><>{header}{tabs}</><p className="text-ink-3" role="status">{loading ? "Calculating…" : "Pick a period."}</p></div>;
  const sm = d.summary;
  const inPeriod = `/search?e=wo&f.created.from=${d.from.slice(0, 10)}&f.created.to=${d.to.slice(0, 10)}`;
  const maxType = Math.max(...d.byType.map((x) => x.gm ?? 0), d.marginThreshold * 1.5, 0.01);
  const funnel: [string, number][] = [["Drafted", sm.quotes], ["Priced & sent", sm.sent], ["Approved", sm.approved], ["Declined", sm.declined]];
  const maxFunnel = Math.max(...funnel.map((x) => x[1]), 1);
  const exportCsv = () => downloadCSV(`plenum-report-${d.from}-to-${d.to}`, ["Section", "Name", "Work orders", "Revenue", "GP%", "Hours", "Jobs done", "$/billable h"], [
    ["Summary", period, sm.n, sm.revenue.toFixed(2), sm.gm == null ? "" : (sm.gm * 100).toFixed(1), d.hours.total.toFixed(1), "", ""],
    ...d.byType.map((x) => ["Contract type", x.type, x.n, x.sell.toFixed(2), x.gm == null ? "" : (x.gm * 100).toFixed(1), "", "", ""]),
    ...d.byCustomer.map((x) => ["Customer", x.name, x.n, x.revenue.toFixed(2), x.gm == null ? "" : (x.gm * 100).toFixed(1), "", "", ""]),
    ...d.techs.map((x) => ["Technician", x.name, "", x.revenue.toFixed(2), "", x.hours.toFixed(1), x.jobs, x.perHour == null ? "" : x.perHour.toFixed(2)]),
    ...d.monthly.map((x) => ["Month", x.key, x.n, x.invoiced.toFixed(2), x.gm == null ? "" : (x.gm * 100).toFixed(1), "", "", ""]),
    ...(d.ops ? [["Pull-through", `${d.ops.pull.approved} of ${d.ops.pull.sent} quotes sent`, d.ops.pull.sent, d.ops.pull.approvedValue.toFixed(2), d.ops.pull.rate == null ? "" : (d.ops.pull.rate * 100).toFixed(1), "", "", ""],
      ...d.ops.times.map((x) => ["Average time", x.label, x.n, "", "", x.avgH == null ? "" : x.avgH.toFixed(1), "", ""]),
      ["WIP", "Open work orders not invoiced (cost incl. PST)", d.ops.wipN, d.ops.wip.toFixed(2), "", "", "", ""],
      ["Hours", "Estimated vs actual", "", "", "", `${d.ops.estH.toFixed(1)} / ${d.ops.actH.toFixed(1)}`, "", ""]] : []),
  ], false);

  return (
    <div className="space-y-4" aria-busy={loading}>
      <>{header}{tabs}</>
      <div className="flex flex-wrap items-center gap-3 -mt-2 text-[12.5px] text-ink-3">
        {d.source === "server" && <span className="inline-flex items-center gap-1"><Server size={13} aria-hidden />Calculated on the server from all history, including archived work{(d as { workOrdersScanned?: number }).workOrdersScanned != null ? ` (${(d as { workOrdersScanned?: number }).workOrdersScanned} work orders scanned)` : ""}.</span>}
        {loading && <span role="status">Updating…</span>}
        <button className="btn btn-sm ml-auto" onClick={exportCsv}><Download size={13} />Export CSV</button>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <Tile href={`${inPeriod}&f.kind=WO&f.bill=Billable`} label="Billable revenue" value={money(sm.revenue)} sub={`${sm.n} work orders`} />
        <Tile href={`${inPeriod}&f.kind=WO&f.bill=Billable&sort=gm`} label="Gross margin" value={sm.gm == null ? "—" : `${(sm.gm * 100).toFixed(1)}%`} sub={`Target ≥ ${(d.marginThreshold * 100).toFixed(0)}%`} />
        <Tile href={`${inPeriod}&f.kind=WO&f.open=yes`} label="Open work orders" value={String(sm.open)} />
        <Tile href={`${inPeriod}&f.kind=WO`} label="Request → scheduled" value={sm.respMedianH == null ? "—" : sm.respMedianH < 48 ? `${sm.respMedianH.toFixed(1)} h` : `${(sm.respMedianH / 24).toFixed(1)} d`} sub={`median of ${sm.respN}`} />
        <Tile href={`${inPeriod}&f.kind=WO&f.callback=yes`} label="Callbacks" value={String(sm.callbacks)} sub={sm.cbRate == null ? "—" : `${(sm.cbRate * 100).toFixed(1)}% of work orders`} />
        <Tile href={`${inPeriod}&f.kind=QO`} label="Quote win rate" value={sm.win == null ? "—" : `${(sm.win * 100).toFixed(0)}%`} sub={sm.approved + sm.declined ? `${sm.approved} of ${sm.approved + sm.declined} decided` : "no quotes decided"} />
      </div>

      <ReportAssistant from={from} to={to} />
      <KpiCompare cur={sm} prev={d.prev} days={d.days} />
      <Trend monthly={d.monthly} />
      <HoursMix monthly={d.monthly} />

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Gross margin by contract type" sub={d.byType.some((x) => x.threshold != null && x.threshold !== d.marginThreshold) ? "Line marks each type's threshold" : `Line marks the ${(d.marginThreshold * 100).toFixed(0)}% threshold`}>
          {d.byType.map((x) => (
            <Bar key={x.type} label={`${x.type} (${x.n})`} value={x.gm ?? 0} max={maxType} threshold={x.threshold ?? d.marginThreshold}
              display={x.gm == null ? "—" : `${(x.gm * 100).toFixed(1)}%`} warn={x.gm != null && x.gm < (x.threshold ?? d.marginThreshold)}
              title={`${x.type}: ${money(x.sell)} revenue, GP ${x.gm == null ? "n/a" : (x.gm * 100).toFixed(1) + "%"}`} />
          ))}
        </Panel>
        <Panel title="Quote pipeline" sub="Quotes created in the period">
          {funnel.map(([k, v]) => <Bar key={k} label={k} value={v} max={maxFunnel} display={String(v)} title={`${k}: ${v}`} />)}
          <QuoteBacklog />
        </Panel>
      </div>
      {d.ops && <Operations ops={d.ops} />}
      <MyQueues />

      <section className="card overflow-x-auto" tabIndex={0} aria-label="Customers by billable revenue">
        <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Customers <span className="ml-2 text-ink-3 font-normal text-[13px]">· by billable revenue in the period</span></div>
        {!d.byCustomer.length ? <p className="p-4 text-ink-3">No work orders in this period.</p> : (
          <table className="tbl text-[13px]"><thead><tr><th>Customer</th><th className="text-right">Work orders</th><th className="text-right">Revenue</th><th className="text-right">GP%</th></tr></thead>
            <tbody>{d.byCustomer.map((c) => (
              <tr key={c.orgId}><td><Link className="text-primary" href={`/orgs?id=${c.orgId}`}>{c.name}</Link></td><td className="text-right num">{c.n}</td><td className="text-right num">{money(c.revenue)}</td>
                <td className="text-right num" style={c.gm != null && c.gm < d.marginThreshold ? { color: "var(--warn)" } : undefined}>{c.gm == null ? "—" : `${(c.gm * 100).toFixed(1)}%`}</td></tr>))}</tbody></table>)}
      </section>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Technician load — this week" sub="Scheduled hours vs 40 h; logged hours from time entries">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Technician load this week"><table className="tbl">
            <thead><tr><th>Technician</th><th>Scheduled</th><th className="text-right">Logged</th></tr></thead>
            <tbody>{techLoad.map(({ p, booked, logged }) => (
              <tr key={p.id}>
                <td><span className="inline-flex items-center gap-2"><Avatar initials={p.initials} />{p.name}</span></td>
                <td>
                  <div className="flex items-center gap-2" title={`${booked.toFixed(1)} of 40 h scheduled`}>
                    <div className="relative h-2 w-32 rounded-full bg-sunken overflow-hidden">
                      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(1, booked / 40) * 100}%`, background: booked > 40 ? "var(--warn)" : "var(--primary)" }} />
                    </div>
                    <span className="num text-[12.5px]">{booked.toFixed(1)} h</span>
                  </div>
                </td>
                <td className="text-right num">{logged.toFixed(1)} h</td>
              </tr>))}
            </tbody>
          </table></div>
        </Panel>
        <Panel title="Jobs below margin threshold" sub="Worst first">
          {d.lowJobs.length === 0 ? <p className="text-ink-3">None. Every billable job is at or above target.</p> : (
            <table className="tbl"><thead><tr><th>WO</th><th>Building</th><th className="text-right">Revenue</th><th className="text-right">GP%</th></tr></thead>
              <tbody>{d.lowJobs.slice(0, 10).map((j) => (
                <tr key={j.id}>
                  <td><Link className="num text-primary font-medium" href={`/work-orders/view?id=${j.id}`}>{j.id}</Link></td>
                  <td className="truncate max-w-48">{j.building}</td>
                  <td className="text-right num">{money(j.sell)}</td>
                  <td className="text-right num font-medium" style={{ color: "var(--warn)" }}>{(j.margin * 100).toFixed(1)}%</td>
                </tr>))}
              </tbody></table>
          )}
        </Panel>
      </div>
      <div className="grid lg:grid-cols-2 gap-4 items-start"><WorkBacklog /><BillingPipeline /><PmHealth /></div>
      <HoursStructure h={d.hours} />
      <TechPerformance rows={d.techs} />
      <ContractReport from={from} to={to} />
      <PayrollExport from={range === 30 ? ymd(new Date(Date.now() - 14 * 864e5)) : from} to={to} />
      {d.callbacks.length > 0 && (
        <Panel title="Callbacks" sub="Return visits for the same problem, marked on the work order">
          <table className="tbl"><thead><tr><th>WO</th><th>Building</th><th>Request</th><th>Techs</th></tr></thead>
            <tbody>{d.callbacks.map((c) => (
              <tr key={c.id}><td><Link className="num text-primary font-medium" href={`/work-orders/view?id=${c.id}`}>{c.id}</Link></td><td>{c.building}</td>
                <td className="truncate max-w-80">{c.request}</td><td className="text-ink-2">{c.techs}</td></tr>))}</tbody></table>
        </Panel>
      )}
    </div>
  );
}

const hrs = (h: number | null) => (h == null ? "—" : h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} d`);
/** Pull-through, average times between milestones, WIP and estimated vs actual hours (T-27). */
function Operations({ ops }: { ops: NonNullable<ReportData["ops"]> }) {
  const p = ops.pull; const maxT = Math.max(...ops.times.map((x) => x.avgH ?? 0), 1);
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Panel title="Quote pull-through" sub="Quotes sent in the period: approved ÷ sent">
        <div className="grid grid-cols-3 gap-3 mb-3" aria-label="Pull-through">
          <div><div className="label">Pull-through</div><div className="num text-[22px] font-semibold">{p.rate == null ? "—" : `${(p.rate * 100).toFixed(0)}%`}</div><div className="text-[12px] text-ink-3">{p.approved} of {p.sent} sent</div></div>
          <div><div className="label">Approved value</div><div className="num text-[22px] font-semibold">{money(p.approvedValue)}</div></div>
          <div><div className="label">Waiting / declined</div><div className="num text-[22px] font-semibold">{p.waiting} / {p.declined}</div></div>
        </div>
        {p.byReason.length > 0 && <table className="tbl text-[13px]" aria-label="Declined by reason"><thead><tr><th>Declined because</th><th className="text-right">Quotes</th></tr></thead>
          <tbody>{p.byReason.map(([r, n]) => <tr key={r}><td>{r}</td><td className="text-right num">{n}</td></tr>)}</tbody></table>}
      </Panel>
      <Panel title="Average times" sub="Between milestones, work orders created in the period">
        {ops.times.map((x) => <Bar key={x.key} label={x.label} value={x.avgH ?? 0} max={maxT} display={`${hrs(x.avgH)}${x.n ? ` · ${x.n}` : ""}`} title={`${x.label}: ${hrs(x.avgH)} average over ${x.n}`} />)}
        <div className="grid grid-cols-2 gap-3 mt-3 text-[13px]">
          <div aria-label="Work in progress"><div className="label">WIP now</div><div className="num font-semibold text-[18px]">{money(ops.wip)}</div><div className="text-ink-3 text-[12px]">{ops.wipN} open work orders not invoiced · cost incl. PST</div></div>
          <div aria-label="Estimated vs actual hours"><div className="label">Estimated vs actual</div><div className="num font-semibold text-[18px]">{ops.estH.toFixed(1)} h / {ops.actH.toFixed(1)} h</div><div className="text-ink-3 text-[12px]">quoted vs logged</div></div>
        </div>
      </Panel>
    </div>
  );
}

/** GPP's status table: open work in each state, assigned to the signed-in person vs everyone (D-16). */
function MyQueues() {
  const s = useStore(); const me = PERSONAS[s.persona]?.personId;
  const open = s.workOrders.filter((w) => !w.closed);
  type W = (typeof open)[number];
  const mine = (w: W | undefined) => !!w && me != null && w.roles.some((r) => r.personId === me && r.status !== "Complete" && r.status !== "Declined");
  const fu = s.settings.quoteFollowUpDays ?? 7;
  const wo = (label: string, href: string, f: (w: W) => boolean): [string, string, number, number] => { const all = open.filter(f); return [label, href, all.filter(mine).length, all.length]; };
  const types = [...new Set(open.filter((w) => w.kind === "WO").map((w) => s.contracts.find((c) => c.id === w.contractId)?.type).filter((x): x is NonNullable<typeof x> => !!x))].sort();
  const lateRoles = open.flatMap((w) => w.roles.filter((r) => confirmLate(r)).map((r) => ({ w, r })));
  const invs = (st: string): [string, string, number, number] => { const all = s.invoices.filter((i) => i.status === st); return [`Invoices · ${st}`, `/search?e=invoice&f.status=${encodeURIComponent(st)}`, all.filter((i) => mine(s.workOrders.find((w) => w.id === i.woId))).length, all.length]; };
  const rows: [string, string, number, number][] = [
    wo("Quotes open", "/search?e=wo&f.kind=QO", (w) => w.kind === "QO"),
    wo("Quotes not sent after 5 days", "/search?e=wo&f.followup=stale-draft", (w) => quoteFollowUp(w, fu) === "stale-draft"),
    wo("Quotes needing follow-up", "/search?e=wo&f.followup=chase", (w) => quoteFollowUp(w, fu) === "chase"),
    ["Date confirmations overdue", "/search?e=role&f.confirm=late", lateRoles.filter(({ r }) => r.personId === me).length, lateRoles.length],
    ...(["Unassigned", "Assigned", "Responding", "Incomplete", "Complete"] as const).map((st) => wo(`Work orders ${st.toLowerCase()}`, `/search?e=wo&f.kind=WO&f.status=${st}`, (w) => w.kind === "WO" && deriveStatus(w) === st)),
    ...types.map((t) => wo(`Active work orders · ${t}`, `/search?e=wo&f.kind=WO&f.ctype=${encodeURIComponent(t)}`, (w) => w.kind === "WO" && s.contracts.find((c) => c.id === w.contractId)?.type === t)),
    ...["Draft", "Review Reqd", "Changes Reqd", "Approved"].map(invs),
  ];
  return (
    <Panel title="My queues" sub="Open work right now: assigned to you and in total">
      <table className="tbl text-[13px]" aria-label="My queues"><thead><tr><th>Queue</th><th className="text-right">Assigned to you</th><th className="text-right">Total</th></tr></thead>
        <tbody>{rows.map(([label, href, m, all]) => (
          <tr key={label}><td><Link className="text-primary" href={href}>{label}</Link></td><td className="text-right num">{m}</td><td className="text-right num">{all}</td></tr>))}</tbody></table>
    </Panel>
  );
}

const TABS = [["overview", "Overview"], ["maintenance", "Maintenance"], ["sales", "Sales"], ["kpi", "KPI history"]] as const;
type T = (typeof TABS)[number][0];
function ReportsTabs() {
  const sp = useSearchParams(); const router = useRouter();
  const tab = (TABS.some(([k]) => k === sp.get("tab")) ? sp.get("tab") : "overview") as T;
  // Report switcher sits under the page title.
  const tabs = <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reports">
    {TABS.map(([k, l]) => <Chip key={k} active={tab === k} onClick={() => router.replace(k === "overview" ? "/reports" : `/reports?tab=${k}`)}>{l}</Chip>)}
  </div>;
  return (
    <div className="space-y-4">
      {tab === "overview" ? <Overview tabs={tabs} /> : <>
        <PageHeader title={`Reports · ${TABS.find(([k]) => k === tab)![1]}`} sub={tab === "maintenance" ? "Premiums, planned hours and monthly tracking of maintenance profiles." : tab === "sales" ? "Customers, work and revenue credited to each salesperson." : "Key indicators recorded every day, so you can see the trend."} />
        {tabs}
        {tab === "maintenance" && <MaintenanceReports />}{tab === "sales" && <SalesReport />}{tab === "kpi" && <KpiHistory />}
      </>}
    </div>
  );
}
export default function Reports() { return <Suspense><ReportsTabs /></Suspense>; }

/** M-548: GPP Quote Pipeline extras — open quotes not sent after 5 days, and PM proposals waiting on the customer. Now, not per period. */
function QuoteBacklog() {
  const wos = useStore((s) => s.workOrders);
  const stale = wos.filter((q) => quoteFollowUp(q) === "stale-draft").length;
  const pm = wos.filter((q) => q.kind === "QO" && !q.closed && q.pmProposal && q.quoteStatus !== "Approved" && q.quoteStatus !== "Declined").length;
  return (
    <ul className="mt-3 pt-2 border-t border-line text-[13px] space-y-1" aria-label="Quotes needing attention now">
      <li><Link className="text-primary" href="/search?e=wo&f.followup=stale-draft">Not sent after 5 days</Link>: <span className="num font-medium">{stale}</span></li>
      <li><Link className="text-primary" href="/quotes">PM proposals awaiting a decision</Link>: <span className="num font-medium">{pm}</span></li>
    </ul>
  );
}
