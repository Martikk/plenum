// Run with npx tsx scripts/check-insights.ts
import assert from "node:assert/strict";
import {
  projectHistory,
  statement,
  quality,
  checkedRollup,
  type Rollup,
} from "../src/lib/project-insight";
import { projectMaterialStage, timeCost } from "../src/lib/logic";
import type {
  Invoice,
  Project,
  WorkOrder,
  MaterialEntry,
  TimeEntry,
} from "../src/lib/types";
import type { Entry } from "../src/lib/operations";

const p = {
  id: 7,
  baseValue: 900,
  budget: 400,
  forecast: [{ committed: 25, remaining: 50 }],
  woIds: [1],
  register: [{ kind: "Change order", state: "Accepted", amountCents: 10000 }],
} as Project;
const t = {
  id: 1,
  personId: 10,
  date: "2026-02-19",
  type: "Regular",
  hours: 1,
} as TimeEntry;
const materials = [
  {
    id: 1,
    status: "Office Received",
    unitCost: 40,
    qty: 2,
    pstExempt: true,
    received: "2026-02-19",
    vendorInvoiceDate: "2026-03-01",
  },
  {
    id: 2,
    status: "Ordered-Tech",
    unitCost: 120,
    qty: 1,
    orderedAt: "2026-03-02",
  },
  { id: 3, status: "Office to Order", unitCost: 5, qty: 1 },
] as MaterialEntry[];
const w = { id: 1, time: [t], materials } as WorkOrder;
const labour = timeCost(t, undefined);
const r = {
  jobs: [w],
  lines: [{ w, unknown: false }],
  invoiced: 570,
  collected: 200,
  profit: 570 - labour - 80,
  labour,
  cost: labour + 80,
  value: 0,
  outstanding: 120,
  planned: 5,
  pendingReview: 100,
} as Rollup;
const inv = (
  id: number,
  date: string,
  status: Invoice["status"],
  amount: number,
  woId = 1,
) => ({ id, woId, status, date, lines: [{ amount }] }) as Invoice;
const invoices = [
  inv(1, "2026-03-02", "Paid", 200),
  inv(2, "2026-03-03", "Sent", 400),
  inv(3, "2026-03-04", "Sent", -30),
  inv(4, "2026-03-04", "Cancelled", 100),
  inv(5, "2026-03-03", "Sent", 900, 3),
];
assert.deepEqual(materials.map(projectMaterialStage), [
  "used",
  "ordered",
  "planned",
]);
const months = projectHistory(p, r, invoices, []);
assert.deepEqual(
  months.map((m) => [m.label, m.issued, m.paid, m.cost]),
  [
    ["2026-03", 57000, 20000, 8000],
    ["2026-02", 0, 0, Math.round(labour * 100)],
  ],
);
assert.equal(quality(p, r, [p]).hold, false);
assert.equal(checkedRollup(p, r, [p, { ...p, id: 8 }]).profit, null);
const old = {
  ...p,
  importedCosts: {
    1: {
      zeroHours: 1,
      zeroItems: 0,
      labourCents: labour * 100,
      materialCents: 8000,
      time: { 1: "old" },
      materials: { 1: "old" },
    },
  },
};
assert.equal(quality(old, r, [old]).hold, true);
assert.equal(
  projectHistory(old, r, invoices, []).find((m) => m.label === "Undated")?.cost,
  Math.round(r.cost * 100),
);
const row = (
  id: number,
  action: string,
  fields: Record<string, string>,
  pending = false,
) => ({ id, area: "Finance", action, fields, pending }) as Entry;
const entries = [
  row(1, "Move cost", { Project: "7", Target: "8", Amount: "10.25" }),
  row(2, "Move revenue", { Project: "8", Target: "7", Amount: "32.01" }, true),
  row(3, "Overhead", { Project: "7", Amount: "25" }),
];
const base = statement(p, r, false, entries);
assert.equal(base.revenue, 57000);
assert.equal(base.overhead, 2500);
assert.equal(base.costTransfer, -1025);
assert.equal(base.contract, 100000);
assert.equal(base.remaining, 20000);
const approved = statement(p, r, false, [
  ...entries,
  row(4, "Approve change", { RequestID: "2" }),
  row(5, "Reverse", { EntryID: "1" }),
]);
assert.equal(approved.revenue, 60201);
assert.equal(approved.costTransfer, 0);
assert.equal(approved.gross, 60201 - Math.round(r.cost * 100));
assert.equal(statement(p, r, true).gross, null);
materials[0].unitCost = null;
assert.equal(quality(p, r, [p]).hold, true);
console.log(
  "Verified monthly costs, credits, imports, shared work, budget, approvals and reversals",
);

const billedOnly = {
  ...r,
  lines: [{ ...r.lines[0], revenue: 100, labour: 0, materials: 0 }],
};
assert.deepEqual(quality(p, billedOnly, [p]).noCost, [w.id]);
assert.equal(checkedRollup(p, billedOnly, [p]).profit, null);
assert.equal(checkedRollup(p, { ...r, jobs: [], lines: [] }, [p]).profit, null);
