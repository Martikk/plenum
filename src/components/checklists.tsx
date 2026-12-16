"use client";
import { hasPerm } from "@/lib/perms";
import { useState } from "react";
import clsx from "clsx";
import { ClipboardCheck, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtDateTime } from "@/lib/logic";
import type { WorkOrder } from "@/lib/types";

/** Procedures attached to a work order, ticked off item by item in the field. */
export function Checklists({ w, compact }: { w: WorkOrder; compact?: boolean }) {
  const s = useStore();
  const [pick, setPick] = useState<number | "">("");
  const lists = w.checklists ?? [];
  const office = hasPerm(s, "office.records");
  const available = s.procedures.filter((p) => !lists.some((l) => l.procedureId === p.id));

  return (
    <div className={clsx(!compact && "card p-4")}>
      {!compact && <h3 className="font-semibold mb-2 inline-flex items-center gap-1.5"><ClipboardCheck size={15} className="text-ink-3" />Procedures</h3>}
      {lists.length === 0 && <p className="text-ink-3 text-[13px] mb-2">No procedure attached.</p>}
      {lists.map((l, li) => {
        const done = l.items.filter((i) => i.done).length;
        return (
          <div key={li} className="mb-3 last:mb-0">
            <div className="flex items-center justify-between mb-1.5">
              <span className="font-medium">{l.name}</span>
              <span className="num text-[12px]" style={{ color: done === l.items.length ? "var(--ok)" : "var(--text-3)" }}>{done}/{l.items.length}</span>
            </div>
            <ul className="space-y-1">
              {l.items.map((it, ii) => (
                <li key={ii}>
                  <label className={clsx("flex items-start gap-2 text-[13.5px] rounded-md px-1.5 py-1 hover:bg-sunken/60 cursor-pointer", compact && "py-2")}>
                    <input type="checkbox" className={clsx("mt-0.5", compact && "w-5 h-5")} checked={it.done} onChange={(e) => s.tickItem(w.id, li, ii, e.target.checked)} />
                    <span className="flex-1">
                      <span className={clsx(it.done && "line-through text-ink-3")}>{it.text}</span>
                      {it.done && it.by && <span className="block text-[11.5px] text-ink-3">{it.by} · {fmtDateTime(it.at)}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {office && available.length > 0 && (
        <div className="flex gap-2 mt-2">
          <select className="field !py-1" aria-label="Checklist to add" value={pick} onChange={(e) => setPick(e.target.value ? Number(e.target.value) : "")}>
            <option value="">Attach a procedure…</option>{available.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button className="btn btn-sm" disabled={!pick} onClick={() => { if (pick) { s.attachProcedure(w.id, pick); setPick(""); } }}><Plus size={13} />Attach</button>
        </div>
      )}
    </div>
  );
}
