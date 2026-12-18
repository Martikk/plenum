import assert from "node:assert/strict";
import { docError, tradeBalance, type Trade } from "../src/lib/trades";
import {
  safeSource,
  pending,
  coverage,
  deliveryChecks,
  type FollowUp,
} from "../src/lib/follow-ups";
import { orderQueue } from "../src/lib/purchasing";
import type { MaterialEntry, Project, WorkOrder } from "../src/lib/types";
const t = {
  vendor: "Example",
  docs: ["Quote", "Award / PO", "Approved extra", "Bill", "Credit", "Bill"].map(
    (kind, i) => ({
      kind,
      id: String(i),
      ref: "A-" + i,
      date: "2026-01-01",
      cents: [9000, 9000, 1000, 7000, 500, 1000][i],
    }),
  ),
} as Trade;
assert.deepEqual(tradeBalance(t), {
  quote: 9000,
  committed: 10000,
  billed: 7500,
  left: 2500,
  warning: "",
});
assert.ok(docError([t], t, { ...t.docs[3], ref: "a3 " }));
t.docs[4].voidReason = "incorrect";
assert.equal(tradeBalance(t).left, 2000);
t.docs[5].cents = 5000;
assert.equal(tradeBalance(t).warning, "Over award");
assert(!safeSource("https://outlook.office.com.bad.example"));
assert(safeSource("https://mail.google.com/mail/u/1"));
const x = {
  category: "As-built drawings",
  status: "Submitted",
  om: true,
  due: "2026-02-03",
  confirmed: true,
  promise: "2026-01-01",
} as FollowUp;
assert(pending({ followUps: [x] } as Project, "2026-01-02")[0].missed);
assert.equal(coverage([x]), 0);
x.status = "Accepted";
assert.equal(coverage([x]), 1);
assert.equal(pending({ followUps: [x] } as Project, "2026-01-02").length, 0);
const m = {
  qty: 1,
  status: "Tech to Order",
  vendorInvoice: "IN-13",
} as MaterialEntry;
assert.equal(orderQueue(m), "verify");
assert.equal(orderQueue({ ...m, qty: -1 }), "returns");
assert.equal(orderQueue({ ...m, vendorInvoice: "" }), "order");
assert.equal(
  deliveryChecks(
    [
      {
        kind: "WO",
        materials: [{ ...m, status: "Ordered-Tech", vendorInvoice: "" }],
      } as WorkOrder,
    ],
    "2026-01-02",
  ).length,
  1,
);
console.log("Control checks passed");
