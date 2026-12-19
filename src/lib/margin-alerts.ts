import { economics, marginThresholdFor } from "./logic";
import type { Contract, Invoice, Person, WorkOrder } from "./types";

// Build once per snapshot. Keep credits, cancelled invoices and their original
// order so economics remains the only source of billing rules.
export function marginAlerts(jobs: WorkOrder[], contracts: Contract[], people: Person[], invoices: Invoice[]) {
  const byPerson = new Map(people.map(p => [p.id, p]));
  const byContract = new Map(contracts.map(c => [c.id, c]));
  const byJob = new Map<number, Invoice[]>();
  for (const invoice of invoices) {
    const bucket = byJob.get(invoice.woId);
    if (bucket) bucket.push(invoice);
    else byJob.set(invoice.woId, [invoice]);
  }
  return jobs.flatMap(w => {
    const c = byContract.get(w.contractId);
    if (!c || w.kind !== "WO" || w.billType !== "Billable") return [];
    const { actual } = economics(w, c, byPerson, byJob.get(w.id) ?? []);
    return (actual.margin ?? 1) < marginThresholdFor(c.type) && actual.sell > 0
      ? [{ w, actual }] : [];
  });
}
