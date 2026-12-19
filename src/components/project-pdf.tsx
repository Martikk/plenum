"use client";
import { useState } from "react";
import { ymd } from "@/lib/logic";
import type { Project } from "@/lib/types";
import type { Line, Book } from "@/lib/client-pdf";
import { sections } from "@/lib/follow-ups";
type Visit = { start: Date; end: Date | null };
export function Manual({ project }: { project: Project }) {
  return <ProjectPDF project={project} manual />;
}
export function ProjectPDF({
  project: p,
  visits = [],
  manual = false,
}: {
  project: Project;
  visits?: Visit[];
  manual?: boolean;
}) {
  const today = ymd(new Date()),
    [title, setTitle] = useState(p.name),
    [rev, setRev] = useState("Rev 01"),
    [busy, set] = useState(false),
    [error, fail] = useState(""),
    [books, add] = useState<Book[]>([]);
  const [chosen, choose] = useState<Record<string, string>>({});
  const [from, begin] = useState(""),
    [through, finish] = useState(""),
    [show, filter] = useState("All");
  const tasks = p.milestones
    .filter((x) => x.start || x.due)
    .map((m) => ({
      id: "m" + m.id,
      label: m.text,
      start: (m.start || m.due)!,
      end: (m.due || m.start)!,
      state: m.done ? "Done" : m.status || "Not started",
    }));
  const slots = Array.from(
    new Map(
      visits.map(({ start, end }) => {
        const day = ymd(start),
          last = end ? ymd(new Date(+end - 1)) : day;
        return [
          day + last + (end ? "" : "-open"),
          {
            id: "v" + day + last + (end ? "" : "-open"),
            label: end ? "Site visit" : "Site visit (start only)",
            start: day,
            end: last,
            state: end ? "Scheduled" : "End unconfirmed",
          },
        ];
      }),
    ).values(),
  );
  const rows = [
    ...(show === "Visits" ? [] : tasks),
    ...(show === "Milestones" ? [] : slots),
  ]
    .filter(
      (r) =>
        (!from || r.end >= from) &&
        (!through || r.start <= through) &&
        (!through || from <= through),
    )
    .sort((a, b) => a.start.localeCompare(b.start));
  const selected: Line[] = rows
    .filter((x) => chosen[x.id] != null)
    .map(({ id, start, end, state }) => ({
      label: chosen[id].trim(),
      start,
      end,
      state,
    }));
  const n = manual ? books.length : selected.length;
  return (
    <details className="rounded-lg border border-line p-3">
      <summary className="cursor-pointer text-primary font-medium">
        {manual
          ? "Build O&M PDF with index"
          : "Client schedule · Download Gantt PDF"}
      </summary>
      <div className="space-y-3 pt-3">
        <p className="text-ink-2">
          {manual
            ? "Add approved PDFs in issue order. Review each document for sensitive information. Files are combined on this device. Originals and their signatures stay separate."
            : "Only selected activities, their dates, status and the headings below are exported. Edit labels to remove private details. Site visits on identical dates are grouped."}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label>
            Client project title
            <input
              className="field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            Revision / issue purpose
            <input
              className="field"
              value={rev}
              onChange={(e) => setRev(e.target.value)}
            />
          </label>
        </div>
        {manual ? (
          <>
            <label>
              Approved documents
              <input
                type="file"
                multiple
                accept="application/pdf"
                className="block max-w-full"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  add([
                    ...books,
                    ...files.map((file) => ({
                      file,
                      label: file.name.replace(/\.pdf$/i, ""),
                    })),
                  ]);
                  e.target.value = "";
                }}
              />
            </label>
            <datalist id="manualSections">
              {sections.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
            {books.map((b, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2">
                <span className="break-all">
                  {i + 1}. {b.file.name}
                </span>
                <input
                  aria-label={"Index title " + (i + 1)}
                  list="manualSections"
                  className="field min-w-0 flex-1"
                  value={b.label}
                  onChange={(e) =>
                    add(
                      books.map((x, j) =>
                        i === j ? { ...x, label: e.target.value } : x,
                      ),
                    )
                  }
                />
                <button
                  className="btn btn-sm"
                  disabled={!i}
                  onClick={() => {
                    const a = books.slice();
                    a.splice(i, 1);
                    a.splice(i - 1, 0, b);
                    add(a);
                  }}
                >
                  Move up
                </button>
                <button
                  className="btn btn-sm"
                  onClick={() => add(books.filter((_, j) => i !== j))}
                >
                  Remove
                </button>
              </div>
            ))}
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-3 items-end">
              <label>
                From
                <input
                  className="field"
                  type="date"
                  value={from}
                  max={through}
                  onChange={(e) => begin(e.target.value)}
                />
              </label>
              <label>
                Through
                <input
                  className="field"
                  type="date"
                  value={through}
                  min={from}
                  onChange={(e) => finish(e.target.value)}
                />
              </label>
              <label>
                Include
                <select
                  className="field"
                  value={show}
                  onChange={(e) => filter(e.target.value)}
                >
                  {["All", "Milestones", "Visits"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <span>{rows.length} matching rows</span>
            </div>
            <p className="text-xs text-ink-2">
              Selected rows in this view export with their original dates,
              including work spanning the filter boundary.
            </p>
            <div className="flex flex-wrap gap-2 items-center">
              <button
                className="btn btn-sm"
                onClick={() =>
                  choose(
                    Object.fromEntries(
                      rows.map((x) => [x.id, chosen[x.id] ?? x.label]),
                    ),
                  )
                }
              >
                Select visible rows
              </button>
              <button className="btn btn-sm" onClick={() => choose({})}>
                Clear
              </button>
              <span>
                {p.milestones.length - tasks.length} undated milestones excluded
              </span>
            </div>
            <div className="max-h-80 overflow-auto divide-y divide-line">
              {rows.map((x) => (
                <div
                  key={x.id}
                  className="flex flex-wrap gap-2 py-2 items-center"
                >
                  <input
                    type="checkbox"
                    aria-label={"Include " + x.label}
                    checked={chosen[x.id] != null}
                    onChange={(e) => {
                      const a = { ...chosen };
                      if (e.target.checked) a[x.id] = x.label;
                      else delete a[x.id];
                      choose(a);
                    }}
                  />
                  <span className="text-xs">
                    {x.start} – {x.end} · {x.state}
                  </span>
                  {chosen[x.id] != null ? (
                    <input
                      aria-label="Client activity"
                      className="field flex-1 min-w-40"
                      value={chosen[x.id]}
                      onChange={(e) =>
                        choose({ ...chosen, [x.id]: e.target.value })
                      }
                    />
                  ) : (
                    <span className="break-words min-w-0">{x.label}</span>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        <button
          className="btn btn-primary"
          disabled={busy || !n || !title.trim() || !rev.trim()}
          onClick={async () => {
            set(true);
            fail("");
            try {
              if ((manual ? books : selected).some((x) => !x.label.trim()))
                throw Error("Add a title for every selected row.");
              if (books.reduce((s, x) => s + x.file.size, 0) > 100 * 1024 ** 2)
                throw Error("Split this package into volumes under 100 MB.");
              const { downloadPdf } = await import("@/lib/client-pdf");
              await downloadPdf(
                (manual ? "OM" : "Schedule") +
                  "-" +
                  today +
                  "-" +
                  rev.replace(/[^\w-]+/g, "-"),
                title.trim(),
                rev.trim(),
                today,
                selected,
                manual ? books : undefined,
              );
            } catch (e) {
              fail((e as Error).message);
            } finally {
              set(false);
            }
          }}
        >
          {busy ? "Preparing…" : "Download PDF · " + n}
        </button>
        {error && <p role="alert">{error}</p>}
      </div>
    </details>
  );
}
