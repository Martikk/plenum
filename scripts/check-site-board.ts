import assert from "node:assert/strict";
import { command } from "../src/lib/command";
import { sourceTrades } from "../src/lib/trades";
import type { Project, Task, WorkOrder } from "../src/lib/types";

const p = {
  id: 1,
  name: "Site",
  status: "Active",
  woIds: [42],
  milestones: [],
  register: [],
} as unknown as Project;
const task = {
  id: 1,
  text: "Site blocker · Confirm access",
  woId: 42,
  done: false,
  assigneeId: 12,
  due: "2026-12-21",
} as Task;
const queue = (tasks: Task[]) =>
  command(
    [p],
    { workOrders: [], invoices: [], contracts: [], people: [], tasks },
    [],
    "2026-12-19",
  ).filter((a) => a.category === "Site blockers");
const [action] = queue([task]);
assert.equal(action.view, "Tasks");
assert.equal(action.owner, 12);
assert.equal(action.urgent, true);
assert.equal(
  queue([
    { ...task, done: true },
    { ...task, woId: 41 },
    { ...task, text: "Ordinary task" },
  ]).length,
  0,
);
const entry = {
  type: "Subtrade",
  vendor: "Demo",
  item: "Balance",
  qty: 1,
  unitCost: null,
};
const work = {
  id: 42,
  kind: "WO",
  materials: [entry, { ...entry, type: "Parts" }],
  quotedMaterials: [entry],
} as unknown as WorkOrder;
assert.deepEqual(
  sourceTrades([work]).map((l) => l.quote),
  [false, true],
);
console.log("Site blockers and estimate / actual separation passed");
import { siteMaterialGroup } from "../src/lib/purchasing";
const material = {
  id: 1,
  item: "Valve",
  type: "Parts",
  status: "Tech to Order",
  qty: 1,
  unitCost: null,
} as const;
assert.equal(siteMaterialGroup({ ...material, qty: -1 }), "Returns");
assert.equal(siteMaterialGroup({ ...material, qty: 0 }), "Check quantity");
assert.equal(siteMaterialGroup(material), "To order");
assert.equal(siteMaterialGroup({ ...material, received: "2026-12-01" }), null);
assert.equal(
  siteMaterialGroup({ ...material, status: "Ordered-Office" }),
  "On order",
);
assert.equal(
  siteMaterialGroup({ ...material, vendorInvoice: "A1" }),
  "Verify before ordering",
);
