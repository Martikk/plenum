import { materialStage } from "./logic";
import type { MaterialEntry } from "./types";

export function orderQueue(m: MaterialEntry) {
  if (m.status === "On hold") return "verify";
  if (materialStage(m) !== "to-order") return null;
  if (m.qty < 0) return "returns";
  if (m.qty > 0 && (m.vendorInvoice?.trim() || m.received || m.paidByCard || m.reconciledAt)) return "verify";
  return m.qty > 0 ? "order" : "quantity";
}
