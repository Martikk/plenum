"use client";
import { NewBuildingButton } from "@/components/building-ui";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { Field, PageHeader } from "@/components/ui";
import { CardWarning, PastWork } from "@/components/wave9";
import { AccountIssueBanner } from "@/components/contract-parties";
import type { BillType, Role, Urgency } from "@/lib/types";
import { rolesFromContract } from "@/lib/logic";

/** Office: log a service call. Prefill with ?building=&equipment= (from an equipment page or QR code). */
function NewWO() {
  const s = useStore(); const router = useRouter(); const sp = useSearchParams();
  const eqPre = Number(sp.get("equipment")) || undefined;
  const bPre = Number(sp.get("building")) || s.equipment.find((e) => e.id === eqPre)?.buildingId || s.buildings[0]?.id || 0;
  const [buildingId, setBuildingId] = useState<number>(bPre);
  const contracts = useMemo(() => s.contracts.filter((c) => c.buildingIds.includes(buildingId) && c.active), [s.contracts, buildingId]);
  const [contractId, setContractId] = useState<number | "">("");
  const c = contracts.find((x) => x.id === contractId) ?? contracts.find((x) => x.type === "Service") ?? contracts[0];
  const [equipIds, setEquipIds] = useState<number[]>(eqPre ? [eqPre] : []);
  const [request, setRequest] = useState("");
  const [caller, setCaller] = useState("");
  const [urgency, setUrgency] = useState<Urgency>("Medium");
  const [po, setPo] = useState("");
  const [skill, setSkill] = useState("");
  const [callback, setCallback] = useState(false);
  const equip = s.equipment.filter((e) => e.buildingId === buildingId);
  const b = s.buildings.find((x) => x.id === buildingId) ?? s.buildings[0];
  const poVal = po.trim() || c?.poDefault || "";
  const poMissing = !!c?.poRequired && !poVal;
  const skills = [...new Set(s.people.flatMap((p) => p.skills ?? []))];

  const create = () => {
    if (!c) return;
    const roles: Role[] = [{ id: Date.now(), type: "Primary Tech", status: "Posted", ...(skill ? { skill: skill as Role["skill"] } : {}) },
      ...(() => { let n = Date.now(); return rolesFromContract(c, "new", () => ++n); })()];
    const id = s.createWorkOrder({
      kind: "WO", contractId: c.id, buildingId, orgId: b.orgId, equipmentIds: equipIds, urgency, billType: (c.allInclusive ? "Non-Billable All-Inclusive" : "Billable") as BillType,
      estimate: "Estimate", pricePending: false, po: poVal || undefined, caller: caller.trim() || undefined, customerRequest: request.trim(), callback: callback || undefined,
      roles, time: [], materials: [], quotedTime: [], quotedMaterials: [],
    });
    router.push(`/work-orders/view?id=${id}`);
  };

  if (!s.buildings.length) return <div className="max-w-xl"><PageHeader title="New work order" /><p className="text-ink-2">Add a customer, a building and a contract first (Organizations, Buildings, Contracts — or Settings → Import).</p></div>;
  return (
    <div className="max-w-5xl">
      <PageHeader title="New work order" sub="Log a service call. It lands in the dispatch backlog as a posted Primary Tech role." />
      <div className="grid lg:grid-cols-[1fr_340px] gap-4 items-start">
        <div className="card p-5 space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <Field label="Building"><div className="flex gap-2"><select className="field" value={buildingId} onChange={(e) => { setBuildingId(Number(e.target.value)); setContractId(""); setEquipIds([]); }}>
              {s.buildings.map((x) => <option key={x.id} value={x.id}>{x.name} — {x.address}, {x.city}</option>)}</select>
              <NewBuildingButton small onCreated={(nid) => { setBuildingId(nid); setContractId(""); setEquipIds([]); }} /></div></Field>
            <Field label="Contract" hint={!contracts.length ? "No active contract on this building — add one first" : undefined}><select className="field" value={c?.id ?? ""} onChange={(e) => setContractId(Number(e.target.value))}>
              {contracts.map((x) => <option key={x.id} value={x.id}>{x.type}-{x.serviceType} · #{x.id}</option>)}</select></Field>
          </div>
          {c && <AccountIssueBanner c={c} />}
          {c && <CardWarning c={c} />}
          <Field label="What's wrong *"><textarea className="field min-h-24" value={request} onChange={(e) => setRequest(e.target.value)} placeholder="As the caller described it" /></Field>
          <div className="grid md:grid-cols-3 gap-4">
            <Field label="Caller"><input className="field" value={caller} onChange={(e) => setCaller(e.target.value)} placeholder="Name, phone" /></Field>
            <Field label="Urgency"><select className="field" value={urgency} onChange={(e) => setUrgency(e.target.value as Urgency)}>{["High", "Medium", "Low"].map((u) => <option key={u}>{u}</option>)}</select></Field>
            <Field label={c?.poRequired ? "PO # (required)" : "PO #"} hint={c?.poNote}><input className="field font-mono" value={po} onChange={(e) => setPo(e.target.value)} placeholder={c?.poDefault ?? ""} style={poMissing ? { borderColor: "var(--danger)" } : undefined} /></Field>
          </div>
          <Field label="Equipment">
            <div className="flex flex-wrap gap-2">{equip.map((e) => (
              <label key={e.id} className="inline-flex items-center gap-1.5 text-[13px] px-2 py-1 rounded border border-line"><input type="checkbox" checked={equipIds.includes(e.id)} onChange={(ev) => setEquipIds(ev.target.checked ? [...equipIds, e.id] : equipIds.filter((x) => x !== e.id))} /><span className="font-mono">{e.tag}</span> {e.type}</label>))}
              {!equip.length && <span className="text-ink-3 text-[13px]">No units on file for this building.</span>}</div>
          </Field>
          <div className="grid md:grid-cols-2 gap-4 items-end">
            <Field label="Skill needed"><select className="field" value={skill} onChange={(e) => setSkill(e.target.value)}><option value="">Any</option>{skills.map((k) => <option key={k}>{k}</option>)}</select></Field>
            <label className="inline-flex items-center gap-2 pb-2"><input type="checkbox" checked={callback} onChange={(e) => setCallback(e.target.checked)} />Callback (return visit for the same problem)</label>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button className="btn btn-primary" disabled={!c || !request.trim() || poMissing} onClick={create}><Plus size={15} />Create work order</button>
            {poMissing && <span className="text-[13px]" style={{ color: "var(--danger)" }}>This contract requires a PO.</span>}
          </div>
        </div>
        <PastWork buildingId={buildingId} equipmentIds={equipIds} title="Recent work at this site" />
      </div>
    </div>
  );
}
export default function Page() { return <Suspense><NewWO /></Suspense>; }
