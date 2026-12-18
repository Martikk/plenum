const assert = require("node:assert/strict");
const ts = require("typescript");
require.extensions[".ts"] = (m, path) =>
  m._compile(
    ts.transpileModule(require("node:fs").readFileSync(path, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    path,
  );
const { projectRollup } = require("../src/lib/logic.ts");
const m = { type: "Parts", qty: 1, unitCost: 100, pstExempt: true };
const w = {
  id: 1,
  kind: "WO",
  closed: true,
  contractId: 1,
  time: [],
  materials: [
    m,
    { ...m, status: "Ordered-Tech" },
    { ...m, status: "Office to Order" },
  ],
  quotedMaterials: [],
  quotedTime: [],
  roles: [],
};
const ctx = {
  contracts: [{ id: 1, rates: {}, materialMarkup: 0 }],
  people: [],
  workOrders: [w],
  invoices: [
    ["Paid", 300],
    ["Sent", 120],
    ["Sent", -20],
    ["Draft", 500],
    ["Cancelled", 900],
  ].map(([status, amount]) => ({ woId: 1, status, lines: [{ amount }] })),
};
const total = () => projectRollup({ woIds: [1], milestones: [] }, ctx);
assert.equal(total().profit, 300);
assert.equal(total().collected, 300);
assert.equal(total().outstanding, 100);
assert.equal(total().planned, 100);
w.materials[1].status = "Tech Received";
assert.equal(total().profit, 200);
w.materials[1].unitCost = null;
assert.equal(total().profit, null);
console.log("Profit checks passed");

// Historical totals must survive today's different labour rates and stale PO statuses.
const { materialCostKey,timeCostKey } = require("../src/lib/logic.ts");
w.materials = [{ ...m,id:11,status:"Office to Order" }];
w.time = [{id:12,personId:5,type:"Regular",hours:2}];
const ledger = {labourCents:8000,materialCents:10000,
  time:{12:timeCostKey(w.time[0])},materials:{11:materialCostKey(w.materials[0])}};
const historical = () => projectRollup({woIds:[1],milestones:[],importedCosts:{1:ledger}},ctx);
assert.equal(historical().profit,220);
assert.equal(historical().hours,2);
assert.equal(historical().planned,0);
w.materials.push({...m,id:13});
assert.equal(historical().profit,120);
w.time[0].hours=3;
assert.equal(historical().profit,null);
w.time[0].hours=2;
w.materials.shift();
assert.equal(historical().profit,null);
console.log("Imported cost checks passed");
