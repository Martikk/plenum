import assert from "node:assert/strict";
import { restoreCollections } from "../src/lib/bootstrap-delta";
const live = { workOrders: [{ id: 1 }, { id: 2 }, { id: 5, _archived: true }] };
const part = {
  baseRevision: "x",
  patch: { workOrders: { order: [3, 1], reuse: [1] } },
  workOrders: [{ id: 3 }],
};
assert.equal(restoreCollections({ ...part }, live, "y"), false);
assert.equal(restoreCollections({ ...part }, { workOrders: [] }, "x"), false);
assert.equal(
  restoreCollections(
    { ...part },
    { workOrders: [{ id: 1, _archived: true }] },
    "x",
  ),
  false,
);
assert.equal(restoreCollections(part, live, "x"), true);
assert.deepEqual(part, { workOrders: [{ id: 3 }, { id: 1 }] });
console.log(
  "Verified bootstrap version, missing rows, archive, server ordering, deletion and insertion",
);
