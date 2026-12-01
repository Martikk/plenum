"use client";
import { useState } from "react";
import { Lock, RotateCcw } from "lucide-react";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { billing, deriveStatus, materialStage, money } from "@/lib/logic";
import type { Contract, WorkOrder } from "@/lib/types";

/** What's still open on a job before it's closed (closing ends its costing and moves it to history). */
export function closeChecks(w: WorkOrder, c: Contract, people: Parameters<typeof billing>[2], invoices: Parameters<typeof billing>[3]): string[] {
  const out: string[] = [];
  const st = deriveStatus(w);
  if (st !== "Complete") out.push(`Field work isn't complete (status ${st}).`);
  const b = billing(w, c, people, invoices);
  if (w.billType === "Billable" && b.remaining > 0.5) out.push(`${money(b.remaining)} of ${money(b.value)} not invoiced yet.`);
  if (b.outstandingHoldback > 0.5) out.push(`Holdback of ${money(b.outstandingHoldback)} not released.`);
  const drafts = invoices.filter((i) => i.woId === w.id && ["Draft", "Review Reqd", "Changes Reqd", "PO Requested", "Approved"].includes(i.status)).length;
  if (drafts) out.push(`${drafts} invoice${drafts === 1 ? "" : "s"} not sent yet.`);
  const noCost = w.materials.filter((m) => m.unitCost == null).length;
  if (noCost) out.push(`${noCost} material line${noCost === 1 ? "" : "s"} without cost.`);
  const waiting = w.materials.filter((m) => materialStage(m) === "to-order" || materialStage(m) === "ordered").length;
  if (waiting) out.push(`${waiting} part${waiting === 1 ? "" : "s"} still to order or on order.`);
  return out;
}

export function CloseJob({ w, c }: { w: WorkOrder; c: Contract }) {
  const s = useStore(); const can = useCan();
  const [open, setOpen] = useState(false);
  if (w.kind !== "WO" || !can("invoices.approve")) return null;
  if (w.closed) return <button className="btn" onClick={() => { if (confirm(`Reopen work order #${w.id}? It goes back to the open list and can be edited again.`)) s.reopenWO(w.id); }}><RotateCcw size={15} />Reopen</button>;
  const checks = closeChecks(w, c, s.people, s.invoices);
  return (
    <div className="relative">
      <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}><Lock size={15} />Close job</button>
      {open && (
        <div role="dialog" aria-label="Close work order" className="absolute right-0 top-11 z-20 card p-3 w-80 shadow-lg text-[13px] space-y-2">
          {checks.length === 0 ? <p style={{ color: "var(--ok)" }}>Everything is done and invoiced.</p> : (
            <><p className="font-medium" style={{ color: "var(--warn)" }}>Still open on this job:</p><ul className="list-disc pl-5 space-y-0.5">{checks.map((x) => <li key={x}>{x}</li>)}</ul></>)}
          <p className="text-ink-3">Closing ends costing on the job; it moves to history and can be reopened by management.</p>
          <div className="flex gap-2">
            <button className="btn btn-primary btn-sm" onClick={() => { s.closeWO(w.id); setOpen(false); }}>{checks.length ? "Close anyway" : "Close work order"}</button>
            <button className="btn btn-sm" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </div>)}
    </div>
  );
}
