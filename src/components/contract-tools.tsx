"use client";
import { linkableOrgs } from "@/lib/logic";
import { useCan } from "@/lib/perms";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Copy, Percent, Plus, Save, X } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { money2, pct, ymd } from "@/lib/logic";
import { Field } from "@/components/ui";
import type { Contract, ContractType, ServiceType } from "@/lib/types";
import { SERVICE_TYPES } from "@/lib/types";

export const isMgmt = (p: string) => p === "manager" || p === "ceo";
export function CanEditContracts({ children }: { children: React.ReactNode }) { const can = useCan(); return can("contracts.edit") ? <>{children}</> : null; }
const num = (v: string) => (v.trim() === "" || isNaN(Number(v)) ? null : Number(v));

/** Editable rates/markups/rules for management; read-only for everyone else. */
export function ContractEditor({ c }: { c: Contract }) {
  const s = useStore(); const can = useCan(); const mgmt = can("contracts.edit");
  const [d, setD] = useState<Contract>(c);
  const [msg, setMsg] = useState<string | null>(null);
  const dirty = JSON.stringify(d) !== JSON.stringify(c);
  const rate = (k: keyof Contract["rates"]) => (
    <input className="field num" disabled={!mgmt || c.lockRates} value={d.rates[k]} onChange={(e) => { const n = num(e.target.value); if (n != null && n >= 0) setD({ ...d, rates: { ...d.rates, [k]: n } }); }} />
  );
  const mk = (k: "materialMarkup" | "subtradeMarkup" | "installationMarkup" | "quoteMarkup") => (
    <input className="field num" disabled={!mgmt || c.lockRates} defaultValue={Math.round(d[k] * 1000) / 10} onChange={(e) => { const n = num(e.target.value); if (n != null && n >= 0 && n < 500) setD({ ...d, [k]: n / 100 }); }} />
  );
  const flag = (k: "allInclusive" | "poRequired" | "lockRates" | "ratesTemplate" | "invoiceDetail" | "creditApproved" | "autoRenew" | "internal" | "kpiExclude", label: string, desc: string) => (
    <label key={k} className="flex items-start gap-3 cursor-pointer">
      <input type="checkbox" className="mt-1" disabled={!mgmt} checked={!!d[k]} onChange={(e) => setD({ ...d, [k]: e.target.checked })} />
      <span><span className="font-medium">{label}</span><span className="block text-[12.5px] text-ink-3">{desc}</span></span>
    </label>
  );
  const save = () => { s.saveContract(d); setMsg("Saved"); setTimeout(() => setMsg(null), 2000); };
  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <div className="card p-4">
        <h2 className="font-semibold mb-3">Rates & markups</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Journeyman rate">{rate("journeyman")}</Field>
          <Field label="Apprentice rate">{rate("apprentice")}</Field>
          <Field label="Travel rate">{rate("travel")}</Field>
          <Field label="Travel hours cap">{rate("travelHoursCap")}</Field>
          <Field label="Material markup %" hint="Service & Maintenance">{mk("materialMarkup")}</Field>
          <Field label="Subtrade markup %">{mk("subtradeMarkup")}</Field>
          <Field label="Installation markup %" hint="Installation only">{mk("installationMarkup")}</Field>
          <Field label="Quote markup %" hint="Quoted labour only">{mk("quoteMarkup")}</Field>
        </div>
        {c.lockRates && <p className="text-[12.5px] text-ink-3 mt-3">Rates are locked on this contract. Unlock it under Rules to change them.</p>}
        {!mgmt && <p className="text-[12.5px] text-ink-3 mt-3">Only management can change contracts.</p>}
      </div>
      <div className="card p-4">
        <h2 className="font-semibold mb-3">Rules</h2>
        <div className="space-y-2.5">
          {flag("allInclusive", "All-Inclusive", "New PM work orders become Non-Billable")}
          {flag("poRequired", "PO Required", "PO is mandatory on every new work order")}
          {flag("lockRates", "Lock Rates", "Protected from bulk rate updates and fee increases")}
          {flag("ratesTemplate", "Rates Template", "Template for new contracts of the same type & service")}
          {flag("invoiceDetail", "Invoice Detail", "Invoices print with the labour & material detail")}
          {d.invoiceDetail && (["invoiceNoLabourDetail", "invoiceNoMaterialDetail"] as const).map((k) => (
            <label key={k} className="flex items-start gap-3 cursor-pointer pl-7">
              <input type="checkbox" className="mt-1" disabled={!mgmt} checked={!d[k]} onChange={(e) => setD({ ...d, [k]: e.target.checked ? undefined : true })} />
              <span><span className="font-medium">{k === "invoiceNoLabourDetail" ? "Labour detail" : "Material detail"}</span><span className="block text-[12.5px] text-ink-3">{k === "invoiceNoLabourDetail" ? "Print the labour table (date, technician, hours, rate)" : "Print the materials table (item, qty, amount)"}</span></span>
            </label>))}
          {flag("creditApproved", "Credit Approved", "Accounting approved credit terms for this account")}
          {flag("autoRenew", "Auto-Renew", "Renews automatically at the end date")}
          {flag("internal", "Internal", "Own work (shop, warranty, training): not customer revenue")}
          {flag("kpiExclude", "KPI Exclusion", "Work orders on this contract are left out of KPIs")}
          <Field label="Name suffix" hint="Shown after the contract name, e.g. Phase 2"><input className="field" maxLength={40} disabled={!mgmt} value={d.nameSuffix ?? ""} onChange={(e) => setD({ ...d, nameSuffix: e.target.value || undefined })} /></Field>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Field label="Card on file"><input className="field" disabled={!mgmt} placeholder="Visa" value={d.cardOnFile?.brand ?? ""} onChange={(e) => setD({ ...d, cardOnFile: e.target.value || d.cardOnFile?.last4 ? { brand: e.target.value, last4: d.cardOnFile?.last4 ?? "", expires: d.cardOnFile?.expires ?? "" } : undefined })} /></Field>
          <Field label="Last 4"><input className="field font-mono" disabled={!mgmt} maxLength={4} value={d.cardOnFile?.last4 ?? ""} onChange={(e) => setD({ ...d, cardOnFile: { brand: d.cardOnFile?.brand ?? "", last4: e.target.value.replace(/\D/g, ""), expires: d.cardOnFile?.expires ?? "" } })} /></Field>
          <Field label="Expires"><input type="month" className="field" disabled={!mgmt} value={d.cardOnFile?.expires ?? ""} onChange={(e) => setD({ ...d, cardOnFile: { brand: d.cardOnFile?.brand ?? "", last4: d.cardOnFile?.last4 ?? "", expires: e.target.value } })} /></Field>
        </div>
        {d.cardOnFile && !(d.cardOnFile.brand && /^\d{4}$/.test(d.cardOnFile.last4) && /^\d{4}-\d{2}$/.test(d.cardOnFile.expires)) && <p className="text-[12px] mt-1" style={{ color: "var(--warn)" }}>Fill brand, last 4 digits and expiry — or clear all three. Never enter the full card number here.</p>}
        <div className="mt-3"><Field label="Budget (not to exceed, before tax)" hint="Leave empty for no budget"><input className="field num" disabled={!mgmt} defaultValue={d.budget ?? ""} onChange={(e) => { const n = num(e.target.value); setD({ ...d, budget: n != null && n > 0 ? n : undefined }); }} /></Field></div>
        {(s.settings.businessUnits ?? []).length > 0 && <div className="mt-3"><Field label="Business unit"><select className="field" disabled={!mgmt} value={d.businessUnit ?? ""} onChange={(e) => setD({ ...d, businessUnit: e.target.value || undefined })}>
          <option value="">— none —</option>{[...new Set([...(s.settings.businessUnits ?? []), ...(d.businessUnit ? [d.businessUnit] : [])])].map((u) => <option key={u}>{u}</option>)}</select></Field></div>}
        <div className="mt-3"><Field label="Sales rep" hint="Credited in the Sales report"><select className="field" disabled={!mgmt} value={d.salesRepId ?? ""} onChange={(e) => setD({ ...d, salesRepId: e.target.value ? Number(e.target.value) : undefined })}>
          <option value="">— none —</option>{s.people.filter((p) => p.kind === "staff").sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field></div>
        {mgmt && <div className="flex items-center gap-2 mt-4">
          <button className="btn btn-primary" disabled={!dirty || (!!d.cardOnFile && !(d.cardOnFile.brand && /^\d{4}$/.test(d.cardOnFile.last4) && /^\d{4}-\d{2}$/.test(d.cardOnFile.expires)) && !!(d.cardOnFile.brand || d.cardOnFile.last4 || d.cardOnFile.expires))} onClick={() => { if (d.cardOnFile && !d.cardOnFile.brand && !d.cardOnFile.last4 && !d.cardOnFile.expires) { s.saveContract({ ...d, cardOnFile: undefined }); setMsg("Saved"); setTimeout(() => setMsg(null), 2000); } else save(); }}><Save size={15} />Save contract</button>
          {dirty && <button className="btn" onClick={() => setD(c)}>Discard</button>}
          {msg && <span className="text-[13px] text-ink-2">{msg}</span>}
        </div>}
        {mgmt && c.ratesTemplate && !dirty && <ApplyTemplate c={c} />}
      </div>
    </div>
  );
}

