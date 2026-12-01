"use client";
import { useState } from "react";
import { Check, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { DOC_LABEL, DOC_SLOTS, fmtDate, MERGE_FIELDS, mergeFields, money2, pickTemplate, SLOT_LABEL } from "@/lib/logic";
import { Field } from "./ui";
import type { ContractType, DocKind, DocSlot, DocTemplate, WorkOrder } from "@/lib/types";

type DocState = Pick<ReturnType<typeof useStore.getState>, "contracts" | "buildings" | "orgs" | "people" | "docTemplates">;
/** Text blocks for a printed document: the picked or default template per slot, with merge fields filled. */
export function docTextFor(s: DocState, company: { name: string; phone: string }, doc: DocKind, w: WorkOrder | undefined, total?: number): Partial<Record<DocSlot, string>> {
  if (!w) return {};
  const c = s.contracts.find((k) => k.id === w.contractId);
  const b = s.buildings.find((x) => x.id === w.buildingId);
  const contactRole = w.roles.find((r) => (r.type === "Quote Contact" || r.type === "Property Contact" || r.type === "Key Contact") && r.personId);
  const vals = {
    customer: s.orgs.find((o) => o.id === w.orgId)?.name, site: b?.name, address: b ? `${b.address}, ${b.city}` : undefined, wo: String(w.id), po: w.po,
    date: fmtDate(new Date().toISOString()), valid_until: w.validUntil ? fmtDate(w.validUntil + (w.validUntil.length === 10 ? "T12:00" : "")) : undefined,
    total: total != null ? money2(total) : undefined, contact: s.people.find((p) => p.id === contactRole?.personId)?.name, company: company.name, phone: company.phone,
  };
  const out: Partial<Record<DocSlot, string>> = {};
  for (const slot of DOC_SLOTS[doc]) { const t = pickTemplate(s.docTemplates, doc, slot, w.docText, c); if (t) out[slot] = mergeFields(t.body, vals); }
  return out;
}
/** Printed text block (no label for opening/closing). */
export function DocSlotText({ text, label }: { text?: string; label?: string }) {
  if (!text) return null;
  return <div className="mb-5">{label && <div className="label mb-1">{label}</div>}<div className="whitespace-pre-wrap text-[13px]">{text}</div></div>;
}

/** On a quote / work order: which template fills each section of its printed documents. */
export function DocTextPicker({ w }: { w: WorkOrder }) {
  const s = useStore(); const can = useCan();
  const [open, setOpen] = useState(false);
  const c = s.contracts.find((k) => k.id === w.contractId);
  const docs: DocKind[] = w.kind === "QO" ? ["quote"] : ["invoice", "wo"];
  const edit = can("office.records") && !w.closed;
  const set = (slot: DocSlot, v: string) => {
    const next = { ...(w.docText ?? {}) };
    if (v === "") delete next[slot]; else next[slot] = Number(v);
    s.updateWO(w.id, { docText: Object.keys(next).length ? next : undefined });
  };
  const summary = docs.flatMap((d) => DOC_SLOTS[d].map((slot) => pickTemplate(s.docTemplates, d, slot, w.docText, c)).filter(Boolean)).length;
  return (
    <section className="card p-3" aria-label="Document text">
      <div className="flex items-center gap-2">
        <FileText size={14} className="text-ink-3" /><span className="font-semibold text-[14px] flex-1">Document text <span className="font-normal text-ink-3 text-[12.5px]">· {summary} section{summary === 1 ? "" : "s"} from templates</span></span>
        <button className="btn btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide" : "Choose"}</button>
      </div>
      {open && docs.map((d) => (
        <div key={d} className="mt-2">
          {docs.length > 1 && <div className="label mb-1">{DOC_LABEL[d]}</div>}
          <div className="grid sm:grid-cols-2 gap-2">
            {DOC_SLOTS[d].map((slot) => {
              const opts = s.docTemplates.filter((t) => t.doc === d && t.slot === slot);
              const def = pickTemplate(s.docTemplates, d, slot, undefined, c);
              const v = w.docText?.[slot];
              return (
                <Field key={slot} label={SLOT_LABEL[slot]}>
                  <select className="field" disabled={!edit} value={v == null ? "" : String(v)} onChange={(e) => set(slot, e.target.value)}>
                    <option value="">{def ? `Default: ${def.name}` : "Default: none"}</option>
                    <option value="0">— leave out —</option>
                    {opts.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </Field>);
            })}
          </div>
        </div>))}
    </section>
  );
}

type Draft = Omit<DocTemplate, "id" | "updatedAt" | "updatedBy"> & { id?: number };
const blank = (): Draft => ({ name: "", doc: "quote", slot: "terms", body: "", isDefault: false });

/** Settings: the company's document templates. */
export function DocTemplatesSettings() {
  const s = useStore(); const can = useCan();
  const [d, setD] = useState<Draft | null>(null);
  if (!can("office.records")) return null;
  const units = s.settings.businessUnits ?? [];
  const ok = d && d.name.trim() && d.body.trim() && DOC_SLOTS[d.doc].includes(d.slot);
  return (
    <section className="card p-5 space-y-3" aria-labelledby="doc-tpl-h">
      <div className="flex items-center"><div className="flex-1"><h2 id="doc-tpl-h" className="font-semibold">Document templates</h2>
        <p className="text-[12.5px] text-ink-3">Text printed on quotes, invoices and field reports. Defaults apply automatically (a business-unit or contract-type match wins); others can be picked on each record. Fields: {MERGE_FIELDS.map((f) => `{${f}}`).join(" ")}</p></div>
        {!d && <button className="btn" onClick={() => setD(blank())}><Plus size={14} />New template</button>}</div>
      {d && (
        <div className="rounded-lg border border-line p-3 space-y-2">
          <div className="grid sm:grid-cols-4 gap-2">
            <Field label="Name" className="sm:col-span-2"><input className="field" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
            <Field label="Document"><select className="field" value={d.doc} onChange={(e) => { const doc = e.target.value as DocKind; setD({ ...d, doc, slot: DOC_SLOTS[doc].includes(d.slot) ? d.slot : DOC_SLOTS[doc][0] }); }}>{(Object.keys(DOC_SLOTS) as DocKind[]).map((k) => <option key={k} value={k}>{DOC_LABEL[k]}</option>)}</select></Field>
            <Field label="Section"><select className="field" value={d.slot} onChange={(e) => setD({ ...d, slot: e.target.value as DocSlot })}>{DOC_SLOTS[d.doc].map((k) => <option key={k} value={k}>{SLOT_LABEL[k]}</option>)}</select></Field>
          </div>
          <Field label="Text"><textarea className="field min-h-28" value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} placeholder="Dear {contact}, …" /></Field>
          <div className="grid sm:grid-cols-4 gap-2 items-end">
            <label className="text-[13px] inline-flex items-center gap-1.5 h-9"><input type="checkbox" checked={!!d.isDefault} onChange={(e) => setD({ ...d, isDefault: e.target.checked })} />Use by default</label>
            <Field label="Only for business unit"><select className="field" value={d.businessUnit ?? ""} onChange={(e) => setD({ ...d, businessUnit: e.target.value || undefined })}><option value="">Any</option>{units.map((u) => <option key={u}>{u}</option>)}</select></Field>
            <Field label="Only for contract type"><select className="field" value={d.contractType ?? ""} onChange={(e) => setD({ ...d, contractType: (e.target.value || undefined) as ContractType | undefined })}><option value="">Any</option>{["Service", "Maintenance", "Installation"].map((u) => <option key={u}>{u}</option>)}</select></Field>
            <div className="flex gap-2"><button className="btn btn-primary" disabled={!ok} onClick={() => { s.saveDocTemplate({ ...d, name: d.name.trim() }); setD(null); }}><Check size={14} />Save template</button><button className="btn" onClick={() => setD(null)}>Cancel</button></div>
          </div>
        </div>)}
      {(Object.keys(DOC_SLOTS) as DocKind[]).map((doc) => {
        const list = s.docTemplates.filter((t) => t.doc === doc).sort((a, b) => DOC_SLOTS[doc].indexOf(a.slot) - DOC_SLOTS[doc].indexOf(b.slot) || a.name.localeCompare(b.name));
        return list.length ? (
          <div key={doc}>
            <div className="label mb-1">{DOC_LABEL[doc]}</div>
            <ul className="divide-y divide-line border border-line rounded-lg">{list.map((t) => (
              <li key={t.id} className="px-3 py-2 flex items-start gap-3 text-[13px]">
                <span className="w-28 shrink-0 text-ink-3">{SLOT_LABEL[t.slot]}</span>
                <span className="flex-1 min-w-0"><span className="font-medium">{t.name}</span>{t.isDefault && <span className="ml-1.5 text-[11px] px-1 rounded bg-primary-soft text-primary">default{t.businessUnit ? ` · ${t.businessUnit}` : ""}{t.contractType ? ` · ${t.contractType}` : ""}</span>}
                  <span className="block text-ink-3 truncate">{t.body}</span></span>
                <button className="text-ink-3 hover:text-ink" aria-label={`Edit ${t.name}`} onClick={() => setD({ ...t })}><Pencil size={13} /></button>
                <button className="text-ink-3 hover:text-ink" aria-label={`Delete ${t.name}`} onClick={() => { if (confirm(`Delete template "${t.name}"?`)) s.removeDocTemplate(t.id); }}><Trash2 size={13} /></button>
              </li>))}</ul>
          </div>) : null;
      })}
    </section>
  );
}
