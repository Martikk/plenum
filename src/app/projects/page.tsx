"use client";
import {SiteBoard,DeskLinks} from "@/components/site-board";
import {CommandCenter} from "@/components/command-center";
import { PortfolioChart } from "@/components/project-insights";
import { checkedRollup } from "@/lib/project-insight";
import {ProjectAgenda} from "@/components/project-agenda";
import {Sheet,validDay,validMoney} from "@/components/sheet";
import {revisedValue} from "@/lib/planning";
import {PortfolioActions} from "@/components/project-follow-ups";
import { ProjectOperations } from "@/components/project-operations";
import { RecordFiles } from "@/components/record-files";
import { linkableOrgs } from "@/lib/logic";
import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, Copy, FolderKanban, Pencil, Plus, Trash2, X } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { DEFAULT_COMPANY, deriveStatus, fmtDate, mergeFields, money2, money, pct, projectRollup, ymd } from "@/lib/logic";
import { Chip, Empty, Field, PageHeader, WOStatusBadge } from "@/components/ui";
import { ClassicCard, ClassicSearch, CRow, LayoutSwitch, RO, useLayout, type Layout } from "@/components/classic";
import type { MilestoneStatus, Project, ProjectStatus } from "@/lib/types";
import { MILESTONE_STATUSES } from "@/lib/types";

const STATUSES: ProjectStatus[] = ["Planning", "Active", "On hold", "Done", "Cancelled"];
const TONE: Record<ProjectStatus, React.CSSProperties> = {
  Planning: { background: "var(--sunken)", color: "var(--text-2)" }, Active: { background: "var(--primary-soft)", color: "var(--primary)" },
  "On hold": { background: "var(--warn-bg)", color: "var(--warn)" }, Done: { background: "var(--ok-bg, var(--sunken))", color: "var(--ok)" }, Cancelled: { color: "var(--text-3)" },
};
const ProjectBadge = ({ s }: { s: ProjectStatus }) => <span className="text-[11.5px] px-1.5 py-0.5 rounded font-medium" style={TONE[s]}>{s}</span>;
const today = () => ymd(new Date());

