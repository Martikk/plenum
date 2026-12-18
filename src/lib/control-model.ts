// Monetary inputs and output use integer cents.
type Result = {
  id: number;
  name: string;
  net: number | null;
  cost: number;
  revenue: number;
  remaining: number;
  expected: number;
  overhead: number;
};
export function forecastNet(p: Result, stress: number) {
  if (p.net === null || p.expected <= 0) return null;
  return (
    p.expected -
    p.cost -
    p.overhead -
    Math.round((p.remaining * (100 + stress)) / 100)
  );
}
function median(values: number[]) {
  const xs = values.slice().sort((a, b) => a - b);
  return (
    (xs[Math.floor((xs.length - 1) / 2)] + xs[Math.floor(xs.length / 2)]) / 2
  );
}
export function replacementYear(
  installed: number | undefined,
  lives: number[],
) {
  const valid = lives.filter((n) => Number.isFinite(n) && n > 0);
  return installed && valid.length >= 3
    ? installed + Math.round(median(valid))
    : null;
}
// A local nearest-neighbour model. Never use the target itself as a training example.
export function costSignals(projects: Result[]) {
  const eligible = projects.filter(
    (p) => p.net !== null && p.revenue > 0 && p.cost > 0,
  );
  let assessed = 0;
  const warnings = eligible.flatMap((p) => {
    const peers = eligible
      .filter(
        (q) =>
          q.id !== p.id &&
          q.remaining === 0 &&
          q.revenue >= p.revenue / 2 &&
          q.revenue <= p.revenue * 2,
      )
      .sort(
        (a, b) =>
          Math.abs(a.revenue - p.revenue) - Math.abs(b.revenue - p.revenue) ||
          a.id - b.id,
      )
      .slice(0, 15);
    if (peers.length < 5) return [];
    assessed++;
    const ratios = peers.map((q) => q.cost / q.revenue),
      typical = median(ratios);
    const mad = median(ratios.map((x) => Math.abs(x - typical)));
    // Require a material deviation even if historical costs are identical.
    const limit = typical + Math.max(0.15, 3 * 1.4826 * mad);
    if (p.cost / p.revenue <= limit) return [];
    return [
      {
        id: p.id,
        name: p.name,
        actual: p.cost / p.revenue,
        typical,
        limit,
        peers: peers.map((q) => q.name),
      },
    ];
  });
  return { assessed, warnings };
}
