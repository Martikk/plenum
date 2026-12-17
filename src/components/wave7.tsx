"use client";
import { useCan } from "@/lib/perms";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, Hand, History, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { missingSkills, roleSkills } from "@/lib/logic";
import { companyForUnit, logoError, DEFAULT_COMPANY, DEFAULT_REFRIGERANTS, DEFAULT_VOLTAGES, fmtDateTime, parseTypeLines, typeLines, type UnitProfile, GPP_GROUPS, PERMS, ROLE_PERMS, type AccessGroup, type CompanyInfo, type Perm } from "@/lib/logic";
import { apiEnabled, saveAccessGroups, versions, type Version } from "@/lib/api";
import { Field, UrgencyTag } from "@/components/ui";
import { useStaffLabel } from "@/components/wave8";
import type { WorkOrder } from "@/lib/types";

export const useCompany = (): CompanyInfo => useStore((s) => s.settings.company) ?? DEFAULT_COMPANY;
/** The letterhead for a business unit (its own details where set, the company's otherwise) (T-22). */
export const useUnitCompany = (unit?: string): CompanyInfo => {
  const company = useCompany(); const profiles = useStore((s) => s.settings.unitProfiles);
  return companyForUnit(company, profiles, unit);
};

const LINE_KINDS = ["Labour", "Parts", "Per Agreement", "Retainer", "Truck Charge", "Work Noted Above", "Progress", "Holdback", "Less previous billing", "Holdback release"];
const lines = (v: string) => [...new Set(v.split("\n").map((x) => x.trim()).filter(Boolean))];

