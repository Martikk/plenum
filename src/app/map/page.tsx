"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Crosshair, MapPin, Minus, Plus } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { deriveStatus, fitView, hasPos, kmBetween, worldPx, ymd } from "@/lib/logic";
import { PageHeader, WOStatusBadge } from "@/components/ui";
import type { Building, Role, WorkOrder } from "@/lib/types";

const COLORS = ["#2563eb", "#d97706", "#059669", "#db2777", "#7c3aed", "#0891b2", "#65a30d", "#dc2626"];
const TECH_TYPES: Role["type"][] = ["Primary Tech", "Secondary Tech", "Team Leader"];
const H = 520, TILE = 256;
type Stop = { w: WorkOrder; r: Role; b: Building };
/** Rough urban drive time from straight-line distance (roads ~1.35× longer, ~35 km/h average). Real routing: Google Maps link. */
const driveMin = (km: number) => Math.max(5, Math.round(((km * 1.35) / 35) * 60 / 5) * 5);
const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" }) : "");

/** Assignments map: where today's visits are and in what order each tech drives them; or where open work sits by zone. */
export default function AssignmentsMap() {
  const s = useStore(); const L = useLookups();
  const [day, setDay] = useState(() => ymd(new Date()));
  const [mode, setMode] = useState<"visits" | "open">("visits");
  const [zone, setZone] = useState(""); const [tech, setTech] = useState("");
  const [tiles, setTiles] = useState(true);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => { try { if (localStorage.getItem("plenum-map-tiles") === "off") setTiles(false); } catch {} }, []);
  const setTilesP = (v: boolean) => { setTiles(v); try { localStorage.setItem("plenum-map-tiles", v ? "on" : "off"); } catch {} };

  const zones = s.settings.zones ?? [];
  const techs = s.people.filter((p) => p.kind === "staff" && p.group !== "Office");
  const colorOf = (pid?: number) => COLORS[Math.max(0, techs.findIndex((t) => t.id === pid)) % COLORS.length];
  const inZone = (b?: Building) => !zone || (b?.zone ?? "") === zone;

  // Visits on the day, grouped by tech in time order.
  const routes = useMemo(() => {
    const m = new Map<number, Stop[]>();
    for (const w of s.workOrders) {
      if (w.kind !== "WO") continue;
      const b = s.buildings.find((x) => x.id === w.buildingId); if (!b || !inZone(b)) continue;
      for (const r of w.roles) {
        if (!TECH_TYPES.includes(r.type) || r.personId == null || !r.start || ymd(new Date(r.start)) !== day || r.status === "Declined") continue;
        if (tech && String(r.personId) !== tech) continue;
        m.set(r.personId, [...(m.get(r.personId) ?? []), { w, r, b }]);
      }
    }
    for (const v of m.values()) v.sort((a, b) => a.r.start!.localeCompare(b.r.start!));
    return [...m.entries()].sort((a, b) => (L.person(a[0])?.name ?? "").localeCompare(L.person(b[0])?.name ?? ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.workOrders, s.buildings, day, zone, tech]);

  // Open work by building.
  const open = useMemo(() => {
    const m = new Map<number, WorkOrder[]>();
    for (const w of s.workOrders) {
      if (w.kind !== "WO" || w.closed || deriveStatus(w) === "Complete") continue;
      const b = s.buildings.find((x) => x.id === w.buildingId); if (!b || !inZone(b)) continue;
      if (tech && !w.roles.some((r) => String(r.personId) === tech)) continue;
      m.set(b.id, [...(m.get(b.id) ?? []), w]);
    }
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.workOrders, s.buildings, zone, tech]);

  const placeIds = mode === "visits" ? [...new Set(routes.flatMap(([, v]) => v.map((x) => x.b.id)))] : [...open.keys()];
  const places = placeIds.map((id) => s.buildings.find((b) => b.id === id)!).filter(Boolean);
  const located = places.filter(hasPos);
  const missing = places.filter((b) => !hasPos(b));

  // Viewport: fit to points; the user can zoom and drag.
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(800);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth || 800)); ro.observe(el); setW(el.clientWidth || 800); return () => ro.disconnect(); }, []);
  const fitKey = located.map((b) => b.id).join(",") + "|" + W;
  const [view, setView] = useState(() => fitView([], 800, H));
  useEffect(() => { setView(fitView(located, W, H)); setSel(null); /* refit when the set of places changes */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);
  const zoomBy = (dz: number) => setView((v) => {
    const z = Math.max(3, Math.min(18, v.z + dz)); const k = 2 ** (z - v.z);
    const cx = v.left + W / 2, cy = v.top + H / 2;
    return { z, left: cx * k - W / 2, top: cy * k - H / 2 };
  });
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const px = (b: { lat: number; lng: number }) => { const p = worldPx(b.lat, b.lng, view.z); return { x: p.x - view.left, y: p.y - view.top }; };

  const tileEls: React.ReactNode[] = [];
  if (tiles) {
    const n = 2 ** view.z;
    for (let tx = Math.floor(view.left / TILE); tx <= Math.floor((view.left + W) / TILE); tx++)
      for (let ty = Math.floor(view.top / TILE); ty <= Math.floor((view.top + H) / TILE); ty++) {
        if (ty < 0 || ty >= n) continue;
        const wx = ((tx % n) + n) % n;
        tileEls.push(<img key={`${view.z}-${tx}-${ty}`} alt="" draggable={false} src={`https://tile.openstreetmap.org/${view.z}/${wx}/${ty}.png`}
          style={{ position: "absolute", left: tx * TILE - view.left, top: ty * TILE - view.top, width: TILE, height: TILE }} referrerPolicy="strict-origin-when-cross-origin" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />);
      }
  }

  const shift = (d: number) => { const x = new Date(day + "T12:00"); x.setDate(x.getDate() + d); setDay(ymd(x)); };
  const selB = sel != null ? s.buildings.find((b) => b.id === sel) : undefined;
  const selWos = selB ? (mode === "visits" ? routes.flatMap(([, v]) => v.filter((x) => x.b.id === selB.id)).map((x) => x.w) : open.get(selB.id) ?? []) : [];

  return (
    <div className="space-y-4">
      <PageHeader title="Assignments map" sub="Where the work is and the order each tech drives it. Straight-line distances; positions are set on Buildings." />
      <div className="card p-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-line overflow-hidden" role="group" aria-label="Show">
          {([["visits", "Visits on a day"], ["open", "Open work orders"]] as const).map(([k, t]) => <button key={k} className={`px-3 h-8 text-[13px] ${mode === k ? "bg-primary text-[var(--primary-fg)]" : "hover:bg-sunken"}`} aria-pressed={mode === k} onClick={() => setMode(k)}>{t}</button>)}
        </div>
        {mode === "visits" && <div className="flex items-center gap-1">
          <button className="btn btn-sm btn-ghost" aria-label="Previous day" onClick={() => shift(-1)}><ChevronLeft size={15} /></button>
          <input type="date" className="field !w-40 !h-8" aria-label="Day" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
          <button className="btn btn-sm btn-ghost" aria-label="Next day" onClick={() => shift(1)}><ChevronRight size={15} /></button>
          <button className="btn btn-sm" onClick={() => setDay(ymd(new Date()))}>Today</button>
        </div>}
        <select className="field !w-auto !h-8" aria-label="Zone" value={zone} onChange={(e) => setZone(e.target.value)}><option value="">All zones</option>{zones.map((z) => <option key={z}>{z}</option>)}</select>
        <select className="field !w-auto !h-8" aria-label="Tech" value={tech} onChange={(e) => setTech(e.target.value)}><option value="">All techs</option>{techs.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
        <label className="ml-auto text-[13px] flex items-center gap-1.5"><input type="checkbox" checked={tiles} onChange={(e) => setTilesP(e.target.checked)} />Street map</label>
      </div>

      <div className="grid xl:grid-cols-[1fr_340px] gap-4">
        <div className="card overflow-hidden self-start">
          <div ref={box} className="relative overflow-hidden select-none touch-none" style={{ height: H, background: "var(--sunken)", cursor: drag.current ? "grabbing" : "grab" }}
            onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button")) return; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, left: view.left, top: view.top }; }}
            onPointerMove={(e) => { const d = drag.current; if (d) setView((v) => ({ ...v, left: d.left - (e.clientX - d.x), top: d.top - (e.clientY - d.y) })); }}
            onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
            onWheel={(e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1 : -1); } }}>
            {tileEls}
            <svg className="absolute inset-0 pointer-events-none" width={W} height={H} aria-hidden>
              {mode === "visits" && routes.map(([pid, stops]) => {
                const pts = stops.filter((x) => hasPos(x.b)).map((x) => px(x.b as { lat: number; lng: number }));
                return pts.length > 1 ? <polyline key={pid} points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={colorOf(pid)} strokeWidth={3} strokeOpacity={0.85} strokeDasharray="8 5" /> : null;
              })}
            </svg>
            {located.map((b) => {
              const p = px(b);
              if (p.x < -20 || p.y < -20 || p.x > W + 20 || p.y > H + 20) return null;
              const visits = mode === "visits" ? routes.flatMap(([pid, v]) => v.map((x, i) => ({ pid, i, x }))).filter((v) => v.x.b.id === b.id) : [];
              const n = mode === "visits" ? visits.length : open.get(b.id)?.length ?? 0;
              const one = mode === "visits" && new Set(visits.map((v) => v.pid)).size === 1;
              const color = one ? colorOf(visits[0].pid) : "#334155";
              const label = mode === "visits" ? visits.map((v) => `${L.person(v.pid)?.name} stop ${v.i + 1}`).join(", ") : `${n} open`;
              return (
                <button key={b.id} className="absolute -translate-x-1/2 -translate-y-full flex flex-col items-center focus-visible:outline-2" style={{ left: p.x, top: p.y }}
                  aria-label={`${b.name}: ${label}`} aria-pressed={sel === b.id} onClick={() => setSel(sel === b.id ? null : b.id)}>
                  <span className="rounded-full text-white text-[11.5px] font-semibold px-1.5 min-w-5 h-5 grid place-items-center shadow" style={{ background: color, outline: sel === b.id ? "2px solid #fff" : undefined }}>
                    {one ? visits.map((v) => v.i + 1).join(", ") : mode === "visits" ? `${new Set(visits.map((v) => v.pid)).size} techs` : n}</span>
                  <span className="w-0.5 h-2" style={{ background: color }} />
                </button>);
            })}
            {selB && hasPos(selB) && (() => { const p = px(selB); return (
              <div className="absolute card p-2.5 text-[12.5px] w-72 z-10 shadow-lg" style={{ left: Math.min(Math.max(8, p.x - 144), W - 296), top: Math.max(8, p.y - 34 - 8 - 150) }}>
                <div className="font-semibold">{selB.name}</div><div className="text-ink-3">{selB.address}, {selB.city}{selB.zone ? ` · ${selB.zone}` : ""}</div>
                <ul className="mt-1 space-y-0.5">{selWos.slice(0, 5).map((w) => <li key={w.id} className="flex gap-1.5 items-center"><Link className="num text-primary" href={`/work-orders/view?id=${w.id}`}>#{w.id}</Link><span className="truncate flex-1">{w.customerRequest}</span></li>)}</ul>
                <a className="text-primary mt-1 inline-block" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${selB.lat},${selB.lng}`}>Directions</a>
              </div>); })()}
            {located.length === 0 && <div className="absolute inset-0 grid place-items-center text-ink-3 text-[14px] pointer-events-none">{places.length ? "None of these sites has a map position yet." : "Nothing to show for this filter."}</div>}
            <div className="absolute right-2 top-2 flex flex-col gap-1">
              <button className="btn btn-sm !px-1.5 bg-surface" aria-label="Zoom in" onClick={() => zoomBy(1)}><Plus size={14} /></button>
              <button className="btn btn-sm !px-1.5 bg-surface" aria-label="Zoom out" onClick={() => zoomBy(-1)}><Minus size={14} /></button>
              <button className="btn btn-sm !px-1.5 bg-surface" aria-label="Fit all" onClick={() => setView(fitView(located, W, H))}><Crosshair size={14} /></button>
            </div>
            {tiles && <div className="absolute right-0 bottom-0 text-[10.5px] px-1.5 py-0.5 bg-white/80 text-slate-700">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap</a> contributors</div>}
          </div>
        </div>

        <aside className="space-y-3">
          {mode === "visits" ? (
            routes.length === 0 ? <div className="card p-4 text-ink-3 text-[13.5px]">No visits scheduled{zone ? ` in ${zone}` : ""} on this day.</div> :
            routes.map(([pid, stops]) => {
              const pos = stops.map((x) => x.b).filter(hasPos);
              const km = pos.slice(1).reduce((t, b, i) => t + kmBetween(pos[i], b), 0);
              return (
                <section key={pid} className="card p-3" aria-label={`Route for ${L.person(pid)?.name}`}>
                  <div className="flex items-center gap-2 mb-1"><span className="size-3 rounded-full" style={{ background: colorOf(pid) }} /><span className="font-semibold flex-1">{L.person(pid)?.name}</span>
                    <span className="text-[12px] text-ink-3 num">{stops.length} stop{stops.length === 1 ? "" : "s"}{pos.length > 1 ? ` · ~${km.toFixed(1)} km, ~${driveMin(km)} min driving (est.)` : ""}</span></div>
                  {(() => { const addr = stops.map((x) => `${x.b.address}, ${x.b.city}, BC`).filter((a, i, arr) => a !== arr[i - 1]);
                    const url = `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${encodeURIComponent(addr[addr.length - 1])}${addr.length > 1 ? `&waypoints=${encodeURIComponent(addr.slice(0, -1).slice(0, 9).join("|"))}` : ""}`;
                    return <a className="text-[12.5px] text-primary inline-block mb-1" target="_blank" rel="noopener noreferrer" href={url}>Open route in Google Maps</a>; })()}
                  <ol className="text-[13px] space-y-1">
                    {stops.map((x, i) => (
                      <li key={`${x.w.id}-${x.r.id}`} className="flex items-start gap-2">
                        <span className="num text-ink-3 w-4 text-right">{i + 1}</span>
                        <span className="flex-1 min-w-0"><span className="num text-ink-2">{hm(x.r.start)}</span> <Link className="text-primary num" href={`/work-orders/view?id=${x.w.id}`}>#{x.w.id}</Link> {x.b.name}
                          {!hasPos(x.b) && <span className="text-[11.5px] ml-1" style={{ color: "var(--warn)" }}>no position</span>}</span>
                        <WOStatusBadge s={deriveStatus(x.w)} size="sm" />
                      </li>))}
                  </ol>
                </section>);
            })
          ) : (
            <section className="card p-3">
              <div className="font-semibold mb-1">Open work by zone</div>
              <ul className="text-[13px] space-y-0.5">
                {[...zones, ""].map((z) => { const n = [...open.entries()].filter(([bid]) => (s.buildings.find((b) => b.id === bid)?.zone ?? "") === z).reduce((t, [, v]) => t + v.length, 0);
                  return n ? <li key={z || "none"} className="flex"><button className="flex-1 text-left hover:text-primary" onClick={() => setZone(z)}>{z || "No zone"}</button><span className="num">{n}</span></li> : null; })}
              </ul>
            </section>
          )}
          {missing.length > 0 && (
            <section className="card p-3 text-[13px]">
              <div className="font-semibold flex items-center gap-1.5 mb-1"><MapPin size={14} />Not on the map ({missing.length})</div>
              <ul className="space-y-0.5">{missing.map((b) => <li key={b.id}><Link className="text-primary" href={`/buildings?id=${b.id}#b${b.id}`}>{b.name}</Link> <span className="text-ink-3">— set its position on Buildings</span></li>)}</ul>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
