/** Merge duplicate records: every reference to dropId is moved to keepId. Pure; the caller persists. */
import type { Building, Contract, DayDone, Equipment, Issue, MaintProfile, Org, Person, Project, Task, TimeOff, WorkOrder } from "./types";

export type MergeKind = "org" | "building" | "person" | "equipment" | "contract";
export const MERGE_KINDS: readonly MergeKind[] = ["org", "building", "person", "equipment", "contract"];
type Changed = "org" | "building" | "equipment" | "person" | "contract" | "wo" | "profile" | "timeoff" | "task" | "daydone" | "project" | "issue";

export interface MergeSrc {
  orgs: Org[]; buildings: Building[]; equipment: Equipment[]; people: Person[]; contracts: Contract[]; workOrders: WorkOrder[]; profiles: MaintProfile[];
  timeOff?: TimeOff[]; tasks?: Task[]; dayDone?: DayDone[]; projects?: Project[]; issues?: Issue[];
}
export interface MergePlan { changed: { kind: Changed; data: { id: number } & Record<string, unknown> }[]; drop: { kind: MergeKind; id: number } }

const swap = (ids: number[] | undefined, dropId: number, keepId: number) => (ids ? [...new Set(ids.map((x) => (x === dropId ? keepId : x)))] : ids);

