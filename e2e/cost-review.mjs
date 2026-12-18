import assert from "node:assert/strict";
import test from "node:test";
import { projectLinks } from "../src/lib/cost-review.ts";
test("only independent single project matches can prompt a transfer", () => {
  const classify = projectLinks([
    { id: 1, woIds: [10, 11, 12] },
    { id: 2, woIds: [12, 13] },
  ]);
  assert.equal(classify(10, 11), "Same project");
  assert.equal(classify(10, 12), "Unresolved link");
  assert.equal(classify(10, 14), "Unresolved link");
  assert.equal(classify(15, 14), "Unresolved link");
  assert.equal(classify(13, 10), "Transfer");
});
