"use client";
import { BuildingAssistant } from "@/components/assistant";
/* Building page in the modern layout (T-45): the site at a glance — access, codes, equipment, contracts, open work,
   quotes, contacts and invoices — with an office edit form. Back returns to the same card in the list. */
import { linkableOrgs } from "@/lib/logic";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Building2, Check, FileText, KeyRound, Pencil, Plus, ScrollText, Tags, Users, Wrench } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { buildingAltAddresses, deriveStatus, fmtDate, invoiceSubtotal, money, underWarranty } from "@/lib/logic";
import type { Building } from "@/lib/types";
import { Avatar, Empty, Field, InvoiceStatusBadge, WOStatusBadge } from "@/components/ui";
import { SiteCodes } from "@/components/site-codes";
import { AltAddresses, SiteZone } from "@/components/building-ui";
import { EmailAboutButton } from "@/components/email";
import { MergeInto } from "@/components/admin-tools";
import { BuildingPeople } from "@/components/positions";
import { RecordFiles } from "@/components/record-files";
import { WarrantyBadge } from "@/components/equipment-ui";

export function BuildingCard({ id }: { id: number }) {
  const s = useStore(); const L = useLookups(); const can = useCan(); const office = can("office.records");
  const b = L.building(id);
  const [f, setF] = useState<Building | null>(null);
  const [eqQ, setEqQ] = useState("");
  if (!b) return <Empty>Building not found. <Link className="text-primary" href="/buildings">All buildings</Link></Empty>;
  const wos = s.workOrders.filter((w) => w.buildingId === id);
  const open = wos.filter((w) => w.kind === "WO" && !w.closed).sort((a, c) => c.id - a.id);
  const closed = wos.filter((w) => w.kind === "WO" && w.closed).sort((a, c) => c.id - a.id).slice(0, 5);
  const quotes = wos.filter((w) => w.kind === "QO" && !["Approved", "Declined"].includes(w.quoteStatus ?? "")).sort((a, c) => c.id - a.id);
  const eq = s.equipment.filter((e) => e.buildingId === id).sort((a, c) => (a.sort ?? 9999) - (c.sort ?? 9999) || a.tag.localeCompare(c.tag, undefined, { numeric: true }));
  const eqShown = eq.filter((e) => !eqQ.trim() || [e.tag, e.type, e.customerRef, e.location, e.areaServed, e.model, e.serial].join(" ").toLowerCase().includes(eqQ.trim().toLowerCase()));
  const codes = s.settings.equipmentTypeCodes ?? {};
  const profilesOf = (eid: number) => s.profiles.filter((p) => p.equipmentIds.includes(eid) && p.active).length;
  const contracts = s.contracts.filter((c) => c.buildingIds.includes(id));
  const invs = s.invoices.filter((i) => wos.some((w) => w.id === i.woId)).sort((a, c) => c.id - a.id);
  const people = [...new Map([...s.people.filter((p) => p.kind === "contact" && p.orgId === b.orgId),
    ...wos.flatMap((w) => w.roles.map((r) => L.person(r.personId))).filter((p): p is NonNullable<typeof p> => !!p && p.kind === "contact")].map((p) => [p.id, p])).values()];
  const ok = f && f.name.trim() && f.address.trim();

  return (
    <div className="space-y-4">
      <div><Link href={`/buildings#b${id}`} className="inline-flex items-center gap-1 text-ink-2 hover:text-ink"><ArrowLeft size={15} />Buildings</Link></div>
      <div className="card p-4">
        <div className="flex items-start gap-3 flex-wrap">
          <div className="flex-1 min-w-0">
            <div className="text-ink-3 text-[12.5px]">Building #{b.id} · <Link className="text-primary" href={`/orgs?id=${b.orgId}`}>{L.org(b.orgId)?.name}</Link>{b.parentBuildingId != null && L.building(b.parentBuildingId) && <> · part of <Link className="text-primary" href={`/buildings?id=${b.parentBuildingId}`}>{L.building(b.parentBuildingId)!.name}</Link></>}{(b.province || b.postal) && <> · {[b.province, b.postal].filter(Boolean).join(" ")}</>}{b.beltsIncluded && <> · belts included</>}</div>
            {b.description && <p className="text-[13px] text-ink-2 mt-1 whitespace-pre-wrap">{b.description}</p>}
            <h1 className="text-[22px] font-semibold tracking-tight break-words">{b.name}</h1>
            <p className="text-ink-2">{b.address}{b.city ? `, ${b.city}` : ""}</p>
            {buildingAltAddresses(b).length > 0 && <p className="text-ink-3 text-[12.5px]">Also: {buildingAltAddresses(b).join("; ")}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {office && !b.inactive && <Link className="btn btn-primary" href={`/work-orders/new?building=${id}`}><Plus size={14} />New work order</Link>}
            {office && !f && <button className="btn" onClick={() => setF(b)}><Pencil size={14} />Edit building</button>}
            <Link className="btn" href={`/print?doc=building&id=${b.id}`}><FileText size={14} />Building report</Link>
            <Link className="btn" href={`/print?doc=equiplist&building=${b.id}`}><FileText size={14} />Equipment list</Link>
            <EmailAboutButton about={{ type: "building", id: b.id }} />
          </div>
        </div>
        {f && (
          <form className="grid sm:grid-cols-2 gap-3 mt-4 pt-4 border-t border-line" aria-label="Edit building" onSubmit={(e) => { e.preventDefault(); if (!ok) return; s.saveRecord("building", f as unknown as Record<string, unknown>); setF(null); }}>
            <Field label="Building name *"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
            <Field label="Customer"><select className="field" value={f.orgId} onChange={(e) => setF({ ...f, orgId: Number(e.target.value) })}>{linkableOrgs(s.orgs, Number(f.orgId) || undefined).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
            <Field label="Street address *"><input className="field" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
            <Field label="Other addresses (one per line)" className="sm:col-span-2"><AltAddresses b={f} onChange={(x) => setF({ ...f, ...x })} label="Other addresses" /></Field>
            <Field label="City"><input className="field" list="plenum-cities" autoComplete="off" value={f.city ?? ""} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
            <Field label="Access notes" className="sm:col-span-2"><textarea className="field min-h-20" value={f.access ?? ""} onChange={(e) => setF({ ...f, access: e.target.value || undefined })} /></Field>
            <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={!!f.keysRequired} onChange={(e) => setF({ ...f, keysRequired: e.target.checked || undefined })} />Keys required</label>
            <div className="flex gap-2 justify-end"><button type="button" className="btn" onClick={() => setF(null)}>Cancel</button><button className="btn btn-primary" disabled={!ok}><Check size={14} />Save</button></div>
          </form>
        )}
        <div className="mt-3 space-y-2">
          <SiteZone b={b} />
          <SiteCodes b={b} />
          {(b.access || b.keysRequired) && <div className="text-[13px] rounded-md p-2 bg-sunken flex gap-2"><KeyRound size={14} className="mt-0.5 shrink-0 text-ink-3" /><span>{b.keysRequired && <b>Keys required. </b>}{b.access}</span></div>}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-line rounded-lg overflow-hidden border border-line mt-4">
          {[["Open work orders", open.length], ["Open quotes", quotes.length], ["Equipment", eq.length], ["Active contracts", contracts.filter((c) => c.active).length]].map(([k, v]) => (
            <div key={k} className="bg-surface p-3"><div className="label">{k}</div><div className="num text-[17px] font-semibold mt-0.5">{v}</div></div>))}
        </div>
        {office && <div className="mt-3"><MergeInto kind="building" keepId={id} /></div>}
      </div>

      <section className="card overflow-hidden" aria-label="Equipment">
        <div className="px-4 h-11 flex items-center gap-2 border-b border-line"><Wrench size={15} /><h2 className="font-semibold">Equipment ({eq.length})</h2>
          <span className="ml-auto flex gap-2">{b.lat != null && <Link href={`/search?e=building&f.near=${id}`} className="btn btn-sm">Nearby</Link>}{eq.length > 0 && <Link href={`/labels?building=${id}`} className="btn btn-sm"><Tags size={13} />QR labels</Link>}
            {office && <Link href={`/equipment?new=1&building=${id}`} className="btn btn-sm"><Plus size={13} />Add unit</Link>}</span></div>
        {eq.length > 4 && <div className="p-2 border-b border-line"><input className="field !h-8 max-w-xs" aria-label="Filter equipment" placeholder="Tag, type, ref #, location…" value={eqQ} onChange={(e) => setEqQ(e.target.value)} /></div>}
        {eq.length === 0 ? <p className="p-4 text-ink-3">None on file.</p> : (
          <div className="overflow-x-auto"><table className="tbl text-[13px]">
            <thead><tr><th>Tag</th><th className="text-right">Sort</th><th>Type</th><th>Ref #</th><th>Location</th><th>Area served</th><th className="text-right">Profiles</th><th>Last inspected</th></tr></thead>
            <tbody>{eqShown.map((e) => (
              <tr key={e.id} className={e.status === "Inactive" ? "text-ink-3" : ""}>
                <td><Link className="font-mono text-primary font-medium" href={`/equipment?id=${e.id}`}>{e.tag}</Link></td><td className="num text-right">{e.sort ?? "—"}</td>
                <td>{e.type}{codes[e.type] && <span className="ml-1 font-mono text-[11.5px] text-ink-3">{codes[e.type]}</span>} {underWarranty(e) && <WarrantyBadge />}</td>
                <td className="font-mono text-[12.5px]">{e.customerRef ?? "—"}</td><td className="text-ink-2">{e.location ?? "—"}</td><td className="text-ink-2">{e.areaServed ?? "—"}</td>
                <td className="num text-right">{profilesOf(e.id) || "—"}</td><td className="num text-ink-2">{e.lastInspected ? fmtDate(e.lastInspected) : "—"}</td>
              </tr>))}</tbody></table></div>
        )}
      </section>

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <section className="card overflow-hidden" aria-label="Open work orders">
          <h2 className="px-4 h-11 flex items-center border-b border-line font-semibold">Open work orders ({open.length})</h2>
          <div className="px-4 pt-2"><BuildingAssistant id={id} mode="work" /></div>
          {open.length === 0 ? <p className="p-4 text-ink-3">None.</p> : <ul className="divide-y divide-line">{open.map((w) => (
            <li key={w.id} className="px-4 py-2 flex items-center gap-2 text-[13px] min-w-0"><Link className="num text-primary font-medium" href={`/work-orders/view?id=${w.id}`}>#{w.id}</Link><span className="truncate flex-1 min-w-0 text-ink-2">{w.customerRequest}</span><WOStatusBadge s={deriveStatus(w)} size="sm" /></li>))}</ul>}
          {closed.length > 0 && <><h3 className="px-4 pt-3 label">Recently closed</h3><ul className="divide-y divide-line">{closed.map((w) => (
            <li key={w.id} className="px-4 py-2 flex items-center gap-2 text-[13px] min-w-0"><Link className="num text-primary" href={`/work-orders/view?id=${w.id}`}>#{w.id}</Link><span className="truncate flex-1 min-w-0 text-ink-3">{w.customerRequest}</span></li>))}</ul></>}
        </section>

        <section className="card p-4" aria-label="Contracts">
          <h2 className="font-semibold mb-2 inline-flex items-center gap-1.5"><ScrollText size={15} />Contracts ({contracts.length})</h2>
          {contracts.length === 0 ? <p className="text-ink-3">None.</p> : <ul className="space-y-1.5">{contracts.map((c) => (
            <li key={c.id} className="text-[13px]"><Link className="text-primary" href={`/contracts/view?id=${c.id}`}>{c.type}-{c.serviceType}</Link> <span className="text-ink-3">#{c.id} · since {fmtDate(c.start)}{c.active ? "" : " · inactive"}</span></li>))}</ul>}
        </section>
        <section className="card p-4" aria-label="Open quotes">
          <h2 className="font-semibold mb-2 inline-flex items-center gap-1.5"><Building2 size={15} />Open quotes ({quotes.length})</h2>
          {office && quotes.length > 0 && <BuildingAssistant id={id} mode="quotes" />}
          {quotes.length === 0 ? <p className="text-ink-3">None.</p> : <ul className="space-y-1.5">{quotes.map((q) => (
            <li key={q.id} className="flex items-center gap-2 text-[13px] min-w-0"><Link className="num text-primary" href={`/work-orders/view?id=${q.id}`}>#{q.id}</Link><span className="truncate flex-1 min-w-0 text-ink-2">{q.customerRequest}</span><span className="text-ink-3">{q.quoteStatus ?? "Draft"}</span></li>))}</ul>}
        </section>
        <BuildingPeople buildingId={id} canEdit={office} />
        <section className="card p-4" aria-label="People">
          <h2 className="font-semibold mb-2 inline-flex items-center gap-1.5"><Users size={15} />Customer contacts &amp; callers ({people.length})</h2>
          {people.length === 0 ? <p className="text-ink-3">No contacts linked.</p> : <ul className="space-y-2">{people.map((p) => (
            <li key={p.id}><Link href={`/people?id=${p.id}`} className="flex items-center gap-2 hover:text-primary min-w-0"><Avatar initials={p.initials} /><span className="font-medium truncate">{p.name}</span><span className="text-ink-3 text-[12.5px] truncate">{p.title}</span></Link></li>))}</ul>}
        </section>
        {invs.length > 0 && (
          <section className="card overflow-hidden" aria-label="Invoices">
            <h2 className="px-4 h-11 flex items-center border-b border-line font-semibold">Invoices ({invs.length})</h2>
            <ul className="divide-y divide-line">{invs.slice(0, 10).map((i) => (
              <li key={i.id} className="px-4 py-2 flex items-center gap-2 text-[13px]"><Link className="num text-primary" href={`/invoices?open=${i.id}`}>{i.id}</Link><span className="num text-ink-3">{fmtDate(i.date)}</span><span className="num ml-auto">{money(invoiceSubtotal(i))}</span><InvoiceStatusBadge s={i.status} /></li>))}</ul>
          </section>
        )}
      </div>
      <RecordFiles kind="building" id={id} title="Site files & notes" />
    </div>
  );
}
