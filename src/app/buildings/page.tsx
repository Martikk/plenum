"use client";
import { SiteCodes } from "@/components/site-codes";
import Link from "next/link";
import { Check, KeyRound, MapPin, Pencil, Search, Wrench } from "lucide-react";
import { useState } from "react";
import { useLookups, useStore } from "@/lib/store";
import { deriveStatus, fmtDate, hasPos, parseLatLng } from "@/lib/logic";
import { useCan } from "@/lib/perms";
import { apiEnabled, geocodeBuildings } from "@/lib/api";
import type { Building } from "@/lib/types";
import { PageHeader, WOStatusBadge } from "@/components/ui";
import { MergeInto } from "@/components/admin-tools";

export default function Buildings() {
  const s = useStore();
  const L = useLookups();
  const [q, setQ] = useState(""); const [org, setOrg] = useState(""); const [zone, setZone] = useState("");
  const zones = s.settings.zones ?? [];
  const qq = q.trim().toLowerCase();
  const list = s.buildings.filter((b) => (!org || String(b.orgId) === org) && (!zone || (zone === "-" ? !b.zone : b.zone === zone)) && (!qq || `${b.name} ${b.address} ${b.city} ${L.org(b.orgId)?.name ?? ""} ${b.access ?? ""}`.toLowerCase().includes(qq)));
  return (
    <div>
      <PageHeader title="Buildings" sub="Sites, access notes, equipment and recent work." />
      <div className="card p-3 mb-4 flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-56 max-w-md"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" /><input className="field !pl-8" placeholder="Name, address, city, customer, access notes" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select className="field !w-auto" value={org} onChange={(e) => setOrg(e.target.value)} aria-label="Customer"><option value="">All customers</option>{s.orgs.filter((o) => s.buildings.some((b) => b.orgId === o.id)).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
        <select className="field !w-auto" value={zone} onChange={(e) => setZone(e.target.value)} aria-label="Zone"><option value="">All zones</option>{zones.map((z) => <option key={z}>{z}</option>)}<option value="-">No zone</option></select>
        <span className="text-[13px] text-ink-3">{list.length} of {s.buildings.length}</span>
        <LocateAll />
        <Link href="/map" className="btn btn-sm ml-auto"><MapPin size={13} />Map</Link>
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

/** Zone and map position of a site; office can set them (position from coordinates or a map link). */
function SiteZone({ b }: { b: Building }) {
  const s = useStore(); const can = useCan();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false); const [note, setNote] = useState<string | null>(null);
  const [zone, setZone] = useState(b.zone ?? ""); const [pos, setPos] = useState(hasPos(b) ? `${b.lat}, ${b.lng}` : "");
  const parsed = parseLatLng(pos);
  const bad = pos.trim() !== "" && !parsed;
  const zones = [...new Set([...(s.settings.zones ?? []), ...(b.zone ? [b.zone] : [])])];
  if (!open) return (
    <div className="mt-1 flex items-center gap-2 text-[12.5px] text-ink-3">
      {b.zone ? <span className="px-1.5 rounded bg-sunken text-ink-2">{b.zone}</span> : <span>No zone</span>}
      {hasPos(b) ? <a className="inline-flex items-center gap-0.5 hover:text-primary" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${b.lat},${b.lng}`}><MapPin size={12} />on map</a> : <span style={{ color: "var(--warn)" }}>no map position</span>}
      {can("office.records") && <button className="ml-auto hover:text-primary inline-flex items-center gap-0.5" aria-label={`Set zone and position for ${b.name}`} onClick={() => setOpen(true)}><Pencil size={12} />Zone / position</button>}
    </div>);
  return (
    <div className="mt-2 rounded-md border border-line p-2 space-y-2 text-[13px]">
      <label className="block"><span className="label">Zone</span><select className="field !h-8" value={zone} onChange={(e) => setZone(e.target.value)}><option value="">— none —</option>{zones.map((z) => <option key={z}>{z}</option>)}</select></label>
      <label className="block"><span className="label">Map position</span><input className="field !h-8" placeholder="49.2645, -123.164 or paste a Google Maps link" value={pos} onChange={(e) => setPos(e.target.value)} aria-invalid={bad} /></label>
      {bad ? <div style={{ color: "var(--danger)" }}>Can't read a position from that. Use “latitude, longitude” or a map link with coordinates in it.</div> : parsed && <div className="text-ink-3 num">{parsed.lat}, {parsed.lng}</div>}
      {apiEnabled && <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={async () => { setBusy(true); setNote(null); try { const [r] = await geocodeBuildings([b.id]); if (r?.found) { setPos(`${r.lat}, ${r.lng}`); setNote(`Found: ${r.label}`); } else setNote(r?.error ?? "No match for this address — paste a map link instead."); } catch (e) { setNote((e as Error).message); } finally { setBusy(false); } }}><MapPin size={12} />{busy ? "Looking up…" : "Look up from address"}</button>}
      {note && <div className="text-[12px] text-ink-3">{note}{note.startsWith("Found") && " · © OpenStreetMap contributors"}</div>}
      <div className="flex gap-2">
        <button className="btn btn-sm btn-primary" disabled={bad} onClick={() => { s.saveRecord("building", { ...b, zone: zone || undefined, lat: parsed?.lat, lng: parsed?.lng }); setOpen(false); }}><Check size={13} />Save</button>
        <button className="btn btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>);
}

/** Office: find positions for buildings that have none, from their addresses (a few at a time, OpenStreetMap). */
function LocateAll() {
  const s = useStore(); const can = useCan();
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const missing = s.buildings.filter((b) => !hasPos(b));
  if (!apiEnabled || !can("office.records") || (!missing.length && !msg)) return null;
  return (<>
    {missing.length > 0 && <button className="btn btn-sm" disabled={busy} onClick={async () => {
      setBusy(true); setMsg(null);
      try {
        const r = await geocodeBuildings(missing.slice(0, 10).map((b) => b.id));
        useStore.setState((st) => ({ buildings: st.buildings.map((b) => { const h = r.find((x) => x.id === b.id && x.found); return h ? { ...b, lat: h.lat, lng: h.lng } : b; }) }));
        const found = r.filter((x) => x.found).length;
        setMsg(`Placed ${found} of ${r.length}${missing.length > 10 ? ` (${missing.length - 10} more: run again)` : ""}${found < r.length ? " — set the rest by hand" : ""}. © OpenStreetMap contributors`);
      } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
    }}><MapPin size={13} />{busy ? "Locating…" : `Locate ${missing.length} without a position`}</button>}
    {msg && <span role="status" className="text-[12.5px] text-ink-3">{msg}</span>}
  </>);
}
