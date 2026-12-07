"use client";
/* Buildings in the Classic (GamePlanPro) layout: search screen and building card. */
import { linkableOrgs } from "@/lib/logic";
import Link from "next/link";
import { useState } from "react";
import { Building2, Check, MapPin, Tags } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { hasPos } from "@/lib/logic";
import type { Building } from "@/lib/types";
import { Empty } from "@/components/ui";
import { EmailAboutButton } from "@/components/email";
import { SiteCodes } from "@/components/site-codes";
import { MergeInto } from "@/components/admin-tools";
import { ClassicCard, ClassicSearch, CRow, RO, type Layout } from "@/components/classic";
import { ContractGrid, EquipGrid, InvGrid, PeopleGrid, WoGrid } from "@/components/classic-records";
import { NewBuildingButton, SiteZone } from "@/components/building-ui";
import { useRouter } from "next/navigation";

export function ClassicBuildingSearch({ setLayout }: { setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups(); const router = useRouter();
  return <ClassicSearch title="Buildings" setLayout={setLayout} rows={[...s.buildings].sort((a, b) => b.id - a.id)} rowKey={(b) => b.id} href={(b) => `/buildings?id=${b.id}`}
    actions={<><NewBuildingButton small onCreated={(id) => router.push(`/buildings?id=${id}`)} /><Link href="/map" className="btn btn-sm"><MapPin size={13} />Map</Link></>}
    fields={[
      { label: "ID(s)", kind: "text", get: (b) => String(b.id) },
      { label: "Building Name", kind: "text", get: (b) => b.name },
      { label: "Street", kind: "text", get: (b) => b.address },
      { label: "City", kind: "select", get: (b) => b.city },
      { label: "Org", kind: "text", get: (b) => L.org(b.orgId)?.name },
      { label: "Zone", kind: "select", get: (b) => b.zone, options: s.settings.zones ?? [] },
      { label: "Bldg Access", kind: "text", get: (b) => b.access },
    ]}
    cols={[
      { h: "ID", c: (b) => <Link className="num text-primary font-medium" href={`/buildings?id=${b.id}`}>{b.id}</Link> },
      { h: "Bldg Name", c: (b) => b.name },
      { h: "Street", c: (b) => b.address },
      { h: "City", c: (b) => b.city },
      { h: "Zone", c: (b) => b.zone },
      { h: "Org (Customer)", c: (b) => L.org(b.orgId)?.name },
      { h: "Equip", right: true, c: (b) => s.equipment.filter((e) => e.buildingId === b.id).length },
      { h: "Open WOs", right: true, c: (b) => s.workOrders.filter((w) => w.buildingId === b.id && w.kind === "WO" && !w.closed).length },
    ]} />;
}

export function ClassicBuildingCard({ id, setLayout }: { id: number; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups();
  const b = L.building(id);
  if (!b) return <Empty>Building not found. <Link className="text-primary" href="/buildings">All buildings</Link></Empty>;
  const wos = s.workOrders.filter((w) => w.buildingId === id);
  const eq = s.equipment.filter((e) => e.buildingId === id);
  const contracts = s.contracts.filter((c) => c.buildingIds.includes(id));
  const invs = s.invoices.filter((i) => wos.some((w) => w.id === i.woId));
  const people = [...new Map([...s.people.filter((p) => p.kind === "contact" && p.orgId === b.orgId),
    ...wos.flatMap((w) => w.roles.map((r) => L.person(r.personId))).filter((p): p is NonNullable<typeof p> => !!p && p.kind === "contact")].map((p) => [p.id, p])).values()];
  const quotes = wos.filter((w) => w.kind === "QO"); const orders = wos.filter((w) => w.kind === "WO");
  return <ClassicCard icon={Building2} id={b.id} title={b.name} sub={`[${b.address} ${b.city}]`} back={{ href: "/buildings", label: "Buildings" }} sections="Building sections" setLayout={setLayout}
    badges={<Link className="text-[12.5px] text-primary" href={`/orgs?id=${b.orgId}`}>{L.org(b.orgId)?.name}</Link>}
    actions={<>{eq.length > 0 && <Link href={`/labels?building=${b.id}`} className="btn btn-sm"><Tags size={14} />QR labels</Link>}<EmailAboutButton about={{ type: "building", id: b.id }} /></>}
    tabs={[
      { key: "main", label: "Main", render: () => <BuildingMain key={JSON.stringify(b)} b={b} quotes={quotes.filter((q) => !["Approved", "Declined"].includes(q.quoteStatus ?? "")).length} /> },
      { key: "people", label: "People", count: people.length, render: () => <PeopleGrid rows={people} label="People at this building" /> },
      { key: "equip", label: "Equip", count: eq.length, render: () => <EquipGrid rows={eq} label="Equipment at this building" /> },
      { key: "contracts", label: "Contracts", count: contracts.length, render: () => <ContractGrid rows={contracts} label="Contracts for this building" /> },
      { key: "quotes", label: "Quotes", count: quotes.length, render: () => <WoGrid rows={quotes} label="Quotes at this building" empty="No quotes." /> },
      { key: "wos", label: "Work Orders", count: orders.length, render: () => <WoGrid rows={orders} label="Work orders at this building" empty="No work orders." /> },
      { key: "invoices", label: "Invoices", count: invs.length, render: () => <InvGrid rows={invs} label="Invoices for this building" /> },
    ]} />;
}

function BuildingMain({ b, quotes }: { b: Building; quotes: number }) {
  const s = useStore(); const can = useCan(); const office = can("office.records");
  const [f, setF] = useState(b);
  const dirty = JSON.stringify(f) !== JSON.stringify(b);
  const t = (k: "name" | "address" | "city" | "access") => office
    ? (k === "access" ? <textarea aria-label="Bldg Access" className="field min-h-32" value={f.access ?? ""} onChange={(e) => setF({ ...f, access: e.target.value || undefined })} />
      : <input aria-label={({ name: "Name", address: "Street", city: "City" } as const)[k]} className="field" value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} />)
    : <RO>{b[k]}</RO>;
  return (
    <div className="space-y-0.5">
      <CRow label="Name">{t("name")}</CRow>
      <CRow label="Organization" href={`/orgs?id=${b.orgId}`}>{office
        ? <select aria-label="Organization" className="field" value={f.orgId} onChange={(e) => setF({ ...f, orgId: Number(e.target.value) })}>{linkableOrgs(s.orgs, Number(f.orgId) || undefined).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        : <RO>{s.orgs.find((o) => o.id === b.orgId)?.name}</RO>}</CRow>
      <CRow label="Street">{t("address")}</CRow>
      <CRow label="City">{t("city")}</CRow>
      <CRow label="Bldg Access" wide>{t("access")}</CRow>
      <CRow label="Keys Required"><input type="checkbox" aria-label="Keys Required" className="mt-2.5" disabled={!office} checked={!!f.keysRequired} onChange={(e) => setF({ ...f, keysRequired: e.target.checked || undefined })} /></CRow>
      <CRow label="Access Codes" wide><SiteCodes b={b} /></CRow>
      <CRow label="Zone / GPS" wide><SiteZone b={b} />{hasPos(b) && <span className="sr-only">{b.lat}, {b.lng}</span>}</CRow>
      <CRow label="Outstanding Quotes"><RO>{quotes}</RO></CRow>
      {office && <CRow label=""><div className="flex gap-2">
        <button className="btn btn-primary flex-1 justify-center" disabled={!dirty || !f.name.trim() || !f.address.trim()} onClick={() => s.saveRecord("building", f as unknown as Record<string, unknown>)}><Check size={14} />Save</button>
        {dirty && <button className="btn" onClick={() => setF(b)}>Undo</button>}</div></CRow>}
      {office && <div className="pt-3"><MergeInto kind="building" keepId={b.id} /></div>}
    </div>);
}
