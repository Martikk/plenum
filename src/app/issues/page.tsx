"use client";
import {RecordSheet} from "@/components/record-sheet";
import { BuildingLink } from "@/components/building-ui";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, FileText, Plus } from "lucide-react";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { fmtDate, ISSUE_OPEN, issueOrder, issueOverdue } from "@/lib/logic";
import { Chip, Empty, Field, PageHeader } from "@/components/ui";
import type { Issue, IssueKind, IssueSeverity, IssueStatus } from "@/lib/types";
import { ClassicSearch, LayoutSwitch, useLayout } from "@/components/classic";

const KINDS: IssueKind[] = ["Deficiency", "Customer complaint", "Warranty", "Internal"];
const SEVS: IssueSeverity[] = ["Safety", "High", "Medium", "Low"];
const STATUSES: IssueStatus[] = ["Open", "In progress", "Resolved", "Won't fix"];
const SEV_STYLE: Record<IssueSeverity, React.CSSProperties> = {
  Safety: { background: "var(--danger)", color: "var(--primary-fg)" }, High: { background: "var(--danger-bg)", color: "var(--danger)" },
  Medium: { background: "var(--warn-bg)", color: "var(--warn)" }, Low: { background: "var(--sunken)", color: "var(--text-2)" },
};
const Sev = ({ s }: { s: IssueSeverity }) => <span className="text-[11.5px] px-1.5 py-0.5 rounded font-medium whitespace-nowrap" style={SEV_STYLE[s]}>{s}</span>;

