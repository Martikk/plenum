"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRightLeft, BriefcaseBusiness, Plus, Trash2, UserPlus } from "lucide-react";
import { useStore } from "@/lib/store";
import { contractRoles, handoverPlan, linkableOrgs, peopleAtBuilding, ymd } from "@/lib/logic";
import { BUILDING_POSITIONS, ORG_POSITIONS, type Contract, type Person, type Position } from "@/lib/types";
import { Avatar, Field } from "@/components/ui";

const saveContact = (s: ReturnType<typeof useStore.getState>, p: Person) => s.saveRecord("contact", p as unknown as Record<string, unknown>);
const nextId = (list: Position[]) => Math.max(0, ...list.map((x) => x.id)) + 1;

/** Contracts this person is a default party on (GPP Person › Positions › Contract Roles, M-303). Read-only here:
 *  roles are edited on the contract; Hand over moves them to another contact. */
export function ContractRolesPanel({ p }: { p: Person }) {
  const s = useStore();
  const rows = s.contracts.flatMap((c) => contractRoles(c).filter((r) => r.personId === p.id).map((r) => ({ c, r })));
  if (!rows.length) return null;
  return (
    <section className="card overflow-hidden" aria-labelledby="cr-h">
      <div className="px-4 h-11 flex items-center border-b border-line"><h2 id="cr-h" className="font-semibold">Contract roles ({rows.length})</h2></div>
      <table className="tbl"><thead><tr><th>Contract</th><th>Type</th><th>Organization</th><th>Building(s)</th><th>Role</th><th>Status</th></tr></thead>
        <tbody>{rows.map(({ c, r }, i) => (
          <tr key={`${c.id}-${i}`}>
            <td><Link className="num text-primary" href={`/contracts/view?id=${c.id}`}>{c.id}</Link></td>
            <td className="text-ink-2">{c.type}-{c.serviceType}</td>
            <td>{s.orgs.find((o) => o.id === c.orgId)?.name}</td>
            <td>{c.buildingIds.map((id) => s.buildings.find((b) => b.id === id)?.name).filter(Boolean).join(", ")}</td>
            <td>{r.type}{r.pm ? <span className="text-ink-3"> · PM</span> : null}</td>
            <td>{r.active && c.active ? "Active" : "Inactive"}</td>
          </tr>))}</tbody></table>
    </section>
  );
}

