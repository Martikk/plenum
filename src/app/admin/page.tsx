"use client";
import { linkableOrgs } from "@/lib/logic";
import { useEffect, useState } from "react";
import { AlertTriangle, Ban, Check, Copy, FlaskConical, KeyRound, LogOut, Rocket, ShieldCheck, Trash2, UserPlus, Users as UsersIcon } from "lucide-react";
import { useStore, PERSONAS } from "@/lib/store";
import { admin, apiEnabled, devices, users, type AdminStatus, type Role, type TestCopyInfo, type UserRow } from "@/lib/api";
import { useCan } from "@/lib/perms";
import { fmtDateTime } from "@/lib/logic";
import { Empty, Field, PageHeader } from "@/components/ui";
import { Subscription } from "@/components/tenancy";
import { ErrorsPanel } from "@/components/monitor-ui";
import { SKILLS, type Person, type Skill } from "@/lib/types";

const ROLE_LABEL: Record<string, string> = { ...Object.fromEntries(Object.entries(PERSONAS).map(([k, v]) => [k, v.label])), customer: "Customer (portal)" };
const STAFF_ROLES: Role[] = ["dispatcher", "coordinator", "tech", "manager", "ceo"];
/** Readable temporary password: 3 words-ish + digits, ≥ 12 chars, no ambiguous characters. */
function tempPassword() {
  const a = "abcdefghjkmnpqrstuvwxyz", A = "ABCDEFGHJKMNPQRSTUVWXYZ", d = "23456789";
  const r = (set: string, n: number) => Array.from(crypto.getRandomValues(new Uint32Array(n)), (x) => set[x % set.length]).join("");
  return `${r(A, 1)}${r(a, 5)}-${r(d, 4)}-${r(a, 4)}`;
}

export default function AdminPage() {
  const can = useCan();
  if (!apiEnabled) return <Empty>User administration works with the live server. In the local demo, switch persona from the top-right menu.</Empty>;
  if (!can("users.manage")) return <Empty>You don&apos;t have permission to manage users.</Empty>;
  return (
    <div className="space-y-5 max-w-5xl">
      <PageHeader title="Admin" sub="People, logins and going live. Access groups and company settings are under Settings." />
      <Subscription />
      <SecurityPolicy />
      <GoLive />
      {can("settings.edit") && <ReadOnlyMode />}
      {can("settings.edit") && <TestCopy />}
      <Staff />
      <Logins />
      {can("audit.view") && <ErrorsPanel />}
    </div>
  );
}

function Shown({ email, pw, onClose }: { email: string; pw: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border p-3 text-[13.5px]" style={{ borderColor: "var(--primary)", background: "var(--primary-soft)" }} role="status">
      <div className="font-medium">Temporary password for {email}</div>
      <div className="flex items-center gap-2 mt-1"><code className="font-mono text-[15px] px-2 py-0.5 rounded bg-surface">{pw}</code>
        <button className="btn btn-sm" onClick={() => { navigator.clipboard?.writeText(pw).then(() => setCopied(true)).catch(() => {}); }}><Copy size={13} />{copied ? "Copied" : "Copy"}</button>
        <button className="btn btn-sm ml-auto" onClick={onClose}>Done</button></div>
      <p className="text-[12px] text-ink-2 mt-1">Shown once. Give it to the person directly (not by email). They must choose their own password at first sign-in.</p>
    </div>
  );
}

