"use client";
/* GPP-style grids of related records, used inside the classic cards (Work Orders, Quotes, Invoices, Contracts, Equipment, People tabs). */
import { BuildingLink } from "@/components/building-ui";
import Link from "next/link";
import { useLookups, useStore } from "@/lib/store";
import { deriveStatus, fmtDate, invoiceSubtotal, money, typeCode } from "@/lib/logic";
import type { Contract, Equipment, Invoice, Person, WorkOrder } from "@/lib/types";
import { InvoiceStatusBadge, QuoteStatusBadge, WOStatusBadge } from "@/components/ui";
import { CTable } from "@/components/classic";

/** M-428/M-430: an optional Select column (pick rows for a statement). `can` limits which rows can be picked. */
export interface Pick { on: Set<number>; set: (id: number, v: boolean) => void; can?: (id: number) => boolean; what: string }
const pickCol = <T,>(pick: Pick | undefined, id: (r: T) => number) => (pick ? [{ h: "Select", c: (r: T) => {
  const ok = !pick.can || pick.can(id(r));
  return <input type="checkbox" aria-label={`Select ${pick.what} ${id(r)}`} disabled={!ok} title={ok ? undefined : "Only sent, unpaid invoices go on a statement"} checked={pick.on.has(id(r))} onChange={(e) => pick.set(id(r), e.target.checked)} />;
} }] : []);

const techOf = (w: WorkOrder, name: (id?: number) => string | undefined) => name(w.roles.find((r) => r.type === "Primary Tech")?.personId) ?? "";

export function WoGrid({ rows, label, empty = "None.", pick }: { rows: WorkOrder[]; label: string; empty?: string; pick?: Pick }) {
  const L = useLookups();
  const sorted = [...rows].sort((a, b) => b.id - a.id);
  return <CTable label={label} empty={empty} rows={sorted} cols={[
    ...pickCol<WorkOrder>(pick, (w) => w.id),
    { h: "ID", c: (w) => <Link className="num text-primary font-medium" href={`/work-orders/view?id=${w.id}`}>{w.id}</Link> },
    { h: "WO/QO", c: (w) => w.kind },
    { h: "Type", c: (w) => { const c = L.contract(w.contractId); return c ? <span className="font-mono text-[12px]">{typeCode(c, w.kind).replace(/-(WO|QO)$/, "")}</span> : "—"; } },
    { h: "Building", c: (w) => <BuildingLink id={w.buildingId} /> },
    { h: "Request", c: (w) => <span className="line-clamp-2">{w.customerRequest}</span> },
    { h: "Urgency", c: (w) => w.urgency },
    { h: "Technician", c: (w) => techOf(w, (id) => L.person(id)?.name) },
    { h: "Status", c: (w) => w.kind === "QO" ? <QuoteStatusBadge s={w.quoteStatus ?? "Draft"} size="sm" /> : <WOStatusBadge s={deriveStatus(w)} size="sm" /> },
    { h: "Created", c: (w) => <span className="num">{fmtDate(w.createdAt)}</span> },
  ]} />;
}

export function InvGrid({ rows, label, empty = "No invoices.", pick }: { rows: Invoice[]; label: string; empty?: string; pick?: Pick }) {
  const s = useStore(); const L = useLookups();
  return <CTable label={label} empty={empty} rows={[...rows].sort((a, b) => b.id - a.id)} cols={[
    ...pickCol<Invoice>(pick, (i) => i.id),
    { h: "Invoice #", c: (i) => <Link className="num text-primary" href={`/invoices?open=${i.id}`}>{i.id}</Link> },
    { h: "WO", c: (i) => <Link className="num text-primary" href={`/work-orders/view?id=${i.woId}`}>{i.woId}</Link> },
    { h: "Building", c: (i) => L.building(s.workOrders.find((w) => w.id === i.woId)?.buildingId ?? 0)?.name },
    { h: "Date", c: (i) => <span className="num">{fmtDate(i.date)}</span> },
    { h: "Sub Amount", right: true, c: (i) => money(invoiceSubtotal(i)) },
    { h: "Status", c: (i) => <InvoiceStatusBadge s={i.status} size="sm" /> },
  ]} />;
}

export function ContractGrid({ rows, label }: { rows: Contract[]; label: string }) {
  const L = useLookups(); const s = useStore();
  return <CTable label={label} empty="No contracts." rows={rows} cols={[
    { h: "ID", c: (c) => <Link className="num text-primary font-medium" href={`/contracts/view?id=${c.id}`}>{c.id}</Link> },
    { h: "Contract", c: (c) => `${c.type}-${c.serviceType}` },
    { h: "Customer", c: (c) => L.org(c.orgId)?.name },
    { h: "C/O Org", c: (c) => (c.coOrgId ? L.org(c.coOrgId)?.name : "") },
    { h: "Building(s)", c: (c) => c.buildingIds.map((b, i) => <span key={b}>{i ? ", " : ""}<BuildingLink id={b} /></span>) },
    { h: "Start", c: (c) => <span className="num">{fmtDate(c.start)}</span> },
    { h: "End", c: (c) => <span className="num">{c.end ? fmtDate(c.end) : ""}</span> },
    { h: "Last WO", c: (c) => { const w = s.workOrders.filter((x) => x.contractId === c.id && x.kind === "WO" && !x.voided).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]; return w ? <Link className="num text-primary" href={`/work-orders/view?id=${w.id}`}>{w.id}</Link> : ""; } },
    { h: "Status", c: (c) => (c.active ? "Active" : "Inactive") },
  ]} />;
}

export function EquipGrid({ rows, label }: { rows: Equipment[]; label: string }) {
  return <CTable label={label} empty="No equipment on file." rows={rows} cols={[
    { h: "ID", c: (e) => <Link className="num text-primary font-medium" href={`/equipment?id=${e.id}`}>{e.id}</Link> },
    { h: "Tag", c: (e) => <span className="font-mono">{e.tag}</span> },
    { h: "Type", c: (e) => e.type },
    { h: "Location", c: (e) => e.location },
    { h: "Mfg/Model/Serial", c: (e) => [e.manufacturer, e.model, e.serial].filter(Boolean).join(" / ") },
    { h: "Status", c: (e) => e.status ?? "Active" },
  ]} />;
}

export function PeopleGrid({ rows, label }: { rows: Person[]; label: string }) {
  const L = useLookups();
  return <CTable label={label} empty="No people linked." rows={rows} cols={[
    { h: "ID", c: (p) => <Link className="num text-primary font-medium" href={`/people?id=${p.id}`}>{p.id}</Link> },
    { h: "Person", c: (p) => p.name },
    { h: "Title", c: (p) => p.title },
    { h: "Organization", c: (p) => (p.kind === "staff" ? "Staff" : L.org(p.orgId)?.name) },
    { h: "Email", c: (p) => p.email && <a className="text-primary" href={`mailto:${p.email}`}>{p.email}</a> },
    { h: "Phone", c: (p) => p.phone && <a className="num" href={`tel:${p.phone}`}>{p.phone}</a> },
  ]} />;
}
