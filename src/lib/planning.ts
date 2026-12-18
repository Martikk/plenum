import type { Milestone, Project, WorkOrder } from "./types";
export const datePlus = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export function schedule(
  items: Milestone[],
  id: number,
  patch: Partial<Milestone>,
  cascade: boolean,
) {
  const next = items.map((m) => (m.id === id ? { ...m, ...patch } : { ...m }));
  if (!cascade) return next;
  const visited = new Set<number>();
  function apply(m: Milestone) {
    if (visited.has(m.id)) return;
    visited.add(m.id);
    const parent = next.find((x) => x.id === m.afterId);
    if (!parent || m.done) return;
    apply(parent);
    const finish = parent.due || parent.start,
      start = m.start || m.due;
    if (!finish || !start || start > finish) return;
    const shift = daysBetween(start, finish) + 1;
    if (m.start) m.start = datePlus(m.start, shift);
    if (m.due) m.due = datePlus(m.due, shift);
  }
  const branch = new Set([id]);
  for (let i = 0; i < items.length; i++)
    for (const m of next)
      if (m.afterId != null && branch.has(m.afterId)) branch.add(m.id);
  for (const m of next) if (branch.has(m.id)) apply(m);
  return next;
}
export function revisedValue(p: Project, base: number) {
  return (
    (Math.round((p.baseValue ?? base) * 100) +
      (p.register ?? []).reduce(
        (n, x) =>
          n +
          (x.kind === "Change order" && x.state === "Accepted"
            ? (x.amountCents ?? 0)
            : 0),
        0,
      )) /
    100
  );
}
export function handoverRows(p: Project, jobs: WorkOrder[]) {
  const h = p.handover;
  if (!h) return [];
  const months = Array.from(
    { length: 12 / h.interval },
    (_, i) => ((h.month - 1 + i * h.interval) % 12) + 1,
  ).sort((a, b) => a - b);
  return h.sites.map((site) => ({
    handoverKey: p.id + "-" + site,
    name: "PM · " + p.name,
    contractId: h.contract,
    buildingId: site,
    months,
    hours: h.hours,
    techIds: h.tech ? [h.tech] : [],
    equipmentIds: Array.from(
      new Set(
        jobs
          .filter((w) => w.buildingId === site)
          .flatMap((w) => w.equipmentIds),
      ),
    ),
    description: "Handover from project #" + p.id + " · " + p.name,
    active: true,
  }));
}

// Calendar-day CPM under the single finish-to-start dependency model.
// Explicit gaps are not effort. Highlight all branches tied for longest duration.
export function criticalChain(items: Milestone[]) {
  const map = new Map(items.map((m) => [m.id, m])),
    length = new Map<number, number>();
  const visit = (m: Milestone, path: Set<number>): number => {
    if (length.has(m.id)) return length.get(m.id)!;
    if (path.has(m.id)) return NaN;
    const a = m.start || m.due,
      b = m.due || m.start;
    if (!a || !b || a > b) return NaN;
    path.add(m.id);
    const parent = m.afterId ? map.get(m.afterId) : undefined;
    const n =
      daysBetween(a, b) +
      1 +
      (parent ? visit(parent, path) : m.afterId ? NaN : 0);
    length.set(m.id, n);
    return n;
  };
  const days = Math.max(0, ...items.map((m) => visit(m, new Set())));
  const ids = new Set<number>();
  if (Number.isFinite(days))
    for (const m of items)
      if (length.get(m.id) === days) {
        let step: Milestone | undefined = m;
        while (step && !ids.has(step.id)) {
          ids.add(step.id);
          step = map.get(step.afterId ?? -1);
        }
      }
  return { days, ids };
}
