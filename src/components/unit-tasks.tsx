"use client";
/** Equipment on a work order, each unit with its type's tasks and readings (GPP "tasks per equipment type"). */
import { hasPerm } from "@/lib/perms";
import Link from "next/link";
import { useState } from "react";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, ChevronDown, ListChecks, Plus, Wrench, X } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { fmtDateTime, newUnitCheck, procedureForType, specText, unitDone, unitProgress } from "@/lib/logic";
import type { WorkOrder } from "@/lib/types";

function Reading({ value, unit, out, disabled, label, onSave }: { value: number | null | undefined; unit?: string; out?: boolean; disabled: boolean; label: string; onSave: (v: number | null) => void }) {
  const [v, setV] = useState(value == null ? "" : String(value));
  const commit = () => { const t = v.trim().replace(",", "."); const n = t === "" ? null : Number(t); if (n !== null && Number.isNaN(n)) return; if (n !== (value ?? null)) onSave(n); };
  return (
    <span className="inline-flex items-center gap-1">
      <input className={clsx("field !h-8 !w-24 num text-right", out && "!border-[var(--danger)]")} inputMode="decimal" aria-label={label} aria-invalid={out || undefined}
        value={v} disabled={disabled} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
      {unit && <span className="text-[12.5px] text-ink-2">{unit}</span>}
    </span>
  );
}

function UnitPanel({ w, eqId, compact }: { w: WorkOrder; eqId: number; compact?: boolean }) {
  const s = useStore(); const L = useLookups();
  const eq = L.equip(eqId);
  const proc = procedureForType(s.procedures, eq?.type);
  const check = w.unitChecks?.[eqId] ?? (proc ? newUnitCheck(proc) : undefined);
  const locked = !!w.closed;
  if (!check) return (
    <p className="text-[12.5px] text-ink-3 py-1">No tasks set up for “{eq?.type}”.{hasPerm(s, "office.records") && <> <Link className="text-primary" href={`/procedures?type=${encodeURIComponent(eq?.type ?? "")}`}>Add them under Procedures</Link>.</>}</p>
  );
  return (
    <ul className="space-y-0.5 py-1">
      {check.items.map((it, i) => {
        const reading = it.unit !== undefined || it.min != null || it.max != null;
        const spec = specText(it.min, it.max, it.unit);
        return (
          <li key={i} className={clsx("flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md px-1.5", compact ? "py-1.5" : "py-1", it.out && "bg-[var(--danger-bg)]")}>
            {reading ? (
              <>
                <span className={clsx("flex-1 min-w-40 text-[13.5px]", it.out && "font-medium")} style={it.out ? { color: "var(--danger)" } : undefined}>
                  {it.out && <AlertTriangle size={13} className="inline mr-1 -mt-0.5" aria-hidden />}{it.text}{spec && <span className="text-ink-3 font-normal"> · spec {spec}</span>}
                </span>
                <Reading value={it.value} unit={it.unit} out={it.out} disabled={locked} label={`${eq?.tag} ${it.text}`} onSave={(v) => s.unitTask(w.id, eqId, i, { value: v })} />
              </>
            ) : (
              <label className="flex-1 flex items-start gap-2 text-[13.5px] cursor-pointer">
                <input type="checkbox" className={clsx("mt-0.5", compact && "w-5 h-5")} checked={it.done} disabled={locked} onChange={(e) => s.unitTask(w.id, eqId, i, { done: e.target.checked })} />
                <span className={clsx(it.done && "line-through text-ink-3")}>{it.text}</span>
              </label>
            )}
            {it.done && it.by && <span className="w-full pl-7 text-[11.5px] text-ink-3">{it.by} · {fmtDateTime(it.at)}</span>}
          </li>
        );
      })}
    </ul>
  );
}

