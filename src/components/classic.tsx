"use client";
/* Classic (GamePlanPro) layout, shared by every record card and search screen.
 * Same records and the same editing as the modern views, laid out the way GPP users know it:
 *  - cards: a header with the record number, a full-width tab bar ending in "expand all", label-on-the-left forms;
 *  - lists: "Search <things> (count)", a label-on-the-left filter form, then the results grid with GPP's columns.
 * The choice is one per person for the whole app and is remembered on this device. */
import Link from "next/link";
import clsx from "clsx";
import { isValidElement, useEffect, useMemo, useState, type ReactNode } from "react";
import { downloadCSV } from "@/lib/csv";
import { ArrowLeft, Maximize2, type LucideIcon } from "lucide-react";

export type Layout = "modern" | "classic";
const KEY = "plenum-wo-layout"; // name kept from when only work orders had it, so earlier choices carry over
const EVT = "plenum-layout";

export function useLayout(): [Layout, (l: Layout) => void] {
  const [l, setL] = useState<Layout>("modern");
  useEffect(() => {
    const read = () => { try { setL(localStorage.getItem(KEY) === "classic" ? "classic" : "modern"); } catch {} };
    read();
    window.addEventListener(EVT, read); window.addEventListener("storage", read);
    return () => { window.removeEventListener(EVT, read); window.removeEventListener("storage", read); };
  }, []);
  return [l, (x) => { setL(x); try { localStorage.setItem(KEY, x); } catch {} window.dispatchEvent(new Event(EVT)); }];
}

export function LayoutSwitch({ layout, setLayout, label = "Page layout", className }: { layout: Layout; setLayout: (l: Layout) => void; label?: string; className?: string }) {
  return (
    <div className={clsx("inline-flex rounded-md border border-line-strong overflow-hidden text-[12.5px] no-print shrink-0", className ?? "float-right")} role="group" aria-label={label}>
      {([["modern", "Modern"], ["classic", "Classic (GPP)"]] as const).map(([k, t]) => (
        <button key={k} aria-pressed={layout === k} className={clsx("px-2.5 h-7", layout === k ? "bg-primary-soft text-primary font-medium" : "bg-raised text-ink-2")} onClick={() => setLayout(k)}>{t}</button>))}
    </div>);
}

export const CROW = "grid grid-cols-1 sm:grid-cols-[170px_minmax(0,1fr)] gap-x-4 gap-y-1 items-start py-1.5";
/** One "Label: [field]" row; labels right-aligned in a fixed column like GPP. */
export function CRow({ label, href, children, wide }: { label: string; href?: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={CROW}>
      <div className="sm:text-right text-[13.5px] sm:pt-2 text-ink-2">{label && <>{href ? <Link className="text-primary" href={href}>{label}</Link> : label}:</>}</div>
      <div className={clsx("min-w-0", wide ? "max-w-[640px]" : "max-w-[260px]")}>{children}</div>
    </div>);
}
/** A read-only value shown in the shape of a field. */
export const RO = ({ children }: { children: ReactNode }) => <div className="field !bg-sunken !h-auto min-h-9 py-1.5 text-ink-2">{children || " "}</div>;
/** A fieldset with a legend, as GPP groups the Fees and Rates panels. */
export function CGroup({ title, children }: { title: string; children: ReactNode }) {
  return <fieldset className="border border-line rounded-md px-4 pb-3 pt-1 min-w-0 overflow-x-auto"><legend className="px-1 text-[13.5px] font-semibold">{title}</legend>{children}</fieldset>;
}

export interface CTab { key: string; label: string; count?: number; render: () => ReactNode }