function ApplyTemplate({ c }: { c: Contract }) {
  const s = useStore(); const L = useLookups();
  const [done, setDone] = useState<number[] | null>(null);
  const targets = s.contracts.filter((x) => x.id !== c.id && x.type === c.type && x.serviceType === c.serviceType);
  const unlocked = targets.filter((x) => !x.lockRates);
  if (done) return <p className="mt-4 text-[13px] rounded-md bg-sunken p-2">Rates copied to {done.length} contract{done.length === 1 ? "" : "s"}: {done.map((i) => `#${i}`).join(", ") || "none"}.</p>;
  return (
    <div className="mt-4 border-t border-line pt-3">
      <div className="font-medium flex items-center gap-1.5"><Copy size={14} />Set all rates from this template</div>
      <p className="text-[12.5px] text-ink-3 mb-2">Copies rates and markups to every unlocked {c.type}-{c.serviceType} contract. Locked contracts are skipped.</p>
      <table className="tbl text-[13px] mb-2">
        <thead><tr><th>Contract</th><th className="text-right">Journeyman now</th><th className="text-right">After</th></tr></thead>
        <tbody>{targets.map((x) => (
          <tr key={x.id} className={x.lockRates ? "opacity-50" : ""}><td>#{x.id} {L.org(x.orgId)?.name}{x.lockRates && " (locked)"}</td>
            <td className="text-right num">{money2(x.rates.journeyman)}</td><td className="text-right num">{x.lockRates ? "—" : money2(c.rates.journeyman)}</td></tr>))}
          {!targets.length && <tr><td colSpan={3} className="text-ink-3">No other contracts of this type and service.</td></tr>}
        </tbody>
      </table>
      <button className="btn" disabled={!unlocked.length} onClick={() => { if (confirm(`Overwrite rates on ${unlocked.length} contract(s)?`)) setDone(s.applyRatesTemplate(c.id)); }}>Apply to {unlocked.length} contract{unlocked.length === 1 ? "" : "s"}</button>
    </div>
  );
}

