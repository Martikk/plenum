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
const { candidates, estimate } = require("../src/lib/advice.ts");
const { readBill } = require("../src/lib/bill.ts");
const staff = ["A", "B", "C"].map((name, i) => ({
  id: i + 1,
  name,
  skills: i ? ["pump"] : [],
}));
const role = { skills: ["pump"], skillRequired: true };
const day = "2030-01-07";
const rank = candidates(
  role,
  staff,
  [
    {
      kind: "WO",
      roles: [{ personId: 2, start: day + "T08:00", end: day + "T11:00" }],
    },
  ],
  [],
  [{ allocations: [{ resource: "staff:3", start: day, end: day, hours: 8 }] }],
  day,
  2,
  new Date(0),
);
assert.deepEqual(
  rank.map((x) => [x.p.id, x.time, x.day]),
  [
    [2, "11:00", day],
    [3, "08:00", "2030-01-08"],
  ],
);
const target = {
  id: 10,
  customerRequest: "circulator pump leak",
  equipmentIds: [],
  createdAt: "2030-01-01",
};
const data = {
  workOrders: [1, 2, 3].map((id) => ({
    ...target,
    id,
    kind: "WO",
    closed: true,
    billType: "Billable",
    contractId: 1,
    time: [{ hours: id }],
  })),
  contracts: [{ id: 1 }],
  invoices: [100, 220, 9000].map((amount, i) => ({
    woId: i + 1,
    status: "Paid",
    lines: [{ amount }],
  })),
};
assert.equal(estimate(target, data).price, 220);
assert.equal(estimate(target, data).hours, 2);
data.workOrders[1].voided = true;
assert.equal(estimate(target, data).price, null);
assert.deepEqual(
  readBill(
    "Vendor: ABC\nInvoice # B-34\nPO: PO-9\nInvoice date: 2026-01-01\nSubtotal $1,300.00 CAD",
  ),
  ["2026-01-01", "B-34", "1300.00", "ABC", "PO-9", "CAD"],
);
console.log("Ranking, median, insufficient history and bill extraction passed");
