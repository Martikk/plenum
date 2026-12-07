"use client";
import { money, MARGIN_THRESHOLD } from "@/lib/logic";
import type { ReportData } from "@/lib/reports";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 12-month revenue (invoiced, credits netted) and GP% (billable WOs by creation month). Two charts, one axis each. */
export function Trend({ monthly }: { monthly: ReportData["monthly"] }) {
  const data = monthly.map((m) => { const [y, mo] = m.key.split("-").map(Number); return { key: m.key, label: MON[mo - 1], year: y, revenue: m.invoiced, gm: m.gm }; });
  const W = 560, H = 160, P = { l: 44, r: 8, t: 10, b: 22 };
  const iw = W - P.l - P.r, ih = H - P.t - P.b, bw = iw / 12;
  const maxRev = Math.max(1, ...data.map((d) => d.revenue));
  const mag = Math.pow(10, Math.floor(Math.log10(maxRev)));
  const niceMax = Math.ceil(maxRev / mag) * mag;
  const gmVals = data.map((d) => d.gm).filter((x): x is number => x != null);
  const gmMax = Math.max(0.6, ...gmVals), gmMin = Math.min(0, ...gmVals);
  const gy = (v: number) => P.t + ih - ((v - gmMin) / (gmMax - gmMin)) * ih;
  const pts = data.map((d, i) => (d.gm == null ? null : ([P.l + bw * i + bw / 2, gy(d.gm)] as const)));
  let path = "";
  pts.forEach((p, i) => { if (p) path += `${path && pts[i - 1] ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`; });

  const xAxis = data.map((d, i) => <text key={d.key} x={P.l + bw * i + bw / 2} y={H - 6} textAnchor="middle" fontSize="10.5" fill="var(--text-3)">{d.label}</text>);
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <section className="card p-4">
        <h2 className="font-semibold">Invoiced revenue, 12 months to {data[data.length - 1]?.label} {data[data.length - 1]?.year}</h2>
        <p className="text-[12.5px] text-ink-3 mb-2">Sent and paid invoices by invoice date, credits netted. CAD, before GST.</p>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Monthly invoiced revenue">
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={P.l} x2={W - P.r} y1={P.t + ih * (1 - f)} y2={P.t + ih * (1 - f)} stroke="var(--border)" />
              <text x={P.l - 6} y={P.t + ih * (1 - f) + 3.5} textAnchor="end" fontSize="10.5" fill="var(--text-3)">{f === 0 ? "0" : `$${((niceMax * f) / 1000).toFixed(0)}k`}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const h = (d.revenue / niceMax) * ih;
            return (
              <g key={d.key}>
                <title>{`${d.label} ${d.year}: ${money(d.revenue)}`}</title>
                <rect x={P.l + bw * i + bw * 0.2} y={P.t + ih - h} width={bw * 0.6} height={Math.max(h, d.revenue ? 1 : 0)} rx={3} fill="var(--primary)" />
                <rect x={P.l + bw * i} y={P.t} width={bw} height={ih} fill="transparent" />
              </g>
            );
          })}
          {xAxis}
        </svg>
      </section>
      <section className="card p-4">
        <h2 className="font-semibold">Gross margin by month</h2>
        <p className="text-[12.5px] text-ink-3 mb-2">Billable work orders by month created. Dashed line: {Math.round(MARGIN_THRESHOLD * 100)}% threshold.</p>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Monthly gross margin percent">
          {[gmMin, (gmMin + gmMax) / 2, gmMax].map((v) => (
            <g key={v}>
              <line x1={P.l} x2={W - P.r} y1={gy(v)} y2={gy(v)} stroke="var(--border)" />
              <text x={P.l - 6} y={gy(v) + 3.5} textAnchor="end" fontSize="10.5" fill="var(--text-3)">{Math.round(v * 100)}%</text>
            </g>
          ))}
          <line x1={P.l} x2={W - P.r} y1={gy(MARGIN_THRESHOLD)} y2={gy(MARGIN_THRESHOLD)} stroke="var(--warn)" strokeDasharray="4 3" />
          <path d={path} fill="none" stroke="var(--primary)" strokeWidth={2} />
          {pts.map((p, i) => p && (
            <g key={i}>
              <title>{`${data[i].label} ${data[i].year}: ${(data[i].gm! * 100).toFixed(1)}%`}</title>
              <circle cx={p[0]} cy={p[1]} r={4.5} fill={data[i].gm! < MARGIN_THRESHOLD ? "var(--warn)" : "var(--primary)"} stroke="var(--surface)" strokeWidth={2} />
            </g>
          ))}
          {xAxis}
        </svg>
        {gmVals.length === 0 && <p className="text-ink-3 text-[13px]">No billable work orders in this period.</p>}
      </section>
    </div>
  );
}

/** GPP "Billable Hours Mix Per Month": billable hours logged each month, split Service / Maintenance / Install. */
export function HoursMix({ monthly }: { monthly: ReportData["monthly"] }) {
  if (!monthly.some((m) => m.billHrs)) return null;   // report from a server that doesn't compute it yet
  const TYPES = [["Service", "var(--primary)"], ["Maintenance", "var(--s-responding)"], ["Installation", "var(--s-posted)"]] as const;
  const rows = monthly.map((m) => { const [y, mo] = m.key.split("-").map(Number); const h = m.billHrs ?? { Service: 0, Maintenance: 0, Installation: 0 }; return { key: m.key, label: `${MON[mo - 1]} ${y}`, h, total: h.Service + h.Maintenance + h.Installation }; });
  const max = Math.max(1, ...rows.map((r) => r.total));
  const f = (n: number) => (n ? n.toLocaleString("en-CA", { maximumFractionDigits: 1 }) : "");
  return (
    <section className="card p-4" aria-label="Billable hours by month">
      <h2 className="font-semibold">Billable hours by month</h2>
      <p className="text-[12.5px] text-ink-3 mb-2">Hours on billable work orders by the date they were logged, split into service, maintenance and install.</p>
      <div className="flex flex-wrap gap-3 text-[12px] mb-2">{TYPES.map(([t, c]) => <span key={t} className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: c }} aria-hidden />{t}</span>)}</div>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Hours by month">
        <table className="tbl text-[13px]">
          <thead><tr><th>Month</th>{TYPES.map(([t]) => <th key={t} className="text-right">{t === "Installation" ? "Install" : t}</th>)}<th className="text-right">Total</th><th className="w-[40%]"><span className="sr-only">Mix</span></th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.key}><td className="whitespace-nowrap">{r.label}</td>{TYPES.map(([t]) => <td key={t} className="text-right num">{f(r.h[t])}</td>)}<td className="text-right num font-medium">{f(r.total)}</td>
              <td><div className="flex h-2.5 rounded-full overflow-hidden bg-sunken" style={{ width: `${(r.total / max) * 100}%` }} aria-hidden>{TYPES.map(([t, c]) => r.h[t] > 0 && <div key={t} style={{ width: `${(r.h[t] / r.total) * 100}%`, background: c }} />)}</div></td></tr>))}</tbody>
          <tfoot><tr className="font-semibold"><td>12 months</td>{TYPES.map(([t]) => <td key={t} className="text-right num">{f(rows.reduce((a, r) => a + r.h[t], 0))}</td>)}<td className="text-right num">{f(rows.reduce((a, r) => a + r.total, 0))}</td><td /></tr></tfoot>
        </table>
      </div>
    </section>);
}
