import type { MaterialEntry } from "./types";
export type DraftLine = { item: string; quantity: string; price: string };
export const emptyLine = (): DraftLine => ({
  item: "",
  quantity: "1",
  price: "",
});
export function pastedLines(text: string): DraftLine[] {
  const rows = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((row) => row.trim())
    .map((row) => {
      // Accept an explicit quantity prefix in a supplier email. Preserve part numbers.
      const line = !row.includes("\t") && row.trim().match(/^(\d+(?:\.\d+)?)\s+[x×]\s+(.+?)(?:\s+@\s+\$?([\d,.]+))?$/i);
      return line ? [line[2],line[1],line[3]||""] : row.split("\t").map((x) => x.trim());
    });
  if (
    /^(item|part|description)$/i.test(rows[0]?.[0]) &&
    /^(qty|quantity)$/i.test(rows[0]?.[1])
  )
    rows.shift();
  if (!rows.length || rows.some((row) => row.length > 3))
    throw Error("Paste up to three columns: item, quantity and unit cost.");
  return rows.map(([item, q, p]) => ({
    item,
    quantity: q || "1",
    price: (p || "")
      .replace(/^\$\s*/, "")
      .replace(/^(\d{1,3}(?:,\d{3})+)(\.\d+)?$/, (v) => v.replace(/,/g, "")),
  }));
}
export function parseLine(l: DraftLine) {
  const qty = Number(l.quantity),
    unitCost = l.price.trim() === "" ? null : Number(l.price);
  if (
    !l.item.trim() ||
    l.item.length > 240 ||
    !/^\d+(?:\.\d+)?$/.test(l.quantity) ||
    qty > 1e6 ||
    (unitCost != null &&
      (!/^\d+(?:\.\d{1,2})?$/.test(l.price) || unitCost > 1e6))
  )
    return null;
  return { item: l.item.trim(), qty, unitCost };
}
export function supplierText(ref: string, lines: MaterialEntry[]) {
  return [
    "Purchase order #" + ref,
    "",
    ...lines.map(
      (m) =>
        (m.qty > 0 ? m.qty + " × " : "Confirm quantity · ") +
        m.item +
        (m.unitCost
          ? " · CAD " + m.unitCost.toFixed(2) + " each"
          : " · confirm price"),
    ),
    "",
    "Please confirm availability, pricing and delivery date. Reference PO #" +
      ref +
      " on delivery slips and invoices.",
  ].join("\n");
}

export function spreadsheetText(lines: MaterialEntry[]) {
  return [
    "Item\tQty\tUnit cost",
    ...lines.map((m) => {
      const item = m.item
        .replace(/[\r\n\t]/g, " ")
        .trim()
        .replace(/^[=+@-]/, "'$&");
      return [item, m.qty, m.unitCost ?? ""].join("\t");
    }),
  ].join("\n");
}
