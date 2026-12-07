"use client";
/* User activity (GPP "Find > User Activity"): who created, changed, deleted or opened which record, and logins.
 * ViewTracker leaves a "Viewed" entry when a record card is opened; ActivitySearch is the search screen. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { activityLog, activityStats, apiEnabled, recordView, type ActivityRow } from "@/lib/api";
import { useCan } from "@/lib/perms";
import { PERSONAS } from "@/lib/store";
import { downloadCSV } from "@/lib/csv";
import { CROW, LayoutSwitch, useLayout } from "@/components/classic";
import { ENTITIES } from "@/lib/search-defs";

/** Record card addresses → the server's record kind and the query parameter holding the id. */
const CARDS: Record<string, [string, string]> = {
  "/work-orders/view": ["wo", "id"], "/buildings": ["building", "id"], "/orgs": ["org", "id"], "/people": ["person", "id"],
  "/contracts/view": ["contract", "id"], "/equipment": ["equipment", "id"], "/invoices": ["invoice", "open"],
  "/projects": ["project", "id"], "/maintenance": ["profile", "id"], "/issues": ["issue", "id"],
};
const seen = new Set<string>();

export function ViewTracker() {
  const path = usePathname().replace(/\/$/, "") || "/"; const sp = useSearchParams();
  useEffect(() => {
    if (!apiEnabled) return;
    const c = CARDS[path]; if (!c) return;
    const id = Number(sp.get(c[1])); if (!Number.isInteger(id) || id <= 0) return;
    const k = `${c[0]}:${id}`; if (seen.has(k)) return; seen.add(k); setTimeout(() => seen.delete(k), 10 * 60_000);
    recordView(c[0], id);
  }, [path, sp]);
  return null;
}

