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

// Deliberately teach two distinct scopes, then reverse the relationship.
const query = {
  ...target,
  id: 999,
  kind: "WO",
  customerRequest: "circulator pump industrial",
  roles: [role],
  buildingId: 5,
  contractId: 1,
};
const examples = Array.from({ length: 40 }, (_, i) => ({
  ...query,
  id: 100 + i,
  createdAt: new Date(Date.UTC(2025, 0, 1 + i)).toISOString(),
  closed: true,
  billType: "Billable",
  customerRequest: "circulator pump " + (i % 2 ? "industrial" : "domestic"),
  roles: [{ ...role, personId: i % 2 ? 3 : 2, status: "Complete" }],
  time: [{ hours: i % 2 ? 8 : 2 }],
}));
const ledger = {
  workOrders: examples,
  contracts: [{ id: 1 }],
  people: [],
  invoices: examples.map((w, i) => ({
    woId: w.id,
    status: "Paid",
    lines: [{ amount: i % 2 ? 800 : 200 }],
  })),
};
const trained = estimate(query, ledger);
assert.equal(trained.priceModel.count, 40);
assert.equal(trained.priceModel.heldOut, 8);
assert.ok(trained.price > 650 && trained.hours > 6.5);
const changed = estimate(query, {
  ...ledger,
  invoices: ledger.invoices.map((i) => ({
    ...i,
    lines: [{ amount: 1000 - i.lines[0].amount }],
  })),
});
assert.ok(changed.price < 300);
const constant = estimate(query, {
  ...ledger,
  invoices: ledger.invoices.map((i) => ({ ...i, lines: [{ amount: 320 }] })),
});
assert.equal(constant.priceModel, null);
assert.equal(constant.price, 320);
const future = estimate({ ...query, createdAt: "2025-01-10" }, ledger);
assert.equal(future.priceModel, null);
const pick = (jobs, crew = staff) =>
  candidates(
    role,
    crew,
    [query, ...jobs],
    [],
    [],
    day,
    2,
    new Date("2029-01-01"),
  );
assert.equal(pick(examples)[0].p.id, 3);
assert.equal(pick(examples)[0].experience, 40);
assert.equal(pick(examples.slice(0, 10))[0].p.id, 2);
assert.equal(
  pick(
    examples,
    staff.map((p) => (p.id === 3 ? { ...p, skills: [] } : p)),
  )[0].p.id,
  2,
);
assert.equal(
  pick([
    ...examples,
    {
      id: 500,
      kind: "WO",
      roles: [{ personId: 3, start: day + "T08:00", end: day + "T16:00" }],
    },
  ])[0].p.id,
  2,
);
console.log(
  "Synthetic temporal holdout",
  trained.priceModel,
  trained.hoursModel,
);
const directory=[
 {id:91,name:"Accounting Office",group:"Journeyman",skills:["pump"]},
 {id:92,name:"Office user",group:"Journeyman"},
 {id:93,name:"Field trainee",group:"Apprentice"},
 {id:94,name:"Field tech",group:"Journeyman",skills:["pump"]}
];
assert.deepEqual(candidates({},directory,[],[],[],day,1,new Date(0)).map(x=>x.p.id).sort(),[93,94]);
