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

import { relatedDecisions } from "../src/lib/cost-review.ts";
test("a previous decision requires a complete reference in the same project", () => {
  const entry = { id: 1, state: "Closed", text: "Excluded #456. See #9011." };
  const p = { id: 5, woIds: [33], register: [entry] };
  assert.equal(relatedDecisions([p], 33, "#33 / 456 and #2 / 898").length, 1);
  assert.equal(relatedDecisions([p], 33, "Reference to #901").length, 0);
  assert.equal(relatedDecisions([p], 22, "Reference to #456").length, 0);
});

import { reviewKey } from "../src/lib/cost-review.ts";
test("review evidence belongs to the source line and job, never to referenced purchase numbers", () => {
  assert.deepEqual(
    reviewKey(
      "Cost review · WO #71 · Materials · 2026-12-18\nPart #31 · moved to #32\nPart #33 · check",
    ),
    ["71/Materials/31", "71/Materials/33"],
  );
  assert.deepEqual(reviewKey("Cost review · WO #71 · Labour · 2026-12-18"), [
    "71/Labour",
  ]);
  assert.deepEqual(reviewKey("Check WO #71"), []);
});
