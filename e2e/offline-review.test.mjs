import { test } from "node:test";
import assert from "node:assert/strict";
import { conflicts, resolve } from "../src/lib/offline-review.ts";
test("separate material, hours and office status edits need no decision", () => {
  const base = { time: [], materials: [], status: "Open" };
  assert.deepEqual(
    conflicts(
      base,
      { ...base, time: [{ id: 1 }] },
      { ...base, status: "Scheduled", materials: [{ id: 3 }] },
    ),
    [],
  );
});
test("same material, deletion versus change and same scalar require a decision", () => {
  const base = {
    notes: "old",
    materials: [
      { id: 4, qty: 1 },
      { id: 6, qty: 1 },
    ],
  };
  const mine = { notes: "field", materials: [{ id: 4, qty: 2 }] };
  const remote = {
    notes: "office",
    materials: [
      { id: 4, qty: 3 },
      { id: 6, qty: 2 },
      { id: 9, qty: 3 },
    ],
  };
  const items = conflicts(base, mine, remote);
  assert.equal(items.length, 3);
  assert.deepEqual(resolve(remote, items, false), {
    notes: "field",
    materials: [
      { id: 9, qty: 3 },
      { id: 4, qty: 2 },
    ],
  });
  assert.equal(resolve(mine, items, true).materials.length, 2);
  assert.equal(resolve(mine, items, true).notes, "office");
});
test("independently added rows with matching IDs never silently overwrite", () => {
  const clashes = conflicts(
    { time: [] },
    { time: [{ id: 1, hours: 3 }] },
    { time: [{ id: 1, hours: 2 }] },
  );
  assert.equal(clashes[0].field, "time");
  assert.equal(clashes[0].id, 1);
});
