"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { downloadCSV } from "@/lib/csv";
import { useStore } from "@/lib/store";
import { projectRollup, money2 } from "@/lib/logic";
import { quality } from "@/lib/project-insight";
import { RecordPreview } from "./record-preview";

export function PortfolioReview() {
  const s = useStore();
  const [filter, set] = useState("All projects");
  const [query, search] = useState("");
  const projects = useMemo(
    () =>
      s.projects
        .map((p) => {
          const r = projectRollup(p, s),
            q = quality(p, r, s.projects);
          const gross = q.hold ? null : r.profit;
          return { p, r, q, gross };
        })
        .sort((a, b) => (a.gross ?? Infinity) - (b.gross ?? Infinity)),
    [s],
  );
  const losses = projects.filter((x) => x.gross != null && x.gross < 0);
  const list = (
    filter === "Losses"
      ? losses
      : filter === "Check costs"
        ? projects.filter((x) => x.q.hold && !x.q.empty)
        : projects
  ).filter(({ p }) =>
    [p.id, p.name, ...p.woIds]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const included = projects.filter((x) => x.gross != null);
  const total = (key: "invoiced" | "collected" | "cost" | "profit") =>
    included.length
      ? money2(
          included.reduce(
            (sum, x) => sum + Math.round((x.r[key] ?? 0) * 100),
            0,
          ) / 100,
        )
      : "—";
  return (
    <section
      className="card p-4 space-y-3"
      aria-label="Project financial review"
    >
      <div className="flex flex-wrap justify-between gap-2 items-center">
        <h3 className="font-semibold">Project financial review</h3>
        <span className="text-sm">
          {included.length} of {projects.length} projects in totals ·{" "}
          {projects.filter((x) => x.q.hold && !x.q.empty).length} need checks · {projects.filter(x => x.q.empty).length} without work orders
        </span>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {(
          [
            ["Issued", "invoiced"],
            ["Marked paid", "collected"],
            ["Direct costs", "cost"],
            ["Gross after checks", "profit"],
          ] as const
        ).map(([name, key]) => (
          <div key={key}>
            <div className="label">{name}</div>
            <strong className="num text-lg">{total(key)}</strong>
          </div>
        ))}
      </div>
      <details>
        <summary className="cursor-pointer text-sm text-primary">
          Review {losses.length} {losses.length === 1 ? "loss" : "losses"} and outstanding cost checks
        </summary>
        <p className="text-sm text-ink-2 my-2">
          Totals include only projects that pass cost checks, including
          completed work. Shared jobs, missing costs and separate finance
          postings are excluded.
        </p>
        <div className="flex flex-wrap gap-2 mb-3">
          <button
            className="btn btn-sm"
            disabled={!list.length}
            onClick={() =>
              downloadCSV(
                "project-cost-review",
                [
                  "Project ID",
                  "Name",
                  "Coverage",
                  "Issued CAD",
                  "Marked paid CAD",
                  "Recorded direct cost CAD",
                  "Gross after checks CAD",
                  "Unpriced hours",
                  "Unpriced materials",
                  "Jobs with revenue but no cost",
                  "Shared jobs",
                  "Checks",
                ],
                list.map(({ p, r, q, gross }) => [
                  p.id,
                  /^\s*[=+@-]/.test(p.name) ? "'" + p.name : p.name,
                  q.empty
                    ? "No jobs"
                    : q.shared.length
                      ? "Shared"
                      : r.incomplete
                        ? "Incomplete"
                        : q.hold
                          ? "Check costs"
                          : "Included",
                  ...[r.invoiced, r.collected, r.cost].map((v) =>
                    r.incomplete || q.shared.length || q.empty
                      ? null
                      : v.toFixed(2),
                  ),
                  gross?.toFixed(2),
                  q.hours,
                  q.items,
                  q.noCost.join(" "),
                  q.shared.join(" "),
                  location.origin + "/projects?id=" + p.id + "&view=Checks",
                ]),
              )
            }
          >
            Export {list.length} projects
          </button>
          {["All projects", "Losses", "Check costs"].map((k) => (
            <button
              className={"btn btn-sm " + (filter === k ? "btn-primary" : "")}
              key={k}
              onClick={() => set(k)}
              aria-pressed={filter === k}
            >
              {k}
            </button>
          ))}
          <input
            type="search"
            className="field sm:!w-72 sm:ml-auto"
            placeholder="Project or work order"
            aria-label="Find project or work order"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="max-h-96 overflow-auto">
          {!list.length && <p>No matching projects</p>}
          {list.map(({ p, r, q, gross }) => (
            <div
              key={p.id}
              className="flex items-center gap-2 border-t border-line py-2"
            >
              <Link
                className="flex-1 min-w-0 break-words text-primary"
                href={"/projects?id=" + p.id}
              >
                {p.name}
                <small className="block text-ink-2">
                  {q.empty ? "No jobs" : q.hold ? "Check costs" : p.status}
                </small>
              </Link>
              <strong
                className="num"
                style={{
                  color:
                    gross != null && gross < 0 ? "var(--danger)" : undefined,
                }}
              >
                {gross == null ? "—" : money2(gross)}
              </strong>
              <RecordPreview
                title={p.name}
                href={"/projects?id=" + p.id}
                label="Open project"
              >
                <p>
                  {r.jobs.length} jobs · {p.status}
                </p>
                {!q.empty && !q.shared.length && !r.incomplete && (
                  <>
                    <p>
                      Issued · {money2(r.invoiced)}
                      <br />
                      Paid · {money2(r.collected)}
                    </p>
                    <p>
                      Labour · {money2(r.labour)}
                      <br />
                      Materials · {money2(r.materials)}
                    </p>
                    {gross != null && (
                      <strong>Gross after checks · {money2(gross)}</strong>
                    )}
                  </>
                )}
                {q.hold && (
                  <p className="review-note">
                    <Link
                      className="block text-primary"
                      href={"/projects?id=" + p.id + "&view=Checks&area=Costs"}
                    >
                      Review cost sources →
                    </Link>
                    {q.empty
                      ? "No linked work orders"
                      : q.shared.length
                        ? "Review shared jobs"
                        : r.incomplete
                          ? "Load all linked jobs"
                          : q.hours +
                            " unpriced hours · " +
                            q.items +
                            " material checks · " +
                            q.noCost.length +
                            " billed jobs without costs"}
                  </p>
                )}
                {r.lines.map((l) => (
                  <Link
                    key={l.w.id}
                    className="block text-primary"
                    href={"/work-orders/view?id=" + l.w.id}
                  >
                    WO #{l.w.id} · {l.w.name}
                  </Link>
                ))}
              </RecordPreview>
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
