import {
  materialCost,
  projectMaterialStage,
  timeCost,
  invoiceSubtotal,
  type projectRollup,
} from "./logic";
import { revisedValue } from "./planning";
import type { Project, Invoice, Person } from "./types";
import { allocation, type Entry } from "./operations";

export type Rollup = ReturnType<typeof projectRollup>;
export const cents = (n: number) => Math.round(n * 100);
export function quality(p: Project, r: Rollup, projects: Project[]) {
  const others = new Set(
    projects.filter((q) => q.id !== p.id).flatMap((q) => q.woIds),
  );
  const shared = r.jobs.filter((w) => others.has(w.id)).map((w) => w.id);
  // A consolidated bill may cover costs posted to another job. Require review
  // rather than assuming the full invoice is profit or inventing an allocation.
  const noCost = r.lines
    .filter((l) => l.revenue > 0 && l.labour === 0 && l.materials === 0)
    .map((l) => l.w.id);
  const empty = !r.jobs.length && !r.incomplete;
  let hours = 0,
    items = 0;
  for (const w of r.jobs) {
    const old = p.importedCosts?.[w.id];
    hours += old?.zeroHours ?? 0;
    const importedGaps = old ? w.materials.filter(m=>m.qty!==0 && !m.unitCost && Object.hasOwn(old.materials,m.id)).length : 0;
    items += Math.max(old?.zeroItems ?? 0, importedGaps);
    items += w.materials.filter(
      (m) =>
        m.qty !== 0 &&
        !m.unitCost &&
        !(old && Object.hasOwn(old.materials, m.id)),
    ).length;
  }
  return {
    shared,
    noCost,
    empty,
    hours,
    items,
    hold: !!(
      empty ||
      noCost.length ||
      r.profit == null ||
      shared.length ||
      hours ||
      items
    ),
  };
}

// All display values are integer cents. Approved postings are never assigned
// to individual invoices or jobs without a corresponding source entry.
export function statement(
  p: Project,
  r: Rollup,
  hold: boolean,
  entries: Entry[] = [],
) {
  const adj = allocation(entries, p.id);
  const billed = cents(r.invoiced),
    paid = cents(r.collected),
    labour = cents(r.labour);
  const revenue = billed + cents(adj.revenue),
    cost = cents(r.cost) + cents(adj.cost);
  const gross = hold || r.profit == null ? null : revenue - cost;
  const overhead = cents(adj.overhead);
  const remaining = cents(
    r.outstanding +
      r.planned +
      (p.forecast ?? []).reduce((a, f) => a + f.committed + f.remaining, 0),
  );
  const contract =
    p.baseValue == null && (p.importedCosts || !r.value)
      ? null
      : cents(revisedValue(p, r.value)) + cents(adj.revenue);
  return {
    billed,
    paid,
    revenue,
    cost,
    gross,
    labour,
    materials: cents(r.cost) - labour,
    overhead,
    remaining,
    contract,
    budget: p.budget == null ? null : cents(p.budget),
    unissued: cents(r.pendingReview),
    costTransfer: cents(adj.cost),
    revenueTransfer: cents(adj.revenue),
  };
}

function monthOf(date?: string) {
  return date && /^\d{4}-(0[1-9]|1[0-2])/.test(date)
    ? date.slice(0, 7)
    : "Undated";
}
export function projectHistory(
  p: Project,
  r: Rollup,
  invoices: Invoice[],
  people: Person[],
) {
  const ids = new Set(r.jobs.map((w) => w.id));
  const staff = new Map(people.map((person) => [person.id, person]));
  const months = new Map<
    string,
    {
      label: string;
      issued: number;
      paid: number;
      invoices: Invoice[];
      labour: number;
      materials: number;
    }
  >();
  function month(key: string) {
    let row = months.get(key);
    if (!row) {
      row = {
        label: key,
        issued: 0,
        paid: 0,
        invoices: [],
        labour: 0,
        materials: 0,
      };
      months.set(key, row);
    }
    return row;
  }
  for (const i of invoices) {
    if (!ids.has(i.woId) || !["Sent", "Paid"].includes(i.status)) continue;
    const m = month(monthOf(i.date)),
      n = cents(invoiceSubtotal(i));
    m.issued += n;
    if (i.status === "Paid") m.paid += n;
    m.invoices.push(i);
  }
  // Imported costs exist only as a per-job ledger. Never backdate them to
  // individual time entries or presume that a purchase order was an expense.
  for (const { w, unknown } of r.lines) {
    const old = p.importedCosts?.[w.id];
    if (!unknown)
      for (const t of w.time) {
        if (old && Object.hasOwn(old.time, t.id)) continue;
        const date = monthOf(t.date);
        if (date !== "Undated")
          month(date).labour += timeCost(t, staff.get(t.personId));
      }
    for (const m of w.materials) {
      if (old && Object.hasOwn(old.materials, m.id)) continue;
      if (projectMaterialStage(m) !== "used") continue;
      const date = monthOf(m.vendorInvoiceDate || m.received || m.reconciledAt);
      if (date !== "Undated") month(date).materials += materialCost(m, true);
    }
  }
  let labourLeft = cents(r.labour),
    partsLeft = cents(r.cost) - labourLeft;
  let labour = 0,
    parts = 0;
  for (const row of [...months.values()].sort((a, b) =>
    a.label.localeCompare(b.label),
  )) {
    const l = cents(labour),
      m = cents(parts);
    labour += row.labour;
    parts += row.materials;
    row.labour = cents(labour) - l;
    row.materials = cents(parts) - m;
    labourLeft -= row.labour;
    partsLeft -= row.materials;
  }
  if (labourLeft || partsLeft) {
    const row = month("Undated");
    row.labour += labourLeft;
    row.materials += partsLeft;
  }
  return [...months.values()]
    .map((m) => ({ ...m, cost: m.labour + m.materials }))
    .sort((a, b) => b.label.localeCompare(a.label));
}

export function checkedRollup(p: Project, r: Rollup, projects: Project[]) {
  return quality(p, r, projects).hold
    ? { ...r, profit: null, margin: null }
    : r;
}
