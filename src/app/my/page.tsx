"use client";
import { PreAuthNote } from "@/components/contract-parties";
import { SiteCodes } from "@/components/site-codes";
import { SignaturePad } from "@/components/signature";
import { RolePool } from "@/components/wave7";
import { DeviceCard } from "@/components/device";
import { UnitTasks } from "@/components/unit-tasks";
import { MyTimeOff } from "@/components/timeoff";
import Link from "next/link";
import { useState } from "react";
import clsx from "clsx";
import { MapPin, KeyRound, Truck, CheckCircle2, RotateCcw, Clock, Package, ChevronDown, Phone, FileText } from "lucide-react";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { fmtDate, fmtDateTime, materialStage, withStatus, ymd } from "@/lib/logic";
import { RoleStatusBadge, UrgencyTag } from "@/components/ui";
import { WOFiles } from "@/components/files";
import { findPrice } from "@/lib/price";
import { Checklists } from "@/components/checklists";
import type { Role, TimeType, WorkOrder } from "@/lib/types";

function JobCard({ w, r, open, setOpen }: { w: WorkOrder; r: Role; open: boolean; setOpen: (v: boolean) => void }) {
  const s = useStore(); const L = useLookups();
  const [notes, setNotes] = useState(w.workPerformed ?? "");
  const [mat, setMat] = useState({ item: "", qty: 1 });
  const [src, setSrc] = useState<"Taken from Truck" | "Tech to Order" | "Office to Order">("Taken from Truck");
  const [custom, setCustom] = useState("");
  const b = L.building(w.buildingId)!;
  const me = r.personId!;
  const today = ymd(new Date());
  const myHours = w.time.filter((t) => t.personId === me && t.date === today).reduce((a, t) => a + t.hours, 0);
  const contact = w.roles.map((x) => L.person(x.personId)).find((p) => p?.kind === "contact" && p.phone);
  const [logged, setLogged] = useState<string | null>(null);
  // Regular / OT / Call Out worked out from the day, what's already logged and company holidays.
  const addHours = (h: number) => { if (!(h > 0)) return; const parts = s.addTimeAuto(w.id, me, today, h); setLogged(`Logged ${parts.map((p) => `${p.hours} h ${p.type}`).join(" + ")}`); setTimeout(() => setLogged(null), 4000); };
  const done = r.status === "Complete";

  return (
    <div className={clsx("card overflow-hidden", r.status === "Responding" && "ring-2 ring-[var(--s-responding)]")}>
      <button className="w-full text-left p-4 flex gap-3 items-start" aria-expanded={open} onClick={() => setOpen(!open)}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="num font-semibold text-primary">#{w.id}</span><UrgencyTag u={w.urgency} /><RoleStatusBadge s={r.status} size="sm" />
          </div>
          <div className="text-[16px] font-semibold mt-1">{b.name}</div>
          <div className="text-ink-2">{r.start ? fmtDateTime(r.start) : "Not scheduled"} · {r.type}</div>
          <div className="text-ink-2 mt-1 line-clamp-2">{w.customerRequest}</div>
        </div>
        <ChevronDown size={18} className={clsx("text-ink-3 mt-1 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-4 border-t border-line pt-4">
          <div className="grid grid-cols-2 gap-2">
            <a className="btn justify-center !h-11" href={`https://maps.google.com/?q=${encodeURIComponent(`${b.address}, ${b.city}`)}`} target="_blank" rel="noreferrer"><MapPin size={16} />Map</a>
            {contact ? <a className="btn justify-center !h-11" href={`tel:${contact.phone}`}><Phone size={16} />{contact.name.split(" ")[0]}</a>
              : <Link className="btn justify-center !h-11" href={`/work-orders/view?id=${w.id}`}><FileText size={16} />Full WO</Link>}
          </div>
          {r.start && r.confirmRequestedAt && !r.confirmedAt && (
            <button className="btn btn-primary w-full justify-center !h-11" onClick={() => s.confirmDate(w.id, r.id)}>Confirm I'll be there {fmtDateTime(r.start)}</button>
          )}
          {r.confirmedAt && <p className="text-[12.5px]" style={{ color: "var(--ok)" }}>Date confirmed {fmtDateTime(r.confirmedAt)}</p>}
          {b.access && <div className="rounded-md p-3 bg-sunken flex gap-2 text-[13.5px]"><KeyRound size={15} className="text-ink-3 mt-0.5 shrink-0" />{b.access}</div>}
          {(() => { const c = L.contract(w.contractId); return c ? <PreAuthNote w={w} c={c} tech /> : null; })()}
          <SiteCodes b={b} />
          {(r.status === "Responding" || r.status === "Complete") && <SignaturePad w={w} />}
          {r.instruction && <div className="rounded-md p-3 text-[13.5px] border" style={{ background: "var(--warn-bg)", borderColor: "var(--warn-border)" }}>{r.instruction}</div>}

          {/* One-tap status */}
          <div className="grid grid-cols-3 gap-2">
            <button className="btn justify-center !h-14 flex-col !gap-0.5 text-[12.5px]" disabled={r.status === "Responding" || done}
              style={r.status === "Responding" ? { background: "var(--s-responding-bg)", color: "var(--s-responding)" } : undefined}
              onClick={() => s.setRoleStatus(w.id, r.id, "Responding")}><Truck size={18} />On my way</button>
            <button className="btn justify-center !h-14 flex-col !gap-0.5 text-[12.5px]" disabled={done}
              onClick={() => { s.updateWO(w.id, { workPerformed: notes }); s.setRoleStatus(w.id, r.id, "Incomplete"); }}><RotateCcw size={18} />Need return</button>
            <button className="btn btn-primary justify-center !h-14 flex-col !gap-0.5 text-[12.5px]" disabled={done || !notes.trim()}
              title={!notes.trim() ? "Write what you did first" : undefined}
              onClick={() => { s.updateWO(w.id, { workPerformed: notes }); s.setRoleStatus(w.id, r.id, "Complete"); }}><CheckCircle2 size={18} />Complete</button>
          </div>
          {!done && !notes.trim() && <p className="text-[12.5px] text-ink-3 -mt-1">To complete, write what you did under Work performed.</p>}

          <label className="block">
            <span className="label">Work performed (customer sees this on the portal)</span>
            <textarea className="field mt-1 !min-h-24" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (w.workPerformed ?? "") && s.updateWO(w.id, { workPerformed: notes })} placeholder="What you found and what you did" />
          </label>

          <UnitTasks w={w} compact />

          {w.invoiceOnly ? <p className="text-[12.5px] text-ink-3">Fixed-price PM visit: no time or materials to enter.</p> : <>
          <div>
            <div className="label flex items-center gap-1 mb-1.5"><Clock size={13} />Time today: <span className="num font-semibold text-ink">{myHours.toFixed(2)} h</span>{logged && <span role="status" className="ml-2 normal-case tracking-normal font-normal" style={{ color: "var(--ok)" }}>{logged}</span>}</div>
            <div className="flex gap-2 flex-wrap">
              {[0.5, 1, 2, 4].map((h) => <button key={h} className="btn !h-10 num" aria-label={`Add ${h} hour${h === 1 ? "" : "s"} to #${w.id}`} onClick={() => addHours(h)}>+{h} h</button>)}
              <input type="number" step="0.25" inputMode="decimal" className="field !w-20 !h-10 num" placeholder="h" aria-label={`Other hours for #${w.id}`} value={custom} onChange={(e) => setCustom(e.target.value)} />
              <button className="btn !h-10" disabled={!custom} aria-label={`Add other hours to #${w.id}`} onClick={() => { addHours(Number(custom)); setCustom(""); }}>Add</button>
            </div>
            <OtherTime w={w} me={me} onLogged={(t) => { setLogged(t); setTimeout(() => setLogged(null), 4000); }} />
          </div>

          {(w.checklists?.length ?? 0) > 0 && <div><div className="label mb-1">Procedure</div><Checklists w={w} compact /></div>}

          <div>
            <div className="label mb-1.5">Photos</div>
            <WOFiles woId={w.id} compact />
          </div>

          <div>
            <div className="label flex items-center gap-1 mb-1.5"><Package size={13} />Materials used ({w.materials.length})</div>
            {w.materials.length > 0 && <ul className="text-[13.5px] mb-2 space-y-1">{w.materials.map((m) => { const st = materialStage(m); return (
              <li key={m.id} className="flex flex-wrap items-center gap-x-2">
                <span className="num">{m.qty} × {m.item}</span>
                {m.status && <span className="text-[11.5px] px-1.5 rounded" style={st === "to-order" || st === "pickup" ? { background: "var(--warn-bg)", color: "var(--warn)" } : st === "ordered" ? { background: "var(--primary-soft)", color: "var(--primary)" } : { color: "var(--text-3)" }}>
                  {m.status}{st === "ordered" && m.eta ? ` · ETA ${fmtDate(m.eta + "T12:00:00")}` : ""}</span>}
                {(m.status === "Tech to Pickup" || m.status === "Office Received") && <button className="btn btn-sm !h-8" onClick={() => s.updateMaterials([{ woId: w.id, matId: m.id }], { status: "Tech Received" })}>Picked up</button>}
                {m.status === "Ordered-Tech" && <button className="btn btn-sm !h-8" onClick={() => s.updateMaterials([{ woId: w.id, matId: m.id }], { status: "Tech Received" })}>Received</button>}
              </li>); })}</ul>}
            <div className="flex flex-wrap gap-2">
              <input className="field !h-10 flex-1 min-w-40" list="pricebook-my" placeholder="Part / material" value={mat.item} onChange={(e) => setMat({ ...mat, item: e.target.value })} />
              <input type="number" inputMode="numeric" className="field !h-10 !w-16 num" aria-label="Quantity" value={mat.qty} onChange={(e) => setMat({ ...mat, qty: Number(e.target.value) })} />
              <select className="field !h-10 !w-auto" aria-label="Where it comes from" value={src} onChange={(e) => setSrc(e.target.value as typeof src)}>
                <option value="Taken from Truck">From my truck</option><option value="Tech to Order">I&apos;ll order it</option><option value="Office to Order">Office to order</option></select>
              <button className="btn !h-10" disabled={!mat.item} onClick={() => { const hit = findPrice(s.priceBook, mat.item); s.addMaterial(w.id, withStatus({ id: 0, type: hit?.type ?? "Parts", item: hit?.name ?? mat.item, qty: mat.qty, unitCost: hit?.unitCost ?? null, vendor: hit?.vendor, personId: me }, src), false); setMat({ item: "", qty: 1 }); }}>Add</button>
            </div>
            <datalist id="pricebook-my">{s.priceBook.map((p) => <option key={p.id} value={p.name} />)}</datalist>
            <p className="text-[12px] text-ink-3 mt-1">Pick from the list to use the price book cost; anything else the office prices from the supplier invoice.</p>
          </div>
          </>}
        </div>
      )}
    </div>
  );
}

