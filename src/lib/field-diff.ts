/** M-694: what changed between two saved states of a record, field by field, in plain words ("City: Burnaby → Vancouver").
 *  Lists and nested objects are summarized (added / removed / edited) rather than dumped. */
const SKIP = new Set(["_v", "history", "createdAt", "updatedAt", "updatedBy", "rateLog", "lat", "lng"]);
const LABEL: Record<string, string> = {
  orgId: "Organization", parentId: "Parent", buildingId: "Building", contractId: "Contract", buildingIds: "Buildings", equipmentIds: "Units",
  po: "PO", gst: "GST", qboName: "QuickBooks name", shortName: "Short name", accountCode: "Account code", serial: "Serial", hp: "HP",
  warrantyUntil: "Warranty until", filtersChangedAt: "Filters changed", filterItems: "Filters", beltItems: "Belts", techIds: "Techs",
  moreAddresses: "Other addresses", personId: "Person", defaultRolePersonIds: "Default people",
};
export const fieldLabel = (k: string) => LABEL[k] ?? (k.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase()).replace(/ ([A-Z])(?=[a-z])/g, (_, c: string) => " " + c.toLowerCase()));
const show = (v: unknown) => (v == null || v === "" ? "—" : typeof v === "boolean" ? (v ? "yes" : "no") : typeof v === "object" ? "…" : String(v).length > 60 ? String(v).slice(0, 60) + "…" : String(v));

export function fieldChanges(before: Record<string, unknown> | undefined, after: Record<string, unknown> | undefined): string[] {
  if (!before || !after) return [];
  const out: string[] = [];
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (SKIP.has(k)) continue;
    const a = before[k], b = after[k];
    if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;
    if ((a == null || a === "") && (b == null || b === "")) continue;
    if (Array.isArray(a) || Array.isArray(b)) {
      const x = (a as unknown[] | undefined) ?? [], y = (b as unknown[] | undefined) ?? [];
      if (x.every((v) => typeof v !== "object") && y.every((v) => typeof v !== "object")) {
        const add = y.filter((v) => !x.includes(v)), rem = x.filter((v) => !y.includes(v));
        out.push(`${fieldLabel(k)}: ${[add.length ? `added ${add.map(show).join(", ")}` : "", rem.length ? `removed ${rem.map(show).join(", ")}` : ""].filter(Boolean).join("; ") || "reordered"}`);
      } else out.push(`${fieldLabel(k)}: ${y.length > x.length ? `${y.length - x.length} added` : y.length < x.length ? `${x.length - y.length} removed` : "edited"}`);
      continue;
    }
    if (typeof a === "object" || typeof b === "object") { out.push(`${fieldLabel(k)}: edited`); continue; }
    out.push(`${fieldLabel(k)}: ${show(a)} → ${show(b)}`);
  }
  return out;
}
