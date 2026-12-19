"use client";
import {ReportSchedule} from "./report-schedule"
import { useState } from "react";
import { ymd } from "@/lib/logic";
import { datePlus } from "@/lib/planning";
import { useStore } from "@/lib/store";
import type { Project } from "@/lib/types";
export function ProgressReport({ project: p }: { project: Project }) {
  const s = useStore(),
    today = ymd(new Date()),
    last = p.progressIssues?.at(-1);
  const [period, setPeriod] = useState(last?.interval || 7),
    [from, begin] = useState(last?.through || datePlus(today, -7)),
    [end, finish] = useState(today),
    [selected, choose] = useState<Record<number, string>>({}),
    [photos, add] = useState<File[]>([]),
    [msg, show] = useState(""),
    [busy, set] = useState(false);
  const rows = p.milestones.filter((m) => selected[m.id] != null),
    complete = rows.filter((m) => m.done).length;
  const changed = rows.filter(
    (m) => last?.dates[m.id] && last.dates[m.id] !== m.due,
  );
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget),
          v = (k: string) => String(f.get(k) || "").trim();
        if (
          !v("title") ||
          !v("update") ||
          rows.some((m) => !selected[m.id].trim())
        )
          return show("Enter a project title, summary and client labels.");
        if (photos.length > 12 || photos.some((x) => x.size > 12 * 1024 * 1024))
          return show("Choose up to 12 photos, each under 12 MB.");
        set(true);
        show("");
        try {
          const { reportPdf } = await import("@/lib/report-pdf");
          const revision = (p.progressIssues?.length || 0) + 1;
          await reportPdf(
            "Progress-" + end + "-R" + revision,
            v("title"),
            "Progress report   /   " +
              from +
              " – " +
              end +
              "   /   Rev " +
              revision,
            [
              "# This period",
              v("update"),
              ...(rows.length
                ? [
                    "# Progress · " +
                      complete +
                      " of " +
                      rows.length +
                      " selected milestones complete",
                    ...rows.map(
                      (m) =>
                        selected[m.id] +
                        " · " +
                        (m.done ? "Done" : m.status || "Not started") +
                        " · " +
                        (m.due || "Date open"),
                    ),
                  ]
                : []),
              ...(changed.length
                ? [
                    "# Schedule changes",
                    ...changed.map(
                      (m) =>
                        selected[m.id] +
                        " · " +
                        last?.dates[m.id] +
                        " → " +
                        (m.due || "Date open"),
                    ),
                  ]
                : []),
              ...["Schedule notes", "Next steps", "Client decisions"].flatMap(
                (k) => (v(k) ? ["# " + k, v(k)] : []),
              ),
            ],
            photos,
          );
          const current = useStore
            .getState()
            .projects.find((x) => x.id === p.id);
          if (!current || current.updatedAt !== p.updatedAt)
            return show(
              "PDF generated. Project changed during export. Refresh before recording this version.",
            );
          s.saveProject({
            ...current,
            progressIssues: [
              ...(p.progressIssues || []),
              {
                from,
                through: end,
                interval: period,
                created: today,
                dates: Object.fromEntries(rows.map((m) => [m.id, m.due || ""])),
                next: datePlus(end, period),
                photos: photos.length,
              },
            ],
          });
          show(
            "PDF generated. Baseline saved for the next report. No email sent.",
          );
        } catch (e) {
          show((e as Error).message);
        } finally {
          set(false);
        }
      }}
    >
      <h2 className="font-semibold">Client progress reports</h2>
      <ReportSchedule key={p.id} id={p.id} labels={selected} interval={period}/>
      <button
        type="button"
        className="btn btn-sm"
        onClick={(e) => {
          const form = e.currentTarget.form!;
          const weekly = p.milestones.filter(
            (m) =>
              m.due &&
              m.due >= datePlus(today, -6) &&
              m.due <= datePlus(today, 7),
          );
          const upcoming = weekly.filter((m) => !m.done && m.due! > today);
          const recent = weekly.filter((m) => m.due! <= today);
          const fill = (key: string, value: string) => {
            const el = form.elements.namedItem(key) as HTMLTextAreaElement;
            if (!el.value.trim()) el.value = value;
          };
          fill(
            "update",
            recent.length
              ? recent.filter((m) => m.done).length +
                  " of " +
                  recent.length +
                  " milestones due this week are marked complete."
              : "No milestones scheduled for this reporting week.",
          );
          fill(
            "Next steps",
            upcoming.map((m) => m.text + " · " + m.due).join("\n"),
          );
          choose((v) => ({
            ...Object.fromEntries(weekly.map((m) => [m.id, m.text])),
            ...v,
          }));
          begin(datePlus(today, -6));
          finish(today);
          setPeriod(7);
          show(
            "Weekly draft ready. Review client labels, notes and approved photos before generating the PDF.",
          );
        }}
      >
        Prepare weekly draft
      </button>
      <p>
        {last
          ? "Next report due " +
            last.next +
            " · Last period ended " +
            last.through
          : "Select only client-facing milestones and photos."}{" "}
        Reports compare dates with the previous generated PDF. No automatic
        sending.
      </p>
      <div className="flex flex-wrap gap-3">
        <label>
          From
          <input
            type="date"
            className="field"
            required
            value={from}
            max={end}
            onChange={(e) => begin(e.target.value)}
          />
        </label>
        <label>
          Through
          <input
            type="date"
            className="field"
            required
            min={from}
            value={end}
            onChange={(e) => finish(e.target.value)}
          />
        </label>
        <label>
          Repeat every
          <select
            className="field"
            value={period}
            onChange={(e) => setPeriod(Number(e.target.value))}
          >
            {[7, 14, 28].map((n) => (
              <option key={n} value={n}>
                {n} days
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block">
        Client project title
        <input className="field" name="title" defaultValue={p.name} required />
      </label>
      <label className="block">
        Progress this period
        <textarea className="field" name="update" required />
      </label>
      {p.milestones.map((m) => (
        <div key={m.id} className="flex flex-wrap items-center gap-2">
          <input
            aria-label={"Report " + m.text}
            type="checkbox"
            checked={selected[m.id] != null}
            onChange={(e) => {
              const a = { ...selected };
              if (e.target.checked) a[m.id] = m.text;
              else delete a[m.id];
              choose(a);
            }}
          />
          {selected[m.id] != null ? (
            <input
              className="field flex-1"
              aria-label="Client milestone"
              value={selected[m.id]}
              onChange={(e) => choose({ ...selected, [m.id]: e.target.value })}
            />
          ) : (
            m.text
          )}{" "}
          {changed.includes(m) && last?.dates[m.id] + " → "}
          {m.due}
        </div>
      ))}
      {["Schedule notes", "Next steps", "Client decisions"].map((k) => (
        <label className="block" key={k}>
          {k}
          <textarea className="field" name={k} />
        </label>
      ))}
      <label className="block">
        Approved site photos (JPEG or PNG)
        <input
          type="file"
          className="block max-w-full"
          multiple
          accept="image/jpeg,image/png"
          onChange={(e) => add(Array.from(e.target.files || []))}
        />
      </label>
      <p className="text-ink-2">
        Review titles, text and photos for private information before sharing.
        Only dates and counts are retained as the comparison baseline.
      </p>
      <button className="btn btn-primary" disabled={busy}>
        {busy ? "Preparing…" : "Generate PDF & save baseline"}
      </button>
      <p role="status">{msg}</p>
      {p.progressIssues?.map((r, i) => (
        <p key={i}>
          Rev {i + 1} · {r.from} – {r.through} · {Object.keys(r.dates).length}{" "}
          milestones · {r.photos} photos
        </p>
      ))}
    </form>
  );
}