/** Record card: number badge + title, actions, the GPP tab bar with "expand all", then the selected section. */
export function ClassicCard({ icon: Icon, id, title, sub, badges, actions, back, tabs, sections, setLayout, initial }: {
  icon: LucideIcon; id: ReactNode; title: ReactNode; sub?: ReactNode; badges?: ReactNode; actions?: ReactNode;
  back: { href: string; label: string }; tabs: CTab[]; sections: string; setLayout: (l: Layout) => void; initial?: string;
}) {
  const [tab, setTab] = useState(initial ?? tabs[0].key);
  const [all, setAll] = useState(false);
  const cur = tabs.find((t) => t.key === tab) ?? tabs[0];
  return (
    <div className="classic-card">
      <LayoutSwitch layout="classic" setLayout={setLayout} />
      <Link href={back.href} className="inline-flex items-center gap-1 text-ink-2 hover:text-ink mb-3"><ArrowLeft size={15} /> {back.label}</Link>
      <div className="flex items-start gap-3 mb-3 flex-wrap">
        <div className="flex flex-col items-center shrink-0 pr-3 border-r border-line">
          <Icon size={26} className="text-ink-2" aria-hidden />
          <span className="num font-semibold text-[17px] leading-none mt-1 px-2 py-0.5 rounded-full border border-line-strong bg-raised">{id}</span>
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] font-semibold leading-tight break-words">{title}</h1>
          {sub && <p className="text-ink-2 text-[16px]">{sub}</p>}
          {badges && <div className="flex flex-wrap items-center gap-2 mt-1">{badges}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-1.5 justify-end">{actions}</div>}
      </div>
      <div className="flex border border-line rounded-t-md bg-sunken overflow-x-auto">
        <div className="flex flex-1" role="tablist" aria-label={sections}>
          {tabs.map((t) => (
            <button key={t.key} role="tab" aria-selected={!all && cur.key === t.key} onClick={() => { setAll(false); setTab(t.key); }}
              className={clsx("flex-1 min-w-[96px] h-9 px-2 text-[13.5px] whitespace-nowrap border-r border-line", !all && cur.key === t.key ? "bg-surface font-semibold border-t-2 border-t-ink -mb-px" : "text-ink-2 hover:bg-raised")}>
              {t.label}{t.count ? <span className="num text-[11px] text-ink-3 ml-1">{t.count}</span> : null}</button>))}
        </div>
        <button aria-pressed={all} title="Show every section on one page" onClick={() => setAll(!all)} className={clsx("w-14 h-9 shrink-0 grid place-items-center", all ? "bg-surface" : "hover:bg-raised")} aria-label="Expand all sections"><Maximize2 size={14} /></button>
      </div>
      <div className="classic-panel border border-t-0 border-line rounded-b-md bg-surface p-4 space-y-6">
        {all ? tabs.map((t) => <section key={t.key} aria-label={t.label}><h2 className="font-semibold text-[15px] mb-2 pb-1 border-b border-line">{t.label}</h2>{t.render()}</section>) : cur.render()}
      </div>
    </div>);
}

/** A small GPP-style grid inside a card tab. */
export function CTable<T>({ rows, cols, empty, label }: { rows: T[]; cols: { h: string; c: (r: T) => ReactNode; right?: boolean }[]; empty: string; label: string }) {
  if (!rows.length) return <p className="text-ink-3 text-[13.5px]">{empty}</p>;
  return (
    <div className="overflow-x-auto border border-line rounded-md">
      <table className="tbl" aria-label={label}>
        <thead><tr>{cols.map((c) => <th key={c.h} className={c.right ? "text-right" : undefined}>{c.h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c.h} className={c.right ? "text-right num" : undefined}>{c.c(r)}</td>)}</tr>)}</tbody>
      </table>
    </div>);
}

/** Plain text of a grid cell for CSV: strings and numbers, element children, and the value of a status badge. */
function nodeText(n: unknown): string {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(nodeText).filter(Boolean).join(" ");
  if (isValidElement(n)) {
    const p = n.props as { children?: unknown; s?: unknown; u?: unknown };
    if (p.children != null) return nodeText(p.children);
    if (p.s != null || p.u != null) return String(p.s ?? p.u);
    if (typeof n.type === "function") { try { return nodeText((n.type as (x: unknown) => unknown)(p)); } catch { return ""; } }
  }
  return "";
}

export type SField<T> =
  | { label: string; kind: "text"; get: (r: T) => string | undefined | null; placeholder?: string }
  | { label: string; kind: "select"; get: (r: T) => string | undefined | null; options?: string[] }
  /** From / to date range over a YYYY-MM-DD (or ISO timestamp) value. */
  | { label: string; kind: "dates"; get: (r: T) => string | undefined | null };

