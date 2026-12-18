import type { Project, WorkOrder } from "./types";
import { materialStage } from "./logic";
export const controls = [
  "Change authorization",
  "Selection / submittal",
  "Order & delivery",
  "Access / shutdown",
  "Inspection / deficiency",
  "Progress draw",
  "Supplier invoice / credit",
  "Holdback release",
  "Other",
];
export const sections = [
  "Asset list & serial numbers",
  "Approved shop drawings",
  "As-built drawings",
  "Operation & maintenance manuals",
  "Startup & commissioning",
  "Testing & balancing",
  "Permits & inspection records",
  "Warranties & contacts",
  "Service intervals & spare parts",
  "Owner training & sign-off",
];
export const phases = [
  "Waiting",
  "Internal review",
  "On hold",
  "Submitted",
  "Revise",
  "Accepted",
  "Not applicable",
];
export type FollowUp = {
  id: string;
  om: boolean;
  category: string;
  subject: string;
  party: string;
  ref: string;
  owner?: number;
  due: string;
  promise: string;
  confirmed: boolean;
  status: string;
  wo?: number;
  source?: string;
  history: { date: string; note: string; status: string; ref: string }[];
};
export const complete = (x: FollowUp) =>
  x.status === "Accepted" || x.status === "Not applicable";
export function safeSource(s: string) {
  try {
    const u = new URL(s);
    return (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      [
        "outlook.office.com",
        "outlook.office365.com",
        "outlook.live.com",
        "mail.google.com",
      ].includes(u.hostname)
    );
  } catch {
    return false;
  }
}
export function pending(p: Project, today: string) {
  return (p.followUps || [])
    .filter((x) => !complete(x))
    .map((x) => ({
      x,
      late: x.due < today,
      missed: !!x.promise && x.promise < today && x.confirmed,
    }))
    .sort(
      (a, b) =>
        Number(b.late || b.missed) - Number(a.late || a.missed) ||
        a.x.due.localeCompare(b.x.due),
    );
}
export function deliveryChecks(jobs: WorkOrder[], today: string) {
  return jobs
    .filter((w) => w.kind === "WO" && !w.closed)
    .flatMap((w) =>
      w.materials.flatMap((m) => {
        if (
          materialStage(m) !== "ordered" ||
          m.received ||
          m.reconciledAt ||
          m.vendorInvoice
        )
          return [];
        const reason = !m.eta
          ? "Request ETA"
          : m.eta < today
            ? "Check late delivery"
            : !m.orderRef
              ? "Confirm order reference"
              : "";
        return reason
          ? [
              {
                wo: w.id,
                reason,
                item: m.item,
                party: m.vendor || "",
                ref: m.orderRef || "",
                eta: m.eta || "",
              },
            ]
          : [];
      }),
    );
}
export function coverage(rows: FollowUp[]) {
  return sections.filter((category) => {
    const entries = rows.filter((x) => x.om && x.category === category);
    return entries.length && entries.every(complete);
  }).length;
}