/** A contact's positions at organizations and buildings (T-35): add, retire (Inactive) or remove. */
export function PositionsPanel({ p, canEdit }: { p: Person; canEdit: boolean }) {
  const s = useStore();
  const list = p.positions ?? [];
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState<{ at: "org" | "building"; id: string; position: string; title: string }>({ at: "org", id: "", position: "Property Manager", title: "" });
  const save = (positions: Position[]) => saveContact(s, { ...p, positions });
  const where = (x: Position) => x.orgId ? <Link className="text-primary" href={`/orgs?id=${x.orgId}`}>{s.orgs.find((o) => o.id === x.orgId)?.name ?? `Org ${x.orgId}`}</Link>
    : <Link className="text-primary" href={`/buildings?id=${x.buildingId}`}>{s.buildings.find((b) => b.id === x.buildingId)?.name ?? `Building ${x.buildingId}`}</Link>;
  return (
    <section className="card overflow-hidden" aria-labelledby="pos-h">
      <div className="px-4 h-11 flex items-center gap-2 border-b border-line"><BriefcaseBusiness size={15} /><h2 id="pos-h" className="font-semibold">Positions ({list.filter((x) => x.status === "Active").length})</h2>
        {canEdit && <button className="btn btn-sm ml-auto" onClick={() => setAdding(!adding)}><Plus size={13} />Add position</button>}</div>
      {adding && (
        <div className="p-3 border-b border-line grid sm:grid-cols-5 gap-2 items-end">
          <Field label="At"><select className="field" value={f.at} onChange={(e) => setF({ ...f, at: e.target.value as "org" | "building", id: "", position: e.target.value === "org" ? "Property Manager" : "Site Contact" })}><option value="org">Organization</option><option value="building">Building</option></select></Field>
          <Field label={f.at === "org" ? "Organization" : "Building"}><select className="field" value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })}><option value="">Select…</option>
            {f.at === "org" ? linkableOrgs(s.orgs).map((o) => <option key={o.id} value={o.id}>{o.name}</option>) : s.buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
          <Field label="Position"><select className="field" value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })}>{(f.at === "org" ? ORG_POSITIONS : BUILDING_POSITIONS).map((x) => <option key={x}>{x}</option>)}</select></Field>
          <Field label="Title (optional)"><input className="field" maxLength={80} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
          <button className="btn btn-primary" disabled={!f.id} onClick={() => {
            save([...list, { id: nextId(list), ...(f.at === "org" ? { orgId: Number(f.id) } : { buildingId: Number(f.id) }), position: f.position, ...(f.title.trim() ? { title: f.title.trim() } : {}), status: "Active", since: ymd(new Date()) }]);
            setAdding(false); setF({ ...f, id: "", title: "" });
          }}>Add</button>
        </div>
      )}
      {list.length === 0 ? <p className="p-4 text-ink-3">No positions. {p.orgId ? "Primary organization only." : ""}</p> : (
        <table className="tbl"><thead><tr><th>At</th><th>Position</th><th>Title</th><th>Status</th><th>Since</th><th></th></tr></thead>
          <tbody>{list.map((x) => (
            <tr key={x.id} className={x.status === "Inactive" ? "text-ink-3" : ""}>
              <td>{where(x)}</td><td>{x.position}</td><td className="text-ink-2">{x.title ?? "—"}</td>
              <td>{canEdit ? <button className="btn btn-sm" aria-label={`${x.status === "Active" ? "Retire" : "Reactivate"} ${x.position}`} onClick={() => save(list.map((y) => (y.id === x.id ? { ...y, status: y.status === "Active" ? "Inactive" : "Active", until: y.status === "Active" ? ymd(new Date()) : undefined } : y)))}>{x.status}</button> : x.status}</td>
              <td className="num text-ink-2">{x.since ?? "—"}{x.until ? ` → ${x.until}` : ""}</td>
              <td>{canEdit && <button aria-label={`Remove ${x.position}`} className="text-ink-3 hover:text-ink" onClick={() => save(list.filter((y) => y.id !== x.id))}><Trash2 size={13} /></button>}</td>
            </tr>))}</tbody></table>
      )}
    </section>
  );
}

