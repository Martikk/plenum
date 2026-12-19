// Models are fitted per request from the current workspace. Never pool tenants.
type Sample = {
  features: string[];
  date: string;
  id: number;
  price: number;
  hours: number;
};
const median = (ys: number[]) => {
  const sorted = ys.slice().sort((a, b) => a - b),
    i = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[i] : (sorted[i - 1] + sorted[i]) / 2;
};
// Coordinate descent for ridge regression on log targets with a free intercept.
function fit(rows: Sample[], label: "price" | "hours") {
  const index = new Map<string, number[]>();
  rows.forEach((r, i) =>
    r.features.forEach((k) => {
      const list = index.get(k) ?? [];
      list.push(i);
      index.set(k, list);
    }),
  );
  const columns = [...index]
    .filter(([, ids]) => ids.length >= 3 && ids.length < rows.length)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 96);
  const residual = rows.map((r) => Math.log(r[label])),
    weights = new Map<string, number>();
  let intercept = 0;
  for (let pass = 0; pass < 32; pass++) {
    const shift = residual.reduce((a, b) => a + b, 0) / rows.length;
    intercept += shift;
    for (let i = 0; i < rows.length; i++) residual[i] -= shift;
    for (const [key, ids] of columns) {
      const prev = weights.get(key) ?? 0;
      const next =
        (ids.reduce((n, i) => n + residual[i], 0) + prev * ids.length) /
        (ids.length + 3);
      for (const i of ids) residual[i] += prev - next;
      weights.set(key, next);
    }
  }
  const values = rows.map((r) => r[label]);
  return (features: string[]) =>
    Math.max(
      Math.min(...values),
      Math.min(
        Math.max(...values),
        Math.exp(
          features.reduce((n, k) => n + (weights.get(k) ?? 0), intercept),
        ),
      ),
    );
}
export type ModelCheck = {
  reason: "samples" | "dates" | "accuracy" | "passed";
  count: number;
  training?: number;
  heldOut?: number;
  error?: number;
  baseline?: number;
};
export function predict(
  history: Sample[],
  features: string[],
  label: "price" | "hours",
  report?: (check: ModelCheck) => void,
) {
  const rows = history
    .filter((r) => Number.isFinite(r[label]) && r[label] > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id)
    .slice(-300);
  if (rows.length < 24) {
    report?.({ reason: "samples", count: rows.length });
    return null;
  }
  const cut = rows[Math.floor(rows.length * 0.8)].date,
    train = rows.filter((r) => r.date < cut),
    test = rows.slice(train.length);
  const split = { count: rows.length, training: train.length, heldOut: test.length };
  if (train.length < 18 || test.length < 5) {
    report?.({ ...split, reason: "dates" });
    return null;
  }
  const model = fit(train, label),
    base = median(train.map((r) => r[label]));
  const mae = (fn: (x: string[]) => number) =>
    test.reduce((n, r) => n + Math.abs(fn(r.features) - r[label]), 0) /
    test.length;
  const error = mae(model),
    baseline = mae(() => base);
  const pass = error < baseline * 0.95;
  report?.({ ...split, error, baseline, reason: pass ? "passed" : "accuracy" });
  if (!pass) return null;
  const value = fit(rows, label)(features);
  const residuals = test
    .map((r) => Math.abs(model(r.features) - r[label]))
    .sort((a, b) => a - b);
  const spread = residuals[Math.ceil(residuals.length * 0.8) - 1];
  return {
    value: Math.round(value * 100) / 100,
    count: rows.length,
    heldOut: test.length,
    low: Math.max(0, value - spread),
    high: value + spread,
    error,
    baseline,
  };
}
