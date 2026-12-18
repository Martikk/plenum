import { test } from "node:test";
import assert from "node:assert/strict";
import { criticalChain } from "../src/lib/planning.ts";

test("parallel paths with equal effort highlight both branches, ignoring idle days", () => {
  const plan = criticalChain([
    { id: 1, start: "2026-04-01", due: "2026-04-02" },
    { id: 2, due: "2026-04-06", afterId: 1 },
    { id: 3, due: "2026-04-03", afterId: 1 },
    { id: 4, due: "2026-04-13" },
  ]);
  assert.equal(plan.days, 3);
  assert.deepEqual(plan.ids, new Set([1, 2, 3]));
});

test("invalid dependencies cannot produce a critical path", () => {
  const first = { id: 1, due: "2026-04-02", afterId: 2 };
  for (const input of [[first], [first, { ...first, id: 2, afterId: 1 }]]) {
    const plan = criticalChain(input);
    assert.equal(plan.ids.size, 0);
    assert.ok(Number.isNaN(plan.days));
  }
});
