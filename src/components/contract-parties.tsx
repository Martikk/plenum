"use client";
/* Contract parties (GPP Roles grid, T-11) and billing settings: care-of organization (T-12), pre-authorized amount
   (T-13), invoice note / invoice procedure / account issue (T-14). */
import { linkableOrgs } from "@/lib/logic";
import Link from "next/link";
import { useState } from "react";
import { Plus, Save, TriangleAlert, X } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { contractRoles, money, preAuthCheck } from "@/lib/logic";
import type { Contract, ContractRole, RoleType, WorkOrder } from "@/lib/types";
import { Field } from "@/components/ui";

const PARTY_TYPES: RoleType[] = ["Invoice Contact", "Quote Contact", "Property Contact", "Key Contact", "PO# Contact", "Copy To", "Service Coordinator", "Team Leader", "Internal"];

export function ContractParties({ c }: { c: Contract }) {
  const s = useStore(); const L = useLookups(); const can = useCan(); const edit = can("contracts.edit");
  const rows = contractRoles(c);
  const [pick, setPick] = useState({ personId: "", type: "Invoice Contact" as RoleType });
  const [msg, setMsg] = useState("");
  const parent = s.orgs.find((o) => o.id === c.orgId)?.parentId;
  const family = new Set([c.orgId, ...(c.coOrgId ? [c.coOrgId] : []), ...(parent ? [parent] : []), ...s.orgs.filter((o) => o.parentId === c.orgId).map((o) => o.id)]);
  const people = s.people.filter((p) => !p.anonymizedAt && (p.kind === "staff" || family.has(p.orgId ?? -1))).sort((a, b) => Number(a.kind === "staff") - Number(b.kind === "staff") || a.name.localeCompare(b.name));
  const save = (next: ContractRole[], note: string) => { s.saveContract({ ...c, defaultRoles: next, defaultRolePersonIds: undefined }); setMsg(note); };
  const set = (i: number, patch: Partial<ContractRole>) => save(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)), "Saved.");
  return (
    <div>
      <p className="text-[12.5px] text-ink-3 mb-2">Who is on this account and as what. Ticked parties are added to new work orders (and PM work orders); the invoice and quote emails go to the Invoice and Quote Contact.</p>
      {rows.length === 0 ? <p className="text-ink-3">Nobody yet.</p> : (
        <table className="tbl"><caption className="sr-only">Contract parties</caption>
          <thead><tr><th>Person</th><th>Role</th><th>Active</th><th>New WOs</th><th>PM WOs</th>{edit && <th><span className="sr-only">Remove</span></th>}</tr></thead>
          <tbody>{rows.map((r, i) => { const p = L.person(r.personId); const name = p?.name ?? `#${r.personId}`; return (
            <tr key={`${r.personId}-${r.type}`} className={r.active ? "" : "opacity-55"}>
              <td><Link className="text-primary" href={`/people?id=${r.personId}`}>{name}</Link>{p?.title && <div className="text-[12px] text-ink-3">{p.title}</div>}</td>
              <td>{edit ? <select className="field !w-auto" aria-label={`Role of ${name}`} value={r.type} onChange={(e) => set(i, { type: e.target.value as RoleType })}>{[...new Set([r.type, ...PARTY_TYPES])].map((t) => <option key={t}>{t}</option>)}</select> : r.type}</td>
              {(["active", "newWOs", "pm"] as const).map((k) => (
                <td key={k}><input type="checkbox" disabled={!edit} checked={r[k]} aria-label={`${{ active: "Active", newWOs: "Add to new work orders", pm: "Add to PM work orders" }[k]}: ${name}`} onChange={(e) => set(i, { [k]: e.target.checked })} /></td>))}
              {edit && <td className="text-right"><button className="btn btn-ghost btn-sm" aria-label={`Remove ${name} (${r.type})`} onClick={() => save(rows.filter((_, j) => j !== i), `Removed ${name}.`)}><X size={13} /></button></td>}
            </tr>); })}</tbody>
        </table>
      )}
      {edit && (
        <div className="mt-3 flex flex-wrap gap-2 items-end" role="group" aria-label="Add a party">
          <label className="block"><span className="label">Person</span>
            <select className="field mt-1 !w-auto max-w-full" aria-label="Person to add" value={pick.personId} onChange={(e) => setPick({ ...pick, personId: e.target.value })}>
              <option value="">Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}{p.kind === "staff" ? " (staff)" : p.title ? ` — ${p.title}` : ""}</option>)}</select></label>
          <label className="block"><span className="label">As</span>
            <select className="field mt-1 !w-auto" aria-label="Role to add" value={pick.type} onChange={(e) => setPick({ ...pick, type: e.target.value as RoleType })}>{PARTY_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <button className="btn btn-sm" disabled={!pick.personId || rows.some((r) => r.personId === Number(pick.personId) && r.type === pick.type)}
            onClick={() => { const pid = Number(pick.personId); save([...rows, { personId: pid, type: pick.type, active: true, newWOs: true, pm: false }], `Added ${L.person(pid)?.name} as ${pick.type}.`); setPick({ ...pick, personId: "" }); }}><Plus size={13} />Add party</button>
          {msg && <span role="status" className="text-[12.5px] text-ink-3 pb-1.5">{msg}</span>}
        </div>
      )}
    </div>
  );
}

