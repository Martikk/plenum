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
  insurance?:string; clearance?:string; agreement?:string;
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
  const payment = sum("Payment"),
    held = sum("Holdback") - sum("Release"),
    payable = billed - held - payment;
  const warning =
    held < 0
      ? "Excess holdback release"
      : held > Math.max(0, billed)
        ? "Holdback exceeds bills"
        : payable < 0 && billed >= 0
          ? "Overpaid"
          : !award &&
              d.some((x) => x.kind === "Bill" || x.kind === "Approved extra")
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
  return {
    quote,
    committed,
    billed,
    left: committed - billed,
    warning,
    payment,
    held,
    payable,
  };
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
export function settlementError(t: Trade) {
  const { payment, held, billed } = tradeBalance(t);
  if (![payment, held, billed, payment + held].every(Number.isSafeInteger))
    return "Amounts are too large to reconcile accurately.";
  if (held < 0) return "Void the release before removing its holdback.";
  if (payment + held > Math.max(0, billed))
    return "Payments and holdback exceed net bills. Review related entries first.";
  return "";
}
export function docError(rows: Trade[], t: Trade, d: TradeDoc) {
  const after = tradeBalance({ ...t, docs: [...t.docs, d] });
  if (d.kind === "Release" && after.held < 0)
    return "Release exceeds the retained balance.";
  if (d.kind === "Payment" && after.payable < 0)
    return "Payment exceeds the currently payable amount.";
  if (d.kind === "Holdback" && after.held > after.billed - after.payment)
    return "Holdback exceeds unpaid bills.";
  const balanceError = settlementError({ ...t, docs: [...t.docs, d] });
  if (balanceError) return balanceError;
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

export function compareTrade(t: Trade, jobs: import("./types").WorkOrder[]) {
  const actual = sourceTrades(jobs.filter(w=>!w.voided)).filter(
    (x) =>
      !x.quote &&
      (!t.wo || t.wo === x.wo) &&
      key(x.m.vendor || "") === key(t.vendor),
  );
  return t.docs
    .filter(
      (d) => !d.voidReason && ["Award / PO", "Bill", "Credit"].includes(d.kind),
    )
    .map((d) => {
      const matches = actual.filter(
        (x) =>
          key(
            (d.kind === "Award / PO" ? x.m.orderRef : x.m.vendorInvoice) || "",
          ) === key(d.ref),
      );
      const sum = matches.reduce(
        (v, x) => v + Math.round(x.m.qty * (x.m.unitCost || 0) * 100),
        0,
      );
      return {
        id: d.id,
        ref: d.ref,
        count: matches.length,
        difference:
          !matches.length || matches.some((x) => !x.m.unitCost || !x.m.qty)
            ? null
            : sum - (d.kind === "Credit" ? -1 : 1) * d.cents,
      };
    });
}
