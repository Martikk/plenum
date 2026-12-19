"use client";
import { useState, useEffect } from "react";
import {
  progressApi,
  apiEnabled,
  type ReportArchive,
  type RateEvidence,
} from "@/lib/api";
import { useStore } from "@/lib/store";
import Link from "next/link";
import { money2 } from "@/lib/logic";
export function ReportSchedule({
  id,
  labels,
  interval,
}: {
  id: number;
  labels: Record<number, string>;
  interval: number;
}) {
  const persona = useStore((s) => s.persona);
  const admin = ["manager", "ceo"].includes(persona);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Vancouver",
  }).format(new Date());
  const [start, setDate] = useState(today),
    [data, set] = useState<ReportArchive>(),
    [msg, note] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let active = true;
    if (apiEnabled)
      progressApi
        .archive(id)
        .then((a) => {
          if (active) {
            set(a);
            setDate(a.plan?.next || today);
          }
        })
        .catch(() => {
          if (active) note("Report archive unavailable");
        });
    return () => {
      active = false;
    };
  }, [id, today]);
  if (!apiEnabled) return null;
  async function change(form: HTMLFormElement, enable: boolean) {
    if (!data) return;
    wait(true);
    note("");
    try {
      const title = String(new FormData(form).get("title") || "").trim();
      if (enable && (!Object.keys(labels).length || !title || start < today))
        return note(
          "Select at least one milestone below, a client title and a valid date.",
        );
      await progressApi.save(
        id,
        enable
          ? {
              version: data.version,
              title,
              labels,
              interval,
              enabled: true,
              next: start,
            }
          : { version: data.version, enabled: false },
      );
      const archive = await progressApi.archive(id);
      set(archive);
      setDate(archive.plan?.next || today);
      note(
        enable ? "Schedule saved. Office archive only." : "Schedule paused.",
      );
    } catch (e) {
      note((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function download(day: string) {
    try {
      const { pdf } = await progressApi.file(id, day);
      const url = URL.createObjectURL(
        new Blob([Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0))], {
          type: "application/pdf",
        }),
      );
      const a = document.createElement("a");
      a.download = "Progress-" + id + "-" + day + ".pdf";
      a.href = url;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      note("Could not retrieve PDF.");
    }
  }
  return (
    <section className="border border-line p-3 rounded-lg space-y-2">
      <strong>
        Scheduled PDFs ·{" "}
        {data?.plan?.enabled
          ? "Next " +
            data.plan.next +
            " · every " +
            data.plan.interval +
            " days"
          : "Off"}
      </strong>
      <p className="text-sm">
        Vancouver time. Only the client title, selected labels, dates and status
        are included. Files stay in this office archive. Add notes and approved
        photos in a manual report.
      </p>
      {data?.plan && (
        <details>
          <summary>Saved schedule contents</summary>
          {data.plan.title} · {Object.values(data.plan.labels).join(" / ")}
        </details>
      )}
      {admin && (
        <div className="flex gap-2 flex-wrap items-end">
          <label>
            First issue
            <input
              className="field"
              type="date"
              value={start}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy || !data}
            onClick={(e) => change(e.currentTarget.form!, true)}
          >
            {data?.plan ? "Replace schedule" : "Schedule PDF"} ·{" "}
            {Object.keys(labels).length} selected · {interval} days
          </button>
          {data?.plan?.enabled && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={(e) => change(e.currentTarget.form!, false)}
            >
              Pause schedule
            </button>
          )}
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
      {data?.issues.map((x) => (
        <button
          className="btn btn-sm"
          type="button"
          key={x.due}
          onClick={() => download(x.due)}
        >
          Download PDF · {x.due} · generated {x.created}
        </button>
      ))}
    </section>
  );
}
export function RateReview({ id }: { id: number }) {
  const [rows, set] = useState<RateEvidence[]>([]),
    [failed, fail] = useState(false);
  useEffect(() => {
    let active = true;
    if (apiEnabled)
      progressApi
        .rates(id)
        .then((r) => {
          if (active) set(r);
        })
        .catch(() => {
          if (active) fail(true);
        });
    return () => {
      active = false;
    };
  }, [id]);
  if (failed) return <p>Labour evidence unavailable.</p>;
  if (!rows.length) return null;
  const known = rows.filter((x) => x.cost != null);
  const total =
    known.reduce((s, x) => s + Math.round(x.hours * x.cost! * 100), 0) / 100;
  return (
    <details className="border border-line p-3 rounded-lg">
      <summary>
        Historical labour review · {known.length}/{rows.length} lines with a
        candidate · {money2(total)} provisional
      </summary>
      <p>
        Imported zero-cost time, 18 Dec 2026 snapshot. Observed category rates
        already include the time category. Confirm effective dates in Payroll
        before posting. No change to profit.
      </p>
      <div className="overflow-auto max-h-72">
        <table>
          <thead>
            <tr>
              {[
                "WO",
                "Time ID",
                "Date",
                "Type",
                "Hours",
                "Observed CAD/h",
                "Source time ID",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((x) => (
              <tr key={x.time}>
                <td>
                  <Link href={"/work-orders/view?id=" + x.wo}>#{x.wo}</Link>
                </td>
                <td>{x.time}</td>
                <td>{x.date}</td>
                <td>{x.type}</td>
                <td>{x.hours}</td>
                <td>{x.cost == null ? "Unknown" : money2(x.cost)}</td>
                <td>{x.source || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