/** Management: letterhead/terms, business units, GL codes, equipment pick-lists. */
export function CompanySettings() {
  const s = useStore();
  const [c, setC] = useState<CompanyInfo>(s.settings.company ?? DEFAULT_COMPANY);
  const [bu, setBu] = useState((s.settings.businessUnits ?? []).join("\n"));
  const [zn, setZn] = useState((s.settings.zones ?? []).join("\n"));
  const [gl, setGl] = useState<Record<string, string>>(s.settings.glCodes ?? {});
  const [up, setUp] = useState<Record<string, UnitProfile>>(s.settings.unitProfiles ?? {});
  const [types, setTypes] = useState(typeLines(s.settings.equipmentTypes, s.settings.equipmentTypeCodes));
  const [refr, setRefr] = useState((s.settings.refrigerants?.length ? s.settings.refrigerants : DEFAULT_REFRIGERANTS).join("\n"));
  const [mfr, setMfr] = useState((s.settings.manufacturers ?? []).join("\n"));
  const [volt, setVolt] = useState((s.settings.voltages?.length ? s.settings.voltages : DEFAULT_VOLTAGES).join("\n"));
  const [fsz, setFsz] = useState((s.settings.filterSizes ?? []).join("\n")); const [fty, setFty] = useState((s.settings.filterTypes ?? []).join("\n"));
  const [ok, setOk] = useState(false);
  const can = useCan();
  if (!can("settings.edit")) return null;
  const save = () => {
    const units = lines(bu).slice(0, 20);
    const clean = (p: UnitProfile) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, (v ?? "").trim()]).filter(([, v]) => v)) as UnitProfile;
    const unitProfiles = Object.fromEntries(units.map((u) => [u, clean(up[u] ?? {})]).filter(([, p]) => Object.keys(p as UnitProfile).length));
    s.setSettings({ ...s.settings, company: c, businessUnits: units, unitProfiles, zones: lines(zn).slice(0, 30), glCodes: Object.fromEntries(Object.entries(gl).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim().slice(0, 20)])),
      ...(() => { const t = parseTypeLines(types); return { equipmentTypes: t.types.slice(0, 400), equipmentTypeCodes: t.codes }; })(), manufacturers: lines(mfr).slice(0, 200), voltages: lines(volt).map((x) => x.slice(0, 20)).slice(0, 40), filterSizes: lines(fsz).map((x) => x.slice(0, 30)).slice(0, 200), filterTypes: lines(fty).map((x) => x.slice(0, 30)).slice(0, 60), refrigerants: lines(refr).map((x) => x.toUpperCase().slice(0, 20)).slice(0, 60) });
    setOk(true); setTimeout(() => setOk(false), 2000);
  };
  const t = (k: keyof CompanyInfo, label: string, wide = false) => (
    <Field label={label} className={wide ? "sm:col-span-2" : ""}><input className="field" value={c[k] ?? ""} onChange={(e) => setC({ ...c, [k]: e.target.value })} /></Field>
  );
  return (
    <section className="card p-5 space-y-5">
      <div>
        <h2 className="font-semibold mb-1">Company & documents</h2>
        <p className="text-[12.5px] text-ink-3 mb-3">Printed on quotes, invoices, statements and field reports.</p>
        <div className="grid sm:grid-cols-2 gap-3">{t("name", "Company name")}{t("phone", "Phone")}{t("address", "Address", true)}{t("email", "Email")}{t("gstNo", "GST registration")}{t("paymentTerms", "Payment terms", true)}{t("footer", "Footer line", true)}<LogoField label="Company logo" value={c.logo} onChange={(logo) => setC({ ...c, logo })} /></div>
      </div>
      <div className="grid sm:grid-cols-4 gap-4">
        <Field label="Dispatch zones (one per line)" hint="Each building belongs to one; filters dispatch and the map"><textarea className="field min-h-28" value={zn} onChange={(e) => setZn(e.target.value)} placeholder={"Vancouver\nNorth Shore\nRichmond"} /></Field>
        <Field label="Business units (one per line)" hint="Assigned on each contract; filters reports and search"><textarea className="field min-h-28" value={bu} onChange={(e) => setBu(e.target.value)} placeholder={"HVAC Service\nPlumbing\nProjects"} /></Field>
        <Field label="Equipment types" hint="Offered when adding units; add a short code after | (Rooftop Unit | RTU)"><textarea className="field min-h-28" value={types} onChange={(e) => setTypes(e.target.value)} placeholder={"Rooftop Unit | RTU\nBoiler | B\nMake-up Air Unit | MUA"} /></Field>
        <Field label="Refrigerants" hint="The list on each unit"><textarea className="field min-h-28 font-mono" value={refr} onChange={(e) => setRefr(e.target.value)} /></Field>
        <Field label="Manufacturers"><textarea className="field min-h-28" value={mfr} onChange={(e) => setMfr(e.target.value)} placeholder={"Trane\nCarrier\nLochinvar"} /></Field>
        <Field label="Voltages" hint="Suggested on each unit"><textarea className="field min-h-28 font-mono" value={volt} onChange={(e) => setVolt(e.target.value)} /></Field>
        <Field label="Filter sizes" hint="Suggested on each unit, with the price book's"><textarea className="field min-h-28 font-mono" value={fsz} onChange={(e) => setFsz(e.target.value)} placeholder={"20x25x2\n16x20x1"} /></Field>
        <Field label="Filter types"><textarea className="field min-h-28" value={fty} onChange={(e) => setFty(e.target.value)} placeholder={"MERV 8\nMERV 13\nPleated"} /></Field>
      </div>
      {lines(bu).length > 0 && <div>
        <div className="label mb-1">Business unit letterheads &amp; codes</div>
        <p className="text-[12.5px] text-ink-3 mb-2">A contract&apos;s business unit picks the letterhead on its quotes, invoices and field reports. Blank fields use the company details above. The code replaces the unit name in export files.</p>
        <div className="space-y-2">{lines(bu).slice(0, 20).map((u) => {
          const p = up[u] ?? {}; const f = (k: keyof UnitProfile, label: string, wide = false) => (
            <Field label={`${u}: ${label}`} className={wide ? "sm:col-span-2" : ""}><input className="field" value={p[k] ?? ""} placeholder={k === "code" ? "" : (c as unknown as Record<string, string>)[k] ?? ""} onChange={(e) => setUp({ ...up, [u]: { ...p, [k]: e.target.value } })} /></Field>);
          return (
            <details key={u} className="rounded-lg border border-line p-3" open={!!up[u] && Object.values(up[u]).some(Boolean)}>
              <summary className="cursor-pointer font-medium text-[13.5px]">{u}{p.code ? <span className="ml-2 font-mono text-ink-3">{p.code}</span> : null}</summary>
              <div className="grid sm:grid-cols-4 gap-2 mt-2">{f("code", "Export code")}{f("name", "Name on documents")}{f("phone", "Phone")}{f("email", "Email")}{f("address", "Address", true)}{f("gstNo", "GST registration")}<LogoField label={`${u}: Logo`} value={p.logo} onChange={(logo) => setUp({ ...up, [u]: { ...p, logo } })} />{f("paymentTerms", "Payment terms")}</div>
            </details>);
        })}</div>
      </div>}
      <div>
        <div className="label mb-1">GL account per invoice line</div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">{LINE_KINDS.map((k) => <Field key={k} label={k}><input className="field font-mono !py-1" value={gl[k] ?? ""} onChange={(e) => setGl({ ...gl, [k]: e.target.value })} placeholder="4000" /></Field>)}</div>
      </div>
      <div className="flex items-center gap-3"><button className="btn btn-primary" disabled={!c.name.trim()} onClick={save}>Save</button>{ok && <span style={{ color: "var(--ok)" }}>Saved</span>}</div>
    </section>
  );
}

