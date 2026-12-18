"use client";
import {usePaging} from "@/components/paging";
import {RecordSheet} from "@/components/record-sheet";
import { SiteCodes } from "@/components/site-codes";
import Link from "next/link";
import { KeyRound, MapPin, Search, Wrench } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LayoutSwitch, useLayout, type Layout } from "@/components/classic";
import { ClassicBuildingCard, ClassicBuildingSearch } from "./classic";
import { BuildingCard } from "./card";
import { LocateAll, NewBuildingButton, SiteZone } from "@/components/building-ui";
import { useLookups, useStore } from "@/lib/store";
import { deriveStatus, duplicateIds, dupKey, fmtDate } from "@/lib/logic";
import { Chip, Empty, PageHeader, WOStatusBadge } from "@/components/ui";
import { MergeInto } from "@/components/admin-tools";

function Page() {
  const [layout, setLayout] = useLayout();
  const sp = useSearchParams();
  const [hashId, setHashId] = useState(0);
  useEffect(() => { const read = () => { const m = /^#b(\d+)$/.exec(window.location.hash); setHashId(m ? Number(m[1]) : 0); }; read(); window.addEventListener("hashchange", read); return () => window.removeEventListener("hashchange", read); }, [sp]);
  const id = Number(sp.get("id"));
  if (layout === "classic") return id || hashId ? <ClassicBuildingCard key={id || hashId} id={id || hashId} setLayout={setLayout} /> : <ClassicBuildingSearch setLayout={setLayout} />;
  // Modern: ?id= opens the building page; #b<id> (the page's Back link) returns to that card in the list.
  if (id) return <><LayoutSwitch layout={layout} setLayout={setLayout} className="float-right ml-3" /><BuildingCard key={id} id={id} /></>;
  return <Buildings layout={layout} setLayout={setLayout} id={hashId} />;
}
export default function BuildingsPage() { return <Suspense><Page /></Suspense>; }

function Buildings({ layout, setLayout, id }: { layout: Layout; setLayout: (l: Layout) => void; id: number }) {
  const s = useStore();
  const L = useLookups();
  const [q, setQ] = useState(""); const [org, setOrg] = useState(""); const [zone, setZone] = useState(""); const [dupOnly, setDupOnly] = useState(false);
  const dups = duplicateIds(s.buildings, (b) => dupKey(b.address));
  const zones = s.settings.zones ?? [];
  useEffect(() => { if (id) document.getElementById(`b${id}`)?.scrollIntoView({ block: "center" }); }, [id]);
  const qq = q.trim().toLowerCase();
  const list = s.buildings.filter((b) => !dupOnly || dups.has(b.id)).filter((b) => (!org || String(b.orgId) === org) && (!zone || (zone === "-" ? !b.zone : b.zone === zone)) && (!qq || `${b.name} ${b.address} ${b.city} ${L.org(b.orgId)?.name ?? ""} ${b.access ?? ""}`.toLowerCase().includes(qq)));
  const paged=usePaging(list,id,36);
  return (
    <div>
      <PageHeader title="Buildings" sub="Sites, access notes, equipment and recent work." actions={<><NewBuildingButton onCreated={(nid) => { setQ(""); setOrg(""); setZone(""); setTimeout(() => document.getElementById(`b${nid}`)?.scrollIntoView({ block: "center" }), 50); }} /><LayoutSwitch layout={layout} setLayout={setLayout} className="" /></>} />
      <div className="card p-3 mb-4 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-56 max-w-md"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" /><input className="field !pl-8" placeholder="Name, address, city, customer, access notes" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="field !w-auto" value={org} onChange={(e) => setOrg(e.target.value)} aria-label="Customer"><option value="">All customers</option>{s.orgs.filter((o) => s.buildings.some((b) => b.orgId === o.id)).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        <select className="field !w-auto" value={zone} onChange={(e) => setZone(e.target.value)} aria-label="Zone"><option value="">All zones</option>{zones.map((z) => <option key={z}>{z}</option>)}<option value="-">No zone</option></select>
        {dups.size > 0 && <Chip active={dupOnly} onClick={() => setDupOnly(!dupOnly)} count={dups.size}>Same address</Chip>}
        <span className="text-[13px] text-ink-3">{list.length} of {s.buildings.length}</span>
        <LocateAll />
        <Link href="/map" className="btn btn-sm ml-auto"><MapPin size={13} />Map</Link>
      </div>
      <RecordSheet kind="building" records={list}/>
      {list.length === 0 && <div className="card"><Empty>No buildings match these filters.<div className="mt-3"><button className="btn btn-sm" onClick={() => { setQ(""); setOrg(""); setZone(""); setDupOnly(false); }}>Clear filters</button></div></Empty></div>}
      {paged.controls}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {paged.visible.map((b) => {
          const eq = s.equipment.filter((e) => e.buildingId === b.id);
          const recent = s.workOrders.filter((w) => w.buildingId === b.id && w.kind === "WO").sort((a, c) => c.id - a.id).slice(0, 3);
          return (
            <div key={b.id} id={`b${b.id}`} className="card p-4 min-w-0 target:ring-2 target:ring-primary">
              <Link href={`/buildings?id=${b.id}`} className="font-semibold hover:text-primary break-words">{b.name}</Link>
              <div className="text-ink-2">{b.address}, {b.city}</div>
              <Link href={`/orgs?id=${b.orgId}`} className="block text-[12.5px] text-ink-3 hover:text-primary">{L.org(b.orgId)?.name}</Link>
              <SiteZone b={b} />
              <SiteCodes b={b} />
              {b.access && <div className="mt-2 text-[12.5px] rounded-md p-2 bg-sunken flex gap-2"><KeyRound size={13} className="mt-0.5 shrink-0 text-ink-3" />{b.access}</div>}
              <div className="mt-3 label flex items-center gap-1"><Wrench size={12} />Equipment ({eq.length}){eq.length > 0 && <Link href={`/labels?building=${b.id}`} className="ml-auto text-primary normal-case font-normal">QR labels</Link>}</div>
              <div className="flex flex-wrap gap-1.5 mt-1">
                {eq.map((e) => <Link href={`/equipment?id=${e.id}`} key={e.id} className="text-[12px] px-1.5 py-0.5 rounded bg-sunken hover:bg-primary-soft hover:text-primary" title={[e.manufacturer, e.model, e.location].filter(Boolean).join(" · ")}><span className="font-mono">{e.tag}</span> {e.type}{e.lastInspected ? ` · insp. ${fmtDate(e.lastInspected)}` : ""}</Link>)}
                {eq.length === 0 && <span className="text-[12.5px] text-ink-3">None on file</span>}
              </div>
              <div className="mt-3"><MergeInto kind="building" keepId={b.id} /></div>
              {recent.length > 0 && (
                <ul className="mt-3 border-t border-line pt-2 space-y-1.5">
                  {recent.map((w) => <li key={w.id} className="flex items-center gap-2 text-[13px]"><Link href={`/work-orders/view?id=${w.id}`} className="num text-primary font-medium">#{w.id}</Link><span className="truncate flex-1 min-w-0 text-ink-2">{w.customerRequest}</span><WOStatusBadge s={deriveStatus(w)} size="sm" /></li>)}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

