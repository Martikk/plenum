"use client";
import { useState } from "react";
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
  const [kind, setKind] = useState<ProjectItem["kind"]>("Change order");
  const entries = project.register ?? [];
  const rows = entries.filter((x) => x.kind === kind);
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
          For tracking only. Recording acceptance does not change the contract,
          issue an invoice or post to accounting.
        </p>
      )}
      {edit && entries.length < 1000 && (
        <form
          key={kind}
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const text = String(f.get("text")).trim();
            if (!text) return;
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
  const dates = items
    .flatMap((m) => [m.start, m.due])
    .filter((d): d is string => !!d)
    .sort();
  const first = dates[0],
    last = dates[dates.length - 1];
  const day = (v: string) => (Date.parse(v) - Date.parse(first)) / 86400000;
  const span = last ? day(last) + 1 : 1;
  function update(id: number, patch: Partial<Milestone>) {
    s.saveProject({
      ...project,
      milestones: items.map((m) => (m.id === id ? { ...m, ...patch } : m)),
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
      {first && (
        <div className="flex justify-between label">
          <span>{first}</span>
          <span>{last}</span>
        </div>
      )}
      {items.map((m) => {
        const start = m.start || m.due,
          end = m.due || m.start;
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
            {start && end && (
              <div className="h-3 rounded bg-sunken overflow-hidden">
                <div
                  className="h-full rounded"
                  style={{
                    marginLeft: (day(start) * 100) / span + "%",
                    width: ((day(end) - day(start) + 1) * 100) / span + "%",
                    background: m.done ? "var(--ok)" : "var(--primary)",
                  }}
                />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
