"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useSync } from "@/lib/api";
import { useStore } from "@/lib/store";
import { checkedRollup } from "@/lib/project-insight";
import { projectRollup, money } from "@/lib/logic";
import { Settings2, ArrowUp, ArrowDown } from "lucide-react";

export function Portfolio() {
  const s = useStore();
  const open = s.projects
    .filter((p) => !["Done", "Cancelled"].includes(p.status))
    .map((p) => {
      const r = checkedRollup(p,projectRollup(p, s),s.projects);
      const estimate =
        r.cost + r.planned + r.outstanding +
        (p.forecast ?? []).reduce((n, c) => n + c.committed + c.remaining, 0);
      const over = p.budget != null && estimate > p.budget;
      return {
        p,
        r,
        over,
        estimate,
        priority: (r.invoiced===0 && r.cost>0 ? 5:0) + Number(over) + Number(r.overdue) + r.late.length,
      };
    })
    .sort((a, b) => b.priority - a.priority);
  return (
    <section className="card">
      <div className="flex items-center justify-between px-4 h-12 border-b border-line">
        <h2 className="font-semibold">Open projects · {open.length}</h2>
        <Link className="text-primary" href="/projects">
          View all →
        </Link>
      </div>
      {!open.length && <p className="p-4">No open projects</p>}
      {open.slice(0, 5).map(({ p, r, over, estimate }) => (
        <Link
          key={p.id}
          href={"/projects?id=" + p.id}
          className="block px-4 py-3 border-b border-line last:border-0 hover:bg-primary-soft/50"
        >
          <div className="flex justify-between gap-2">
            <strong className="font-medium">{p.name}</strong>
            <span className="num shrink-0">
              {r.done} / {r.jobs.length} jobs
            </span>
          </div>
          <progress
            aria-label={p.name + " completed jobs"}
            className="block w-full h-1 my-2 accent-primary"
            value={r.done}
            max={r.jobs.length || 1}
          />
          <div className="text-xs text-ink-2">
            {!r.incomplete && r.invoiced===0 && r.cost>0 ? "Review unbilled costs · "+money(r.cost) : r.overdue ? "Overdue" : p.status} · {r.late.length} late milestones
            ·{" "}
            {r.incomplete
              ? "Partial data"
              : over
                ? money(estimate - p.budget!) + " over budget"
                : !r.jobs.length?"No jobs":r.profit==null?"Check costs":money(r.profit)+" gross profit"}
          </div>
        </Link>
      ))}
    </section>
  );
}
type Choice = { name: string; hidden: boolean; wide: boolean };
export function Dashboard({ widgets }: { widgets: Record<string, ReactNode> }) {
  const s = useStore(),
    sync = useSync();
  const storage =
    "plenum:dashboard:" +
    sync.tenant?.id +
    ":" +
    (sync.user?.email ?? s.persona);
  return <Panels key={storage} storage={storage} widgets={widgets} />;
}
function Panels({
  storage,
  widgets,
}: {
  storage: string;
  widgets: Record<string, ReactNode>;
}) {
  const defaults = Object.keys(widgets).map((name) => ({
    name,
    hidden: false,
    wide: ["Overview", "Parts risks"].includes(name),
  }));
  const [layout, setLayout] = useState<Choice[]>(() => {
    try {
      const saved: Choice[] = JSON.parse(localStorage.getItem(storage) || "[]");
      return [
        ...saved.filter((x) => Object.hasOwn(widgets, x.name)),
        ...defaults.filter((x) => !saved.some((y) => y.name === x.name)),
      ];
    } catch {
      return defaults;
    }
  });
  const [warning, warn] = useState(false);
  function save(next: Choice[]) {
    setLayout(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
    } catch {
      warn(true);
    }
  }
  function move(i: number, by: number) {
    const next = layout.slice();
    next.splice(i + by, 0, ...next.splice(i, 1));
    save(next);
  }
  return (
    <>
      <details className="group">
        <summary className="btn btn-sm w-fit ml-auto">
          <Settings2 size={15} />
          Customize dashboard
        </summary>
        <div className="card mt-2 p-3 max-w-xl ml-auto">
          {layout.map(({ name, hidden, wide }, i) => (
            <div key={name} className="flex gap-2 py-1 items-center">
              <label className="flex-1">
                <input
                  type="checkbox"
                  checked={!hidden}
                  onChange={() =>
                    save(
                      layout.map((x) =>
                        x.name === name ? { ...x, hidden: !hidden } : x,
                      ),
                    )
                  }
                />{" "}
                {name}
              </label>
              <button
                className="btn btn-sm"
                aria-label={name + " full width"}
                aria-pressed={wide}
                onClick={() =>
                  save(
                    layout.map((x) =>
                      x.name === name ? { ...x, wide: !wide } : x,
                    ),
                  )
                }
              >
                {wide ? "Full" : "Half"}
              </button>
              <button
                className="btn btn-sm"
                aria-label={"Move " + name + " up"}
                disabled={!i}
                onClick={() => move(i, -1)}
              >
                <ArrowUp size={14} />
              </button>
              <button
                className="btn btn-sm"
                aria-label={"Move " + name + " down"}
                disabled={i === layout.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown size={14} />
              </button>
            </div>
          ))}
          <button className="btn btn-sm mt-2" onClick={() => save(defaults)}>
            Restore defaults
          </button>
          {warning && <p>Changes apply to this session only.</p>}
        </div>
      </details>
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        {layout.map(
          (x) =>
            !x.hidden &&
            widgets[x.name] && (
              <div
                className={
                  "min-w-0 empty:hidden " + (x.wide ? "lg:col-span-2" : "")
                }
                key={x.name}
              >
                {widgets[x.name]}
              </div>
            ),
        )}
      </div>
    </>
  );
}
