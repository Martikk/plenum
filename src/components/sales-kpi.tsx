"use client";
/** Sales report by salesperson and KPI history (GPP "Sales Report" and "KPI Logs"). Server in API mode; browser in demo mode. */
import { useEffect, useMemo, useState } from "react";
import { Download, TrendingDown, TrendingUp } from "lucide-react";
import clsx from "clsx";
import { apiEnabled, reports } from "@/lib/api";
import { useStore } from "@/lib/store";
import { money, ymd } from "@/lib/logic";
import { downloadCSV } from "@/lib/csv";
import { computeKpis, computeSales, KPIS, type SalesRow } from "@/lib/reports";

const today = () => ymd(new Date());

export function SalesReport() {
  const s = useStore();
  const [asOf, setAsOf] = useState(today());
  const [server, setServer] = useState<{ rows?: SalesRow[]; error?: string } | null>(null);
  useEffect(() => { if (!apiEnabled) return; setServer(null); reports.sales(asOf).then((r) => setServer({ rows: r.rows })).catch((e) => setServer({ error: (e as Error).message })); }, [asOf]);
  const local = useMemo(() => (apiEnabled ? null : computeSales(s, asOf)), [s, asOf]);
  const rows = apiEnabled ? server?.rows : local;
  if (server?.error) return <p role="alert" style={{ color: "var(--danger)" }}>{server.error}</p>;
  if (!rows) return <p className="text-ink-3" role="status">Calculating…</p>;
  const sum = (k: keyof SalesRow) => rows.reduce((a, r) => a + (r[k] as number), 0);
  const delta = (a: number, b: number) => (b ? (a - b) / b : null);
  return (
    <section tabIndex={0} className="card overflow-x-auto">
      <div className="px-4 py-2 flex flex-wrap items-center gap-2 border-b border-line">
        <span className="font-semibold flex-1">Sales by salesperson — year to date</span>
        <label className="text-[13px] inline-flex items-center gap-1">As of <input type="date" className="field !h-8 !w-auto" value={asOf} onChange={(e) => e.target.value && setAsOf(e.target.value)} /></label>
        <button className="btn btn-sm" onClick={() => downloadCSV(`sales-${asOf}`, ["Salesperson", "Customers", "WO Service", "WO Maintenance", "WO Installation", "Open quotes", "Open quote value", "YTD", "YTD prior", "Last 12 months"],
          rows.map((r) => [r.rep, r.orgs, r.woService, r.woMaint, r.woInstall, r.openQuotes, r.openQuoteValue.toFixed(2), r.ytd.toFixed(2), r.ytdPrior.toFixed(2), r.revenue12m.toFixed(2)]), false)}><Download size={13} />CSV</button>
      </div>
      <table className="tbl text-[13px]">
        <thead><tr><th>Salesperson</th><th className="text-right">Customers</th><th className="text-right">WO service</th><th className="text-right">WO maint.</th><th className="text-right">WO install</th><th className="text-right">Open quotes</th><th className="text-right">YTD</th><th className="text-right">YTD prior</th><th className="text-right">vs prior</th><th className="text-right">Last 12 mo</th></tr></thead>
        <tbody>{rows.map((r) => { const d = delta(r.ytd, r.ytdPrior); return (
          <tr key={String(r.repId)}><td className={clsx("whitespace-nowrap", r.repId == null && "text-ink-3")}>{r.rep}</td>
            <td className="text-right num" title={r.orgNames.join("\n")}>{r.orgs}</td><td className="text-right num">{r.woService}</td><td className="text-right num">{r.woMaint}</td><td className="text-right num">{r.woInstall}</td>
            <td className="text-right num">{r.openQuotes}{r.openQuotes > 0 && <span className="text-ink-3"> · {money(r.openQuoteValue)}</span>}</td>
            <td className="text-right num font-medium">{money(r.ytd)}</td><td className="text-right num text-ink-2">{money(r.ytdPrior)}</td>
            <td className="text-right num" style={d == null ? undefined : { color: d >= 0 ? "var(--ok)" : "var(--danger)" }}>{d == null ? "—" : `${d >= 0 ? "+" : ""}${(d * 100).toFixed(0)}%`}</td>
            <td className="text-right num">{money(r.revenue12m)}</td></tr>); })}</tbody>
        <tfoot><tr className="font-semibold"><td>Total</td><td className="text-right num">{sum("orgs")}</td><td className="text-right num">{sum("woService")}</td><td className="text-right num">{sum("woMaint")}</td><td className="text-right num">{sum("woInstall")}</td><td className="text-right num">{sum("openQuotes")}</td>
          <td className="text-right num">{money(sum("ytd"))}</td><td className="text-right num">{money(sum("ytdPrior"))}</td><td /><td className="text-right num">{money(sum("revenue12m"))}</td></tr></tfoot>
      </table>
      <p className="px-4 py-2 text-[12px] text-ink-3">Credited through each contract&apos;s sales rep (set on the contract). Revenue = invoices sent or paid, by invoice date, credits netted, before tax. YTD prior = same dates last year.</p>
    </section>
  );
}

