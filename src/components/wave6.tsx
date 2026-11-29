"use client";
import { useCan } from "@/lib/perms";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Bell, BellOff, ClipboardList, Download, History, Plus, Search } from "lucide-react";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { deriveStatus, economics, fmtDate, fmtDateTime, invoiceSubtotal, money, pct, quickDate, ymd } from "@/lib/logic";
import { downloadCSV } from "@/lib/csv";
import { Field } from "@/components/ui";
import type { Contract, Equipment, WorkOrder } from "@/lib/types";

/** Text date field: accepts t, tm, +3, +2w, mon, 15 or an ISO date. */
export function QuickDateInput({ value, onChange, className, label = "Date" }: { value: string; onChange: (ymd: string) => void; className?: string; label?: string }) {
  const [txt, setTxt] = useState(value);
  const parsed = quickDate(txt);
  return (
    <span className={`inline-flex items-center gap-1.5 ${className ?? ""}`}>
      <input className="field !w-32 !py-1" aria-label={label} placeholder="t, tm, +3, fri, 15" value={txt}
        onChange={(e) => { setTxt(e.target.value); const d = quickDate(e.target.value); if (d) onChange(d); else if (!e.target.value) onChange(""); }}
        onBlur={() => { if (parsed) setTxt(parsed); }} title="t = today, tm = tomorrow, +3 = in 3 days, +2w, fri = next Friday, 15 = the 15th" />
      {txt && parsed && parsed !== txt && <span className="text-[12px] text-ink-3 whitespace-nowrap">{fmtDate(parsed)}</span>}
      {txt && !parsed && <span className="text-[12px]" style={{ color: "var(--danger)" }}>?</span>}
    </span>
  );
}

export function WatchButton({ w }: { w: WorkOrder }) {
  const s = useStore();
  const me = PERSONAS[s.persona]?.personId;
  if (s.persona === "customer" as string) return null;
  const on = (w.watchers ?? []).includes(me);
  const n = (w.watchers ?? []).length;
  return (
    <button className="btn" onClick={() => s.toggleWatch(w.id)} title={on ? "Stop following this record" : "Get notified when this record changes"} aria-pressed={on}>
      {on ? <BellOff size={15} /> : <Bell size={15} />}{on ? "Unwatch" : "Watch"}{n > 0 && <span className="num text-ink-3">{n}</span>}
    </button>
  );
}

/** Pending work on the units of this work order; the tech ticks it off on site. */
export function PendingWorkOnWO({ w }: { w: WorkOrder }) {
  const s = useStore();
  const units = s.equipment.filter((e) => w.equipmentIds.includes(e.id) && (e.pendingWork ?? []).some((p) => !p.doneAt));
  if (!units.length) return null;
  return (
    <div className="card p-4" style={{ borderColor: "var(--warn)" }}>
      <h3 className="font-semibold flex items-center gap-1.5 mb-2"><ClipboardList size={15} />Pending work on these units</h3>
      <ul className="space-y-1.5">{units.flatMap((e) => (e.pendingWork ?? []).filter((p) => !p.doneAt).map((p) => (
        <li key={p.id} className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" aria-label={`Done: ${p.text}`} onChange={() => s.donePendingWork(e.id, p.id, w.id)} />
          <span className="flex-1"><span className="font-mono text-[12px] text-ink-3">{e.tag}</span> {p.text} <span className="text-[12px] text-ink-3">· {p.by}, {fmtDate(p.at)}</span></span>
        </li>)))}
      </ul>
    </div>
  );
}

