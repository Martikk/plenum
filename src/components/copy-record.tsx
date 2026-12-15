"use client";
import { ymd } from "@/lib/logic";
/** Copy a unit, a contract or a maintenance profile into a new record (GPP "Copy"): same setup, none of the history. */
import { useRouter } from "next/navigation";
import { Copy } from "lucide-react";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import type { Contract, Equipment, MaintProfile } from "@/lib/types";

/** New unit in the same building: type, make, model, size, filters and belts; no serial, readings, pending work or history. */
export function copyEquipmentData(e: Equipment): Omit<Equipment, "id"> {
  const x: Partial<Equipment> = structuredClone(e);
  for (const k of ["id", "serial", "lastInspected", "filtersChangedAt", "pendingWork", "customerRef", "installedYear"] as const) delete x[k];
  return { ...(x as Omit<Equipment, "id">), tag: `${e.tag}-copy`, status: "Active" };
}
/** New contract for the same customer and buildings, starting today: terms and rates, no rate log or card on file. */
export function copyContractData(c: Contract, id: number, today: string): Contract {
  return { ...structuredClone(c), id, start: today, end: undefined, active: true, ratesTemplate: false, rateLog: [], cardOnFile: undefined, poDefault: undefined };
}

export function CopyEquipment({ e, className = "btn" }: { e: Equipment; className?: string }) {
  const s = useStore(); const can = useCan(); const router = useRouter();
  if (!can("office.records")) return null;
  return <button className={className} title="Copy to a new unit in the same building (no serial, readings or history)" onClick={() => {
    const id = s.saveRecord("equipment", copyEquipmentData(e) as unknown as Record<string, unknown>);
    router.push(`/equipment?id=${id}`);
  }}><Copy size={14} />Copy unit</button>;
}

export function CopyContract({ c, className = "btn" }: { c: Contract; className?: string }) {
  const s = useStore(); const can = useCan(); const router = useRouter();
  if (!can("contracts.edit")) return null;
  return <button className={className} title="Copy to a new contract for the same customer, starting today" onClick={() => {
    const id = Math.max(1000, ...s.contracts.map((x) => x.id)) + 1;
    const cp = copyContractData(c, id, ymd(new Date()));
    // A new contract needs a business unit when the company uses them (M-396): keep the source's, else the first one.
    s.saveContract({ ...cp, businessUnit: cp.businessUnit || s.settings.businessUnits?.[0] });
    router.push(`/contracts/view?id=${id}`);
  }}><Copy size={14} />Copy contract</button>;
}

export function CopyProfile({ p, className = "btn btn-sm" }: { p: MaintProfile; className?: string }) {
  const s = useStore(); const can = useCan();
  if (!can("office.records")) return null;
  return <button className={className} aria-label={`Copy profile ${p.name}`} title="Copy to a new profile (inactive until you turn it on)" onClick={() => {
    const x: Partial<MaintProfile> = structuredClone(p); delete x.id; delete x.generated;
    s.addProfile({ ...(x as Omit<MaintProfile, "id" | "generated">), name: `${p.name} (copy)`, active: false });
  }}><Copy size={13} />Copy</button>;
}
