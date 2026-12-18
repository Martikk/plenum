import { materialStage } from "./logic";
import type { MaterialEntry } from "./types";

export function orderQueue(m: MaterialEntry) {
  if (materialStage(m) !== "to-order") return null;
  if (m.qty < 0) return "returns";
  return m.qty > 0 ? "order" : "quantity";
}
