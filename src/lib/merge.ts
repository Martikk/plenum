/** Merge duplicate organizations or buildings: every reference to dropId is moved to keepId. Pure; the caller persists. */
import type { Building, Contract, Equipment, MaintProfile, Org, Person, WorkOrder } from "./types";

export interface MergeSrc { orgs: Org[]; buildings: Building[]; equipment: Equipment[]; people: Person[]; contracts: Contract[]; workOrders: WorkOrder[]; profiles: MaintProfile[] }
export interface MergePlan { changed: { kind: "org" | "building" | "equipment" | "person" | "contract" | "wo" | "profile"; data: { id: number } & Record<string, unknown> }[]; drop: { kind: "org" | "building"; id: number } }

export function planMerge(src: MergeSrc, kind: "org" | "building", keepId: number, dropId: number): MergePlan | string {
  if (keepId === dropId) return "Pick two different records";
  const changed: MergePlan["changed"] = [];
  if (kind === "org") {
    if (!src.orgs.some((o) => o.id === keepId) || !src.orgs.some((o) => o.id === dropId)) return "Organization not found";
    for (const o of src.orgs) if (o.id !== dropId && o.parentId === dropId) changed.push({ kind: "org", data: { ...o, parentId: o.id === keepId ? undefined : keepId } });
    for (const b of src.buildings) if (b.orgId === dropId) changed.push({ kind: "building", data: { ...b, orgId: keepId } });
    for (const p of src.people) if (p.orgId === dropId) changed.push({ kind: "person", data: { ...p, orgId: keepId } });
    for (const c of src.contracts) if (c.orgId === dropId) changed.push({ kind: "contract", data: { ...c, orgId: keepId } });
    for (const w of src.workOrders) if (w.orgId === dropId) changed.push({ kind: "wo", data: { ...w, orgId: keepId } });
  } else {
    const keep = src.buildings.find((b) => b.id === keepId), drop = src.buildings.find((b) => b.id === dropId);
    if (!keep || !drop) return "Building not found";
    if (keep.orgId !== drop.orgId) return "Both buildings must belong to the same organization (merge the organizations first)";
    for (const e of src.equipment) if (e.buildingId === dropId) changed.push({ kind: "equipment", data: { ...e, buildingId: keepId } });
    for (const c of src.contracts) if (c.buildingIds.includes(dropId)) changed.push({ kind: "contract", data: { ...c, buildingIds: [...new Set(c.buildingIds.map((x) => (x === dropId ? keepId : x)))] } });
    for (const w of src.workOrders) if (w.buildingId === dropId) changed.push({ kind: "wo", data: { ...w, buildingId: keepId } });
    for (const p of src.profiles) if (p.buildingId === dropId) changed.push({ kind: "profile", data: { ...p, buildingId: keepId } });
  }
  return { changed, drop: { kind, id: dropId } };
}