/** Equipment card: add / see pending work for the next visit. */
export function PendingWorkOnUnit({ e }: { e: Equipment }) {
  const s = useStore();
  const [t, setT] = useState("");
  const open = (e.pendingWork ?? []).filter((p) => !p.doneAt);
  const done = (e.pendingWork ?? []).filter((p) => p.doneAt).slice(-5).reverse();
  const add = () => { if (t.trim()) { s.addPendingWork(e.id, t.trim()); setT(""); } };
  return (
    <section className="card p-4">
      <h2 className="font-semibold flex items-center gap-1.5 mb-2"><ClipboardList size={15} />Next visit</h2>
      <p className="text-[12.5px] text-ink-3 mb-2">Work to do the next time anyone is on this unit. It shows on every work order that includes it.</p>
      <ul className="space-y-1.5 mb-2">{open.map((p) => (
        <li key={p.id} className="flex items-start gap-2"><input type="checkbox" className="mt-1" aria-label={`Done: ${p.text}`} onChange={() => s.donePendingWork(e.id, p.id)} />
          <span className="flex-1">{p.text} <span className="text-[12px] text-ink-3">· {p.by}, {fmtDate(p.at)}</span></span></li>))}
        {!open.length && <li className="text-ink-3">Nothing pending.</li>}
      </ul>
      <div className="flex gap-2"><input className="field flex-1 min-w-0" placeholder="e.g. Replace belt A42 at next PM" value={t} onChange={(ev) => setT(ev.target.value)} onKeyDown={(ev) => ev.key === "Enter" && add()} />
        <button className="btn shrink-0" disabled={!t.trim()} onClick={add}><Plus size={14} />Add</button></div>
      {done.length > 0 && <ul className="mt-3 text-[12.5px] text-ink-3 space-y-0.5">{done.map((p) => <li key={p.id}><s>{p.text}</s> · done by {p.doneBy} {fmtDate(p.doneAt!)}{p.doneWO ? <> on <Link className="text-primary" href={`/work-orders/view?id=${p.doneWO}`}>#{p.doneWO}</Link></> : null}</li>)}</ul>}
    </section>
  );
}

export function NoteTemplateChips({ onPick }: { onPick: (t: string) => void }) {
  const tpl = useStore((s) => s.settings.noteTemplates) ?? [];
  if (!tpl.length) return null;
  return (
    <div className="px-3 pb-2 flex flex-wrap gap-1.5 border-b border-line">
      {tpl.map((t) => <button key={t} className="text-[12px] px-2 py-0.5 rounded-full border border-line hover:border-primary hover:text-primary" onClick={() => onPick(t)}>{t.length > 40 ? t.slice(0, 40) + "…" : t}</button>)}
    </div>
  );
}

export function RateLog({ c }: { c: Contract }) {
  if (!c.rateLog?.length) return null;
  return (
    <div className="card p-4 mt-4">
      <h2 className="font-semibold flex items-center gap-1.5 mb-2"><History size={15} />Rate changes</h2>
      <table className="tbl text-[13px]"><thead><tr><th>When</th><th>Who</th><th>Change</th><th className="text-right">Journeyman before</th><th className="text-right">Material markup before</th></tr></thead>
        <tbody>{c.rateLog.map((r, i) => <tr key={i}><td className="num">{fmtDateTime(r.at)}</td><td>{r.by}</td><td>{r.note}</td><td className="text-right num">{money(r.before.journeyman)}</td><td className="text-right num">{pct(r.before.materialMarkup)}</td></tr>)}</tbody></table>
    </div>
  );
}

/** Per-contract performance for WOs created in [from, to]. */
export function ContractReport({ from, to }: { from: string; to: string }) {
  const s = useStore(); const L = useLookups();
  const rows = useMemo(() => s.contracts.map((c) => {
    const wos = s.workOrders.filter((w) => w.contractId === c.id && w.kind === "WO" && w.createdAt.slice(0, 10) >= from && w.createdAt.slice(0, 10) <= to);
    let sell = 0, cost = 0, hours = 0;
    for (const w of wos) { const e = economics(w, c, s.people, s.invoices); sell += e.actual.sell; cost += e.actual.totalCostPst; hours += e.actual.hours; }
    const invs = s.invoices.filter((i) => wos.some((w) => w.id === i.woId));
    const invoiced = invs.filter((i) => i.status === "Sent" || i.status === "Paid").reduce((a, i) => a + invoiceSubtotal(i), 0);
    const outstanding = invs.filter((i) => i.status === "Sent").reduce((a, i) => a + invoiceSubtotal(i), 0);
    const open = wos.filter((w) => deriveStatus(w) !== "Closed" && !w.closed).length;
    return { c, n: wos.length, open, hours, sell, cost, gm: sell > 0 ? (sell - cost) / sell : null, invoiced, outstanding };
  }).filter((r) => r.n > 0).sort((a, b) => b.sell - a.sell), [s.contracts, s.workOrders, s.invoices, s.people, from, to]);
  const name = (c: Contract) => `#${c.id} ${c.type}-${c.serviceType} · ${L.org(c.orgId)?.name}${c.businessUnit ? ` · ${c.businessUnit}` : ""}`;
  return (
    <section className="card overflow-x-auto">
      <div className="px-4 h-11 flex items-center border-b border-line font-semibold">By contract
        <button className="btn btn-sm ml-auto" onClick={() => downloadCSV(`contracts-${from}-${to}`, ["Contract", "Work orders", "Open", "Hours", "Revenue", "Cost incl PST", "GM %", "Invoiced", "Outstanding"],
          rows.map((r) => [name(r.c), r.n, r.open, r.hours.toFixed(1), r.sell.toFixed(2), r.cost.toFixed(2), r.gm == null ? "" : (r.gm * 100).toFixed(1), r.invoiced.toFixed(2), r.outstanding.toFixed(2)]))}><Download size={13} />CSV</button></div>
      <table className="tbl"><thead><tr><th>Contract</th><th className="text-right">WOs</th><th className="text-right">Open</th><th className="text-right">Hours</th><th className="text-right">Revenue</th><th className="text-right">GM</th><th className="text-right">Invoiced</th><th className="text-right">Outstanding</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.c.id}><td><Link className="text-primary" href={`/contracts/view?id=${r.c.id}`}>{name(r.c)}</Link></td><td className="text-right num">{r.n}</td><td className="text-right num">{r.open}</td><td className="text-right num">{r.hours.toFixed(1)}</td>
          <td className="text-right num">{money(r.sell)}</td><td className="text-right num">{r.gm == null ? "—" : pct(r.gm)}</td><td className="text-right num">{money(r.invoiced)}</td><td className="text-right num">{money(r.outstanding)}</td></tr>)}
          {!rows.length && <tr><td colSpan={8} className="text-ink-3">No work orders in this period.</td></tr>}</tbody></table>
    </section>
  );
}

/** Time entries for payroll: one row per entry, plus per-person totals by type. */
export function PayrollExport({ from: rFrom, to: rTo }: { from: string; to: string }) {
  const s = useStore(); const L = useLookups();
  const [mode, setMode] = useState<"range" | "day" | "week" | "month">("range");
  const now = new Date(); const td = ymd(now);
  const weekStart = ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7)));
  const [from, to] = mode === "day" ? [td, td] : mode === "week" ? [weekStart, td] : mode === "month" ? [td.slice(0, 8) + "01", td] : [rFrom, rTo];
  const entries = s.workOrders.flatMap((w) => w.time.filter((t) => t.date && t.date >= from && t.date <= to).map((t) => ({ w, t })));
  const people = [...new Set(entries.map((x) => x.t.personId))].map((id) => ({ id, name: L.person(id)?.name ?? `#${id}`,
    byType: entries.filter((x) => x.t.personId === id).reduce((a, x) => ({ ...a, [x.t.type]: (a[x.t.type] ?? 0) + x.t.hours }), {} as Record<string, number>) })).sort((a, b) => a.name.localeCompare(b.name));
  const types = ["Regular", "OT 1.5", "OT 2.0", "Call Out 1.5", "Call Out 2.0"];
  return (
    <section className="card overflow-x-auto">
      <div className="px-4 min-h-11 py-1.5 flex flex-wrap items-center gap-2 border-b border-line font-semibold">Hours by employee <span className="text-ink-3 font-normal text-[13px]">{fmtDate(from)} – {fmtDate(to)}</span>
        <span className="flex gap-1 font-normal">{([["day", "Today"], ["week", "This week"], ["month", "This month"], ["range", "Report period"]] as const).map(([k, l]) => <button key={k} className={`text-[12px] px-2 py-0.5 rounded-full border ${mode === k ? "border-primary text-primary bg-primary-soft" : "border-line"}`} onClick={() => setMode(k)}>{l}</button>)}</span>
        <button className="btn btn-sm ml-auto" disabled={!entries.length} onClick={() => downloadCSV(`payroll-${from}-${to}`, ["Employee", "Group", "Date", "Work order", "Site", "Type", "Hours", "Note"],
          entries.sort((a, b) => (L.person(a.t.personId)?.name ?? "").localeCompare(L.person(b.t.personId)?.name ?? "") || a.t.date!.localeCompare(b.t.date!))
            .map(({ w, t }) => [L.person(t.personId)?.name, L.person(t.personId)?.group, t.date, w.id, L.building(w.buildingId)?.name, t.type, t.hours, t.note]))}><Download size={13} />Payroll CSV</button></div>
      <table className="tbl"><thead><tr><th>Employee</th>{types.map((t) => <th key={t} className="text-right">{t}</th>)}<th className="text-right">Total</th></tr></thead>
        <tbody>{people.map((p) => <tr key={p.id}><td>{p.name}</td>{types.map((t) => <td key={t} className="text-right num">{p.byType[t] ? p.byType[t].toFixed(2) : ""}</td>)}<td className="text-right num font-semibold">{Object.values(p.byType).reduce((a, b) => a + b, 0).toFixed(2)}</td></tr>)}
          {!people.length && <tr><td colSpan={types.length + 2} className="text-ink-3">No dated time entries in this period.</td></tr>}</tbody></table>
    </section>
  );
}

