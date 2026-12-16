"use client";
import { EntityWatchButton } from "@/components/wave6";
import { BuildingAssistant } from "@/components/assistant";
/* Buildings in the Classic (GamePlanPro) layout: search screen and building card. */
import { buildingFieldsError, linkableOrgs, normPostal, PROVINCES } from "@/lib/logic";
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
import { RecordFiles } from "@/components/record-files";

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
    badges={<>{b.inactive && <span className="text-[12.5px] px-2 py-0.5 rounded-full bg-sunken">Inactive</span>}<Link className="text-[12.5px] text-primary" href={`/orgs?id=${b.orgId}`}>{L.org(b.orgId)?.name}</Link></>}
    actions={<>{eq.length > 0 && <Link href={`/labels?building=${b.id}`} className="btn btn-sm"><Tags size={14} />QR labels</Link>}<Link href={`/search?e=building&f.near=${b.id}`} className="btn btn-sm" title="Buildings within 5 km">Nearby buildings</Link><Link href={`/search?e=wo&f.near=${b.id}&f.open=yes`} className="btn btn-sm" title="Open work within 5 km">Nearby work</Link><EmailAboutButton about={{ type: "building", id: b.id }} /></>}
    tabs={[
      { key: "main", label: "Main", render: () => <BuildingMain key={JSON.stringify(b)} b={b} quotes={quotes.filter((q) => !["Approved", "Declined"].includes(q.quoteStatus ?? "")).length} /> },
      { key: "people", label: "People", count: people.length, render: () => <PeopleGrid rows={people} label="People at this building" /> },
      { key: "equip", label: "Equip", count: eq.length, render: () => <EquipGrid rows={eq} label="Equipment at this building" /> },
      { key: "contracts", label: "Contracts", count: contracts.length, render: () => <ContractGrid rows={contracts} label="Contracts for this building" /> },
      { key: "quotes", label: "Quotes", count: quotes.length, render: () => <><BuildingAssistant id={b.id} mode="quotes" /><WoGrid rows={quotes} label="Quotes at this building" empty="No quotes." /></> },
      { key: "wos", label: "Work Orders", count: orders.length, render: () => <><BuildingAssistant id={b.id} mode="work" /><WoGrid rows={orders} label="Work orders at this building" empty="No work orders." /></> },
      { key: "invoices", label: "Invoices", count: invs.length, render: () => <InvGrid rows={invs} label="Invoices for this building" /> },
      { key: "files", label: "History & Files", render: () => <RecordFiles kind="building" id={b.id} title="Site files & notes" /> },
    ]} />;
}

