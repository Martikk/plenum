"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  apiEnabled,
  files,
  historySearch,
  type RecordHistory,
} from "@/lib/api";
import { fmtDateTime } from "@/lib/logic";
import type { Project, WorkOrder } from "@/lib/types";

type Entry = {
  key: string;
  at: string;
  by?: string | null;
  text: string;
  kind: string;
  wo?: number;
  file?: number;
  visibility?: string;
};

export function ProjectFeed({
  project,
  jobs,
  documents,
  followUp,
}: {
  project: Project;
  jobs: WorkOrder[];
  documents: boolean;
  followUp: (text: string, id?: number) => void;
}) {
  const [remote, setRemote] = useState<RecordHistory | null>(null);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const [limit, setLimit] = useState(50);
  const ids = project.woIds.join(",");
  useEffect(() => {
    if (!apiEnabled) return;
    let current = true;
    setRemote(null);
    setError("");
    historySearch({ project: project.id, limit: 5000 })
      .then((data) => {
        if (current) setRemote(data);
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [project.id, ids, revision]);
  const entries: Entry[] = [];
  const linked = new Set(project.woIds);
  if (!documents) {
    for (const w of jobs)
      for (const h of w.history) {
        if (h.flag === "Encrypted" || h.flag === "Private" || h.kind === "File")
          continue;
        entries.push({
          key: w.id + "-" + h.id,
          wo: w.id,
          kind: h.flag || h.kind,
          at: h.at,
          by: h.by,
          text: h.text,
        });
      }
    for (const n of remote?.notes ?? [])
      if (n.kind === "project" && n.entityId === project.id)
        entries.push({
          key: "note" + n.id,
          kind: n.flag || "Note",
          text: n.text,
          by: n.by,
          at: n.at,
        });
  }
  for (const f of remote?.files ?? []) {
    const onProject = f.ownerKind === "project" && f.ownerId === project.id;
    if (!onProject && (f.ownerKind != null || !linked.has(f.woId))) continue;
    entries.push({
      key: "file" + f.id,
      file: f.id,
      wo: onProject ? undefined : f.woId,
      kind: f.mime.startsWith("image/") ? "Photo" : "Document",
      text: f.name,
      at: f.at,
      by: f.by,
      visibility: !onProject && f.public ? "Customer visible" : "Internal",
    });
  }
  const q = query.trim().toLowerCase();
  const results = entries
    .filter(
      (x) =>
        (!source || (source === "project" ? !x.wo : String(x.wo) === source)) &&
        [x.text, x.by, x.kind, x.wo, x.visibility]
          .join(" ")
          .toLowerCase()
          .includes(q),
    )
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return (
    <div className="space-y-3">
      <div className="flex gap-2 flex-wrap items-center">
        <input
          className="field flex-1 min-w-40"
          type="search"
          aria-label="Search project feed"
          placeholder={
            documents
              ? "File name, uploader or visibility"
              : "Search notes, files and changes"
          }
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setLimit(50);
          }}
        />
        <select
          className="field !w-44"
          aria-label="Source record"
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setLimit(50);
          }}
        >
          <option value="">All linked records</option>
          <option value="project">Project only</option>
          {project.woIds.map((id) => (
            <option value={id} key={id}>
              #{id}
            </option>
          ))}
        </select>
        {apiEnabled && (
          <button className="btn" onClick={() => refresh(revision + 1)}>
            Refresh
          </button>
        )}
      </div>
      {!apiEnabled ? (
        <p className="text-ink-2">
          Project notes and attachments require the API for linked records. The document library saves demo revisions in this browser.
        </p>
      ) : (
        !remote && !error && <p role="status">Loading project records…</p>
      )}
      {error && <p role="alert">{error}</p>}
      {(remote?.files.length === 5000 || remote?.notes.length === 5000) && (
        <p>Showing up to 5,000 recent files and notes per category.</p>
      )}
      <p className="label" role="status">
        {results.length} results
        {!documents
          ? " · Private and encrypted notes stay on the original record."
          : ""}
      </p>
      <ul className="divide-y divide-line">
        {results.slice(0, limit).map((x) => (
          <li key={x.key} className="py-3 flex items-start gap-3 flex-wrap">
            <div className="flex-1 min-w-44">
              <div className="text-xs text-ink-2 flex gap-2 flex-wrap">
                {x.wo ? (
                  <Link
                    className="text-primary"
                    href={`/work-orders/view?id=${x.wo}`}
                  >
                    #{x.wo}
                  </Link>
                ) : (
                  <strong>Project</strong>
                )}
                <span>{x.kind}</span>
                <span>{x.visibility}</span>
                <span>{fmtDateTime(x.at)}</span>
                <span>{x.by}</span>
              </div>
              {x.file ? (
                <button
                  className="text-primary break-all text-left"
                  onClick={async () => {
                    try {
                      const url = await files.url(x.file!);
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = x.text;
                      a.click();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  Download {x.text}
                </button>
              ) : (
                <p className="whitespace-pre-wrap break-words mt-1">{x.text}</p>
              )}
            </div>
            {jobs.length > 0 && (!x.wo || jobs.some((w) => w.id === x.wo)) && (
              <button
                className="btn btn-sm"
                onClick={() => followUp(x.text, x.wo)}
              >
                Create task
              </button>
            )}
          </li>
        ))}
      </ul>
      {results.length > limit && (
        <button className="btn" onClick={() => setLimit(limit + 50)}>
          Show more
        </button>
      )}
    </div>
  );
}
