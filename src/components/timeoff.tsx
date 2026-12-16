"use client";
import { useState } from "react";
import { Trash2, Plus, Check, X, CalendarPlus } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtDate, offWindow, ymd } from "@/lib/logic";

const tm = (v: string) => v || undefined;
const timesOk = (f: { start: string; end: string; startTime: string; endTime: string }) => !(f.start === f.end && f.startTime && f.endTime && f.endTime <= f.startTime);
import { useCan } from "@/lib/perms";
import { Field } from "./ui";
import { QuickDateField } from "./wave6";
import type { TimeOff } from "@/lib/types";

const KINDS: TimeOff["kind"][] = ["Vacation", "Sick", "Training", "Stat holiday", "Other"];
const span = (t: TimeOff) => { const a = fmtDate(t.start + "T12:00") + (t.startTime ? ` ${t.startTime}` : ""); const b = (t.start === t.end ? "" : fmtDate(t.end + "T12:00")) + (t.endTime ? ` ${t.endTime}` : ""); return b.trim() ? `${a} – ${b.trim()}` : a; };
const days = (t: TimeOff) => Math.round((Date.parse(t.end) - Date.parse(t.start)) / 864e5) + 1;
const STATUS_STYLE: Record<string, React.CSSProperties> = {
  Requested: { background: "var(--warn-bg)", color: "var(--warn)" }, Rejected: { background: "var(--danger-bg)", color: "var(--danger)" }, Withdrawn: { color: "var(--text-3)" },
};
export function TimeOffStatus({ t }: { t: TimeOff }) {
  if (!t.status || t.status === "Approved") return null;
  return <span className="text-[11.5px] px-1.5 rounded ml-1" style={STATUS_STYLE[t.status]}>{t.status === "Requested" ? "awaiting approval" : t.status.toLowerCase()}</span>;
}

