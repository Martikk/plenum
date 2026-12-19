// Run with tsx --test e2e/margin-alerts.test.cjs
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { marginAlerts } = require("../src/lib/margin-alerts.ts");
const { economics } = require("../src/lib/logic.ts");

test("dashboard keeps the original margin and ignores cancelled, unrelated and non-billable rows", () => {
  const contract = { id: 1, type: "Service", quoteMarkup: 0 };
  const job = { id: 1, contractId: 1, billType: "Billable", kind: "WO", closed: true,
    quotedMaterials: [], quotedTime: [], roles: [], time: [],
    materials: [{ qty: 1, unitCost: 120, sellPrice: 100, type: "Parts" }] };
  const bill = { woId: 1, status: "Paid", lines: [{qty: 1, unitPrice: 100, amount: 100}] };
  const invoices = [bill, {...bill, status: "Cancelled"}, {...bill, woId: 2}];
  const { actual } = economics(job, contract, [], invoices);
  assert.ok(actual.sell > 0 && actual.margin < 0);
  assert.deepEqual(marginAlerts([job, {...job, id: 2, kind: "QO"},
    {...job, id: 3, billType: "Warranty"}], [contract], [], invoices), [{w: job, actual}]);
});
