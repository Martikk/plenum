"use client";
import { ProjectReview } from "./project-review";
import Link from "next/link";
import { useState, useEffect } from "react";
import { connections, jobModel, apiEnabled, type FitReport } from "@/lib/api";
import type { Project, WorkOrder } from "@/lib/types";

function Score({
  unit,
  model,
  available,
  check,
}: {
  unit: string;
  model: FitReport | null;
  available: number;
  check?: import("@/lib/learn").ModelCheck;
}) {
  return (
    <section className="bg-sunken rounded-lg p-4 space-y-2">
      <h3>{unit}</h3>
      {model ? (
        <>
          <strong className="text-2xl num">{model.value.toFixed(1)}</strong>
          <p>
            Historical error range {model.low.toFixed(1)} –{" "}
            {model.high.toFixed(1)}
          </p>
          <p>
            {model.count} records · {model.heldOut} held out · mean absolute
            error {model.error.toFixed(2)} vs {model.baseline.toFixed(2)} for
            the median.
          </p>
        </>
      ) : (
        <p>
          {available < 24
            ? "Fewer than 24 usable jobs."
            : check?.reason === "dates"
              ? `Only ${check.training} earlier jobs and ${check.heldOut} later jobs. Need at least 18 earlier and 5 later, split by date.`
              : check?.reason === "accuracy"
                ? `Estimate withheld. Average error on ${check.heldOut} later jobs was ${check.error?.toFixed(2)} ${unit.toLowerCase()} versus ${check.baseline?.toFixed(2)} for the median. A reduction above 5% is required.`
                : "No validated improvement. The time split needs enough distinct dates and at least a 5% reduction in error."}
        </p>
      )}
    </section>
  );
}
export function ProjectChecks({ p, jobs }: { p: Project; jobs: WorkOrder[] }) {
  const work = jobs.filter((w) => w.kind === "WO" && !w.voided);
  const [id, select] = useState(work[0]?.id),
    [reload, bump] = useState(0);
  const [status, show] = useState<Awaited<ReturnType<typeof connections>>>(),
    [fit, set] = useState<Awaited<ReturnType<typeof jobModel>>>();
  const [problem, warn] = useState(""),
    [error, fail] = useState("");
  useEffect(() => {
    let current = true;
    show(undefined);
    warn("");
    if (apiEnabled)
      connections(p.id)
        .then((x) => {
          if (current) show(x);
        })
        .catch(() => {
          if (current) warn("Connections unavailable. Refresh to retry.");
        });
    return () => {
      current = false;
    };
  }, [p.id, reload]);
  useEffect(() => {
    let current = true;
    set(undefined);
    fail("");
    if (id && apiEnabled)
      jobModel(p.id, id)
        .then((x) => {
          if (current) set(x);
        })
        .catch(() => {
          if (current) fail("Model unavailable. Refresh to retry.");
        });
    return () => {
      current = false;
    };
  }, [id, p.id, reload]);
  if (!apiEnabled) return <p>Sign in to access company history.</p>;
  return (
    <section className="dv-plan">
      <header>
        <h2>Project checks</h2>
        <button className="btn" onClick={() => bump((x) => x + 1)}>
          Refresh checks
        </button>
      </header>
      <p>Read-only review. No invoices, payments or messages are sent.</p>
      <ProjectReview p={p} jobs={jobs} reload={reload} />
      <header>
        <h3 className="mr-auto">Work order benchmarks</h3>
        {work.length > 0 && (
          <select
            aria-label="Benchmark work order"
            className="field"
            value={id}
            onChange={(e) => select(+e.target.value)}
          >
            {work.map((w) => (
              <option key={w.id} value={w.id}>
                WO {w.id}
              </option>
            ))}
          </select>
        )}
      </header>
      {fit ? (
        <>
          <p>
            {fit.available} dated jobs outside this project · {fit.withHours}{" "}
            with labour. Models use up to 300 recent closed jobs from this
            company. Estimates cover the whole job, not the remaining work.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Score
              unit="Crew hours"
              check={fit.checks?.hours}
              model={fit.hours}
              available={fit.withHours}
            />
            <Score
              unit="Calendar days"
              check={fit.checks?.days}
              model={fit.days}
              available={fit.available}
            />
          </div>
          <details>
            <summary>How to use these estimates</summary>
            <p>
              Inputs include request terms, customer, contract, billing type and
              urgency. A later group of jobs tests each model before refitting.
              Ranges use the 80th percentile of past absolute errors. Check
              scope and scale before relying on a result. No project dates or
              costs are updated.
            </p>
          </details>
        </>
      ) : (
        <p>
          {error ||
            (!id ? "No linked work orders." : "Validating closed jobs…")}
        </p>
      )}
      {problem && <p role="alert">{problem}</p>}
      {status && (
        <>
          <article>
            <header>
              <h3 className="mr-auto">Incoming mail</h3>
              <Link className="text-primary" href="/inbox">
                Shared inbox
              </Link>
            </header>
            <p>
              {!status.mail
                ? "IMAP not configured for this company."
                : !status.progress
                  ? "No completed inbox scan. Check server scheduling."
                  : status.progress.checked +
                    " messages scanned · " +
                    status.progress.skipped +
                    " need manual review · " +
                    new Date(status.progress.at).toLocaleString() +
                    (status.progress.more ? " · More pending" : "")}
            </p>
            {status.mail && status.mailScheduled != null && (
              <p>
                Automatic inbox checks ·{" "}
                {status.mailScheduled ? "Enabled" : "Off"}
              </p>
            )}
            {status.progress && (
              <p>
                {status.matches.length} possible matches by explicit WO or PO.
                Verify each source before making changes.
              </p>
            )}
            <div className="dv-lines">
              {status.matches.map((x) => (
                <p key={x.uid}>
                  UID {x.uid} ·{" "}
                  {[
                    x.date,
                    ...x.jobs.map((v) => "WO " + v),
                    ...x.orders.map((v) => "PO " + v),
                    ...x.bills.map((v) => "Bill " + v),
                    ...x.dates.map((v) => "ETA " + v),
                    x.conflict && "Conflicting references",
                    x.skipped && "Check original",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ))}
            </div>
          </article>
          {status.books !== "restricted" && (
            <article>
              <header>
                <h3 className="mr-auto">QuickBooks</h3>
                <Link href="/operations?area=Finance" className="text-primary">
                  Finance controls
                </Link>
              </header>
              <p>
                {status.books === "off"
                  ? "Company mapping or QuickBooks credentials missing."
                  : status.checkedAt
                    ? "Last payment check " +
                      new Date(status.checkedAt).toLocaleString() +
                      " · " +
                      status.payments.length +
                      " matches to verify."
                    : "No completed payment check. Verify QuickBooks access and scheduling."}
              </p>
              {status.books !== "off" && status.booksScheduled != null && (
                <p>
                  Automatic payment checks ·{" "}
                  {status.booksScheduled ? "Enabled" : "Off"}
                </p>
              )}
              {status.payments.map((v) => {
                const [, ref, date, invoice, amount] = v.split(",");
                return (
                  <p key={ref}>
                    {ref} · {date} · Invoice {invoice} · CAD {amount}
                  </p>
                );
              })}
              <Link href="/reconcile" className="text-primary">
                Open reconciliation
              </Link>
            </article>
          )}
        </>
      )}
    </section>
  );
}
