"use client";
import {useAddMaterial} from "@/components/use-add-material";
import {PoNumber} from "@/components/po-number";
import {FieldSync} from "@/components/field-sync";
import { directions, stopLocation } from "@/lib/bc-routes";
import { ScanPart } from "@/components/scan-part";
import { FieldLog } from "@/components/field-log";
import { HoursSummary } from "@/components/hours-summary";
import { PreAuthNote } from "@/components/contract-parties";
import { SiteCodes } from "@/components/site-codes";
import { SignaturePad } from "@/components/signature";
import { RolePool } from "@/components/wave7";
import { DeviceCard } from "@/components/device";
import { UnitTasks } from "@/components/unit-tasks";
import { MyTimeOff } from "@/components/timeoff";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import clsx from "clsx";
import { MapPin, KeyRound, Truck, CheckCircle2, RotateCcw, Clock, Package, ChevronDown, Phone, FileText } from "lucide-react";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { fmtDate, fmtDateTime, materialStage, withStatus, ymd } from "@/lib/logic";
import { RoleStatusBadge, UrgencyTag } from "@/components/ui";
import { WOFiles } from "@/components/files";
import { findPrice } from "@/lib/price";
import { Checklists } from "@/components/checklists";
import { TECH_ROLES, type Role, type TimeType, type WorkOrder } from "@/lib/types";

