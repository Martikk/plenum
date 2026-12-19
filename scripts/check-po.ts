import assert from "node:assert/strict";
import { pastedLines, parseLine, supplierText } from "../src/lib/po-draft";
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
assert.equal(poNumber(m), "73552");
assert.equal(poNumber({ ...m, orderRef: " A1 " }), "A1");
assert.doesNotMatch(supplierText("73552", [m]), /secret|35\.00/);
const used = new Set<number>();
for (let i = 0; i < 1000; i++)
  assert(Number.isSafeInteger(nextMaterialNumber(used)));
assert.equal(used.size, 1000);
console.log(
  "PO numbers, paste validation, prices and supplier-only text passed",
);