export function UnitTasks({ w, compact }: { w: WorkOrder; compact?: boolean }) {
  const s = useStore(); const L = useLookups();
  const [open, setOpen] = useState<number | null>(null);
  // Large sites (M-141): filter by tag / type / location and sort; small lists stay as listed.
  const [q, setQ] = useState(""); const [sort, setSort] = useState<"listed" | "tag" | "type" | "location" | "todo">("listed");
  const edit = !w.closed;
  if (!w.equipmentIds.length && !edit) return null;
  const prog = unitProgress(w, (id) => L.equip(id)?.type, s.procedures);
  return (
    <div className={clsx(!compact && "card p-4")}>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <span className="font-semibold inline-flex items-center gap-1.5"><Wrench size={15} className="text-ink-3" />Equipment</span>
        {prog.total > 0 && <span className="text-[12.5px] text-ink-3">{prog.done} of {prog.total} unit{prog.total === 1 ? "" : "s"} done</span>}
        {prog.out > 0 && <span className="text-[12.5px] font-medium inline-flex items-center gap-1" style={{ color: "var(--danger)" }}><AlertTriangle size={12} aria-hidden />{prog.out} reading{prog.out === 1 ? "" : "s"} out of spec</span>}
      {edit && <AddUnit w={w} compact={compact} />}</div>
      {!w.equipmentIds.length && <p className="text-[13px] text-ink-3">No units on this work order yet.</p>}
      {w.equipmentIds.length > 5 && <div className="flex flex-wrap gap-2 mb-2">
        <input className="field !w-56 !py-1" type="search" aria-label="Filter equipment" placeholder="Filter: tag, type, location" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="field !w-auto !py-1" aria-label="Sort equipment" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
          <option value="listed">As listed</option><option value="tag">Tag</option><option value="type">Type</option><option value="location">Location</option><option value="todo">Not done first</option>
        </select></div>}
      <ul className="divide-y divide-line">
        {(() => {
          const needle = q.trim().toLowerCase();
          const ids = w.equipmentIds.filter((id) => { const e = L.equip(id); return !needle || !!e && `${e.tag} ${e.type} ${e.location ?? ""} ${e.areaServed ?? ""} ${e.manufacturer ?? ""}`.toLowerCase().includes(needle); });
          const key = (id: number) => { const e = L.equip(id); return sort === "tag" ? e?.tag ?? "" : sort === "type" ? e?.type ?? "" : sort === "location" ? e?.location ?? "" : sort === "todo" ? (unitDone(w.unitChecks?.[id]) ? "1" : "0") : ""; };
          return sort === "listed" ? ids : [...ids].sort((a, b) => key(a).localeCompare(key(b), undefined, { numeric: true }));
        })().map((id) => {
          const q = L.equip(id); if (!q) return null;
          const proc = procedureForType(s.procedures, q.type);
          const c = w.unitChecks?.[id];
          const n = c ? c.items.filter((x) => x.done).length : 0, total = c?.items.length ?? proc?.steps.length ?? 0;
          const isOpen = open === id; const done = unitDone(c); const bad = c?.items.some((x) => x.out);
          return (
            <li key={id} className="py-1.5">
              <div className="flex items-center gap-2">
                <Link href={`/equipment?id=${id}`} className="min-w-0 flex-1 text-[13px] hover:text-primary">
                  <span className="font-mono text-ink-2 mr-1.5">{q.tag}</span>{q.type}
                  {!compact && <span className="block text-ink-3 text-[12px] truncate">{[q.manufacturer, q.model, q.location].filter(Boolean).join(" · ")}</span>}
                </Link>
                {proc ? (
                  <button className={clsx("btn btn-sm shrink-0", compact && "!h-10")} aria-expanded={isOpen} aria-controls={`unit-${w.id}-${id}`} onClick={() => setOpen(isOpen ? null : id)}
                    style={bad ? { borderColor: "var(--danger)", color: "var(--danger)" } : done ? { color: "var(--ok)" } : undefined}>
                    {done ? <CheckCircle2 size={14} aria-hidden /> : bad ? <AlertTriangle size={14} aria-hidden /> : <ListChecks size={14} aria-hidden />}
                    Tasks <span className="num">{n}/{total}</span><ChevronDown size={13} className={clsx("transition-transform", isOpen && "rotate-180")} aria-hidden />
                  </button>
                ) : <span className="text-[12px] text-ink-3 shrink-0">no tasks</span>}
                {edit && <button className={clsx("btn btn-ghost btn-sm shrink-0", compact && "!h-10")} aria-label={`Remove ${q.tag || q.type} from this work order`}
                  onClick={() => {
                    if (c?.items.some((x) => x.done || x.value != null)) { window.alert(`${q.tag || q.type} has tasks or readings recorded on this job, so it stays on the work order.`); return; }
                    s.updateWO(w.id, { equipmentIds: w.equipmentIds.filter((x) => x !== id) });
                  }}><X size={13} aria-hidden /></button>}
              </div>
              {isOpen && <div id={`unit-${w.id}-${id}`}><UnitPanel w={w} eqId={id} compact={compact} /></div>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Equipment page: readings recorded on this unit across visits, newest first. */
export function UnitReadings({ eqId, workOrders, emptyText }: { eqId: number; workOrders: WorkOrder[]; emptyText?: string }) {
  const rows = workOrders.flatMap((w) => (w.unitChecks?.[eqId]?.items ?? []).filter((i) => i.value != null).map((i) => ({ w, i })))
    .sort((a, b) => (b.i.at ?? "").localeCompare(a.i.at ?? ""));
  if (!rows.length) return emptyText ? <p className="text-ink-3 text-[13.5px]">{emptyText}</p> : null;
  return (
    <section className="card overflow-x-auto">
      <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Readings</div>
      <table className="tbl text-[13px]"><thead><tr><th>Date</th><th>Reading</th><th className="text-right">Value</th><th>Spec</th><th>By</th><th>WO</th></tr></thead>
        <tbody>{rows.slice(0, 60).map(({ w, i }, k) => (
          <tr key={k}><td className="whitespace-nowrap">{fmtDateTime(i.at)}</td><td>{i.text}</td>
            <td className="text-right num font-medium" style={i.out ? { color: "var(--danger)" } : undefined}>{i.out && <AlertTriangle size={12} className="inline mr-1 -mt-0.5" aria-label="out of spec" />}{i.value} {i.unit}</td>
            <td className="text-ink-3">{specText(i.min, i.max, i.unit)}</td><td className="text-ink-2">{i.by}</td>
            <td><Link className="num text-primary" href={`/work-orders/view?id=${w.id}`}>{w.id}</Link></td></tr>))}</tbody></table>
    </section>
  );
}

/** Add a unit found on site: one of the building's units, or a new one created here (GPP "Lookup Equip" / "New Equip"). */
function AddUnit({ w, compact }: { w: WorkOrder; compact?: boolean }) {
  const s = useStore();
  const [mode, setMode] = useState<"" | "pick" | "new">("");
  const [pick, setPick] = useState("");
  const blank = { type: "", tag: "", manufacturer: "", model: "", serial: "", location: "" };
  const [f, setF] = useState(blank); const [err, setErr] = useState("");
  const others = s.equipment.filter((e) => e.buildingId === w.buildingId && !w.equipmentIds.includes(e.id));
  const types = s.settings.equipmentTypes ?? [];
  const add = (id: number) => { s.updateWO(w.id, { equipmentIds: [...w.equipmentIds, id] }); setMode(""); setPick(""); setF(blank); setErr(""); };
  const h = compact ? " !h-10" : "";
  if (!mode) return <button className={"btn btn-sm ml-auto" + h} onClick={() => setMode(others.length ? "pick" : "new")}><Plus size={13} aria-hidden />Add unit</button>;
  return (
    <div className="w-full mt-2 p-3 rounded-md bg-sunken space-y-2" role="group" aria-label="Add a unit to this work order">
      <div className="flex gap-2 text-[13px]" role="tablist">
        <button role="tab" aria-selected={mode === "pick"} className={clsx("btn btn-sm" + h, mode === "pick" && "btn-primary")} disabled={!others.length} onClick={() => setMode("pick")}>Unit at this building</button>
        <button role="tab" aria-selected={mode === "new"} className={clsx("btn btn-sm" + h, mode === "new" && "btn-primary")} onClick={() => setMode("new")}>New unit</button>
        <button className={"btn btn-ghost btn-sm ml-auto" + h} onClick={() => { setMode(""); setErr(""); }}>Cancel</button>
      </div>
      {mode === "pick" ? (
        <div className="flex flex-wrap gap-2 items-end">
          <label className="block flex-1 min-w-48"><span className="label">Unit</span>
            <select className="field mt-1" value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Choose…</option>
              {others.map((e) => <option key={e.id} value={e.id}>{[e.tag, e.type, e.location].filter(Boolean).join(" · ")}</option>)}</select></label>
          <button className={"btn btn-primary btn-sm" + h} disabled={!pick} onClick={() => add(Number(pick))}>Add to job</button>
        </div>
      ) : (
        <form noValidate onSubmit={(e) => {
          e.preventDefault();
          if (!f.type.trim()) { setErr("Enter the unit type"); return; }
          if (f.tag.trim() && s.equipment.some((x) => x.buildingId === w.buildingId && x.tag.toLowerCase() === f.tag.trim().toLowerCase())) { setErr(`Tag ${f.tag.trim()} is already used at this building: pick it from "Unit at this building"`); return; }
          const id = s.saveRecord("equipment", { buildingId: w.buildingId, type: f.type.trim(), tag: f.tag.trim(),
            ...Object.fromEntries((["manufacturer", "model", "serial", "location"] as const).filter((k) => f[k].trim()).map((k) => [k, f[k].trim()])) });
          add(id);
        }} className="grid sm:grid-cols-3 gap-2">
          <label className="block"><span className="label">Type *</span>
            <input className="field mt-1" list={`types-${w.id}`} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} aria-invalid={!!err && !f.type.trim()} />
            <datalist id={`types-${w.id}`}>{types.map((x) => <option key={x} value={x} />)}</datalist></label>
          {(["tag", "manufacturer", "model", "serial", "location"] as const).map((k) => (
            <label key={k} className="block"><span className="label">{{ tag: "Tag", manufacturer: "Make", model: "Model", serial: "Serial", location: "Location" }[k]}</span>
              <input className="field mt-1" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>))}
          {err && <p role="alert" className="sm:col-span-3 text-[12.5px]" style={{ color: "var(--danger)" }}>{err}</p>}
          <div className="sm:col-span-3"><button type="submit" className={"btn btn-primary btn-sm" + h}>Create and add to job</button></div>
        </form>
      )}
    </div>
  );
}
