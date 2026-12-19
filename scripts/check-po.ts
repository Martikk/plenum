import assert from "node:assert/strict";
import {
  spreadsheetText,
  pastedLines,
  parseLine,
  supplierText,
} from "../src/lib/po-draft";
import { poNumber, nextMaterialNumber } from "../src/lib/po-number";
import type { MaterialEntry } from "../src/lib/types";
const rows = pastedLines("Item\tQty\tCost\r\nValve\t2\t$1,200.50\nPipe\t0\t");
assert.deepEqual(rows.map(parseLine), [
  { item: "Valve", qty: 2, unitCost: 1200.5 },
  { item: "Pipe", qty: 0, unitCost: null },
]);
assert.throws(() => pastedLines("Valve\t2\t3\t4"));
for (const v of ["-1", "NaN", "Infinity", "1,5"])
  assert.equal(parseLine({ ...rows[0], price: v }), null);
const m: MaterialEntry = {
  id: 73552,
  type: "Parts",
  item: "Valve",
  unitCost: 20,
  sellPrice: 35,
  qty: 1,
  note: "secret",
};
assert.equal(poNumber(m), "");
assert.equal(poNumber({ ...m, orderRef: " A1 " }), "A1");
assert.doesNotMatch(supplierText("73552", [m]), /secret|35\.00/);
const used = new Set<number>();
for (let i = 0; i < 1000; i++)
  assert(Number.isSafeInteger(nextMaterialNumber(used)));
assert.equal(used.size, 1000);
console.log(
  "PO numbers, paste validation, prices and supplier-only text passed",
);
import { pricingDue } from "../src/lib/pricing-due";
import { ymd } from "../src/lib/logic";
assert.equal(ymd(pricingDue(new Date(2026, 11, 18), 2, [])), "2026-12-22");
assert.equal(ymd(pricingDue(new Date(2026, 11, 24), 1, [])), "2026-12-28");
assert.deepEqual(
  pastedLines(
    spreadsheetText([{ ...m, item: "Valve", qty: 2, unitCost: null }]),
  ),
  [{ item: "Valve", quantity: "2", price: "" }],
);
assert.equal(
  spreadsheetText([{ ...m, item: " =x\t\n", qty: 2, unitCost: 0 }]).split(
    "\n",
  )[1],
  "'=x\t2\t0",
);

import { orderQueue } from "../src/lib/purchasing";
import { materialStage, needsBill } from "../src/lib/logic";
const held = { ...m, status: "On hold" as const, qty: 1 };
assert.equal(orderQueue(held), "verify");
assert.equal(materialStage(held), "untracked");
assert.equal(needsBill(held), false);
assert.equal(orderQueue({...held,status:"Tech to Order",vendorInvoice:"previous"}),"verify");

for (const status of [undefined, "Office Received", "Tech to Order", "Ordered-Tech"] as const) {
  assert.equal(orderQueue({ ...held, qty: -1, status, vendorInvoice: "original" }), "returns");
}
assert.equal(orderQueue({ ...held, qty: -1 }), "verify");
assert.equal(orderQueue({ ...held, qty: 0, status: "Tech to Order" }), "quantity");

import { money2 } from "../src/lib/logic";
assert.equal(money2(382.8), "$382.80");
assert.equal(money2(382.8 * -1), "-$382.80");
assert.deepEqual(pastedLines("2 x Valve @ $12").map(parseLine),[{item:"Valve",qty:2,unitCost:12}]);