export default function MyJobs() {
  const s = useStore();
  const me = PERSONAS[s.persona]?.personId;
  const mine = s.workOrders.filter((w) => w.kind === "WO" && !w.closed).flatMap((w) =>
    w.roles.filter((r) => r.personId === me && r.status !== "Declined").map((r) => ({ w, r })));
  const isToday = (iso?: string) => !!iso && new Date(iso).toDateString() === new Date().toDateString();
  const today = mine.filter(({ r }) => isToday(r.start) || r.status === "Responding").sort((a, b) => (a.r.start ?? "").localeCompare(b.r.start ?? ""));
  const open = mine.filter((x) => !today.includes(x) && x.r.status !== "Complete").sort((a, b) => (a.r.start ?? "z").localeCompare(b.r.start ?? "z"));
  const name = s.people.find((p) => p.id === me)?.name;
  // One job open at a time (T-51): the one you're on, else none until tapped.
  const [openId, setOpenId] = useState<number | null>(() => mine.find(({ r }) => r.status === "Responding")?.r.id ?? null);
  const card = ({ w, r }: { w: WorkOrder; r: Role }) => <JobCard key={r.id} w={w} r={r} open={openId === r.id} setOpen={(v) => setOpenId(v ? r.id : null)} />;

  return (
    <div className="max-w-xl mx-auto space-y-4">
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight">My jobs</h1>
        <p className="text-ink-2">{name} · {new Date().toLocaleDateString("en-CA", { weekday: "long", month: "short", day: "numeric" })}</p>
      </div>
      <h2 className="label uppercase tracking-wide">Today ({today.length})</h2>
      {today.length === 0 && <p className="text-ink-3">Nothing scheduled today.</p>}
      {today.map(card)}
      <EndOfDay me={me} />
      {me != null && <MyTimeOff personId={me} />}
      {open.length > 0 && <h2 className="label uppercase tracking-wide pt-2">Upcoming & open ({open.length})</h2>}
      {open.map(card)}
      {me != null && <MyHours me={me} />}
      <RolePool />
      <DeviceCard />
    </div>
  );
}

