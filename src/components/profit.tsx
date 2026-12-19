"use client";
import { checkedRollup } from "@/lib/project-insight";
import Link from "next/link";
import { money2, pct, projectRollup } from "@/lib/logic";
import { useStore } from "@/lib/store";
import type { Project } from "@/lib/types";

export function Profit({ project }: { project: Project }) {
  const s = useStore(),
    r = checkedRollup(project,projectRollup(project, s),s.projects);
  const shared = r.jobs.filter((w) =>
    s.projects.some(
      (other) => other.id !== project.id && other.woIds.includes(w.id),
    ),
  );
  const historical = r.jobs.flatMap(w => project.importedCosts?.[w.id] ?? []);
  const zeroHours = historical.reduce((n,x)=>n+x.zeroHours,0);
  const zeroItems = historical.reduce((n,x)=>n+x.zeroItems,0);
  return (
    <section className="space-y-3" aria-label="Gross profit">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 bg-sunken rounded-lg p-3">
        {Object.entries({
          "Issued revenue": r.invoiced,
          "Direct cost": r.cost,
          "Recorded gross profit": r.jobs.length ? r.profit : null,
          "Gross margin": r.margin,
        }).map(([label, v]) => (
          <div key={label}>
            <div className="label">{label}</div>
            <strong
              className="text-lg num"
              style={{
                color: v != null && v < 0 ? "var(--danger)" : undefined,
              }}
            >
              {v == null ? "—" : label === "Gross margin" ? pct(v) : money2(v)}
            </strong>
          </div>
        ))}
      </div>
      <p className="label">
        Sent and paid invoices less credits. Excludes overhead and income taxes.
        {historical.length > 0
          ? " Imported jobs use recorded labour and materials including PST, even where a legacy purchase status is pending. New entries use current rates."
          : " Labour uses configured rates. Materials without a status count as used."}
      </p>
      {historical.length > 0 && (
        <div className="text-[13px] space-y-1">
          <strong>Provisional · check job costs before closeout</strong>
          <p>{zeroHours.toFixed(2)} hours and {zeroItems} material lines recorded at zero cost.</p>
          <Link className="text-primary underline" href={"/purchasing?project="+project.id}>Review purchases →</Link>
        </div>
      )}
      {r.lines.some(l=>l.changed) && <p role="alert">Imported entries changed. Reconcile historical costs before using these totals.</p>}
      {r.missing > 0 && (
        <p role="alert">
          {r.missing} material lines need a cost before profit is available.{" "}
          <Link
            className="text-primary"
            href={"/purchasing?project=" + project.id}
          >
            Review purchases →
          </Link>
        </p>
      )}
      {r.incomplete && (
        <p role="alert">
          Missing linked jobs, contracts or time entries with unknown staff.
          Totals are partial.
        </p>
      )}
      {shared.length > 0 && (
        <p role="status">
          Also included in other projects:{" "}
          {shared.map((w) => "#" + w.id).join(", ")}. Avoid adding their totals
          together.
        </p>
      )}
      <details>
        <summary className="cursor-pointer text-primary">
          Work order breakdown · {r.jobs.length}
        </summary>
        <div className="overflow-auto">
          <table className="tbl num">
            <thead>
              <tr>
                {[
                  "Job",
                  "Issued",
                  "Paid",
                  "Labour",
                  "Materials",
                  "On order",
                  "Profit",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.lines.map((line) => (
                <tr key={line.w.id}>
                  <td>
                    <Link
                      className="text-primary"
                      href={"/work-orders/view?id=" + line.w.id}
                    >
                      #{line.w.id}
                    </Link>
                  </td>
                  {[
                    line.revenue,
                    line.paid,
                    line.labour,
                    line.materials,
                    line.ordered,
                    r.profit==null || line.unknown ||
                    line.w.materials.some((m) => m.qty && m.unitCost == null)
                      ? null
                      : line.profit,
                  ].map((n, i) => (
                    <td key={i}>{n == null ? "—" : money2(n)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <div className="text-sm text-ink-2">
        Awaiting payment {money2(r.invoiced - r.collected)} · Unissued invoices{" "}
        {money2(r.pendingReview)}
      </div>
    </section>
  );
}
