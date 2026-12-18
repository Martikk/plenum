import { useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { directions, stopLocation, routeDay } from "@/lib/bc-routes";
type Visit = {
  id: number;
  lat: number;
  lng: number;
  start: number;
  name: string;
  location: string;
};
function km(a: Visit, b: Visit) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((a.lng - b.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}
function lengthOf(v: Visit[]) {
  return v.slice(1).reduce((sum, b, i) => sum + km(v[i], b), 0);
}
function shorten(stops: Visit[]) {
  const v = stops.slice();
  for (let pass = 0; pass < 10; pass++) {
    let improved = false;
    for (let i = 1; i < v.length - 2; i++)
      for (let j = i + 1; j < v.length - 1; j++) {
        const [a, b, c, d] = [v[i - 1], v[i], v[j], v[j + 1]];
        if (km(a, c) + km(b, d) + 0.01 < km(a, b) + km(c, d)) {
          v.splice(i, j - i + 1, ...v.slice(i, j + 1).reverse());
          improved = true;
        }
      }
    if (!improved) break;
  }
  return v;
}
export default function Routes() {
  const s = useStore(),
    [day, date] = useState(routeDay(new Date()));
  const groups = new Map<number, Visit[]>();
  for (const w of s.workOrders) {
    if (w.kind !== "WO" || w.voided) continue;
    const b = s.buildings.find((x) => x.id === w.buildingId);
    for (const r of w.roles) {
      if (
        !r.personId ||
        !r.start ||
        ["Declined", "Complete", "Responding"].includes(r.status) ||
        routeDay(r.start) !== day
      )
        continue;
      const v = groups.get(r.personId) || [];
      v.push({
        id: w.id,
        location: stopLocation(b),
        name: b?.name || w.name,
        lat: b?.lat ?? NaN,
        lng: b?.lng ?? NaN,
        start: Date.parse(r.start),
      });
      groups.set(r.personId, v);
    }
  }
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2>Route review</h2>
        <input
          className="field !w-44"
          type="date"
          aria-label="Visit date"
          value={day}
          onChange={(e) => date(e.target.value)}
        />
        <Link href="/dispatch" className="text-primary">
          Open dispatch →
        </Link>
      </div>
      <p className="od-note">
        Vancouver time. Opening Google Maps shares stop locations with Google.
        Straight-line estimates keep the first and last visits fixed. Check
        traffic, appointment windows and site access before rescheduling. No
        assignments are changed.
      </p>
      {!groups.size && <p>No scheduled visits to review.</p>}
      {[...groups].map(([id, stops]) => {
        stops.sort((a, b) => a.start - b.start);
        const missing = stops.filter((v) => !Number.isFinite(v.lat + v.lng));
        const proposed = missing.length ? stops : shorten(stops);
        const kmNow = lengthOf(stops),
          kmNew = lengthOf(proposed);
        return (
          <article className="card p-4 space-y-2" key={id}>
            <strong>
              {s.people.find((p) => p.id === id)?.name || id} · {stops.length}{" "}
              stops
            </strong>
            <p>
              {missing.length
                ? "Missing coordinates for " +
                  missing.map((v) => v.name).join(", ")
                : kmNow.toFixed(1) +
                  " km · " +
                  (kmNew < kmNow
                    ? "Suggested " + kmNew.toFixed(1) + " km"
                    : "No shorter sequence found")}
            </p>
            <p className="od-note">
              Scheduled · {stops.map((v) => "#" + v.id).join(" → ")}
            </p>
            <MapLinks stops={stops} label="Scheduled" />
            {kmNew < kmNow && <MapLinks stops={proposed} label="Suggested" />}
            {kmNew < kmNow && (
              <ol>
                {proposed.map((v, i) => (
                  <li key={i}>
                    {i + 1}.{" "}
                    <Link
                      className="text-primary"
                      href={"/work-orders/view?id=" + v.id}
                    >
                      #{v.id} · {v.name}
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </article>
        );
      })}
    </section>
  );
}

function MapLinks({ stops, label }: { stops: Visit[]; label: string }) {
  const urls = directions(stops.map((v) => v.location));
  if (!urls.length)
    return (
      <p className="od-note">
        Check site addresses before opening Google Maps.
      </p>
    );
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((url, i) => (
        <a
          key={i}
          className="btn btn-sm"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {label} · Google Maps
          {urls.length > 1 ? " · " + (i + 1) + "/" + urls.length : ""} ↗
        </a>
      ))}
    </div>
  );
}
