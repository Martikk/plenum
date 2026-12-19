"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { PERSONAS, useStore } from "@/lib/store";
import { Field, PageHeader } from "@/components/ui";
import {pricingDue} from "@/lib/pricing-due";
import { findPrice } from "@/lib/price";
import type { MaterialEntry, MaterialType, Urgency, Role } from "@/lib/types";

type Line = { type: MaterialType; item: string; qty: number; cost: string };

export default function Page() { return <Suspense><NewQuote /></Suspense>; }

/** Prefill from a link (?building=&equip=1,2&request=&issue=) — e.g. "Create quote" on an issue. */
function NewQuote() {
  const s = useStore();
  const sp = useSearchParams();
  const pre = { building: Number(sp.get("building")) || undefined, equip: (sp.get("equip") ?? "").split(",").map(Number).filter(Boolean), request: sp.get("request") ?? "", issue: Number(sp.get("issue")) || undefined };
  const router = useRouter();
  const me = s.people.find((p) => p.id === PERSONAS[s.persona].personId)!;
  const [buildingId, setBuildingId] = useState<number>(pre.building ?? s.buildings[0]?.id ?? 0);
  const contracts = useMemo(() => s.contracts.filter((c) => c.buildingIds.includes(buildingId) && c.active), [s.contracts, buildingId]);
  const [contractId, setContractId] = useState<number | "">("");
  const cid = contractId || contracts[0]?.id;
  const [equipIds, setEquipIds] = useState<number[]>(pre.equip);
  const [request, setRequest] = useState(pre.request);
  const [recommended, setRecommended] = useState("");
  const [hours, setHours] = useState(2);
  const [techs, setTechs] = useState(1);
  const [urgency, setUrgency] = useState<Urgency>("Medium");
  const [lines, setLines] = useState<Line[]>([{ type: "Parts", item: "", qty: 1, cost: "" }]);
  const [subtrade, setSubtrade] = useState({ need: false, what: "", cost: "" });
  const [choice, setCoordinator] = useState<number>(0);
  const [alertDays, setAlertDays] = useState(2);

  const office = s.people.filter(p=>p.kind==="staff"&&(p.group==="Office"||p.title==="Service Coordinator"));
  const coordinators = [...office].sort((a,b)=>Number(b.title==="Service Coordinator")-Number(a.title==="Service Coordinator"));
  const coordinator=choice||coordinators.find(p=>p.title==="Service Coordinator")?.id||0;
  const alertAt=pricingDue(new Date(),alertDays,s.timeOff);
  const equip = s.equipment.filter((e) => e.buildingId === buildingId);
  const missing = lines.filter((l) => l.item && l.cost === "").length + (subtrade.need && subtrade.cost === "" ? 1 : 0);
  const fieldStaff=s.people.filter(p=>p.kind==="staff"&&p.group!=="Office");
  const [techId,chooseTech]=useState(me && me.group!=="Office"?me.id:0);

  const invalid = !request.trim() || !contracts.some(c=>c.id===cid) || !techId || !Number.isInteger(techs) || techs<1 || techs>4 || hours<0 || equipIds.some(id=>!equip.some(e=>e.id===id));
  const submit = (needsPricing: boolean) => {
    if(invalid || (needsPricing&&!coordinators.some(p=>p.id===coordinator)))return;
    const b = s.buildings.find((b) => b.id === buildingId)!;
    const mats: MaterialEntry[] = lines.filter((l) => l.item).map((l, i) => ({ id: i + 1, type: l.type, item: l.item, qty: l.qty, unitCost: l.cost === "" ? null : Number(l.cost) }));
    if (subtrade.need) mats.push({ id: 99, type: "Subtrade", item: subtrade.what || "Subtrade", qty: 1, unitCost: subtrade.cost === "" ? null : Number(subtrade.cost) });
    const roles: Role[] = [{ id: Date.now(), type: "Primary Tech", personId: techId, status: "Complete" }];
    if (needsPricing) roles.push({ id: Date.now() + 1, type: "Service Coordinator", personId: coordinator, status: "Assigned", instruction: "Source and price missing materials / subtrade" });

    const id = s.createQuote({
      kind: "QO", contractId: cid!, buildingId, orgId: b.orgId, equipmentIds: equipIds, urgency, billType: "Billable", estimate: "Firm Price",
      pricePending: needsPricing, customerRequest: request, workRecommended: recommended, quoteStatus: needsPricing ? "Pricing" : "Draft",
      pricingAlertAt: needsPricing ? alertAt.toISOString() : undefined,
      roles, quotedTime: Array.from({ length: techs }, (_, i) => ({ id: i + 1, personId: techId, hours, type: "Regular" as const })),
      time: [], quotedMaterials: mats, materials: [],
    });
    if (pre.issue) { const iss = s.issues.find((x) => x.id === pre.issue); if (iss) s.saveIssue({ ...iss, quoteId: id, status: iss.status === "Open" ? "In progress" : iss.status }); }
    router.push(`/work-orders/view?id=${id}`);
  };

  if (!s.buildings.length) return <div className="max-w-xl"><PageHeader title="New quote" /><p className="text-ink-2">Add a customer, a building and a contract first (Organizations, Buildings, Contracts — or Settings → Import).</p></div>;
  return (
    <div className="max-w-4xl">
      <PageHeader title="New quote" sub="Tech-initiated. Fill what you know; leave unknown costs blank and the Service Coordinator will price them." />
      <div className="card p-5 space-y-5">
        <section className="grid md:grid-cols-2 gap-4">
          <Field label="Building address">
            <select className="field" value={buildingId} onChange={(e) => { setBuildingId(Number(e.target.value)); setContractId(""); setEquipIds([]); }}>
              {s.buildings.map((b) => <option key={b.id} value={b.id}>{b.name} — {b.address}, {b.city}</option>)}
            </select>
          </Field>
          <Field label="Contract" hint={contracts.length === 0 ? "No active contract on this building" : undefined}>
            <select className="field" value={cid ?? ""} onChange={(e) => setContractId(Number(e.target.value))}>
              {contracts.map((c) => <option key={c.id} value={c.id}>{c.type}-{c.serviceType} · #{c.id}</option>)}
            </select>
          </Field>
          <Field label="Customer request" className="md:col-span-2"><textarea className="field" value={request} onChange={(e) => setRequest(e.target.value)} placeholder="What the customer reported" /></Field>
          <Field label="Equipment to be serviced" className="md:col-span-2">
            <div className="flex flex-wrap gap-2">
              {equip.length === 0 && <span className="text-ink-3">No equipment on file for this building.</span>}
              {equip.map((e) => (
                <label key={e.id} className="inline-flex items-center gap-2 h-8 px-3 rounded-md border border-line-strong cursor-pointer has-[:checked]:bg-primary-soft has-[:checked]:border-primary">
                  <input type="checkbox" checked={equipIds.includes(e.id)} onChange={(ev) => setEquipIds(ev.target.checked ? [...equipIds, e.id] : equipIds.filter((x) => x !== e.id))} />
                  <span className="font-mono text-[12px]">{e.tag}</span> {e.type}
                </label>
              ))}
            </div>
          </Field>
          <Field label="Estimating technician" hint="Choose whose labour rate to use for the estimate">
            <select className="field" value={techId} onChange={e=>chooseTech(Number(e.target.value))}>
              <option value={0}>Choose technician…</option>
              {fieldStaff.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <Field label="Work recommended" className="md:col-span-2"><textarea className="field" value={recommended} onChange={(e) => setRecommended(e.target.value)} /></Field>
        </section>

        <section className="grid grid-cols-3 gap-4 max-w-md">
          <Field label="Hours per tech"><input type="number" step="0.5" className="field num" value={hours} onChange={(e) => setHours(Number(e.target.value))} /></Field>
          <Field label="Techs"><input type="number" min={1} max={4} className="field num" value={techs} onChange={(e) => setTechs(Number(e.target.value))} /></Field>
          <Field label="Urgency"><select className="field" value={urgency} onChange={(e) => setUrgency(e.target.value as Urgency)}><option>High</option><option>Medium</option><option>Low</option></select></Field>
        </section>

        <section>
          <div className="label mb-1.5">Materials specification</div>
          <div className="space-y-2">
            {lines.map((l, i) => (
              <div key={i} className="flex flex-wrap gap-2 items-center">
                <select className="field !w-36" aria-label={`Line ${i + 1} type`} value={l.type} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, type: e.target.value as MaterialType } : x)))}>
                  {["Equipment", "Materials", "Parts", "Supplies", "Refrigerant Purchased", "Other"].map((t) => <option key={t}>{t}</option>)}
                </select>
                <input className="field flex-1 min-w-48" list="pricebook-q" placeholder="Spec, size, model (or pick from price book)" value={l.item} onChange={(e) => { const hit = findPrice(s.priceBook, e.target.value); setLines(lines.map((x, j) => (j === i ? (hit ? { ...x, item: hit.name, type: hit.type, cost: String(hit.unitCost) } : { ...x, item: e.target.value }) : x))); }} />
                <input type="number" className="field !w-16 num" aria-label={`Line ${i + 1} quantity`} value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)))} />
                <input type="number" className="field !w-28 num" placeholder="Cost if known" value={l.cost} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, cost: e.target.value } : x)))} />
                <button className="btn btn-ghost !px-2" aria-label="Remove line" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
              </div>
            ))}
            <button className="btn btn-sm" onClick={() => setLines([...lines, { type: "Parts", item: "", qty: 1, cost: "" }])}><Plus size={14} />Line</button>
            <datalist id="pricebook-q">{s.priceBook.map((p) => <option key={p.id} value={p.name} />)}</datalist>
          </div>
        </section>

        <section className="flex flex-wrap gap-3 items-end">
          <label className="inline-flex items-center gap-2 h-8"><input type="checkbox" checked={subtrade.need} onChange={(e) => setSubtrade({ ...subtrade, need: e.target.checked })} />Subtrade required</label>
          {subtrade.need && <>
            <input className="field !w-64" placeholder="e.g. crane lift, electrician" value={subtrade.what} onChange={(e) => setSubtrade({ ...subtrade, what: e.target.value })} />
            <input type="number" className="field !w-32 num" placeholder="Cost if known" value={subtrade.cost} onChange={(e) => setSubtrade({ ...subtrade, cost: e.target.value })} />
          </>}
        </section>

        <section className="rounded-lg p-4 bg-sunken/60 border border-line grid md:grid-cols-[1fr_auto] gap-4 items-end">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Service Coordinator for pricing">
              <select className="field" value={coordinator} onChange={(e) => setCoordinator(Number(e.target.value))}><option value={0}>Select a coordinator</option>{coordinators.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
            </Field>
            <Field label="Alert me if pricing isn't done in" hint={"Pricing reminder · "+alertAt.toLocaleDateString("en-CA",{weekday:"short",month:"short",day:"numeric"})}>
              <select className="field" value={alertDays} onChange={(e) => setAlertDays(Number(e.target.value))}>{[1, 2, 3, 5].map((d) => <option key={d} value={d}>{d} business day{d > 1 ? "s" : ""}</option>)}</select>
            </Field>
          </div>
          <div className="flex gap-2">
            <button className="btn" disabled={invalid} onClick={() => submit(false)}>Save draft</button>
            <button className="btn btn-primary" disabled={invalid||!coordinator} onClick={() => submit(true)}>Request pricing{missing ? ` (${missing})` : ""}</button>
          </div>
        </section>
      </div>
    </div>
  );
}
