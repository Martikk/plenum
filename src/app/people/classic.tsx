"use client";
/* People in the Classic (GamePlanPro) layout: search screen and person card. New contacts keep the modern form. */
import {ContactVideo} from "@/components/contact-video";
import { linkableOrgs } from "@/lib/logic";
import { BuildingLink } from "@/components/building-ui";
import { MergeInto } from "@/components/admin-tools";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Plus, UserRound } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { fmtDate, fmtDateTime } from "@/lib/logic";
import type { Person } from "@/lib/types";
import { Empty, RoleStatusBadge } from "@/components/ui";
import { EmailAboutButton } from "@/components/email";
import { PrivacyPanel } from "@/components/privacy";
import { BulkHandoff } from "@/components/wave7";
import { RecordFiles } from "@/components/record-files";
import { HoursSummary } from "@/components/hours-summary";
import { Tasks } from "@/components/tasks";
import { useCan, hasPerm } from "@/lib/perms";
import { apiEnabled, users, type UserRow } from "@/lib/api";
import { ClassicCard, ClassicSearch, CRow, CTable, RO, type Layout } from "@/components/classic";

const category = (p: Person) => (p.kind === "staff" ? `Employee - ${p.group === "Office" ? "Office" : "Technician"}` : "Customer");

export function ClassicPeopleSearch({ setLayout }: { setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups();
  const org = (p: Person) => (p.kind === "staff" ? "Staff" : L.org(p.orgId)?.name);
  return <ClassicSearch title="People" setLayout={setLayout} rows={[...s.people].sort((a, b) => b.id - a.id)} rowKey={(p) => p.id} href={(p) => `/people?id=${p.id}`}
    actions={hasPerm(s, "office.records") && <Link href="/people?new=1" className="btn btn-sm btn-primary"><Plus size={14} />New contact</Link>}
    fields={[
      { label: "Person ID", kind: "text", get: (p) => String(p.id) },
      { label: "Person Name", kind: "text", get: (p) => p.name },
      { label: "Category", kind: "select", get: category },
      { label: "Organization", kind: "text", get: org },
      { label: "Email", kind: "text", get: (p) => p.email },
      { label: "Phone", kind: "text", get: (p) => p.phone },
    ]}
    cols={[
      { h: "ID", c: (p) => <Link className="num text-primary font-medium" href={`/people?id=${p.id}`}>{p.id}</Link> },
      { h: "Person", c: (p) => p.name },
      { h: "Title", c: (p) => p.title },
      { h: "Email", c: (p) => p.email },
      { h: "Phone", c: (p) => <span className="num">{p.phone}</span> },
      { h: "Organization(s)", c: org },
      { h: "Building(s)", c: (p) => [...new Set((p.positions ?? []).filter((x) => x.buildingId != null && x.status === "Active").map((x) => s.buildings.find((b) => b.id === x.buildingId)?.name).filter(Boolean))].join(", ") },
      { h: "Address", c: (p) => (p.mail ? [p.mail.street1, p.mail.city].filter(Boolean).join(", ") : "") },
      { h: "Created", c: (p) => <span className="num">{p.createdAt ? fmtDate(p.createdAt) : ""}</span> },
      { h: "WOs", right: true, c: (p) => s.workOrders.filter((w) => w.kind === "WO" && w.roles.some((r) => r.personId === p.id)).length },
      { h: "Quotes", right: true, c: (p) => s.workOrders.filter((w) => w.kind === "QO" && w.roles.some((r) => r.personId === p.id)).length },
    ]} />;
}

export function ClassicPersonCard({ id, setLayout }: { id: number; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups(); const can = useCan();
  const p = L.person(id);
  if (!p) return <Empty>Person not found. <Link className="text-primary" href="/people">People</Link></Empty>;
  const roles = s.workOrders.flatMap((w) => w.roles.filter((r) => r.personId === p.id).map((r) => ({ w, r }))).sort((a, b) => b.w.id - a.w.id);
  const active = roles.filter(({ w, r }) => !w.closed && r.status !== "Complete" && r.status !== "Declined");
  const past = roles.filter((x) => !active.includes(x));
  const grid = (rows: typeof roles, label: string) => <CTable label={label} empty="None." rows={rows} cols={[
    { h: "WO", c: ({ w }) => <Link className="num text-primary font-medium" href={`/work-orders/view?id=${w.id}`}>{w.id}</Link> },
    { h: "Building", c: ({ w }) => <BuildingLink id={w.buildingId} /> },
    { h: "Role", c: ({ r }) => r.type },
    { h: "Scheduled", c: ({ r }) => <span className="num">{r.start ? fmtDateTime(r.start) : ""}</span> },
    { h: "Status", c: ({ r }) => <RoleStatusBadge s={r.status} size="sm" /> },
  ]} />;
  return <ClassicCard icon={UserRound} id={p.id} title={p.name} sub={[p.title, p.kind === "staff" ? p.group : L.org(p.orgId)?.name].filter(Boolean).join(" · ")} back={{ href: "/people", label: "People" }} sections="Person sections" setLayout={setLayout}
    actions={!p.anonymizedAt ? <><ContactVideo email={p.email}/>{p.kind==="contact"&&p.email&&<EmailAboutButton about={{type:"person",id:p.id}}/>}</> : undefined}
    tabs={[
      { key: "main", label: "Main", render: () => <PersonMain key={JSON.stringify(p)} p={p} /> },
      { key: "active", label: "Active Assignments", count: active.length, render: () => <>{grid(active, "Active assignments")}{p.kind === "staff" && <div className="mt-4"><BulkHandoff personId={p.id} /></div>}{!p.anonymizedAt && <div className="mt-4"><MergeInto kind="person" keepId={p.id} /></div>}</> },
      { key: "past", label: "Past Assignments", count: past.length, render: () => grid(past, "Past assignments") },
      // M-246 / M-306: the person's time summary and reminder notes (tasks assigned to them), for the office.
      ...(p.kind === "staff" && hasPerm(s, "office.records") ? [{ key: "time", label: "Time Summary", render: () => <HoursSummary personId={p.id} title={`Time summary · ${p.name}`} id="person-hours" note="From this person's time entries on the work orders loaded here. Payroll uses the approved timesheet." /> },
        { key: "reminders", label: "Reminder Notes", count: s.tasks.filter((t) => t.assigneeId === p.id && !t.done).length, render: () => <Tasks forPerson={p.id} title={`Reminders & tasks · ${p.name}`} /> }] : []),
      { key: "privacy", label: "Personal Information", render: () => <PrivacyPanel p={p} /> },
      // M-292/M-311: dated notes, files (signed forms, certificates) and the change history, for the office.
      ...(hasPerm(s, "office.records") && !p.anonymizedAt ? [{ key: "files", label: "History & Files", render: () => <RecordFiles kind="person" id={p.id} title="Person files & notes" /> }] : []),
      // M-292: System Access — the sign-in accounts linked to this person (management).
      ...(can("users.manage") ? [{ key: "access", label: "System Access", render: () => <SystemAccess personId={p.id} /> }] : []),
    ]} />;
}

function PersonMain({ p }: { p: Person }) {
  const s = useStore(); const L = useLookups();
  const canEdit = hasPerm(s, "office.records") && p.kind === "contact" && !p.anonymizedAt;
  const [f, setF] = useState(p);
  const dirty = JSON.stringify(f) !== JSON.stringify(p);
  const txt = (k: "name" | "title" | "email" | "phone", label: string) => (
    <CRow label={label}>{canEdit ? <input aria-label={label} className="field" type={k === "email" ? "email" : "text"} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: k === "name" ? e.target.value : e.target.value || undefined })} />
      : <RO>{k === "email" && p.email ? <a className="text-primary" href={`mailto:${p.email}`}>{p.email}</a> : k === "phone" && p.phone ? <a href={`tel:${p.phone}`}>{p.phone}</a> : p[k]}</RO>}</CRow>);
  return (
    <div className="space-y-0.5">
      {txt("name", "Name")}
      <CRow label="Initials"><RO>{p.initials}</RO></CRow>
      <CRow label="Category"><RO>{category(p)}</RO></CRow>
      {txt("title", "Title")}
      <CRow label="Organization" href={p.orgId ? `/orgs?id=${p.orgId}` : undefined}>{canEdit
        ? <select aria-label="Organization" className="field" value={f.orgId ?? ""} onChange={(e) => setF({ ...f, orgId: e.target.value ? Number(e.target.value) : undefined })}><option value="">— none —</option>{linkableOrgs(s.orgs, Number(f.orgId) || undefined).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        : <RO>{p.kind === "staff" ? "Staff" : L.org(p.orgId)?.name}</RO>}</CRow>
      {txt("phone", "Phone")}
      {txt("email", "Email")}
      {p.kind === "staff" && <CRow label="Skills" wide><RO>{p.skills?.join(", ")}</RO></CRow>}
      <CRow label="Notes" wide>{canEdit ? <textarea aria-label="Notes" className="field min-h-24" value={f.notes ?? ""} onChange={(e) => setF({ ...f, notes: e.target.value || undefined })} /> : <RO>{p.notes}</RO>}</CRow>
      {canEdit && <CRow label=""><div className="flex gap-2">
        <button className="btn btn-primary flex-1 justify-center" disabled={!dirty || f.name.trim().length < 2} onClick={() => s.saveRecord("contact", { ...f, initials: f.name.split(/\s+/).map((x) => x[0]?.toUpperCase() ?? "").join("").slice(0, 2) || "?" } as unknown as Record<string, unknown>)}><Check size={14} />Save</button>
        {dirty && <button className="btn" onClick={() => setF(p)}>Undo</button>}</div></CRow>}
    </div>);
}

