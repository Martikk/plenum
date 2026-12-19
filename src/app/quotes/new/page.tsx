"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { SitePicker, EquipmentPicker } from "@/components/site-picker";
import { useCan } from "@/lib/perms";
import { Plus, Trash2 } from "lucide-react";
import { PERSONAS, useStore } from "@/lib/store";
import { Field, PageHeader } from "@/components/ui";
import { pricingDue } from "@/lib/pricing-due";
import { findPrice } from "@/lib/price";
import type { MaterialEntry, MaterialType, Urgency, Role } from "@/lib/types";

type Line = { type: MaterialType; item: string; qty: number; cost: string };

export default function Page() {
  return (
    <Suspense>
      <NewQuote />
    </Suspense>
  );
}

/** Prefill from a link (?building=&equip=1,2&request=&issue=) — e.g. "Create quote" on an issue. */
function NewQuote() {
  const s = useStore();
  const sp = useSearchParams();
  const pre = {
    building: Number(sp.get("building")) || undefined,
    equip: (sp.get("equip") ?? "").split(",").map(Number).filter(Boolean),
    request: sp.get("request") ?? "",
    issue: Number(sp.get("issue")) || undefined,
  };
  const router = useRouter();
  const me = s.people.find((p) => p.id === PERSONAS[s.persona].personId)!;
  const [buildingId, setBuildingId] = useState<number>(pre.building ?? 0);
  const contracts = useMemo(
    () =>
      s.contracts.filter((c) => c.buildingIds.includes(buildingId) && c.active),
    [s.contracts, buildingId],
  );
  const [contractId, setContractId] = useState<number | "">("");
  const cid =
    contractId || (contracts.length === 1 ? contracts[0].id : undefined);
  const building = s.buildings.find((b) => b.id === buildingId && !b.inactive);
  const office = useCan()("office.records");
  const field = s.persona === "tech" && !office;
  const [equipIds, setEquipIds] = useState<number[]>(pre.equip);
  const [request, setRequest] = useState(pre.request);
  const [recommended, setRecommended] = useState("");
  const [hours, setHours] = useState<number | "">("");
  const [techs, setTechs] = useState(1);
  const [urgency, setUrgency] = useState<Urgency>("Medium");
  const [lines, setLines] = useState<Line[]>([
    { type: "Parts", item: "", qty: 1, cost: "" },
  ]);
  const [subtrade, setSubtrade] = useState({ need: false, what: "", cost: "" });
  const [choice, setCoordinator] = useState<number>(0);
  const [alertDays, setAlertDays] = useState(2);

  const officeStaff = s.people.filter(
    (p) =>
      p.kind === "staff" &&
      !p.anonymizedAt &&
      (p.group === "Office" || p.title === "Service Coordinator"),
  );
  const coordinators = [...officeStaff].sort(
    (a, b) =>
      Number(b.title === "Service Coordinator") -
      Number(a.title === "Service Coordinator"),
  );
  const coordinator = choice;
  const alertAt = pricingDue(new Date(), alertDays, s.timeOff);
  const equip = s.equipment.filter((e) => e.buildingId === buildingId);
  const missing =
    lines.filter((l) => l.item.trim() && !Number(l.cost)).length +
    (subtrade.need && !Number(subtrade.cost) ? 1 : 0);
  const fieldStaff = s.people.filter(
    (p) => p.kind === "staff" && !p.anonymizedAt && p.group !== "Office",
  );
  const [techId, chooseTech] = useState(
    field && me && me.group !== "Office" ? me.id : 0,
  );

  const labour = Number(hours);
  const issues = [
    !building && "Choose a building",
    pre.issue &&
      pre.building &&
      buildingId !== pre.building &&
      "Use the building from the original issue",
    building &&
      !contracts.some((c) => c.id === cid) &&
      "Choose an active contract",
    !request.trim() && "Describe the request",
    equipIds.some((id) => !equip.some((e) => e.id === id)) &&
      "Remove unavailable equipment",
    (field || labour > 0) &&
      !fieldStaff.some((p) => p.id === techId) &&
      "Select an estimating technician",
    (!Number.isInteger(techs) || techs < 1 || techs > 4) &&
      "Use 1 to 4 technicians",
    (labour < 0 || labour > 1000) && "Use 0 to 1,000 hours",
    lines.some((l) =>
      l.item.trim()
        ? l.qty <= 0 || Number(l.cost) < 0
        : l.cost !== "" || l.qty !== 1,
    ) && "Check material names, quantities and costs",
    subtrade.need &&
      (!subtrade.what.trim() || Number(subtrade.cost) < 0) &&
      "Describe the subcontract and check its cost",
  ].filter(Boolean);
  const [saving, setSaving] = useState(false);
  const invalid = saving || issues.length > 0;
  const submit = (needsPricing: boolean) => {
    if (
      invalid ||
      (needsPricing && !coordinators.some((p) => p.id === coordinator))
    )
      return;
    setSaving(true);
    const b = s.buildings.find((b) => b.id === buildingId)!;
    const mats: MaterialEntry[] = lines
      .filter((l) => l.item.trim())
      .map((l, i) => ({
        id: i + 1,
        type: l.type,
        item: l.item.trim(),
        qty: l.qty,
        unitCost: l.cost === "" ? null : Number(l.cost),
      }));
    if (subtrade.need)
      mats.push({
        id: mats.length + 1,
        type: "Subtrade",
        item: subtrade.what || "Subtrade",
        qty: 1,
        unitCost: subtrade.cost === "" ? null : Number(subtrade.cost),
      });
    const roles: Role[] = techId
      ? [
          {
            id: Date.now(),
            type: "Primary Tech",
            personId: techId,
            status: "Complete",
          },
        ]
      : [];
    if (needsPricing)
      roles.push({
        id: Date.now() + 1,
        type: "Service Coordinator",
        personId: coordinator,
        status: "Assigned",
        instruction: "Source and price missing materials / subtrade",
      });

    const id = s.createQuote({
      kind: "QO",
      contractId: cid!,
      buildingId,
      orgId: b.orgId,
      equipmentIds: equipIds,
      urgency,
      billType: "Billable",
      estimate: "Firm Price",
      pricePending: needsPricing,
      customerRequest: request,
      workRecommended: recommended,
      quoteStatus: needsPricing ? "Pricing" : "Draft",
      pricingAlertAt: needsPricing ? alertAt.toISOString() : undefined,
      roles,
      quotedTime: Array.from({ length: labour > 0 ? techs : 0 }, (_, i) => ({
        id: i + 1,
        personId: techId,
        hours: labour,
        type: "Regular" as const,
      })),
      time: [],
      quotedMaterials: mats,
      materials: [],
    });
    if (pre.issue) {
      const iss = s.issues.find((x) => x.id === pre.issue);
      if (iss)
        s.saveIssue({
          ...iss,
          quoteId: id,
          status: iss.status === "Open" ? "In progress" : iss.status,
        });
    }
    router.push(`/work-orders/view?id=${id}`);
  };

  if (!s.buildings.length)
    return (
      <div className="max-w-xl">
        <PageHeader title="New quote" />
        <p className="text-ink-2">
          Add a customer, a building and a contract first (Organizations,
          Buildings, Contracts — or Settings → Import).
        </p>
      </div>
    );
  return (
    <div className="max-w-6xl min-w-0">
      <PageHeader
        title="New quote"
        sub={
          field
            ? "Describe the work on site. You can ask the office to price missing items."
            : "Choose a site and describe the work. Save a draft or ask a coordinator to finish pricing."
        }
      />
      <div className="grid xl:grid-cols-[minmax(0,1fr)_19rem] gap-4 items-start">
        <div className="card min-w-0 p-4 sm:p-5 space-y-5">
          <section className="grid md:grid-cols-2 gap-4">
            <SitePicker
              value={buildingId}
              onChange={(id) => {
                setBuildingId(id);
                setContractId("");
                setEquipIds([]);
              }}
            />
            <Field
              label="Contract"
              className="min-w-0"
              hint={
                building && !contracts.length
                  ? "No active contract. Ask the office to link one."
                  : contracts.length > 1 && !cid
                    ? "Select the service for this quote."
                    : undefined
              }
            >
              <select
                className="field"
                aria-label="Contract"
                disabled={!contracts.length}
                value={cid ?? ""}
                onChange={(e) => setContractId(Number(e.target.value) || "")}
              >
                {!cid && (
                  <option value="">
                    {building ? "Select contract" : "Choose a building first"}
                  </option>
                )}
                {contracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.serviceType} · {c.type} #{c.id}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Customer request" className="md:col-span-2">
              <textarea
                className="field"
                value={request}
                onChange={(e) => setRequest(e.target.value)}
                placeholder="What the customer reported"
              />
            </Field>
            {building && (
              <div className="md:col-span-2">
                <EquipmentPicker
                  key={buildingId}
                  items={equip}
                  value={equipIds}
                  onChange={setEquipIds}
                />
              </div>
            )}
            <Field label="Work recommended" className="md:col-span-2">
              <textarea
                className="field"
                value={recommended}
                onChange={(e) => setRecommended(e.target.value)}
                placeholder="Scope, exclusions and access requirements"
              />
            </Field>
          </section>
          <section className="grid md:grid-cols-2 gap-4 border-t border-line pt-4">
            <Field
              label="Estimating technician"
              hint="Required for labour. This does not book a visit."
            >
              <select
                className="field"
                value={techId}
                onChange={(e) => chooseTech(Number(e.target.value))}
              >
                <option value={0}>Choose technician…</option>
                {fieldStaff.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-3 gap-2">
              <Field label="Hours per tech">
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  placeholder="Optional"
                  className="field num"
                  value={hours}
                  onChange={(e) =>
                    setHours(
                      e.target.value === "" ? "" : Number(e.target.value),
                    )
                  }
                />
              </Field>
              <Field label="Techs">
                <input
                  type="number"
                  min={1}
                  max={4}
                  className="field num"
                  value={techs}
                  onChange={(e) => setTechs(Number(e.target.value))}
                />
              </Field>
              <Field label="Urgency">
                <select
                  className="field"
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value as Urgency)}
                >
                  <option>High</option>
                  <option>Medium</option>
                  <option>Low</option>
                </select>
              </Field>
            </div>
          </section>

          <section>
            <div className="label mb-1.5">Materials and equipment</div>
            <p className="mb-2 text-sm text-ink-2">
              Enter quantity and unit cost in CAD. Leave unknown prices blank.
            </p>
            <div className="space-y-2">
              {lines.map((l, i) => (
                <div key={i} className="flex flex-wrap gap-2 items-center">
                  <select
                    className="field !w-36"
                    aria-label={`Line ${i + 1} type`}
                    value={l.type}
                    onChange={(e) =>
                      setLines(
                        lines.map((x, j) =>
                          j === i
                            ? { ...x, type: e.target.value as MaterialType }
                            : x,
                        ),
                      )
                    }
                  >
                    {[
                      "Equipment",
                      "Materials",
                      "Parts",
                      "Supplies",
                      "Refrigerant Purchased",
                      "Other",
                    ].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                  <input
                    className="field flex-1 min-w-48"
                    list="pricebook-q"
                    aria-label={"Line " + (i + 1) + " item"}
                    placeholder="Item or price book search"
                    value={l.item}
                    onChange={(e) => {
                      const hit = findPrice(s.priceBook, e.target.value);
                      setLines(
                        lines.map((x, j) =>
                          j === i
                            ? hit
                              ? {
                                  ...x,
                                  item: hit.name,
                                  type: hit.type,
                                  cost: String(hit.unitCost),
                                }
                              : {
                                  ...x,
                                  item: e.target.value,
                                  cost: findPrice(s.priceBook, x.item)
                                    ? ""
                                    : x.cost,
                                }
                            : x,
                        ),
                      );
                    }}
                  />
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="field !w-16 num"
                    aria-label={`Line ${i + 1} quantity`}
                    value={l.qty}
                    onChange={(e) =>
                      setLines(
                        lines.map((x, j) =>
                          j === i ? { ...x, qty: Number(e.target.value) } : x,
                        ),
                      )
                    }
                  />
                  <input
                    type="number"
                    aria-label={"Line " + (i + 1) + " unit cost"}
                    min="0"
                    step="any"
                    className="field !w-28 num"
                    placeholder="Unit cost"
                    value={l.cost}
                    onChange={(e) =>
                      setLines(
                        lines.map((x, j) =>
                          j === i ? { ...x, cost: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <button
                    className="btn btn-ghost !px-2"
                    aria-label="Remove line"
                    onClick={() => setLines(lines.filter((_, j) => j !== i))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <button
                className="btn btn-sm"
                onClick={() =>
                  setLines([
                    ...lines,
                    { type: "Parts", item: "", qty: 1, cost: "" },
                  ])
                }
              >
                <Plus size={14} />
                Add item
              </button>
              <datalist id="pricebook-q">
                {s.priceBook.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </div>
          </section>

          <section className="flex flex-wrap gap-3 items-end">
            <label className="inline-flex items-center gap-2 h-8">
              <input
                type="checkbox"
                checked={subtrade.need}
                onChange={(e) =>
                  setSubtrade({ ...subtrade, need: e.target.checked })
                }
              />
              Subtrade required
            </label>
            {subtrade.need && (
              <>
                <input
                  className="field !w-64"
                  placeholder="e.g. crane lift, electrician"
                  value={subtrade.what}
                  onChange={(e) =>
                    setSubtrade({ ...subtrade, what: e.target.value })
                  }
                />
                <input
                  type="number"
                  className="field !w-32 num"
                  placeholder="Unit cost"
                  value={subtrade.cost}
                  onChange={(e) =>
                    setSubtrade({ ...subtrade, cost: e.target.value })
                  }
                />
              </>
            )}
          </section>
        </div>
        <section className="card p-4 space-y-4 xl:sticky xl:top-16">
          <h2 className="font-semibold">Quote summary</h2>
          <dl className="text-sm space-y-2">
            <div className="flex justify-between">
              <dt>Equipment</dt>
              <dd>{equipIds.length} selected</dd>
            </div>
            <div className="flex justify-between">
              <dt>Labour</dt>
              <dd>
                {labour && techs
                  ? labour * techs + " crew hours"
                  : "Not included"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt>Items to price</dt>
              <dd>{missing}</dd>
            </div>
          </dl>
          {invalid && (
            <p className="text-sm text-ink-2" role="status">
              {issues.join(" · ")}
            </p>
          )}
          <button
            className="btn btn-primary w-full"
            disabled={invalid}
            onClick={() => submit(false)}
          >
            Save draft
          </button>
          <p className="text-xs text-ink-2">
            Saving a draft does not send it to the customer.
          </p>
          <div className="space-y-3 border-t border-line pt-4">
            <Field label="Service Coordinator for pricing">
              <select
                className="field"
                value={coordinator}
                onChange={(e) => setCoordinator(Number(e.target.value))}
              >
                <option value={0}>Select a coordinator</option>
                {coordinators.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Remind me after"
              hint={
                "Pricing reminder · " +
                alertAt.toLocaleDateString("en-CA", {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                })
              }
            >
              <select
                className="field"
                value={alertDays}
                onChange={(e) => setAlertDays(Number(e.target.value))}
              >
                {[1, 2, 3, 5].map((d) => (
                  <option key={d} value={d}>
                    {d} business day{d > 1 ? "s" : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="flex gap-2">
            <button
              className="btn w-full"
              disabled={invalid || !coordinator}
              onClick={() => submit(true)}
            >
              Request pricing{missing ? ` (${missing})` : ""}
            </button>
          </div>
          {!coordinator && (
            <p className="text-xs text-ink-2">
              Select a coordinator to request pricing.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
