// Offline review. No network calls and no inferred prices for entries outside the imported ledger.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { projectRollup } from "../src/lib/logic";
import { quality } from "../src/lib/project-insight";
import { toCSV } from "../src/lib/csv";
import type {
  Project,
  WorkOrder,
  Invoice,
  Person,
  Contract,
} from "../src/lib/types";
const [file, out] = process.argv.slice(2);
const records: { kind: string; id: number; data: unknown }[] = JSON.parse(
  gunzipSync(readFileSync(file)).toString(),
);
if (new Set(records.map((r) => r.kind + ":" + r.id)).size !== records.length)
  throw Error("Duplicate entity key");
function all<T>(kind: string) {
  return records.filter((r) => r.kind === kind).map((r) => r.data as T);
}
const projects = all<Project>("project");
const ctx = {
  workOrders: all<WorkOrder>("wo").filter((w) => !w.voided),
  contracts: all<Contract>("contract"),
  people: all<Person>("person"),
  invoices: all<Invoice>("invoice"),
};
const rows = projects.map((p) => {
  const r = projectRollup(p, ctx),
    q = quality(p, r, projects);
  const outside = r.jobs.filter(
    (w) =>
      !p.importedCosts?.[w.id] ||
      w.time.some((t) => !Object.hasOwn(p.importedCosts![w.id].time, t.id)) ||
      w.materials.some(
        (m) => !Object.hasOwn(p.importedCosts![w.id].materials, m.id),
      ),
  );
  const missing = r.jobs.flatMap((w) =>
    w.materials
      .filter((m) => m.qty !== 0 && !m.unitCost)
      .map((m) => w.id + "/" + m.id),
  );
  const problems = [
    r.incomplete && "Incomplete or changed",
    q.shared.length && "Shared work",
    q.empty && "No work orders",
    outside.length && "Outside imported ledger",
    q.hours && "Unpriced hours",
    (q.items || missing.length) && "Unpriced materials",
    q.noCost.length && "Billed without cost",
  ]
    .filter(Boolean)
    .join(" / ");
  const ok = !outside.length && !r.incomplete && !q.empty && !q.shared.length;
  return [
    p.id,
    /^\s*[=+@-]/.test(p.name) ? "'" + p.name : p.name,
    p.status,
    r.jobs.length,
    !q.empty && !r.incomplete && !q.shared.length
      ? r.invoiced.toFixed(2)
      : null,
    !q.empty && !q.shared.length && r.jobs.every((w) => p.importedCosts?.[w.id])
      ? (
          r.jobs.reduce(
            (sum, w) =>
              sum +
              p.importedCosts![w.id].labourCents +
              p.importedCosts![w.id].materialCents,
            0,
          ) / 100
        ).toFixed(2)
      : null,
    ok && !problems && !q.hold ? r.profit?.toFixed(2) : null,
    problems || "Review complete for imported totals only",
    q.hours,
    q.items,
    missing.join(" "),
    outside
      .flatMap((w) =>
        w.materials
          .filter(
            (m) =>
              !Object.hasOwn(p.importedCosts?.[w.id]?.materials || {}, m.id),
          )
          .map((m) => w.id + "/" + m.id),
      )
      .join(" "),
    r.jobs.flatMap((w) => w.materials.filter((m) => m.type === "Subtrade"))
      .length,
    "https://allied.drevark.com/projects?id=" + p.id + "&view=Checks",
  ];
});
writeFileSync(
  out,
  toCSV(
    [
      "Project",
      "Name",
      "Status",
      "Work orders",
      "Issued CAD",
      "Imported direct cost CAD",
      "Gross before postings CAD",
      "Review",
      "Imported hours without cost",
      "Material exceptions",
      "WO/material to check",
      "WO/material outside original ledger",
      "Actual subtrade lines",
      "Open",
    ],
    rows,
  ),
  { flag: "wx", mode: 0o600 },
);
console.log(
  records.length,
  rows.length,
  rows.filter((x) => x[6] != null).length,
  rows.find((r) => r[0] === 27)?.slice(3, 10),
);