/** Office: hand a role to someone else, keeping its schedule. */
export function HandoffRole({ w, roleId, techOnly }: { w: WorkOrder; roleId: number; techOnly: boolean }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState<number | "">("");
  const label = useStaffLabel();
  if (s.persona === "tech" || !techOnly) return null;
  const r = w.roles.find((x) => x.id === roleId)!;
  const staff = s.people.filter((p) => p.kind === "staff" && p.group !== "Office" && p.id !== r.personId);
  if (!open) return <button className="btn btn-ghost btn-sm" title="Hand off to someone else" onClick={() => setOpen(true)}><ArrowRightLeft size={14} /></button>;
  return (
    <span className="inline-flex gap-1">
      <select className="field !w-auto !py-0.5 !text-[12.5px]" value={to} onChange={(e) => setTo(e.target.value ? Number(e.target.value) : "")} aria-label="Hand off to"><option value="">Hand off to…</option>{staff.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}</select>
      <button className="btn btn-sm" disabled={to === ""} onClick={() => { s.handoffRoles([{ woId: w.id, roleId }], Number(to)); setOpen(false); setTo(""); }}>OK</button>
    </span>
  );
}

/** Person card: move all of someone's open work to a colleague (sick day, leaving). */
export function BulkHandoff({ personId }: { personId: number }) {
  const s = useStore(); const L = useLookups();
  const [to, setTo] = useState<number | "">("");
  const [from, setFrom] = useState(""); const [note, setNote] = useState("");
  const [done, setDone] = useState<number | null>(null);
  const label = useStaffLabel();
  if (s.persona === "tech") return null;
  const items = s.workOrders.filter((w) => !w.closed).flatMap((w) => w.roles.filter((r) => r.personId === personId && !["Complete", "Declined"].includes(r.status) && (!from || !r.start || r.start.slice(0, 10) >= from)).map((r) => ({ woId: w.id, roleId: r.id })));
  if (!items.length && done == null) return null;
  const staff = s.people.filter((p) => p.kind === "staff" && p.group !== "Office" && p.id !== personId);
  return (
    <section className="card p-4">
      <h2 className="font-semibold flex items-center gap-1.5 mb-2"><ArrowRightLeft size={15} />Hand off open work</h2>
      {done != null ? <p className="text-[13px]">Moved {done} assignment{done === 1 ? "" : "s"} to {L.person(Number(to))?.name}. Each now needs a fresh date confirmation.</p> : <>
        <p className="text-[12.5px] text-ink-3 mb-2">Moves {L.person(personId)?.name}&apos;s open assignments to a colleague. Scheduled times stay; the new person is asked to confirm.</p>
        <div className="flex flex-wrap gap-2 items-end">
          <Field label="To"><select className="field" value={to} onChange={(e) => setTo(e.target.value ? Number(e.target.value) : "")}><option value="">Choose…</option>{staff.map((p) => <option key={p.id} value={p.id}>{label(p)}</option>)}</select></Field>
          <Field label="Only from date"><input type="date" className="field" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="Reason"><input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. sick" /></Field>
          <button className="btn btn-primary" disabled={to === "" || !items.length} onClick={() => { if (confirm(`Move ${items.length} assignment(s)?`)) setDone(s.handoffRoles(items, Number(to), note.trim() || undefined)); }}>Move {items.length}</button>
        </div></>}
    </section>
  );
}

