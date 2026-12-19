"use client";
import { useState, useMemo } from "react";
import { useStore } from "@/lib/store";
import { ymd } from "@/lib/logic";
import { datePlus, daysBetween } from "@/lib/planning";
import type { Project, Reservation } from "@/lib/types";

export function Resources({
  project,
  edit,
}: {
  project: Project;
  edit: boolean;
}) {
  const s = useStore();
  const [start, setStart] = useState(ymd(new Date()));
  const [warning, setWarning] = useState("");
  const [capacity, setCapacity] = useState(8);
  const days = Array.from({ length: 7 }, (_, i) => datePlus(start, i));
  const team = s.people.filter(
    (p) =>
      p.kind === "staff" &&
      ["Journeyman", "Apprentice"].includes(p.group ?? ""),
  );
  const resources = new Map(team.map((t) => ["staff:" + t.id, t.name]));
  const reservations = s.projects.flatMap((p) =>
    p.status === "Done" || p.status === "Cancelled"
      ? []
      : (p.allocations || []).map((a) => ({ ...a, project: p.name })),
  );
  for (const r of reservations)
    if (!resources.has(r.resource)) resources.set(r.resource, r.resource);
  const visits = useMemo(
    () =>
      s.workOrders.flatMap((w) =>
        w.kind !== "WO" || w.closed || w.onHold || w.voided
          ? []
          : w.roles.flatMap((r) =>
              r.personId &&
              r.start &&
              !r.quoteOnly &&
              !["Declined", "Complete"].includes(r.status) &&
              Number.isFinite(Date.parse(r.start))
                ? [
                    {
                      resource: "staff:" + r.personId,
                      start: Date.parse(r.start),
                      end:
                        r.end && Date.parse(r.end) > Date.parse(r.start)
                          ? Date.parse(r.end)
                          : 0,
                      id: w.id,
                    },
                  ]
                : [],
            ),
      ),
    [s.workOrders],
  );
  function load(resource: string, d: string) {
    const lo = Date.parse(d + "T00:00"),
      hi = Date.parse(datePlus(d, 1) + "T00:00");
    const unknown = visits.filter(
      (v) => v.resource === resource && !v.end && v.start >= lo && v.start < hi,
    );
    const rows = visits.filter(
      (v) => v.resource === resource && v.end > lo && v.start < hi,
    );
    const work = rows.reduce(
      (n, v) => n + (Math.min(hi, v.end) - Math.max(lo, v.start)) / 3600000,
      0,
    );
    const holds = reservations.filter(
      (r) => r.resource === resource && r.start <= d && r.end >= d,
    );
    const planned = holds.reduce((n, r) => n + r.hours, 0);
    const off = s.timeOff.some(
      (t) =>
        (!t.personId || "staff:" + t.personId === resource) &&
        t.start <= d &&
        t.end >= d &&
        (!t.status || t.status === "Approved"),
    );
    return {
      work,
      uncertain: unknown.length > 0,
      planned,
      off,
      total: work + planned,
      details: [
        ...rows.map((r) => "#" + r.id),
        ...unknown.map((r) => "#" + r.id + " · End unconfirmed"),
        ...holds.map((r) => r.project + " · " + r.hours + "h"),
        ...(off ? ["Time off (check partial days)"] : []),
      ].join(", "),
    };
  }
  const closed = project.status === "Done" || project.status === "Cancelled";
  return (
    <div className="space-y-3">
      <div className="flex items-center flex-wrap gap-2">
        <button className="btn" onClick={() => setStart(datePlus(start, -7))}>
          ‹ Week
        </button>
        <input
          type="date"
          aria-label="Capacity from"
          className="field !w-44"
          value={start}
          onChange={(e) => {
            if (e.target.value) setStart(e.target.value);
          }}
        />
        <button className="btn" onClick={() => setStart(datePlus(start, 7))}>
          Week ›
        </button>
        <label className="ml-auto label">
          Hours/day{" "}
          <input
            className="field !w-20"
            type="number"
            min={1}
            max={24}
            value={capacity}
            onChange={(e) =>
              setCapacity(Math.min(24, Math.max(1, +e.target.value)))
            }
          />
        </label>
      </div>
      <p className="text-sm text-ink-2">
        Scheduled + reserved hours. Reservations cover each calendar day.
        Release a reservation when you book its visits. Visits without an end
        time flag their start day and add no assumed hours.
      </p>
      <div className="overflow-auto max-h-80 rounded border border-line">
        <table className="tbl min-w-[670px]">
          <thead className="sticky top-0 z-10 bg-surface">
            <tr>
              <th>Resource</th>
              {days.map((d) => (
                <th key={d}>
                  {new Date(d + "T12:00").toLocaleDateString("en-CA", {
                    weekday: "short",
                    day: "numeric",
                  })}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from(resources).map(([id, name]) => (
              <tr key={id}>
                <td className="sticky left-0 bg-surface">{name}</td>
                {days.map((d) => {
                  const r = load(id, d);
                  const over =
                    r.uncertain || r.total > capacity || (r.off && r.total > 0);
                  return (
                    <td
                      key={d}
                      title={r.details}
                      style={{
                        color: over
                          ? "var(--danger)"
                          : r.planned
                            ? "var(--primary)"
                            : undefined,
                      }}
                      className="whitespace-nowrap num"
                    >
                      {over ? "⚠ " : ""}
                      {r.uncertain && "End unknown · "}
                      {r.total
                        ? Number(r.work.toFixed(1)) + " + " + r.planned
                        : r.off
                          ? "Off"
                          : "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && !closed && (
        <form
          key={start}
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const resource =
              String(f.get("resource")) ||
              String(f.get("asset")).trim().toUpperCase();
            const row: Reservation = {
              id: crypto.randomUUID(),
              start: String(f.get("from")),
              end: String(f.get("to")),
              resource,
              hours: Number(f.get("hours")),
              note: String(f.get("note")),
            };
            const duration = daysBetween(row.start, row.end);
            if (!resource || duration < 0 || duration > 365) {
              setWarning(
                "Choose a resource and a valid range of up to 366 days.",
              );
              return;
            }
            const conflicts = Array.from({ length: duration + 1 }, (_, i) =>
              datePlus(row.start, i),
            ).filter((d) => {
              const r = load(resource, d);
              return r.uncertain || r.off || r.total + row.hours > capacity;
            });
            if (
              conflicts.length &&
              !confirm(
                "Check unknown visit ends, capacity or time off on " +
                  conflicts.slice(0, 5).join(", ") +
                  ". Reserve anyway?",
              )
            )
              return;
            s.saveProject({
              ...project,
              allocations: [...(project.allocations || []), row],
            });
            e.currentTarget.reset();
            setStart(row.start);
            setWarning("");
          }}
        >
          <label className="label">
            Resource
            <select name="resource" className="field !w-44 block">
              <option value="">Vehicle or tool</option>
              {Array.from(resources).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <input
            className="field !w-36"
            name="asset"
            placeholder="New asset ID"
            aria-label="New asset ID"
            maxLength={70}
          />
          <label className="label">
            From
            <input
              type="date"
              required
              name="from"
              className="field block !w-40"
              defaultValue={start}
            />
          </label>
          <label className="label">
            Through
            <input
              type="date"
              required
              name="to"
              className="field block !w-40"
              defaultValue={start}
            />
          </label>
          <label className="label">
            Hours/day
            <input
              className="field block !w-20"
              name="hours"
              type="number"
              min=".25"
              max={24}
              step=".25"
              defaultValue={4}
              required
            />
          </label>
          <input
            className="field !w-44"
            name="note"
            placeholder="Purpose"
            aria-label="Purpose"
            maxLength={160}
          />
          <button className="btn btn-primary">Reserve</button>
        </form>
      )}
      {warning && <p role="alert">{warning}</p>}
      {closed && (
        <p>Completed and cancelled projects release reserved capacity.</p>
      )}
      {project.allocations?.map((a) => (
        <div
          key={a.id}
          className="flex flex-wrap gap-2 items-center border-t border-line pt-2"
        >
          <button className="text-primary" onClick={() => setStart(a.start)}>
            {resources.get(a.resource) || a.resource} · {a.start} – {a.end}
          </button>
          {a.hours} h/day · {a.note}
          {edit && (
            <button
              className="btn btn-sm ml-auto"
              onClick={() =>
                s.saveProject({
                  ...project,
                  allocations: project.allocations?.filter(
                    (x) => x.id !== a.id,
                  ),
                })
              }
            >
              Release
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
