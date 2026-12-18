"use client";
import {useCan} from "@/lib/perms";
import { NewBuildingButton } from "@/components/building-ui";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { Field, PageHeader } from "@/components/ui";
import { CardWarning, PastWork } from "@/components/wave9";
import { AccountIssueBanner } from "@/components/contract-parties";
import { SKILLS, type BillType, type Role, type Urgency } from "@/lib/types";
import { buildingDefaultRoles, matchBuilding, nextFreeSlot, rolesFromContract } from "@/lib/logic";
import { useStaffLabel } from "@/components/wave8";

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
  const office=useCan()("office.records");
  const [pid,choose]=useState(Number(sp.get("project"))||0);
  const projects=office?s.projects.filter(p=>!["Done","Cancelled"].includes(p.status)&&p.woIds.length<500&&(!p.orgId||p.orgId===b?.orgId)):[];
  const project=projects.find(p=>p.id===pid);
  const mismatch=pid!==0&&!project;
  const poVal = po.trim() || c?.poDefault || "";
  const poMissing = !!c?.poRequired && !poVal;
  const skills = [...new Set([...SKILLS, ...s.people.flatMap((p) => p.skills ?? [])])].sort();
  // Building typeahead: words or * wildcards over name, address and city (T-50).
  const [bq, setBq] = useState(""); const [bOpen, setBOpen] = useState(false);
  const matches = bq.trim() ? s.buildings.filter((x) => !x.inactive && matchBuilding(bq, x)).slice(0, 8) : [];
  const pickBuilding = (nid: number) => { setBuildingId(nid); setContractId(""); setEquipIds([]); setBq(""); setBOpen(false); };
  // Optional: assign a tech and book the next free slot in the same step.
  const techs = s.people.filter((p) => p.kind === "staff" && (p.group === "Journeyman" || p.group === "Apprentice"));
  const staffLabel = useStaffLabel();
  const [assign, setAssign] = useState(false); const [techId, setTechId] = useState<number | "">(""); const [hours, setHours] = useState(2);
  const [when, setWhen] = useState("");
  const slot = techId ? nextFreeSlot(techId, s.workOrders, new Date(), hours) : null;
  const local = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const start = when || (slot ? local(slot.start) : "");

  const create = () => {
    if (!c||mismatch) return;
    const roles: Role[] = [{ id: Date.now(), type: "Primary Tech", status: "Posted", ...(skill ? { skill: skill as Role["skill"] } : {}) },
      ...(() => { let n = Date.now(); return rolesFromContract(c, "new", () => ++n); })()];
    { let n = Date.now() + 500; roles.push(...buildingDefaultRoles(s.people, buildingId, roles, () => ++n)); }
    const id = s.createWorkOrder({
      kind: "WO", contractId: c.id, buildingId, orgId: b.orgId, equipmentIds: equipIds, urgency, billType: (c.allInclusive ? "Non-Billable All-Inclusive" : "Billable") as BillType,
      estimate: "Estimate", pricePending: false, po: poVal || undefined, caller: caller.trim() || undefined, customerRequest: request.trim(), callback: callback || undefined,
      roles, time: [], materials: [], quotedTime: [], quotedMaterials: [],
    });
    if (assign && techId && start) {
      const st = new Date(start); s.scheduleRole(id, roles[0].id, techId, st.toISOString(), new Date(st.getTime() + hours * 36e5).toISOString());
    }
    if(project)s.saveProject({...project,woIds:[...project.woIds,id]});
    router.push(`/work-orders/view?id=${id}`);
  };

  if (!s.buildings.length) return <div className="max-w-xl"><PageHeader title="New work order" /><p className="text-ink-2">Add a customer, a building and a contract first (Organizations, Buildings, Contracts — or Settings → Import).</p></div>;
  return (
    <div className="max-w-5xl">
      <PageHeader title="New work order" sub="Log a service call. It lands in the dispatch backlog as a posted Primary Tech role." />
      <div className="grid lg:grid-cols-[1fr_340px] gap-4 items-start">
        <div className="card p-5 space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <Field label="Building" hint="Type part of the name or address; * matches anything (e.g. har*tower)."><div className="relative"><div className="flex gap-2">
              <input className="field" role="combobox" aria-expanded={bOpen && matches.length > 0} aria-controls="bmatch" aria-label="Find building" value={bOpen ? bq : `${b?.name ?? ""} — ${b?.address ?? ""}`}
                onFocus={() => { setBOpen(true); setBq(""); }} onBlur={() => setTimeout(() => setBOpen(false), 150)} onChange={(e) => { setBq(e.target.value); setBOpen(true); }}
                onKeyDown={(e) => { if (e.key === "Enter" && matches[0]) { e.preventDefault(); pickBuilding(matches[0].id); } }} />
              <NewBuildingButton small onCreated={(nid) => pickBuilding(nid)} /></div>
              {bOpen && matches.length > 0 && <ul id="bmatch" role="listbox" aria-label="Matching buildings" className="absolute z-20 left-0 right-0 mt-1 card shadow-pop py-1 max-h-72 overflow-auto">
                {matches.map((x) => <li key={x.id} role="presentation"><button type="button" role="option" aria-selected={x.id === buildingId} className="w-full text-left px-3 py-1.5 hover:bg-sunken text-[13.5px]" onMouseDown={(e) => e.preventDefault()} onClick={() => pickBuilding(x.id)}>
                  <span className="font-medium">{x.name}</span> <span className="text-ink-3">— {x.address}, {x.city}</span></button></li>)}</ul>}
              {bOpen && bq.trim() && !matches.length && <div className="text-[12.5px] text-ink-3 mt-1">No building matches “{bq}”.</div>}</div></Field>
            <Field label="Contract" hint={!contracts.length ? "No active contract on this building — add one first" : undefined}><select className="field" value={c?.id ?? ""} onChange={(e) => setContractId(Number(e.target.value))}>
              {contracts.map((x) => <option key={x.id} value={x.id}>{x.type}-{x.serviceType} · #{x.id}</option>)}</select></Field>
          </div>
          {c && <AccountIssueBanner c={c} />}
          {c && <CardWarning c={c} />}
          {office&&<Field label="Project"><select className="field" aria-label="Link to project" value={pid} onChange={e=>choose(Number(e.target.value))}>
          <option value={0}>Standalone service call</option>
          {mismatch&&<option value={pid}>Unavailable for this building</option>}
          {projects.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>
          {mismatch&&<p role="alert">Select an available project for this customer or a standalone call.</p>}</Field>}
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
          <div className="rounded-lg border border-line p-3 space-y-3">
            <label className="inline-flex items-center gap-2 font-medium"><input type="checkbox" checked={assign} onChange={(e) => setAssign(e.target.checked)} />Assign &amp; schedule now</label>
            {assign && <div className="grid md:grid-cols-3 gap-3">
              <Field label="Technician"><select className="field" value={techId} onChange={(e) => { setTechId(e.target.value ? Number(e.target.value) : ""); setWhen(""); }}>
                <option value="">— Pick —</option>{techs.map((p) => <option key={p.id} value={p.id}>{staffLabel(p)}</option>)}</select></Field>
              <Field label="Start" hint={slot && !when ? "Next free slot in working hours" : undefined}><input type="datetime-local" className="field" value={start} disabled={!techId} onChange={(e) => setWhen(e.target.value)} /></Field>
              <Field label="Hours"><input type="number" min={0.5} max={12} step={0.5} className="field num" value={hours} onChange={(e) => setHours(Math.max(0.5, Number(e.target.value) || 2))} /></Field>
            </div>}
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button className="btn btn-primary" disabled={mismatch || !c || !request.trim() || poMissing || (assign && !techId)} onClick={create}><Plus size={15} />{assign && techId ? "Create & schedule" : "Create work order"}</button>
            {poMissing && <span className="text-[13px]" style={{ color: "var(--danger)" }}>This contract requires a PO.</span>}
          </div>
        </div>
        <PastWork buildingId={buildingId} equipmentIds={equipIds} title="Recent work at this site" />
      </div>
    </div>
  );
}
export default function Page() { return <Suspense><NewWO /></Suspense>; }
