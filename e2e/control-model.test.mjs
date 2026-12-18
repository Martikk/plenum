import { test } from "node:test";
import assert from "node:assert/strict";
import {
  costSignals,
  forecastNet,
  replacementYear,
} from "../src/lib/control-model.ts";
const base = {
  id: 5,
  name: "A",
  revenue: 10000,
  cost: 5000,
  expected: 15000,
  remaining: 0,
  net: 4000,
  overhead: 1000,
};
test("forecast varies unfinished costs only and withholds incomplete results", () => {
  assert.equal(forecastNet({ ...base, remaining: 2000 }, 10), 6800);
  assert.equal(forecastNet({ ...base, net: null }, 20), null);
  assert.equal(forecastNet({ ...base, expected: 0 }, 0), null);
});
test("peer model holds out target, requires five comparables and ignores unknown costs", () => {
  const jobs = Array.from({ length: 5 }, (_, id) => ({
    ...base,
    id,
    name: "P" + id,
  }));
  const target = { ...base, cost: 9000 };
  assert.equal(
    costSignals([...jobs.slice(1), target, { ...base, id: 99, net: null }])
      .assessed,
    0,
  );
  const result = costSignals([...jobs, target]);
  assert.equal(result.assessed, 6);
  assert.deepEqual(
    result.warnings.map((x) => x.id),
    [target.id],
  );
  assert.equal(result.warnings[0].typical, 0.5);
  assert.equal(result.warnings[0].peers.includes(target.name), false);
});
test("replacement intervals require three observations and resist outlier ages", () => {
  assert.equal(replacementYear(2010, [10, 11]), null);
  assert.equal(replacementYear(2010, [11, 10, 40]), 2021);
  assert.equal(replacementYear(2010, [10, 11, 12, 40]), 2022);
});