/** Tech: posted roles nobody has taken yet. */
export function RolePool() {
  const s = useStore(); const L = useLookups();
  const me = s.people.find((p) => p.id === PERSONAS[s.persona]?.personId);
  if (s.persona !== "tech" || !me) return null;
  const pool = s.workOrders.filter((w) => w.kind === "WO" && !w.closed).flatMap((w) => w.roles.filter((r) => r.status === "Posted" && !r.personId && ["Primary Tech", "Secondary Tech"].includes(r.type)).map((r) => ({ w, r })));
  if (!pool.length) return null;
  return (
    <>
      <h2 className="label uppercase tracking-wide pt-2">Open jobs you can take ({pool.length})</h2>
      {pool.map(({ w, r }) => { const miss = missingSkills(r, me); const fits = !miss.length; return (
        <div key={r.id} className="card p-4">
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0"><div className="font-medium">#{w.id} {L.building(w.buildingId)?.name} <UrgencyTag u={w.urgency} /></div>
              <div className="text-ink-2 text-[13.5px]">{w.customerRequest}</div>
              <div className="text-[12px] text-ink-3 mt-1">{r.type}{roleSkills(r).length ? ` · needs ${roleSkills(r).join(", ")}` : ""}{!fits && r.skillRequired ? ` · you don't have ${miss.join(", ")}` : ""}</div></div>
            <button className="btn btn-primary" disabled={!fits && !!r.skillRequired} onClick={() => s.claimRole(w.id, r.id)}><Hand size={15} />Take it</button>
          </div>
        </div>); })}
    </>
  );
}

const LABEL: Record<string, string> = { customerRequest: "Request", workPerformed: "Work performed", workRecommended: "Recommended", internalInstructions: "Internal instructions", po: "PO", urgency: "Urgency", billType: "Billing", onHold: "On hold", quoteStatus: "Quote status", closed: "Closed", due: "Due", validUntil: "Valid until" };
function diff(a: Record<string, unknown>, b: Record<string, unknown>): string[] {
  const out: string[] = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === "history") continue;
    if (JSON.stringify(a[k]) === JSON.stringify(b[k])) continue;
    if (Array.isArray(a[k]) || Array.isArray(b[k])) { const n1 = (a[k] as unknown[] | undefined)?.length ?? 0, n2 = (b[k] as unknown[] | undefined)?.length ?? 0; out.push(`${k}: ${n1 === n2 ? "edited" : `${n1} → ${n2}`}`); continue; }
    const s = (v: unknown) => (v == null || v === "" ? "—" : String(v).length > 60 ? String(v).slice(0, 60) + "…" : String(v));
    out.push(`${LABEL[k] ?? k}: ${s(a[k])} → ${s(b[k])}`);
  }
  return out;
}

