"use client";
import { useState } from "react";
import { Lock, LockOpen } from "lucide-react";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { fmtDate, isLocked, ymd } from "@/lib/logic";

/** Settings: close the books through a date (after the month is exported to accounting). */
export function PeriodLock() {
  const s = useStore(); const can = useCan();
  const lock = s.settings.booksClosedThrough;
  const lastMonthEnd = ymd(new Date(new Date().getFullYear(), new Date().getMonth(), 0));
  const [d, setD] = useState(lock ?? lastMonthEnd);
  if (!can("settings.edit")) return null;
  const today = ymd(new Date());
  return (
    <section className="card p-5 space-y-2" aria-labelledby="lock-h">
      <h2 id="lock-h" className="font-semibold flex items-center gap-1.5"><Lock size={15} />Closed accounting period</h2>
      <p className="text-[13px] text-ink-2">{lock ? <>Books are closed through <b>{fmtDate(lock + "T12:00")}</b>. Time and invoices dated on or before it can&apos;t be added, changed or removed; sent invoices can still be marked paid, and corrections go on a credit note dated later.</> : "No period is closed. Close the books after a month is exported to accounting, so nothing in it changes afterwards."}</p>
      <div className="flex flex-wrap items-end gap-2">
        <label><span className="label block mb-1">Close through</span><input type="date" className="field !w-44" max={today} value={d} onChange={(e) => setD(e.target.value)} /></label>
        <button className="btn btn-primary" disabled={!d || d > today || d === lock} onClick={() => { if (confirm(`Close the books through ${d}? Time and invoices on or before that date will be locked for everyone.`)) s.setSettings({ ...s.settings, booksClosedThrough: d }); }}><Lock size={14} />Close books</button>
        {lock && <button className="btn" onClick={() => { if (confirm("Reopen all closed periods? Use this only to correct a mistake; the change is recorded in the activity log.")) s.setSettings({ ...s.settings, booksClosedThrough: undefined }); }}><LockOpen size={14} />Reopen</button>}
      </div>
    </section>
  );
}

/** Small lock mark for an entry dated in the closed period. */
export function LockMark({ date }: { date?: string }) {
  const lock = useStore((s) => s.settings.booksClosedThrough);
  return isLocked(date, lock) ? <Lock size={12} className="inline text-ink-3 align-[-1px]" aria-label="In closed period" /> : null;
}