function Projects() {
  const s = useStore(); const L = useLookups(); const router = useRouter();
  const sp = useSearchParams(); const id = Number(sp.get("id")); const isNew = sp.get("new") === "1";
  const can = useCan(); const edit = can("office.records");
  const [risk,focusRisk]=useState(false);
  const [st, setSt] = useState<"open" | ProjectStatus | "all">("open");
  const [layout, setLayout] = useLayout();
  const desk=sp.get("desk");
  if(!id && !isNew && (desk==="Foreman" || desk==="Subtrades"))return edit?<SiteBoard key={desk} field={desk==="Foreman"}/>:<Empty>Office project access required. <Link href="/my">My jobs</Link></Empty>;
  if (isNew && !edit) return <Empty>Project creation requires office access.</Empty>;
  if (isNew || id) {
    const p = s.projects.find((x) => x.id === id);
    if (!isNew && !p) return <Empty>Project not found. <Link className="text-primary" href="/projects">All projects</Link></Empty>;
    return <><div className="mb-3">{edit&&p&& !isNew&& <DeskLinks id={p.id}/>}</div><ProjectView key={id || "new"} p={p} edit={edit} classic={layout === "classic" ? setLayout : undefined} onSaved={(nid) => router.replace(`/projects?id=${nid}`)} onDeleted={() => router.replace("/projects")} /></>;
  }
  if (layout === "classic") return <>{edit&&<><DeskLinks/><CommandCenter/></>}<ProjectAgenda/>{edit&&<PortfolioActions/>}<ClassicSearch title="Projects" setLayout={setLayout} rows={[...s.projects].sort((a, b) => b.id - a.id)} rowKey={(p) => p.id} href={(p) => `/projects?id=${p.id}`}
    actions={edit ? <Link className="btn btn-sm btn-primary" href="/projects?new=1"><Plus size={14} />New project</Link> : undefined}
    fields={[
      { label: "Project ID", kind: "text", get: (p) => String(p.id) },
      { label: "Project Name", kind: "text", get: (p) => p.name },
      { label: "Project Desc", kind: "text", get: (p) => p.description },
      { label: "Parent Project", kind: "select", get: (p) => s.projects.find((x) => x.id === p.parentId)?.name },
      { label: "Organization", kind: "text", get: (p) => L.org(p.orgId)?.name },
      { label: "Project Wiki", kind: "text", get: (p) => p.wiki },
      { label: "Assign To", kind: "select", get: (p) => L.person(p.ownerId)?.name },
      { label: "Status", kind: "select", get: (p) => p.status, options: [...STATUSES] },
      { label: "Due Date", kind: "dates", get: (p) => p.due },
      { label: "Created Date", kind: "dates", get: (p) => p.createdAt },
    ]}
    cols={[
      { h: "ID", c: (p) => <Link className="num text-primary font-medium" href={`/projects?id=${p.id}`}>{p.id}</Link> },
      { h: "Project", c: (p) => p.name },
      { h: "Description", c: (p) => <span className="line-clamp-2">{p.description}</span> },
      { h: "Parent", c: (p) => { const pp = s.projects.find((x) => x.id === p.parentId); return pp ? <Link className="text-primary" href={`/projects?id=${pp.id}`}>{pp.name}</Link> : null; } },
      { h: "Organization", c: (p) => L.org(p.orgId)?.name },
      { h: "Assigned", c: (p) => L.person(p.ownerId)?.name },
      { h: "Due Date", c: (p) => <span className="num">{p.due ? fmtDate(p.due + "T12:00") : ""}</span> },
      { h: "Created", c: (p) => <span className="num">{p.createdAt ? fmtDate(p.createdAt) : ""}</span> },
      { h: "WOs", right: true, c: (p) => p.woIds.length },
      { h: "Status", c: (p) => <ProjectBadge s={p.status} /> },
    ]} /></>;
  const ctx = { workOrders: s.workOrders, contracts: s.contracts, people: s.people, invoices: s.invoices };
  const filtered = s.projects.filter((p) => st === "all" || (st === "open" ? p.status !== "Done" && p.status !== "Cancelled" : p.status === st))
    .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
  const results=new Map(filtered.map(p=>[p.id,checkedRollup(p,projectRollup(p,ctx),s.projects)]));
  const flagged=new Set(filtered.filter(p=>{
    const r=results.get(p.id)!;
    return (r.jobs.length>0&&r.profit==null)||r.overdue||r.late.length||r.incomplete||r.missing||(r.profit??0)<0||(p.budget!=null&&r.cost+r.outstanding+r.planned+(p.forecast??[]).reduce((n,f)=>n+f.remaining+f.committed,0)>p.budget)
  }).map(p=>p.id))
  const list=risk?filtered.filter(p=>flagged.has(p.id)):filtered;
  const totals=list.length?projectRollup({...list[0],importedCosts:Object.assign({},...list.map(p=>p.importedCosts)),woIds:[...new Set(list.flatMap(p=>p.woIds))]},ctx):null;
  return (
    <div className="space-y-4">
      <PageHeader title="Projects" sub="Compare billing, costs and schedule risks. Open a project to review individual jobs."
        actions={<><LayoutSwitch layout={layout} setLayout={setLayout} className="" />{edit && <Link className="btn btn-primary" href="/projects?new=1"><Plus size={15} />New project</Link>}</>} />
      {edit&&<><DeskLinks/><CommandCenter/></>}<ProjectAgenda/>{edit&&<PortfolioActions/>}
      <div className="flex flex-wrap gap-1.5">
        <Chip active={st === "open"} onClick={() => setSt("open")}>Open</Chip>
        {STATUSES.map((x) => <Chip key={x} active={st === x} onClick={() => setSt(x)} count={s.projects.filter((p) => p.status === x).length}>{x}</Chip>)}
        <Chip active={st === "all"} onClick={() => setSt("all")}>All</Chip>
      </div>
      {edit && <><section className="grid grid-cols-2 lg:grid-cols-5 gap-2">
      <button className={"card text-left p-3 "+(risk?"ring-2 ring-primary":"")} aria-pressed={risk} onClick={()=>focusRisk(!risk)}><span className="label">At risk · {flagged.size} of {filtered.length}</span><strong className="block text-primary">{risk?"Clear filter":"Review risks →"}</strong></button>
      {totals&&[["Invoiced",totals.invoiced],["Marked paid",totals.collected],["Direct costs",totals.cost],["Gross profit",!totals.jobs.length||list.some(p=>{const r=results.get(p.id)!;return r.incomplete||(r.jobs.length&&r.profit==null)})?null:totals.profit]].map(([label,n])=><div key={label} className="card p-3"><div className="label">{label}</div><strong className="text-lg num">{typeof n==="number"?money(n):"Incomplete"}</strong></div>)}
      </section><p className="text-xs text-ink-2">{list.some(p=>p.importedCosts) && "Imported costs are provisional. "}Shared jobs counted once. Risks include delays, losses, forecast overruns and incomplete costs.</p></>}
      {edit&&<PortfolioChart items={list.map(p=>({p,r:results.get(p.id)!}))}/>}
      {edit&&<Sheet name="Edit projects" columns={["Name","Budget","Due"]} rows={list.map(p=>({id:String(p.id),label:"#"+p.id,cells:[p.name,String(p.budget??""),p.due||""]}))} validate={([name,n,d])=>!name.trim()||name.length>200?"Check name":n&&!validMoney(n)?"Invalid budget":!validDay(d)?"Use YYYY-MM-DD":""} save={rows=>rows.forEach(({id,cells})=>s.saveProject({...s.projects.find(p=>p.id===+id)!,name:cells[0],budget:cells[1]?+cells[1]:undefined,due:cells[2]||undefined}))}/>}
      {list.length === 0 ? <Empty>No projects here.</Empty> : (
        <div className="card overflow-x-auto">
          <table className="w-full text-[13.5px]">
            <thead><tr className="text-left label border-b border-line"><th className="px-3 py-2">Project</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Owner</th><th className="px-3 py-2">Due</th><th className="px-3 py-2 text-right">Work orders</th><th className="px-3 py-2">Milestones</th>{edit && <><th className="px-3 py-2 text-right">Cost</th><th className="px-3 py-2 text-right">Gross profit</th><th className="px-3 py-2 text-right">Budget used</th></>}</tr></thead>
            <tbody>
              {list.map((p) => {
                const r = results.get(p.id)!;
                return (
                  <tr key={p.id} className="border-b border-line last:border-0 hover:bg-sunken">
                    <td className="px-3 py-2"><Link href={`/projects?id=${p.id}&view=Overview`} className="font-medium text-primary">{p.name}</Link><div className="text-[12px] text-ink-3">{L.org(p.orgId)?.name ?? "—"}{p.parentId ? ` · part of ${s.projects.find((x) => x.id === p.parentId)?.name ?? `#${p.parentId}`}` : ""}</div></td>
                    <td className="px-3 py-2"><ProjectBadge s={p.status} /></td>
                    <td className="px-3 py-2">{L.person(p.ownerId)?.name ?? "—"}</td>
                    <td className="px-3 py-2 num">{p.due ? fmtDate(p.due + "T12:00") : "—"}{r.overdue && <span className="ml-1 text-[11.5px]" style={{ color: "var(--danger)" }}>overdue</span>}</td>
                    <td className="px-3 py-2 num text-right">{r.done}/{r.jobs.length}</td>
                    <td className="px-3 py-2">{r.msDone}/{p.milestones.length}{r.late.length > 0 && <span className="ml-1 text-[11.5px]" style={{ color: "var(--warn)" }}>{r.late.length} late</span>}</td>
                    {edit && <><td className="px-3 py-2 num text-right">{money(r.cost)}</td><td className="px-3 py-2 num text-right"><Link href={"/projects?id="+p.id+"&view=Financials"} className="underline decoration-dotted underline-offset-4" style={{color:(r.profit??0)<0?"var(--danger)":undefined}}>{!r.jobs.length&&!r.incomplete?"No jobs":r.profit==null?"Check costs":money(r.profit)}</Link></td>
                    <td className="px-3 py-2 num text-right">{r.budgetUsed == null ? "—" : pct(r.budgetUsed)}</td></>}
                  </tr>);
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

type Draft = Omit<Project, "id" | "updatedAt" | "updatedBy"> & { id?: number };
const blank = (): Draft => ({ name: "", status: "Planning", woIds: [], milestones: [], wiki: "" });

function ProjectView({ p, edit, onSaved, onDeleted, classic }: { p?: Project; edit: boolean; onSaved: (id: number) => void; onDeleted: () => void; classic?: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups();
  const [editing, setEditing] = useState(!p);
  const initialView=useSearchParams().get("view");
  const sourceId = Number(useSearchParams().get("from"));
  const source = !p && edit && sourceId ? s.workOrders.find(w => w.id === sourceId) : undefined;
  const [d, setD] = useState<Draft>(() => {
    if (p) return { ...p };
    if (!source) return blank();
    const site = L.building(source.buildingId)?.name;
    return { ...blank(), name: [site, source.customerRequest || "#" + source.id].filter(Boolean).join(" · ").slice(0, 200),
      orgId: source.orgId, description: source.customerRequest.slice(0, 2000), woIds: [source.id] };
  });
  const [addWo, setAddWo] = useState(""); const [ms, setMs] = useState({ text: "", due: "" });
  const [wiki, setWiki] = useState<string | null>(null);
  const cur = p ?? ({ ...d, id: 0, updatedAt: "", updatedBy: "" } as Project);
  const r = checkedRollup(cur,projectRollup(cur,s),s.projects);
  const office = s.people.filter((x) => x.kind === "staff");
  const projTpls = s.docTemplates.filter((t) => t.doc === "project");
  const save = (patch: Partial<Draft>) => { if (!p) return; s.saveProject({ ...p, ...patch }); };
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(40);
  const candidates = useMemo(() => {
    const linked = new Set(cur.woIds);
    const term = query.trim().toLowerCase().replace(/^#/, "");
    const names = term ? new Map(s.buildings.map(b=>[b.id,b.name])) : null;
    const matches = s.workOrders.filter(w => !linked.has(w.id) && (!term ||
      String(w.id).includes(term) || w.customerRequest?.toLowerCase().includes(term) ||
      names?.get(w.buildingId)?.toLowerCase().includes(term)));
    return matches.sort((a,b) => Number(String(b.id) === term) - Number(String(a.id) === term)
      || Number(b.orgId === cur.orgId) - Number(a.orgId === cur.orgId) || b.id-a.id);
  }, [s.workOrders, cur.woIds, cur.orgId, query, s.buildings]);
  const nextMs = Math.max(0, ...cur.milestones.map((m) => m.id)) + 1;
  // A project can't sit under itself or one of its own sub-projects.
  const below = (pid: number): number[] => s.projects.filter((x) => x.parentId === pid).flatMap((x) => [x.id, ...below(x.id)]);
  const parentOpts = s.projects.filter((x) => !p || (x.id !== p.id && !below(p.id).includes(x.id)));
  const parent = s.projects.find((x) => x.id === cur.parentId);
  const subs = p ? s.projects.filter((x) => x.parentId === p.id) : [];
  const copy = () => { if (!p) return; const nid = s.saveProject({ name: `Copy of ${p.name}`.slice(0, 200), status: "Planning", ownerId: p.ownerId, orgId: p.orgId, budget: p.budget, parentId: p.parentId,
    description: p.description, wiki: p.wiki, woIds: [], milestones: p.milestones.map((m) => ({ id: m.id, text: m.text, ownerId: m.ownerId })) }); onSaved(nid); };
  const subSection = p && (subs.length > 0 || parent) && (
          <section className="card p-4" aria-label="Sub-projects">
            <h2 className="font-semibold mb-2">Sub-projects</h2>
            {parent && <p className="text-[13px] mb-2">Part of <Link className="text-primary" href={`/projects?id=${parent.id}`}>{parent.name}</Link></p>}
            {subs.length === 0 ? <p className="text-ink-3 text-[13px]">None.</p> : (
              <ul className="divide-y divide-line">{subs.map((x) => (
                <li key={x.id} className="py-1.5 flex items-center gap-2 text-[13.5px]"><Link className="text-primary flex-1" href={`/projects?id=${x.id}`}>{x.name}</Link>
                  <span className="num text-[12px] text-ink-3">{x.due ? fmtDate(x.due + "T12:00") : ""}</span><ProjectBadge s={x.status} /></li>))}</ul>)}
          </section>);
  const woSection = p && (
          <section className="card p-4">
            <h2 className="font-semibold mb-2">Work orders</h2>
            {r.wos.length === 0 ? <p className="text-ink-3 text-[13px]">None linked yet.</p> : (
              <ul className="divide-y divide-line">
                {r.wos.map((w) => (
                  <li key={w.id} className="py-2 flex items-center gap-2 text-[13.5px]">
                    <Link href={`/work-orders/view?id=${w.id}`} className="num text-primary font-medium">#{w.id}</Link>
                    <span className="flex-1 min-w-0 truncate text-ink-2">{L.building(w.buildingId)?.name} · {w.customerRequest}</span>
                    <WOStatusBadge s={deriveStatus(w)} size="sm" />
                    {edit && <button className="text-ink-3 hover:text-ink" aria-label={`Unlink #${w.id}`} onClick={() => save({ woIds: p.woIds.filter((x) => x !== w.id) })}><X size={14} /></button>}
                  </li>))}
              </ul>)}
            {edit && (
              <div className="mt-3 space-y-2">
                <input className="field w-full" type="search" aria-label="Find a work order or quote" placeholder="Search by #, building or request" value={query} onChange={e=>{setQuery(e.target.value); setAddWo(""); setLimit(40)}} />
                <div className="flex gap-2">
                <select className="field flex-1 min-w-0" aria-label="Work order to link" value={addWo} onChange={(e) => setAddWo(e.target.value)}>
                  <option value="">Link a work order or quote…</option>
                  {candidates.slice(0,limit).map((w) => <option key={w.id} value={w.id}>#{w.id} {w.kind === "QO" ? "(quote) " : ""}· {L.building(w.buildingId)?.name} · {w.customerRequest?.slice(0, 60)}</option>)}
                </select>
                <button className="btn" disabled={!addWo || !candidates.some(w=>String(w.id)===addWo)} onClick={() => { save({ woIds: [...p.woIds, Number(addWo)] }); setAddWo(""); }}><Plus size={14} />Link</button>
                </div>
                <div className="text-sm text-ink-2" role="status">
                  {Math.min(limit,candidates.length)} of {candidates.length} matches in loaded records
                  {limit<candidates.length && <button className="ml-2 text-primary" onClick={()=>setLimit(limit+100)}>Show more</button>}
                </div>
              </div>)}
          </section>);
  const msSection = p && (
          <section className="card p-4">
            <h2 className="font-semibold mb-2">Milestones</h2>
            <ul className="space-y-1.5">
              {[...p.milestones].sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999")).map((m) => {
                const late = !m.done && m.due && m.due < today();
                return (
                  <li key={m.id} className="flex flex-wrap items-center gap-2 text-[13.5px]">
                    <input type="checkbox" className="size-4" checked={!!m.done} disabled={!edit} aria-label={m.text} onChange={() => save({ milestones: p.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)) })} />
                    <span className={m.done ? "line-through text-ink-3 flex-1 min-w-[8rem]" : "flex-1 min-w-[8rem]"}>{m.text}</span>
                    {edit ? <select className="field !w-auto !h-7 text-[12px]" aria-label={`Status of ${m.text}`} value={m.done ? "Done" : m.status ?? "Not started"}
                      onChange={(e) => { const v = e.target.value as MilestoneStatus; save({ milestones: p.milestones.map((x) => (x.id === m.id ? { ...x, done: v === "Done" || undefined, status: v === "Done" || v === "Not started" ? undefined : v } : x)) }); }}>
                      {MILESTONE_STATUSES.map((st) => <option key={st}>{st}</option>)}</select>
                      : !m.done && m.status ? <span className="text-[12px] px-1.5 rounded bg-sunken">{m.status}</span> : null}
                    {edit ? <select className="field !w-auto !h-7 text-[12px]" aria-label={`Assigned to ${m.text}`} value={m.ownerId ?? ""} onChange={(e) => save({ milestones: p.milestones.map((x) => (x.id === m.id ? { ...x, ownerId: e.target.value ? Number(e.target.value) : undefined } : x)) })}>
                      <option value="">Unassigned</option>{office.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
                      : m.ownerId ? <span className="text-[12px] text-ink-3">{L.person(m.ownerId)?.name}</span> : null}
                    {m.due && <span className="num text-[12px]" style={late ? { color: "var(--warn)" } : { color: "var(--text-3)" }}>{late && <AlertTriangle size={11} className="inline mr-0.5" />}{fmtDate(m.due + "T12:00")}</span>}
                    {edit && <button className="text-ink-3 hover:text-ink" aria-label={`Remove milestone ${m.text}`} onClick={() => save({ milestones: p.milestones.filter((x) => x.id !== m.id).map(x => x.afterId === m.id ? {...x, afterId: undefined} : x) })}><X size={13} /></button>}
                  </li>);
              })}
              {p.milestones.length === 0 && <li className="text-ink-3 text-[13px]">No milestones.</li>}
            </ul>
            {edit && (
              <div className="flex flex-wrap gap-2 mt-3">
                <input className="field flex-1 min-w-48" placeholder="New milestone" aria-label="New milestone" value={ms.text} onChange={(e) => setMs({ ...ms, text: e.target.value })} />
                <input type="date" className="field !w-40 shrink-0" aria-label="Milestone date" value={ms.due} onChange={(e) => setMs({ ...ms, due: e.target.value })} />
                <button className="btn" disabled={!ms.text.trim()} onClick={() => { save({ milestones: [...p.milestones, { id: nextMs, text: ms.text.trim(), due: ms.due || undefined }] }); setMs({ text: "", due: "" }); }}><Plus size={14} />Add</button>
              </div>)}
          </section>);
  const wikiSection = p && (
          <section className="card p-4 lg:col-span-2">
            <div className="flex items-center mb-2"><h2 className="font-semibold flex-1">Project wiki</h2>
              {edit && wiki == null && <button className="btn btn-sm" onClick={() => setWiki(p.wiki)}><Pencil size={13} />Edit page</button>}</div>
            {wiki != null ? (
              <div className="space-y-2">
                <textarea className="field min-h-60 font-mono text-[13px]" aria-label="Wiki page" value={wiki} onChange={(e) => setWiki(e.target.value)} placeholder="Scope, site rules, contacts, decisions, open questions…" />
                <div className="flex gap-2"><button className="btn btn-primary" onClick={() => { save({ wiki: wiki.slice(0, 50000) }); setWiki(null); }}><Check size={14} />Save page</button><button className="btn" onClick={() => setWiki(null)}>Cancel</button></div>
              </div>
            ) : p.wiki.trim() ? <div className="whitespace-pre-wrap text-[14px] leading-relaxed">{p.wiki}</div> : <p className="text-ink-3 text-[13px]">Empty. Keep scope, site rules, contacts and decisions here.</p>}
          </section>);
  if (classic && p && !editing) return <ClassicCard initial={initialView?"operations":"main"} icon={FolderKanban} id={p.id} title={p.name} sub={L.org(p.orgId)?.name} back={{ href: "/projects", label: "Projects" }} sections="Project sections" setLayout={classic}
    badges={<><ProjectBadge s={p.status} />{r.overdue && <span className="text-[12.5px]" style={{ color: "var(--danger)" }}>overdue</span>}</>}
    actions={edit ? <><button className="btn btn-sm" onClick={() => {setD({...cur});setEditing(true)}}><Pencil size={13} />Edit</button>
      <button className="btn btn-sm" onClick={copy}><Copy size={13} />Copy To New</button>
      <button className="btn btn-sm btn-ghost" aria-label="Delete project" onClick={() => { if (confirm(`Delete project "${p.name}"? Its work orders stay.`)) { s.removeProject(p.id); onDeleted(); } }}><Trash2 size={13} /></button></> : undefined}
    tabs={[
      { key: "main", label: "Main", render: () => (
        <div className="space-y-0.5">
          <CRow label="Organization" href={p.orgId ? `/orgs?id=${p.orgId}` : undefined}><RO>{L.org(p.orgId)?.name}</RO></CRow>
          <CRow label="Project Name"><RO>{p.name}</RO></CRow>
          <CRow label="Project Desc"><RO>{p.description}</RO></CRow>
          <CRow label="Parent Project" href={parent ? `/projects?id=${parent.id}` : undefined}><RO>{parent?.name}</RO></CRow>
          <CRow label="Created"><RO>{p.createdAt ? fmtDate(p.createdAt) : ""}</RO></CRow>
          <CRow label="Assigned To"><RO>{L.person(p.ownerId)?.name}</RO></CRow>
          <CRow label="Start Date"><RO>{p.start ? fmtDate(p.start + "T12:00") : ""}</RO></CRow>
          <CRow label="Date Due"><RO>{p.due ? fmtDate(p.due + "T12:00") : ""}</RO></CRow>
          <CRow label="Status">{edit ? <select className="field" aria-label="Project status" value={p.status} onChange={(e) => save({ status: e.target.value as ProjectStatus })}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select> : <RO>{p.status}</RO>}</CRow>
          <CRow label="Work Orders Done"><RO>{r.done} / {r.wos.length}</RO></CRow>
          <CRow label="Hours (actual / quoted)"><RO>{r.hours.toFixed(1)} / {r.quotedHours.toFixed(1)}</RO></CRow>
          <CRow label="Cost to Date"><RO>{money(r.cost)}</RO></CRow>
          <CRow label="Contract Value"><RO>{cur.importedCosts && cur.baseValue==null ? "Unconfirmed" : money(revisedValue(cur,r.value))}</RO></CRow>
          <CRow label="Invoiced"><RO>{money(r.invoiced)}</RO></CRow>
          <CRow label="Budget"><RO>{r.budgetUsed == null ? "no budget" : `${pct(r.budgetUsed)} of ${money(p.budget!)}`}</RO></CRow>
          <CRow label="Updated"><RO>{fmtDate(p.updatedAt)} by {p.updatedBy}</RO></CRow>
        </div>) },
      { key: "operations",label:"Operations",render:()=><ProjectOperations project={p} jobs={r.wos} edit={edit}/> },
      { key: "wos", label: "Work Orders", count: r.wos.length, render: () => woSection },
      { key: "ms", label: "Milestones", count: p.milestones.length, render: () => msSection },
      { key: "subs", label: "Sub-Projects", count: subs.length, render: () => subSection || <p className="text-ink-3 text-[13px]">No sub-projects.</p> },
      { key: "wiki", label: "Wiki", render: () => wikiSection },
      { key: "files", label: "History & Files", render: () => <RecordFiles kind="project" id={p.id} /> },
    ]} />;

  return (
    <div className="space-y-4 project-space">
      <Link href="/projects" className="text-[13px] text-ink-3 hover:text-primary inline-flex items-center gap-1"><ArrowLeft size={13} />All projects</Link>
      {editing ? (
        <section className="card p-4 space-y-3">
          <h1 className="text-lg font-semibold">{p ? "Edit project" : "New project"}</h1>
          {source && <p>Saving links this project to {source.kind === "QO" ? "quote" : "work order"} #{source.id}. The original record stays unchanged.</p>}
          <div className="grid sm:grid-cols-3 gap-3">
            <Field label="Name" className="sm:col-span-2"><input className="field" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} autoFocus /></Field>
            <Field label="Status"><select className="field" value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as ProjectStatus })}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></Field>
            <Field label="Customer"><select className="field" value={d.orgId ?? ""} onChange={(e) => setD({ ...d, orgId: e.target.value ? Number(e.target.value) : undefined })}><option value="">—</option>{linkableOrgs(s.orgs, Number(d.orgId) || undefined).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
            <Field label="Owner"><select className="field" value={d.ownerId ?? ""} onChange={(e) => setD({ ...d, ownerId: e.target.value ? Number(e.target.value) : undefined })}><option value="">—</option>{office.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
            <Field label="Budget ($, cost)"><input className="field num" inputMode="decimal" value={d.budget ?? ""} onChange={(e) => setD({ ...d, budget: e.target.value === "" ? undefined : Math.max(0, Number(e.target.value) || 0) })} /></Field>
            <Field label="Start"><input type="date" className="field" value={d.start ?? ""} onChange={(e) => setD({ ...d, start: e.target.value || undefined })} /></Field>
            <Field label="Due"><input type="date" className="field" value={d.due ?? ""} min={d.start} onChange={(e) => setD({ ...d, due: e.target.value || undefined })} /></Field>
            <Field label="Parent project"><select className="field" value={d.parentId ?? ""} onChange={(e) => setD({ ...d, parentId: e.target.value ? Number(e.target.value) : undefined })}><option value="">—</option>{parentOpts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
            <Field label="Description" className="sm:col-span-3"><textarea className="field min-h-16" maxLength={2000} value={d.description ?? ""} onChange={(e) => setD({ ...d, description: e.target.value || undefined })} /></Field>
            {/* M-583: start the description from a Settings › Document templates "Project description" text. */}
            {projTpls.length > 0 && <Field label="Use template"><select className="field" value="" onChange={(e) => { const t = projTpls.find((x) => x.id === Number(e.target.value)); if (!t) return;
              if (d.description?.trim() && !confirm("Replace the description with the template?")) return;
              const org = s.orgs.find((o) => o.id === d.orgId);
              setD({ ...d, description: mergeFields(t.body, { customer: org?.name, date: fmtDate(ymd(new Date()) + "T12:00"), company: (s.settings.company ?? DEFAULT_COMPANY).name, phone: (s.settings.company ?? DEFAULT_COMPANY).phone }).slice(0, 2000) }); }}>
              <option value="">Pick a template…</option>{projTpls.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>}
          </div>
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={!d.name.trim()} onClick={() => { const nid = s.saveProject({ ...d, name: d.name.trim() }); setEditing(false); onSaved(nid); }}><Check size={14} />Save</button>
            {p && <button className="btn" onClick={() => { setD({ ...p }); setEditing(false); }}>Cancel</button>}
          </div>
        </section>
      ) : p && (
        <section className="card p-4">
          <div className="flex flex-wrap items-start gap-3">
            <FolderKanban className="text-primary mt-1" size={20} />
            <div className="flex-1 min-w-60">
              <h1 className="text-lg font-semibold flex items-center gap-2">{p.name} {!edit && <ProjectBadge s={p.status} />}</h1>
              <div className="text-[13px] text-ink-2">{L.org(p.orgId)?.name ?? "No customer"} · owner {L.person(p.ownerId)?.name ?? "—"} · {p.start ? fmtDate(p.start + "T12:00") : "no start"} → {p.due ? fmtDate(p.due + "T12:00") : "no due date"}
                {r.overdue && <span className="ml-1" style={{ color: "var(--danger)" }}>· overdue</span>}</div>
              {parent && <div className="text-[13px]">Part of <Link className="text-primary" href={`/projects?id=${parent.id}`}>{parent.name}</Link></div>}
              {p.description && <p className="text-[13.5px] mt-1 whitespace-pre-wrap">{p.description}</p>}
              <div className="text-[12px] text-ink-3">{p.createdAt ? `Created ${fmtDate(p.createdAt)} · ` : ""}Updated {fmtDate(p.updatedAt)} by {p.updatedBy}</div>
            </div>
            {edit && <>
              <select className="field !w-auto !h-8 text-[13px]" aria-label="Project status" value={p.status} onChange={(e) => save({ status: e.target.value as ProjectStatus })}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select>
              <button className="btn btn-sm" onClick={() => {setD({...cur});setEditing(true)}}><Pencil size={13} />Edit</button>
              <button className="btn btn-sm" onClick={copy}><Copy size={13} />Copy To New</button>
              <button className="btn btn-sm btn-ghost" aria-label="Delete project" onClick={() => { if (confirm(`Delete project "${p.name}"? Its work orders stay.`)) { s.removeProject(p.id); onDeleted(); } }}><Trash2 size={13} /></button>
            </>}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-7 gap-3 mt-4">
            {[["Work orders done", `${r.done} / ${r.jobs.length}`], ["Hours (actual / quoted)", `${r.hours.toFixed(1)} / ${r.quotedHours.toFixed(1)}`], ["Issued revenue", r.incomplete ? "Partial" : money2(r.invoiced)], ["Cost to date", r.incomplete ? "Partial" : money2(r.cost)],
              ["Contract value", cur.importedCosts && cur.baseValue==null ? "Unconfirmed" : money(revisedValue(cur,r.value))], ["Gross profit", !r.jobs.length&&!r.incomplete?"No jobs":r.profit==null?"Check costs":money(r.profit)], ["Budget used", r.budgetUsed == null ? "no budget" : `${pct(r.budgetUsed)} of ${money(p.budget!)}`]].slice(0, edit ? undefined : 2).map(([k, v]) => (
              <div key={k} className="border-l-2 border-line pl-3"><div className="label">{k}</div><div className="num text-lg font-semibold" style={k === "Budget used" && (r.budgetUsed ?? 0) > 1 ? { color: "var(--danger)" } : undefined}>{v}</div></div>))}
          </div>
        </section>
      )}

      {p && (
        <div className="project-layout">
          <div className="min-w-0 space-y-4"><ProjectOperations key={p.id} project={p} jobs={r.wos} edit={edit} />
          {wikiSection}
          {p && <RecordFiles kind="project" id={p.id} />}
          </div>
          <aside className="min-w-0 space-y-4">
          {woSection}
          {msSection}
          {subSection}</aside>
        </div>
      )}
    </div>
  );
}

export default function Page() { return <Suspense><Projects /></Suspense>; }
