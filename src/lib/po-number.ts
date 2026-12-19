import type { MaterialEntry } from "./types";

// Allied gives suppliers the actual material number unless the office grouped
// several lines under another PO. A number is independent of order status.
export function poNumber(m: Pick<MaterialEntry, "id" | "orderRef">) {
  return m.orderRef?.trim() || String(m.id);
}

// Offline devices must not restart at a five-digit imported material number.
// 44 random bits, safe as a JSON integer, with a separate range from imports.
export function nextMaterialNumber(used: Set<number>) {
  let id: number;
  do {
    const [hi, lo] = crypto.getRandomValues(new Uint32Array(2));
    id = 10000000000000 + (hi & 4095) * 4294967296 + lo;
  } while (used.has(id));
  used.add(id);
  return id;
}
