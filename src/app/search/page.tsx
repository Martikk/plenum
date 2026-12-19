"use client";
import { apiEnabled, historySearch, type RecordHistory } from "@/lib/api";
import { useArchive } from "@/lib/archive";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bookmark, ChevronDown, Copy, Download, Filter, Link2, ListChecks, RotateCcw, Sigma, Users, Columns3 } from "lucide-react";
import clsx from "clsx";
import { PERSONAS, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { money } from "@/lib/logic";
import { downloadCSV } from "@/lib/csv";
import { Field, PageHeader } from "@/components/ui";
import { CROW, LayoutSwitch, useLayout } from "@/components/classic";
import { ActivitySearch } from "@/components/activity";
import { ENTITIES, groupRows, helpers, runSearch, type Column, type Entity, type Field as FDef, type Filters } from "@/lib/search-defs";

type Saved = { name: string; qs: string };
const SAVED = "plenum-saved-searches";
const PAGE = 100, MAX = 2000;
const CHIP = "inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border text-[13px] font-medium transition-colors";
// Links from before this page covered every register (bookmarks, other pages): old work-order parameters keep working.
const LEGACY: Record<string, string> = { q: "q", kind: "kind", status: "status", type: "ctype", unit: "unit", org: "org", building: "building", tech: "tech", urgency: "urgency", bill: "bill", po: "po", from: "created.from", to: "created.to", minGm: "gm.from", maxGm: "gm.to" };

const share = (n?: number, d?: number) => (d ? `${Math.round(((n ?? 0) / d) * 100)}%` : "—");
function fmt(c: Column<unknown>, v: unknown) {
  if (v == null || v === "") return "";
  if (c.kind === "money" && typeof v === "number") return money(v);
  if (c.kind === "pct" && typeof v === "number") return `${(v * 100).toFixed(1)}%`;
  if (c.kind === "num" && typeof v === "number") return v.toLocaleString("en-CA", { maximumFractionDigits: 2 });
  return String(v);
}

/** M-283: GPP "Is / Is Not" on list filters. */
function NotOp({ fd, f, set }: { fd: FDef<unknown>; f: Filters; set: (k: string, v: string) => void }) {
  return <select className="field !w-24 shrink-0 !px-2" aria-label={`${fd.label}: is or is not`} value={f[`${fd.key}.not`] === "1" ? "not" : "is"} onChange={(e) => set(`${fd.key}.not`, e.target.value === "not" ? "1" : "")}><option value="is">is</option><option value="not">is not</option></select>;
}

function Control({ fd, f, set }: { fd: FDef<unknown>; f: Filters; set: (k: string, v: string) => void; }) {
  const s = useStore();
  const ctx = { workOrders: s.workOrders, invoices: s.invoices, contracts: s.contracts, people: s.people, buildings: s.buildings, orgs: s.orgs, equipment: s.equipment, settings: s.settings, timeOff: s.timeOff, procedures: s.procedures, priceBook: s.priceBook };
  const v = f[fd.key] ?? "";
  if (fd.type === "select") return <Field label={fd.label}><div className="flex gap-1.5"><select className="field min-w-0 flex-1" value={v} onChange={(e) => set(fd.key, e.target.value)}><option value="">Any</option>{fd.options!(ctx).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>{v && <NotOp fd={fd} f={f} set={set} />}</div></Field>;
  if (fd.type === "bool") return <Field label={fd.label}><select className="field" value={v} onChange={(e) => set(fd.key, e.target.value)}><option value="">Any</option><option value="yes">Yes</option><option value="no">No</option></select></Field>;
  if (fd.type === "date" || fd.type === "num") {
    const t = fd.type === "date" ? "date" : "text";
    return <Field label={fd.label}><div className="flex gap-1.5">
      <input type={t} inputMode={fd.type === "num" ? "decimal" : undefined} className="field num min-w-0 flex-1 !px-2" aria-label={`${fd.label} from`} placeholder={fd.type === "num" ? "min" : undefined} value={f[`${fd.key}.from`] ?? ""} onChange={(e) => set(`${fd.key}.from`, e.target.value)} />
      <input type={t} inputMode={fd.type === "num" ? "decimal" : undefined} className="field num min-w-0 flex-1 !px-2" aria-label={`${fd.label} to`} placeholder={fd.type === "num" ? "max" : undefined} value={f[`${fd.key}.to`] ?? ""} onChange={(e) => set(`${fd.key}.to`, e.target.value)} /></div></Field>;
  }
  return <Field label={fd.label}><input className={clsx("field", fd.type === "ids" && "font-mono")} value={v} placeholder={fd.type === "ids" ? "e.g. 43012, 43018-43020" : undefined} onChange={(e) => set(fd.key, e.target.value)} /></Field>;
}

/** Detailed filter row: label on the left, field on the right; ranges as "from - to". */
function ClassicControl({ fd, f, set }: { fd: FDef<unknown>; f: Filters; set: (k: string, v: string) => void; }) {
  const s = useStore();
  const ctx = { workOrders: s.workOrders, invoices: s.invoices, contracts: s.contracts, people: s.people, buildings: s.buildings, orgs: s.orgs, equipment: s.equipment, settings: s.settings, timeOff: s.timeOff, procedures: s.procedures, priceBook: s.priceBook };
  const id = `cf-${fd.key}`; const v = f[fd.key] ?? "";
  const range = fd.type === "date" || fd.type === "num";
  return (
    <div className={CROW}>
      <label htmlFor={range ? `${id}-from` : id} className="label sm:pt-2">{fd.label}:</label>
      <div className={range ? "max-w-[540px] flex items-center gap-1.5" : "max-w-[260px]"}>
        {fd.type === "select" ? <div className="flex gap-1.5"><select id={id} className="field min-w-0 flex-1" value={v} onChange={(e) => set(fd.key, e.target.value)}><option value=""></option>{fd.options!(ctx).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>{v && <NotOp fd={fd} f={f} set={set} />}</div>
          : fd.type === "bool" ? <select id={id} className="field" value={v} onChange={(e) => set(fd.key, e.target.value)}><option value=""></option><option value="yes">Yes</option><option value="no">No</option></select>
          : range ? <>
            <input id={`${id}-from`} type={fd.type === "date" ? "date" : "text"} inputMode={fd.type === "num" ? "decimal" : undefined} className="field num min-w-0 flex-1" value={f[`${fd.key}.from`] ?? ""} onChange={(e) => set(`${fd.key}.from`, e.target.value)} />
            <span aria-hidden>-</span>
            <input aria-label={`${fd.label} to`} type={fd.type === "date" ? "date" : "text"} inputMode={fd.type === "num" ? "decimal" : undefined} className="field num min-w-0 flex-1" value={f[`${fd.key}.to`] ?? ""} onChange={(e) => set(`${fd.key}.to`, e.target.value)} /></>
          : <input id={id} className={clsx("field", fd.type === "ids" && "font-mono")} value={v} placeholder={fd.type === "ids" ? "e.g. 43012, 43018-43020" : undefined} onChange={(e) => set(fd.key, e.target.value)} />}
      </div>
    </div>);
}

/** Advanced search over every register, many filters, report mode, selection, saved searches. */
function Search() {
  const s = useStore(); const sp = useSearchParams(); const router = useRouter();
  const [layout, setLayout] = useLayout(); const classic = layout === "classic";
  const ek = sp.get("e") ?? "wo";
  const ent = (ENTITIES.find((x) => x.key === ek) ?? ENTITIES[0]) as Entity<unknown>;
  const fromUrl = (): Filters => {
    const out: Filters = {};
    sp.forEach((v, k) => { if (k.startsWith("f.")) out[k.slice(2)] = v; else if (ent.key === "wo" && LEGACY[k]) out[LEGACY[k]] = v; });
    return out;
  };
  const [f, setF] = useState<Filters>(fromUrl);
  const [sort, setSort] = useState<{ key: string; desc: boolean } | undefined>(sp.get("sort") ? { key: sp.get("sort")!, desc: sp.get("desc") === "1" } : undefined);
  const [groupBy, setGroupBy] = useState(sp.get("g") ?? "");
  const [more, setMoreRaw] = useState(false);
  // M-668 "Configure your screen": each register remembers its hidden columns and whether all filters are open (this browser).
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  useEffect(() => {
    try { setHidden(new Set(JSON.parse(localStorage.getItem(`plenum.search.hide.${ent.key}`) ?? "[]") as string[])); setMoreRaw(localStorage.getItem(`plenum.search.more.${ent.key}`) === "1"); }
    catch { setHidden(new Set()); }
  }, [ent.key]);
  const setMore = (v: boolean) => { setMoreRaw(v); try { localStorage.setItem(`plenum.search.more.${ent.key}`, v ? "1" : "0"); } catch { /* private mode */ } };
  const toggleCol = (k: string) => { const n = new Set(hidden); if (n.has(k)) n.delete(k); else n.add(k); setHidden(n); try { localStorage.setItem(`plenum.search.hide.${ent.key}`, JSON.stringify([...n])); } catch { /* private mode */ } };
  const cols = ent.columns.filter((c, i) => i === 0 || !hidden.has(c.key));
  const [limit, setLimit] = useState(PAGE);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const st = useStore();
  const meId = PERSONAS[st.persona].personId;
  const saved = st.savedSearches.filter((x) => x.entity === ent.key).sort((a, b) => Number(a.ownerId !== meId) - Number(b.ownerId !== meId) || a.name.localeCompare(b.name));
  const [editingSearch, editSearch] = useState<number | "new" | null>(null);
  const editing = saved.find(v => v.id === editingSearch && v.ownerId === meId);
  const [msg, setMsg] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => { setSel(new Set()); setLimit(PAGE); }, [ek]);
  // One-time move of searches saved in this browser (older versions) to the account, so they follow you to other devices.
  useEffect(() => {
    try {
      const old = JSON.parse(localStorage.getItem(SAVED) ?? "null") as Record<string, Saved[]> | null; if (!old) return;
      const s0 = useStore.getState(); const me = PERSONAS[s0.persona].personId;
      for (const [entity, list] of Object.entries(old)) for (const v of list) if (!s0.savedSearches.some((x) => x.ownerId === me && x.entity === entity && x.name === v.name)) s0.saveSearch({ entity, name: v.name, qs: v.qs, shared: false });
      localStorage.removeItem(SAVED);
    } catch {}
  }, []);
  // Follow the address bar (saved searches, back/forward, links from other pages).
  const urlKey = sp.toString();
  useEffect(() => { setF(fromUrl()); setGroupBy(sp.get("g") ?? ""); }, [urlKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const qs = (n: Filters, extra: Record<string, string | undefined> = {}) => {
    const p = new URLSearchParams(); p.set("e", ent.key);
    for (const [k, v] of Object.entries(n)) if (v) p.set(`f.${k}`, v);
    for (const [k, v] of Object.entries({ sort: sort?.key, desc: sort?.desc ? "1" : undefined, g: groupBy || undefined, ...extra })) if (v) p.set(k, v);
    return p.toString();
  };
  const set = (k: string, v: string) => { const n = { ...f, [k]: v }; if (!v) delete n[k]; setF(n); setSel(new Set()); router.replace(`/search?${qs(n)}`); };
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 2500); };

  // Registers built from work orders can include all archived history (loaded from the server on request).
  // A date filter narrows what is fetched (any "… from" / "… to" date on this register), so long histories fit the 5,000 limit.
  const dateFrom = ent.fields.filter((x) => x.type === "date").map((x) => f[`${x.key}.from`]).filter(Boolean).sort()[0];
  const dateTo = ent.fields.filter((x) => x.type === "date").map((x) => f[`${x.key}.to`]).filter(Boolean).sort().reverse()[0];
  // Without "all history", text / customer / building filters still look in the archive on the server.
  const txt = (f.q ?? f.text ?? "").trim();
  const auto = ent.history && (txt.length >= 3 || f.org || f.building)
    ? { q: txt.length >= 3 ? txt : undefined, orgId: f.org ? Number(f.org) : undefined, buildingId: f.building ? Number(f.building) : undefined, from: dateFrom, limit: 2000 } : null;
  const arch = useArchive(all && ent.history ? { from: dateFrom ?? "2000-01-01", ...(dateTo && ent.key === "wo" ? { to: dateTo } : {}), limit: 5000 } : auto);
  // M-692: History & notes also lists notes and files on organizations, buildings, units, contracts, projects, invoices and WO files.
  const [recHist, setRecHist] = useState<RecordHistory | undefined>(undefined);
  const [recErr, setRecErr] = useState<string | null>(null);
  useEffect(() => {
    if (ent.key !== "history" || !apiEnabled) return;
    let live = true; setRecErr(null);
    historySearch({ from: dateFrom, to: dateTo, limit: 5000 }).then((r) => { if (live) setRecHist(r); }).catch((e) => { if (live) setRecErr((e as Error).message); });
    return () => { live = false; };
  }, [ent.key, dateFrom, dateTo]);
  const h = useMemo(() => helpers({ workOrders: s.workOrders, invoices: s.invoices, contracts: s.contracts, people: s.people, buildings: s.buildings, orgs: s.orgs, equipment: s.equipment, settings: s.settings, timeOff: s.timeOff, procedures: s.procedures, priceBook: s.priceBook, projects: s.projects, tasks: s.tasks, recordHistory: ent.key === "history" ? recHist : undefined }),
    [s.workOrders, s.invoices, s.contracts, s.people, s.buildings, s.orgs, s.equipment, s.settings, s.timeOff, s.procedures, s.priceBook, s.projects, s.tasks, recHist, ent.key]);
  const rows = useMemo(() => runSearch(ent, f, h, sort), [ent, f, h, sort]);
  const groups = useMemo(() => (groupBy && ent.columns.some((c) => c.key === groupBy) ? groupRows(ent, rows, groupBy, h) : null), [ent, rows, groupBy, h]);
  const sums = ent.columns.filter((c) => c.sum);
  const ratios = (ent.ratios ?? []).filter((r) => sums.some((c) => c.key === r.num) && sums.some((c) => c.key === r.den));
  const active = Object.keys(f).filter((k) => f[k]).length;
  const idField = ent.fields.find((x) => x.type === "ids");
  const groupsOf = [...new Set(ent.fields.map((x) => x.group ?? "Main"))];
  const shown = more ? ent.fields : ent.fields.filter((x) => (x.group ?? "Main") === "Main" || f[x.key] || f[`${x.key}.from`] || f[`${x.key}.to`]);

  const officeCan = useCan();
  const csv = (rs: unknown[]) => downloadCSV(`plenum-${ent.key}`, cols.map((c) => c.label), rs.map((r) => cols.map((c) => { const v = c.get(r, h); return c.kind === "pct" && typeof v === "number" ? (v * 100).toFixed(1) : (v as string | number | null | undefined); })));
  const toggleSort = (k: string) => setSort((x) => ({ key: k, desc: x?.key === k ? !x.desc : false }));

  return (
    <div className="space-y-4">
      {classic ? (
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[22px] font-semibold">Search {ent.gpp ?? ent.label} <span className="text-primary num">({ent.rows(h).length.toLocaleString()})</span></h1>
          <label className="inline-flex items-center gap-1.5 text-[13.5px] ml-auto">Find
            <select className="field !w-auto" value={ent.key} onChange={(e) => router.push(`/search?e=${e.target.value}`)}>{ENTITIES.map((x) => <option key={x.key} value={x.key}>{x.gpp ?? x.label}</option>)}{officeCan("audit.view") && <option value="activity">User Activity</option>}</select></label>
          <LayoutSwitch layout="classic" setLayout={setLayout} className="" />
        </div>
      ) : <>
      <div className="flex items-start gap-3"><div className="flex-1"><PageHeader title="Advanced search" sub="Every register, every field. Combine filters, group the results into a report, select rows, export. The address bar keeps the search — bookmark it, share it or save it." /></div><LayoutSwitch layout="modern" setLayout={setLayout} className="mt-1" /></div>
      <nav className="flex flex-wrap gap-1.5 pb-1" aria-label="What to search">
        {ENTITIES.map((x) => <Link key={x.key} href={`/search?e=${x.key}`} className={clsx(CHIP, "whitespace-nowrap", x.key === ent.key ? "bg-primary-soft border-primary text-primary" : "border-line-strong text-ink-2 hover:bg-sunken")} aria-current={x.key === ent.key ? "page" : undefined}>{x.label}</Link>)}
        {officeCan("audit.view") && <Link href="/search?e=activity" className={clsx(CHIP, "whitespace-nowrap border-line-strong text-ink-2 hover:bg-sunken")}>User activity</Link>}
      </nav></>}

      {(saved.length > 0 || active > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
          {saved.map((v) => {
            const mine = v.ownerId === meId; const owner = st.people.find((p) => p.id === v.ownerId);
            return (
              <span key={v.id} className={clsx(CHIP, "border-line-strong text-ink-2")} title={`${v.description ? `${v.description}\n` : ""}${mine ? (v.shared ? "Yours, shared with the team" : "Yours, private") : `Shared by ${owner?.name ?? "a colleague"}`}${v.shortcut ? ` · Ctrl Alt ${v.shortcut}` : ""}`}>
                {v.shared && <Users size={11} aria-label="shared" />}<Link href={`/search?${v.qs}`}>{v.name}</Link>{!mine && <span className="text-ink-3 text-[11px]">· {owner?.initials ?? "?"}</span>}{mine && v.shortcut ? <kbd className="text-ink-3 text-[10.5px] font-mono">⌃⌥{v.shortcut}</kbd> : null}
                {mine && <button className="text-ink-3 hover:text-ink px-0.5 text-[11px]" aria-label={`Describe ${v.name}`} onClick={() => editSearch(v.id)}>edit</button>}
                {mine && <button className="text-ink-3 hover:text-ink px-0.5 text-[11px]" aria-label={`${v.shared ? "Stop sharing" : "Share"} ${v.name}`} onClick={() => st.saveSearch({ ...v, shared: !v.shared })}>{v.shared ? "unshare" : "share"}</button>}
                {(mine || officeCan("office.records")) && <button className="text-ink-3 hover:text-ink px-0.5" aria-label={`Remove saved search ${v.name}`} onClick={() => st.removeSearch(v.id)}>×</button>}</span>);
          })}
          {active > 0 && <button className="btn btn-ghost btn-sm" onClick={() => editSearch("new")}><Bookmark size={12} />Save search</button>}
          {active > 0 && <button className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(window.location.href).then(() => flash("Link copied."))}><Link2 size={12} />Copy link</button>}
        </div>
      )}

      {(editing || editingSearch === "new") && (
        <form key={editingSearch} className="card p-4 flex flex-wrap items-end gap-3" aria-label="Saved search settings"
          onKeyDown={e => { if (e.key === "Escape") editSearch(null); }}
          onSubmit={e => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const name = String(data.get("name")).trim();
            const shortcut = Number(data.get("shortcut")) || undefined;
            if (!name) return;
            const others = st.savedSearches.filter(x => x.ownerId === meId && x.id !== editing?.id);
            if (others.some(x => x.entity === ent.key && x.name === name)) return flash("Name in use. Edit the existing search or choose another name.");
            if (shortcut && others.some(x => x.shortcut === shortcut)) return flash("Shortcut already assigned. Choose another digit.");
            const shared = data.has("shared");
            st.saveSearch({ id: editing?.id, entity: ent.key, name, qs: editing?.qs ?? qs(f), shared, shortcut,
              description: String(data.get("description")).trim() || undefined });
            editSearch(null);
            flash(shared ? "Saved and shared." : "Saved.");
          }}>
          <label className="flex-1 min-w-40">Search name<input name="name" required autoFocus maxLength={80} pattern=".*\S.*" className="field" defaultValue={editing?.name}/></label>
          <label className="flex-1 min-w-40">Description<input name="description" maxLength={300} className="field" defaultValue={editing?.description}/></label>
          <label>Ctrl + Alt<select className="field" name="shortcut" defaultValue={editing?.shortcut ?? ""}>
            <option value="">None</option>{[1,2,3,4,5,6,7,8,9].map(n => <option key={n}>{n}</option>)}</select></label>
          <label className="py-2"><input name="shared" type="checkbox" defaultChecked={editing?.shared}/> Share with team</label>
          <button className="btn btn-primary">Save view</button>
          <button type="button" className="btn" onClick={() => editSearch(null)}>Cancel</button>
        </form>
      )}

      {classic ? (
        <form className="legacy-filters card p-4" role="search" aria-label={`Search ${ent.gpp ?? ent.label}`} onSubmit={(e) => { e.preventDefault(); document.getElementById("classic-results")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
          {ent.fields.map((fd) => <ClassicControl key={fd.key} fd={fd as FDef<unknown>} f={f} set={set} />)}
          <div className={CROW}><div /><div className="max-w-[260px] flex gap-2">
            <button className="btn btn-primary flex-1 justify-center">Search</button>
            {active > 0 && <button type="button" className="btn" onClick={() => { setF({}); setSel(new Set()); router.replace(`/search?e=${ent.key}`); }}>Clear</button>}
          </div></div>
          {msg && <p role="status" className="text-[13px]" style={{ color: "var(--ok)" }}>{msg}</p>}
        </form>
      ) : <section className="card p-4" aria-label="Filters">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {groupsOf.map((g) => {
            const fs = shown.filter((x) => (x.group ?? "Main") === g);
            if (!fs.length) return null;
            return [g !== "Main" && <div key={`h-${g}`} className="sm:col-span-2 lg:col-span-4 label pt-1">{g}</div>,
              ...fs.map((fd) => <div key={fd.key} className={clsx(fd.type === "text" && fd.key === "q" && "sm:col-span-2")}><Control fd={fd} f={f} set={set} /></div>)];
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {ent.fields.length > shown.length || more ? <button className="btn btn-sm" aria-expanded={more} onClick={() => setMore(!more)}><Filter size={13} />{more ? "Fewer filters" : `All ${ent.fields.length} filters`}<ChevronDown size={13} className={clsx(more && "rotate-180")} /></button> : null}
          {active > 0 && <button className="btn btn-sm" onClick={() => { setF({}); setSel(new Set()); router.replace(`/search?e=${ent.key}`); }}><RotateCcw size={13} />Clear {active} filter{active === 1 ? "" : "s"}</button>}
          {msg && <span role="status" className="text-[13px]" style={{ color: "var(--ok)" }}>{msg}</span>}
        </div>
      </section>}

      <section id="classic-results" className="card overflow-x-auto scroll-mt-20">
        <div className="px-4 py-2 flex flex-wrap items-center gap-2 border-b border-line">
          <span className="font-semibold" style={classic ? { color: "var(--primary)" } : undefined}>{classic ? `Search Results (${rows.length ? 1 : 0} to ${Math.min(limit, rows.length).toLocaleString()} of ${rows.length.toLocaleString()})` : `${rows.length.toLocaleString()} result${rows.length === 1 ? "" : "s"}`}</span>
          {arch.loading && <span className="text-[13px] text-ink-3">· loading history…</span>}
          {recErr && <span role="alert" className="text-[13px]" style={{ color: "var(--danger)" }}>· notes on other records: {recErr}</span>}
          {all && arch.truncated && <span className="text-[13px]" style={{ color: "var(--warn)" }} role="status">· only the newest 5,000 older work orders were loaded — add a date filter to reach further back</span>}
          {apiEnabled && ent.history && !all && <button className="btn btn-sm" onClick={() => setAll(true)} title="Load older (archived) work orders into this search">Include all history</button>}
          <span className="inline-flex items-center gap-1 text-[13px] ml-2"><Sigma size={13} aria-hidden /><label htmlFor="groupby">Report by</label>
            <select id="groupby" className="field !h-8 !w-auto !py-0" value={groupBy} onChange={(e) => { setGroupBy(e.target.value); router.replace(`/search?${qs(f, { g: e.target.value || undefined })}`); }}>
              <option value="">— no grouping —</option>{ent.columns.filter((c) => c.group).map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</select></span>
          <div className="flex-1" />
          {sel.size > 0 && <>
            <span className="text-[13px]"><ListChecks size={13} className="inline -mt-0.5 mr-1" aria-hidden />{sel.size} selected</span>
            {idField && <button className="btn btn-sm" onClick={() => { set(idField.key, [...sel].map((k) => k.split("-")[0]).filter((x, i, a) => a.indexOf(x) === i).join(", ")); }}>Show only these</button>}
            <button className="btn btn-sm" onClick={() => navigator.clipboard?.writeText([...sel].map((k) => k.split("-")[0]).filter((x, i, a) => a.indexOf(x) === i).join(", ")).then(() => flash("IDs copied."))}><Copy size={13} />Copy IDs</button>
            <button className="btn btn-sm" onClick={() => csv(rows.filter((r) => sel.has(String(ent.id(r)))))}><Download size={13} />Selected CSV</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setSel(new Set())}>Clear</button>
          </>}
          <details className="relative">
            <summary className="btn btn-sm list-none cursor-pointer"><Columns3 size={13} />Columns{hidden.size ? ` (${ent.columns.length - cols.length} hidden)` : ""}</summary>
            <div className="absolute right-0 z-20 mt-1 card p-3 w-56 max-h-80 overflow-y-auto grid gap-1 text-[13px]" role="group" aria-label="Show columns">
              {ent.columns.map((c, i) => <label key={c.key} className="flex items-center gap-2"><input type="checkbox" disabled={i === 0} checked={i === 0 || !hidden.has(c.key)} onChange={() => toggleCol(c.key)} />{c.label}</label>)}
              {hidden.size > 0 && <button className="btn btn-ghost btn-sm mt-1" onClick={() => { setHidden(new Set()); try { localStorage.removeItem(`plenum.search.hide.${ent.key}`); } catch { /* private mode */ } }}>Show all columns</button>}
            </div>
          </details>
          <button className="btn btn-sm" disabled={!rows.length} onClick={() => csv(rows)}><Download size={13} />CSV</button>
        </div>

        {groups ? (
          <table className="tbl text-[13px]">
            <thead><tr><th>{ent.columns.find((c) => c.key === groupBy)?.label}</th><th className="text-right">Count</th>{sums.map((c) => <th key={c.key} className="text-right">{c.label}</th>)}{ratios.map((r) => <th key={r.key} className="text-right">{r.label}</th>)}{(ent.distinct ?? []).map((d) => <th key={d.key} className="text-right">{d.label}</th>)}</tr></thead>
            <tbody>{groups.map((g) => <tr key={g.key}><td>{g.key}</td><td className="text-right num">{g.n}</td>{sums.map((c) => <td key={c.key} className="text-right num">{fmt(c, g.sums[c.key])}</td>)}{ratios.map((r) => <td key={r.key} className="text-right num">{share(g.sums[r.num], g.sums[r.den])}</td>)}{(ent.distinct ?? []).map((d) => <td key={d.key} className="text-right num">{g.sets[d.key].size}</td>)}</tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td>Total</td><td className="text-right num">{rows.length}</td>{sums.map((c) => <td key={c.key} className="text-right num">{fmt(c, groups.reduce((a, g) => a + g.sums[c.key], 0))}</td>)}{ratios.map((r) => <td key={r.key} className="text-right num">{share(groups.reduce((a, g) => a + g.sums[r.num], 0), groups.reduce((a, g) => a + g.sums[r.den], 0))}</td>)}{(ent.distinct ?? []).map((d) => <td key={d.key} className="text-right num">{new Set(groups.flatMap((g) => [...g.sets[d.key]])).size}</td>)}</tr></tfoot>
          </table>
        ) : (
          <table className="tbl text-[13px]">
            <thead><tr>
              <th className="w-8"><input type="checkbox" aria-label="Select all shown" checked={rows.length > 0 && rows.slice(0, limit).every((r) => sel.has(String(ent.id(r))))}
                onChange={(e) => setSel(e.target.checked ? new Set([...sel, ...rows.slice(0, limit).map((r) => String(ent.id(r)))]) : new Set())} /></th>
              {cols.map((c) => (
                <th key={c.key} className={clsx(["num", "money", "pct"].includes(c.kind ?? "") && "text-right")} aria-sort={(sort?.key ?? ent.sort) === c.key ? ((sort ? sort.desc : ent.desc) ? "descending" : "ascending") : undefined}>
                  <button className="hover:text-ink" onClick={() => toggleSort(c.key)}>{c.label}{(sort?.key ?? ent.sort) === c.key ? ((sort ? sort.desc : ent.desc) ? " ↓" : " ↑") : ""}</button></th>))}
            </tr></thead>
            <tbody>{rows.slice(0, limit).map((r) => { const id = String(ent.id(r)); return (
              <tr key={id} className={clsx(sel.has(id) && "bg-primary-soft/40")}>
                <td><input type="checkbox" aria-label={`Select ${id}`} checked={sel.has(id)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(id); else n.delete(id); setSel(n); }} /></td>
                {cols.map((c) => { const v = fmt(c, c.get(r, h)); return (
                  <td key={c.key} className={clsx("whitespace-nowrap", ["num", "money", "pct"].includes(c.kind ?? "") && "text-right num", c.kind === "date" && "num", (c.key === "request" || c.key === "text") ? "max-w-[360px] truncate" : "max-w-[220px] truncate")} title={v.length > 28 ? v : undefined}>
                    {c.href && v ? <Link className="text-primary font-medium" href={c.href(r)}>{v}</Link> : v}</td>); })}
              </tr>); })}
              {!rows.length && <tr><td colSpan={cols.length + 1} className="text-ink-3">Nothing matches.</td></tr>}
            </tbody>
            {sums.length > 0 && rows.length > 0 && <tfoot><tr className="font-semibold"><td /><td className="whitespace-nowrap">Total ({rows.length})</td>{cols.slice(1).map((c) => <td key={c.key} className="text-right num">{c.sum ? fmt(c, rows.reduce((a: number, r) => { const v = c.get(r, h); return a + (typeof v === "number" ? v : 0); }, 0)) : ""}</td>)}</tr></tfoot>}
          </table>
        )}
        {!groups && rows.length > limit && (
          <div className="px-4 py-2 flex items-center gap-2 border-t border-line text-[13px]">
            <span className="text-ink-3">Showing {limit} of {rows.length.toLocaleString()}.</span>
            <button className="btn btn-sm" onClick={() => setLimit(Math.min(rows.length, limit + PAGE))}>Show more</button>
            <button className="btn btn-sm" onClick={() => setLimit(MAX)}>Show max ({Math.min(MAX, rows.length)})</button>
          </div>
        )}
      </section>
    </div>
  );
}
function Route() { const entity = useSearchParams().get("e") ?? "wo"; return entity === "activity" ? <ActivitySearch /> : <Search key={entity} />; }
export default function Page() { return <Suspense><Route /></Suspense>; }
