import assert from "node:assert/strict";
import { projectReview, issuedIFC } from "../src/lib/project-review";
import { compareTrade, type Trade } from "../src/lib/trades";
import type { SiteRecord } from "../src/lib/api";
import type { WorkOrder, Project } from "../src/lib/types";
import { materialCostKey } from "../src/lib/logic";
const wo = {
  id: 41468,
  kind: "WO",
  time: [],
  materials: [
    {
      id: 70139,
      type: "Subtrade",
      vendor: "Test",
      item: "Pump",
      qty: 1,
      unitCost: 0,
      vendorInvoice: "B1",
      sellPrice: 40000,
    },
  ],
} as unknown as WorkOrder;
const p = {
  id: 27,
  woIds: [41468],
  importedCosts: {
    41468: {
      materials: { 70139: materialCostKey(wo.materials[0]) },
      time: {},
      zeroHours: 7,
      zeroItems: 1,
    },
  },
  desk: [
    { kind: "Link", url: "https://example.org/test", state: "IFC", rev: "2" },
    { kind: "Equipment", id: "u", title: "Chiller", eta: "2026-11-01" },
  ],
} as unknown as Project;
const ref = {
  kind: "Reference",
  root: 1,
  subject: "P5 and P6 pumps",
  wo: 41468,
} as SiteRecord;
const drawing = {
  ...ref,
  kind: "Drawing",
  root: 2,
  stage: "Issued",
  subject: "IFC M100",
  ref: "R1",
};
const review = () => projectReview(p, [wo], [p], [ref], "2026-12-19");
const rows = review();
assert.equal(rows.filter((x) => x.area === "Costs").length, 2);
assert(
  rows.some(
    (x) =>
      x.source.includes("Material 70139") &&
      x.source.includes("PO unconfirmed") &&
      !x.source.includes("40000"),
  ),
);
assert(
  rows.some(
    (x) => x.area === "Subtrades" && x.action.includes("Match Bill B1"),
  ),
);
assert(rows.some((x) => x.href.endsWith("source=1")));
assert(rows.some((x) => x.item === "Chiller" && x.priority));
assert.equal(rows.filter((x) => x.area === "Documents").length, 11);
assert(issuedIFC([drawing], 41468));
assert(!issuedIFC([drawing], 12));
assert(
  !issuedIFC([drawing, { ...drawing, root: 3, stage: "Withdrawn" }], 41468),
);
const t = {
  vendor: "Test",
  docs: [{ id: "1", kind: "Bill", ref: "B1", cents: 10000 }],
} as Trade;
assert.equal(compareTrade(t, [wo])[0].difference, null);
wo.materials[0].unitCost = 100;
assert.equal(compareTrade(t, [wo])[0].difference, 0);
assert.equal(
  compareTrade(t, [{ ...wo, voided: true } as unknown as WorkOrder])[0].count,
  0,
);
assert(review().some((x) => x.action.includes("Reconcile original ledger")));
assert.equal(
  projectReview(p, [wo], [p], undefined, "2026-12-19").filter((x) =>
    x.item.endsWith("IFC"),
  ).length,
  0,
);
console.log(
  "Passed cost provenance, vendor references, voids, equipment and IFC/O&M checks",
);
