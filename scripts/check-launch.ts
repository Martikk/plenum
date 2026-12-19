import assert from "node:assert/strict";
import { coverage, constraints, renewalGap } from "../src/lib/launch-controls";
import { supplyReview } from "../src/lib/supply-review";
import { projectReview } from "../src/lib/project-review";
import { type Entry } from "../src/lib/operations";
import type { Project, WorkOrder } from "../src/lib/types";
const entry = (action: string, Quantity: string, PO = "PO1") =>
  ({
    id: 1,
    by: "Test",
    at: "2026-01-01",
    area: "Supply",
    action,
    fields: { PO, Quantity, Expected: "2026-01-01" },
  }) as Entry;
const lines = [
  entry("Order", "5"),
  entry("Receive", "3"),
  entry("Supplier return", "1"),
  entry("Match bill", "1"),
  entry("Receive", "1", "other"),
];
const check = (items: Entry[]) => supplyReview(items, "2026-02-01")[0];
assert.deepEqual(
  [
    check(lines).net,
    check(lines).billable,
    check(lines).due,
    check(lines).late,
  ],
  [2, 1, 2, true],
);
assert.equal(check([...lines, entry("Match bill", "2")]).credit, 1);
assert.equal(
  check([
    entry("Order", "0.3"),
    entry("Receive", "0.1"),
    entry("Receive", "0.2"),
    entry("Match bill", "0.3"),
  ]).status,
  "Matched",
);
const p = {
  id: 2,
  name: "Project",
  woIds: [1, 9],
  importedCosts: { 1: { time: { 4: "" } } },
} as unknown as Project;
const w = {
  kind: "WO",
  id: 1,
  materials: [],
  time: ["2026-01-01", "2026-01-04", undefined, "2026-01-01"].map(
    (date, i) => ({ id: i + 1, date, hours: i + 1, personId: 5 }),
  ),
} as unknown as WorkOrder;
const rate = {
  id: 2,
  by: "Test",
  at: "2026-01-01",
  area: "Time",
  action: "Set rate",
  fields: { Date: "2026-01-03", Employee: "5", Cost: "30" },
} as Entry;
assert.deepEqual(coverage([p], [w], [rate])[0], {
  id: 2,
  name: "Project",
  unrated: 1,
  covered: 2,
  undated: 3,
  imported: 4,
  missing: 1,
});
assert.equal(coverage([p], [w], [{ ...rate, pending: true }])[0].covered, 0);
assert.equal(renewalGap([w], [], [p]), "Review imported ledger");
assert.equal(renewalGap([w], [], []), "Unknown employee");
assert.equal(
  constraints(
    [
      { id: 1, text: "Supply", due: "2026-01-04", ownerId: 1 },
      {
        id: 2,
        text: "Install",
        afterId: 1,
        start: "2026-01-03",
        due: "2026-01-06",
      },
    ],
    "2026-01-04",
  )[0].issues.includes("Overlaps"),
  true,
);
const sample = {
  id: 9,
  woIds: [],
  desk: [
    {
      kind: "Equipment",
      title: "Pump",
      state: "Planned",
      required: "2026-01-06",
      lead: "5",
    },
  ],
  trades: [{ vendor: "A", scope: "Test", docs: [], insurance: "2026-01-01" }],
} as unknown as Project;
const report = projectReview(sample, [], [], [], "2026-01-05");
assert(
  report.some((r) => r.priority && r.action.includes("release by 2026-01-01")),
);
assert(report.some((r) => r.priority && r.action.includes("expired")));
console.log(
  "Passed returns, credits, partial receipt, rate coverage, renewal, schedule, lead time and expiry tests",
);
