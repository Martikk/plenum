"use client";
import {usePaging} from "@/components/paging";
import {RecordSheet} from "@/components/record-sheet";
import { useCan, hasPerm } from "@/lib/perms";
import { BuildingLink } from "@/components/building-ui";
import { whenSaved } from "@/lib/api";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Download, Plus, Search, AlertTriangle, Pencil, Check, QrCode, Trash2, Printer } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { downloadCSV } from "@/lib/csv";
import { beltsText, duplicateIds, filtersText, findBeltPrice, findFilterPrice, fmtDate, money2, refrigerantList, DEFAULT_VOLTAGES, underWarranty, unitFilters } from "@/lib/logic";
import { Chip, Field, PageHeader } from "./ui";
import { CROW } from "./classic";
import type { Equipment } from "@/lib/types";


/** Editable spec sheet for one unit. Techs may edit (field data); everyone else office. */
export function EquipmentSpecs({ e, classic }: { e: Equipment; classic?: boolean }) {
  const s = useStore();
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState<Equipment>(e);
  const office = hasPerm(s, "office.records");
  const rows: [keyof Equipment, string, "text" | "number" | "refrigerant" | "status" | "date" | "phase" | "yesno" | "building"][] = [
    ...(office ? [["buildingId", "Building", "building"] as [keyof Equipment, string, "building"]] : []),
    ["tag", "Tag", "text"], ["type", "Type", "text"], ["manufacturer", "Manufacturer", "text"], ["model", "Model", "text"],
    ["serial", "Serial #", "text"], ["mfgYear", "Year mfg", "number"], ["installedYear", "Installed (year)", "number"], ["warrantyUntil", "Warranty until", "date"], ["location", "Location", "text"], ["areaServed", "Area served", "text"],
    ["refrigerant", "Refrigerant", "refrigerant"], ["refrigerantLbs", "Charge (lb)", "number"], ["tonnage", "Tonnage", "number"], ["hp", "Horsepower", "number"], ["quantity", "Quantity", "number"],
    ["voltage", "Voltage", "text"], ["phase", "Phase", "phase"], ["economizer", "Economizer", "yesno"], ["customerRef", "Customer ref #", "text"], ["sort", "Sort", "number"], ["status", "Status", "status"], ["filtersChangedAt", "Filters changed", "text"],
  ];
  const num = (v: unknown) => (v === "" || v == null ? undefined : Number(v));
  const fl = f.filterItems ?? unitFilters(e);
  const bl = f.beltItems ?? (e.belts ? e.belts.split(/;|,/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(\d+)\s*[×x*]\s*(.+)$/i); return m ? { qty: Number(m[1]), code: m[2].trim() } : { qty: 1, code: x }; }) : []);
  const save = () => {
    const filterItems = fl.filter((x) => x.size.trim()).map((x) => ({ ...x, size: x.size.trim(), type: x.type?.trim() || undefined, qty: Number(x.qty) || 1 }));
    const beltItems = bl.filter((x) => x.code.trim()).map((x) => ({ code: x.code.trim(), qty: Number(x.qty) || 1 }));
    s.saveRecord("equipment", { ...f, sort: num(f.sort), installedYear: num(f.installedYear), mfgYear: num(f.mfgYear), refrigerantLbs: num(f.refrigerantLbs), tonnage: num(f.tonnage), hp: num(f.hp), quantity: num(f.quantity), buildingId: Number(f.buildingId), notes: f.notes?.trim() || undefined,
      filterItems: filterItems.length ? filterItems : undefined, filters: filterItems.length ? filtersText(filterItems) : undefined,
      beltItems: beltItems.length ? beltItems : undefined, belts: beltItems.length ? beltsText(beltItems) : undefined } as unknown as Record<string, unknown>);
    setEdit(false);
  };
  const shownFilters = unitFilters(e);
  const shownBelts = e.beltItems ?? [];
  // M-664: the company's own lists (Settings) first, then sizes and types from the price book.
  const sizes = [...new Set([...(s.settings.filterSizes ?? []), ...s.priceBook.filter((p) => p.category === "filter").map((p) => p.size!)])];
  const types = [...new Set([...(s.settings.filterTypes ?? []), ...s.priceBook.filter((p) => p.category === "filter" && p.filterType).map((p) => p.filterType!)])];
  const codes = [...new Set(s.priceBook.filter((p) => p.category === "belt").map((p) => p.size!))];
  return (
    <section className={classic ? "" : "card p-4"}>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className={classic ? "sr-only" : "font-semibold"}>Specifications {e.status === "Inactive" && <span className="ml-1 text-[12px] px-1.5 rounded align-middle" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>Inactive</span>}</h2>
        {s.persona !== "customer" as string && (edit
          ? <div className="flex gap-2"><button className="btn btn-sm" onClick={() => { setF(e); setEdit(false); }}>Cancel</button><button className="btn btn-primary btn-sm" disabled={!f.tag || !f.type} onClick={save}><Check size={13} />Save</button></div>
          : <div className="flex flex-wrap gap-2">
              <Link className="btn btn-sm" href={`/labels?ids=${e.id}`}><QrCode size={13} />QR label</Link>
              <Link className="btn btn-sm" href={`/print?doc=equipment&id=${e.id}`}><Printer size={13} />Print report</Link>
              {(e.filters || e.filterItems?.length) && <button className="btn btn-sm" title="Record that filters were replaced today" onClick={() => s.markFiltersChanged(e.id)}>Filters changed</button>}
              <button className="btn btn-sm" onClick={() => { setF(e); setEdit(true); }}><Pencil size={13} />Edit</button>
            </div>)}
      </div>
      <dl className={classic ? "space-y-0.5" : "grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3"}>
        {rows.map(([k, label, kind]) => (
          <div key={k} className={classic ? CROW : undefined}>
            <dt className={classic ? "sm:text-right text-[13.5px] sm:pt-2 text-ink-2" : "label"}>{label}{classic && ":"}</dt>
            <dd className={classic ? (edit ? "max-w-[260px]" : "field !bg-sunken !h-auto min-h-9 py-1.5 max-w-[260px]") : "mt-0.5"}>{edit
              ? kind === "building"
                ? <select className="field" aria-label={label} value={String(f.buildingId)} onChange={(ev) => setF({ ...f, buildingId: Number(ev.target.value) })}>{[...s.buildings].sort((a, b) => a.name.localeCompare(b.name)).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
                : kind === "refrigerant"
                ? <select className="field" aria-label={label} value={String(f[k] ?? "")} onChange={(ev) => setF({ ...f, [k]: ev.target.value || undefined })}><option value="">—</option>{refrigerantList(s.settings, f.refrigerant).map((r) => <option key={r} value={r}>{r}</option>)}</select>
                : kind === "status"
                ? <select className="field" aria-label={label} value={f.status ?? "Active"} onChange={(ev) => setF({ ...f, status: ev.target.value === "Inactive" ? "Inactive" : undefined })}><option>Active</option><option>Inactive</option></select>
                : kind === "phase"
                ? <select className="field" aria-label={label} value={f.phase ?? ""} onChange={(ev) => setF({ ...f, phase: (ev.target.value || undefined) as Equipment["phase"] })}><option value="">—</option><option value="1">1-phase</option><option value="3">3-phase</option></select>
                : kind === "yesno"
                ? <select className="field" aria-label={label} value={f[k] == null ? "" : f[k] ? "Yes" : "No"} onChange={(ev) => setF({ ...f, [k]: ev.target.value === "" ? undefined : ev.target.value === "Yes" })}><option value="">—</option><option>Yes</option><option>No</option></select>
                : kind === "date"
                ? <input aria-label={label} className="field num" type="date" value={String(f[k] ?? "")} onChange={(ev) => setF({ ...f, [k]: ev.target.value || undefined })} />
                : <input aria-label={label} list={k === "voltage" ? "volt-list" : undefined} className={`field ${kind === "number" ? "num" : ""} ${k === "serial" || k === "tag" ? "font-mono" : ""}`} type={kind === "number" ? "number" : "text"} step="0.1" value={String(f[k] ?? "")} onChange={(ev) => setF({ ...f, [k]: ev.target.value === "" ? undefined : ev.target.value })} />
              : <span className={k === "serial" || k === "tag" ? "font-mono" : ""}>{kind === "building" ? (s.buildings.find((b) => b.id === e.buildingId)?.name ?? "—") : k === "status" ? (e.status ?? "Active") : kind === "yesno" ? (e[k] == null ? "—" : e[k] ? "Yes" : "No") : k === "phase" ? (e.phase ? `${e.phase}-phase` : "—") : k === "warrantyUntil" && e.warrantyUntil ? <>{fmtDate(e.warrantyUntil)} {underWarranty(e) && <WarrantyBadge />}</> : e[k] != null && e[k] !== "" ? String(e[k]) + (k === "refrigerantLbs" ? " lb" : k === "tonnage" ? " tons (TR)" : k === "hp" ? " hp" : "") : <span className="text-ink-3">—</span>}</span>}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4">
        <div className="label mb-1">Notes</div>
        {edit ? <textarea aria-label="Equipment notes" className="field min-h-20" maxLength={4000} value={f.notes ?? ""} onChange={(ev) => setF({ ...f, notes: ev.target.value || undefined })} />
          : <p className="text-[13.5px] whitespace-pre-wrap">{e.notes || <span className="text-ink-3">—</span>}</p>}
      </div>

      <div className="grid md:grid-cols-2 gap-4 mt-4">
        <div>
          <div className="label mb-1">Filters</div>
          {edit ? (
            <div className="space-y-1.5">
              {fl.map((x, i) => (
                <div key={i} className="flex gap-1.5">
                  <input className="field !w-16 num" type="number" min={1} aria-label={`Filter ${i + 1} quantity`} value={x.qty} onChange={(ev) => setF({ ...f, filterItems: fl.map((y, j) => (j === i ? { ...y, qty: Number(ev.target.value) } : y)) })} />
                  <input className="field font-mono" list="flt-sizes" placeholder="20x25x2" aria-label={`Filter ${i + 1} size`} value={x.size} onChange={(ev) => setF({ ...f, filterItems: fl.map((y, j) => (j === i ? { ...y, size: ev.target.value } : y)) })} />
                  <input className="field !w-32" list="flt-types" placeholder="MERV 8" aria-label={`Filter ${i + 1} type`} value={x.type ?? ""} onChange={(ev) => setF({ ...f, filterItems: fl.map((y, j) => (j === i ? { ...y, type: ev.target.value } : y)) })} />
                  <button className="btn btn-ghost btn-sm" aria-label={`Remove filter ${i + 1}`} onClick={() => setF({ ...f, filterItems: fl.filter((_, j) => j !== i) })}><Trash2 size={13} /></button>
                </div>))}
              <button className="btn btn-sm" onClick={() => setF({ ...f, filterItems: [...fl, { qty: 1, size: "" }] })}><Plus size={13} />Add filter size</button>
              <datalist id="volt-list">{(s.settings.voltages?.length ? s.settings.voltages : DEFAULT_VOLTAGES).map((x) => <option key={x} value={x} />)}</datalist><datalist id="flt-sizes">{sizes.map((x) => <option key={x} value={x} />)}</datalist><datalist id="flt-types">{types.map((x) => <option key={x} value={x} />)}</datalist>
            </div>
          ) : shownFilters.length ? (
            <ul className="text-[13.5px] space-y-0.5">{shownFilters.map((x, i) => { const pr = findFilterPrice(s.priceBook, x.size, x.type); return (
              <li key={i}><span className="num">{x.qty} ×</span> <span className="font-mono">{x.size}</span>{x.type ? ` ${x.type}` : ""}{pr ? <span className="text-ink-3"> · {money2(pr.unitCost)} ea</span> : <span className="text-[12px]" style={{ color: "var(--warn)" }}> · not in catalog</span>}</li>); })}</ul>
          ) : <span className="text-ink-3">—</span>}
        </div>
        <div>
          <div className="label mb-1">Belts</div>
          {edit ? (
            <div className="space-y-1.5">
              {bl.map((x, i) => (
                <div key={i} className="flex gap-1.5">
                  <input className="field !w-16 num" type="number" min={1} aria-label={`Belt ${i + 1} quantity`} value={x.qty} onChange={(ev) => setF({ ...f, beltItems: bl.map((y, j) => (j === i ? { ...y, qty: Number(ev.target.value) } : y)) })} />
                  <input className="field font-mono" list="belt-codes" placeholder="A42" aria-label={`Belt ${i + 1} code`} value={x.code} onChange={(ev) => setF({ ...f, beltItems: bl.map((y, j) => (j === i ? { ...y, code: ev.target.value } : y)) })} />
                  <button className="btn btn-ghost btn-sm" aria-label={`Remove belt ${i + 1}`} onClick={() => setF({ ...f, beltItems: bl.filter((_, j) => j !== i) })}><Trash2 size={13} /></button>
                </div>))}
              <button className="btn btn-sm" onClick={() => setF({ ...f, beltItems: [...bl, { qty: 1, code: "" }] })}><Plus size={13} />Add belt</button>
              <datalist id="belt-codes">{codes.map((x) => <option key={x} value={x} />)}</datalist>
            </div>
          ) : shownBelts.length ? (
            <ul className="text-[13.5px] space-y-0.5">{shownBelts.map((x, i) => { const pr = findBeltPrice(s.priceBook, x.code); return (
              <li key={i}><span className="num">{x.qty} ×</span> <span className="font-mono">{x.code}</span>{pr ? <span className="text-ink-3"> · {money2(pr.unitCost)} ea</span> : <span className="text-[12px]" style={{ color: "var(--warn)" }}> · not in catalog</span>}</li>); })}</ul>
          ) : e.belts ? <span>{e.belts}</span> : <span className="text-ink-3">—</span>}
        </div>
      </div>
    </section>
  );
}

/** Equipment register: search across fields, filters, duplicate serials, CSV, add. */
export function EquipmentList() {
  const s = useStore(); const L = useLookups(); const canRec = useCan();
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [ref, setRef] = useState("");
  const [dupOnly, setDupOnly] = useState(false);
  const [adding, setAdding] = useState(false);
  const [n, setN] = useState({ buildingId: s.buildings[0]?.id ?? 0, type: "", tag: "", manufacturer: "", model: "", serial: "", location: "" });

  useEffect(() => {
    const u = new URLSearchParams(window.location.search);
    if (u.get("new") === "1") { setAdding(true); const b = Number(u.get("building")); if (b) setN((x) => ({ ...x, buildingId: b })); window.history.replaceState(null, "", "/equipment"); }
  }, []);
  const serialCount = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of s.equipment) if (e.serial) { const k = e.serial.trim().toUpperCase(); m.set(k, (m.get(k) ?? 0) + 1); }
    return m;
  }, [s.equipment]);
  // M-696: the same serial anywhere, or the same building + type + tag, is a possible duplicate.
  const sameTag = duplicateIds(s.equipment, (e) => (e.tag.trim() ? `${e.buildingId}|${e.type.trim().toLowerCase()}|${e.tag.trim().toUpperCase()}` : ""));
  const isDup = (e: Equipment) => (!!e.serial && (serialCount.get(e.serial.trim().toUpperCase()) ?? 0) > 1) || sameTag.has(e.id);
  const types = [...new Set(s.equipment.map((e) => e.type))].sort();
  const refs = [...new Set(s.equipment.map((e) => e.refrigerant).filter(Boolean))].sort() as string[];
  const qq = q.trim().toLowerCase();
  const list = s.equipment.filter((e) => {
    if (type && e.type !== type) return false;
    if (ref && e.refrigerant !== ref) return false;
    if (dupOnly && !isDup(e)) return false;
    if (!qq) return true;
    const b = L.building(e.buildingId);
    return [e.tag, e.type, e.manufacturer, e.model, e.serial, e.location, e.areaServed, e.refrigerant, e.filters, e.belts, b?.name, b?.address].join(" ").toLowerCase().includes(qq);
  }).sort((a, b) => (L.building(a.buildingId)?.name ?? "").localeCompare(L.building(b.buildingId)?.name ?? "") || a.tag.localeCompare(b.tag));
  const dups = s.equipment.filter(isDup).length;

  const paged=usePaging(list);
  return (
    <div className="space-y-4">
      <PageHeader title="Equipment" sub="Every unit across all buildings. Search by tag, model, serial, refrigerant, filter size or address."
        actions={<>
          <button className="btn" onClick={() => downloadCSV("equipment", ["ID", "Building", "Tag", "Type", "Manufacturer", "Model", "Serial", "Installed", "Location", "Area served", "Refrigerant", "Charge lb", "Filters", "Belts", "Last inspected"],
            list.map((e) => [e.id, L.building(e.buildingId)?.name, e.tag, e.type, e.manufacturer, e.model, e.serial, e.installedYear, e.location, e.areaServed, e.refrigerant, e.refrigerantLbs, e.filters, e.belts, e.lastInspected]))}><Download size={15} />CSV</button>
          {canRec("office.records") && <button className="btn btn-primary" onClick={() => setAdding(!adding)}><Plus size={15} />Add unit</button>}
        </>} />
      {adding && (
        <div className="card p-4 grid sm:grid-cols-4 gap-3 items-end">
          <Field label="Building"><select className="field" value={n.buildingId} onChange={(e) => setN({ ...n, buildingId: Number(e.target.value) })}>{s.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
          <Field label="Type *"><input className="field" list="eq-types" value={n.type} onChange={(e) => setN({ ...n, type: e.target.value })} /><datalist id="eq-types">{[...new Set([...(s.settings.equipmentTypes ?? []), ...types])].map((t) => <option key={t} value={t} />)}</datalist></Field>
          <Field label="Tag *"><input className="field font-mono" value={n.tag} onChange={(e) => setN({ ...n, tag: e.target.value })} /></Field>
          <Field label="Location"><input className="field" value={n.location} onChange={(e) => setN({ ...n, location: e.target.value })} /></Field>
          <Field label="Manufacturer"><input className="field" list="eq-mfr" value={n.manufacturer} onChange={(e) => setN({ ...n, manufacturer: e.target.value })} /><datalist id="eq-mfr">{[...new Set([...(s.settings.manufacturers ?? []), ...s.equipment.map((x) => x.manufacturer).filter(Boolean) as string[]])].sort().map((t) => <option key={t} value={t} />)}</datalist></Field>
          <Field label="Model"><input className="field" value={n.model} onChange={(e) => setN({ ...n, model: e.target.value })} /></Field>
          <Field label="Serial #"><input className="field font-mono" value={n.serial} onChange={(e) => setN({ ...n, serial: e.target.value })} /></Field>
          <button className="btn btn-primary" disabled={!n.type || !n.tag} onClick={() => {
            const id = s.saveRecord("equipment", { ...n, manufacturer: n.manufacturer || undefined, model: n.model || undefined, serial: n.serial || undefined, location: n.location || undefined });
            setAdding(false); whenSaved(() => { window.location.href = `/equipment?id=${id}`; });
          }}>Save unit</button>
        </div>
      )}
      <RecordSheet kind="equipment" records={list}/>
      <div className="card">
        <div className="p-3 border-b border-line flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-56 max-w-md"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input className="field !pl-8" placeholder="Tag, model, serial, refrigerant, filter size, address" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="field !w-auto" aria-label="Equipment type" value={type} onChange={(e) => setType(e.target.value)}><option value="">All types</option>{types.map((t) => <option key={t}>{t}</option>)}</select>
          <select className="field !w-auto" aria-label="Refrigerant" value={ref} onChange={(e) => setRef(e.target.value)}><option value="">Any refrigerant</option>{refs.map((r) => <option key={r}>{r}</option>)}</select>
          {dups > 0 && <Chip active={dupOnly} onClick={() => setDupOnly(!dupOnly)} count={dups}>Possible duplicates</Chip>}
          <span className="text-ink-3 text-[12.5px] ml-auto">{list.length} of {s.equipment.length}</span>
        </div>
      {paged.controls}
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Tag</th><th>Type</th><th>Make / model</th><th>Serial</th><th>Building · location</th><th>Refrigerant</th><th>Filters</th></tr></thead>
            <tbody>{paged.visible.map((e) => (
              <tr key={e.id} className="cursor-pointer" onClick={() => (window.location.href = `/equipment?id=${e.id}`)}>
                <td><Link href={`/equipment?id=${e.id}`} className="font-mono text-primary font-medium">{e.tag}</Link></td>
                <td>{e.type}</td>
                <td className="text-ink-2">{[e.manufacturer, e.model].filter(Boolean).join(" ") || "—"}</td>
                <td className="font-mono text-[12.5px]">{e.serial ?? "—"}{isDup(e) && <span title="Same serial on another unit" className="inline-flex ml-1 align-middle" style={{ color: "var(--warn)" }}><AlertTriangle size={12} /></span>}</td>
                <td><div><BuildingLink id={e.buildingId} /></div><div className="text-[12px] text-ink-3">{e.location}</div></td>
                <td className="text-ink-2 num">{e.refrigerant ? `${e.refrigerant}${e.refrigerantLbs ? ` · ${e.refrigerantLbs} lb` : ""}` : "—"}</td>
                <td className="text-ink-2 text-[12.5px]">{e.filters ?? "—"}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function WarrantyBadge() {
  return <span className="inline-flex items-center px-1.5 h-5 rounded text-[11.5px] font-medium align-middle" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Under warranty</span>;
}
