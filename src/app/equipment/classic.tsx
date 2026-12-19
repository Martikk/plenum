"use client";
/* Equipment in the Classic (GamePlanPro) layout: search screen and equipment card
 * (Main, Pending Work, Readings, Profiles, Quotes, Work Orders). */
import { hasPerm } from "@/lib/perms";
import { CopyEquipment } from "@/components/copy-record";
import { MergeInto } from "@/components/admin-tools";
import Link from "next/link";
import { Plus, Wrench } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import type { Equipment, WorkOrder } from "@/lib/types";
import { Empty } from "@/components/ui";
import { EquipmentSpecs } from "@/components/equipment-ui";
import { EquipmentAssistant } from "@/components/assistant";
import { PendingWorkOnUnit } from "@/components/wave6";
import { UnitReadings } from "@/components/unit-tasks";
import { ClassicCard, ClassicSearch, CTable, type Layout } from "@/components/classic";
import { WoGrid } from "@/components/classic-records";

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function ClassicEquipmentSearch({ setLayout }: { setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups();
  const bname = (e: Equipment) => L.building(e.buildingId)?.name;
  return <ClassicSearch title="Equipment" setLayout={setLayout} rows={[...s.equipment].sort((a, b) => b.id - a.id)} rowKey={(e) => e.id} href={(e) => `/equipment?id=${e.id}`}
    actions={hasPerm(s, "office.records") && <Link className="btn btn-sm" href="/labels">QR labels</Link>}
    fields={[
      { label: "ID(s)", kind: "text", get: (e) => String(e.id) },
      { label: "Tag", kind: "text", get: (e) => e.tag },
      { label: "Location", kind: "text", get: (e) => `${e.location ?? ""} ${e.areaServed ?? ""}` },
      { label: "Manufacturer", kind: "select", get: (e) => e.manufacturer },
      { label: "Model", kind: "text", get: (e) => e.model },
      { label: "Serial #", kind: "text", get: (e) => e.serial },
      { label: "Equip Type", kind: "select", get: (e) => e.type },
      { label: "Refrigerant", kind: "select", get: (e) => e.refrigerant },
      { label: "Building", kind: "text", get: (e) => `${bname(e) ?? ""} ${L.building(e.buildingId)?.address ?? ""}` },
      { label: "Status", kind: "select", get: (e) => e.status ?? "Active", options: ["Active", "Inactive"] },
    ]}
    cols={[
      { h: "ID", c: (e) => <Link className="num text-primary font-medium" href={`/equipment?id=${e.id}`}>{e.id}</Link> },
      { h: "Tag", c: (e) => <span className="font-mono">{e.tag}</span> },
      { h: "Equipment", c: (e) => e.type },
      { h: "Location", c: (e) => e.location },
      { h: "Area Served", c: (e) => e.areaServed },
      { h: "Mfg/Model/Serial", c: (e) => [e.manufacturer, e.model, e.serial].filter(Boolean).join(" / ") },
      { h: "Building", c: bname },
      { h: "Organization", c: (e) => L.org(L.building(e.buildingId)?.orgId)?.name },
      { h: "Filters", c: (e) => e.filters },
      { h: "Belts", c: (e) => e.belts },
    ]} />;
}

export function ClassicEquipmentCard({ id, setLayout }: { id: number; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups();
  const e = L.equip(id);
  if (!e) return <Empty>Equipment not found. <Link className="text-primary" href="/equipment">All equipment</Link></Empty>;
  const b = L.building(e.buildingId);
  const history: WorkOrder[] = s.workOrders.filter((w) => w.equipmentIds.includes(id)).sort((a, z) => z.createdAt.localeCompare(a.createdAt));
  const profiles = s.profiles.filter((p) => p.equipmentIds.includes(id));
  const pending = (e.pendingWork ?? []).filter((p) => !p.doneAt).length;
  return <ClassicCard icon={Wrench} id={e.id} title={<>{e.type} <span className="font-mono text-ink-2 text-[18px]">● Tag: {e.tag}</span></>} sub={b ? `● ${b.name} [${b.address} ${b.city}]` : undefined}
    back={{ href: b ? `/buildings?id=${b.id}` : "/equipment", label: b?.name ?? "Equipment" }} sections="Equipment sections" setLayout={setLayout}
    badges={e.status === "Inactive" ? <span className="text-[12px] px-2 py-0.5 rounded-full" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}>Inactive</span> : undefined}
    actions={hasPerm(s, "office.records") ? <><Link className="btn btn-sm btn-primary" href={`/work-orders/new?equipment=${e.id}`}><Plus size={14} />Work order</Link><Link className="btn btn-sm" href={`/quotes/new?building=${e.buildingId}&equip=${e.id}`}><Plus size={14} />Quote</Link></> : undefined}
    tabs={[
      { key: "main", label: "Main", render: () => <><EquipmentSpecs key={`${e.id}-${JSON.stringify(e).length}`} e={e} classic /><div className="mt-4"><EquipmentAssistant id={e.id} /></div><div className="mt-4 flex flex-wrap items-start gap-2"><CopyEquipment e={e} className="btn btn-sm" /><MergeInto kind="equipment" keepId={e.id} /></div></> },
      { key: "pending", label: "Pending Work", count: pending, render: () => <PendingWorkOnUnit e={e} /> },
      { key: "readings", label: "Readings", render: () => <UnitReadings eqId={e.id} workOrders={history} emptyText="No readings recorded on this unit yet. Techs enter them in the unit tasks on a work order." /> },
      { key: "profiles", label: "Profiles", count: profiles.length, render: () => <CTable label="Maintenance profiles" empty="No maintenance profile includes this unit." rows={profiles} cols={[
        { h: "ID", c: (p) => <Link className="num text-primary font-medium" href={`/maintenance?id=${p.id}`}>{p.id}</Link> }, { h: "Profile", c: (p) => p.name },
        { h: "Months", c: (p) => p.months.map((m) => M[m - 1]).join(", ") }, { h: "Hours", right: true, c: (p) => p.hours }, { h: "Status", c: (p) => (p.active ? "Active" : "Inactive") }]} /> },
      { key: "quotes", label: "Quotes", count: history.filter((w) => w.kind === "QO").length, render: () => <WoGrid rows={history.filter((w) => w.kind === "QO")} label="Quotes for this unit" empty="No quotes." /> },
      { key: "wos", label: "Work Orders", count: history.filter((w) => w.kind === "WO").length, render: () => <WoGrid rows={history.filter((w) => w.kind === "WO")} label="Work orders for this unit" empty="No work orders." /> },
    ]} />;
}
