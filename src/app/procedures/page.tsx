"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, Trash2, Pencil, Check, Gauge, Library } from "lucide-react";
import { useStore } from "@/lib/store";
import { parseStep, PM_LIBRARY, procedureForType, specText } from "@/lib/logic";
import { Field, PageHeader } from "@/components/ui";
import type { Procedure } from "@/lib/types";

type Draft = Omit<Procedure, "id"> & { id?: number; text: string; aliasText: string };
const blank = (type = ""): Draft => ({ name: type ? `${type} PM` : "", equipmentType: type, steps: [], text: "", aliasText: "" });

/** Procedure library: tasks per equipment type (shown on every unit of a work order) and checklists for whole work orders. */
function Procedures() {
  const s = useStore();
  const office = s.persona !== "tech";
  const [edit, setEdit] = useState<Draft | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const wanted = useSearchParams().get("type");
  useEffect(() => { if (wanted && office && !procedureForType(s.procedures, wanted)) setEdit(blank(wanted)); }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  const types = [...new Set([...(s.settings.equipmentTypes ?? []), ...s.equipment.map((e) => e.type)])].sort();
  const used = (id: number) => s.profiles.filter((p) => p.procedureId === id).length;
  const missing = PM_LIBRARY.filter((x) => !procedureForType(s.procedures, x.equipmentType) && !(x.aliases ?? []).some((a) => procedureForType(s.procedures, a)));
  const units = (p: Procedure) => s.equipment.filter((e) => procedureForType(s.procedures, e.type)?.id === p.id).length;

  return (
    <div className="space-y-4 max-w-4xl">
      <PageHeader title="Procedures" sub="Tasks per equipment type appear on every unit of that type in a work order (Tasks button); techs tick them off and enter readings on the phone. Procedures without a type are checklists you attach to a whole work order or PM profile."
        actions={office ? <div className="flex flex-wrap gap-2">
          {missing.length > 0 && <button className="btn" onClick={() => { missing.forEach((x) => s.saveProcedure({ ...x })); setMsg(`Added standard PM tasks for ${missing.length} equipment types.`); }}><Library size={15} />Add standard PM tasks ({missing.length} types)</button>}
          <button className="btn btn-primary" onClick={() => setEdit(blank())}><Plus size={15} />New procedure</button></div> : undefined} />
      {msg && <p role="status" className="text-[13px]" style={{ color: "var(--ok)" }}>{msg}</p>}
      {edit && (
        <div className="card p-4 grid sm:grid-cols-2 gap-3">
          <Field label="Name *"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="For equipment type" hint="Leave empty for a checklist you attach to whole work orders."><input className="field" list="proc-types" value={edit.equipmentType ?? ""} onChange={(e) => setEdit({ ...edit, equipmentType: e.target.value })} />
            <datalist id="proc-types">{types.map((t) => <option key={t} value={t} />)}</datalist></Field>
          <Field label="Also applies to (other names for this type, comma-separated)" className="sm:col-span-2"><input className="field" value={edit.aliasText} onChange={(e) => setEdit({ ...edit, aliasText: e.target.value })} placeholder="e.g. PRV, Heating Boiler" /></Field>
          <Field label="Steps (one per line) *" className="sm:col-span-2"
            hint={<>A reading ends with its unit in brackets, optionally with the acceptable range: <code>Measure pre-charge pressure [psi 12–15]</code>, <code>Amp draw [A ≤ 8.5]</code>, <code>Efficiency [% ≥ 80]</code>, <code>Inlet pressure [psi]</code>. A reading outside the range is flagged and posted as an alert on the work order.</>}>
            <textarea className="field !min-h-40 font-mono text-[13px]" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} placeholder={"Clean heat exchanger and burner\nSystem pressure [psi 12–25]\nRecord combustion efficiency [% ≥ 80]"} /></Field>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button className="btn" onClick={() => setEdit(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={!edit.name.trim() || !edit.text.trim()} onClick={() => {
              const aliases = edit.aliasText.split(",").map((x) => x.trim()).filter(Boolean);
              s.saveProcedure({ id: edit.id, name: edit.name.trim(), equipmentType: edit.equipmentType?.trim() || undefined, ...(aliases.length ? { aliases } : {}), steps: edit.text.split("\n").map((x) => x.trim()).filter(Boolean) });
              setEdit(null);
            }}><Check size={14} />Save</button>
          </div>
        </div>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        {[...s.procedures].sort((a, b) => (a.equipmentType ?? "~").localeCompare(b.equipmentType ?? "~")).map((p) => (
          <section key={p.id} className="card p-4">
            <div className="flex items-start gap-2">
              <div className="flex-1">
                <h2 className="font-semibold">{p.name}</h2>
                <p className="text-[12.5px] text-ink-3">{p.equipmentType ? <>Tasks for <b className="font-medium text-ink-2">{p.equipmentType}</b>{p.aliases?.length ? ` (also ${p.aliases.join(", ")})` : ""} · {units(p)} unit{units(p) === 1 ? "" : "s"}</> : "Checklist for whole work orders"} · {p.steps.length} steps{used(p.id) ? ` · used by ${used(p.id)} PM profile${used(p.id) > 1 ? "s" : ""}` : ""}</p>
              </div>
              {office && <>
                <button className="btn btn-ghost btn-sm" aria-label={`Edit ${p.name}`} onClick={() => setEdit({ ...p, text: p.steps.join("\n"), aliasText: (p.aliases ?? []).join(", ") })}><Pencil size={13} /></button>
                <button className="btn btn-ghost btn-sm" aria-label={`Delete ${p.name}`} onClick={() => confirm(`Delete ${p.name}?`) && s.removeProcedure(p.id)}><Trash2 size={13} /></button>
              </>}
            </div>
            <ol className="list-decimal pl-5 mt-2 space-y-0.5 text-[13.5px]">{p.steps.map((x, i) => { const st = parseStep(x); const reading = st.unit !== undefined || st.min != null || st.max != null; return (
              <li key={i}>{st.text}{reading && <span className="ml-1.5 inline-flex items-center gap-1 text-[12px] text-ink-3"><Gauge size={12} aria-label="reading" />{specText(st.min, st.max, st.unit) || st.unit}</span>}</li>); })}</ol>
          </section>
        ))}
      </div>
    </div>
  );
}

export default function Page() { return <Suspense><Procedures /></Suspense>; }