/** GPP search screen: "Search X (n)", label-left filters, Search, then the results grid (newest first, 200 at a time). */
export function ClassicSearch<T>({ title, rows, fields, cols, rowKey, href, actions, setLayout, extra, match, initial }: {
  title: string; rows: T[]; fields: SField<T>[]; cols: { h: string; c: (r: T) => ReactNode; right?: boolean; total?: (r: T) => number }[];
  rowKey: (r: T) => string | number; href?: (r: T) => string; actions?: ReactNode; setLayout: (l: Layout) => void; extra?: ReactNode;
  /** Custom test for a field, by label (e.g. "month is one of the profile's months"). */
  match?: Record<string, (r: T, value: string) => boolean>;
  /** Filters already filled in when the screen opens. */
  initial?: Record<string, string>;
}) {
  const [f, setF] = useState<Record<string, string>>(initial ?? {});
  const [shown, setShown] = useState(200);
  const opts = useMemo(() => Object.fromEntries(fields.filter((x) => x.kind === "select").map((x) => [x.label,
    (x as { options?: string[] }).options ?? [...new Set(rows.map((r) => x.get(r)).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b))])), [fields, rows]);
  const hits = rows.filter((r) => fields.every((x) => {
    if (x.kind === "dates") {
      const from = f[x.label] ?? "", to = f[`${x.label} to`] ?? ""; if (!from && !to) return true;
      const v = (x.get(r) ?? "").slice(0, 10); return !!v && (!from || v >= from) && (!to || v <= to);
    }
    const want = (f[x.label] ?? "").trim(); if (!want) return true;
    if (match?.[x.label]) return match[x.label](r, want);
    const v = x.get(r) ?? "";
    return x.kind === "select" ? v === want : want.toLowerCase().split(/\s+/).every((w) => v.toLowerCase().includes(w));
  }));
  const any = Object.values(f).some((v) => v.trim());
  return (
    <div className="classic-search">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <h1 className="text-[22px] font-semibold">Search {title} <span className="text-primary num">({hits.length})</span></h1>
        <div className="flex flex-wrap gap-2 ml-auto items-center">{actions}<LayoutSwitch layout="classic" setLayout={setLayout} className="" /></div>
      </div>
      <form role="search" aria-label={`Search ${title}`} className="mb-5" onSubmit={(e) => { e.preventDefault(); document.getElementById("classic-results")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
        {fields.map((x) => (
          <div key={x.label} className={CROW}>
            <label htmlFor={`cs-${x.label}`} className="sm:text-right text-[13.5px] sm:pt-2 text-ink-2">{x.label}:</label>
            <div className="max-w-[260px]">
              {x.kind === "dates"
                ? <div className="flex gap-1.5"><input id={`cs-${x.label}`} type="date" className="field" aria-label={`${x.label} from`} value={f[x.label] ?? ""} onChange={(e) => setF({ ...f, [x.label]: e.target.value })} />
                    <input type="date" className="field" aria-label={`${x.label} to`} value={f[`${x.label} to`] ?? ""} onChange={(e) => setF({ ...f, [`${x.label} to`]: e.target.value })} /></div>
                : x.kind === "select"
                ? <select id={`cs-${x.label}`} className="field" value={f[x.label] ?? ""} onChange={(e) => setF({ ...f, [x.label]: e.target.value })}><option value=""></option>{opts[x.label].map((o) => <option key={o}>{o}</option>)}</select>
                : <input id={`cs-${x.label}`} className="field" placeholder={x.placeholder} value={f[x.label] ?? ""} onChange={(e) => setF({ ...f, [x.label]: e.target.value })} />}
            </div>
          </div>))}
        {extra}
        <div className={CROW}><div /><div className="max-w-[260px] flex gap-2">
          <button className="btn flex-1 justify-center" style={{ background: "#2e7d32", borderColor: "#2e7d32", color: "#fff" }}>Search</button>
          {any && <button type="button" className="btn" onClick={() => setF({})}>Clear</button>}
        </div></div>
      </form>
      <div id="classic-results" className="scroll-mt-20">
        <div className="text-[13px] text-ink-3 mb-1" role="status">{hits.length} found{hits.length > shown ? ` · showing ${shown}` : ""}</div>
        <div className="overflow-x-auto border border-line rounded-md bg-surface">
          <table className="tbl" aria-label={`${title} found`}>
            <thead><tr>{cols.map((c) => <th key={c.h} className={c.right ? "text-right" : undefined}>{c.h}</th>)}</tr></thead>
            <tbody>{hits.slice(0, shown).map((r) => (
              <tr key={rowKey(r)} className={href ? "cursor-pointer" : undefined} onClick={href ? (e) => { if (!(e.target as HTMLElement).closest("a,button,input,select")) window.location.href = href(r); } : undefined}>
                {cols.map((c) => <td key={c.h} className={c.right ? "text-right num" : undefined}>{c.c(r)}</td>)}</tr>))}</tbody>
            {hits.length > 0 && cols.some((c) => c.total) && (
              <tfoot className="sticky bottom-0 bg-surface"><tr className="font-semibold border-t-2 border-line">{cols.map((c, i) => (
                <td key={c.h} className={c.right ? "text-right num" : undefined}>{c.total ? new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(hits.reduce((a, r) => a + c.total!(r), 0)) : i === 0 ? `Total (${hits.length})` : ""}</td>))}</tr></tfoot>
            )}
          </table>
          {!hits.length && <p className="p-4 text-ink-3">Nothing matches.{any && <button type="button" className="btn btn-sm ml-2" onClick={() => setF({})}>Clear filters</button>}</p>}
        </div>
        <div className="flex flex-wrap gap-2 mt-2">
          {hits.length > shown && <button className="btn btn-sm" onClick={() => setShown(shown + 200)}>Show 200 more</button>}
          <button className="btn btn-sm" disabled={!hits.length} onClick={() => downloadCSV(`plenum-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`, cols.map((c) => c.h), hits.map((r) => cols.map((c) => nodeText(c.c(r)).replace(/\s+/g, " ").trim())))}>CSV</button>
        </div>
      </div>
    </div>);
}
