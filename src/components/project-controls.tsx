"use client";
import { constraints } from "@/lib/launch-controls";
import { Gantt } from "./gantt";
import { schedule } from "@/lib/planning";

import { useSearchParams } from "next/navigation";
import { siteLog } from "@/lib/api";
import { useEffect, useState } from "react";
import { useStore, useLookups } from "@/lib/store";
import { money2, ymd } from "@/lib/logic";
import {
  PROJECT_ITEMS,
  type Project,
  type ProjectItem,
  type Milestone,
} from "@/lib/types";

type Props = { project: Project; edit: boolean };
export function ProjectRegister({ project, edit }: Props) {
  const s = useStore(),
    L = useLookups();
  const entries = project.register ?? [];
  const requested = Number(useSearchParams().get("entry"));
  const ticket = Number(useSearchParams().get("ticket"));
  const [seed, prepare] = useState("");
  const tag = "[T&M " + ticket + "]";
  const existing = ticket
    ? entries.find((x) => x.kind === "Change order" && x.text.includes(tag))
    : undefined;
  useEffect(() => {
    if (edit && ticket && !existing)
      siteLog(project.id)
        .then(({ events }) => {
          const x = events
            .slice()
            .reverse()
            .find(
              (x) =>
                x.root === ticket &&
                x.kind === "Extra" &&
                x.stage === "Reviewed",
            );
          if (x)
            prepare(
              [
                tag,
                x.subject,
                "WO #" + x.wo,
                x.hours + " h",
                x.owner,
                x.details,
              ]
                .join(" · ")
                .slice(0, 2000),
            );
        })
        .catch(() => prepare(""));
  }, [project.id, ticket, edit, existing, tag]);
  const focused = entries.find((item) => item.id === requested);
  const [kind, setKind] = useState<ProjectItem["kind"]>(
    ticket
      ? "Change order"
      : (focused?.kind ??
          entries
            .filter((x) => ["Open", "Submitted"].includes(x.state))
            .sort((a, b) => (a.due || "z").localeCompare(b.due || "z"))[0]
            ?.kind ??
          entries[0]?.kind ??
          "Change order"),
  );
  const rows = entries.filter((x) => x.kind === kind);
  if (focused)
    rows.sort(
      (a, b) => Number(b.id === requested) - Number(a.id === requested),
    );
  const priced = kind === "Change order" || kind === "Progress claim";
  const total = rows
    .filter((x) => x.state === "Accepted")
    .reduce((sum, x) => sum + (x.amountCents ?? 0), 0);
  const save = (register: ProjectItem[]) =>
    s.saveProject({ ...project, register });
  return (
    <div className="space-y-3">
      <div className="flex gap-2 items-center flex-wrap">
        <select
          className="field !w-52"
          disabled={!!ticket}
          aria-label="Register category"
          value={kind}
          onChange={(e) => setKind(e.target.value as ProjectItem["kind"])}
        >
          {PROJECT_ITEMS.map((k) => (
            <option key={k} value={k}>
              {k} ({entries.filter((x) => x.kind === k).length})
            </option>
          ))}
        </select>
        {priced && <span>Accepted · {money2(total / 100)}</span>}
      </div>
      {priced && (
        <p className="text-sm text-ink-2">
          Accepted changes update the project value. Create billing drafts in
          Financials. No invoice is sent automatically.
        </p>
      )}
      {existing && (
        <p role="status">
          Ticket already linked to change #{existing.id} · {existing.state}
        </p>
      )}
      {ticket > 0 && !existing && !seed && (
        <p>
          Check the reviewed ticket in the site log before creating a change.
        </p>
      )}
      {edit && (!ticket || (!existing && seed)) && entries.length < 1000 && (
        <form
          key={kind}
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const text = String(f.get("text")).trim();
            if (!text || (ticket && !text.includes(tag))) return;
            const row: ProjectItem = {
              id: Math.max(0, ...entries.map((x) => x.id)) + 1,
              kind,
              text,
              state: "Open",
              ownerId: Number(f.get("owner")) || undefined,
              due: String(f.get("due")) || undefined,
            };
            if (priced)
              row.amountCents = Math.round(Number(f.get("amount")) * 100);
            save([...entries, row]);
            e.currentTarget.reset();
          }}
        >
          <textarea
            defaultValue={seed}
            name="text"
            required
            maxLength={2000}
            aria-label="Register description"
            placeholder={kind + " description and reference"}
            className="field min-h-16"
          />
          <div className="flex flex-wrap gap-2 items-end">
            {priced && (
              <label className="label">
                Amount ($)
                <input
                  className="field !w-36 block"
                  type="number"
                  step="0.01"
                  min="-1000000000"
                  max="1000000000"
                  name="amount"
                  required
                />
              </label>
            )}
            <label className="label">
              Owner
              <select className="field !w-44 block" name="owner">
                <option value="">Unassigned</option>
                {s.people
                  .filter((p) => p.kind === "staff")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="label">
              Due
              <input className="field !w-40 block" type="date" name="due" />
            </label>
            <button className="btn btn-primary">Add entry</button>
          </div>
        </form>
      )}
      {rows.length === 0 && (
        <p className="text-ink-3">No entries in this category.</p>
      )}
      {rows.map((x) => (
        <div
          key={x.id}
          className="flex flex-wrap items-center gap-3 border-t border-line py-2"
        >
          <div className="flex-1 min-w-40">
            <p className="whitespace-pre-wrap break-words">
              {x.id === requested && (
                <strong className="text-primary">Linked entry · </strong>
              )}
              #{x.id} · {x.text}
            </p>
            <span className="label">
              {L.person(x.ownerId)?.name ?? "Unassigned"} {x.due}
              {x.due &&
                x.due < ymd(new Date()) &&
                ["Open", "Submitted"].includes(x.state) &&
                " · Overdue"}
            </span>
          </div>
          {edit && (
            <form
              className="flex flex-wrap gap-2 items-center"
              key={[x.id, x.ownerId, x.due].join("-")}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                save(
                  entries.map((item) =>
                    item.id === x.id
                      ? {
                          ...item,
                          ownerId: Number(f.get("owner")) || undefined,
                          due: String(f.get("due")) || undefined,
                        }
                      : item,
                  ),
                );
              }}
            >
              <select
                name="owner"
                aria-label={"Entry " + x.id + " owner"}
                defaultValue={x.ownerId || ""}
                className="field !w-40"
              >
                <option value="">Unassigned</option>
                {s.people
                  .filter((y) => y.kind === "staff" || y.id === x.ownerId)
                  .map((y) => (
                    <option value={y.id} key={y.id}>
                      {y.name}
                    </option>
                  ))}
              </select>
              <input
                type="date"
                aria-label={"Entry " + x.id + " due"}
                name="due"
                className="field !w-40"
                defaultValue={x.due}
              />
              <button className="btn btn-sm">Assign</button>
            </form>
          )}
          {x.amountCents != null && (
            <span className="num">{money2(x.amountCents / 100)}</span>
          )}
          <select
            className="field !w-36"
            aria-label={"Entry " + x.id + " state"}
            disabled={!edit}
            value={x.state}
            onChange={(e) =>
              save(
                entries.map((item) =>
                  item.id === x.id
                    ? { ...item, state: e.target.value as ProjectItem["state"] }
                    : item,
                ),
              )
            }
          >
            {[
              "Open",
              "Submitted",
              "Accepted",
              "Declined",
              ...(!priced ? ["Closed"] : []),
            ].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
      ))}
    </div>
  );
}

