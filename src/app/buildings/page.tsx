"use client";
import Link from "next/link";
import { KeyRound, Search, Wrench } from "lucide-react";
import { useState } from "react";
import { useLookups, useStore } from "@/lib/store";
import { deriveStatus, fmtDate } from "@/lib/logic";
import { PageHeader, WOStatusBadge } from "@/components/ui";
import { MergeInto } from "@/components/admin-tools";

export default function Buildings() {
  const s = useStore();
  const L = useLookups();
  const [q, setQ] = useState(""); const [org, setOrg] = useState("");
  const qq = q.trim().toLowerCase();
  const list = s.buildings.filter((b) => (!org || String(b.orgId) === org) && (!qq || `${b.name} ${b.address} ${b.city} ${L.org(b.orgId)?.name ?? ""} ${b.access ?? ""}`.toLowerCase().includes(qq)));
  return (
    <div>
      <PageHeader title="Buildings" sub="Sites, access notes, equipment and recent work." />
      <div className="card p-3 mb-4 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-56 max-w-md"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" /><input className="field !pl-8" placeholder="Name, address, city, customer, access notes" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="field !w-auto" value={org} onChange={(e) => setOrg(e.target.value)} aria-label="Customer"><option value="">All customers</option>{s.orgs.filter((o) => s.buildings.some((b) => b.orgId === o.id)).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        <span className="text-[13px] text-ink-3">{list.length} of {s.buildings.length}</span>
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {list.map((b) => {
          const eq = s.equipment.filter((e) => e.buildingId === b.id);
          const recent = s.workOrders.filter((w) => w.buildingId === b.id && w.kind === "WO").sort((a, c) => c.id - a.id).slice(0, 3);
          return (
            <div key={b.id} id={`b${b.id}`} className="card p-4 target:ring-2 target:ring-primary">
              <div className="font-semibold">{b.name}</div>
              <div className="text-ink-2">{b.address}, {b.city}</div>
              <Link href={`/orgs?id=${b.orgId}`} className="block text-[12.5px] text-ink-3 hover:text-primary">{L.org(b.orgId)?.name}</Link>
              {b.access && <div className="mt-2 text-[12.5px] rounded-md p-2 bg-sunken flex gap-2"><KeyRound size={13} className="mt-0.5 shrink-0 text-ink-3" />{b.access}</div>}
              <div className="mt-3 label flex items-center gap-1"><Wrench size={12} />Equipment ({eq.length}){eq.length > 0 && <Link href={`/labels?building=${b.id}`} className="ml-auto text-primary normal-case font-normal">QR labels</Link>}</div>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {eq.map((e) => <Link href={`/equipment?id=${e.id}`} key={e.id} className="text-[12px] px-1.5 py-0.5 rounded bg-sunken hover:bg-primary-soft hover:text-primary" title={[e.manufacturer, e.model, e.location].filter(Boolean).join(" · ")}><span className="font-mono">{e.tag}</span> {e.type}{e.lastInspected ? ` · insp. ${fmtDate(e.lastInspected)}` : ""}</Link>)}
                {eq.length === 0 && <span className="text-[12.5px] text-ink-3">None on file</span>}
              </div>
              <div className="mt-3"><MergeInto kind="building" keepId={b.id} /></div>
              {recent.length > 0 && (
                <ul className="mt-3 border-t border-line pt-2 space-y-1.5">
                  {recent.map((w) => <li key={w.id} className="flex items-center gap-2 text-[13px]"><Link href={`/work-orders/view?id=${w.id}`} className="num text-primary font-medium">#{w.id}</Link><span className="truncate flex-1 text-ink-2">{w.customerRequest}</span><WOStatusBadge s={deriveStatus(w)} size="sm" /></li>)}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
