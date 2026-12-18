"use client";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { Sheet, validDay } from "./sheet";

const configs = {
  contract: ["contracts", "poDefault", "poNote"],
  invoice: ["draft invoices", "po", "note"],
  org: ["organizations", "name", "shortName", "phone"],
  building: ["buildings", "name", "address", "city"],
  equipment: [
    "equipment",
    "location",
    "manufacturer",
    "model",
    "serial",
    "areaServed",
  ],
  contact: ["contacts", "title", "phone"],
  issue: ["issues", "title", "due"],
  profile: ["maintenance profiles", "name", "hours"],
} as const;
export function RecordSheet({
  kind,
  records,
}: {
  kind: keyof typeof configs;
  records: { id: number }[];
}) {
  const s = useStore(),
    can = useCan();
  if (
    !can(
      kind === "contract"
        ? "contracts.edit"
        : kind === "invoice"
          ? "invoices.edit"
          : kind === "issue"
            ? "issues.manage"
            : "office.records",
    )
  )
    return null;
  const [name, ...keys] = configs[kind];
  const rows = records.map((r) => {
    const item = r as Record<string, unknown>;
    return {
      id: String(r.id),
      label: "#" + r.id + " " + (item.tag || item.name || item.title || ""),
      cells: keys.map((k) => String(item[k] ?? "")),
    };
  });
  return (
    <div className="mb-3">
      <Sheet
        name={"Edit " + name}
        columns={keys.map((k) =>
          (k[0].toUpperCase() + k.slice(1)).replace(/([a-z])([A-Z])/g, "$1 $2"),
        )}
        rows={rows}
        validate={(cells) => {
          for (const [i, k] of keys.entries()) {
            const v = cells[i].trim();
            if (k === "po" && v.length > 60)
              return "PO is limited to 60 characters";
            if (
              v.length > 200 ||
              (!v &&
                (["name", "address", "city"].includes(k) ||
                  (kind === "issue" && k === "title")))
            )
              return "Check " + k;
            if (k === "due" && v && !validDay(v)) return "Use YYYY-MM-DD";
            if (k === "hours" && !(Number(v) > 0 && Number(v) <= 24))
              return "Enter hours above 0 and up to 24";
          }
          return "";
        }}
        save={(updates) => {
          for (const row of updates) {
            const id = Number(row.id);
            const patch = Object.fromEntries(
              keys.map((k, i) => [
                k,
                k === "hours"
                  ? Number(row.cells[i])
                  : row.cells[i].trim() || undefined,
              ]),
            );
            if (kind === "contract") {
              const c = s.contracts.find((x) => x.id === id);
              if (c) s.saveContract({ ...c, ...patch });
            } else if (kind === "invoice") s.updateInvoice(id, patch);
            else if (kind === "profile") s.updateProfile(id, patch);
            else if (kind === "issue") {
              const issue = s.issues.find((x) => x.id === id);
              if (issue) s.saveIssue({ ...issue, ...patch });
            } else s.saveRecord(kind, { id, ...patch });
          }
        }}
      />
    </div>
  );
}