/** Saved versions of a work order, with what changed in each and a management restore. */
export function Versions({ w }: { w: WorkOrder }) {
  const s = useStore();
  const [rows, setRows] = useState<Version[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (open && apiEnabled) versions("work-orders", w.id).then(setRows).catch((e) => setErr(e.message)); }, [open, w.id, w]);
  const canV = useCan(); const mgmt = canV("settings.edit");
  if (!canV("office.records") || !apiEnabled) return null;
  return (
    <div className="border-t border-line">
      <button className="w-full text-left px-4 py-2.5 text-[13px] font-medium inline-flex items-center gap-1.5 hover:bg-sunken" onClick={() => setOpen(!open)}><History size={14} />Saved versions{rows ? ` (${rows.length})` : ""}</button>
      {open && <div className="px-4 pb-3">
        {err && <p style={{ color: "var(--danger)" }}>{err}</p>}
        {rows && !rows.length && <p className="text-ink-3 text-[13px]">No earlier versions yet.</p>}
        <ol className="space-y-2">{rows?.map((v, i) => { const newer = (i === 0 ? w : rows[i - 1].data) as unknown as Record<string, unknown>; const changes = diff(v.data as unknown as Record<string, unknown>, newer); return (
          <li key={v.version} className="text-[13px] rounded-md border border-line p-2">
            <div className="flex items-center gap-2"><span className="num font-medium">v{v.version}</span><span className="text-ink-3">{fmtDateTime(v.at)} · {v.email ?? "system"}</span>
              {mgmt && <button className="btn btn-sm ml-auto" onClick={() => { if (confirm(`Restore version ${v.version}? Current values are kept as a new version.`)) s.updateWO(w.id, { ...(v.data as WorkOrder), id: w.id, history: w.history }); }}><RotateCcw size={13} />Restore</button>}</div>
            <div className="text-ink-2 mt-0.5">Changed after this: {changes.length ? changes.join("; ") : "history only"}</div>
          </li>); })}</ol>
      </div>}
    </div>
  );
}

export { Link };

/** Management: custom access groups. A user in a group gets exactly the group's permissions instead of their role's defaults. */
export function AccessGroups() {
  const s = useStore(); const canG = useCan();
  const [groups, setGroups] = useState<AccessGroup[]>(s.settings.accessGroups ?? []);
  const [name, setName] = useState(""); const [from, setFrom] = useState("dispatcher");
  const [ok, setOk] = useState(false); const [err, setErr] = useState<string | null>(null);
  if (!canG("users.manage")) return null;
  const save = async () => {
    setErr(null);
    try { if (apiEnabled) await saveAccessGroups(groups); else s.setSettings({ ...s.settings, accessGroups: groups }); setOk(true); setTimeout(() => setOk(false), 2000); }
    catch (e) { setErr((e as Error).message); }
  };
  const missingGpp = GPP_GROUPS.filter((m) => m.group && !groups.some((g) => g.name.toLowerCase() === m.group!.name.toLowerCase()));
  const addGpp = () => setGroups([...groups, ...missingGpp.map((m) => ({ id: m.group!.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), name: m.group!.name, perms: [...m.group!.perms], ...(m.group!.ownWorkOnly ? { ownWorkOnly: true } : {}) }))]);
  const dirty = JSON.stringify(groups) !== JSON.stringify(s.settings.accessGroups ?? []);
  const toggle = (gid: string, p: Perm) => setGroups(groups.map((g) => (g.id === gid ? { ...g, perms: g.perms.includes(p) ? g.perms.filter((x) => x !== p) : [...g.perms, p] } : g)));
  const add = () => { const id = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || `group-${groups.length + 1}`; if (groups.some((g) => g.id === id)) return; setGroups([...groups, { id, name: name.trim(), perms: [...(ROLE_PERMS[from] ?? [])] }]); setName(""); };
  const roles = ["dispatcher", "coordinator", "tech", "manager"];
  return (
    <section className="card p-5">
      <h2 className="font-semibold mb-1 flex items-center gap-1.5"><ShieldCheck size={16} />Access groups</h2>
      <p className="text-[12.5px] text-ink-3 mb-3">Built-in roles keep their defaults (left columns, read-only). Create a group, tick what it may do, then assign users to it under Users. Managers and the CEO always keep user and settings administration so the company can&apos;t be locked out.</p>
      <div className="overflow-x-auto">
        <table className="tbl text-[13px]">
          <thead><tr><th>Permission</th>{roles.map((r) => <th key={r} className="text-center text-ink-3 capitalize">{r}</th>)}{groups.map((g) => <th key={g.id} className="text-center">{g.name}<button className="block mx-auto text-[11px] text-ink-3 hover:text-[var(--danger)]" onClick={() => setGroups(groups.filter((x) => x.id !== g.id))}>remove</button></th>)}</tr></thead>
          <tbody>{PERMS.map(([p, label]) => (
            <tr key={p}><td>{label}</td>
              {roles.map((r) => <td key={r} className="text-center text-ink-3">{(ROLE_PERMS[r] ?? []).includes(p) ? "✓" : ""}</td>)}
              {groups.map((g) => <td key={g.id} className="text-center"><input type="checkbox" aria-label={`${g.name}: ${label}`} checked={g.perms.includes(p)} onChange={() => toggle(g.id, p)} /></td>)}
            </tr>))}
            <tr><td>Sees only work orders they are on (contractors; Tech logins)</td>{roles.map((r) => <td key={r} />)}
              {groups.map((g) => <td key={g.id} className="text-center"><input type="checkbox" aria-label={`${g.name}: own work orders only`} checked={!!g.ownWorkOnly} onChange={(e) => setGroups(groups.map((x) => (x.id === g.id ? { ...x, ownWorkOnly: e.target.checked || undefined } : x)))} /></td>)}</tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-end gap-2 mt-3">
        <Field label="New group"><input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Senior dispatcher" /></Field>
        <Field label="Start from"><select className="field" value={from} onChange={(e) => setFrom(e.target.value)}>{roles.map((r) => <option key={r} value={r}>{r}</option>)}</select></Field>
        <button className="btn" disabled={!name.trim()} onClick={add}><Plus size={14} />Add group</button>
        <div className="flex-1" />
        {dirty && <button className="btn" onClick={() => setGroups(s.settings.accessGroups ?? [])}>Discard</button>}
        <button className="btn btn-primary" disabled={!dirty} onClick={save}>Save groups</button>
        {ok && <span role="status" style={{ color: "var(--ok)" }}>Saved</span>}
      </div>
      {err && <p role="alert" className="text-[13px] mt-2" style={{ color: "var(--danger)" }}>{err}</p>}
      <details className="mt-4">
        <summary className="cursor-pointer font-medium text-[13.5px]">GamePlanPro security groups → Plenum</summary>
        <div className="overflow-x-auto mt-2"><table className="tbl text-[12.5px]" aria-label="GamePlanPro group mapping">
          <thead><tr><th>GPP group</th><th>Plenum role</th><th>Access group</th><th>Notes</th></tr></thead>
          <tbody>{GPP_GROUPS.map((m) => <tr key={m.gpp}><td className="font-medium">{m.gpp}</td><td className="capitalize">{m.role}</td><td>{m.group ? `${m.group.name}${m.group.ownWorkOnly ? " (own work only)" : ""}` : <span className="text-ink-3">role defaults</span>}</td><td className="text-ink-2">{m.note}</td></tr>)}</tbody>
        </table></div>
        {missingGpp.length > 0 && <button className="btn btn-sm mt-2" onClick={addGpp}><Plus size={13} />Add the {missingGpp.length} GPP groups</button>}
      </details>
    </section>
  );
}

