"use client";
import {Sheet,validMoney} from "@/components/sheet";
import { useCan } from "@/lib/perms";
import { useState } from "react";
import { Plus, Trash2, Search } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtDate, money2 } from "@/lib/logic";
import { Field, PageHeader } from "@/components/ui";
import type { MaterialType, PriceItem } from "@/lib/types";
import { ClassicSearch, LayoutSwitch, useLayout } from "@/components/classic";
import { MaterialSearch } from "@/components/wave6";

const TYPES: MaterialType[] = ["Equipment", "Materials", "Parts", "Supplies", "Tools", "Subtrade", "Truck Charge", "Other", "Filters from Stock", "Refrigerant Purchased", "Refrigerant from Stock", "Truck Stock Purchased", "Truck Stock from Stock"];

export default function PriceBook() {
  const s = useStore();
  const can = useCan();
  const canEdit = can("pricebook.edit");
  const [layout, setLayout] = useLayout();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<"" | "parts" | "filter" | "belt">("");
  const [f, setF] = useState({ sku: "", name: "", type: "Parts" as MaterialType, unitCost: "", vendor: "", category: "" as "" | "filter" | "belt", size: "", filterType: "" });
  const qq = q.trim().toLowerCase();
  const list = s.priceBook.filter((p) => (!cat || (cat === "parts" ? !p.category : p.category === cat)) && (!qq || `${p.sku} ${p.name} ${p.vendor} ${p.size ?? ""} ${p.filterType ?? ""}`.toLowerCase().includes(qq))).sort((a, b) => a.name.localeCompare(b.name));
  const n = (c: typeof cat) => s.priceBook.filter((p) => (c === "parts" ? !p.category : p.category === c)).length;
  const stale = (iso: string) => Date.now() - new Date(iso).getTime() > 180 * 864e5;

  const addForm = (
          <div className="p-3 border-t border-line bg-sunken/40 flex flex-wrap gap-2 items-end">
            <Field label="SKU"><input className="field !w-32 font-mono" value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} /></Field>
            <Field label="Item" className="flex-1 min-w-56"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Catalog"><select className="field" value={f.category} onChange={(e) => { const c = e.target.value as typeof f.category; setF({ ...f, category: c, type: c === "filter" ? "Filters from Stock" : c === "belt" ? "Parts" : f.type }); }}><option value="">Part / material</option><option value="filter">Filter</option><option value="belt">Belt</option></select></Field>
            {f.category && <Field label={f.category === "filter" ? "Size (e.g. 20x25x2)" : "Belt code (e.g. A42)"}><input className="field !w-36 font-mono" value={f.size} onChange={(e) => setF({ ...f, size: e.target.value })} /></Field>}
            {f.category === "filter" && <Field label="Filter type"><input className="field !w-32" list="filter-types" placeholder="MERV 8" value={f.filterType} onChange={(e) => setF({ ...f, filterType: e.target.value })} /></Field>}
            <Field label="Type"><select className="field" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as MaterialType })}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
            <Field label="Vendor"><input className="field !w-40" value={f.vendor} onChange={(e) => setF({ ...f, vendor: e.target.value })} /></Field>
            <Field label="Unit cost"><input type="number" step="0.01" className="field !w-28 num" value={f.unitCost} onChange={(e) => setF({ ...f, unitCost: e.target.value })} /></Field>
            <button className="btn" disabled={!f.name.trim() || f.unitCost === "" || (!!f.category && !f.size.trim())} onClick={() => { s.upsertPrice({ sku: f.sku || undefined, name: f.name.trim(), type: f.type, unitCost: Number(f.unitCost), vendor: f.vendor || undefined, ...(f.category ? { category: f.category, size: f.size.trim(), ...(f.filterType.trim() ? { filterType: f.filterType.trim() } : {}) } : {}) }); setF({ ...f, sku: "", name: "", unitCost: "", vendor: "", size: "", filterType: "" }); }}><Plus size={15} />Add</button>
            <datalist id="filter-types">{[...new Set(s.priceBook.map((p) => p.filterType).filter(Boolean))].map((t) => <option key={t} value={t} />)}</datalist>
          </div>
  );
  const costCell = (p: PriceItem) => canEdit
    ? <input type="number" step="0.01" min={0} className="field !w-28 !py-1 text-right num" aria-label={`Unit cost for ${p.name}`} defaultValue={p.unitCost}
        onBlur={(e) => { const v = Number(e.target.value); if (!Number.isNaN(v) && v !== p.unitCost) s.upsertPrice({ ...p, unitCost: v }); }} />
    : <span className="num">{money2(p.unitCost)}</span>;
  if (layout === "classic") return (
    <div className="space-y-4">
      <ClassicSearch title="Price Book" setLayout={setLayout} rows={[...s.priceBook].sort((a, b) => a.name.localeCompare(b.name))} rowKey={(p) => p.id}
        fields={[
          { label: "SKU", kind: "text", get: (p) => p.sku },
          { label: "Item", kind: "text", get: (p) => p.name },
          { label: "Catalog", kind: "select", get: (p) => (p.category === "filter" ? "Filters" : p.category === "belt" ? "Belts" : "Parts & materials"), options: ["Parts & materials", "Filters", "Belts"] },
          { label: "Type", kind: "select", get: (p) => p.type },
          { label: "Size / Code", kind: "text", get: (p) => `${p.size ?? ""} ${p.filterType ?? ""}` },
          { label: "Vendor", kind: "select", get: (p) => p.vendor },
        ]}
        cols={[
          { h: "SKU", c: (p) => <span className="font-mono text-[12.5px]">{p.sku}</span> },
          { h: "Item", c: (p) => p.name },
          { h: "Type", c: (p) => (p.category === "filter" ? "Filter" : p.category === "belt" ? "Belt" : p.type) },
          { h: "Size / Code", c: (p) => <span className="font-mono text-[12.5px]">{p.size ?? ""}{p.filterType ? ` · ${p.filterType}` : ""}</span> },
          { h: "Vendor", c: (p) => p.vendor },
          { h: "Unit Cost", right: true, c: costCell },
          { h: "Updated", c: (p) => <span style={{ color: stale(p.updatedAt) ? "var(--warn)" : undefined }}>{fmtDate(p.updatedAt)}</span> },
          ...(canEdit ? [{ h: "Delete", c: (p: PriceItem) => <button className="btn btn-ghost btn-sm" aria-label={`Delete ${p.name}`} onClick={() => confirm(`Remove ${p.name}?`) && s.removePrice(p.id)}><Trash2 size={14} /></button> }] : []),
        ]} />
      {canEdit && <section className="card" aria-label="Add a price book item"><h2 className="font-semibold px-3 pt-3">Add item</h2>{addForm}</section>}
      <MaterialSearch />
    </div>);

  return (
    <div className="space-y-4 max-w-5xl">
      {canEdit&&<Sheet name="Edit price book" columns={["Name","SKU","Cost","Supplier"]} rows={list.map(p=>({id:String(p.id),label:"#"+p.id,cells:[p.name,p.sku||"",String(p.unitCost),p.vendor||""]}))} validate={([name,,cost])=>!name.trim()||name.length>200?"Check name":!validMoney(cost)||Number(cost)>1e6?"Invalid cost":""} save={rows=>rows.forEach(({id,cells})=>s.upsertPrice({...s.priceBook.find(p=>p.id===+id)!,name:cells[0],sku:cells[1],unitCost:+cells[2],vendor:cells[3]}))}/>}
      <PageHeader title="Price book" sub="Purchase costs (before tax) for common parts and materials. When a tech or coordinator adds a material with a matching name, the cost fills in automatically, so quotes don't go out with missing costs." actions={<LayoutSwitch layout="modern" setLayout={setLayout} className="" />} />
      <div className="card">
        <div className="p-3 border-b border-line flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-48 max-w-sm"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input className="field !pl-8" placeholder="Search SKU, name, vendor" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Catalog">{([["", "All"], ["parts", "Parts & materials"], ["filter", "Filters"], ["belt", "Belts"]] as [typeof cat, string][]).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={cat === k} className={`btn btn-sm ${cat === k ? "btn-primary" : ""}`} onClick={() => setCat(k)}>{l}{k && <span className="num opacity-70">{n(k)}</span>}</button>))}</div>
          <span className="text-ink-3 text-[12.5px] ml-auto">{list.length} of {s.priceBook.length}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>SKU</th><th>Item</th><th>Type</th><th>Size / code</th><th>Vendor</th><th className="text-right">Unit cost</th><th>Updated</th><th></th></tr></thead>
            <tbody>{list.map((p) => (
              <tr key={p.id}>
                <td className="font-mono text-[12.5px] text-ink-2">{p.sku}</td>
                <td className="font-medium">{p.name}</td>
                <td className="text-ink-2">{p.category === "filter" ? "Filter" : p.category === "belt" ? "Belt" : p.type}</td>
                <td className="font-mono text-[12.5px]">{p.size ?? ""}{p.filterType ? <span className="font-sans text-ink-3"> · {p.filterType}</span> : null}</td>
                <td className="text-ink-2">{p.vendor}</td>
                <td className="text-right">{canEdit
                  ? <input type="number" step="0.01" min={0} className="field !w-28 !py-1 text-right num" aria-label={`Unit cost for ${p.name}`} defaultValue={p.unitCost}
                      onBlur={(e) => { const v = Number(e.target.value); if (!Number.isNaN(v) && v !== p.unitCost) s.upsertPrice({ ...p, unitCost: v }); }} />
                  : <span className="num">{money2(p.unitCost)}</span>}</td>
                <td className="num text-[12.5px]" style={{ color: stale(p.updatedAt) ? "var(--warn)" : "var(--text-3)" }} title={stale(p.updatedAt) ? "Older than 6 months: check with supplier" : undefined}>{fmtDate(p.updatedAt)}</td>
                <td className="text-right">{canEdit && <button className="btn btn-ghost btn-sm" aria-label="Delete" onClick={() => confirm(`Remove ${p.name}?`) && s.removePrice(p.id)}><Trash2 size={14} /></button>}</td>
              </tr>))}
            </tbody>
          </table>
        </div>
        {canEdit && addForm}
      </div>
      <MaterialSearch />
    </div>
  );
}
