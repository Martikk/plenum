"use client";
/* GPP "Search Work Orders & Quotes": one search for both, started on WOs or quotes depending on the page. */
import { hasPerm } from "@/lib/perms";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { deriveStatus, economics, fmtDate, money } from "@/lib/logic";
import type { WorkOrder } from "@/lib/types";
import { QuoteStatusBadge, WOStatusBadge } from "@/components/ui";
import { ClassicSearch, type Layout } from "@/components/classic";

const status = (w: WorkOrder) => (w.kind === "QO" ? w.quoteStatus ?? "Draft" : deriveStatus(w));

export function ClassicWoSearch({ kind, setLayout, initialStatus }: { initialStatus?: WorkOrder["quoteStatus"]; kind: "WO" | "QO"; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups();
  const tech = (w: WorkOrder) => L.person(w.roles.find((r) => r.type === "Primary Tech")?.personId)?.name;
  const con = (w: WorkOrder) => L.contract(w.contractId);
  // D-19: GPP's Quoted / Invoiced totals row.
  const quoted = (w: WorkOrder) => { const c = con(w); return c && w.kind === "QO" ? economics(w, c, s.people, s.invoices).quote.sell : null; };
  const invoiced = (w: WorkOrder) => { const c = con(w); return c && w.kind === "WO" ? economics(w, c, s.people, s.invoices).invoiced : 0; };
  return <ClassicSearch title="Work Orders & Quotes" setLayout={setLayout} rows={[...s.workOrders].sort((a, b) => b.id - a.id)} rowKey={(w) => w.id} href={(w) => `/work-orders/view?id=${w.id}`}
    initial={{ ...(initialStatus ? { Status: initialStatus } : {}), "WO/Quote": kind === "QO" ? "Quote" : "Work Order", ...(kind === "WO" ? { Closed: "No" } : {}) }}
    actions={hasPerm(s, "office.records") ? <><Link className="btn btn-sm btn-primary" href="/work-orders/new"><Plus size={14} />Work order</Link><Link className="btn btn-sm" href="/quotes/new"><Plus size={14} />Quote</Link></> : undefined}
    fields={[
      { label: "ID(s)", kind: "text", get: (w) => String(w.id) },
      { label: "Previous ID", kind: "text", get: (w) => (w.previousWoId ? String(w.previousWoId) : "") },
      { label: "WO/Quo Name", kind: "text", get: (w) => w.name },
      { label: "Business Unit", kind: "select", get: (w) => con(w)?.businessUnit },
      { label: "WO/Quote", kind: "select", get: (w) => (w.kind === "QO" ? "Quote" : "Work Order"), options: ["Work Order", "Quote"] },
      { label: "Contract Type", kind: "select", get: (w) => con(w)?.type, options: ["Service", "Maintenance", "Installation"] },
      { label: "Service Type", kind: "select", get: (w) => con(w)?.serviceType },
      { label: "Bill Type", kind: "select", get: (w) => w.billType },
      { label: "Org", kind: "text", get: (w) => L.org(w.orgId)?.name },
      { label: "Building", kind: "text", get: (w) => { const b = L.building(w.buildingId); return b ? `${b.name} ${b.address} ${b.city}` : ""; } },
      { label: "Estimate Type", kind: "select", get: (w) => w.estimate, options: ["Firm Price", "Estimate"] },
      { label: "Price Pending", kind: "select", get: (w) => (w.pricePending ? "Yes" : "No"), options: ["Yes", "No"] },
      { label: "Urgency", kind: "select", get: (w) => w.urgency },
      { label: "Hold", kind: "select", get: (w) => (w.onHold ? "Yes" : "No"), options: ["Yes", "No"] },
      { label: "Closed", kind: "select", get: (w) => (w.closed ? "Yes" : "No"), options: ["Yes", "No"] },
      { label: "Status", kind: "select", get: status,
        // Keep a dashboard filter visible even when the queue has no matching rows.
        options: initialStatus ? [...new Set([initialStatus, ...s.workOrders.map(status)])].sort() : undefined },
      { label: "Technician", kind: "select", get: tech },
      { label: "PO #", kind: "text", get: (w) => w.po },
      { label: "Description", kind: "text", get: (w) => `${w.customerRequest} ${w.workRecommended ?? ""} ${w.workPerformed ?? ""}` },
      { label: "Equip ID", kind: "text", get: (w) => w.equipmentIds.join(" ") },
    ]}
    cols={[
      { h: "ID", c: (w) => <Link className="num text-primary font-medium" href={`/work-orders/view?id=${w.id}`}>{w.id}</Link> },
      { h: "WO/QO", c: (w) => w.kind },
      { h: "Type", c: (w) => { const c = con(w); return c ? `${c.type}-${c.serviceType}` : ""; } },
      { h: "Client", c: (w) => L.org(w.orgId)?.name },
      { h: "Address/Description/Equip", c: (w) => { const b = L.building(w.buildingId); return <><div>{b?.address}{b ? `, ${b.city}` : ""}</div><div className="text-ink-2 text-[12.5px] line-clamp-2">{w.kind === "QO" ? w.workRecommended || w.customerRequest : w.customerRequest}</div>
        {w.equipmentIds.length > 0 && <div className="text-[12px] text-ink-3 font-mono">{w.equipmentIds.map((id) => L.equip(id)?.tag).filter(Boolean).join(", ")}</div>}</>; } },
      { h: "Urgency", c: (w) => w.urgency },
      { h: "QO Sent Date", c: (w) => <span className="num">{w.quoteSentAt ? fmtDate(w.quoteSentAt) : ""}</span> },
      { h: "Quoted", right: true, c: (w) => { const v = quoted(w); return v == null ? "" : money(v); }, total: (w) => quoted(w) ?? 0 },
      { h: "Invoiced", right: true, c: (w) => { const v = invoiced(w); return v ? money(v) : ""; }, total: invoiced },
      { h: "Technician", c: tech },
      { h: "Status", c: (w) => w.kind === "QO" ? <QuoteStatusBadge s={w.quoteStatus ?? "Draft"} size="sm" /> : <WOStatusBadge s={deriveStatus(w)} size="sm" /> },
      { h: "Created", c: (w) => <span className="num">{fmtDate(w.createdAt)}</span> },
    ]} />;
}
