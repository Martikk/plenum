"use client";
import { useState } from "react";
import { Plus, Trash2, Pencil, Check } from "lucide-react";
import { useStore } from "@/lib/store";
import { Field, PageHeader } from "@/components/ui";
import type { Procedure } from "@/lib/types";

/** Procedure library: reusable checklists attached to work orders and PM profiles. */
export default function Procedures() {
  const s = useStore();
  const office = s.persona !== "tech";
  const [edit, setEdit] = useState<(Omit<Procedure, "id"> & { id?: number; text: string }) | null>(null);
  const types = [...new Set(s.equipment.map((e) => e.type))].sort();
  const used = (id: number) => s.profiles.filter((p) => p.procedureId === id).length;

  return (
    <div className="space-y-4 max-w-4xl">
      <PageHeader title="Procedures" sub="Standard checklists. Attach one to a work order, or to a maintenance profile so every PM visit carries it; techs tick steps off on the phone."
        actions={office ? <button className="btn btn-primary" onClick={() => setEdit({ name: "", equipmentType: "", steps: [], text: "" })}><Plus size={15} />New procedure</button> : undefined} />
      {edit && (
        <div className="card p-4 grid sm:grid-cols-2 gap-3">
          <Field label="Name *"><input className="field" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="For equipment type"><input className="field" list="proc-types" value={edit.equipmentType ?? ""} onChange={(e) => setEdit({ ...edit, equipmentType: e.target.value })} />
            <datalist id="proc-types">{types.map((t) => <option key={t} value={t} />)}</datalist></Field>
          <Field label="Steps (one per line) *" className="sm:col-span-2"><textarea className="field !min-h-40" value={edit.text} onChange={(e) => setEdit({ ...edit, text: e.target.value })} placeholder={"Lock out / tag out\nInspect burner\n…"} /></Field>
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button className="btn" onClick={() => setEdit(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={!edit.name.trim() || !edit.text.trim()} onClick={() => {
              s.saveProcedure({ id: edit.id, name: edit.name.trim(), equipmentType: edit.equipmentType || undefined, steps: edit.text.split("\n").map((x) => x.trim()).filter(Boolean) });
              setEdit(null);
            }}><Check size={14} />Save</button>
          </div>
        </div>
      )}
      <div className="grid md:grid-cols-2 gap-4">
        {s.procedures.map((p) => (
          <section key={p.id} className="card p-4">
            <div className="flex items-start gap-2">
              <div className="flex-1">
                <h2 className="font-semibold">{p.name}</h2>
                <p className="text-[12.5px] text-ink-3">{p.equipmentType ?? "Any equipment"} · {p.steps.length} steps{used(p.id) ? ` · used by ${used(p.id)} PM profile${used(p.id) > 1 ? "s" : ""}` : ""}</p>
              </div>
              {office && <>
                <button className="btn btn-ghost btn-sm" aria-label="Edit" onClick={() => setEdit({ ...p, text: p.steps.join("\n") })}><Pencil size={13} /></button>
                <button className="btn btn-ghost btn-sm" aria-label="Delete" onClick={() => confirm(`Delete ${p.name}?`) && s.removeProcedure(p.id)}><Trash2 size={13} /></button>
              </>}
            </div>
            <ol className="list-decimal pl-5 mt-2 space-y-0.5 text-[13.5px]">{p.steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
          </section>
        ))}
      </div>
    </div>
  );
}