export function ContractBilling({ c }: { c: Contract }) {
  const s = useStore(); const L = useLookups(); const can = useCan(); const edit = can("contracts.edit");
  const [f, setF] = useState({ coOrgId: c.coOrgId ? String(c.coOrgId) : "", preAuth: c.preAuth ? String(c.preAuth) : "", invoiceNote: c.invoiceNote ?? "", invoiceProcedure: c.invoiceProcedure ?? "", accountIssue: !!c.accountIssue, accountIssueNote: c.accountIssueNote ?? "" });
  const [msg, setMsg] = useState("");
  const pre = f.preAuth.trim() ? Number(f.preAuth) : undefined;
  const bad = pre !== undefined && !(pre > 0 && pre < 1e7) ? "Enter an amount above $0" : f.accountIssue && !f.accountIssueNote.trim() ? "Say what the account issue is" : "";
  const next: Contract = { ...c, coOrgId: f.coOrgId ? Number(f.coOrgId) : undefined, preAuth: pre, invoiceNote: f.invoiceNote.trim() || undefined, invoiceProcedure: f.invoiceProcedure.trim() || undefined,
    accountIssue: f.accountIssue || undefined, accountIssueNote: f.accountIssue ? f.accountIssueNote.trim() : undefined };
  const dirty = JSON.stringify(next) !== JSON.stringify(c);
  if (!edit) return (
    <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-[13px]">
      <div><dt className="label">Billed care of</dt><dd>{c.coOrgId ? L.org(c.coOrgId)?.name : "—"}</dd></div>
      <div><dt className="label">Pre-authorized per work order</dt><dd className="num">{c.preAuth ? money(c.preAuth) : "—"}</dd></div>
      <div className="sm:col-span-2"><dt className="label">Invoice note</dt><dd>{c.invoiceNote || "—"}</dd></div>
      <div className="sm:col-span-2"><dt className="label">Invoice procedure</dt><dd>{c.invoiceProcedure || "—"}</dd></div>
      {c.accountIssue && <div className="sm:col-span-2"><dt className="label">Account issue</dt><dd>{c.accountIssueNote}</dd></div>}
    </dl>);
  return (
    <form className="grid sm:grid-cols-2 gap-3" aria-label="Billing and account" noValidate onSubmit={(e) => { e.preventDefault(); if (bad || !dirty) return; s.saveContract(next); setMsg("Saved."); }}>
      <Field label="Billed care of (c/o)" hint="Invoices read “Customer c/o this organization” and go to its address.">
        <select className="field" value={f.coOrgId} onChange={(e) => setF({ ...f, coOrgId: e.target.value })}><option value="">— nobody —</option>{linkableOrgs(s.orgs, Number(f.coOrgId) || undefined).filter((o) => o.id !== c.orgId).sort((a, b) => a.name.localeCompare(b.name)).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
      <Field label="Pre-authorized per work order ($)" hint="Techs see it on the job; the office is warned when time + materials pass it.">
        <input className="field num" inputMode="decimal" value={f.preAuth} onChange={(e) => setF({ ...f, preAuth: e.target.value })} /></Field>
      <Field label="Invoice note" hint="Printed on every invoice for this contract." className="sm:col-span-2"><textarea className="field min-h-16" maxLength={1000} value={f.invoiceNote} onChange={(e) => setF({ ...f, invoiceNote: e.target.value })} /></Field>
      <Field label="Invoice procedure" hint="Shown to whoever reviews invoices for this contract." className="sm:col-span-2"><textarea className="field min-h-16" maxLength={2000} value={f.invoiceProcedure} onChange={(e) => setF({ ...f, invoiceProcedure: e.target.value })} /></Field>
      <div className="sm:col-span-2 rounded-md border border-line p-3 space-y-2">
        <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={f.accountIssue} onChange={(e) => setF({ ...f, accountIssue: e.target.checked })} /><TriangleAlert size={14} />Account issue (credit hold, overdue…)</label>
        {f.accountIssue && <Field label="What's the issue"><input className="field" maxLength={300} value={f.accountIssueNote} onChange={(e) => setF({ ...f, accountIssueNote: e.target.value })} /></Field>}
      </div>
      <div className="sm:col-span-2 flex items-center gap-3 justify-end">
        {bad && <span role="alert" className="text-[12.5px] mr-auto" style={{ color: "var(--danger)" }}>{bad}</span>}
        {msg && !dirty && <span role="status" className="text-[12.5px] text-ink-3">{msg}</span>}
        <button className="btn btn-primary" disabled={!dirty || !!bad}><Save size={14} />Save billing</button>
      </div>
    </form>
  );
}

/** Banner for an account issue on the contract (new work order, work order, dispatch). Announced to screen readers. */
export function AccountIssueBanner({ c, compact }: { c?: Contract; compact?: boolean }) {
  if (!c?.accountIssue) return null;
  return (
    <div role={compact ? undefined : "alert"} title={compact ? c.accountIssueNote : undefined} className={compact ? "text-[11.5px] font-medium inline-flex items-center gap-1" : "rounded-md px-3 py-2 text-[13px] font-medium flex items-start gap-2 mb-3"}
      style={{ background: compact ? undefined : "var(--danger-bg)", color: "var(--danger)" }}>
      <TriangleAlert size={compact ? 12 : 15} className="shrink-0 mt-0.5" />{compact ? "Account issue" : <span>Account issue: {c.accountIssueNote || "check with accounting before booking work"}</span>}
    </div>
  );
}

/** Billed-c/o organization and pre-authorized amount on a work order (copied from the contract, editable here). */
export function WOBillingFields({ w, c, classic }: { w: WorkOrder; c: Contract; classic?: boolean }) {
  const s = useStore(); const can = useCan(); const edit = can("office.records");
  const [pre, setPre] = useState(w.preAuth ? String(w.preAuth) : "");
  const billed = s.invoices.some((i) => i.woId === w.id && !["Draft", "Cancelled"].includes(i.status));
  const commit = () => { const n = pre.trim() ? Number(pre) : undefined; if (n !== undefined && !(n > 0 && n < 1e7)) { setPre(w.preAuth ? String(w.preAuth) : ""); return; } if (n !== w.preAuth) s.updateWO(w.id, { preAuth: n }); };
  const co = (
    <select className="field" aria-label="Billed care of (c/o)" disabled={!edit || billed} title={billed ? "Invoiced: change it on the contract or issue a credit" : undefined}
      value={w.coOrgId ?? ""} onChange={(e) => s.updateWO(w.id, { coOrgId: e.target.value ? Number(e.target.value) : undefined })}>
      <option value="">— nobody —</option>{linkableOrgs(s.orgs, w.coOrgId).filter((o) => o.id !== w.orgId).sort((a, b) => a.name.localeCompare(b.name)).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>);
  const amount = <input className="field num" inputMode="decimal" aria-label="Pre-authorized amount ($)" disabled={!edit} value={pre} onChange={(e) => setPre(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} placeholder={c.preAuth ? `Contract ${money(c.preAuth)}` : "None"} />;
  if (classic) return <>{co}{amount}</>;
  return <>
    <Field label="Billed care of (c/o)" hint={c.coOrgId && c.coOrgId !== w.coOrgId ? `Contract: ${s.orgs.find((o) => o.id === c.coOrgId)?.name}` : undefined}>{co}</Field>
    <Field label="Pre-authorized amount ($)" hint="Techs see it on the job; you're warned when time + materials pass it.">{amount}</Field>
  </>;
}

/** Pre-authorized limit against time + materials so far: the tech sees the limit, the office sees "over by $X". */
export function PreAuthNote({ w, c, tech }: { w: WorkOrder; c: Contract; tech?: boolean }) {
  const s = useStore();
  const r = preAuthCheck(w, c, s.people);
  if (!r) return null;
  const over = r.over > 0;
  return (
    <div role={over ? "alert" : "note"} className="rounded-md px-3 py-2 text-[13px] flex items-start gap-2"
      style={over ? { background: "var(--warn-bg)", color: "var(--warn)" } : { background: "var(--sunken)" }}>
      <TriangleAlert size={14} className="shrink-0 mt-0.5" />
      <span>{tech
        ? <>Pre-authorized: <b className="num">{money(r.limit)}</b>. {over ? "Already past it — call the office before doing more." : "Call the office before going past it."}</>
        : over ? <>Over pre-auth by <b className="num">{money(r.over)}</b> (limit {money(r.limit)}, time + materials {money(r.used)}).</> : <>Pre-authorized {money(r.limit)} · used {money(r.used)} so far.</>}</span>
    </div>
  );
}