/** M-292: the person's sign-in accounts — email, access, two-step, last sign-in. Changes are made under Admin › Users. */
function SystemAccess({ personId }: { personId: number }) {
  const [rows, setRows] = useState<UserRow[] | null>(null); const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (apiEnabled) users.list().then((r) => setRows(r.filter((u) => u.person_id === personId))).catch((e) => setErr((e as Error).message)); }, [personId]);
  if (!apiEnabled) return <p className="text-ink-3 text-[13.5px]">Sign-in accounts need the API backend.</p>;
  if (err) return <p role="alert" className="text-[13.5px]" style={{ color: "var(--danger)" }}>{err}</p>;
  if (!rows) return <p className="text-ink-3 text-[13.5px]">Loading…</p>;
  return <div className="space-y-2">
    <CTable label="Sign-in accounts" empty="No sign-in account. Add one under Admin › Users." rows={rows} cols={[
      { h: "Email", c: (u) => u.email },
      { h: "Role", c: (u) => u.role },
      { h: "Access group", c: (u) => u.group_id ?? "Default for role" },
      { h: "Status", c: (u) => (u.disabled ? "Disabled" : u.must_change ? "Must change password" : "Active") },
      { h: "Two-step", c: (u) => (u.totp_enabled ? "On" : "Off") },
      { h: "Last sign-in", c: (u) => <span className="num">{u.last_login ? fmtDateTime(u.last_login) : "Never"}</span> },
    ]} />
    <Link className="text-primary text-[13.5px]" href="/admin">Manage in Admin › Users</Link>
  </div>;
}