export function ProjectTimeline({ project, edit }: Props) {
  const s = useStore();
  const items = project.milestones;
  const checks=constraints(items,new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Vancouver"}).format(new Date()));
  const [cascade, setCascade] = useState(true);
  function update(id: number, patch: Partial<Milestone>) {
    s.saveProject({
      ...project,
      milestones: schedule(items, id, patch, cascade),
    });
  }
  function allowed(id: number, candidate: Milestone) {
    const seen = new Set([id]);
    let current: Milestone | undefined = candidate;
    while (current) {
      if (seen.has(current.id)) return false;
      seen.add(current.id);
      const next: number | undefined = current.afterId;
      current = next == null ? undefined : items.find((m) => m.id === next);
    }
    return true;
  }
  return (
    <div className="space-y-3">
      {!items.length && <p>Add milestones below to build the timeline.</p>}
      {edit && (
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={cascade}
            onChange={(e) => setCascade(e.target.checked)}
          />
          Shift dependent work when dates overlap
        </label>
      )}
      {!!checks.length && <details className="bg-sunken p-3 rounded">
        <summary className="cursor-pointer">{checks.length} milestones need review</summary>
        {checks.map(x=><p className="py-1" key={x.id}><b>{x.text}</b> · {x.issues}</p>)}
      </details>}
      <Gantt items={items} edit={edit} update={update} />
      {items.map((m) => {
        const start = m.start || m.due;
        const prev = items.find((x) => x.id === m.afterId);
        return (
          <div key={m.id} className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex-1 min-w-36 break-words">
                {m.done ? "✓ " : ""}
                {m.text}
              </span>
              <label className="label">
                Start
                <input
                  type="date"
                  className="field !w-40"
                  disabled={!edit}
                  max={m.due}
                  value={m.start ?? ""}
                  onChange={(e) => {
                    if (e.target.validity.valid)
                      update(m.id, { start: e.target.value || undefined });
                  }}
                />
              </label>
              <label className="label">
                Due
                <input
                  type="date"
                  className="field !w-40"
                  disabled={!edit}
                  min={m.start}
                  value={m.due ?? ""}
                  onChange={(e) => {
                    if (e.target.validity.valid)
                      update(m.id, { due: e.target.value || undefined });
                  }}
                />
              </label>
              <label className="label">
                After
                <select
                  className="field !w-40"
                  disabled={!edit}
                  value={m.afterId ?? ""}
                  onChange={(e) =>
                    update(m.id, {
                      afterId: e.target.value
                        ? Number(e.target.value)
                        : undefined,
                    })
                  }
                >
                  <option value="">Independent</option>
                  {items
                    .filter((x) => allowed(m.id, x))
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.text}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            {prev && !prev.done && (
              <p style={{ color: "var(--warn)" }}>
                Waiting for {prev.text}
                {prev.due && start && prev.due > start
                  ? " · Dates overlap"
                  : ""}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