function EndOfDay({ me }: { me?: number }) {
  const s = useStore();
  const today = ymd(new Date());
  const hours = s.workOrders.flatMap((w) => w.time).filter((t) => t.personId === me && t.date === today).reduce((a, t) => a + t.hours, 0);
  const done = s.dayDone.find((d) => d.personId === me && d.date === today);
  // Starts unticked: the tech confirms it each day (WorkSafeBC working alone); the server alerts the office otherwise.
  const [safe, setSafe] = useState(false);
  const [note, setNote] = useState("");
  const responding = s.workOrders.find((w) => !w.closed && w.roles.some((r) => r.personId === me && r.status === "Responding"));
  if (!me) return null;
  if (done) return <div className="card p-3 text-[13.5px]" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Day closed at {new Date(done.at).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false })} · {done.hours.toFixed(2)} h logged{done.safe ? "" : " · safety issue reported"}</div>;
  return (
    <div className="card p-4 space-y-2">
      <div className="flex items-center justify-between"><span className="font-semibold">End of day</span><span className="num text-ink-2">{hours.toFixed(2)} h logged today</span></div>
      {hours === 0 && <p className="text-[12.5px]" style={{ color: "var(--warn)" }}>No time entered today. Add your hours on each job first.</p>}
      {responding && <p role="alert" className="text-[13px]" style={{ color: "var(--danger)" }}>You&apos;re still Responding on <Link className="underline" href={`/work-orders/view?id=${responding.id}`}>#{responding.id}</Link>. Mark it Complete or Incomplete before closing the day.</p>}
      <label className="flex items-center gap-2 text-[13.5px]"><input type="checkbox" className="w-5 h-5" checked={safe} onChange={(e) => setSafe(e.target.checked)} />I&apos;m off site and safe</label>
      {!safe && <label className="block"><span className="text-[12.5px] text-ink-2">Not safe or not off site? Say what happened and close the day: the office is alerted and will call you.</span>
        <textarea className="field mt-1" value={note} onChange={(e) => setNote(e.target.value)} /></label>}
      <button className="btn btn-primary w-full justify-center !h-11" disabled={!!responding || (!safe && !note.trim())}
        onClick={() => { if (hours === 0 && !window.confirm("No time logged today. Close the day anyway?")) return; s.closeDay({ personId: me, hours, safe, note: note.trim() || undefined }); }}>
        {safe ? "Close my day" : "Close my day — not safe, alert the office"}</button>
      {!safe && !note.trim() && !responding && <p className="text-[12.5px] text-ink-3">Tick &quot;I&apos;m off site and safe&quot;, or describe the problem, to close the day.</p>}
    </div>
  );
}

