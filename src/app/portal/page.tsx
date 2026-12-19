"use client";
import { downloadMyData } from "@/components/privacy";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Wrench, Plus, ThumbsUp, ThumbsDown, Printer, LogOut, FileText, ClipboardCheck, Receipt, ArrowLeft, Check, Download, Cog, CalendarCheck } from "lucide-react";
import { apiEnabled, logout, portal, reviews, storedUser, type PortalData } from "@/lib/api";
import { DECLINE_REASONS } from "@/lib/types";
import { useStore } from "@/lib/store";
import { fmtDate, money2 } from "@/lib/logic";
import { Logo } from "@/components/logo";
import { Empty } from "@/components/ui";
import { SharedDocument } from "./document";
import "./portal.css";

type Tab = "budget" | "documents" | "requests" | "quotes" | "reports" | "invoices" | "equipment";

function Pill({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className="text-[12px] font-medium rounded-full px-2 py-0.5" style={{ color: `var(--s-${tone})`, background: `var(--s-${tone}-bg)` }}>{children}</span>;
}

function PrintBtn({ id }: { id: string }) {
  return (
    <button className="btn btn-sm no-print" onClick={() => {
      const el = document.getElementById(id); if (!el) return;
      el.classList.add("print-target"); document.body.classList.add("print-one");
      window.print();
      el.classList.remove("print-target"); document.body.classList.remove("print-one");
    }}><Printer size={13} />Print / PDF</button>
  );
}

function Totals({ sub, gst, gstAmount }: { sub: number; gst: number; gstAmount?: number }) {
  const g = gstAmount ?? Math.sign(sub) * Math.round(Math.round(Math.abs(sub)*100) * gst) / 100;
  return (
    <div className="flex justify-end"><table className="num text-[13.5px] w-60"><tbody>
      <tr><td className="text-ink-2 py-0.5">Subtotal</td><td className="text-right">{money2(sub)}</td></tr>
      <tr><td className="text-ink-2 py-0.5">GST {(gst * 100).toFixed(0)}%</td><td className="text-right">{money2(g)}</td></tr>
      <tr className="font-semibold border-t border-line"><td className="py-1">Total CAD</td><td className="text-right">{money2(sub + g)}</td></tr>
    </tbody></table></div>
  );
}

function QuoteCard({ q, gst, canDecide, onDone }: { q: PortalData["quotes"][number]; gst: number; canDecide: boolean; onDone: () => void }) {
  const [name, setName] = useState("");
  const [decision,review]=useState<"approve"|"decline"|null>(null);
  const [comment, setComment] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const decide = async (d: "approve" | "decline") => {
    setBusy(true); setErr(null);
    try { await portal.decide(q.id, d, name, comment, d === "decline" ? reason : undefined); onDone(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const adjustment = Math.round((q.subtotal-q.lines.reduce((sum,l)=>sum+l.amount,0))*100)/100;
  const tone = q.status === "Sent" ? (q.expired?"declined":"responding") : q.status === "Approved" ? "complete" : "declined";
  return (
    <article id={`q${q.id}`} className="card p-5 bg-surface">
      <div className="flex items-start gap-3 flex-wrap">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2"><span className="num text-ink-3">Quote #{q.id}</span><Pill tone={tone}>{q.status === "Sent" ? (q.expired?"Expired":"Awaiting your decision") : q.status}</Pill></div>
          <h3 className="text-[17px] font-semibold mt-1">{q.building}</h3>
          <div className="text-ink-2 text-[13px]">{q.address}{q.sentAt ? ` · sent ${fmtDate(q.sentAt)}` : ""}{q.validUntil && q.status === "Sent" ? <span style={q.expired ? { color: "var(--danger)" } : undefined}> · {q.expired ? "expired" : "valid until"} {fmtDate(q.validUntil)}</span> : null}</div>
        </div>
        <PrintBtn id={`q${q.id}`} />
      </div>
      <div className="grid sm:grid-cols-2 gap-4 my-4 text-[13.5px]">
        <div><div className="label mb-0.5">Your request</div>{q.request}</div>
        {q.recommended && <div><div className="label mb-0.5">What we recommend</div>{q.recommended}</div>}
      </div>
      {q.equipment.length > 0 && <p className="text-[13px] text-ink-2 mb-3">Equipment: {q.equipment.join(", ")}</p>}
      <table className="w-full text-[13.5px] mb-2"><tbody>
        {q.lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1.5">{l.description}</td><td className="text-right num">{money2(l.amount)}</td></tr>)}
        {adjustment!==0&&<tr className="border-b border-line"><td>Quoted price adjustment</td><td className="text-right num">{money2(adjustment)}</td></tr>}
      </tbody></table>
      <Totals sub={q.subtotal} gst={gst} />
      <p className="text-[12px] text-ink-3 mt-2">{q.estimate ? "Estimate: final price based on time and materials." : "Firm price for the scope above."}{q.validUntil ? ` Valid until ${fmtDate(q.validUntil)}.` : ""}</p>
      {q.status === "Sent" && canDecide && (
        <div className="mt-4 pt-4 border-t border-line grid md:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end no-print">
          {q.expired&&<p className="md:col-span-4 text-ink-2">This quote has expired. Contact the service team for updated pricing.</p>}
          <label><span className="label">Your full name</span><input className="field mt-1" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
          <label><span className="label">Comment (optional)</span><input className="field mt-1" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="e.g. access via loading dock" /></label>
          <label><span className="label">If declining, why? (optional)</span><select className="field mt-1" value={reason} onChange={(e) => setReason(e.target.value)}>
            <option value="">—</option>{DECLINE_REASONS.filter((r) => r !== "No response from customer").map((r) => <option key={r}>{r}</option>)}</select></label>
          <div className="flex gap-2">
            <button className="btn" disabled={busy || name.trim().length < 2} onClick={() => review("decline")}><ThumbsDown size={15} />Decline</button>
            <button className="btn btn-primary" disabled={busy || name.trim().length < 2 || !!q.expired} title={q.expired ? "This quote has expired — contact us for an updated price" : undefined} onClick={() => review("approve")}><ThumbsUp size={15} />Approve</button>
          </div>
          {err && <p role="alert" className="md:col-span-4 text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
          {decision?<div className="md:col-span-4 portal-confirm" role="group" aria-label="Confirm quote decision">
            <div><strong>{decision==="approve"?"Authorize work":"Decline quote"} · #{q.id}</strong>
            <p>{q.building} · {money2(q.subtotal+Math.round(q.subtotal*gst*100)/100)} CAD including GST · {name}</p></div>
            <button className="btn" disabled={busy} onClick={()=>review(null)}>Cancel</button>
            <button className="btn btn-primary" disabled={busy||name.trim().length<2||(decision==="approve"&&q.expired)} onClick={()=>decide(decision)}>{decision==="approve"?"Confirm approval":"Confirm decline"}</button>
          </div>:<p className="md:col-span-4 text-[12px] text-ink-2">You’ll review your decision before it’s sent. Confirming approval authorizes the work described above.</p>}
        </div>
      )}
    </article>
  );
}

export default function Portal() {
  const user = storedUser();
  const isCustomer = user?.role === "customer";
  const { orgs } = useStore();
  const organizations = orgs.filter(o=>o.category!=="Subtrade");
  const [selected, setOrg] = useState<number>();
  const org = isCustomer ? undefined : (organizations.find(o=>o.id===(selected??5))??organizations[0])?.id;
  const sequence = useRef(0);
  const invalidate = useCallback(() => { sequence.current++; }, []);
  const [data, setData] = useState<PortalData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("quotes");
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!isCustomer && !org) return;
    const request = ++sequence.current;
    setErr(null);
    portal.get(org).then(result => {
      if (sequence.current === request) setData(result);
    }).catch(e => {
      if (sequence.current === request) setErr(e.message);
    });
  }, [isCustomer, org]);
  useEffect(() => {
    setData(null);
    if (apiEnabled) load();
    return invalidate;
  }, [load, invalidate]);

  if (!apiEnabled) return <div className="p-8"><Empty>The customer portal needs the API backend (set NEXT_PUBLIC_API_URL).</Empty></div>;

  const pending = data?.quotes.filter(q => q.status==="Sent"&&!q.expired).length??0;
  const documents=data?.reports.flatMap(r=>(r.files??[]).map(file=>({file,r})))??[];
  const awaiting=documents.filter(d=>!d.file.approved).length;
  const documentRow=(file:typeof documents[number]["file"])=><SharedDocument key={file.id} file={file} customer={isCustomer} done={()=>{setFlash(file.name+" approved.");load()}}/>;
  const tabs: [Tab, string, React.ReactNode, number][] = [
    ["requests", "Service requests", <Wrench key="i" size={16} />, data?.requests.length ?? 0],
    ["quotes", "Quotes", <FileText key="i" size={16} />, data?.quotes.length ?? 0],
    ["reports", "Service reports", <ClipboardCheck key="i" size={16} />, data?.reports.length ?? 0],
    ["documents","Documents",<FileText key="d" size={16}/>,documents.length],
    ["invoices", "Invoices", <Receipt key="i" size={16} />, data?.invoices.length ?? 0],
    ["budget","Capital plan",<ClipboardCheck key="budget" size={16}/>,data?.plans?.length??0],
    ["equipment", "Equipment", <Cog key="i" size={16} />, data?.equipment?.length ?? 0],
  ];

  return (
    <div className="portal-page min-h-screen bg-bg">
      <header className="bg-surface border-b border-line no-print">
        <div className="max-w-6xl mx-auto px-4 min-h-14 py-2 flex items-center gap-3">
          <Logo size={26} /><span className="font-semibold min-w-0 [overflow-wrap:anywhere]">{data?.company?.name ?? ""}</span><span className="text-ink-3 hidden sm:inline">· Customer portal</span>
          <div className="flex-1" />
          {isCustomer ? <><button className="btn btn-ghost" aria-label="Download my data" onClick={() => void downloadMyData().catch((e) => alert((e as Error).message))}><Download size={15} /><span className="hidden sm:inline">My data</span></button><button className="btn btn-ghost" onClick={logout}><LogOut size={15} />Sign out</button></>
            : <Link href="/" className="btn btn-ghost"><ArrowLeft size={15} />Back to Drevark</Link>}
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-4 [overflow-wrap:anywhere] [&_article]:max-sm:p-3 [&_article_.flex-1]:min-w-0">
        {!isCustomer && (
          <div className="card p-3 grid sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 text-[13px] no-print" style={{ background: "var(--s-posted-bg)" }}>
            <span className="font-medium" style={{ color: "var(--s-posted)" }}>Staff preview</span>
            <select aria-label="Preview organization" className="field min-w-0 w-full max-w-full" value={org??""} disabled={!organizations.length} onChange={(e) => {invalidate();setData(null);setErr(null);setFlash(null);setOrg(Number(e.target.value))}}>{organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
            <span className="text-ink-2">Exactly what this customer sees. Only customers can approve.</span>
          </div>
        )}
        {err && <div role="alert" style={{color:"var(--danger)"}}>{err} <button className="btn btn-sm" onClick={load}>Retry</button></div>}
        {!data&&!err&&<p role="status">{isCustomer||org?"Loading portal…":"No customer organizations available."}</p>}
        {data && (isCustomer||data.org.id===org) && (
          <>
            <section className="portal-mast no-print">
              <div><h1>{data.org.name}</h1>
              <p>{pending||awaiting?"Ready for review":"No approvals pending"}</p>
              <div className="portal-actions">
              {pending>0&&<button onClick={()=>{setTab("quotes");setFlash(null)}}>{pending} {pending===1?"quote":"quotes"} →</button>}
              {awaiting>0&&<button onClick={()=>{setTab("documents");setFlash(null)}}>{awaiting} {awaiting===1?"document":"documents"} →</button>}
              </div></div>
              <svg viewBox="0 0 350 150" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round">
              <path d="M4 146h342M25 146V93h61v53m-52-43h41v43m-41-32h41m-41 11h41m-41 11h41M86 146V53l75-18 79 18v93M86 53l75 17 79-17M161 70v76M240 146V82h78v64M252 146V96h54v50m-27-50v50M86 66l75 17 79-17M86 97l75 17 79-17M86 128l75 17 79-17"/>
              <path d="M123 48V25l32-9 38 9v23l-32 8zM123 25l38 9 32-9m-32 9v22m-33-24 27 6m-27 0 27 6m-27 0 27 6M175 20v-9l8-3 9 3v12M254 82V63h43v19M262 63V50h28v13"/>
              {[0,1].map(y=><g key={y} transform={"translate(0 "+y*31+")"}>{[0,1,2,3,4].map(x=><path key={x} transform={"translate("+x*12+" "+x*2.7+")"} d="M95 73l7 2v15l-7-2z"/>)}
              {[0,1,2,3,4].map(x=><path key={x} transform={"translate("+x*13+" "+(-x*2.8)+")"} d="M169 87l8-2v15l-8 2z"/>)}</g>)}
              <path strokeDasharray="3 4" opacity=".6" d="M10 53h330M86 4v142M240 5v141M12 82h320"/>
              </svg>
            </section>
            {flash && <div role="status" className="card p-3 flex items-center gap-2" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}><Check size={16} />{flash}</div>}
            {data.reviews?.map(r=><article className="card p-4 space-y-2" key={r.key}>
              <h2 className="font-semibold">{r.type} review · Due {r.due}</h2><p className="whitespace-pre-wrap">{r.message}</p>
              {r.reply?<p>Your reply · {r.reply}</p>:isCustomer&&<form className="flex flex-wrap gap-2" onSubmit={async e=>{e.preventDefault();const f=e.currentTarget;const button=f.querySelector("button")!; button.disabled=true;try{await reviews.answer(r.key,String(new FormData(f).get("reply")));load()}catch(ex){setErr((ex as Error).message);button.disabled=false}}}><input required maxLength={1200} className="field flex-1" aria-label="Project response" placeholder="Reply to the project team" name="reply"/><button className="btn btn-primary">Post reply</button></form>}
            </article>)}
            {!!data.visits?.length && <Visits visits={data.visits} canAnswer={isCustomer} onDone={(m) => { setFlash(m); load(); }} />}
            <div className="portal-workspace">
            <nav aria-label="Customer portal" className="flex flex-wrap gap-1 border-b border-line no-print">
              {tabs.map(([k, l, i, n]) => (
                <button key={k} aria-pressed={tab===k} onClick={() => {setTab(k);setFlash(null)}} className={clsx("px-3 max-sm:px-2 min-h-11 -mb-px border-b-2 font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0", tab === k ? "border-primary text-primary" : "border-transparent text-ink-2")}>
                  {i}{l}<span className="num text-[12px] text-ink-3">{n}</span>
                </button>
              ))}
            </nav>
            <div className="portal-detail space-y-4">
            <h2 className="portal-title no-print">{tabs.find(t=>t[0]===tab)?.[1]}</h2>
            {tab==="documents"&&(documents.length?documents.map(({r,file})=><article key={file.id} className="card p-4">
              <div className="text-ink-2 text-sm mb-2">{r.building} · WO #{r.id} · {fmtDate(r.completedAt)}</div>{documentRow(file)}</article>):<Empty>No documents shared yet.</Empty>)}
            {tab === "budget" && <div className="space-y-4">
              {!data.plans?.length && <Empty>No published proposals yet.</Empty>}
              {[...new Set(data.plans?.map(p=>p.year))].sort().map(year=>{
                const plans=data.plans!.filter(p=>p.year===year);
                return <section className="card p-4" key={year}><h3 className="font-semibold">{year} · {money2(plans.reduce((sum,p)=>sum+p.amount,0))} CAD planned</h3>
                {plans.map((p,i)=><div key={i} className="py-3 border-b border-line"><strong>{p.building} · {p.unit}</strong><p>{p.proposal} · {money2(p.amount)}</p></div>)}</section>
              })}
            </div>}
            {tab === "equipment" && <PortalEquipment data={data} />}
            {tab === "requests" && data && <Requests data={data} canRequest={isCustomer} onDone={load} />}
            {tab === "quotes" && (data.quotes.length ? data.quotes.slice().sort((a,b)=>Number(b.status==="Sent"&&!b.expired)-Number(a.status==="Sent"&&!a.expired)).map((q) => <QuoteCard key={q.id} q={q} gst={data.gst} canDecide={isCustomer} onDone={() => { setFlash(`Thanks — your decision on quote #${q.id} was sent to our office.`); load(); }} />) : <Empty>No quotes.</Empty>)}
            {tab === "reports" && (data.reports.length ? data.reports.map((r) => (
              <article key={r.id} id={`r${r.id}`} className="card p-5 bg-surface">
                <div className="flex items-start gap-3">
                  <div className="flex-1"><div className="num text-ink-3">Service report · WO #{r.id}</div><h3 className="text-[17px] font-semibold mt-0.5">{r.building}</h3><div className="text-ink-2 text-[13px]">{r.address} · completed {fmtDate(r.completedAt)}</div></div>
                  <PrintBtn id={`r${r.id}`} />
                </div>
                <div className="mt-3 text-[13.5px] space-y-2">
                  <div><span className="label">Request · </span>{r.request}</div>
                  <div><div className="label mb-0.5">Work performed</div><p className="whitespace-pre-wrap">{r.workPerformed}</p></div>
                  {r.signature && <div><div className="label mb-0.5">Signed on site</div> <img src={r.signature.image} alt={`Signature of ${r.signature.name}`} className="h-14 bg-white rounded" /><p className="text-[12.5px] text-ink-3">{r.signature.name} · {new Date(r.signature.at).toLocaleDateString("en-CA")}</p></div>}
                  {r.notes && r.notes.length > 0 && <div><div className="label mb-0.5">Notes from our team</div><ul className="space-y-1">{r.notes.map((n, i) => <li key={i}>{n.text} <span className="text-[12px] text-ink-3">{fmtDate(n.at)}</span></li>)}</ul></div>}
                  {!!r.files?.length&&<div className="space-y-2">{r.files.map(documentRow)}</div>}
                  <div className="text-ink-2 text-[13px]">{r.techs.length ? `Technician${r.techs.length > 1 ? "s" : ""}: ${r.techs.join(", ")} · ` : ""}{r.hours ? `${r.hours.toFixed(1)} h on site` : ""}{r.equipment.length ? ` · ${r.equipment.join(", ")}` : ""}</div>
                </div>
              </article>
            )) : <Empty>No completed work yet.</Empty>)}
            {tab === "invoices" && (data.invoices.length ? data.invoices.map((i) => (
              <article key={i.id} id={`i${i.id}`} className="card p-5 bg-surface">
                <div className="flex items-start gap-3">
                  <div className="flex-1"><div className="flex items-center gap-2"><span className="num text-ink-3">{i.progress ? "Progress invoice" : "Invoice"} #{i.id}</span><Pill tone={i.status === "Paid" ? "complete" : "assigned"}>{i.status === "Paid" ? "Paid" : "Due"}</Pill></div>
                    <h3 className="text-[17px] font-semibold mt-0.5">{i.building}</h3><div className="text-ink-2 text-[13px]">{fmtDate(i.date)} · WO #{i.woId}{i.po ? ` · PO ${i.po}` : ""}</div></div>
                  <PrintBtn id={`i${i.id}`} />
                </div>
                {i.request ? <p className="text-[13px] mt-2"><span className="text-ink-3">Your request: </span>{i.request}</p> : null}
                {i.note ? <p className="text-[13px] mt-1 whitespace-pre-wrap">{i.note}</p> : null}
                <table className="w-full text-[13.5px] my-3"><tbody>{i.lines.map((l, k) => <tr key={k} className="border-b border-line"><td className="py-1.5 pr-3 text-ink-2">{l.kind}</td><td>{l.description}{l.qty != null && l.rate != null ? <span className="text-ink-3 num"> · {l.qty} × {money2(l.rate)}</span> : null}{l.noGst ? <span className="text-ink-3"> · no GST</span> : null}</td><td className="text-right num">{money2(l.amount)}</td></tr>)}</tbody></table>
                <Totals sub={i.subtotal} gst={data.gst} gstAmount={i.gstAmount} />
              </article>
            )) : <Empty>No invoices.</Empty>)}
            </div></div>
          </>
        )}
      </main>
    </div>
  );
}

/** Upcoming technician visits: the customer confirms the time or asks for another one (T-40). */
function Visits({ visits, canAnswer, onDone }: { visits: NonNullable<PortalData["visits"]>; canAnswer: boolean; onDone: (msg: string) => void }) {
  const [asking, setAsking] = useState<string | null>(null); const [note, setNote] = useState(""); const [err, setErr] = useState<string | null>(null);
  const when = (iso: string) => new Date(iso).toLocaleString("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  const answer = async (v: (typeof visits)[number], a: "confirm" | "change") => {
    setErr(null);
    try { await portal.visit(v.woId, v.roleId, a, a === "change" ? note : undefined); setAsking(null); setNote(""); onDone(a === "confirm" ? `Thanks — visit on ${when(v.start)} confirmed.` : "Thanks — our dispatcher will call you with a new time."); }
    catch (e) { setErr((e as Error).message); }
  };
  return (
    <section className="card p-4 bg-surface no-print" aria-labelledby="visits-h">
      <h2 id="visits-h" className="font-semibold mb-2 inline-flex items-center gap-1.5"><CalendarCheck size={16} />Upcoming visits</h2>
      <ul className="divide-y divide-line">{visits.map((v) => { const k = `${v.woId}-${v.roleId}`; return (
        <li key={k} className="py-2 flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-48"><div className="font-medium num">{when(v.start)}</div><div className="text-[13px] text-ink-2">{v.building} · #{v.woId}{v.tech ? ` · ${v.tech}` : ""} — {v.request}</div></div>
          {v.confirmedAt ? <Pill tone="complete">Confirmed</Pill> : v.changeAsked ? <Pill tone="incomplete">New time requested</Pill> : canAnswer && (asking === k
            ? <span className="flex flex-wrap gap-2 items-center"><input className="field !h-11 !w-56" aria-label="What time suits you?" placeholder="What suits you? (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /><button className="btn !h-11" onClick={() => void answer(v, "change")}>Send</button><button className="btn btn-ghost !h-11" onClick={() => setAsking(null)}>Cancel</button></span>
            : <span className="flex flex-wrap gap-2"><button className="btn btn-primary !h-11" onClick={() => void answer(v, "confirm")}>Confirm this time</button><button className="btn !h-11" onClick={() => setAsking(k)}>Need a different time</button></span>)}
        </li>); })}</ul>
      {err && <p role="alert" className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
    </section>
  );
}

/** Units at the customer's buildings, grouped by building, with search and Print / PDF (T-40). */
function PortalEquipment({ data }: { data: PortalData }) {
  const [q, setQ] = useState("");
  const qq = q.trim().toLowerCase();
  const list = (data.equipment ?? []).filter((e) => !qq || [e.tag, e.type, e.manufacturer, e.model, e.serial, e.location, e.building].join(" ").toLowerCase().includes(qq));
  const groups = [...new Set(list.map((e) => e.building))];
  if (!data.equipment?.length) return <Empty>No equipment on file.</Empty>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center no-print">
        <input className="field !w-72" aria-label="Find equipment" placeholder="Tag, type, model, serial, location" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn ml-auto" onClick={() => window.print()}><Printer size={15} />Print / PDF</button>
      </div>
      <h2 className="hidden print:block text-[18px] font-semibold">Equipment list — {data.org.name}</h2>
      {groups.map((g) => (
        <section key={g} className="card bg-surface overflow-hidden" aria-label={g}>
          <h3 className="px-4 h-11 flex items-center border-b border-line font-semibold">{g}</h3>
          <table className="tbl max-sm:hidden"><thead><tr><th>Tag</th><th>Type</th><th>Make / model</th><th>Serial</th><th>Location</th><th>Last service</th></tr></thead>
            <tbody>{list.filter((e) => e.building === g).map((e) => <tr key={e.id}><td className="font-mono">{e.tag}</td><td>{e.type}</td><td>{[e.manufacturer, e.model].filter(Boolean).join(" ") || "—"}</td><td className="font-mono text-[12.5px]">{e.serial ?? "—"}</td><td className="text-ink-2">{e.location ?? "—"}</td><td className="num text-ink-2">{e.lastService ? fmtDate(e.lastService) : "—"}</td></tr>)}</tbody></table>
          <ul className="sm:hidden divide-y divide-line">{list.filter((e) => e.building === g).map((e) => <li key={e.id} className="px-4 py-2 text-[13.5px]"><div><span className="font-mono font-medium">{e.tag}</span> {e.type}</div><div className="text-ink-3">{[e.manufacturer, e.model, e.serial, e.location].filter(Boolean).join(" · ")}{e.lastService ? ` · serviced ${fmtDate(e.lastService)}` : ""}</div></li>)}</ul>
        </section>
      ))}
    </div>
  );
}

function Requests({ data, canRequest, onDone }: { data: PortalData; canRequest: boolean; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const sites = data.buildings.filter(b=>!b.inactive);
  const [contractId, chooseAgreement] = useState(0);
  const defaultSite = sites.length === 1 ? sites[0].id : 0;
  const [f, setF] = useState({ buildingId: defaultSite, description: "", urgency: "Medium", preferred: "", name: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [receipt, setReceipt] = useState("");
  const receiptRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (receipt) receiptRef.current?.focus(); }, [receipt]);
  const [query, search] = useState("");
  const terms = query.toLowerCase().trim().split(/\s+/);
  const choices = sites.filter(b => terms.every(t => [b.name, b.address, b.id].join(" ").toLowerCase().includes(t)));
  const site = choices.find(b => b.id === f.buildingId);
  const agreements = site?.agreements;
  const agreement = contractId ? agreements?.find(a=>a.id===contractId) : agreements?.length===1 ? agreements[0] : undefined;
  const missing = !site ? "Choose the building that needs service."
    : !agreements ? "Refresh the portal to load service agreements."
    : !agreements.length ? "No active agreement for this site. Please call our office."
    : !agreement ? "Choose a service agreement."
    : f.description.trim().length < 5 ? "Describe the problem in at least 5 characters."
    : f.name.trim().length < 2 ? "Enter your name using at least 2 characters." : "";
  const submit = async () => {
    if (!canRequest || busy || missing || !site || !agreement) return;
    setBusy(true); setErr(null);
    try {
      const r = await portal.request({...f, contractId: agreement.id, name: f.name.trim(), description: f.description.trim(), phone: f.phone.trim(), preferred: f.preferred.trim()});
      setOpen(false);
      setReceipt(`Request #${r.id} received for ${site.name}. Our dispatcher will confirm a time.`);
      setF({ ...f, buildingId: defaultSite, urgency: "Medium", description: "", preferred: "" });
      search(""); chooseAgreement(0);
      onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const tone = (st: string) => st === "Completed" ? "complete" : st === "Technician on the way" ? "responding" : st === "Scheduled" ? "assigned" : st === "Follow-up needed" ? "incomplete" : "holding";
  return (
    <div className="space-y-3">
      {receipt && <p role="status" tabIndex={-1} ref={receiptRef} className="card p-3 break-words" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>{receipt}</p>}
      {canRequest && !sites.length && <p>No active buildings are linked to your account. Contact the service office to add your site.</p>}
      {canRequest && sites.length > 0 && !open && <button className="btn btn-primary min-h-11 max-sm:w-full" onClick={() => {setReceipt("");setErr(null);setOpen(true)}}><Plus size={15} />Request service</button>}
      {canRequest && open && (
        <fieldset disabled={busy} className="card min-w-0 p-3 sm:p-5 bg-surface grid sm:grid-cols-2 gap-3 [&>label]:min-w-0">
          {sites.length > 8 && <label className="sm:col-span-2"><span className="label">Find a building</span>
            <input type="search" className="field mt-1" value={query} placeholder="Building name or address" onChange={e=>{chooseAgreement(0);search(e.target.value);setF({...f, buildingId: 0});setErr(null)}}/></label>}
          {sites.length > 1 && <label className="sm:col-span-2"><span className="label">Building</span>
            <select required disabled={!choices.length} className="field mt-1" value={site?.id ?? 0} onChange={(e) => {chooseAgreement(0);setF({ ...f, buildingId: Number(e.target.value) });setErr(null)}}>
              <option value={0} disabled>{choices.length?"Choose a building":"No matches. Try another address."}</option>
              {choices.map((b) => <option key={b.id} value={b.id}>{b.name} — {b.address}</option>)}
            </select></label>}
          {site && <div className="sm:col-span-2 min-w-0 break-words rounded-lg bg-sunken p-3"><strong>{site.name}</strong><p className="text-sm text-ink-2">{site.address}</p></div>}
          {agreements && agreements.length > 0 && (agreements.length > 1 || !agreement ?
            <label className="sm:col-span-2"><span className="label">Service agreement</span>
              <select className="field mt-1" required value={agreement?.id ?? ""} onChange={e=>{chooseAgreement(Number(e.target.value));setErr(null)}}>
                <option value="" disabled>Choose a service agreement</option>
                {agreements.map(a=><option key={a.id} value={a.id}>{a.serviceType} · {a.type} · #{a.id}</option>)}
              </select>
            </label> :
            <p className="sm:col-span-2 text-sm">Service agreement · {agreement.serviceType} · {agreement.type} · #{agreement.id}</p>)}
          <label className="sm:col-span-2"><span className="label">What's the problem?</span>
            <textarea className="field mt-1" required minLength={5} maxLength={2000} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="e.g. No heat on floors 3–5 since this morning. Boiler room alarm is on" /></label>
          <label><span className="label">How urgent?</span>
            <select className="field mt-1" value={f.urgency} onChange={(e) => setF({ ...f, urgency: e.target.value })}>
              <option value="High">Urgent · no heat, no water, leak</option><option value="Medium">Soon · this week</option><option value="Low">Whenever convenient</option></select></label>
          <label><span className="label">Preferred time / access (optional)</span><input className="field mt-1" maxLength={200} value={f.preferred} onChange={(e) => setF({ ...f, preferred: e.target.value })} placeholder="e.g. weekdays after 9, concierge has keys" /></label>
          <label><span className="label">Your name</span><input className="field mt-1" required minLength={2} autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label><span className="label">Phone for the technician (optional)</span><input className="field mt-1" type="tel" maxLength={40} autoComplete="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
          {missing && <p role="status" className="sm:col-span-2 text-sm text-ink-2">{missing}</p>}
          {err && <p role="alert" className="sm:col-span-2 text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
          <div className="sm:col-span-2 flex justify-end gap-2">
            <button className="btn min-h-11" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn btn-primary min-h-11" disabled={!!missing || busy} onClick={submit}>{busy ? "Sending…" : "Send request"}</button>
          </div>
          <p className="sm:col-span-2 text-[12px] text-ink-3">For emergencies (flooding, gas smell) call us as well.</p>
        </fieldset>
      )}
      {data.requests.length === 0 ? <Empty>No requests yet.</Empty> : data.requests.map((r) => (
        <article key={r.id} className="card p-4 bg-surface flex flex-col sm:flex-row gap-3 items-start break-words">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2"><span className="num text-ink-3">#{r.id}</span><Pill tone={tone(r.status)}>{r.status}</Pill></div>
            <div className="font-semibold mt-0.5">{r.building}</div>
            <p className="text-ink-2 text-[13.5px]">{r.request}</p>
            {r.notes && r.notes.length > 0 && <ul className="mt-1 text-[13px] space-y-0.5">{r.notes.map((n, i) => <li key={i}><span className="text-ink-3">Update {fmtDate(n.at)}:</span> {n.text}</li>)}</ul>}
          </div>
          <div className="text-right text-[12.5px] text-ink-3 num">{fmtDate(r.at)}{r.scheduled && <div className="text-ink-2">visit {new Date(r.scheduled).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })}</div>}</div>
        </article>
      ))}
    </div>
  );
}
