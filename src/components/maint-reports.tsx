"use client";
/** Maintenance reports (GPP "Maintenance Reports"): premiums by month, hours by profile and by tech, monthly tracking. */
import { BuildingLink } from "@/components/building-ui";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, Download } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { useArchive, useArchiveCutoff } from "@/lib/archive";
import { deriveStatus, money2 } from "@/lib/logic";
import { downloadCSV } from "@/lib/csv";
import { Chip } from "@/components/ui";
import type { MaintProfile } from "@/lib/types";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
type View = "premiums" | "profiles" | "techs" | "tracking";
const h1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-CA");

export function MaintenanceReports() {
  const s = useStore(); const L = useLookups();
  const [view, setView] = useState<View>("premiums");
  const now = new Date();
  const [ym, setYm] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
  const profiles = s.profiles.filter((p) => p.active);
  const visits = (p: MaintProfile) => p.months.length;

  const premiums = useMemo(() => {
    const byC = new Map<number, { cid: number; months: number[]; annual: number; noPrice: number }>();
    for (const p of profiles) {
      const r = byC.get(p.contractId) ?? { cid: p.contractId, months: Array(12).fill(0), annual: 0, noPrice: 0 };
      if (p.price == null) r.noPrice++;
      else for (const m of p.months) { r.months[m - 1] += p.price; r.annual += p.price; }
      byC.set(p.contractId, r);
    }
    return [...byC.values()].sort((a, b) => b.annual - a.annual);
  }, [profiles]);
  const techHours = useMemo(() => {
    const t = new Map<number, number[]>();
    for (const p of profiles) { const share = p.techIds.length ? p.hours / p.techIds.length : 0; for (const id of p.techIds) { const row = t.get(id) ?? Array(12).fill(0); for (const m of p.months) row[m - 1] += share; t.set(id, row); } }
    return [...t.entries()].map(([id, months]) => ({ id, months, total: months.reduce((a, b) => a + b, 0) })).sort((a, b) => b.total - a.total);
  }, [profiles]);

  // Tracking: which profiles were due in the month and what happened (older months may need the archive)
  const cutoff = useArchiveCutoff();
  const monthStart = `${ym}-01`; const monthEnd = `${ym}-31`;
  useArchive(cutoff && monthStart < cutoff ? { from: monthStart, to: monthEnd, limit: 2000 } : null);
  const [y, m] = ym.split("-").map(Number);
  const tracking = profiles.filter((p) => p.months.includes(m)).map((p) => {
    const wo = s.workOrders.find((w) => w.profileId === p.id && w.createdAt.slice(0, 7) === ym);
    const est = wo ? wo.quotedTime.reduce((a, t) => a + t.hours, 0) || p.hours : p.hours;
    const act = wo ? wo.time.reduce((a, t) => a + t.hours, 0) : 0;
    return { p, wo, est, act, status: wo ? deriveStatus(wo) : p.generated.includes(ym) ? "Generated (archived)" : "Not generated" };
  });
  const totalCols = (rows: number[][]) => rows.reduce((a, r) => a.map((x, i) => x + r[i]), Array(12).fill(0));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Maintenance report">
        {([["premiums", "Maintenance premiums"], ["profiles", "Hours / profiles"], ["techs", "Hours / techs"], ["tracking", "Maintenance tracking"]] as [View, string][]).map(([k, l]) => <Chip key={k} active={view === k} onClick={() => setView(k)}>{l}</Chip>)}
      </div>

      {view === "premiums" && (
        <section tabIndex={0} className="card overflow-x-auto">
          <div className="px-4 py-2 flex items-center border-b border-line"><span className="font-semibold flex-1">Maintenance premiums by month</span>
            <button className="btn btn-sm" onClick={() => downloadCSV("maintenance-premiums", ["Contract", "Customer", "Annual fee", ...MON], premiums.map((r) => [r.cid, L.org(L.contract(r.cid)?.orgId)?.name, r.annual.toFixed(2), ...r.months.map((x) => x.toFixed(2))]))}><Download size={13} />CSV</button></div>
          <table className="tbl text-[13px]">
            <thead><tr><th>Contract</th><th className="text-right">Annual fee</th>{MON.map((x) => <th key={x} className="text-right">{x}</th>)}</tr></thead>
            <tbody>{premiums.map((r) => { const c = L.contract(r.cid); return (
              <tr key={r.cid}><td className="whitespace-nowrap"><Link className="text-primary" href={`/contracts/view?id=${r.cid}`}>#{r.cid}</Link> {L.org(c?.orgId)?.name}{r.noPrice > 0 && <span className="ml-1 text-[11.5px]" style={{ color: "var(--warn)" }} title="Profiles without a price per visit are not counted"><AlertTriangle size={11} className="inline -mt-0.5" /> {r.noPrice} without price</span>}</td>
                <td className="text-right num font-medium">{money2(r.annual)}</td>{r.months.map((x, i) => <td key={i} className="text-right num">{x ? money2(x) : ""}</td>)}</tr>); })}</tbody>
            <tfoot><tr className="font-semibold"><td>Total</td><td className="text-right num">{money2(premiums.reduce((a, r) => a + r.annual, 0))}</td>{totalCols(premiums.map((r) => r.months)).map((x, i) => <td key={i} className="text-right num">{money2(x)}</td>)}</tr></tfoot>
          </table>
          <p className="px-4 py-2 text-[12px] text-ink-3">Price per visit from each active maintenance profile, in the months it visits. Set prices on the Maintenance page.</p>
        </section>
      )}

      {view === "profiles" && (
        <section tabIndex={0} className="card overflow-x-auto">
          <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Maintenance hours by profile</div>
          <table className="tbl text-[13px]">
            <thead><tr><th>Profile</th><th>Months</th><th className="text-right">Hours / visit</th><th className="text-right">Visits / yr</th><th className="text-right">Hours / yr</th><th className="text-right">Price / visit</th><th className="text-right">$ / hour</th><th>Techs</th></tr></thead>
            <tbody>{[...profiles].sort((a, b) => b.hours * visits(b) - a.hours * visits(a)).map((p) => (
              <tr key={p.id}><td><Link className="text-primary" href="/maintenance">{p.name}</Link></td><td className="whitespace-nowrap">{p.months.map((x) => MON[x - 1]).join(", ")}</td>
                <td className="text-right num">{h1(p.hours)}</td><td className="text-right num">{visits(p)}</td><td className="text-right num font-medium">{h1(p.hours * visits(p))}</td>
                <td className="text-right num">{p.price != null ? money2(p.price) : "—"}</td><td className="text-right num">{p.price != null && p.hours ? money2(p.price / p.hours) : "—"}</td>
                <td>{p.techIds.map((id) => L.person(id)?.initials).join(", ")}</td></tr>))}</tbody>
            <tfoot><tr className="font-semibold"><td colSpan={4}>Total</td><td className="text-right num">{h1(profiles.reduce((a, p) => a + p.hours * visits(p), 0))}</td><td colSpan={3} /></tr></tfoot>
          </table>
        </section>
      )}

      {view === "techs" && (
        <section tabIndex={0} className="card overflow-x-auto">
          <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Planned maintenance hours by technician</div>
          <table className="tbl text-[13px]">
            <thead><tr><th>Technician</th>{MON.map((x) => <th key={x} className="text-right">{x}</th>)}<th className="text-right">Total</th></tr></thead>
            <tbody>{techHours.map((r) => <tr key={r.id}><td className="whitespace-nowrap">{L.person(r.id)?.name}</td>{r.months.map((x, i) => <td key={i} className="text-right num">{x ? h1(x) : ""}</td>)}<td className="text-right num font-medium">{h1(r.total)}</td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td>Total</td>{totalCols(techHours.map((r) => r.months)).map((x, i) => <td key={i} className="text-right num">{h1(x)}</td>)}<td className="text-right num">{h1(techHours.reduce((a, r) => a + r.total, 0))}</td></tr></tfoot>
          </table>
          <p className="px-4 py-2 text-[12px] text-ink-3">Hours per visit shared equally among the profile&apos;s technicians.</p>
        </section>
      )}

      {view === "tracking" && (
        <section tabIndex={0} className="card overflow-x-auto">
          <div className="px-4 py-2 flex flex-wrap items-center gap-2 border-b border-line">
            <span className="font-semibold flex-1">Maintenance tracking — {MON[m - 1]} {y}</span>
            <input type="month" className="field !h-8 !w-auto" aria-label="Month" value={ym} onChange={(e) => e.target.value && setYm(e.target.value)} />
          </div>
          {tracking.length === 0 ? <p className="p-4 text-ink-3">No maintenance due this month.</p> : (
            <table className="tbl text-[13px]">
              <thead><tr><th>Profile</th><th>Building</th><th>Techs</th><th>WO</th><th>Status</th><th className="text-right">Est h</th><th className="text-right">Actual h</th><th className="text-right">Price</th></tr></thead>
              <tbody>{tracking.map(({ p, wo, est, act, status }) => (
                <tr key={p.id}><td>{p.name}</td><td><BuildingLink id={p.buildingId} /></td><td>{p.techIds.map((id) => L.person(id)?.initials).join(", ")}</td>
                  <td>{wo ? <Link className="num text-primary font-medium" href={`/work-orders/view?id=${wo.id}`}>{wo.id}</Link> : "—"}</td>
                  <td style={!wo ? { color: "var(--warn)" } : undefined}>{status}</td>
                  <td className="text-right num">{h1(est)}</td><td className="text-right num" style={act > est ? { color: "var(--warn)" } : undefined}>{h1(act)}</td><td className="text-right num">{p.price != null ? money2(p.price) : "—"}</td></tr>))}</tbody>
              <tfoot><tr className="font-semibold"><td colSpan={5}>{tracking.length} visits · {tracking.filter((t) => t.wo).length} generated · {tracking.filter((t) => t.wo && ["Complete", "Closed"].includes(t.status)).length} done</td>
                <td className="text-right num">{h1(tracking.reduce((a, t) => a + t.est, 0))}</td><td className="text-right num">{h1(tracking.reduce((a, t) => a + t.act, 0))}</td><td className="text-right num">{money2(tracking.reduce((a, t) => a + (t.p.price ?? 0), 0))}</td></tr></tfoot>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
