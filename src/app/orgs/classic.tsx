"use client";
import { EntityWatchButton } from "@/components/wave6";
import { AlsoCategories } from "@/components/org-fields";
import { orgCategories } from "@/lib/logic";
/* Organizations in the Classic (GamePlanPro) layout: search screen and organization card. */
import { linkableOrgs } from "@/lib/logic";
import Link from "next/link";
import { useState } from "react";
import { Building, Check, FileText, Plus } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { whenSaved } from "@/lib/api";
import { useCan } from "@/lib/perms";
import { fmtDate, invoiceSubtotal, money } from "@/lib/logic";
import type { Org, Project } from "@/lib/types";
import { Empty } from "@/components/ui";
import { EmailAboutButton } from "@/components/email";
import { MergeInto } from "@/components/admin-tools";
import { ClassicCard, ClassicSearch, CRow, CTable, RO, type Layout } from "@/components/classic";
import { ContractGrid, InvGrid, PeopleGrid, WoGrid } from "@/components/classic-records";

export const ORG_CATEGORIES = ["Customer", "Property Management Company", "Strata Unit", "Owner", "Educational Institution", "Corporation", "Contractor", "Subtrade", "Supplier", "Business Unit", "Other"];

/** All organizations under `id` (itself included), for roll-ups. */
function family(orgs: Org[], id: number) {
  const ids = new Set([id]); let grew = true;
  while (grew) { grew = false; for (const x of orgs) if (x.parentId && ids.has(x.parentId) && !ids.has(x.id)) { ids.add(x.id); grew = true; } }
  return ids;
}