/** Search every material line ever used (item, vendor, site). */
export function MaterialSearch() {
  const s = useStore(); const L = useLookups();
  const [q, setQ] = useState("");
  const qq = q.trim().toLowerCase();
  const rows = !qq ? [] : s.workOrders.flatMap((w) => w.materials.map((m) => ({ w, m })))
    .filter(({ w, m }) => `${m.item} ${m.vendor ?? ""} ${L.building(w.buildingId)?.name ?? ""}`.toLowerCase().includes(qq))
    .sort((a, b) => b.w.createdAt.localeCompare(a.w.createdAt)).slice(0, 100);
  return (
    <section className="card">
      <div className="p-3 border-b border-line flex items-center gap-2"><div className="font-semibold mr-2">Materials used</div>
        <div className="relative flex-1 max-w-md"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
          <input className="field !pl-8" placeholder="Search item, vendor or site across all work orders" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {qq && <span className="text-[13px] text-ink-3">{rows.length} line{rows.length === 1 ? "" : "s"}</span>}</div>
      {qq && <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>WO</th><th>Date</th><th>Site</th><th>Item</th><th>Vendor</th><th className="text-right">Qty</th><th className="text-right">Unit cost</th></tr></thead>
        <tbody>{rows.map(({ w, m }) => <tr key={`${w.id}-${m.id}`}><td><Link className="num text-primary" href={`/work-orders/view?id=${w.id}`}>{w.id}</Link></td><td className="num">{fmtDate(m.received ?? w.createdAt)}</td><td>{L.building(w.buildingId)?.name}</td><td>{m.item}</td><td className="text-ink-2">{m.vendor ?? ""}</td><td className="text-right num">{m.qty}</td><td className="text-right num">{m.unitCost == null ? "—" : money(m.unitCost)}</td></tr>)}
          {!rows.length && <tr><td colSpan={7} className="text-ink-3">No matches.</td></tr>}</tbody></table></div>}
    </section>
  );
}