export function planMerge(src: MergeSrc, kind: MergeKind, keepId: number, dropId: number): MergePlan | string {
  if (keepId === dropId) return "Pick two different records";
  const changed: MergePlan["changed"] = [];
  const push = <T extends { id: number }>(k: Changed, data: T) => changed.push({ kind: k, data: data as MergePlan["changed"][number]["data"] });
  if (kind === "org") {
    if (!src.orgs.some((o) => o.id === keepId) || !src.orgs.some((o) => o.id === dropId)) return "Organization not found";
    for (const o of src.orgs) if (o.id !== dropId && o.parentId === dropId) push("org", { ...o, parentId: o.id === keepId ? undefined : keepId });
    for (const b of src.buildings) if (b.orgId === dropId) push("building", { ...b, orgId: keepId });
    for (const p of src.people) if (p.orgId === dropId) push("person", { ...p, orgId: keepId });
    for (const c of src.contracts) if (c.orgId === dropId) push("contract", { ...c, orgId: keepId });
    for (const w of src.workOrders) if (w.orgId === dropId) push("wo", { ...w, orgId: keepId });
    for (const p of src.projects ?? []) if (p.orgId === dropId) push("project", { ...p, orgId: keepId });
  } else if (kind === "building") {
    const keep = src.buildings.find((b) => b.id === keepId), drop = src.buildings.find((b) => b.id === dropId);
    if (!keep || !drop) return "Building not found";
    if (keep.orgId !== drop.orgId) return "Both buildings must belong to the same organization (merge the organizations first)";
    for (const e of src.equipment) if (e.buildingId === dropId) push("equipment", { ...e, buildingId: keepId });
    for (const c of src.contracts) if (c.buildingIds.includes(dropId)) push("contract", { ...c, buildingIds: swap(c.buildingIds, dropId, keepId) });
    for (const w of src.workOrders) if (w.buildingId === dropId) push("wo", { ...w, buildingId: keepId });
    for (const p of src.profiles) if (p.buildingId === dropId) push("profile", { ...p, buildingId: keepId });
    for (const i of src.issues ?? []) if (i.buildingId === dropId) push("issue", { ...i, buildingId: keepId });
  } else if (kind === "person") {
    const keep = src.people.find((p) => p.id === keepId), drop = src.people.find((p) => p.id === dropId);
    if (!keep || !drop) return "Person not found";
    if (keep.kind !== drop.kind) return "A staff member and a customer contact cannot be merged";
    if (keep.kind === "contact" && keep.orgId !== drop.orgId) return "Both contacts must belong to the same organization (merge the organizations first)";
    const fix = (id: number | undefined) => (id === dropId ? keepId : id);
    for (const w of src.workOrders) {
      const hit = w.roles.some((r) => r.personId === dropId) || w.time.some((t) => t.personId === dropId) || w.quotedTime.some((t) => t.personId === dropId)
        || w.materials.some((m) => m.personId === dropId) || (w.watchers ?? []).includes(dropId);
      if (!hit) continue;
      push("wo", {
        ...w,
        roles: w.roles.map((r) => (r.personId === dropId ? { ...r, personId: keepId } : r)),
        time: w.time.map((t) => (t.personId === dropId ? { ...t, personId: keepId } : t)),
        quotedTime: w.quotedTime.map((t) => (t.personId === dropId ? { ...t, personId: keepId } : t)),
        materials: w.materials.map((m) => (m.personId === dropId ? { ...m, personId: keepId } : m)),
        watchers: swap(w.watchers, dropId, keepId),
      });
    }
    for (const c of src.contracts) if (c.salesRepId === dropId || (c.defaultRolePersonIds ?? []).includes(dropId) || (c.defaultRoles ?? []).some((r) => r.personId === dropId)) push("contract", { ...c, salesRepId: fix(c.salesRepId), ...(c.defaultRolePersonIds ? { defaultRolePersonIds: swap(c.defaultRolePersonIds, dropId, keepId) } : {}),
      ...(c.defaultRoles ? { defaultRoles: c.defaultRoles.map((r) => (r.personId === dropId ? { ...r, personId: keepId } : r)).filter((r, i, a) => a.findIndex((x) => x.personId === r.personId && x.type === r.type) === i) } : {}) });
    for (const p of src.profiles) if (p.techIds.includes(dropId)) push("profile", { ...p, techIds: swap(p.techIds, dropId, keepId) });
    for (const t of src.timeOff ?? []) if (t.personId === dropId) push("timeoff", { ...t, personId: keepId });
    for (const t of src.tasks ?? []) if (t.assigneeId === dropId) push("task", { ...t, assigneeId: keepId });
    for (const d of src.dayDone ?? []) if (d.personId === dropId) push("daydone", { ...d, personId: keepId });
    for (const p of src.projects ?? []) if (p.ownerId === dropId) push("project", { ...p, ownerId: keepId });
    for (const i of src.issues ?? []) if (i.ownerId === dropId || i.reportedById === dropId) push("issue", { ...i, ownerId: fix(i.ownerId), reportedById: fix(i.reportedById) });
    // Fill gaps on the kept record from the duplicate (phone, email, title, notes).
    const fill: Partial<Person> = {};
    for (const f of ["email", "phone", "title", "notes"] as const) if (!keep[f] && drop[f]) fill[f] = drop[f];
    if (Object.keys(fill).length) push("person", { ...keep, ...fill });
  } else if (kind === "equipment") {
    const keep = src.equipment.find((e) => e.id === keepId), drop = src.equipment.find((e) => e.id === dropId);
    if (!keep || !drop) return "Equipment not found";
    if (keep.buildingId !== drop.buildingId) return "Both units must be in the same building";
    for (const w of src.workOrders) {
      if (!w.equipmentIds.includes(dropId) && !w.unitChecks?.[String(dropId)]) continue;
      const checks = w.unitChecks ? { ...w.unitChecks } : undefined;
      if (checks?.[String(dropId)]) { if (!checks[String(keepId)]) checks[String(keepId)] = checks[String(dropId)]; delete checks[String(dropId)]; }
      push("wo", { ...w, equipmentIds: swap(w.equipmentIds, dropId, keepId), unitChecks: checks });
    }
    for (const p of src.profiles) if (p.equipmentIds.includes(dropId)) push("profile", { ...p, equipmentIds: swap(p.equipmentIds, dropId, keepId) });
    for (const i of src.issues ?? []) if (i.equipmentIds?.includes(dropId)) push("issue", { ...i, equipmentIds: swap(i.equipmentIds, dropId, keepId) });
    const fill: Partial<Equipment> = {};
    for (const f of ["manufacturer", "model", "serial", "location", "refrigerant", "filters", "belts", "notes", "customerRef"] as const) if (!keep[f] && drop[f]) fill[f] = drop[f];
    if (drop.pendingWork?.length) fill.pendingWork = [...(keep.pendingWork ?? []), ...drop.pendingWork];
    if (Object.keys(fill).length) push("equipment", { ...keep, ...fill });
  } else if (kind === "contract") {
    const keep = src.contracts.find((c) => c.id === keepId), drop = src.contracts.find((c) => c.id === dropId);
    if (!keep || !drop) return "Contract not found";
    if (keep.orgId !== drop.orgId) return "Both contracts must belong to the same organization";
    for (const w of src.workOrders) if (w.contractId === dropId) push("wo", { ...w, contractId: keepId });
    for (const p of src.profiles) if (p.contractId === dropId) push("profile", { ...p, contractId: keepId });
    const bIds = [...new Set([...keep.buildingIds, ...drop.buildingIds])];
    if (bIds.length !== keep.buildingIds.length) push("contract", { ...keep, buildingIds: bIds });
  } else return "Unknown record type";
  return { changed, drop: { kind, id: dropId } };
}
