"use client";
/** Work-order and quote milestones (T-27): when each step was first reached, and by whom. */
import { useState } from "react";
import { Flag, RotateCcw, ThumbsDown } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtDateTime, fmtDate, invoicedAt } from "@/lib/logic";
import { DECLINE_REASONS, type DeclineReason, type WoMilestone, type WorkOrder } from "@/lib/types";

const WO_ROWS: [WoMilestone | "invoiced", string][] = [["assigned", "Assigned"], ["responded", "Responded"], ["completed", "Completed"], ["invoiced", "Invoiced"], ["closed", "Closed"]];
const QO_ROWS: [WoMilestone, string][] = [["quoteAssigned", "Quote assigned"], ["quoteResponded", "Quote responded"], ["quoteCompleted", "Quote completed"], ["quoteSent", "Quote sent"], ["quoteApproved", "Quote approved"], ["quoteDeclined", "Quote declined"]];

export function Milestones({ w, classic }: { w: WorkOrder; classic?: boolean }) {
  const s = useStore(); const m = w.milestones ?? {};
  const inv = invoicedAt(w.id, s.invoices);
  const quoteRows = QO_ROWS.filter(([k]) => m[k]);
  const rows = [...(w.kind === "QO" ? QO_ROWS : quoteRows), ...(w.kind === "WO" ? WO_ROWS : [])];
  const body = (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[13px]" aria-label="Milestones">
      <dt className="text-ink-3">Created</dt><dd className="num">{fmtDateTime(w.createdAt)}</dd>
      {rows.map(([k, label]) => {
        const st = k === "invoiced" ? (inv ? { at: inv } : undefined) : m[k];
        return [<dt key={`${k}t`} className="text-ink-3">{label}</dt>,
          <dd key={`${k}d`} className="num">{st ? <>{k === "invoiced" ? fmtDate(st.at) : fmtDateTime(st.at)}{"by" in st && st.by ? <span className="text-ink-3"> · {st.by}</span> : null}</> : <span className="text-ink-3">—</span>}</dd>];
      })}
      {w.declineReason && <><dt className="text-ink-3">Decline reason</dt><dd>{w.declineReason}{w.declineNote ? <span className="text-ink-3"> — {w.declineNote}</span> : null}</dd></>}
    </dl>
  );
  if (classic) return body;
  return <div className="card p-4"><div className="flex items-center gap-2 font-semibold mb-2"><Flag size={15} className="text-ink-3" />Milestones</div>{body}</div>;
}

/** "Declined" asks why: one of the standard reasons (required) and an optional note. */
export function DeclineQuote({ w }: { w: WorkOrder }) {
  const s = useStore(); const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<DeclineReason | "">(""); const [note, setNote] = useState("");
  if (!open) return <button className="btn" onClick={() => setOpen(true)}><ThumbsDown size={15} />Declined</button>;
  return (
    <span className="inline-flex flex-wrap items-center gap-2 rounded-md border border-line p-2" role="group" aria-label="Decline the quote">
      <select className="field !w-auto !py-1" aria-label="Decline reason" value={reason} onChange={(e) => setReason(e.target.value as DeclineReason)}>
        <option value="">Why was it declined?</option>{DECLINE_REASONS.map((r) => <option key={r}>{r}</option>)}</select>
      <input className="field !w-56 !py-1" aria-label="Decline note" placeholder="Note (optional)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      <button className="btn btn-sm" disabled={!reason} onClick={() => { if (reason) s.setQuoteStatus(w.id, "Declined", { reason, note }); setOpen(false); }}>Mark declined</button>
      <button className="btn btn-sm btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
    </span>
  );
}

/** Revise a sent or declined quote: back to draft; sending it again makes the next revision. */
export function ReviseQuote({ w }: { w: WorkOrder }) {
  const s = useStore();
  return <button className="btn" onClick={() => s.setQuoteStatus(w.id, "Draft")} title="Edit the quote and send it again as a new revision"><RotateCcw size={15} />Revise quote</button>;
}

export const revLabel = (w: WorkOrder) => (w.quoteRevision ? ` rev ${w.quoteRevision}` : "");
