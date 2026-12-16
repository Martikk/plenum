"use client";
import { Building2, Check, MapPin, Pencil, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLookups, useStore } from "@/lib/store";
import Link from "next/link";
import { altAddressFields, buildingAltAddresses, hasPos, parseLatLng } from "@/lib/logic";
import { useCan } from "@/lib/perms";
import { apiEnabled, geocodeBuildings } from "@/lib/api";
import type { Building } from "@/lib/types";

/** M-332: alternate civic addresses, one per line. Keeps its own text while typing so a new line can be started. */
export function AltAddresses({ b, onChange, label = "Other addresses", className = "field min-h-16" }: { b: { extraAddress?: string; moreAddresses?: string[] }; onChange: (x: { extraAddress?: string; moreAddresses?: string[] }) => void; label?: string; className?: string }) {
  const [t, setT] = useState(() => buildingAltAddresses(b).join("\n"));
  return <textarea aria-label={label} className={className} placeholder="One per line (other entrance, second street front)" value={t} onChange={(e) => { setT(e.target.value); onChange(altAddressFields(e.target.value)); }} />;
}

/** A building's name that opens its building page (T-45). */
export function BuildingLink({ id, className, children }: { id?: number; className?: string; children?: React.ReactNode }) {
  const L = useLookups(); const b = id ? L.building(id) : undefined;
  if (!b) return <>{children ?? null}</>;
  return <Link href={`/buildings?id=${b.id}`} className={className ?? "hover:text-primary hover:underline"}>{children ?? b.name}</Link>;
}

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

/** "New building" (GPP Find › Buildings › +): office staff add a site; onCreated gets the new id. */
export function NewBuildingButton({ onCreated, orgId, small }: { onCreated?: (id: number) => void; orgId?: number; small?: boolean }) {
  const s = useStore(); const can = useCan(); const ref = useRef<HTMLDialogElement>(null);
  const blank = { name: "", orgId: orgId ? String(orgId) : "", address: "", city: "", zone: "", access: "", keysRequired: false };
  const [f, setF] = useState(blank); const [err, setErr] = useState<Record<string, string>>({}); const [isOpen, setOpen] = useState(false);
  // Header "New ▾ → Building" (and "n b") land on /buildings?new=1 with the form open (T-50).
  useEffect(() => {
    if (window.location.pathname.replace(/\/$/, "") !== "/buildings" || new URLSearchParams(window.location.search).get("new") !== "1" || !can("office.records")) return;
    setOpen(true); ref.current?.showModal(); window.history.replaceState(null, "", "/buildings");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!can("office.records")) return null;
  // The form is only rendered while open so its labels (City, Zone…) don't clash with the page's own filters.
  const open = () => { setF(blank); setErr({}); setOpen(true); ref.current?.showModal(); };
  const close = () => ref.current?.close();
  const save = () => {
    const e: Record<string, string> = {};
    if (!f.name.trim()) e.name = "Enter the building name";
    if (!f.orgId) e.orgId = "Pick the customer";
    if (s.buildings.some((b) => b.name.trim().toLowerCase() === f.name.trim().toLowerCase() && String(b.orgId) === f.orgId)) e.name = "This customer already has a building with that name";
    setErr(e); if (Object.keys(e).length) return;
    const id = s.saveRecord("building", { name: f.name.trim(), orgId: Number(f.orgId), address: f.address.trim(), city: f.city.trim(),
      ...(f.zone ? { zone: f.zone } : {}), ...(f.access.trim() ? { access: f.access.trim() } : {}), keysRequired: f.keysRequired });
    close(); onCreated?.(id);
  };
  const fld = (k: "name" | "address" | "city", label: string, req?: boolean) => (
    <label className="block"><span className="label">{label}{req ? " *" : ""}</span>
      <input className="field mt-1" value={f[k]} onChange={(ev) => setF({ ...f, [k]: ev.target.value })} aria-invalid={!!err[k]} aria-describedby={err[k] ? `nb-${k}-err` : undefined} required={req} />
      {err[k] && <span id={`nb-${k}-err`} role="alert" className="text-[12.5px]" style={{ color: "var(--danger)" }}>{err[k]}</span>}</label>);
  return (
    <>
      <button type="button" className={`btn${small ? " btn-sm" : ""}`} onClick={open}><Building2 size={small ? 13 : 15} />New building</button>
      <dialog ref={ref} aria-labelledby="nb-h" className="card p-0 w-[min(520px,calc(100vw-32px))] backdrop:bg-black/30 text-ink m-auto"
        onClick={(e) => { if (e.target === ref.current) close(); }} onClose={() => setOpen(false)}>
        {isOpen && <form method="dialog" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
          <div className="flex items-center px-5 h-12 border-b border-line"><h2 id="nb-h" className="font-semibold flex-1">New building</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={close} aria-label="Close"><X size={14} /></button></div>
          <div className="p-5 grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">{fld("name", "Building name", true)}</div>
            <label className="block sm:col-span-2"><span className="label">Customer *</span>
              <select className="field mt-1" value={f.orgId} onChange={(ev) => setF({ ...f, orgId: ev.target.value })} aria-invalid={!!err.orgId} aria-describedby={err.orgId ? "nb-org-err" : undefined} required>
                <option value="">Choose…</option>{[...s.orgs].sort((a, b) => a.name.localeCompare(b.name)).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
              {err.orgId && <span id="nb-org-err" role="alert" className="text-[12.5px]" style={{ color: "var(--danger)" }}>{err.orgId}</span>}</label>
            {fld("address", "Street address")}
            {fld("city", "City")}
            <label className="block"><span className="label">Zone</span>
              <select className="field mt-1" value={f.zone} onChange={(ev) => setF({ ...f, zone: ev.target.value })}><option value="">None</option>{(s.settings.zones ?? []).map((z) => <option key={z}>{z}</option>)}</select></label>
            <label className="flex items-center gap-2 self-end pb-2"><input type="checkbox" checked={f.keysRequired} onChange={(ev) => setF({ ...f, keysRequired: ev.target.checked })} />Keys required</label>
            <label className="block sm:col-span-2"><span className="label">Access notes</span>
              <textarea className="field mt-1 min-h-16" value={f.access} onChange={(ev) => setF({ ...f, access: ev.target.value })} placeholder="Parking, entry, who to call" /></label>
          </div>
          <div className="px-5 pb-5 flex justify-end gap-2"><button type="button" className="btn" onClick={close}>Cancel</button><button type="submit" className="btn btn-primary">Create building</button></div>
        </form>}
      </dialog>
    </>
  );
}