/** Upload a PNG/JPEG letterhead logo (≤ 100 KB), stored as a data URL in Settings (M-652). */
function LogoField({ label, value, onChange }: { label: string; value?: string; onChange: (v?: string) => void }) {
  const [err, setErr] = useState("");
  const pick = (f?: File) => {
    setErr(""); if (!f) return;
    if (!/^image\/(png|jpeg)$/.test(f.type)) return setErr("PNG or JPEG only");
    const r = new FileReader(); r.onload = () => { const v = String(r.result); const e = logoError(v); if (e) setErr(e); else onChange(v); }; r.readAsDataURL(f);
  };
  return (
    <Field label={label} className="sm:col-span-2">
      <div className="flex flex-wrap items-center gap-3 min-w-0">
        {value ? <img src={value} alt={label} className="h-10 max-w-40 object-contain border border-line rounded bg-white p-0.5" /> : <span className="text-[12.5px] text-ink-3">None — the company logo is used</span>}
        <input type="file" accept="image/png,image/jpeg" aria-label={`${label} file`} className="text-[12.5px] max-w-full min-w-0" onChange={(e) => pick(e.target.files?.[0])} />
        {value && <button type="button" className="btn btn-sm" onClick={() => onChange(undefined)}>Remove</button>}
      </div>
      {err && <p role="alert" className="text-[12.5px] mt-1" style={{ color: "var(--danger)" }}>{err}</p>}
    </Field>
  );
}
