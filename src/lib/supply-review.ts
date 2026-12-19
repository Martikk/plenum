import type { Entry } from "./operations";

// PO quantities are stored at two decimal places, including returns.
export function supplyReview(rows: Entry[], today: string) {
  const totals = new Map<
    string,
    { received: number; returned: number; billed: number }
  >();
  for (const r of rows) {
    if (r.area !== "Supply" || !r.fields.PO) continue;
    const x = totals.get(r.fields.PO) ?? {
      received: 0,
      returned: 0,
      billed: 0,
    };
    const q = Math.round(Number(r.fields.Quantity) * 100);
    if (r.action === "Receive") x.received += q;
    if (r.action === "Supplier return") x.returned += q;
    if (r.action === "Match bill") x.billed += q;
    totals.set(r.fields.PO, x);
  }
  return rows
    .filter((r) => r.area === "Supply" && r.action === "Order")
    .map(({ fields: f }) => {
      const { received, returned, billed } = totals.get(f.PO)!;
      const ordered = Math.round(+f.Quantity * 100);
      const net = received - returned;
      const due = Math.max(0, ordered - received);
      const billable = Math.max(0, net - billed);
      const credit = Math.max(0, billed - net);
      const late = !!due && !!f.Expected && f.Expected < today;
      return {
        f,
        received: received / 100,
        returned: returned / 100,
        net: net / 100,
        billed: billed / 100,
        due: due / 100,
        billable: billable / 100,
        credit: credit / 100,
        late,
        status: credit
          ? "Review supplier credit"
          : late
            ? "Late delivery"
            : due && !f.Expected
              ? "Confirm ETA"
              : due
                ? "Awaiting receipt"
                : billable
                  ? "Ready to match"
                  : returned
                    ? "Returned · check credit"
                    : "Matched",
      };
    });
}