const TYPES: ContractType[] = ["Service", "Maintenance", "Installation"];
const SERVICES = SERVICE_TYPES;

export function NewContract({ onClose }: { onClose: () => void }) {
  const s = useStore(); const router = useRouter();
  const [type, setType] = useState<ContractType>("Service");
  const [svc, setSvc] = useState<ServiceType>("HVAC");
  const [orgId, setOrgId] = useState<number>(s.orgs[0]?.id ?? 0);
  const [bIds, setBIds] = useState<number[]>([]);
  const units = s.settings.businessUnits ?? [];
  const [bu, setBu] = useState<string>(units[0] ?? "");
  const tpl = s.contracts.find((c) => c.ratesTemplate && c.type === type && c.serviceType === svc);
  const orgBuildings = s.buildings.filter((b) => b.orgId === orgId);
  const create = () => {
    const id = Math.max(1000, ...s.contracts.map((c) => c.id)) + 1;
    const base: Contract = tpl ?? { id, type, serviceType: svc, orgId, buildingIds: [], start: "", active: true, allInclusive: false, poRequired: false,
      rates: { journeyman: 0, apprentice: 0, travel: 0, travelHoursCap: 1 }, installationMarkup: 0.25, subtradeMarkup: 0.15, quoteMarkup: 0.1, materialMarkup: 0.3, lockRates: false, ratesTemplate: false, defaultRolePersonIds: [] };
    const c: Contract = { ...base, id, type, serviceType: svc, orgId, buildingIds: bIds, rates: { ...base.rates }, start: ymd(new Date()), end: undefined, active: true, lockRates: false, ratesTemplate: false, poDefault: undefined, poNote: undefined, businessUnit: bu || undefined };
    s.saveContract(c); router.push(`/contracts/view?id=${id}`);
  };
  return (
    <div className="card p-4 mb-4 space-y-3">
      <h2 className="font-semibold">New contract</h2>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Type"><select className="field" value={type} onChange={(e) => setType(e.target.value as ContractType)}>{TYPES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Service"><select className="field" value={svc} onChange={(e) => setSvc(e.target.value as ServiceType)}>{SERVICES.map((t) => <option key={t}>{t}</option>)}</select></Field>
        <Field label="Customer"><select className="field" value={orgId} onChange={(e) => { setOrgId(Number(e.target.value)); setBIds([]); }}>{linkableOrgs(s.orgs, Number(orgId) || undefined).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
        {units.length > 0 && <Field label="Business unit"><select className="field" required value={bu} onChange={(e) => setBu(e.target.value)}>{units.map((u) => <option key={u}>{u}</option>)}</select></Field>}
      </div>
      <div>
        <div className="label mb-1">Buildings</div>
        <div className="flex flex-wrap gap-3">{orgBuildings.map((b) => (
          <label key={b.id} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={bIds.includes(b.id)} onChange={(e) => setBIds(e.target.checked ? [...bIds, b.id] : bIds.filter((x) => x !== b.id))} />{b.name}</label>))}
          {!orgBuildings.length && <span className="text-ink-3">This customer has no buildings yet.</span>}
        </div>
      </div>
      <p className="text-[13px] text-ink-2">{tpl ? <>Rates from template <b>#{tpl.id}</b>: journeyman {money2(tpl.rates.journeyman)}, material markup {pct(tpl.materialMarkup)}.</> : <>No rates template for {type}-{svc}: rates start at zero.</>}</p>
      <div className="flex gap-2"><button className="btn btn-primary" disabled={!bIds.length || (units.length > 0 && !bu)} onClick={create}><Plus size={15} />Create contract</button><button className="btn" onClick={onClose}>Cancel</button></div>
    </div>
  );
}

/** Annual maintenance fee increase on fixed-price (invoice-only) PM profiles. */
export function FeeIncrease() {
  const s = useStore(); const L = useLookups();
  const [p, setP] = useState("4");
  const [done, setDone] = useState<number[] | null>(null);
  const can = useCan();
  if (!can("maintenance.fees")) return null;
  const pctN = num(p) ?? 0;
  const rows = s.profiles.filter((x) => x.active && x.invoiceOnly && x.price);
  const locked = (cid: number) => !!s.contracts.find((c) => c.id === cid)?.lockRates;
  return (
    <section className="card p-4">
      <h2 className="font-semibold flex items-center gap-1.5"><Percent size={15} />Maintenance fee increase</h2>
      <p className="text-[12.5px] text-ink-3 mb-2">Raises the fixed price per visit on active invoice-only profiles. Profiles on rate-locked contracts are skipped.</p>
      {done ? <p className="text-[13px] rounded-md bg-sunken p-2">Raised {done.length} profile{done.length === 1 ? "" : "s"} by {pctN}%. <button className="underline" onClick={() => setDone(null)}>Again</button></p> : <>
        <table className="tbl text-[13px] mb-2"><thead><tr><th>Profile</th><th className="text-right">Now</th><th className="text-right">After</th></tr></thead>
          <tbody>{rows.map((x) => { const lk = locked(x.contractId); return (
            <tr key={x.id} className={lk ? "opacity-50" : ""}><td>{x.name} <span className="text-ink-3">· {L.building(x.buildingId)?.name}{lk && " (locked)"}</span></td>
              <td className="text-right num">{money2(x.price!)}</td><td className="text-right num">{lk ? "—" : money2(Math.round(x.price! * (1 + pctN / 100) * 100) / 100)}</td></tr>); })}
            {!rows.length && <tr><td colSpan={3} className="text-ink-3">No fixed-price profiles.</td></tr>}</tbody></table>
        <div className="flex items-end gap-2">
          <Field label="Increase %"><input className="field num w-24" value={p} onChange={(e) => setP(e.target.value)} /></Field>
          <button className="btn" disabled={!(pctN > 0 && pctN <= 50) || !rows.some((x) => !locked(x.contractId))} onClick={() => { if (confirm(`Raise fixed PM prices by ${pctN}%?`)) setDone(s.raisePmFees(pctN / 100)); }}>Apply increase</button>
        </div></>}
    </section>
  );
}

/** Buildings a contract covers (GPP Contract › Buildings grid): editable after creation for contracts.edit; existing WOs keep their contract. */
export function ContractBuildings({ c }: { c: Contract }) {
  const s = useStore(); const L = useLookups(); const can = useCan(); const edit = can("contracts.edit");
  const [pick, setPick] = useState(""); const [msg, setMsg] = useState("");
  const family = new Set([c.orgId, ...s.orgs.filter((o) => o.parentId === c.orgId).map((o) => o.id)]);
  const options = s.buildings.filter((b) => family.has(b.orgId) && !c.buildingIds.includes(b.id)).sort((a, b) => a.name.localeCompare(b.name));
  const save = (ids: number[], note: string) => { s.saveContract({ ...c, buildingIds: ids }); setMsg(note); };
  const openWOs = (bid: number) => s.workOrders.filter((w) => w.contractId === c.id && w.buildingId === bid && !w.closed).length;
  return (
    <div>
      <table className="tbl"><caption className="sr-only">Buildings on this contract</caption>
        <thead><tr><th>ID</th><th>Building</th><th>Street</th><th>City</th>{edit && <th><span className="sr-only">Remove</span></th>}</tr></thead>
        <tbody>{c.buildingIds.map((id) => { const b = L.building(id); if (!b) return null; const n = openWOs(id); return (
          <tr key={id}><td className="num">{id}</td><td><Link className="text-primary" href={`/buildings?id=${id}`}>{b.name}</Link></td><td>{b.address}</td><td>{b.city}</td>
            {edit && <td className="text-right"><button className="btn btn-ghost btn-sm" disabled={c.buildingIds.length <= 1} title={c.buildingIds.length <= 1 ? "A contract needs at least one building" : undefined}
              aria-label={`Remove ${b.name} from this contract`}
              onClick={() => { if (n && !window.confirm(`${b.name} has ${n} open work order(s) on this contract. They keep the contract. Remove the building?`)) return; save(c.buildingIds.filter((x) => x !== id), `Removed ${b.name}.`); }}><X size={13} />Remove</button></td>}
          </tr>); })}</tbody></table>
      {edit && (
        <div className="mt-3 flex flex-wrap gap-2 items-end">
          <label className="block"><span className="label">Add building</span>
            <select className="field mt-1 !w-auto" value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">{options.length ? "Choose…" : "No other buildings for this customer"}</option>{options.map((b) => <option key={b.id} value={b.id}>{b.name} — {b.address}</option>)}</select></label>
          <button className="btn btn-sm" disabled={!pick} onClick={() => { const b = L.building(Number(pick)); save([...c.buildingIds, Number(pick)], `Added ${b?.name}.`); setPick(""); }}><Plus size={13} />Add</button>
          {msg && <span role="status" className="text-[12.5px] text-ink-3 pb-1.5">{msg}</span>}
        </div>
      )}
    </div>
  );
}
