import type { WorkOrder, Project, Person, Milestone } from "./types";
import { posted, type Entry } from "./operations";
import { daysBetween } from "./planning";

export function coverage(
  projects: Project[],
  orders: WorkOrder[],
  rates: Entry[],
) {
  const dates = new Map<string, string[]>();
  for (const e of posted(rates))
    if (
      e.area === "Time" &&
      e.action === "Set rate" &&
      e.fields.Date &&
      Number(e.fields.Cost) > 0
    ) {
      const id = e.fields.Employee;
      dates.set(id, [...(dates.get(id) || []), e.fields.Date]);
    }
  const lookup = new Map(orders.map((w) => [w.id, w]));
  return projects.map((p) => {
    let covered = 0,
      undated = 0,
      unrated = 0,
      imported = 0,
      missing = 0;
    for (const id of new Set(p.woIds)) {
      const w = lookup.get(id);
      if (!w) {
        missing++;
        continue;
      }
      if (w.voided || w.kind !== "WO") continue;
      for (const t of w.time) {
        if (Object.hasOwn(p.importedCosts?.[id]?.time || {}, t.id))
          imported += t.hours;
        else if (!t.date) undated += t.hours;
        else if (dates.get(String(t.personId))?.some((x) => x <= t.date!))
          covered += t.hours;
        else unrated += t.hours;
      }
    }
    return {
      id: p.id,
      name: p.name,
      covered,
      undated,
      unrated,
      imported,
      missing,
    };
  });
}
export function renewalGap(
  jobs: WorkOrder[],
  people: Person[],
  projects: Project[],
) {
  const ids = new Set(people.map((x) => x.id));
  const imported = new Set(
    projects.flatMap((p) => Object.keys(p.importedCosts || {}).map(Number)),
  );
  if (!jobs.length) return "No loaded work";
  if (jobs.some((w) => imported.has(w.id))) return "Review imported ledger";
  if (jobs.some((w) => w.time.some((t) => !ids.has(t.personId))))
    return "Unknown employee";
  if (jobs.some((w) => w.materials.some((m) => m.qty !== 0 && !m.unitCost)))
    return "Check material costs";
  return "";
}
export function constraints(items: Milestone[], today: string) {
  const byId = new Map(items.map((x) => [x.id, x]));
  return items.flatMap((m) => {
    if (m.done) return [];
    const parent = m.afterId == null ? undefined : byId.get(m.afterId);
    const start = m.start || m.due,
      finish = parent?.due || parent?.start;
    const issues = [
      !m.ownerId && "Owner missing",
      !m.due
        ? "Finish missing"
        : m.due < today
          ? daysBetween(m.due, today) + " days late"
          : "",
      m.afterId != null && !parent && "Missing predecessor",
      parent &&
        !parent.done &&
        start &&
        start <= today &&
        "Waiting for " + parent.text,
      start && finish && start <= finish && "Overlaps predecessor",
      m.status === "On hold" && "On hold",
    ].filter(Boolean);
    return issues.length
      ? [{ id: m.id, text: m.text, issues: issues.join(" · ") }]
      : [];
  });
}
