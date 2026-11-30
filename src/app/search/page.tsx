"use client";
import { apiEnabled } from "@/lib/api";
import { useArchive } from "@/lib/archive";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, RotateCcw } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { deriveStatus, economics, fmtDate, money } from "@/lib/logic";
import { downloadCSV } from "@/lib/csv";
import { Field, PageHeader, QuoteStatusBadge, UrgencyTag, WOStatusBadge } from "@/components/ui";

const KEYS = ["q", "unit", "kind", "status", "type", "org", "building", "tech", "urgency", "from", "to", "po", "bill", "minGm", "maxGm"] as const;
type Key = (typeof KEYS)[number];
const STATUSES = ["Unassigned", "Assigned", "Responding", "Incomplete", "Complete", "Closed"];

/** Advanced search: every field as a filter, state kept in the URL so a search can be bookmarked or shared. */
function Search() {
  const s = useStore(); const L = useLookups();
  const sp = useSearchParams(); const router = useRouter();
  const init = Object.fromEntries(KEYS.map((k) => [k, sp.get(k) ?? ""])) as Record<Key, string>;
  const [f, setF] = useState(init);
  const set = (k: Key, v: string) => { const n = { ...f, [k]: v }; setF(n); const p = new URLSearchParams(); for (const key of KEYS) if (n[key]) p.set(key, n[key]); router.replace(`/search${p.toString() ? `?${p}` : ""}`); };
  const techs = s.people.filter((p) => p.kind === "staff" && p.group !== "Office");

  // Older work orders are searched on the server and merged in.
  const [all, setAll] = useState(false);
  const archQ = f.q.trim().length >= 3 ? f.q.trim() : undefined;
  const arch = useArchive(all ? { from: "2000-01-01", limit: 5000 } : archQ || f.from || f.building || f.org ? { q: archQ, from: f.from || undefined, to: f.to || undefined, buildingId: f.building ? Number(f.building) : undefined, orgId: f.org ? Number(f.org) : undefined, limit: 2000 } : null);
  const rows = useMemo(() => {
    const qq = f.q.trim().toLowerCase();
    return s.workOrders.filter((w) => {
      if (f.kind && w.kind !== f.kind) return false;
      if (f.status && (w.kind === "QO" ? w.quoteStatus : deriveStatus(w)) !== f.status) return false;
      const c = L.contract(w.contractId);
      if (f.type && c?.type !== f.type) return false;
      if (f.unit && c?.businessUnit !== f.unit) return false;
      if (f.org && String(w.orgId) !== f.org) return false;
      if (f.building && String(w.buildingId) !== f.building) return false;
      if (f.tech && !w.roles.some((r) => String(r.personId) === f.tech) && !w.time.some((t) => String(t.personId) === f.tech)) return false;
      if (f.urgency && w.urgency !== f.urgency) return false;
      if (f.bill && w.billType !== f.bill) return false;
      const d = w.createdAt.slice(0, 10);
      if (f.from && d < f.from) return false;
      if (f.to && d > f.to) return false;
      if (f.po && !(w.po ?? "").toLowerCase().includes(f.po.toLowerCase())) return false;
      if ((f.minGm || f.maxGm) && c) {
        const e = economics(w, c, s.people, s.invoices); const m = w.kind === "QO" ? e.quote.margin : e.actual.margin;
        if (m == null) return false;
        if (f.minGm && m * 100 < Number(f.minGm)) return false;
        if (f.maxGm && m * 100 > Number(f.maxGm)) return false;
      }
      if (qq) {
        const hay = [w.id, w.name, w.customerRequest, w.workPerformed, w.workRecommended, w.internalInstructions, w.po, L.building(w.buildingId)?.name, L.building(w.buildingId)?.address, L.org(w.orgId)?.name,
          ...w.materials.map((m) => m.item), ...w.history.filter((h) => h.kind === "Note").map((h) => h.text)].join(" ").toLowerCase();
        if (!qq.split(/\s+/).every((t) => hay.includes(t))) return false;
      }
      return true;
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [f, s.workOrders, s.people, s.invoices, L]);

  const active = KEYS.filter((k) => f[k]).length;
  const sel = (k: Key, label: string, opts: [string, string][]) => (
    <Field label={label}><select className="field" value={f[k]} onChange={(e) => set(k, e.target.value)}><option value="">Any</option>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
  );
  return (
    <div className="space-y-4">
      <PageHeader title="Advanced search" sub="Combine any fields. Text matches request, work performed, notes, materials, PO, site and customer. The URL keeps the search, so you can bookmark or share it." />
      <div className="card p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Field label="Text" className="sm:col-span-2"><input className="field" value={f.q} onChange={(e) => set("q", e.target.value)} placeholder="e.g. compressor larch" /></Field>
        {sel("kind", "Record", [["WO", "Work orders"], ["QO", "Quotes"]])}
        {sel("status", "Status", [...STATUSES, "Draft", "Pricing", "Sent", "Approved", "Declined"].map((x) => [x, x]))}
        {sel("type", "Contract type", [["Service", "Service"], ["Maintenance", "Maintenance"], ["Installation", "Installation"]])}
        {(s.settings.businessUnits ?? []).length > 0 && sel("unit", "Business unit", (s.settings.businessUnits ?? []).map((u) => [u, u]))}
        {sel("org", "Customer", s.orgs.map((o) => [String(o.id), o.name]))}
        {sel("building", "Building", s.buildings.filter((b) => !f.org || String(b.orgId) === f.org).map((b) => [String(b.id), b.name]))}
        {sel("tech", "Technician", techs.map((p) => [String(p.id), p.name]))}
        {sel("urgency", "Urgency", [["High", "High"], ["Medium", "Medium"], ["Low", "Low"]])}
        {sel("bill", "Billing", ["Billable", "Non-Billable All-Inclusive", "Non-Billable Warranty", "Non-Billable Training", "Non-Billable Other"].map((x) => [x, x]))}
        <Field label="Created from"><input type="date" className="field" value={f.from} onChange={(e) => set("from", e.target.value)} /></Field>
        <Field label="Created to"><input type="date" className="field" value={f.to} onChange={(e) => set("to", e.target.value)} /></Field>
        <Field label="PO contains"><input className="field font-mono" value={f.po} onChange={(e) => set("po", e.target.value)} /></Field>
        <Field label="GM % between"><div className="flex gap-1.5"><input className="field num" placeholder="min" value={f.minGm} onChange={(e) => set("minGm", e.target.value)} /><input className="field num" placeholder="max" value={f.maxGm} onChange={(e) => set("maxGm", e.target.value)} /></div></Field>
      </div>
      <div className="card overflow-x-auto">
        <div className="px-4 h-11 flex items-center gap-2 border-b border-line">
          <span className="font-semibold">{rows.length} result{rows.length === 1 ? "" : "s"}</span>
          {arch.loading && <span className="text-[13px] text-ink-3">· searching older records…</span>}
          {apiEnabled && !all && <button className="btn btn-sm" onClick={() => setAll(true)} title="Load every older work order into this search">Include all history</button>}{active > 0 && <span className="text-ink-3 text-[13px]">· {active} filter{active === 1 ? "" : "s"}</span>}
          <div className="flex-1" />
          {active > 0 && <button className="btn btn-sm" onClick={() => { setF(Object.fromEntries(KEYS.map((k) => [k, ""])) as Record<Key, string>); router.replace("/search"); }}><RotateCcw size={13} />Clear</button>}
          <button className="btn btn-sm" disabled={!rows.length} onClick={() => downloadCSV("search", ["ID", "Kind", "Status", "Created", "Customer", "Building", "Request", "PO", "Urgency"],
            rows.map((w) => [w.id, w.kind, w.kind === "QO" ? w.quoteStatus : deriveStatus(w), w.createdAt.slice(0, 10), L.org(w.orgId)?.name, L.building(w.buildingId)?.name, w.customerRequest, w.po, w.urgency]))}><Download size={13} />CSV</button>
        </div>
        <table className="tbl"><thead><tr><th>ID</th><th>Created</th><th>Site · request</th><th>Status</th><th className="text-right">Sell</th></tr></thead>
          <tbody>{rows.slice(0, 200).map((w) => { const c = L.contract(w.contractId); const e = c ? economics(w, c, s.people, s.invoices) : null; return (
            <tr key={w.id}><td><Link className="num font-semibold text-primary" href={`/work-orders/view?id=${w.id}`}>{w.id}</Link> <span className="text-[11.5px] text-ink-3">{w.kind}</span></td>
              <td className="num text-ink-2">{fmtDate(w.createdAt)}</td>
              <td><div className="font-medium">{L.building(w.buildingId)?.name} <UrgencyTag u={w.urgency} /></div><div className="text-ink-2 truncate max-w-[520px]">{w.customerRequest}</div></td>
              <td>{w.kind === "QO" ? w.quoteStatus && <QuoteStatusBadge s={w.quoteStatus} size="sm" /> : <WOStatusBadge s={deriveStatus(w)} size="sm" />}</td>
              <td className="text-right num">{e ? money(w.kind === "QO" ? e.quote.sell : e.actual.sell) : ""}</td></tr>); })}
            {!rows.length && <tr><td colSpan={5} className="text-ink-3">Nothing matches.</td></tr>}</tbody></table>
      </div>
    </div>
  );
}
export default function Page() { return <Suspense><Search /></Suspense>; }