export { Field };

/** Management: note snippets and quote validity. Saved with the calculation settings. */
export function OfficeDefaults() {
  const s = useStore();
  const [tpl, setTpl] = useState((s.settings.noteTemplates ?? []).join("\n"));
  const [days, setDays] = useState(String(s.settings.quoteValidDays ?? 30));
  const [safe, setSafe] = useState(String(s.settings.safetyCheckHours ?? 4));
  const [fu, setFu] = useState(String(s.settings.quoteFollowUpDays ?? 7));
  const [ok, setOk] = useState(false);
  const can = useCan();
  if (!can("settings.edit")) return null;
  const d = Number(days);
  const save = () => { s.setSettings({ ...s.settings, noteTemplates: tpl.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 30), quoteValidDays: d, safetyCheckHours: Number(safe), quoteFollowUpDays: Number(fu) }); setOk(true); setTimeout(() => setOk(false), 2000); };
  return (
    <section className="card p-5">
      <h2 className="font-semibold mb-1">Notes & quotes</h2>
      <p className="text-[12.5px] text-ink-3 mb-4">Note templates appear as one-click chips under the note box on every work order.</p>
      <div className="grid sm:grid-cols-[1fr_180px] gap-4">
        <Field label="Note templates (one per line)"><textarea className="field min-h-28" value={tpl} onChange={(e) => setTpl(e.target.value)} placeholder={"Left voicemail for site contact\nParts ordered, ETA to follow\nCustomer declined recommended repair"} /></Field>
        <div className="space-y-3"><Field label="Quote valid for (days)" hint="Portal approval closes after this"><input className="field num" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
        <Field label="Chase sent quotes after (days)" hint="Reminder to the coordinator, management and the quoting tech"><input className="field num" value={fu} onChange={(e) => setFu(e.target.value)} /></Field>
        <Field label="Safety check after (hours)" hint="Office is alerted if a tech is on site this long with no update"><input className="field num" value={safe} onChange={(e) => setSafe(e.target.value)} /></Field></div>
      </div>
      <div className="flex items-center gap-3 mt-3"><button className="btn btn-primary" disabled={!(Number.isInteger(d) && d >= 1 && d <= 365) || !(Number(safe) >= 1 && Number(safe) <= 24) || !(Number.isInteger(Number(fu)) && Number(fu) >= 1 && Number(fu) <= 90)} onClick={save}>Save</button>{ok && <span style={{ color: "var(--ok)" }}>Saved</span>}</div>
    </section>
  );
}
