export function readBill(raw: string) {
  const get = (regex: RegExp) => regex.exec(raw)?.[1]?.trim() || "";
  return [
    get(/(?:invoice|bill)\s+date\s*[:#]?\s*(\d{4}-\d\d-\d\d)/i),
    get(
      /(?:invoice|bill)[ \t]*(?:no\.?|number|#|:)[ \t]*[:#]?[ \t]*([a-z0-9_-]+)/i,
    ),
    get(/sub[ -]?total[ \t:]*\$?([\d,]+\.\d\d)\b/i).replaceAll(",", ""),
    get(/^(?:vendor|supplier)[ \t]*:[ \t]*(.+)$/im),
    get(
      /(?:purchase order|p\.?o\.?)[ \t]*(?:no\.?|number|#|:)[ \t]*[:#]?[ \t]*([a-z0-9_-]+)/i,
    ),
    /\bCAD\b/i.test(raw) && !/\bUSD\b/i.test(raw) ? "CAD" : "",
  ];
}
