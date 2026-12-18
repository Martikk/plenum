"use client";
import Link from "next/link";
import { useState } from "react";
import { useStore } from "@/lib/store";
import type { Project, WorkOrder } from "@/lib/types";

export function Handover({
  project: p,
  jobs,
}: {
  project: Project;
  jobs: WorkOrder[];
}) {
  const s = useStore(),
    h = p.handover;
  const [notice, setNotice] = useState("");
  const sites = [...new Set(jobs.map((w) => w.buildingId))].filter(Boolean);
  const contracts = s.contracts
    .filter(
      (c) =>
        c.active &&
        (!p.orgId || p.orgId === c.orgId) &&
        sites.some((b) => c.buildingIds.includes(b)),
    )
    .sort(
      (a, b) =>
        Number(b.type === "Maintenance") - Number(a.type === "Maintenance"),
    );
  const [id, choose] = useState(h?.contract ?? contracts[0]?.id);
  const c = contracts.find((x) => x.id === id);
  const existing = s.profiles.filter((x) =>
    x.handoverKey?.startsWith(p.id + "-"),
  );
  return (
    <div className="space-y-3">
      <h2 className="font-semibold">
        Preventive maintenance · {h ? "Automatic handover enabled" : "Setup"}
      </h2>
      <p className="text-ink-2">
        Marking this project Done creates one recurring profile per selected
        building with its linked equipment. Visits are generated from
        Maintenance.
      </p>
      {notice && <p role="status">{notice}</p>}
      {h &&
        p.status === "Done" &&
        h.sites.some((b) => !existing.some((x) => x.buildingId === b)) && (
          <p role="alert">
            Some sites are missing profiles. Check contract coverage and linked
            work, then create the remaining profiles.
          </p>
        )}
      {existing.map((x) => (
        <Link key={x.id} className="block text-primary" href="/maintenance">
          Profile #{x.id} ·{" "}
          {s.buildings.find((b) => b.id === x.buildingId)?.name} →
        </Link>
      ))}
      {contracts.length && jobs.length === p.woIds.length ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              sites = f.getAll("site").map(Number);
            if (!c || !sites.length) {
              setNotice("Select a contract and at least one building.");
              return;
            }
            setNotice("Handover saved.");
            s.saveProject({
              ...p,
              handover: {
                contract: c.id,
                sites,
                hours: Number(f.get("hours")),
                interval: Number(f.get("interval")),
                month: Number(f.get("month")),
                tech: Number(f.get("tech")),
              },
            });
          }}
        >
          <label className="label">
            Active contract
            <select
              className="field block"
              value={id}
              onChange={(e) => choose(+e.target.value)}
            >
              {!c && <option value={id}>Select another contract</option>}
              {contracts.map((x) => (
                <option key={x.id} value={x.id}>
                  #{x.id} · {x.type}
                </option>
              ))}
            </select>
          </label>
          <fieldset key={id} className="space-y-2">
            {sites
              .filter((b) => c?.buildingIds.includes(b))
              .map((b) => {
                const done = existing.some((x) => x.buildingId === b);
                return (
                  <label className="block" key={b}>
                    <input
                      type="checkbox"
                      name="site"
                      value={b}
                      disabled={done}
                      defaultChecked={
                        !done &&
                        (!h || h.contract !== id || h.sites.includes(b))
                      }
                    />{" "}
                    {s.buildings.find((x) => x.id === b)?.name} ·{" "}
                    {
                      new Set(
                        jobs
                          .filter((w) => w.buildingId === b)
                          .flatMap((w) => w.equipmentIds),
                      ).size
                    }{" "}
                    assets {done ? "· Created" : ""}
                  </label>
                );
              })}
          </fieldset>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="label">
              Anchor month
              <select
                className="field block"
                name="month"
                defaultValue={h?.month ?? 1}
              >
                {Array.from({ length: 12 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {new Date(2026, i, 1).toLocaleString("en", {
                      month: "long",
                    })}
                  </option>
                ))}
              </select>
            </label>
            <label className="label">
              Repeat every
              <select
                className="field block"
                name="interval"
                defaultValue={h?.interval ?? 3}
              >
                {[1, 2, 3, 4, 6, 12].map((x) => (
                  <option key={x} value={x}>
                    {x} month{x === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
            </label>
            <label className="label">
              Hours per visit
              <input
                className="field block"
                required
                type="number"
                step=".25"
                min=".25"
                max={24}
                name="hours"
                defaultValue={h?.hours ?? 2}
              />
            </label>
            <label className="label">
              Technician
              <select
                name="tech"
                className="field block"
                defaultValue={h?.tech ?? 0}
              >
                <option value={0}>Unassigned</option>
                {s.people
                  .filter(
                    (t) =>
                      t.kind === "staff" &&
                      ["Journeyman", "Apprentice"].includes(t.group ?? ""),
                  )
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
            </label>
          </div>
          <button
            className="btn btn-primary"
            disabled={
              !c ||
              !sites.some(
                (b) =>
                  c.buildingIds.includes(b) &&
                  !existing.some((x) => x.buildingId === b),
              )
            }
          >
            {p.status === "Done"
              ? "Create maintenance profiles"
              : h
                ? "Update handover"
                : "Enable automatic handover"}
          </button>
        </form>
      ) : (
        <p>
          Load linked jobs and add an active contract covering a linked
          building.
        </p>
      )}
      {h && (
        <button
          className="btn"
          onClick={() => s.saveProject({ ...p, handover: undefined })}
        >
          Disable future handovers
        </button>
      )}
    </div>
  );
}