function Issues() {
  const s = useStore(); const L = useLookups(); const router = useRouter(); const sp = useSearchParams();
  const id = Number(sp.get("id")); const isNew = sp.get("new") === "1";
  const [st, setSt] = useState<"open" | "mine" | "closed" | "all">("open");
  const [bld, setBld] = useState(sp.get("building") ?? "");
  const me = PERSONAS[s.persona].personId;
  const [layout, setLayout] = useLayout();
  if (isNew || id) {
    const i = s.issues.find((x) => x.id === id);
    if (!isNew && !i) return <Empty>Issue not found. <Link className="text-primary" href="/issues">All issues</Link></Empty>;
    return <IssueView key={id || "new"} i={i} prefill={{ woId: Number(sp.get("wo")) || undefined }} onSaved={(nid) => router.replace(`/issues?id=${nid}`)} />;
  }
  const list = s.issues.filter((i) => (st === "all" || (st === "open" ? ISSUE_OPEN(i) : st === "closed" ? !ISSUE_OPEN(i) : ISSUE_OPEN(i) && (i.ownerId === me || i.reportedById === me))) && (!bld || String(i.buildingId) === bld)).sort(issueOrder);
  const open = s.issues.filter(ISSUE_OPEN);
  if (layout === "classic") return (
    <ClassicSearch title="Issues" setLayout={setLayout} rows={[...s.issues].sort(issueOrder)} rowKey={(i) => i.id} href={(i) => `/issues?id=${i.id}`}
      initial={{ Open: "Yes", ...(sp.get("building") ? { Building: L.building(Number(sp.get("building")))?.name ?? "" } : {}) }}
      actions={<Link className="btn btn-sm btn-primary" href="/issues?new=1"><Plus size={14} />Report issue</Link>}
      fields={[
        { label: "ID(s)", kind: "text", get: (i) => String(i.id) },
        { label: "Title / Detail", kind: "text", get: (i) => `${i.title} ${i.detail ?? ""} ${i.resolution ?? ""}` },
        { label: "Type", kind: "select", get: (i) => i.kind, options: KINDS },
        { label: "Severity", kind: "select", get: (i) => i.severity, options: SEVS },
        { label: "Status", kind: "select", get: (i) => i.status, options: STATUSES },
        { label: "Open", kind: "select", get: (i) => (ISSUE_OPEN(i) ? "Yes" : "No"), options: ["Yes", "No"] },
        { label: "Building", kind: "select", get: (i) => L.building(i.buildingId)?.name },
        { label: "Owner", kind: "select", get: (i) => L.person(i.ownerId)?.name },
        { label: "Reported By", kind: "text", get: (i) => i.reportedBy },
        { label: "WO ID", kind: "text", get: (i) => `${i.woId ?? ""} ${i.quoteId ?? ""}` },
      ]}
      cols={[
        { h: "ID", c: (i) => <Link className="num text-primary font-medium" href={`/issues?id=${i.id}`}>{i.id}</Link> },
        { h: "Severity", c: (i) => <Sev s={i.severity} /> },
        { h: "Issue", c: (i) => <><div className="font-medium">{i.title}</div>{i.detail && <div className="text-[12.5px] text-ink-2 line-clamp-2">{i.detail}</div>}</> },
        { h: "Type", c: (i) => i.kind },
        { h: "Building", c: (i) => <BuildingLink id={i.buildingId} /> },
        { h: "WO", c: (i) => (i.woId ? <Link className="num text-primary" href={`/work-orders/view?id=${i.woId}`}>{i.woId}</Link> : "") },
        { h: "Owner", c: (i) => L.person(i.ownerId)?.name ?? "Unassigned" },
        { h: "Due", c: (i) => (i.due ? <span className="num" style={issueOverdue(i) ? { color: "var(--danger)" } : undefined}>{fmtDate(i.due + "T12:00")}</span> : "") },
        { h: "Status", c: (i) => i.status },
        { h: "Reported", c: (i) => <span className="num">{fmtDate(i.reportedAt)} · {i.reportedBy}</span> },
      ]} />);
  return (
    <div className="space-y-4">
      <PageHeader title="Issues" sub="Deficiencies found on site, customer complaints, warranty and internal problems — tracked to a fix, or turned into a quote."
        actions={<div className="flex items-center gap-2"><Link className="btn btn-primary" href="/issues?new=1"><Plus size={15} />Report issue</Link><LayoutSwitch layout="modern" setLayout={setLayout} className="" /></div>} />
      <div className="flex flex-wrap items-center gap-1.5">
        <Chip active={st === "open"} onClick={() => setSt("open")} count={open.length}>Open</Chip>
        <Chip active={st === "mine"} onClick={() => setSt("mine")}>Mine</Chip>
        <Chip active={st === "closed"} onClick={() => setSt("closed")}>Resolved</Chip>
        <Chip active={st === "all"} onClick={() => setSt("all")}>All</Chip>
        <select className="field !w-auto !h-8 ml-2" aria-label="Building" value={bld} onChange={(e) => setBld(e.target.value)}><option value="">All buildings</option>{s.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        {open.some((i) => i.severity === "Safety") && <span className="ml-auto text-[13px] inline-flex items-center gap-1" style={{ color: "var(--danger)" }}><AlertTriangle size={14} />{open.filter((i) => i.severity === "Safety").length} open safety issue(s)</span>}
      </div>
      <RecordSheet kind="issue" records={list.filter(ISSUE_OPEN)}/>
      {list.length === 0 ? <Empty>No issues here.</Empty> : (
        <div className="card divide-y divide-line">
          {list.map((i) => (
            <Link key={i.id} href={`/issues?id=${i.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-sunken">
              <Sev s={i.severity} />
              <span className="flex-1 min-w-60"><span className="font-medium">{i.title}</span><span className="block text-[12.5px] text-ink-3">{i.kind} · {L.building(i.buildingId)?.name ?? "no site"}{i.woId ? ` · WO #${i.woId}` : ""} · reported {fmtDate(i.reportedAt)} by {i.reportedBy}</span></span>
              <span className="text-[12.5px] text-ink-2">{L.person(i.ownerId)?.name ?? "Unassigned"}</span>
              {i.due && <span className="num text-[12.5px]" style={issueOverdue(i) ? { color: "var(--danger)" } : { color: "var(--text-3)" }}>{issueOverdue(i) ? "overdue " : "due "}{fmtDate(i.due + "T12:00")}</span>}
              <span className="text-[12px] px-1.5 rounded bg-sunken">{i.status}</span>
            </Link>))}
        </div>)}
    </div>
  );
}

type Draft = Omit<Issue, "id" | "reportedAt" | "reportedBy" | "reportedById"> & Partial<Pick<Issue, "id" | "reportedAt" | "reportedBy" | "reportedById">>;

function IssueView({ i, prefill, onSaved }: { i?: Issue; prefill: { woId?: number }; onSaved: (id: number) => void }) {
  const s = useStore(); const L = useLookups(); const can = useCan(); const router = useRouter();
  const me = PERSONAS[s.persona].personId;
  const office = can("issues.manage");
  const mine = !i || i.reportedById === me;
  const editable = office || mine;
  const wo = L.wo(prefill.woId);
  const [d, setD] = useState<Draft>(i ? { ...i } : { title: "", kind: "Deficiency", severity: "Medium", status: "Open", buildingId: wo?.buildingId ?? s.buildings[0]?.id, woId: wo?.id, equipmentIds: wo ? [...wo.equipmentIds].slice(0, 3) : [] });
  const [resolving, setResolving] = useState(false);
  const eq = s.equipment.filter((e) => e.buildingId === d.buildingId);
  const staff = s.people.filter((p) => p.kind === "staff");
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD({ ...d, [k]: v });
  const save = (patch: Partial<Draft> = {}) => { const nid = s.saveIssue({ ...d, ...patch, title: d.title.trim() }); onSaved(nid); setD((x) => ({ ...x, ...patch })); };
  const toQuote = () => {
    const q = new URLSearchParams({ building: String(d.buildingId ?? ""), request: `${d.title}${d.detail ? `\n\n${d.detail}` : ""}`, issue: String(i!.id) });
    if (d.equipmentIds?.length) q.set("equip", d.equipmentIds.join(","));
    router.push(`/quotes/new?${q}`);
  };
  return (
    <div className="space-y-4 max-w-4xl">
      <Link href="/issues" className="text-[13px] text-ink-3 hover:text-primary inline-flex items-center gap-1"><ArrowLeft size={13} />All issues</Link>
      <section className="card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold flex-1">{i ? `Issue #${i.id}` : "Report an issue"}</h1>
          {i && <><Sev s={i.severity} /><span className="text-[12.5px] px-1.5 rounded bg-sunken">{i.status}</span></>}
        </div>
        {i && <p className="text-[12.5px] text-ink-3">Reported {fmtDate(i.reportedAt)} by {i.reportedBy}{i.resolvedAt ? ` · closed ${fmtDate(i.resolvedAt)} by ${i.resolvedBy}` : ""}</p>}
        <div className="grid sm:grid-cols-4 gap-3">
          <Field label="What's wrong" className="sm:col-span-4"><input className="field" disabled={!editable} value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="e.g. Expansion tank waterlogged on B-1" /></Field>
          <Field label="Details" className="sm:col-span-4"><textarea className="field min-h-24" disabled={!editable} value={d.detail ?? ""} onChange={(e) => set("detail", e.target.value || undefined)} placeholder="Readings, location, what you told the customer…" /></Field>
          <Field label="Type"><select className="field" disabled={!editable} value={d.kind} onChange={(e) => set("kind", e.target.value as IssueKind)}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
          <Field label="Severity"><select className="field" disabled={!editable} value={d.severity} onChange={(e) => set("severity", e.target.value as IssueSeverity)}>{SEVS.map((k) => <option key={k}>{k}</option>)}</select></Field>
          <Field label="Building"><select className="field" disabled={!editable} value={d.buildingId ?? ""} onChange={(e) => setD({ ...d, buildingId: e.target.value ? Number(e.target.value) : undefined, equipmentIds: [] })}><option value="">—</option>{s.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
          <Field label="Work order"><input className="field num" disabled={!editable} inputMode="numeric" value={d.woId ?? ""} onChange={(e) => set("woId", Number(e.target.value) || undefined)} placeholder="optional" /></Field>
          {eq.length > 0 && <div className="sm:col-span-4"><div className="label mb-1">Equipment</div><div className="flex flex-wrap gap-1.5">{eq.map((e) => { const on = d.equipmentIds?.includes(e.id); return (
            <button key={e.id} type="button" disabled={!editable} aria-pressed={on} className="text-[12.5px] px-2 py-0.5 rounded border" style={on ? { background: "var(--primary-soft)", color: "var(--primary)", borderColor: "var(--primary)" } : { borderColor: "var(--border)" }}
              onClick={() => set("equipmentIds", on ? d.equipmentIds!.filter((x) => x !== e.id) : [...(d.equipmentIds ?? []), e.id])}>{e.tag} {e.type}</button>); })}</div></div>}
          {office && <>
            <Field label="Owner"><select className="field" value={d.ownerId ?? ""} onChange={(e) => set("ownerId", e.target.value ? Number(e.target.value) : undefined)}><option value="">Unassigned</option>{staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
            <Field label="Due"><input type="date" className="field" value={d.due ?? ""} onChange={(e) => set("due", e.target.value || undefined)} /></Field>
            {i && <Field label="Status"><select className="field" value={d.status} onChange={(e) => set("status", e.target.value as IssueStatus)}>{STATUSES.map((k) => <option key={k}>{k}</option>)}</select></Field>}
          </>}
        </div>
        {(d.status === "Resolved" || d.status === "Won't fix" || resolving) && office && <Field label="Resolution"><textarea className="field" value={d.resolution ?? ""} onChange={(e) => set("resolution", e.target.value || undefined)} placeholder="What was done, on which work order" /></Field>}
        {i && !office && i.resolution && <p className="text-[13.5px]"><span className="label">Resolution </span>{i.resolution}</p>}
        <div className="flex flex-wrap gap-2">
          {editable && <button className="btn btn-primary" disabled={!d.title.trim()} onClick={() => save()}><Check size={14} />{i ? "Save" : "Report issue"}</button>}
          {i && office && ISSUE_OPEN(i) && !resolving && <button className="btn" onClick={() => { setResolving(true); setD({ ...d, status: "Resolved" }); }}>Resolve…</button>}
          {i && office && ISSUE_OPEN(i) && !i.quoteId && d.buildingId && <button className="btn" onClick={toQuote}><FileText size={14} />Create quote</button>}
          {i?.quoteId && <Link className="btn" href={`/work-orders/view?id=${i.quoteId}`}>Quote #{i.quoteId}</Link>}
          {i?.woId && <Link className="btn btn-ghost" href={`/work-orders/view?id=${i.woId}`}>WO #{i.woId}</Link>}
        </div>
        {!editable && <p className="text-[12.5px] text-ink-3">Only the office or the person who reported it can change this issue.</p>}
      </section>
    </div>
  );
}

export default function Page() { return <Suspense><Issues /></Suspense>; }
