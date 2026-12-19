import type { MaterialEntry } from "./types";

// Only an explicit supplier reference identifies a purchase order.
export function poNumber(m: Pick<MaterialEntry, "id" | "orderRef">) {
  return m.orderRef?.trim() || "";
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
