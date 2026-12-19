import { materialStage } from "./logic";
import type { MaterialEntry } from "./types";

export function orderQueue(m: MaterialEntry) {
  if (m.status === "On hold") return "verify";
  if (m.qty < 0) return "returns";
  if (materialStage(m) !== "to-order") return null;
  if (m.qty > 0 && (m.vendorInvoice?.trim() || m.received || m.paidByCard || m.reconciledAt)) return "verify";
  return m.qty > 0 ? "order" : "quantity";
}

// A negative or undetermined quantity cannot be an expected site delivery.
export function siteMaterialGroup(m: MaterialEntry) {
  if (m.type === "Subtrade") return null;
  if (m.qty < 0) return "Returns";
  if (materialStage(m) === "received" || m.received) return null;
  if (m.qty === 0) return "Check quantity";
  if (materialStage(m) === "pickup") return "Pickup";
  if (materialStage(m) === "ordered") return "On order";
  if (orderQueue(m) === "verify") return "Verify before ordering";
  return orderQueue(m) === "order" ? "To order" : null;
}
