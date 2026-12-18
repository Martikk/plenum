"use client";
import { useState } from "react";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { useSync } from "@/lib/api";
import { agenda, calendar } from "@/lib/agenda";
import { useStore } from "@/lib/store";
import { ymd, fmtDate } from "@/lib/logic";

export function ProjectAgenda() {
  const projects = useStore((s) => s.projects),
    tenant = useSync((s) => s.tenant);
  const [query, search] = useState(""),
    [mode, set] = useState("All");
  const today = ymd(new Date()),
    all = agenda(projects);
  const rows = all.filter(
    ({ p, m, blocked }) =>
      (mode === "All" ||
        (mode === "On hold"
          ? blocked
          : mode === "Past due"
            ? m.due && m.due < today
            : !blocked)) &&
      (p.name + " " + m.text)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const total = rows.filter((r) => !r.blocked && r.m.due).length;
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([calendar(rows, String(tenant?.id ?? "demo"))], {
        type: "text/calendar;charset=utf-8",
      }),
    );
    link.download = "Drevark-projects.ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
  return (
    <details className="card p-4">
      <summary className="cursor-pointer">
        <CalendarDays size={18} className="inline mr-2 text-primary" />
        <strong>Project schedule</strong> · {all.length} open ·{" "}
        {all.filter((x) => x.blocked).length} on hold
      </summary>
      <div className="flex flex-wrap gap-2 my-3">
        <input
          type="search"
          className="field min-w-0 flex-1"
          aria-label="Search milestones"
          placeholder="Project, change order or task"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select
          className="field w-auto"
          aria-label="Milestone status"
          value={mode}
          onChange={(e) => set(e.target.value)}
        >
          {["All", "Scheduled", "On hold", "Past due"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button className="btn" onClick={download} disabled={!total}>
          Export {total} dates (.ics)
        </button>
      </div>
      <p className="text-xs text-ink-2 mb-2">
        Calendar exports use all-day reminders. Dates on hold stay here until
        released. Open a project to edit its milestones.
      </p>
      <div className="max-h-96 overflow-y-auto">
        {!rows.length && <p>No matching milestones</p>}
        {rows.map(({ p, m, blocked, reason }) => (
          <Link
            key={p.id + "-" + m.id}
            href={"/projects?id=" + p.id}
            className="grid sm:grid-cols-[10rem_1fr_6rem] gap-1 py-3 border-t border-line hover:bg-primary/5"
          >
            <span className="num">
              {m.start && m.start !== m.due && fmtDate(m.start) + " – "}
              {m.due ? fmtDate(m.due) : "Date pending"}
            </span>
            <span className="break-words min-w-0">
              <strong className="text-primary block">{p.name}</strong>
              {m.text}
              {reason && <small className="block">Waiting for {reason}</small>}
            </span>
            <span className="text-xs">
              {blocked
                ? "On hold"
                : m.due && m.due < today
                  ? "Past due"
                  : m.status || "Scheduled"}
            </span>
          </Link>
        ))}
      </div>
    </details>
  );
}