function BuildingMain({ b, quotes }: { b: Building; quotes: number }) {
  const s = useStore(); const can = useCan(); const office = can("office.records");
  const [f, setF] = useState(b);
  const dirty = JSON.stringify(f) !== JSON.stringify(b);
  const err = buildingFieldsError({ ...f, postal: f.postal?.trim() || undefined }, (id) => s.buildings.find((x) => x.id === id)?.parentBuildingId);
  const t = (k: "name" | "address" | "city" | "access") => office
    ? (k === "access" ? <textarea aria-label="Bldg Access" className="field min-h-32" value={f.access ?? ""} onChange={(e) => setF({ ...f, access: e.target.value || undefined })} />
      : <input aria-label={({ name: "Name", address: "Street", city: "City" } as const)[k]} list={k === "city" ? "plenum-cities" : undefined} className="field" value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} />)
    : <RO>{b[k]}</RO>;
  return (
    <div className="space-y-0.5">
      <CRow label="Name">{t("name")}</CRow>
      <CRow label="Organization" href={`/orgs?id=${b.orgId}`}>{office
        ? <select aria-label="Organization" className="field" value={f.orgId} onChange={(e) => setF({ ...f, orgId: Number(e.target.value) })}>{linkableOrgs(s.orgs, Number(f.orgId) || undefined).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        : <RO>{s.orgs.find((o) => o.id === b.orgId)?.name}</RO>}</CRow>
      <CRow label="Street">{t("address")}</CRow>
      <CRow label="Extra Addr">{office ? <input aria-label="Extra Addr" className="field" maxLength={200} value={f.extraAddress ?? ""} onChange={(e) => setF({ ...f, extraAddress: e.target.value || undefined })} /> : <RO>{b.extraAddress}</RO>}</CRow>
      <CRow label="City">{t("city")}</CRow>
      <CRow label="Province">{office ? <select aria-label="Province" className="field" value={f.province ?? ""} onChange={(e) => setF({ ...f, province: e.target.value || undefined })}><option value="">—</option>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select> : <RO>{b.province}</RO>}</CRow>
      <CRow label="Postal Code">{office ? <input aria-label="Postal Code" className="field" maxLength={7} value={f.postal ?? ""} aria-invalid={!!err} aria-describedby={err ? "bpost-err" : undefined} onChange={(e) => setF({ ...f, postal: e.target.value || undefined })} /> : <RO>{b.postal}</RO>}</CRow>
      {err && <p id="bpost-err" role="alert" className="text-[12.5px] pl-1" style={{ color: "var(--danger)" }}>{err}</p>}
      <CRow label="Parent Bldg" href={b.parentBuildingId ? `/buildings?id=${b.parentBuildingId}` : undefined}>{office
        ? <select aria-label="Parent Bldg" className="field" value={f.parentBuildingId ?? ""} onChange={(e) => setF({ ...f, parentBuildingId: e.target.value ? Number(e.target.value) : undefined })}><option value="">—</option>{s.buildings.filter((x) => x.id !== b.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        : <RO>{s.buildings.find((x) => x.id === b.parentBuildingId)?.name}</RO>}</CRow>
      <CRow label="Bldg Desc" wide>{office ? <textarea aria-label="Bldg Desc" className="field min-h-16" maxLength={1000} value={f.description ?? ""} onChange={(e) => setF({ ...f, description: e.target.value || undefined })} /> : <RO>{b.description}</RO>}</CRow>
      <CRow label="Bldg Access" wide>{t("access")}</CRow>
      <CRow label="Belts Included"><input type="checkbox" aria-label="Belts Included" className="mt-2.5" disabled={!office} checked={!!f.beltsIncluded} onChange={(e) => setF({ ...f, beltsIncluded: e.target.checked || undefined })} /></CRow>
      <CRow label="Keys Required"><input type="checkbox" aria-label="Keys Required" className="mt-2.5" disabled={!office} checked={!!f.keysRequired} onChange={(e) => setF({ ...f, keysRequired: e.target.checked || undefined })} /></CRow>
      <CRow label="Building Active"><input type="checkbox" aria-label="Building Active" className="mt-2.5" disabled={!office} checked={!f.inactive} onChange={(e) => setF({ ...f, inactive: e.target.checked ? undefined : true })} /></CRow>
      <CRow label="Access Codes" wide><SiteCodes b={b} /></CRow>
      <CRow label="Zone / GPS" wide><SiteZone b={b} />{hasPos(b) && <span className="sr-only">{b.lat}, {b.lng}</span>}</CRow>
      <CRow label="Outstanding Quotes"><RO>{quotes}</RO></CRow>
      {office && <CRow label=""><div className="flex gap-2">
        <button className="btn btn-primary flex-1 justify-center" disabled={!dirty || !f.name.trim() || !f.address.trim() || !!err} onClick={() => s.saveRecord("building", { ...f, postal: f.postal ? normPostal(f.postal) : undefined } as unknown as Record<string, unknown>)}><Check size={14} />Save</button>
        {dirty && <button className="btn" onClick={() => setF(b)}>Undo</button>}</div></CRow>}
      {office && <div className="pt-3 flex flex-wrap items-start gap-2"><EntityWatchButton kind="building" id={b.id} watchers={b.watchers} /><CopyBuilding b={b} /><MergeInto kind="building" keepId={b.id} /></div>}
    </div>);
}

/** M-339: Copy To New — same customer, address, access and zone, a new name; equipment, codes, followers and history stay behind. */
function CopyBuilding({ b }: { b: Building }) {
  const s = useStore(); const router = useRouter();
  const copy = () => {
    const name = window.prompt("Name of the new building", `${b.name} (copy)`)?.trim(); if (!name) return;
    const { id: _id, watchers: _w, hasCodes: _h, createdAt: _c, inactive: _i, ...rest } = b; void _id; void _w; void _h; void _c; void _i;
    const nid = s.saveRecord("building", { ...rest, name } as unknown as Record<string, unknown>);
    router.push(`/buildings?id=${nid}`);
  };
  return <button className="btn btn-sm" onClick={copy}>Copy to new building</button>;
}