export function ClassicOrgSearch({ setLayout }: { setLayout: (l: Layout) => void }) {
  const s = useStore(); const can = useCan();
  const [add, setAdd] = useState(false); const [n, setN] = useState({ name: "", category: "Customer" });
  const parent = (o: Org) => s.orgs.find((p) => p.id === o.parentId)?.name;
  // M-256: the chain of parents, top first ("Holdings › Strata Corp")
  const lineage = (o: Org) => { const out: string[] = []; let p = s.orgs.find((x) => x.id === o.parentId); for (let i = 0; p && i < 20; i++) { out.unshift(p.name); p = s.orgs.find((x) => x.id === p!.parentId); } return out.join(" › "); };
  return <ClassicSearch title="Organizations" setLayout={setLayout} rows={[...s.orgs].sort((a, b) => b.id - a.id)} match={{ Type: (o, v) => orgCategories(o).includes(v) }} rowKey={(o) => o.id} href={(o) => `/orgs?id=${o.id}`}
    actions={can("office.records") && <button className="btn btn-sm btn-primary" aria-expanded={add} onClick={() => setAdd(!add)}><Plus size={14} />New organization</button>}
    extra={add && <div className="border border-line rounded-md p-3 my-3 max-w-[460px] space-y-0.5" role="group" aria-label="New organization">
      <CRow label="Org Name"><input aria-label="New org name" className="field" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /></CRow>
      <CRow label="Category"><select aria-label="New org category" className="field" value={n.category} onChange={(e) => setN({ ...n, category: e.target.value })}>{ORG_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></CRow>
      <CRow label=""><button type="button" className="btn btn-primary" disabled={!n.name.trim()} onClick={() => { const id = s.saveRecord("org", { name: n.name.trim(), category: n.category }); whenSaved(() => { window.location.href = `/orgs?id=${id}`; }); }}><Check size={14} />Save</button></CRow>
    </div>}
    fields={[
      { label: "Org ID", kind: "text", get: (o) => String(o.id) },
      { label: "Org Name", kind: "text", get: (o) => o.name },
      { label: "Accounting Code", kind: "text", get: (o) => o.accountCode },
      { label: "Parent Org", kind: "text", get: parent },
      { label: "Type", kind: "select", get: (o) => orgCategories(o).join(" · "), options: ORG_CATEGORIES },
      { label: "Phone / Email", kind: "text", get: (o) => `${o.phone ?? ""} ${o.email ?? ""}` },
    ]}
    cols={[
      { h: "ID", c: (o) => <Link className="num text-primary font-medium" href={`/orgs?id=${o.id}`}>{o.id}</Link> },
      { h: "Organization", c: (o) => o.name },
      { h: "Type", c: (o) => o.category },
      { h: "Account Code", c: (o) => <span className="font-mono text-[12.5px]">{o.accountCode}</span> },
      { h: "Short Name", c: (o) => o.shortName },
      { h: "Parent", c: parent },
      { h: "Lineage", c: lineage },
      { h: "Created", c: (o) => <span className="num">{o.createdAt ? fmtDate(o.createdAt) : ""}</span> },
      { h: "Address", c: (o) => o.address },
      { h: "Buildings", right: true, c: (o) => s.buildings.filter((b) => b.orgId === o.id).length },
      { h: "Open WOs", right: true, c: (o) => s.workOrders.filter((w) => w.orgId === o.id && w.kind === "WO" && !w.closed).length },
    ]} />;
}

export function ClassicOrgCard({ id, setLayout }: { id: number; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups(); const can = useCan();
  const o = L.org(id);
  if (!o) return <Empty>Organization not found. <Link className="text-primary" href="/orgs">All organizations</Link></Empty>;
  const ids = family(s.orgs, id);
  const subs = s.orgs.filter((x) => x.parentId === id);
  const people = s.people.filter((p) => p.orgId === id);
  const buildings = s.buildings.filter((b) => ids.has(b.orgId));
  const contracts = s.contracts.filter((c) => ids.has(c.orgId));
  const wos = s.workOrders.filter((w) => ids.has(w.orgId));
  const invs = s.invoices.filter((i) => wos.some((w) => w.id === i.woId));
  const projects = s.projects.filter((p) => p.orgId != null && ids.has(p.orgId));
  const outstanding = invs.filter((i) => i.status === "Sent" && !i.paidByCard).reduce((a, i) => a + invoiceSubtotal(i), 0);
  return <ClassicCard icon={Building} id={o.id} title={o.name} sub={o.category} back={{ href: "/orgs", label: "Organizations" }} sections="Organization sections" setLayout={setLayout}
    badges={outstanding > 0 ? <span className="text-[12.5px] text-ink-2">Outstanding <span className="num font-medium">{money(outstanding)}</span></span> : undefined}
    actions={<><Link className="btn btn-sm" href={`/print?doc=statement&org=${id}`}><FileText size={14} />Statement</Link>
      <Link className="btn btn-sm" href={`/print?doc=equiplist&org=${id}`}><FileText size={14} />Equipment list</Link>
      <EmailAboutButton about={{ type: "org", id: o.id }} />
      {can("office.records") && <Link href={`/people?new=1&org=${id}`} className="btn btn-sm"><Plus size={13} />Add contact</Link>}</>}
    tabs={[
      { key: "main", label: "Main", render: () => <OrgMain key={JSON.stringify(o)} o={o} ids={ids} /> },
      { key: "people", label: "People", count: people.length, render: () => <PeopleGrid rows={people} label="People in this organization" /> },
      { key: "subs", label: "Sub-Orgs", count: subs.length, render: () => <CTable label="Sub-organizations" empty="No sub-organizations." rows={subs} cols={[
        { h: "ID", c: (x) => <Link className="num text-primary font-medium" href={`/orgs?id=${x.id}`}>{x.id}</Link> }, { h: "Organization", c: (x) => x.name }, { h: "Type", c: (x) => x.category }, { h: "Account Code", c: (x) => x.accountCode }]} /> },
      { key: "contracts", label: "Contracts", count: contracts.length, render: () => <ContractGrid rows={contracts} label="Contracts" /> },
      { key: "buildings", label: "Buildings", count: buildings.length, render: () => <CTable label="Buildings" empty="No buildings." rows={buildings} cols={[
        { h: "ID", c: (b) => <Link className="num text-primary font-medium" href={`/buildings?id=${b.id}`}>{b.id}</Link> }, { h: "Bldg Name", c: (b) => b.name }, { h: "Street", c: (b) => b.address }, { h: "City", c: (b) => b.city }, { h: "Zone", c: (b) => b.zone }]} /> },
      { key: "wos", label: "Work Orders", count: wos.length, render: () => <WoGrid rows={wos} label="Work orders and quotes" empty="No work orders." /> },
      { key: "projects", label: "Projects", count: projects.length, render: () => <OrgProjects orgId={id} rows={projects} /> },
      { key: "invoices", label: "Invoices", count: invs.length, render: () => <InvGrid rows={invs} label="Invoices" /> },
    ]} />;
}

function OrgMain({ o, ids }: { o: Org; ids: Set<number> }) {
  const s = useStore(); const can = useCan(); const office = can("office.records");
  const [f, setF] = useState(o);
  const dirty = JSON.stringify(f) !== JSON.stringify(o);
  const txt = (k: "name" | "shortName" | "accountCode" | "phone" | "email" | "address", label: string, wide?: boolean) => (
    <CRow label={label} wide={wide}>{office ? <input aria-label={label} className={k === "accountCode" ? "field font-mono" : "field"} type={k === "email" ? "email" : "text"} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: k === "name" ? e.target.value : e.target.value || undefined })} /> : <RO>{o[k]}</RO>}</CRow>);
  return (
    <div className="space-y-0.5">
      {txt("name", "Org Name")}
      {txt("shortName", "Org Name Short")}
      <CRow label="Parent Org" href={o.parentId ? `/orgs?id=${o.parentId}` : undefined}>{office
        ? <select aria-label="Parent Org" className="field" value={f.parentId ?? ""} onChange={(e) => setF({ ...f, parentId: e.target.value ? Number(e.target.value) : undefined })}><option value="">— none —</option>{linkableOrgs(s.orgs, Number(f.parentId) || undefined).filter((x) => !ids.has(x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        : <RO>{s.orgs.find((x) => x.id === o.parentId)?.name}</RO>}</CRow>
      <CRow label="Category">{office
        ? <select aria-label="Category" className="field" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value, categories: f.categories?.filter((x) => x !== e.target.value) })}>{[...new Set([f.category, ...ORG_CATEGORIES])].map((c) => <option key={c}>{c}</option>)}</select>
        : <RO>{o.category}</RO>}</CRow>
      <CRow label="Also">{office ? <AlsoCategories main={f.category} value={f.categories} all={ORG_CATEGORIES} onChange={(v) => setF({ ...f, categories: v })} /> : <RO>{(o.categories ?? []).join(", ")}</RO>}</CRow>
      {txt("accountCode", "Accounting Code")}
      {txt("phone", "Phone")}
      {txt("email", "General Email")}
      {txt("address", "Mailing Address", true)}
      {office && <CRow label=""><div className="flex gap-2">
        <button className="btn btn-primary flex-1 justify-center" disabled={!dirty || !f.name.trim()} onClick={() => s.saveRecord("org", f as unknown as Record<string, unknown>)}><Check size={14} />Save</button>
        {dirty && <button className="btn" onClick={() => setF(o)}>Undo</button>}</div></CRow>}
      {office && <div className="pt-3 flex flex-wrap items-start gap-2"><EntityWatchButton kind="org" id={o.id} watchers={o.watchers} /><MergeInto kind="org" keepId={o.id} /></div>}
    </div>);
}

