export type TradeDoc = {
  id: string;
  kind: string;
  ref: string;
  cents: number;
  date: string;
  file?: number;
  name?: string;
  voidReason?: string;
};
export type Trade = {
  id: string;
  vendor: string;
  scope: string;
  owner: number;
  next: string;
  due: string;
  docs: TradeDoc[];
  wo?: number;
};
export const key = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "");
export function tradeBalance(t: Trade) {
  const d = t.docs.filter((x) => !x.voidReason);
  const sum = (kind: string) =>
    d.filter((x) => x.kind === kind).reduce((a, b) => a + b.cents, 0);
  const quote = d
    .filter((x) => x.kind === "Quote")
    .sort((a, b) => a.date.localeCompare(b.date))
    .at(-1)?.cents;
  const award = sum("Award / PO"),
    committed = award + sum("Approved extra"),
    billed = sum("Bill") - sum("Credit");
  const warning =
    !award && d.some((x) => x.kind === "Bill" || x.kind === "Approved extra")
      ? "No award"
      : billed > committed
        ? "Over award"
        : billed < 0
          ? "Check credit"
          : !award
            ? "Awaiting award"
            : quote == null
              ? "Missing quote"
              : award !== quote
                ? "Quote differs from award"
                : "";
  return { quote, committed, billed, left: committed - billed, warning };
}
export function tradeTotals(rows: Trade[]) {
  const totals = { committed: 0, billed: 0, flags: 0 };
  for (const t of rows) {
    const b = tradeBalance(t);
    totals.committed += b.committed;
    totals.billed += b.billed;
    if (b.warning) totals.flags++;
  }
  return {
    ...totals,
    committed: totals.committed / 100,
    billed: totals.billed / 100,
  };
}
export function docError(rows: Trade[], t: Trade, d: TradeDoc) {
  if (!key(d.ref) || !Number.isSafeInteger(d.cents) || d.cents <= 0)
    return "Use a reference and a positive amount.";
  if (
    d.kind === "Award / PO" &&
    t.docs.some((x) => !x.voidReason && x.kind === d.kind)
  )
    return "Award already recorded. Use an approved extra or void the old award.";
  if (
    rows.some(
      (r) =>
        key(r.vendor) === key(t.vendor) &&
        r.docs.some(
          (x) =>
            !x.voidReason && x.kind === d.kind && key(x.ref) === key(d.ref),
        ),
    )
  )
    return "This vendor reference is already recorded in this project.";
  return "";
}

export function sourceTrades(jobs: import("./types").WorkOrder[]) {
  return jobs.flatMap((w) => [
    ...w.materials
      .filter((m) => m.type === "Subtrade")
      .map((m) => ({ wo: w.id, m, quote: w.kind === "QO" })),
    ...(w.quotedMaterials || [])
      .filter((m) => m.type === "Subtrade")
      .map((m) => ({ wo: w.id, m, quote: true })),
  ]);
}