function Logins() {
  const s = useStore();
  const [rows, setRows] = useState<UserRow[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [shown, setShown] = useState<{ email: string; pw: string } | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [f, setF] = useState({ email: "", personId: 0, role: "tech" as Role, orgId: 0 });
  const load = () => users.list().then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const run = (p: Promise<unknown>) => p.then(() => { setErr(null); load(); }).catch((e) => setErr(e.message));
  const isCustomer = f.role === "customer";
  const people = s.people.filter((p) => p.kind === (isCustomer ? "contact" : "staff") && !rows.some((u) => u.person_id === p.id));
  const create = () => { const pw = tempPassword(); run(users.create({ email: f.email.trim(), password: pw, personId: f.personId, role: f.role, orgId: isCustomer ? f.orgId : undefined }).then(() => { setShown({ email: f.email.trim(), pw }); setF({ email: "", personId: 0, role: "tech", orgId: 0 }); })); };
  const reset = (u: UserRow) => { if (!confirm(`Give ${u.email} a new temporary password? Their current password stops working.`)) return; const pw = tempPassword(); run(users.update(u.id, { password: pw }).then(() => setShown({ email: u.email, pw }))); };
  return (
    <section className="card p-5">
      <h2 className="font-semibold mb-1 flex items-center gap-1.5"><KeyRound size={16} />Logins</h2>
      <p className="text-[12.5px] text-ink-3 mb-3">Each login belongs to a person (staff for the office and field, a customer contact for the portal). New logins get a temporary password they must change at first sign-in.</p>
      {err && <p className="mb-2 text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
      {shown && <div className="mb-3"><Shown {...shown} onClose={() => setShown(null)} /></div>}
      {note && <p role="status" className="mb-2 text-[13px] text-ink-2">{note}</p>}
      <div className="overflow-x-auto">
        <table className="tbl text-[13px] mb-4">
          <thead><tr><th>Email</th><th>Person</th><th>Role</th><th>Access</th><th>2-step</th><th>Last sign-in</th><th>Status</th><th></th></tr></thead>
          <tbody>{rows.map((u) => (
            <tr key={u.id} className={u.disabled ? "opacity-60" : ""}>
              <td>{u.email}</td>
              <td>{s.people.find((p) => p.id === u.person_id)?.name ?? <span className="text-ink-3">#{u.person_id}</span>}{u.org_id ? <div className="text-[12px] text-ink-3">{s.orgs.find((o) => o.id === u.org_id)?.name}</div> : null}</td>
              <td>{u.role === "customer" ? ROLE_LABEL.customer : <select className="field !w-auto !py-0.5" aria-label={`Role for ${u.email}`} value={u.role} onChange={(e) => run(users.update(u.id, { role: e.target.value as Role }))}>{STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>}</td>
              <td>{u.role === "customer" ? <span className="text-ink-3">Portal</span> : <select className="field !w-auto !py-0.5" aria-label={`Access group for ${u.email}`} value={u.group_id ?? ""} onChange={(e) => run(users.update(u.id, { groupId: e.target.value || null }))}><option value="">Role defaults</option>{u.role==="tech"&&<option value="drevark-foreman-v1">Foreman · assigned sites only</option>}{(s.settings.accessGroups ?? []).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>}</td>
              <td className="whitespace-nowrap">{u.totp_enabled ? <span style={{ color: "var(--ok)" }}>On</span> : <span className="text-ink-3">Off</span>}{u.totp_enabled && <button className="ml-1 text-[12px] text-primary" onClick={() => { if (confirm(`Reset two-step sign-in for ${u.email}? Use this when they lost their phone. They will set it up again at next sign-in.`)) run(users.update(u.id, { reset2fa: true })); }}>reset</button>}</td>
              <td className="text-ink-2 whitespace-nowrap">{u.last_login ? fmtDateTime(u.last_login) : "never"}</td>
              <td className="whitespace-nowrap">{u.disabled ? <span style={{ color: "var(--danger)" }}>Disabled</span> : u.must_change ? <span style={{ color: "var(--warn)" }}>Temp password</span> : <span style={{ color: "var(--ok)" }}>Active</span>}</td>
              <td className="text-right whitespace-nowrap">
                <button className="btn btn-ghost btn-sm" title="New temporary password" onClick={() => reset(u)}><KeyRound size={14} /></button>
                <button className="btn btn-ghost btn-sm" title="Sign out remembered devices" aria-label={`Sign out remembered devices of ${u.email}`} onClick={() => { if (confirm(`Sign ${u.email} out of every device where they stay signed in? They sign in again with their password.`)) devices.signOutUser(u.id).then((r) => setNote(`${u.email}: ${r.count} device${r.count === 1 ? "" : "s"} signed out.`)).catch((e) => setErr(e.message)); }}><LogOut size={14} /></button>
                <button className="btn btn-ghost btn-sm" title={u.disabled ? "Enable" : "Disable (keeps history)"} onClick={() => run(users.update(u.id, { disabled: !u.disabled }))}>{u.disabled ? <Check size={14} /> : <Ban size={14} />}</button>
                <button className="btn btn-ghost btn-sm" title="Delete login" onClick={() => { if (confirm(`Delete the login ${u.email}? The person's records and history stay.`)) run(users.remove(u.id)); }}><Trash2 size={14} /></button>
              </td>
            </tr>))}</tbody>
        </table>
      </div>
      <div className="grid sm:grid-cols-4 gap-3 items-end">
        <Field label="Email"><input className="field" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Role"><select className="field" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role, personId: 0 })}>{[...STAFF_ROLES, "customer" as Role].map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Field>
        <Field label={isCustomer ? "Customer contact" : "Staff member"} hint={!people.length ? (isCustomer ? "Add the contact under People first" : "Add the staff member above first") : undefined}>
          <select className="field" value={f.personId} onChange={(e) => setF({ ...f, personId: Number(e.target.value) })}><option value={0}>Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        {isCustomer ? <Field label="Organization"><select className="field" value={f.orgId} onChange={(e) => setF({ ...f, orgId: Number(e.target.value) })}><option value={0}>Choose…</option>{linkableOrgs(s.orgs, Number(f.orgId) || undefined).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field> : <span />}
      </div>
      <button className="btn btn-primary mt-3" disabled={!/^[^@\s]+@[^@\s]+$/.test(f.email) || !f.personId || (isCustomer && !f.orgId)} onClick={create}><UserPlus size={15} />Create login</button>
    </section>
  );
}

const GROUPS = ["Journeyman", "Apprentice", "Office"] as const;
function Staff() {
  const s = useStore();
  const staff = s.people.filter((p) => p.kind === "staff").sort((a, b) => a.name.localeCompare(b.name));
  const skills = [...new Set([...SKILLS, ...s.people.flatMap((p) => p.skills ?? [])])].sort() as Skill[];
  const blank = { name: "", title: "", group: "Journeyman" as Person["group"], skills: [] as Skill[], canSendQuotes: false, canSelfSchedule: false, email: "", phone: "", employeeNo: "", signature: "", teamLeaderId: "", kpiExclude: false };
  const [edit, setEdit] = useState<number | "new" | null>(null);
  const [f, setF] = useState(blank);
  const open = (p?: Person) => { setEdit(p ? p.id : "new"); setF(p ? { name: p.name, title: p.title ?? "", group: p.group ?? "Journeyman", skills: p.skills ?? [], canSendQuotes: !!p.canSendQuotes, canSelfSchedule: !!p.canSelfSchedule, email: p.email ?? "", phone: p.phone ?? "", employeeNo: p.employeeNo ?? "", signature: p.signature ?? "", teamLeaderId: p.teamLeaderId ? String(p.teamLeaderId) : "", kpiExclude: !!p.kpiExclude } : blank); };
  const save = () => {
    const id = edit === "new" ? Math.max(0, ...s.people.map((p) => p.id)) + 1 : (edit as number);
    const prev = s.people.find((p) => p.id === id);
    const person = { ...(prev ?? {}), id, kind: "staff" as const, name: f.name.trim(), initials: f.name.trim().split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase(), title: f.title || undefined, group: f.group, skills: f.skills, canSendQuotes: f.canSendQuotes, canSelfSchedule: f.canSelfSchedule, email: f.email || undefined, phone: f.phone || undefined, employeeNo: f.employeeNo.trim() || undefined, teamLeaderId: f.teamLeaderId ? Number(f.teamLeaderId) : undefined, kpiExclude: f.kpiExclude || undefined, signature: f.signature.trim() || undefined };
    useStore.setState((st) => ({ people: prev ? st.people.map((p) => (p.id === id ? (person as Person) : p)) : [...st.people, person as Person] }));
    setEdit(null);
  };
  return (
    <section className="card p-5">
      <div className="flex items-center mb-1"><h2 className="font-semibold flex items-center gap-1.5 flex-1"><UsersIcon size={16} />Staff</h2><button className="btn btn-sm" onClick={() => open()}><UserPlus size={14} />Add staff member</button></div>
      <p className="text-[12.5px] text-ink-3 mb-3">Everyone who is scheduled, logs time or signs in to the office app. Group sets the labour cost and billing rate; skills drive dispatch matching.</p>
      {edit !== null && (
        <div className="rounded-lg border border-line p-3 mb-3 grid sm:grid-cols-3 gap-3">
          <Field label="Full name *"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Title"><input className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Refrigeration Mechanic" /></Field>
          <Field label="Group"><select className="field" value={f.group} onChange={(e) => setF({ ...f, group: e.target.value as Person["group"] })}>{GROUPS.map((g) => <option key={g}>{g}</option>)}</select></Field>
          <Field label="Email"><input className="field" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Phone"><input className="field" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="Employee #"><input className="field font-mono" value={f.employeeNo} onChange={(e) => setF({ ...f, employeeNo: e.target.value })} placeholder="Payroll number" /></Field>
          <Field label="Team leader"><select className="field" value={f.teamLeaderId} onChange={(e) => setF({ ...f, teamLeaderId: e.target.value })}><option value="">— none —</option>{staff.filter((p) => p.id !== edit).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Email signature" className="sm:col-span-3"><textarea className="field min-h-16" maxLength={1000} value={f.signature} onChange={(e) => setF({ ...f, signature: e.target.value })} placeholder={"Name\nTitle · direct line"} /></Field>
          <div className="space-y-1 pt-5 text-[13px]">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.canSendQuotes} onChange={(e) => setF({ ...f, canSendQuotes: e.target.checked })} />Can send quotes</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.canSelfSchedule} onChange={(e) => setF({ ...f, canSelfSchedule: e.target.checked })} />Can self-schedule</label>
            <label className="flex items-center gap-1.5" title="Leave this person out of Technician performance (e.g. owner, trainee, subtrade)"><input type="checkbox" checked={f.kpiExclude} onChange={(e) => setF({ ...f, kpiExclude: e.target.checked })} />KPI exclusion</label>
          </div>
          <Field label="Skills" className="sm:col-span-3"><div className="flex flex-wrap gap-2">{skills.map((k) => <label key={k} className="inline-flex items-center gap-1 text-[13px] px-2 py-0.5 rounded border border-line"><input type="checkbox" checked={f.skills.includes(k)} onChange={(e) => setF({ ...f, skills: e.target.checked ? [...f.skills, k] : f.skills.filter((x) => x !== k) })} />{k}</label>)}</div></Field>
          <div className="sm:col-span-3 flex gap-2"><button className="btn btn-primary" disabled={f.name.trim().length < 2} onClick={save}><Check size={14} />Save</button><button className="btn" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      <table className="tbl text-[13px]"><thead><tr><th>Name</th><th>Emp #</th><th>Title</th><th>Group</th><th>Skills</th><th>Flags</th><th></th></tr></thead>
        <tbody>{staff.map((p) => <tr key={p.id}><td className="font-medium">{p.name}</td><td className="font-mono text-[12.5px]">{p.employeeNo ?? "—"}</td><td className="text-ink-2">{p.title}</td><td>{p.group}</td><td className="text-ink-2">{(p.skills ?? []).join(", ")}</td>
          <td className="text-[12px] text-ink-3">{[p.canSendQuotes && "sends quotes", p.canSelfSchedule && "self-schedules"].filter(Boolean).join(" · ")}</td><td className="text-right"><button className="btn btn-sm" onClick={() => open(p)}>Edit</button></td></tr>)}</tbody></table>
    </section>
  );
}

/** A separate company with a copy of every record, for training and trying things out. */
/** Admin › System › Read-only mode (M-689): freeze every change, e.g. while data is migrated. */
function ReadOnlyMode() {
  const fz = useStore((s) => s.settings.freeze);
  const [note, setNote] = useState(""); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const go = (on: boolean) => { if (on && !confirm("Switch the whole system to read-only? Nobody can save changes until it is switched off.")) return;
    setBusy(true); admin.freeze(on, note.trim() || undefined).then(() => window.location.reload()).catch((e) => { setErr(e.message); setBusy(false); }); };
  return (
    <section className="card p-5" aria-labelledby="ro-h">
      <h2 id="ro-h" className="font-semibold flex items-center gap-1.5"><Ban size={15} />Read-only mode</h2>
      <p className="text-[13px] text-ink-2 mt-1">Stops every change for everyone (sign-in and reading still work) — for a data migration or an audit freeze.</p>
      {fz ? <div className="mt-3 flex flex-wrap items-center gap-3"><span className="font-medium" style={{ color: "var(--warn)" }}>On since {fmtDateTime(fz.at)} by {fz.by}{fz.note ? ` · ${fz.note}` : ""}</span>
          <button className="btn" disabled={busy} onClick={() => go(false)}>Switch off</button></div>
        : <div className="mt-3 flex flex-wrap items-end gap-2"><Field label="Reason (shown to everyone)"><input className="field !w-72" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Data migration until 6 pm" /></Field>
          <button className="btn" disabled={busy} onClick={() => go(true)}>Switch on</button></div>}
      {err && <p role="alert" className="mt-2 text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
    </section>);
}

function TestCopy() {
  const [st, setSt] = useState<{ copy: TestCopyInfo | null; inCopy: boolean } | null>(null);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { admin.testCopy().then(setSt).catch((e) => setErr(e.message)); }, []);
  if (!st) return err ? <p style={{ color: "var(--danger)" }}>{err}</p> : null;
  if (st.inCopy) return null;
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); setMsg(null); try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const make = () => run(async () => {
    if (st.copy && !confirm("Replace the test copy with a fresh copy of today's data? Everything done in the old copy is lost.")) return;
    const r = await admin.makeTestCopy(); setSt({ copy: r.copy, inCopy: false });
    setMsg(`Copied ${r.records} records. Sign in as ${r.email} with your current password.`);
  });
  const remove = () => run(async () => { if (!confirm("Delete the test copy?")) return; await admin.deleteTestCopy(); setSt({ copy: null, inCopy: false }); setMsg("Test copy deleted."); });
  return (
    <section className="card p-5" aria-labelledby="tc-h">
      <h2 id="tc-h" className="font-semibold flex items-center gap-1.5 mb-1"><FlaskConical size={16} />Test copy</h2>
      <p className="text-[13px] text-ink-2 mb-3">A separate company with a copy of all your records — for training new staff and trying changes without touching live work. Emails and phone notifications never go out from it. You sign in to it as <i>yourname+test@…</i> with your password; add other people there under Logins. Photos, files and the activity log are not copied.</p>
      {st.copy && <p className="text-[13px] mb-3">Current copy made {fmtDateTime(st.copy.createdAt)}{st.copy.email ? <> · sign in as <span className="font-mono">{st.copy.email}</span></> : null}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" disabled={busy} onClick={make}><FlaskConical size={14} />{busy ? "Working…" : st.copy ? "Refresh test copy" : "Make a test copy"}</button>
        {st.copy && <button className="btn" disabled={busy} onClick={remove}>Delete test copy</button>}
        {msg && <span role="status" className="text-[13px]" style={{ color: "var(--ok)" }}>{msg}</span>}
        {err && <span role="alert" className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</span>}
      </div>
    </section>
  );
}

function GoLive() {
  const [st, setSt] = useState<AdminStatus | null>(null);
  const [txt, setTxt] = useState(""); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => { admin.status().then(setSt).catch((e) => setErr(e.message)); }, []);
  if (!st) return err ? <p style={{ color: "var(--danger)" }}>{err}</p> : null;
  if (st.production) return <section className="card p-4 flex items-center gap-2"><ShieldCheck size={16} style={{ color: "var(--ok)" }} /><span className="font-medium">Live system.</span><span className="text-ink-2">Demo data and demo accounts are removed and will not come back.</span></section>;
  const go = async () => { setBusy(true); setErr(null); try { await admin.goLive(txt); window.location.href = "/admin"; } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <section className="card p-5" style={{ borderColor: "var(--warn)" }}>
      <h2 className="font-semibold flex items-center gap-1.5 mb-1"><Rocket size={16} />Go live</h2>
      <p className="text-[13px] text-ink-2 mb-3">This system still holds fictional demo data and {st.demoUsers} shared demo logins. Going live removes all of it for good — work orders, quotes, invoices, customers, buildings, equipment, files and the activity log. Settings, access groups and your real logins stay.</p>
      <ol className="text-[13px] space-y-1 mb-3 list-decimal pl-5">
        <li>Add yourself under <b>Staff</b> and create your own manager login under <b>Logins</b>.</li>
        <li>Sign out and sign in with that login, set your own password.</li>
        <li>Come back here and type <code className="font-mono">DELETE DEMO DATA</code>.</li>
        <li>Then import your customers, buildings, equipment and contracts from CSV files (Settings → Import) and add the rest of the team.</li>
      </ol>
      {st.actingAsDemo && <p className="text-[13px] mb-2 flex items-center gap-1" style={{ color: "var(--warn)" }}><AlertTriangle size={14} />You are signed in with a demo account — complete steps 1–2 first.</p>}
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Confirmation"><input className="field font-mono" value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="DELETE DEMO DATA" disabled={st.actingAsDemo} /></Field>
        <button className="btn" style={{ background: "var(--danger)", color: "white", borderColor: "var(--danger)" }} disabled={txt !== "DELETE DEMO DATA" || st.actingAsDemo || busy} onClick={go}>{busy ? "Working…" : "Delete demo data and go live"}</button>
        {err && <span className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</span>}
      </div>
    </section>
  );
}

function SecurityPolicy() {
  const s = useStore();
  // M-704: the policy is saved with company settings, so only someone who may edit settings can change it.
  const canSave = useCan()("settings.edit");
  const [v, setV] = useState(s.settings.require2fa ?? "none");
  const [ok, setOk] = useState(false);
  return (
    <section className="card p-5">
      <h2 className="font-semibold mb-1 flex items-center gap-1.5"><ShieldCheck size={16} />Security policy</h2>
      <p className="text-[12.5px] text-ink-3 mb-3">Require two-step sign-in (password + code from a phone app). People affected set it up at their next sign-in; until then they can&apos;t use the app.</p>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Require two-step sign-in for"><select className="field" value={v} disabled={!canSave} onChange={(e) => setV(e.target.value as typeof v)}>
          <option value="none">Nobody (optional for everyone)</option><option value="management">Managers and CEO</option><option value="office">All office staff</option><option value="all">Everyone, including techs and customers</option></select></Field>
        {canSave && <button className="btn btn-primary" disabled={v === (s.settings.require2fa ?? "none")} onClick={() => { s.setSettings({ ...s.settings, require2fa: v }); setOk(true); setTimeout(() => setOk(false), 2000); }}>Save</button>}
        {ok && <span style={{ color: "var(--ok)" }}>Saved</span>}
        {!canSave && <span className="text-[12.5px] text-ink-3">Only someone who can edit company settings can change this.</span>}
      </div>
    </section>
  );
}