const TIME_TYPES = ["Regular", "OT 1.5", "OT 2.0", "Call Out 1.5", "Call Out 2.0"] as const;
/** Past-day time with a type and a note (T-31): the last 7 days; "Auto" splits Regular / OT like the quick buttons. */
function OtherTime({ w, me, onLogged }: { w: WorkOrder; me: number; onLogged: (t: string) => void }) {
  const s = useStore();
  const today = ymd(new Date()); const min = ymd(new Date(Date.now() - 7 * 864e5));
  const [f, setF] = useState({ date: today, hours: "", type: "Auto", note: "" });
  const h = Number(f.hours); const ok = h > 0 && h <= 16 && f.date >= min && f.date <= today;
  return (
    <details className="mt-2">
      <summary className="text-[13px] text-primary cursor-pointer">Other date, type or note</summary>
      <div className="grid grid-cols-2 gap-2 mt-2">
        <label><span className="label">Date</span><input type="date" className="field !h-10" min={min} max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        <label><span className="label">Hours</span><input type="number" step="0.25" min={0.25} max={16} inputMode="decimal" className="field !h-10 num" value={f.hours} onChange={(e) => setF({ ...f, hours: e.target.value })} /></label>
        <label><span className="label">Type</span><select className="field !h-10" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="Auto">Auto (by day &amp; hours)</option>{TIME_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        <label><span className="label">Note</span><input className="field !h-10" maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="optional" /></label>
      </div>
      <button className="btn btn-primary !h-10 mt-2 w-full justify-center" disabled={!ok} onClick={() => {
        if (f.type === "Auto") { const parts = s.addTimeAuto(w.id, me, f.date, h, f.note.trim() || undefined); onLogged(`Logged ${parts.map((p) => `${p.hours} h ${p.type}`).join(" + ")} on ${fmtDate(f.date + "T12:00:00")}`); }
        else { s.addTime(w.id, { personId: me, date: f.date, hours: h, type: f.type as TimeType, note: f.note.trim() || undefined }, false); onLogged(`Logged ${h} h ${f.type} on ${fmtDate(f.date + "T12:00:00")}`); }
        setF({ date: today, hours: "", type: "Auto", note: "" });
      }}>Log time</button>
    </details>
  );
}

/** "My hours" (T-31): this and the previous day, week and month, and each day of the week; from the jobs on this device. */
function MyHours({ me }: { me: number }) {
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
    <section id="my-hours" aria-labelledby="mh-h" className="card p-4 scroll-mt-20">
      <h2 id="mh-h" className="font-semibold mb-2 flex items-center gap-1.5"><Clock size={15} />My hours</h2>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2">{rows.map(([k, v]) => <div key={k} className="rounded-md bg-sunken p-2"><dt className="text-[12px] text-ink-3">{k}</dt><dd className="num text-[17px] font-semibold">{v.toFixed(2)} h</dd></div>)}</dl>
      <div className="flex items-center justify-between mt-3 mb-1">
        <span className="label">Week of {days[0].toLocaleDateString("en-CA", { month: "short", day: "numeric" })}</span>
        <span className="flex gap-1"><button className="btn btn-sm" aria-label="Previous week" onClick={() => setWk(wk - 1)}>‹</button><button className="btn btn-sm" aria-label="Next week" disabled={wk >= 0} onClick={() => setWk(wk + 1)}>›</button></span>
      </div>
      <table className="w-full text-[13.5px]" aria-label="Hours by day">
        <tbody>{days.map((x) => { const k = d(x); const h = sum(k, k); return <tr key={k} className="border-b border-line last:border-0"><td className="py-1">{x.toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" })}</td><td className="num text-right">{h ? `${h.toFixed(2)} h` : "—"}</td></tr>; })}
          <tr><td className="py-1 font-semibold">Week</td><td className="num text-right font-semibold">{sum(d(days[0]), d(days[6])).toFixed(2)} h</td></tr></tbody>
      </table>
      <p className="text-[12px] text-ink-3 mt-2">From your time entries on open jobs and recent work. Payroll uses the office&apos;s approved timesheet.</p>
    </section>
  );
}