/** Hand everything a contact does to someone else (GPP "Swap", T-35): their active positions and contract roles. */
export function HandoverPanel({ p }: { p: Person }) {
  const s = useStore();
  const [to, setTo] = useState(""); const [done, setDone] = useState<string | null>(null);
  const plan = handoverPlan(p.id, s.people, s.contracts);
  if (!plan.positions.length && !plan.contracts.length) return null;
  const go = () => {
    const target = s.people.find((x) => x.id === Number(to)); if (!target) return;
    const today = ymd(new Date());
    const tList = [...(target.positions ?? [])];
    for (const x of plan.positions as Position[]) tList.push({ ...x, id: nextId(tList), since: today, until: undefined });
    saveContact(s, { ...p, positions: (p.positions ?? []).map((x) => (x.status === "Active" ? { ...x, status: "Inactive", until: today } : x)) });
    saveContact(s, { ...target, positions: tList });
    for (const c of s.contracts.filter((x) => plan.contracts.some((y) => y.id === x.id))) {
      const next: Contract = c.defaultRoles ? { ...c, defaultRoles: c.defaultRoles.map((r) => (r.personId === p.id ? { ...r, personId: target.id } : r)) }
        : { ...c, defaultRolePersonIds: (c.defaultRolePersonIds ?? []).map((id) => (id === p.id ? target.id : id)) };
      s.saveContract(next);
    }
    setDone(`${target.name} now holds ${plan.positions.length} position${plan.positions.length === 1 ? "" : "s"} and ${plan.contracts.length} contract role${plan.contracts.length === 1 ? "" : "s"}.`);
  };
  return (
    <section className="card p-4" aria-labelledby="ho-h">
      <h2 id="ho-h" className="font-semibold inline-flex items-center gap-1.5"><ArrowRightLeft size={15} />Hand over to another contact</h2>
      <p className="text-ink-2 text-[13px] mt-1">Moves {plan.positions.length} active position{plan.positions.length === 1 ? "" : "s"} and {plan.contracts.length} contract role{plan.contracts.length === 1 ? "" : "s"} (e.g. a property manager leaving). {p.name}&apos;s old positions are kept as Inactive.</p>
      <div className="flex flex-wrap gap-2 mt-2 items-end">
        <Field label="Replace with"><select className="field" value={to} onChange={(e) => setTo(e.target.value)}><option value="">Select…</option>
          {s.people.filter((x) => x.kind === "contact" && x.id !== p.id && !x.anonymizedAt).sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <button className="btn btn-primary" disabled={!to} onClick={go}>Hand over</button>
      </div>
      {done && <p role="status" className="mt-2 text-[13px]" style={{ color: "var(--ok)" }}>{done}</p>}
    </section>
  );
}

/** People with a position at a building (GPP building People grid, T-35); the office adds a contact with a position. */
export function BuildingPeople({ buildingId, canEdit }: { buildingId: number; canEdit: boolean }) {
  const s = useStore();
  const at = peopleAtBuilding(s.people, buildingId);
  const [adding, setAdding] = useState(false); const [f, setF] = useState({ personId: "", position: "Site Contact" });
  return (
    <section className="card overflow-hidden" aria-labelledby="bp-h">
      <div className="px-4 h-11 flex items-center gap-2 border-b border-line"><h2 id="bp-h" className="font-semibold">Building contacts ({at.length})</h2>
        {canEdit && <button className="btn btn-sm ml-auto" onClick={() => setAdding(!adding)}><UserPlus size={13} />Add contact</button>}</div>
      {adding && (
        <div className="p-3 border-b border-line flex flex-wrap gap-2 items-end">
          <Field label="Contact"><select className="field" value={f.personId} onChange={(e) => setF({ ...f, personId: e.target.value })}><option value="">Select…</option>
            {s.people.filter((x) => x.kind === "contact" && !x.anonymizedAt).sort((a, b) => a.name.localeCompare(b.name)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="Position"><select className="field" value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })}>{BUILDING_POSITIONS.map((x) => <option key={x}>{x}</option>)}</select></Field>
          <button className="btn btn-primary" disabled={!f.personId} onClick={() => {
            const p = s.people.find((x) => x.id === Number(f.personId)); if (!p) return;
            const list = p.positions ?? [];
            saveContact(s, { ...p, positions: [...list, { id: nextId(list), buildingId, position: f.position, status: "Active", since: ymd(new Date()) }] });
            setAdding(false); setF({ personId: "", position: "Site Contact" });
          }}>Add</button>
        </div>
      )}
      {at.length === 0 ? <p className="p-4 text-ink-3">No site contacts. New work orders take the Property Manager or Site Contact listed here.</p> : (
        <ul className="divide-y divide-line">{at.map(({ p, positions }) => (
          <li key={p.id} className="px-4 py-2 flex items-center gap-3 flex-wrap">
            <Avatar initials={p.initials} /><Link className="font-medium text-primary" href={`/people?id=${p.id}`}>{p.name}</Link>
            <span className="flex gap-1 flex-wrap">{positions.map((x) => <span key={x} className="text-[12px] px-1.5 py-0.5 rounded bg-sunken">{x}</span>)}</span>
            <span className="ml-auto flex gap-3 text-[13px]">{(p.mobile || p.phone) && <a className="inline-flex items-center min-h-11 text-primary" href={`tel:${p.mobile ?? p.phone}`}>{p.mobile ?? p.phone}</a>}{p.email && <a className="inline-flex items-center min-h-11 text-primary" href={`mailto:${p.email}`}>{p.email}</a>}</span>
          </li>))}</ul>
      )}
    </section>
  );
}