/** Time off and company holidays: requests to approve, upcoming time off, BC statutory holidays. Approved time off blocks scheduling. */
export function TimeOffPanel() {
  const s = useStore(); const can = useCan();
  const today = ymd(new Date());
  const staff = s.people.filter((p) => p.kind === "staff" && p.group !== "Office");
  const [f, setF] = useState({ personId: staff[0]?.id ?? 0, kind: "Vacation" as TimeOff["kind"], start: today, end: today, note: "", startTime: "", endTime: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [reason, setReason] = useState<Record<number, string>>({}); const [skipEmail, setSkipEmail] = useState(false);
  const pending = s.timeOff.filter((t) => t.status === "Requested" && t.end >= today).sort((a, b) => a.start.localeCompare(b.start));
  const upcoming = s.timeOff.filter((t) => t.end >= today && t.status !== "Requested" && t.status !== "Withdrawn").sort((a, b) => a.start.localeCompare(b.start));
  const who = (id: number) => (id === 0 ? "Whole company" : s.people.find((p) => p.id === id)?.name ?? `#${id}`);
  const decide = can("timeoff.approve");
  const year = new Date().getFullYear();
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 3000); };

  return (
    <section className="card p-4 mb-4">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <h2 className="font-semibold flex-1">Time off & holidays</h2>
        {decide && [year, year + 1].map((y) => <button key={y} className="btn btn-sm" onClick={() => { const n = s.addStatHolidays(y); flash(n ? `Added ${n} BC statutory holidays for ${y}.` : `BC statutory holidays for ${y} are already in.`); }}><CalendarPlus size={13} />BC holidays {y}</button>)}
        {msg && <span role="status" className="text-[13px]" style={{ color: "var(--ok)" }}>{msg}</span>}
      </div>

      {pending.length > 0 && (
        <div className="mb-4 rounded-lg border p-3" style={{ borderColor: "var(--warn)" }}>
          <div className="flex flex-wrap items-center gap-2 mb-1"><div className="label flex-1" style={{ color: "var(--warn)" }}>Requests awaiting approval ({pending.length})</div>
            {decide && <label className="text-[12.5px] inline-flex items-center gap-1.5" title="The person is still notified in the app"><input type="checkbox" checked={skipEmail} onChange={(e) => setSkipEmail(e.target.checked)} />Skip email notice</label>}</div>
          <ul className="divide-y divide-[var(--border)]">
            {pending.map((t) => {
              const clash = s.workOrders.flatMap((w) => w.roles.map((r) => ({ w, r }))).filter(({ r }) => { if (r.personId !== t.personId || !r.start) return false;
                // M-221: a partial day clashes only with bookings inside its hours.
                const st = new Date(r.start); const en = r.end ? new Date(r.end) : new Date(st.getTime() + 36e5); const d = ymd(st);
                const ow = offWindow(t, d); return !!ow && st.getHours() * 60 + st.getMinutes() < ow[1] && (ymd(en) === d ? en.getHours() * 60 + en.getMinutes() : 1440) > ow[0]; });
              return (
                <li key={t.id} className="py-2 flex flex-wrap items-center gap-2">
                  <span className="flex-1 min-w-60"><span className="font-medium">{who(t.personId)}</span> · {t.kind} · <span className="num">{span(t)}</span> ({days(t)} day{days(t) === 1 ? "" : "s"}){t.note ? ` · “${t.note}”` : ""}
                    {clash.length > 0 && <span className="block text-[12px]" style={{ color: "var(--warn)" }}>Already scheduled then: {clash.map(({ w }) => `#${w.id}`).join(", ")}</span>}</span>
                  {decide && <>
                    <input className="field !h-8 !w-48 text-[12.5px]" placeholder="Reason (if rejecting)" aria-label={`Reason for ${who(t.personId)}`} value={reason[t.id] ?? ""} onChange={(e) => setReason({ ...reason, [t.id]: e.target.value })} />
                    <button className="btn btn-sm btn-primary" onClick={() => s.decideTimeOff(t.id, "Approved", undefined, skipEmail)}><Check size={13} />Approve</button>
                    <button className="btn btn-sm" onClick={() => s.decideTimeOff(t.id, "Rejected", reason[t.id], skipEmail)}><X size={13} />Reject</button>
                  </>}
                </li>);
            })}
          </ul>
        </div>
      )}

      <div className="grid lg:grid-cols-[1fr_1.2fr] gap-4">
        <div>
          {upcoming.length === 0 ? <p className="text-ink-3">Nothing upcoming.</p> : (
            <ul className="divide-y divide-[var(--border)]">
              {upcoming.map((t) => (
                <li key={t.id} className="py-1.5 flex items-center gap-3">
                  <span className="num text-ink-2 w-36 shrink-0">{span(t)}</span>
                  <span className="flex-1 min-w-0 truncate"><span className="font-medium">{who(t.personId)}</span> · {t.kind}{t.note ? ` · ${t.note}` : ""}<TimeOffStatus t={t} />{t.status === "Rejected" && t.decisionNote ? <span className="text-ink-3"> — {t.decisionNote}</span> : null}</span>
                  {t.personId !== 0 && <input type="date" className="field !w-36 !h-8 num text-[12.5px]" aria-label={`Paid date for ${who(t.personId)} ${span(t)}`} title="Paid in payroll on" value={t.paidDate ?? ""} onChange={(e) => s.saveTimeOff({ ...t, paidDate: e.target.value || undefined })} />}
                  <button className="text-ink-3 hover:text-ink" aria-label={`Remove ${who(t.personId)} ${span(t)}`} onClick={() => s.removeTimeOff(t.id)}><Trash2 size={14} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="grid sm:grid-cols-2 gap-2 items-end content-start">
          <Field label="Who"><select className="field" value={f.personId} onChange={(e) => { const id = Number(e.target.value); setF({ ...f, personId: id, kind: id === 0 ? "Stat holiday" : f.kind === "Stat holiday" ? "Vacation" : f.kind }); }}>
            <option value={0}>Whole company (holiday)</option>{staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Type"><select className="field" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as TimeOff["kind"] })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
          <Field label="From"><QuickDateField label="From" value={f.start} onChange={(v) => setF((x) => ({ ...x, start: v, end: v > x.end ? v : x.end }))} /></Field>
          <Field label="To (inclusive)"><QuickDateField label="To (inclusive)" value={f.end} min={f.start} onChange={(v) => setF((x) => ({ ...x, end: v }))} /></Field>
          <Field label="Leaves at (first day)"><input type="time" className="field" value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} /></Field>
          <Field label="Back at (last day)"><input type="time" className="field" value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} /></Field>
          <Field label="Note" className="sm:col-span-2"><input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="optional" /></Field>
          {!timesOk(f) && <p className="sm:col-span-2 text-[12.5px]" style={{ color: "var(--danger)" }}>Back time must be after the off time.</p>}
          <button className="btn sm:col-span-2 justify-center" disabled={!f.start || f.end < f.start || !timesOk(f)} onClick={() => { s.saveTimeOff({ personId: f.personId, kind: f.kind, start: f.start, end: f.end, note: f.note || undefined, startTime: tm(f.startTime), endTime: tm(f.endTime) }); setF({ ...f, note: "", startTime: "", endTime: "" }); }}><Plus size={15} />Add (approved)</button>
        </div>
      </div>
    </section>
  );
}

/** Tech's own time off: request, see the decision, withdraw a pending request. */
export function MyTimeOff({ personId }: { personId: number }) {
  const s = useStore();
  const today = ymd(new Date());
  const [f, setF] = useState({ kind: "Vacation" as TimeOff["kind"], start: today, end: today, note: "", startTime: "", endTime: "" });
  const [open, setOpen] = useState(false);
  const mine = s.timeOff.filter((t) => t.personId === personId && t.end >= today).sort((a, b) => a.start.localeCompare(b.start));
  return (
    <section className="card p-4 space-y-2" aria-labelledby="my-timeoff-h">
      <div className="flex items-center"><h2 id="my-timeoff-h" className="font-semibold flex-1">My time off</h2><button className="btn btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}><Plus size={13} />Request</button></div>
      {open && (
        <div className="grid grid-cols-2 gap-2 items-end">
          <Field label="Type"><select className="field" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as TimeOff["kind"] })}>{KINDS.filter((k) => k !== "Stat holiday").map((k) => <option key={k}>{k}</option>)}</select></Field>
          <Field label="Note"><input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="optional" /></Field>
          <Field label="From"><input type="date" className="field" value={f.start} onChange={(e) => setF({ ...f, start: e.target.value, end: e.target.value > f.end ? e.target.value : f.end })} /></Field>
          <Field label="To (inclusive)"><input type="date" className="field" value={f.end} min={f.start} onChange={(e) => setF({ ...f, end: e.target.value })} /></Field>
          <Field label="Leaves at (first day)"><input type="time" className="field" value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} /></Field>
          <Field label="Back at (last day)"><input type="time" className="field" value={f.endTime} onChange={(e) => setF({ ...f, endTime: e.target.value })} /></Field>
          {!timesOk(f) && <p className="col-span-2 text-[12.5px]" style={{ color: "var(--danger)" }}>Back time must be after the off time.</p>}
          <button className="btn btn-primary col-span-2 justify-center !h-11" disabled={f.end < f.start || !timesOk(f)} onClick={() => { s.requestTimeOff({ personId, kind: f.kind, start: f.start, end: f.end, note: f.note || undefined, startTime: tm(f.startTime), endTime: tm(f.endTime) }); setOpen(false); setF({ ...f, note: "", startTime: "", endTime: "" }); }}>Send request</button>
        </div>
      )}
      {mine.length === 0 ? <p className="text-[13px] text-ink-3">No upcoming time off.</p> : (
        <ul className="text-[13.5px] space-y-1">{mine.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-x-2"><span className="num">{span(t)}</span><span className="text-ink-2">{t.kind}</span><TimeOffStatus t={t} />{!t.status || t.status === "Approved" ? <span className="text-[11.5px]" style={{ color: "var(--ok)" }}>approved</span> : null}
            {t.status === "Rejected" && t.decisionNote && <span className="text-[12px] text-ink-3">— {t.decisionNote}</span>}
            {t.status === "Requested" && <button className="btn btn-ghost btn-sm" onClick={() => s.decideTimeOff(t.id, "Withdrawn")}>Withdraw</button>}</li>))}</ul>
      )}
    </section>
  );
}
