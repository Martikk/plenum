"use client";
import { useCan } from "@/lib/perms";
import { SitePicker, EquipmentPicker } from "@/components/site-picker";
import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { Field, PageHeader } from "@/components/ui";
import { CardWarning, PastWork } from "@/components/wave9";
import { AccountIssueBanner } from "@/components/contract-parties";
import { SKILLS, type BillType, type Role, type Urgency } from "@/lib/types";
import {
  buildingDefaultRoles,
  offDuring,
  nextFreeSlot,
  rolesFromContract,
} from "@/lib/logic";
import { useStaffLabel } from "@/components/wave8";

/** Office: log a service call. Prefill with ?building=&equipment= (from an equipment page or QR code). */
function local(d: Date) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
}
function NewWO() {
  const s = useStore();
  const router = useRouter();
  const sp = useSearchParams();
  const eqPre = Number(sp.get("equipment")) || undefined;
  const bPre =
    Number(sp.get("building")) ||
    s.equipment.find((e) => e.id === eqPre)?.buildingId ||
    0;
  const [buildingId, setBuildingId] = useState<number>(bPre);
  const contracts = useMemo(
    () =>
      s.contracts.filter((c) => c.buildingIds.includes(buildingId) && c.active),
    [s.contracts, buildingId],
  );
  const [contractId, setContractId] = useState<number | "">("");
  const c =
    contracts.find((x) => x.id === contractId) ??
    (contracts.length === 1 && !contractId ? contracts[0] : undefined);
  const [equipIds, setEquipIds] = useState<number[]>(eqPre ? [eqPre] : []);
  const [request, setRequest] = useState("");
  const [caller, setCaller] = useState("");
  const [urgency, setUrgency] = useState<Urgency>("Medium");
  const [po, setPo] = useState("");
  const [skill, setSkill] = useState("");
  const [callback, setCallback] = useState(false);
  const equip = s.equipment.filter((e) => e.buildingId === buildingId);
  const b = s.buildings.find((x) => x.id === buildingId);
  const can = useCan();
  const office = can("office.records");
  const schedule = can("schedule.others");
  const [pid, choose] = useState(Number(sp.get("project")) || 0);
  const projects = office
    ? s.projects.filter(
        (p) =>
          !["Done", "Cancelled"].includes(p.status) &&
          p.woIds.length < 500 &&
          (!p.orgId || p.orgId === b?.orgId),
      )
    : [];
  const project = projects.find((p) => p.id === pid);
  const mismatch = pid !== 0 && !project;
  const poVal = po.trim() || c?.poDefault?.trim() || "";
  const poMissing = !!c?.poRequired && !poVal;
  const skills = [
    ...new Set([...SKILLS, ...s.people.flatMap((p) => p.skills ?? [])]),
  ].sort();
  const pickBuilding = (nid: number) => {
    if (nid === buildingId) return;
    setBuildingId(nid);
    setContractId("");
    setEquipIds([]);
    setPo("");
  };
  const staleEquipment = equipIds.some((id) => !equip.some((e) => e.id === id));
  // Optional: assign a tech and book the next free slot in the same step.
  const techs = s.people.filter(
    (p) =>
      p.kind === "staff" &&
      !p.anonymizedAt &&
      (p.group === "Journeyman" || p.group === "Apprentice"),
  );
  const staffLabel = useStaffLabel();
  const [assign, setAssign] = useState(false);
  const [techId, setTechId] = useState<number | "">("");
  const [duration, setDuration] = useState("2");
  const [when, setWhen] = useState<string | null>(null);
  const hours = Number(duration);
  const validHours = hours >= 0.5 && hours <= 12 && Number.isInteger(hours * 2);
  const technician = techs.find((t) => t.id === techId);
  const [ack, setAck] = useState("");
  const [saving, setSaving] = useState(false);
  // Longer visits require a manual start outside the standard 08:00–16:00 shift.
  const suggested = useMemo(() => {
    if (!assign || !techId || !validHours || hours > 8) return "";
    const active = s.workOrders.filter((w) => !w.closed && !w.voided);
    let from = new Date();
    for (let n = 0; n < 16; n++) {
      const date = new Date(nextFreeSlot(techId, active, from, hours).start);
      const mins = date.getHours() * 60 + date.getMinutes();
      const off = offDuring(
        s.timeOff,
        techId,
        local(date).slice(0, 10),
        mins,
        mins + hours * 60,
      );
      if (!off) return local(date);
      from = new Date(off.end + "T" + (off.endTime || "00:00"));
      if (!off.endTime) from.setDate(from.getDate() + 1);
      if (!Number.isFinite(+from)) return "";
    }
    return "";
  }, [assign, techId, validHours, hours, s.workOrders, s.timeOff]);
  const start = when ?? suggested;
  const begin = new Date(start);
  const finish = new Date(+begin + hours * 3600000);
  const validStart =
    Number.isFinite(+begin) &&
    Number.isFinite(+finish) &&
    local(begin) === start;
  const warnings: string[] = [];
  if (assign && techId && validHours && validStart) {
    const day = start.slice(0, 10),
      last = local(finish).slice(0, 10);
    const mins = begin.getHours() * 60 + begin.getMinutes(),
      until = finish.getHours() * 60 + finish.getMinutes();
    if (
      offDuring(s.timeOff, techId, day, mins, day === last ? until : 1440) ||
      (day !== last &&
        until > 0 &&
        offDuring(s.timeOff, techId, last, 0, until))
    )
      warnings.push("This visit overlaps approved time off or a holiday.");
    const booked = s.workOrders.find(
      (w) =>
        !w.closed &&
        !w.voided &&
        w.roles.some(
          (r) =>
            r.personId === techId &&
            r.start &&
            r.end &&
            r.status !== "Declined" &&
            r.status !== "Complete" &&
            Date.parse(r.start) < +finish &&
            Date.parse(r.end) > +begin,
        ),
    );
    if (booked) warnings.push("Overlaps booking #" + booked.id + ".");
    if (skill && !technician?.skills?.some((k) => k === skill))
      warnings.push("This skill is not listed for the technician.");
  }
  const acknowledgement = JSON.stringify([
    techId,
    start,
    hours,
    skill,
    warnings,
  ]);
  const missing =
    !b || b.inactive
      ? "Choose an active building."
      : !c
        ? "Select an active contract."
        : mismatch
          ? "Check the project for this customer."
          : staleEquipment
            ? "Remove equipment outside this building."
            : !request.trim()
              ? "Describe the service request."
              : poMissing
                ? "This contract requires a PO."
                : assign && (!schedule || !technician)
                  ? "Choose a technician."
                  : assign && !validHours
                    ? "Enter 0.5 to 12 hours in half-hour steps."
                    : assign && !validStart
                      ? "Enter a valid start time."
                      : warnings.length && ack !== acknowledgement
                        ? "Review scheduling conflicts before booking."
                        : "";
  const create = () => {
    if (!b || !c || missing || saving) return;
    setSaving(true);
    const roles: Role[] = [
      {
        id: Date.now(),
        type: "Primary Tech",
        status: "Posted",
        ...(skill ? { skill: skill as Role["skill"] } : {}),
      },
      ...(() => {
        let n = Date.now();
        return rolesFromContract(c, "new", () => ++n);
      })(),
    ];
    {
      let n = Date.now() + 500;
      roles.push(
        ...buildingDefaultRoles(s.people, buildingId, roles, () => ++n),
      );
    }
    const id = s.createWorkOrder({
      kind: "WO",
      contractId: c.id,
      buildingId,
      orgId: b.orgId,
      equipmentIds: equipIds,
      urgency,
      billType: (c.allInclusive
        ? "Non-Billable All-Inclusive"
        : "Billable") as BillType,
      estimate: "Estimate",
      pricePending: false,
      po: poVal || undefined,
      caller: caller.trim() || undefined,
      customerRequest: request.trim(),
      callback: callback || undefined,
      roles,
      time: [],
      materials: [],
      quotedTime: [],
      quotedMaterials: [],
    });
    if (assign && techId && start) {
      const st = new Date(start);
      s.scheduleRole(
        id,
        roles[0].id,
        techId,
        st.toISOString(),
        new Date(st.getTime() + hours * 36e5).toISOString(),
      );
    }
    if (project) s.saveProject({ ...project, woIds: [...project.woIds, id] });
    router.push(`/work-orders/view?id=${id}`);
  };

  if (!office)
    return (
      <div>
        <PageHeader title="New work order" />
        <p>Ask dispatch to open a service call for this site.</p>
      </div>
    );
  return (
    <div className="max-w-6xl min-w-0">
      <PageHeader
        title="New work order"
        sub={
          schedule
            ? "Choose a site and describe the request. Dispatch can assign it later or you can book a visit now."
            : "Choose a site and describe the request for dispatch."
        }
      />
      <div className="grid xl:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
        <div className="card min-w-0 p-3 sm:p-5 space-y-4">
          <SitePicker value={buildingId} onChange={pickBuilding} />
          {!!buildingId && (!b || b.inactive) && (
            <p role="alert">
              This site is unavailable. Select another building.
            </p>
          )}
          {b && !b.inactive && (
            <>
              <div className="grid md:grid-cols-2 gap-4">
                <Field
                  className="min-w-0"
                  label="Contract"
                  hint={
                    !contracts.length
                      ? "No active contract for this site. Add one in Contracts first."
                      : c?.allInclusive
                        ? "All-inclusive service · Non-billable"
                        : c
                          ? "Billable service"
                          : undefined
                  }
                >
                  <select
                    required
                    className="field"
                    disabled={!contracts.length}
                    value={c?.id ?? ""}
                    onChange={(e) => {
                      setContractId(Number(e.target.value));
                      setPo("");
                    }}
                  >
                    {(!c || contracts.length > 1) && (
                      <option value="" disabled>
                        {contracts.length
                          ? "Choose a contract"
                          : "No active contracts"}
                      </option>
                    )}
                    {contracts.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.type} · {x.serviceType} · #{x.id}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field
                  className="min-w-0"
                  label={c?.poRequired ? "PO # (required)" : "PO #"}
                  hint={[
                    c?.poNote,
                    c?.poDefault && !po.trim()
                      ? "Using contract PO " + c.poDefault
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                >
                  <input
                    className="field font-mono"
                    value={po}
                    onChange={(e) => setPo(e.target.value)}
                    disabled={!c}
                    required={poMissing}
                    placeholder={c?.poDefault || "Customer PO number"}
                  />
                </Field>
              </div>
              {c && <AccountIssueBanner c={c} />}
              {c && <CardWarning c={c} />}
              {office && (
                <Field label="Project">
                  <select
                    className="field"
                    aria-label="Link to project"
                    value={pid}
                    onChange={(e) => choose(Number(e.target.value))}
                  >
                    <option value={0}>Standalone service call</option>
                    {mismatch && (
                      <option value={pid}>Unavailable for this building</option>
                    )}
                    {projects.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                  {mismatch && (
                    <p role="alert">
                      Select an available project for this customer or a
                      standalone call.
                    </p>
                  )}
                </Field>
              )}
            </>
          )}
          <Field label="What's wrong *">
            <textarea
              className="field min-h-24"
              required
              value={request}
              onChange={(e) => setRequest(e.target.value)}
              placeholder="As the caller described it"
            />
          </Field>
          <div className="grid md:grid-cols-[2fr_1fr] gap-4">
            <Field label="Caller">
              <input
                className="field"
                value={caller}
                onChange={(e) => setCaller(e.target.value)}
                placeholder="Name, phone"
              />
            </Field>
            <Field label="Urgency">
              <select
                className="field"
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as Urgency)}
              >
                {["High", "Medium", "Low"].map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </Field>
          </div>
          {b && !b.inactive && (
            <EquipmentPicker
              key={buildingId}
              items={equip}
              value={equipIds}
              onChange={setEquipIds}
            />
          )}
          {staleEquipment && (
            <button
              className="btn"
              onClick={() =>
                setEquipIds(
                  equipIds.filter((id) => equip.some((e) => e.id === id)),
                )
              }
            >
              Remove unavailable equipment
            </button>
          )}
          <div className="grid md:grid-cols-2 gap-4 items-end">
            <Field label="Skill needed">
              <select
                className="field"
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
              >
                <option value="">Any</option>
                {skills.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </Field>
            <label className="inline-flex items-center gap-2 pb-2">
              <input
                type="checkbox"
                checked={callback}
                onChange={(e) => setCallback(e.target.checked)}
              />
              Callback (return visit for the same problem)
            </label>
          </div>
          {schedule && (
            <div className="rounded-lg border border-line p-3 space-y-3">
              <label className="inline-flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={assign}
                  onChange={(e) => setAssign(e.target.checked)}
                />
                Assign &amp; schedule now
              </label>
              {assign && (
                <>
                  <div className="grid sm:grid-cols-[minmax(0,1fr)_100px] gap-3">
                    <Field className="min-w-0 sm:col-span-2" label="Technician">
                      <select
                        className="field"
                        value={techId}
                        onChange={(e) => {
                          setTechId(
                            e.target.value ? Number(e.target.value) : "",
                          );
                          setWhen(null);
                          setAck("");
                        }}
                      >
                        <option value="">— Pick —</option>
                        {techs.map((p) => (
                          <option key={p.id} value={p.id}>
                            {staffLabel(p)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field
                      label="Start"
                      hint={
                        techId
                          ? when === null && suggested
                            ? "Suggested local time"
                            : "Enter local time"
                          : undefined
                      }
                    >
                      <input
                        type="datetime-local"
                        className="field"
                        value={start}
                        disabled={!techId}
                        onChange={(e) => setWhen(e.target.value)}
                      />
                    </Field>
                    <Field label="Hours">
                      <input
                        type="number"
                        min={0.5}
                        max={12}
                        step={0.5}
                        className="field num"
                        value={duration}
                        onChange={(e) => setDuration(e.target.value)}
                      />
                    </Field>
                  </div>
                  {when !== null && suggested && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setWhen(null)}
                    >
                      Use suggested time
                    </button>
                  )}
                  {technician && validHours && validStart && (
                    <p className="text-sm text-ink-2">
                      {technician.name} · Ends{" "}
                      {finish.toLocaleString("en-CA", {
                        weekday: "short",
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                        timeZoneName: "short",
                      })}
                    </p>
                  )}
                  {!!warnings.length && (
                    <div className="rounded-md p-3 bg-sunken text-sm">
                      <p role="alert">{warnings.join(" ")}</p>
                      <label className="inline-flex items-center gap-2 pt-2">
                        <input
                          type="checkbox"
                          checked={ack === acknowledgement}
                          onChange={(e) =>
                            setAck(e.target.checked ? acknowledgement : "")
                          }
                        />
                        Book despite these conflicts
                      </label>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              className="btn btn-primary min-h-11 w-full sm:w-auto"
              disabled={!!missing || saving}
              onClick={create}
            >
              <Plus size={15} />
              {saving
                ? "Creating…"
                : assign
                  ? "Create & schedule"
                  : "Create work order"}
            </button>
            <span className="text-[13px] text-ink-2" role="status">
              {missing ||
                (!assign ? "Goes to the unassigned dispatch queue." : "")}
            </span>
          </div>
        </div>
        {b && !b.inactive && (
          <div className="min-w-0 break-words">
            <PastWork
              key={buildingId}
              buildingId={buildingId}
              equipmentIds={equipIds}
              title="Recent work at this site"
            />
          </div>
        )}
      </div>
    </div>
  );
}
export default function Page() {
  return (
    <Suspense>
      <NewWO />
    </Suspense>
  );
}