/** Org card › Projects grid with an inline "new project" row (GPP M-279). */
function OrgProjects({ orgId, rows }: { orgId: number; rows: Project[] }) {
  const s = useStore(); const can = useCan(); const [name, setName] = useState("");
  const add = () => { const n = name.trim(); if (!n) return; const pid = s.saveProject({ name: n.slice(0, 200), status: "Planning", orgId, woIds: [], milestones: [], wiki: "" }); setName(""); whenSaved(() => { window.location.href = `/projects?id=${pid}`; }); };
  return <>
    <CTable label="Projects" empty="No projects." rows={[...rows].sort((a, b) => b.id - a.id)} cols={[
      { h: "ID", c: (p) => <Link className="num text-primary font-medium" href={`/projects?id=${p.id}`}>{p.id}</Link> }, { h: "Project", c: (p) => p.name },
      { h: "Description", c: (p) => <span className="line-clamp-2">{p.description}</span> }, { h: "Status", c: (p) => p.status },
      { h: "Created", c: (p) => (p.createdAt ? fmtDate(p.createdAt) : "") }, { h: "Due Date", c: (p) => (p.due ? fmtDate(p.due + "T12:00") : "") }]} />
    {can("office.records") && <form className="mt-2 flex gap-2 max-w-lg" aria-label="New project for this organization" onSubmit={(e) => { e.preventDefault(); add(); }}>
      <input className="field flex-1" aria-label="New project name" placeholder="New project name" value={name} onChange={(e) => setName(e.target.value)} />
      <button className="btn btn-sm" disabled={!name.trim()}><Plus size={13} />Add project</button></form>}
  </>;
}
