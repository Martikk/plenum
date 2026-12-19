"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { areas, projectReview } from "@/lib/project-review";
import { siteLog, type SiteRecord } from "@/lib/api";
import { useStore } from "@/lib/store";
import { downloadCSV } from "@/lib/csv";
import type { Project, WorkOrder } from "@/lib/types";

export function ProjectReview({
  p,
  jobs,
  reload,
}: {
  p: Project;
  jobs: WorkOrder[];
  reload: number;
}) {
  const projects = useStore((s) => s.projects);
  const params = useSearchParams();
  const area = areas.find((x) => x === params.get("area")) || "Costs";
  const [term, search] = useState(""),
    [limit, more] = useState(12);
  useEffect(() => {
    search("");
    more(12);
  }, [area]);
  const [events, set] = useState<SiteRecord[]>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    set(undefined);
    fail(false);
    if (!p.woIds.length) set([]);
    else
      siteLog(p.id)
        .then((log) => {
          if (active) set(log.events);
        })
        .catch(() => {
          if (active) fail(true);
        });
    return () => {
      active = false;
    };
  }, [p.id, p.woIds.length, reload]);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Vancouver",
  }).format(new Date());
  const rows = useMemo(
    () => projectReview(p, jobs, projects, events, today),
    [p, jobs, projects, events, today],
  );
  const [urgent, prioritize] = useState(false);
  const candidates = urgent ? rows.filter((r) => r.priority) : rows;
  const filtered = candidates.filter(
    (r) =>
      r.area === area &&
      [r.item, r.source, r.action]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  const partial =
    !events ||
    p.woIds.some((id) => !jobs.some((w) => w.id === id && !w.voided));
  const clean = (x: string) => (/^\s*[=+@-]/.test(x) ? "'" + x : x);
  return (
    <section aria-label="Items to verify" className="space-y-3 min-w-0">
      <nav aria-label="Review area" className="flex flex-wrap gap-2">
        {areas.map((x) => (
          <Link
            key={x}
            className={"btn btn-sm " + (x === area ? "btn-primary" : "")}
            aria-current={x === area ? "page" : undefined}
            href={"/projects?id=" + p.id + "&view=Checks&area=" + x}
          >
            {x} · {candidates.filter((r) => r.area === x).length}
          </Link>
        ))}
      </nav>
      <p className="text-sm text-ink-2">
        {
          {
            Costs:
              "Review cost gaps by work order. Material IDs and sales prices cannot confirm supplier orders or costs.",
            Subtrades:
              "Compare actual lines with packages by supplier and work order. Check scope before linking references. Recorded payments require bank confirmation.",
            Equipment:
              "Verify equipment references and check missing dates, delivery risks and startup records. Opening a source prepares an unsaved draft.",
            Documents:
              "Check issued IFC revisions and O&M evidence. An office link alone does not confirm field issue.",
          }[area]
        }
      </p>
      {partial && (
        <p role="status">
          {failed
            ? "Site log unavailable. Refresh checks to retry."
            : !events
              ? "Checking site records…"
              : "Some work orders are unavailable."}{" "}
          Results are partial.
        </p>
      )}
      <div className="flex gap-2 flex-wrap items-center">
        <button
          className="btn btn-sm"
          aria-pressed={urgent}
          onClick={() => {
            prioritize(!urgent);
            more(12);
          }}
        >
          {urgent ? "Show all" : "Priority only"} ·{" "}
          {rows.filter((r) => r.area === area && r.priority).length}
        </button>
        <input
          className="field flex-1 min-w-0"
          aria-label="Search review items"
          type="search"
          placeholder="Search WO, supplier, item or reference"
          value={term}
          onChange={(e) => {
            search(e.target.value);
            more(12);
          }}
        />
        <button
          className="btn btn-sm"
          disabled={!filtered.length || (!events && !failed)}
          onClick={() =>
            downloadCSV(
              "project-" + p.id + "-" + area + (partial ? "-partial" : ""),
              [
                "Project",
                "Area",
                "Item",
                "Source",
                "Next step",
                "Review first",
                "Coverage",
                "Open",
              ],
              filtered.map((r) =>
                [
                  p.name,
                  r.area,
                  r.item,
                  r.source,
                  r.action,
                  r.priority ? "Yes" : "",
                  partial ? "Partial" : "Loaded project records",
                  location.origin + r.href,
                ].map(clean),
              ),
            )
          }
        >
          Export {filtered.length} to CSV
        </button>
      </div>
      <div className="divide-y divide-line border-y border-line">
        {filtered.slice(0, limit).map((r, i) => (
          <Link
            className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,36%)] items-center gap-2 py-3 hover:bg-sunken break-words"
            key={i}
            href={r.href}
          >
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <strong>
                {r.priority && (
                  <span
                    className="text-xs mr-2"
                    style={{ color: "var(--warn)" }}
                  >
                    Review first
                  </span>
                )}
                {r.item}
              </strong>
              <div className="text-sm text-ink-2">{r.source}</div>
            </div>
            <span className="text-sm text-primary sm:text-right [overflow-wrap:anywhere]">
              {r.action} →
            </span>
          </Link>
        ))}
        {!filtered.length && (
          <p className="py-3">
            {term || urgent
              ? "No matching items."
              : partial
                ? "No exceptions in available records."
                : "No exceptions detected in linked records."}
          </p>
        )}
      </div>
      {filtered.length > limit && (
        <button className="btn btn-sm" onClick={() => more(limit + 25)}>
          Show more · {filtered.length - limit} remaining
        </button>
      )}
    </section>
  );
}
