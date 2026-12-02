"use client";
import { Check, MapPin, Pencil } from "lucide-react";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { hasPos, parseLatLng } from "@/lib/logic";
import { useCan } from "@/lib/perms";
import { apiEnabled, geocodeBuildings } from "@/lib/api";
import type { Building } from "@/lib/types";

/** Zone and map position of a site; office can set them (position from coordinates or a map link). */
export function SiteZone({ b }: { b: Building }) {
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
export function LocateAll() {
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
