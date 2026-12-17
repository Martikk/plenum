"use client";
import { useState } from "react";
import { Clock } from "lucide-react";
import { useStore } from "@/lib/store";
import { ymd } from "@/lib/logic";

/** "My hours" (T-31) on /my, and the same time summary for any person on their card (M-246): this and the previous
 *  day, week and month, and each day of the week, from time entries on the work orders loaded here. */
export function HoursSummary({ personId: me, title = "My hours", id = "my-hours", note = "From your time entries on open jobs and recent work. Payroll uses the office's approved timesheet." }: { personId: number; title?: string; id?: string; note?: string }) {
  const s = useStore();
  const [wk, setWk] = useState(0);
  const mine = s.workOrders.flatMap((w) => w.time.filter((t) => t.personId === me && t.date));
  const sum = (from: string, to: string) => mine.filter((t) => t.date! >= from && t.date! <= to).reduce((a, t) => a + t.hours, 0);
  const now = new Date(); const d = (x: Date) => ymd(x);
  const day = (off: number) => { const x = new Date(now); x.setDate(x.getDate() + off); return d(x); };
  const monday = (offWeeks: number) => { const x = new Date(now); const dow = (x.getDay() + 6) % 7; x.setDate(x.getDate() - dow + offWeeks * 7); return x; };
  const wkStart = (o: number) => d(monday(o)); const wkEnd = (o: number) => { const x = monday(o); x.setDate(x.getDate() + 6); return d(x); };
  const mStart = (o: number) => d(new Date(now.getFullYear(), now.getMonth() + o, 1)); const mEnd = (o: number) => d(new Date(now.getFullYear(), now.getMonth() + o + 1, 0));
  const rows: [string, number][] = [["Today", sum(day(0), day(0))], ["Yesterday", sum(day(-1), day(-1))], ["This week", sum(wkStart(0), wkEnd(0))], ["Last week", sum(wkStart(-1), wkEnd(-1))], ["This month", sum(mStart(0), mEnd(0))], ["Last month", sum(mStart(-1), mEnd(-1))]];
  const days = Array.from({ length: 7 }, (_, i) => { const x = monday(wk); x.setDate(x.getDate() + i); return x; });
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="card p-4 scroll-mt-20">
      <h2 id={`${id}-h`} className="font-semibold mb-2 flex items-center gap-1.5"><Clock size={15} />{title}</h2>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2">{rows.map(([k, v]) => <div key={k} className="rounded-md bg-sunken p-2"><dt className="text-[12px] text-ink-3">{k}</dt><dd className="num text-[17px] font-semibold">{v.toFixed(2)} h</dd></div>)}</dl>
      <div className="flex items-center justify-between mt-3 mb-1">
        <span className="label">Week of {days[0].toLocaleDateString("en-CA", { month: "short", day: "numeric" })}</span>
        <span className="flex gap-1"><button className="btn btn-sm" aria-label="Previous week" onClick={() => setWk(wk - 1)}>‹</button><button className="btn btn-sm" aria-label="Next week" disabled={wk >= 0} onClick={() => setWk(wk + 1)}>›</button></span>
      </div>
      <table className="w-full text-[13.5px]" aria-label="Hours by day">
        <tbody>{days.map((x) => { const k = d(x); const h = sum(k, k); return <tr key={k} className="border-b border-line last:border-0"><td className="py-1">{x.toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" })}</td><td className="num text-right">{h ? `${h.toFixed(2)} h` : "—"}</td></tr>; })}
          <tr><td className="py-1 font-semibold">Week</td><td className="num text-right font-semibold">{sum(d(days[0]), d(days[6])).toFixed(2)} h</td></tr></tbody>
      </table>
      <p className="text-[12px] text-ink-3 mt-2">{note}</p>
    </section>
  );
}