type Series = Record<string, { day: string; value: number | null }[]>;
const fmtK = (unit: string, v: number | null | undefined) => v == null ? "—" : unit === "pct" ? `${(v * 100).toFixed(1)}%` : unit === "ratio" ? v.toFixed(2) : unit === "money" ? money(v) : String(Math.round(v));

function Spark({ pts, w = 140, h = 34, big }: { pts: { day: string; value: number | null }[]; w?: number; h?: number; big?: boolean }) {
  const vals = pts.filter((p) => p.value != null) as { day: string; value: number }[];
  if (vals.length < 2) return <div className="text-[12px] text-ink-3" style={{ height: h }}>{vals.length ? "history starts today" : "no data"}</div>;
  const min = Math.min(...vals.map((p) => p.value)), max = Math.max(...vals.map((p) => p.value)); const span = max - min || 1;
  const t0 = Date.parse(vals[0].day), t1 = Date.parse(vals[vals.length - 1].day) || t0 + 1;
  const x = (d: string) => ((Date.parse(d) - t0) / (t1 - t0 || 1)) * (w - 4) + 2, y = (v: number) => h - 3 - ((v - min) / span) * (h - 6);
  return (
    <svg width="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{ height: h }} role="img" aria-label={`Trend from ${vals[0].day} to ${vals[vals.length - 1].day}`}>
      <polyline fill="none" stroke="var(--primary)" strokeWidth={big ? 1.5 : 1.4} vectorEffect="non-scaling-stroke" points={vals.map((p) => `${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ")} />
      {big && vals.map((p) => <circle key={p.day} cx={x(p.day)} cy={y(p.value)} r={1.6} fill="var(--primary)"><title>{p.day}: {p.value}</title></circle>)}
    </svg>
  );
}

export function KpiHistory() {
  const s = useStore();
  const [server, setServer] = useState<{ data?: Series; error?: string } | null>(null);
  const [pick, setPick] = useState<string>("margin30");
  useEffect(() => {
    if (!apiEnabled) return;
    reports.kpis(120).then((rows) => { const d: Series = {}; for (const r of rows) (d[r.kpi] ??= []).push({ day: r.day, value: r.value }); setServer({ data: d }); }).catch((e) => setServer({ error: (e as Error).message }));
  }, []);
  // Demo mode: window KPIs recomputed for each of the last 90 days, current-state KPIs for today only.
  const local = useMemo(() => {
    if (apiEnabled) return null;
    const d: Series = {};
    for (let i = 90; i >= 0; i--) {
      const day = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
      for (const [k, v] of Object.entries(computeKpis(s, day, i > 0))) (d[k] ??= []).push({ day, value: v ?? null });
    }
    return d;
  }, [s]);
  const data = apiEnabled ? server?.data : local;
  if (server?.error) return <p role="alert" style={{ color: "var(--danger)" }}>{server.error}</p>;
  if (!data) return <p className="text-ink-3" role="status">Loading KPI history…</p>;
  const sel = KPIS.find((k) => k.key === pick)!;
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {KPIS.map((k) => {
          const pts = data[k.key] ?? []; const cur = [...pts].reverse().find((p) => p.value != null)?.value ?? null;
          const ago = pts.find((p) => Date.parse(p.day) >= Date.now() - 31 * 864e5 && p.value != null)?.value ?? null;
          const d = cur != null && ago != null && cur !== ago ? cur - ago : null;
          const good = d == null || k.good === "none" ? null : k.good === "up" ? d > 0 : k.good === "down" ? d < 0 : Math.abs(cur! - 1) < Math.abs(ago! - 1);
          return (
            <button key={k.key} className={clsx("card p-3 text-left hover:border-primary transition-colors", pick === k.key && "ring-2 ring-[var(--primary)]")} onClick={() => setPick(k.key)} title={k.help} aria-pressed={pick === k.key}>
              <div className="label truncate">{k.label}</div>
              <div className="flex items-baseline gap-2"><span className="num text-[20px] font-semibold">{fmtK(k.unit, cur)}</span>
                {d != null && <span className="text-[12px] inline-flex items-center gap-0.5" style={{ color: good == null ? "var(--text-3)" : good ? "var(--ok)" : "var(--danger)" }}>{d > 0 ? <TrendingUp size={12} aria-hidden /> : <TrendingDown size={12} aria-hidden />}{k.unit === "pct" ? `${(d * 100).toFixed(1)} pts` : k.unit === "ratio" ? d.toFixed(2) : Math.round(d)} vs 30 d</span>}</div>
              <Spark pts={pts} />
            </button>);
        })}
      </div>
      <section className="card p-4">
        <h2 className="font-semibold">{sel.label}</h2>
        <p className="text-[12.5px] text-ink-3 mb-2">{sel.help} {sel.window ? "Recomputed for each past day." : "Recorded daily from the day history started."}</p>
        <Spark pts={data[sel.key] ?? []} w={600} h={140} big />
      </section>
    </div>
  );
}