export const SCREENS: Record<string, string> = {
  wo: "Work Order / Quote", building: "Building", org: "Organization", person: "Person", contract: "Contract", equipment: "Equipment",
  invoice: "Invoice", project: "Project", profile: "Maint Profile", issue: "Issue", price: "Price Book", settings: "Settings",
  timeoff: "Time Off", procedure: "Procedure", notice: "Notice", task: "Task", article: "Article", doctemplate: "Doc Template",
  savedsearch: "Saved Search", daydone: "Day Done", file: "File", login: "Login", security: "Security",
};
const HREF: Record<string, (id: number) => string> = {
  wo: (id) => `/work-orders/view?id=${id}`, building: (id) => `/buildings?id=${id}`, org: (id) => `/orgs?id=${id}`, person: (id) => `/people?id=${id}`,
  contract: (id) => `/contracts/view?id=${id}`, equipment: (id) => `/equipment?id=${id}`, invoice: (id) => `/invoices?open=${id}`,
  project: (id) => `/projects?id=${id}`, profile: (id) => `/maintenance?id=${id}`, issue: (id) => `/issues?id=${id}`,
};
const FIELDS: { key: string; label: string; options?: [string, string][]; range?: boolean }[] = [
  { key: "kind", label: "Entity Type", options: Object.entries(SCREENS) },
  { key: "entityId", label: "Entity ID" },
  { key: "name", label: "Entity Name" },
  { key: "activity", label: "Activity Type", options: ["Created", "Updated", "Deleted", "Viewed", "Login", "Security"].map((x) => [x, x]) },
  { key: "user", label: "User" },
  { key: "role", label: "User Group", options: Object.entries(PERSONAS).map(([k, v]) => [k, v.label] as [string, string]).concat([["customer", "Customer"]]) },
  { key: "from", label: "Date", range: true },
];
const when = (iso: string) => new Date(iso).toLocaleString("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "America/Vancouver" }).replace(",", "");

export function ActivitySearch() {
  const sp = useSearchParams(); const router = useRouter(); const can = useCan();
  const [layout, setLayout] = useLayout();
  const init = Object.fromEntries(FIELDS.flatMap((f) => (f.range ? ["from", "to"] : [f.key])).map((k) => [k, sp.get(k) ?? ""]));
  const [f, setF] = useState<Record<string, string>>(init);
  const [q, setQ] = useState<Record<string, string>>(init);
  const [res, setRes] = useState<{ rows: ActivityRow[]; total: number; limit: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState(sp.get("stats") === "1");
  const [st, setSt] = useState<{ who: string; kind: string; n: number }[] | null>(null);
  useEffect(() => {
    if (!apiEnabled || !can("audit.view")) return;
    setBusy(true); setErr(null);
    (stats ? activityStats(q).then(setSt) : activityLog(q).then(setRes)).catch((e) => setErr(e.message)).finally(() => setBusy(false));
  }, [q, stats]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = (n: Record<string, string>, sx = stats) => {
    setQ(n); const p = new URLSearchParams({ e: "activity" }); for (const [k, v] of Object.entries(n)) if (v) p.set(k, v); if (sx) p.set("stats", "1");
    router.replace(`/search?${p.toString()}`);
  };
  const active = Object.values(f).some(Boolean);
  const picker = (
    <label className="inline-flex items-center gap-1.5 text-[13.5px]">Find
      <select className="field !w-auto" value="activity" onChange={(e) => router.push(`/search?e=${e.target.value}`)}>
        {ENTITIES.map((x) => <option key={x.key} value={x.key}>{layout === "classic" ? x.gpp ?? x.label : x.label}</option>)}<option value="activity">User Activity</option></select></label>);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-[22px] font-semibold">{stats ? "Search User Activity Stats" : "Search User Activity"} {!stats && res && <span className="text-primary num">({res.total.toLocaleString()})</span>}</h1>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-line-strong overflow-hidden text-[12.5px]" role="group" aria-label="Activity view">
            {([[false, "Entries"], [true, "Stats"]] as const).map(([v, t]) => <button key={t} aria-pressed={stats === v} className={stats === v ? "px-2.5 h-7 bg-primary-soft text-primary font-medium" : "px-2.5 h-7 bg-raised text-ink-2"} onClick={() => { setStats(v); run(q, v); }}>{t}</button>)}
          </div>{picker}<LayoutSwitch layout={layout} setLayout={setLayout} className="" /></div>
      </div>
      {!apiEnabled ? <p className="text-ink-3">The activity log is kept on the server; this demo runs on this device only.</p>
        : !can("audit.view") ? <p className="text-ink-3">Your account can&apos;t see the activity log.</p> : <>
        <form role="search" aria-label="Search User Activity" onSubmit={(e) => { e.preventDefault(); run(f); }}>
          {FIELDS.map((x) => (
            <div key={x.key} className={CROW}>
              <label htmlFor={`ua-${x.key}`} className="sm:text-right text-[13.5px] sm:pt-2 text-ink-2">{x.label}:</label>
              <div className={x.range ? "max-w-[540px] flex items-center gap-1.5" : "max-w-[260px]"}>
                {x.options ? <select id={`ua-${x.key}`} className="field" value={f[x.key]} onChange={(e) => setF({ ...f, [x.key]: e.target.value })}><option value=""></option>{x.options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  : x.range ? <><input id={`ua-${x.key}`} type="date" className="field num min-w-0 flex-1" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /><span aria-hidden>-</span>
                    <input aria-label="Date to" type="date" className="field num min-w-0 flex-1" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></>
                  : <input id={`ua-${x.key}`} className="field" inputMode={x.key === "entityId" ? "numeric" : undefined} value={f[x.key]} onChange={(e) => setF({ ...f, [x.key]: e.target.value })} />}
              </div>
            </div>))}
          <div className={CROW}><div /><div className="max-w-[260px] flex gap-2">
            <button className="btn flex-1 justify-center" style={{ background: "#2e7d32", borderColor: "#2e7d32", color: "#fff" }}>Search</button>
            {active && <button type="button" className="btn" onClick={() => { const e = Object.fromEntries(Object.keys(f).map((k) => [k, ""])); setF(e); run(e); }}>Clear</button>}
          </div></div>
        </form>
        {stats ? <StatsTable rows={st} busy={busy} err={err} /> :
        <section id="classic-results" tabIndex={0} aria-label="Results" className="card overflow-x-auto scroll-mt-20">
          <div className="px-4 py-2 flex flex-wrap items-center gap-2 border-b border-line">
            <span className="font-semibold" style={{ color: "var(--primary)" }} role="status">{busy ? "Searching…" : err ? err : res ? `Search Results (${res.rows.length ? 1 : 0} to ${res.rows.length.toLocaleString()} of ${res.total.toLocaleString()})` : ""}</span>
            {res && res.total > res.rows.length && <span className="text-[13px] text-ink-3">· newest {res.limit.toLocaleString()} shown — narrow the dates or the user to see older ones</span>}
            <div className="flex-1" />
            <button className="btn btn-sm" disabled={!res?.rows.length} onClick={() => res && downloadCSV("plenum-user-activity", ["On Date", "User", "Email", "Activity", "Action", "Screen", "Entity Name", "Entity ID"],
              res.rows.map((r) => [when(r.at), r.user_name ?? "", r.email ?? "", r.activity, r.action, SCREENS[r.kind] ?? r.kind, r.entity_name ?? "", r.entity_id]))}>CSV</button>
          </div>
          <table className="tbl text-[13px]" aria-label="User activity found">
            <thead><tr><th>On Date</th><th>User</th><th>Activity</th><th>Screen</th><th>Entity Name</th><th className="text-right">Entity ID</th></tr></thead>
            <tbody>{(res?.rows ?? []).map((r) => {
              const href = HREF[r.kind]?.(r.entity_id);
              return (
                <tr key={r.id}>
                  <td className="num whitespace-nowrap">{when(r.at)}</td>
                  <td className="whitespace-nowrap">{r.user_name ?? r.email ?? "(system)"}{r.role && <span className="text-ink-3 text-[12px]"> · {PERSONAS[r.role as keyof typeof PERSONAS]?.label ?? r.role}</span>}</td>
                  <td>{r.activity}{r.activity === "Updated" && r.action !== "update" ? <span className="text-ink-3 text-[12px]"> · {r.action}</span> : null}</td>
                  <td>{SCREENS[r.kind] ?? r.kind}</td>
                  <td className="max-w-[320px] truncate">{href && r.entity_name ? <Link className="text-primary" href={href}>{r.entity_name}</Link> : r.entity_name}</td>
                  <td className="num text-right">{href ? <Link className="text-primary" href={href}>{r.entity_id}</Link> : r.entity_id || ""}</td>
                </tr>);
            })}
              {res && !res.rows.length && <tr><td colSpan={6} className="text-ink-3">Nothing matches.</td></tr>}
            </tbody>
          </table>
        </section>}
      </>}
    </div>);
}

/** GPP "User Activity Stats": one row per person, one column per screen, with totals. */
function StatsTable({ rows, busy, err }: { rows: { who: string; kind: string; n: number }[] | null; busy: boolean; err: string | null }) {
  const kinds = [...new Set((rows ?? []).map((r) => r.kind))].sort((a, b) => (SCREENS[a] ?? a).localeCompare(SCREENS[b] ?? b));
  const people = [...new Set((rows ?? []).map((r) => r.who))];
  const n = (who: string, k: string) => rows?.find((r) => r.who === who && r.kind === k)?.n ?? 0;
  const tot = (who: string) => kinds.reduce((a, k) => a + n(who, k), 0);
  const byKind = (k: string) => people.reduce((a, p) => a + n(p, k), 0);
  people.sort((a, b) => tot(b) - tot(a));
  const head = ["Person", ...kinds.map((k) => SCREENS[k] ?? k), "Total"];
  return (
    <section id="classic-results" tabIndex={0} aria-label="Results" className="card overflow-x-auto scroll-mt-20">
      <div className="px-4 py-2 flex flex-wrap items-center gap-2 border-b border-line">
        <span className="font-semibold" style={{ color: "var(--primary)" }} role="status">{busy ? "Searching…" : err ? err : rows ? `Search Results (${people.length ? 1 : 0} to ${people.length} of ${people.length})` : ""}</span>
        <div className="flex-1" />
        <button className="btn btn-sm" disabled={!people.length} onClick={() => downloadCSV("plenum-user-activity-stats", head, [...people.map((p) => [p, ...kinds.map((k) => n(p, k)), tot(p)]), ["Total", ...kinds.map(byKind), kinds.reduce((a, k) => a + byKind(k), 0)]])}>CSV</button>
      </div>
      <table className="tbl text-[13px]" aria-label="User activity stats">
        <thead><tr>{head.map((h, i) => <th key={h} className={i ? "text-right" : undefined}>{h}</th>)}</tr></thead>
        <tbody>{people.map((p) => <tr key={p}><td className="whitespace-nowrap">{p}</td>{kinds.map((k) => <td key={k} className="text-right num">{n(p, k) || ""}</td>)}<td className="text-right num font-semibold">{tot(p)}</td></tr>)}
          {rows && !people.length && <tr><td colSpan={head.length} className="text-ink-3">Nothing matches.</td></tr>}</tbody>
        {people.length > 0 && <tfoot><tr className="font-semibold"><td>Total</td>{kinds.map((k) => <td key={k} className="text-right num">{byKind(k)}</td>)}<td className="text-right num">{kinds.reduce((a, k) => a + byKind(k), 0)}</td></tr></tfoot>}
      </table>
    </section>);
}
