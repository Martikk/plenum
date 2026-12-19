"use client";
import Link from "next/link";
import { PortfolioReview } from "./portfolio-review";
import { RecordPreview } from "./record-preview";
import { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { useLookups, useStore } from "@/lib/store";
import {
  apiEnabled,
  progressApi,
  projectEvidence,
  incomingMail,
  projectAssistant,
  type Evidence,
} from "@/lib/api";
import { command } from "@/lib/command";
import { safeURL, extract, type Entry, type Kind } from "@/lib/project-desk";
import { datePlus } from "@/lib/planning";
import type { Project } from "@/lib/types";
import css from "./command.module.css";
function useEvidence() {
  const [list, set] = useState<Evidence[]>([]),
    [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    if (apiEnabled)
      projectEvidence()
        .then((v) => {
          if (active) set(v);
        })
        .catch(() => {
          if (active) fail(true);
        });
    return () => {
      active = false;
    };
  }, []);
  return { list, error };
}
export function CommandCenter() {
  const s = useStore(),
    l = useLookups(),
    { list, error } = useEvidence();
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Vancouver",
  }).format(new Date());
  const queue = useSearchParams().get("queue");
  const [expanded, expand] = useState(queue === "Deliveries");
  const [filter, pick] = useState(
      queue==="Blockers"?"Site blockers":queue === "Deliveries" ? "Deliveries" : "All",
    ),
    [query, search] = useState(""),
    [pid, select] = useState(""),
    [limit, more] = useState(8);
  const [plans, assign] = useState<Record<number, string>>({});
  useEffect(() => {
    if (apiEnabled)
      progressApi
        .plans()
        .then(assign)
        .catch(() => {});
  }, []);
  const active = s.projects.filter(
    (p) => !["Done", "Cancelled"].includes(p.status),
  );
  const rows = useMemo(
    () => command(s.projects, s, list, today, plans),
    [s, list, today, plans],
  );
  const text = query.trim().toLowerCase();
  const found = rows.filter(
    (a) =>
      (!pid || String(a.p.id) === pid) &&
      [
        a.p.name,
        a.title,
        a.p.id,
        ...a.p.woIds,
        l.person(a.owner)?.name || "Unassigned",
      ]
        .join(" ")
        .toLowerCase()
        .includes(text),
  );
  const match = (x: (typeof rows)[number], name: string) =>
    name === "All" ||
    (name === "Today"
      ? x.due === today
      : name === "Unassigned"
        ? !x.owner || !l.person(x.owner)
        : name === "No date"
          ? !x.due
          : name === "Overdue"
            ? !!x.due && x.due < today
            : name === "Attention"
              ? x.urgent
              : name === "14 days"
                ? !!x.due && x.due >= today && x.due <= datePlus(today, 13)
                : name === x.category);
  const visible = found.filter((a) => match(a, filter));
  return (
    <section className={css.panel}>
      <PortfolioReview />
      <header>
        <div>
          <h2 className="font-semibold text-lg">Project Command Center</h2>
          <small>
            {active.length} active projects · {today} · Vancouver
          </small>
        </div>
        <select
          className="field"
          aria-label="Filter projects"
          value={pid}
          onChange={(e) => {
            select(e.target.value);
            more(8);
          }}
        >
          <option value="">All active projects</option>
          {active.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <input
          className="field"
          type="search"
          aria-label="Search project actions"
          placeholder="Project, WO, owner or action"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            more(8);
          }}
        />
      </header>
      <nav>
        {[
          "All",
          "Today",
          "Overdue",
          "Unassigned",
          "No date",
          "Waiting on",
          ...(filter==="Site blockers" || rows.some(x=>x.category==="Site blockers")?["Site blockers"]:[]),
          ...(expanded
            ? [
                "Attention",
                "14 days",
                "Deliveries",
                "Approvals",
                "Purchasing",
                "Schedule",
                "Financials",
                "Subtrades",
                "Reports",
              ]
            : []),
        ].map((name) => (
          <button
            key={name}
            aria-pressed={name === filter}
            onClick={() => {
              pick(name);
              more(8);
            }}
          >
            {name} <b>{found.filter((x) => match(x, name)).length}</b>
          </button>
        ))}
        <button
          aria-expanded={expanded}
          onClick={() => {
            if (expanded) {
              pick("All");
              more(8);
            }
            expand(!expanded);
          }}
        >
          {expanded ? "Fewer filters" : "More filters"}
        </button>
      </nav>
      {error && (
        <p role="alert">Source records unavailable. Reload to retry.</p>
      )}
      {visible
        .slice(0, limit)
        .map(({ p, category, title, due, owner, view, urgent, target }, i) => (
          <div className={css.actionLine} key={i}>
            <Link
              href={
                "/projects?id=" +
                p.id +
                "&view=" +
                view +
                (target ? "&focus=" + encodeURIComponent(target) : "")
              }
              className={css.row}
            >
              <span className={urgent ? css.warn : ""}>
                {urgent ? "⚠ " : ""}
                {due || "No date"}
                <small>{category}</small>
              </span>
              <span>
                <strong>{title}</strong>
                <small>{p.name}</small>
              </span>
              <span>{l.person(owner)?.name || "Unassigned"} →</span>
            </Link>
            <RecordPreview
              title={title}
              label="Open project"
              href={
                "/projects?id=" +
                p.id +
                "&view=" +
                encodeURIComponent(view) +
                (target ? "&focus=" + encodeURIComponent(target) : "")
              }
            >
              <p>{p.name}</p>
              <p>
                {category} · {due || "No date"}
              </p>
              <p>Owner · {l.person(owner)?.name || "Unassigned"}</p>
              <p className="review-note">
                {!owner ? "Assign an owner. " : ""}
                {!due
                  ? "Confirm the due date. "
                  : due < today
                    ? "Past due. Check current status. "
                    : ""}
                {category === "Deliveries"
                  ? "Compare the supplier ETA with the required site date."
                  : ""}{" "}
                Review the source in {view}.
              </p>
            </RecordPreview>
          </div>
        ))}
      {!visible.length && <p>No actions match these filters.</p>}
      {visible.length > limit && (
        <button className="btn btn-sm m-3" onClick={() => more(limit + 20)}>
          Show more · {visible.length - limit}
        </button>
      )}
    </section>
  );
}
export function Sources({
  p,
  start,
}: {
  p: Project;
  start: (kind: Kind, fields: Partial<Entry>) => void;
}) {
  const { list, error } = useEvidence(),
    focus = useSearchParams().get("focus");
  const [mail, set] = useState<Evidence[]>([]),
    [msg, note] = useState(""),
    [filter, pick] = useState("");
  const rows = [...list, ...mail]
    .filter((a) => a.project === p.id)
    .sort((a, b) => Number(b.id === focus) - Number(a.id === focus));
  const [analysis, review] = useState<Record<string, string>>({});
  async function analyze(x: Evidence) {
    review((v) => ({ ...v, [x.id]: "Reviewing…" }));
    try {
      const a = await projectAssistant(
        p.id,
        "commitment",
        x.title + "\n" + x.detail,
      );
      review((v) => ({ ...v, [x.id]: a.text }));
    } catch {
      review((v) => ({
        ...v,
        [x.id]: "AI unavailable. Review the original evidence.",
      }));
    }
  }
  async function scan() {
    note("Checking connected inbox…");
    try {
      const result = await incomingMail();
      const found = result.messages.flatMap((m) => {
        const text = m.subject + " " + m.body;
        const ids = p.woIds.filter((id) =>
          new RegExp("(?:work order|wo|w/o)\\s*#?\\s*" + id + "\\b", "i").test(
            text,
          ),
        );
        if (ids.length !== 1) return [];
        const v = extract(text);
        const evidence = text
          .split(/\r?\n/)
          .filter((line) =>
            /\b(ETA|deliver\w*|follow up|confirm|by friday|quote|price|\$\d)/i.test(
              line,
            ),
          )
          .slice(0, 3)
          .join(" ")
          .slice(0, 550);
        return [
          {
            project: p.id,
            source: "Email" as const,
            id: "mail-" + m.uid,
            title: m.subject.slice(0, 160),
            date: Number.isFinite(Date.parse(m.date))
              ? new Date(m.date).toISOString().slice(0, 10)
              : "",
            wo: ids[0],
            detail: [
              v.po && "PO " + v.po,
              v.eta && "Possible ETA " + v.eta,
              evidence,
            ]
              .filter(Boolean)
              .join(" · "),
          },
        ];
      });
      set(found);
      note(
        result.connected
          ? found.length +
              " messages matched a single project WO. Verify before saving."
          : "No company mailbox connected.",
      );
    } catch {
      note("Mailbox unavailable. Paste an email in Equipment instead.");
    }
  }
  return (
    <details className={css.source} open={!!rows.find((a) => a.id === focus)}>
      <summary>
        Project sources · {rows.length}{" "}
        {error && " · could not load references"}
      </summary>
      <nav>
        {["", "Dropbox", "Email", "UCora"].map((v) => (
          <button key={v} aria-pressed={filter === v} onClick={() => pick(v)}>
            {v || "All"} {rows.filter((x) => !v || x.source === v).length}
          </button>
        ))}
        <button onClick={scan}>Check connected inbox</button>
      </nav>
      {msg && <p>{msg}</p>}
      {rows
        .filter((x) => !filter || x.source === filter)
        .map((x) => {
          const saved = p.desk?.some(
            (v) => v.ref === x.id || v.evidence === x.id,
          );
          return (
            <div key={x.id} className={css.record}>
              <small>
                {x.source} {x.date} {x.ref} {x.wo && " · WO #" + x.wo}
              </small>
              <strong>{x.title}</strong>
              {x.source === "Email" && (
                <>
                  <button
                    className="btn btn-sm"
                    type="button"
                    onClick={() => analyze(x)}
                  >
                    Review excerpt with company AI
                  </button>
                  {analysis[x.id] && <span>{analysis[x.id]}</span>}
                </>
              )}
              <span>{x.detail}</span>
              {x.files?.map((f) => <span key={f}>↳ {f}</span>)}
              {x.url && safeURL(x.url) && (
                <a
                  href={x.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary"
                >
                  Open Dropbox folder ↗
                </a>
              )}
              {x.source === "UCora" ? (
                <Link
                  className="text-primary"
                  href={"/work-orders/view?id=" + x.wo}
                >
                  Review work order →
                </Link>
              ) : saved ? (
                <span>Linked to register</span>
              ) : (
                <button
                  className="btn btn-sm"
                  onClick={() =>
                    x.url
                      ? start("Link", {
                          state: "Dropbox folder",
                          title: x.title,
                          url: x.url,
                          ref: x.id,
                        })
                      : start("Follow-up", {
                          date: x.date || "",
                          title: x.title,
                          notes: x.detail,
                          ref: x.id,
                          evidence: x.id,
                          wo: x.wo ? String(x.wo) : "",
                        })
                  }
                >
                  {x.url ? "Pin link" : "Review & set follow-up"}
                </button>
              )}
            </div>
          );
        })}
    </details>
  );
}