function JobCard({ w, r, open, setOpen }: { w: WorkOrder; r: Role; open: boolean; setOpen: (v: boolean) => void }) {
  const s = useStore(); const L = useLookups();
  const [draftNotes, setNotes] = useState<string | null>(null);
  const notes = draftNotes ?? w.workPerformed ?? "";
  const [van,setVan]=useState("");
  const createLine=useAddMaterial(w.id);
  const [mat, setMat] = useState({ item: "", qty: 1 });
  const [src, setSrc] = useState<"Taken from Truck" | "Tech to Order" | "Office to Order">("Taken from Truck");
  const [custom, setCustom] = useState("");
  const b = L.building(w.buildingId);
  const me = r.personId!;
  const today = ymd(new Date());
  const myHours = w.time.filter((t) => t.personId === me && t.date === today).reduce((a, t) => a + t.hours, 0);
  const contact = w.roles.map((x) => L.person(x.personId)).find((p) => p?.kind === "contact" && p.phone);
  const [logged, setLogged] = useState<string | null>(null);
  // Regular / OT / Call Out worked out from the day, what's already logged and company holidays.
  const addHours = (h: number) => { if (!(h > 0)) return; const parts = s.addTimeAuto(w.id, me, today, h); setLogged(`Logged ${parts.map((p) => `${p.hours} h ${p.type}`).join(" + ")}`); setTimeout(() => setLogged(null), 4000); };
  const done = r.status === "Complete";
  const [signing, setSigning] = useState(false);
  useEffect(() => { if (!open) setSigning(false); }, [open]);
  const anchor = (section:string) => `visit-${w.id}-${r.id}-${section}`;
  const outstanding = !w.invoiceOnly && (createLine.busy || mat.item.trim() || custom);
  const waiting = signing && !w.signature;
  const finish = (status:"Complete" | "Incomplete") => {
    if (notes !== (w.workPerformed ?? "")) s.updateWO(w.id,{workPerformed:notes});
    s.setRoleStatus(w.id, r.id, status);
  };

  return (
    <div id={`visit-${w.id}-${r.id}`} className={clsx("card overflow-hidden scroll-mt-28", r.status === "Responding" && "ring-2 ring-[var(--s-responding)]")}>
      <button className="w-full text-left p-4 flex gap-3 items-start" aria-expanded={open} onClick={() => {setSigning(false);setOpen(!open)}}>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="num font-semibold text-primary">#{w.id}</span><UrgencyTag u={w.urgency} /><RoleStatusBadge s={r.status} size="sm" />
          </div>
          <div className="text-[16px] font-semibold mt-1">{b?.name || w.name || "Building not linked"}</div>
          <div className="text-ink-2">{r.start ? fmtDateTime(r.start) : "Not scheduled"} · {r.type}</div>
          <div className={clsx("text-ink-2 mt-1 break-words whitespace-pre-line",!open && "line-clamp-2")}>{w.customerRequest}</div>
        </div>
        <ChevronDown size={18} className={clsx("text-ink-3 mt-1 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="px-3 sm:px-4 pb-4 space-y-4 break-words border-t border-line pt-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span>{[b?.address,b?.city].filter(Boolean).join(", ")}</span>
            <Link className="btn btn-sm" href={`/work-orders/view?id=${w.id}`}><FileText size={16} />Full WO</Link>
          </div>
          {w.onHold && <p role="alert" className="font-medium text-sm">On hold. Check with dispatch before travelling.</p>}
          {w.requestedOnline && <div className="rounded-md bg-sunken p-3 text-sm break-words">
            <strong>Requested by {w.requestedOnline.by}</strong>
            {w.requestedOnline.phone && <a className="block text-primary underline py-2" href={`tel:${w.requestedOnline.phone.replace(/[^+0-9]/g, "")}`}>{w.requestedOnline.phone}</a>}
            {w.requestedOnline.preferred && <p>Preferred time / access · {w.requestedOnline.preferred}</p>}
          </div>}
          <div className="grid grid-cols-2 gap-2 [&_.btn]:!whitespace-normal [&_.btn]:!h-auto [&_.btn]:min-h-11 [&_.btn]:!px-1">
            {b?.address ? <a className="btn justify-center !h-11" href={directions([stopLocation(b)])[0]} target="_blank" rel="noreferrer"><MapPin size={16} />Google Maps</a> : <span className="text-sm text-ink-2">Address unavailable. Check with dispatch.</span>}
            {contact && <a className="btn justify-center !h-11" href={`tel:${contact.phone}`}><Phone size={16} />{contact.name.split(" ")[0]}</a>
            }
          </div>
          {r.start && r.confirmRequestedAt && !r.confirmedAt && (
            <button className="btn btn-primary w-full justify-center !h-11" onClick={() => s.confirmDate(w.id, r.id)}>Confirm I'll be there {fmtDateTime(r.start)}</button>
          )}
          {r.confirmedAt && <p className="text-[12.5px]" style={{ color: "var(--ok)" }}>Date confirmed {fmtDateTime(r.confirmedAt)}</p>}
          {b?.access && <div className="rounded-md p-3 bg-sunken flex gap-2 text-[13.5px]"><KeyRound size={15} className="text-ink-3 mt-0.5 shrink-0" />{b.access}</div>}
          {(() => { const c = L.contract(w.contractId); return c ? <PreAuthNote w={w} c={c} tech /> : null; })()}
          {b && <SiteCodes b={b} />}
          {r.instruction && <div className="rounded-md p-3 text-[13.5px] border" style={{ background: "var(--warn-bg)", borderColor: "var(--warn-border)" }}>{r.instruction}</div>}
          {!done && <button className="btn w-full justify-center !h-11" disabled={r.status==="Responding" || w.onHold}
            onClick={() => s.setRoleStatus(w.id, r.id, "Responding")}><Truck size={18} />{r.status==="Responding"?"Responding":"On my way"}</button>}
          <nav aria-label={`Visit #${w.id}`} className="flex flex-wrap gap-2">
            {(w.invoiceOnly?["Photos","Finish"]:["Time","Materials","Photos","Finish"]).map(section=>
              <button key={section} className="btn btn-sm flex-1 justify-center" onClick={()=>document.getElementById(anchor(section))?.scrollIntoView({block:"start"})}>{section}</button>)}
          </nav>
          <label className="block">
            <span className="label">Work performed (customer sees this on the portal)</span>
            <textarea className="field mt-1 !min-h-24" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => {if(draftNotes!==null && notes !== (w.workPerformed ?? ""))s.updateWO(w.id,{workPerformed:notes});setNotes(null)}} placeholder="What you found and what you did" />
          </label>

          <FieldLog job={w} append={text=>{
            const next = [notes.trim(), text].filter(Boolean).join("\n\n");
            setNotes(null);
            s.updateWO(w.id, {workPerformed:next});
          }}/>
          <UnitTasks w={w} compact />

          {w.invoiceOnly ? <p className="text-[12.5px] text-ink-3">Fixed-price PM visit: no time or materials to enter.</p> : <>
          <div id={anchor("Time")} className="scroll-mt-32">
            <div className="label flex flex-wrap items-center gap-1 mb-1.5"><Clock size={13} />Time today: <span className="num font-semibold text-ink">{myHours.toFixed(2)} h</span>{logged && <span role="status" className="ml-2 normal-case tracking-normal font-normal" style={{ color: "var(--ok)" }}>{logged}</span>}</div>
            <div className="flex gap-2 flex-wrap">
              {[0.5, 1, 2, 4].map((h) => <button key={h} className="btn !h-10 num" aria-label={`Add ${h} hour${h === 1 ? "" : "s"} to #${w.id}`} onClick={() => addHours(h)}>+{h} h</button>)}
              <input type="number" min="0" max="16" step="0.25" inputMode="decimal" className="field !w-20 !h-10 num" placeholder="h" aria-label={`Other hours for #${w.id}`} value={custom} onChange={(e) => setCustom(e.target.value)} />
              <button className="btn !h-10" disabled={!(Number(custom)>0 && Number(custom)<=16)} aria-label={`Add other hours to #${w.id}`} onClick={() => { addHours(Number(custom)); setCustom(""); }}>Add</button>
            </div>
            {custom && !(Number(custom)>0 && Number(custom)<=16) && <p role="alert">Enter more than 0 and up to 16 hours.</p>}
            <OtherTime w={w} me={me} onLogged={(t) => { setLogged(t); setTimeout(() => setLogged(null), 4000); }} />
          </div>

          <div id={anchor("Materials")} className="scroll-mt-32">
            <div className="label flex items-center gap-1 mb-1.5"><Package size={13} />Materials used ({w.materials.length})</div>
            {w.materials.length > 0 && <ul className="text-[13.5px] mb-2 space-y-1">{w.materials.map((m) => { const st = materialStage(m); return (
              <li key={m.id} className="flex flex-wrap items-center gap-x-2">
                {m.status!=="Taken from Truck"&&<PoNumber m={m}/>}<span className="num">{m.qty} × {m.item}</span>
                {m.status && <span className="text-[11.5px] px-1.5 rounded" style={st === "to-order" || st === "pickup" ? { background: "var(--warn-bg)", color: "var(--warn)" } : st === "ordered" ? { background: "var(--primary-soft)", color: "var(--primary)" } : { color: "var(--text-3)" }}>
                  {m.status}{st === "ordered" && m.eta ? ` · ETA ${fmtDate(m.eta + "T12:00:00")}` : ""}</span>}
                {(m.status === "Tech to Pickup" || m.status === "Office Received") && <button className="btn btn-sm !h-8" onClick={() => s.updateMaterials([{ woId: w.id, matId: m.id }], { status: "Tech Received" })}>Picked up</button>}
                {m.status === "Ordered-Tech" && <button className="btn btn-sm !h-8" onClick={() => s.updateMaterials([{ woId: w.id, matId: m.id }], { status: "Tech Received" })}>Received</button>}
              </li>); })}</ul>}
            <div className="flex flex-wrap gap-2">
              <ScanPart onScan={item=>setMat(prev=>({...prev,item}))}/>
              <input aria-label="Part or material" className="field !h-11 flex-1 min-w-40" list="pricebook-my" placeholder="Part / material" value={mat.item} onChange={(e) => setMat({ ...mat, item: e.target.value })} />
              <input type="number" inputMode="numeric" className="field !h-10 !w-16 num" aria-label="Quantity" value={mat.qty} onChange={(e) => setMat({ ...mat, qty: Number(e.target.value) })} />
              <select className="field !h-10 !w-auto" aria-label="Where it comes from" value={src} onChange={(e) => setSrc(e.target.value as typeof src)}>
                <option value="Taken from Truck">From my truck</option><option value="Tech to Order">I&apos;ll order it</option><option value="Office to Order">Office to order</option></select>
              {src==="Taken from Truck"&&<input className="field !h-10 !w-40" maxLength={64} placeholder="Van / stock ID" aria-label="Van ID for stock deduction" value={van} onChange={e=>setVan(e.target.value)}/>}
              <button className="btn !h-10" disabled={createLine.busy||!mat.item.trim() || !(mat.qty>0)} onClick={async () => { const hit = findPrice(s.priceBook, mat.item); if(await createLine.add(withStatus({ id: 0, type: hit?.type ?? "Parts", item: hit?.name ?? mat.item, qty: mat.qty, unitCost: hit?.unitCost ?? null, vendor: hit?.vendor, stockSource:src==="Taken from Truck"&&van.trim()?van.trim().toUpperCase():undefined,personId: me }, src), false)) setMat({ item: "", qty: 1 }); }}>{createLine.busy?"Adding…":"Add material"}</button>
            </div>
            {createLine.error&&<p role="alert">{createLine.error}</p>}<datalist id="pricebook-my">{s.priceBook.map((p) => <option key={p.id} value={p.name} />)}</datalist>
            <p className="text-[12px] text-ink-3 mt-1">Enter the van ID to deduct stock using the part name as SKU. Leave blank for untracked stock. Pick from the list to use the price book cost; anything else the office prices from the supplier invoice.</p>
          </div>
          </>}
          {(w.checklists?.length ?? 0) > 0 && <div><div className="label mb-1">Procedure</div><Checklists w={w} compact /></div>}

          <div id={anchor("Photos")} className="scroll-mt-32">
            <div className="label mb-1.5">Photos</div>
            <WOFiles woId={w.id} compact />
          </div>

          <div id={anchor("Finish")} className="scroll-mt-32 space-y-3 border-t border-line pt-3">
            <h3 className="font-semibold">Finish visit · #{w.id}</h3>
            {!w.invoiceOnly && <p className="text-sm text-ink-2">{myHours.toFixed(2)} h today · {w.materials.length} material lines on this job</p>}
            <SignaturePad w={w} onEditing={setSigning}/>
            {done ? <p role="status">Your assignment is complete.</p> : <>
              {waiting && <p role="status">Save or cancel the signature first.</p>}
              {outstanding && <p role="status">Add or clear any unfinished hours and materials first.</p>}
              {!notes.trim() && <p className="text-sm text-ink-2">Enter work performed to complete this visit.</p>}
              <div className="flex gap-2 flex-wrap">
                <button className="btn flex-1 justify-center" disabled={!!outstanding||waiting} onClick={()=>finish("Incomplete")}><RotateCcw size={16}/>Need return</button>
                <button className="btn btn-primary flex-1 justify-center" disabled={!!outstanding||waiting||!notes.trim()} onClick={()=>finish("Complete")}><CheckCircle2 size={16}/>Complete</button>
              </div>
            </>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function MyJobs() {
  return <Suspense fallback={<p>Loading jobs…</p>}><JobList /></Suspense>;
}

function JobList() {
  const visit = useSearchParams().get("visit");
  const [query,filter]=useState("")
  const search=query.trim().toLowerCase()
  const s = useStore();
  const me = PERSONAS[s.persona]?.personId;
  const mine = s.workOrders.filter((w) => w.kind === "WO" && !w.closed && !w.voided).flatMap((w) =>
    w.roles.filter((r) => me != null && r.personId === me && !r.quoteOnly && TECH_ROLES.includes(r.type) && r.status !== "Declined").map((r) => ({ w, r })));
  const isToday = (iso?: string) => !!iso && new Date(iso).toDateString() === new Date().toDateString();
  const today = mine.filter(({ r }) => isToday(r.start) || r.status === "Responding").sort((a, b) => (a.r.start ?? "").localeCompare(b.r.start ?? ""));
  const open = mine.filter((x) => !today.includes(x) && x.r.status !== "Complete").sort((a, b) => (a.r.start ?? "z").localeCompare(b.r.start ?? "z"));
  const name = s.people.find((p) => p.id === me)?.name;
  const sites=new Map(s.buildings.map(b=>[b.id,b]))
  const matches=({w}:{w:WorkOrder})=>{
    if(!search)return true
    const b=sites.get(w.buildingId)
    return [w.id,w.name,w.customerRequest,b?.name,b?.address,b?.city].join(" ").toLowerCase().includes(search)
  }
  const todayShown=today.filter(matches),openShown=open.filter(matches)
  // One job open at a time (T-51): the one you're on, else none until tapped.
  const [openId, setOpenId] = useState<string | null>(() => {
    const active=mine.find(({r})=>r.status==="Responding");
    return active?active.w.id+"-"+active.r.id:null;
  });
  const selected = [...today, ...open].some(({w,r}) => w.id+"-"+r.id === visit) ? visit : null;
  useEffect(() => {
    if (!selected) return;
    const show = () => {
      filter("");
      setOpenId(selected);
      requestAnimationFrame(()=>document.getElementById("visit-"+selected)?.scrollIntoView({ block: "start" }));
    };
    show();
    window.addEventListener("plenum-show-visit", show);
    return () => window.removeEventListener("plenum-show-visit", show);
  }, [selected]);
  const card = ({ w, r }: { w: WorkOrder; r: Role }) => {
    const key=w.id+"-"+r.id;
    return <JobCard key={key} w={w} r={r} open={openId === key} setOpen={(v) => setOpenId(v ? key : null)} />
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4 [container-type:inline-size] [&_.btn]:min-h-11">
      <nav aria-label="Job shortcuts" className="sticky top-0 z-10 card grid grid-cols-3 p-1 text-center sm:hidden">
       <a className="py-3" href="#jobs-today">Today · {today.length}</a><a className="py-3" href="#jobs-next">Open · {open.length}</a><a className="py-3" href="#jobs-tools">Hours & tools</a>
      </nav>
      <div>
        <h1 className="text-[22px] font-semibold tracking-tight">My jobs</h1>
        <p className="text-ink-2">{name} · {new Date().toLocaleDateString("en-CA", { weekday: "long", month: "short", day: "numeric" })}</p>
      </div>
      <div className="field-workspace"><div className="space-y-4 min-w-0">
      <FieldSync jobs={today.map(x=>x.w.id)}/>
      <details className="card p-3">
        <summary className="cursor-pointer font-medium">Foreman · my assigned sites</summary>
        <p className="text-sm text-ink-2 mt-2">Open visits only. Subtrade lines are references, not scheduled visits.</p>
        {Array.from(new Map([...todayShown,...openShown].filter(({r,w})=>r.status!=="Complete"&&!r.quoteOnly&&!w.voided).map(x=>[x.w.id,x])).values()).map(({w,r})=>
          <div className="py-3 border-b border-line" key={w.id}>
           <strong>{sites.get(w.buildingId)?.name || w.name} · #{w.id}</strong>
           <p>{w.onHold?"On hold · ":""}{r.instruction || w.customerRequest}</p>
           {w.materials.filter(m=>m.type==="Subtrade" || (m.eta && !m.received)).map(m=><p key={m.id} className="text-sm">{m.type==="Subtrade"?"Subtrade":"Delivery"} · {m.vendor || m.item} · {m.eta||"No ETA"}</p>)}
           <button className="btn btn-sm mt-2" onClick={()=>{const k=w.id+"-"+r.id;setOpenId(k);requestAnimationFrame(()=>document.getElementById("visit-"+k)?.scrollIntoView({block:"start"}))}}>Open visit →</button>
          </div>)}
        {!todayShown.concat(openShown).some(({r,w})=>r.status!=="Complete"&&!r.quoteOnly&&!w.voided)&&<p>No open assignments match.</p>}
      </details>
      <input type="search" className="field !h-11" value={query} onChange={e=>filter(e.target.value)} aria-label="Search my jobs" placeholder="Search job number, address or work…"/>
      <h2 id="jobs-today" className="scroll-mt-28 label uppercase tracking-wide">Today ({todayShown.length})</h2>
      {today.length === 0 && <p className="text-ink-3">Nothing scheduled today.</p>}
      {visit && !selected && <p role="status">This visit is no longer in your open assignments. Check with dispatch.</p>}
      {search&&!todayShown.length&&!openShown.length&&<p role="status">No matching jobs on this device.</p>}
      {todayShown.map(card)}

      <div id="jobs-next" className="scroll-mt-28"/>{open.length > 0 && <h2 className="label uppercase tracking-wide pt-2">Upcoming & open ({openShown.length})</h2>}
      {openShown.map(card)}
      </div><div className="space-y-4 min-w-0">
      <h2 id="jobs-tools" className="scroll-mt-28 label uppercase tracking-wide">Hours & tools</h2>
      <EndOfDay me={me} />
      {me != null && <MyTimeOff personId={me} />}
      {me != null && <HoursSummary personId={me} />}
      <RolePool />
      <div id="field-install" className="scroll-mt-28"><DeviceCard /></div></div></div>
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

