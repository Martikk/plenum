import type { WorkOrder } from "./types";

export function validPlan(plan: WorkOrder["pmProposal"]) {
  if (!plan) return false;
  const { months, pricePerVisit, hours } = plan;
  return Array.isArray(months) && months.length > 0 &&
    new Set(months).size === months.length &&
    months.every(m => Number.isInteger(m) && m >= 1 && m <= 12) &&
    Number.isFinite(hours) && hours > 0 &&
    Number.isFinite(pricePerVisit) && pricePerVisit > 0 &&
    Number(pricePerVisit.toFixed(2)) === pricePerVisit;
}
