import { materialStage, projectRollup } from "./logic";
import { quality } from "./project-insight";
import { nextAction, received, validDay, type Entry } from "./project-desk";
import { schedule, datePlus, daysBetween } from "./planning";
import { tradeBalance } from "./trades";
import { pending } from "./follow-ups";
import type { Project, WorkOrder } from "./types";
import type { Evidence } from "./api";

export function forecastDelay(p: Project, x: Entry) {
  const m = p.milestones.find((v) => String(v.id) === x.milestone && !v.done);
  const start = m?.start || m?.due;
  if (
    !m ||
    !start ||
    !x.eta ||
    !validDay(x.eta) ||
    received(x) ||
    x.eta <= start
  )
    return [];
  const delta = daysBetween(start, x.eta);
  return schedule(
    p.milestones,
    m.id,
    { start: x.eta, due: m.due ? datePlus(m.due, delta) : undefined },
    true,
  ).flatMap((v, i) => {
    const prev = p.milestones[i];
    const before = prev.due || prev.start,
      after = v.due || v.start;
    return before && after && after > before
      ? [{ name: v.text, before, after, days: daysBetween(before, after) }]
      : [];
  });
}
export function chain(x: Entry, jobs: WorkOrder[]) {
  const w = jobs.find((j) => String(j.id) === x.wo),
    m = w?.materials.find((t) => String(t.id) === x.material);
  const order = m?.orderRef || x.po;
  return [
    x.offers ? "RFQ" : "No RFQ",
    x.selected || x.cost ? "Quote selected" : "Quote pending",
    x.approval ? "Approved / exception" : "Check approval",
    order ? "PO " + order : "No PO",
    m && materialStage(m) === "received"
      ? "Received"
      : x.arrived
        ? "Delivery reported"
        : "Receipt pending",
    m?.vendorInvoice ? "Bill " + m.vendorInvoice : "Bill pending",
    m?.reconciledAt ? "Reconciled" : "",
  ]
    .filter(Boolean)
    .join(" → ");
}
export function command(
  projects: Project[],
  ctx: Parameters<typeof projectRollup>[1] & { tasks?: import("./types").Task[] },
  sources: Evidence[],
  today: string,
  plans: Record<number, string> = {},
) {
  const end = datePlus(today, 13);
  const rows: {
    p: Project;
    category: string;
    title: string;
    due?: string;
    owner?: number;
    view: string;
    urgent: boolean;
    target?: string;
  }[] = [];
  for (const p of projects) {
    if (["Done", "Cancelled"].includes(p.status)) continue;
    const r = projectRollup(p, ctx, today),
      q = quality(p, r, projects);
    const add = (
      category: string,
      title: string,
      due?: string,
      owner = p.ownerId,
      view = "Overview",
      risk = false,
      target?: string,
    ) =>
      rows.push({
        p,
        category,
        title,
        due,
        owner,
        view,
        urgent: risk || (!!due && due < today),
        target,
      });
    for(const task of ctx.tasks||[]){
      if(!task.done && task.woId && p.woIds.includes(task.woId) && task.text.startsWith("Site blocker · "))
        add("Site blockers",task.text+" · WO #"+task.woId,task.due,task.assigneeId,"Tasks",true);
    }
    if (q.hold || r.missing)
      add(
        "Financials",
        [
          q.hours && q.hours + " unpriced hours",
          q.items && q.items + " cost checks",
          q.noCost.length && q.noCost.length + " uncosted jobs",
          q.shared.length && "Shared work orders",
        ]
          .filter(Boolean)
          .join(" · ") || "Profit unverified",
        undefined,
        p.ownerId,
        "Financials",
      );
    if (!q.shared.length && r.profit != null && r.profit < 0)
      add(
        "Financials",
        (r.invoiced===0?"Check missing revenue · CAD ":"Recorded loss · CAD ") + r.profit.toFixed(2),
        undefined,
        p.ownerId,
        "Financials",
        true,
      );
    for (const m of p.milestones)
      if (!m.done && (m.start || m.due) && (m.start || m.due)! <= end)
        add("Schedule", m.text, m.due || m.start, m.ownerId, "Timeline");
    for (const t of p.register || [])
      if (["Open", "Submitted"].includes(t.state))
        add("Approvals", t.kind + " · " + t.text, t.due, t.ownerId, "Register");
    for (const { x, missed } of pending(p, today))
      add(
        "Waiting on",
        x.party + " · " + x.subject,
        x.due,
        x.owner,
        x.om ? "O&M" : "Follow-ups",
        !!missed,
      );
    for (const t of p.trades || []) {
      const b = tradeBalance(t);
      if (!t.agreement)
        add(
          "Subtrades",
          t.vendor + " · Missing contract",
          undefined,
          t.owner,
          "Subtrades",
        );
      for (const [name, date] of [
        ["Insurance expiry", t.insurance],
        ["WorkSafeBC review", t.clearance],
      ])
        if (!date || date <= datePlus(today, 30))
          add(
            "Subtrades",
            t.vendor + " · " + name,
            date,
            t.owner,
            "Subtrades",
            !date,
          );
      add(
        "Subtrades",
        [
          t.vendor,
          t.next,
          b.warning,
          b.held && "Holdback CAD " + (b.held / 100).toFixed(2),
        ]
          .filter(Boolean)
          .join(" · "),
        t.due,
        t.owner,
        "Subtrades",
        !!b.warning,
      );
    }
    const items = p.desk || [];
    for (const x of items) {
      const a = nextAction(x, today);
      if (a)
        add(
          x.kind === "Equipment"
            ? "Deliveries"
            : x.kind === "Submittal"
              ? "Approvals"
              : "Waiting on",
          [a.task, x.title, x.party].filter(Boolean).join(" · "),
          a.date,
          Number(x.owner),
          "Overview",
          false,
          x.id,
        );
      if (x.kind === "Equipment" && !received(x)) {
        if (x.eta)
          add(
            "Deliveries",
            x.title + " · " + (x.confirmed ? "Confirmed" : "Estimated"),
            x.eta,
            +x.owner!,
            "Overview",
            !!x.required && x.eta > x.required,
            x.id,
          );
        for (const d of forecastDelay(p, x))
          add(
            "Schedule",
            x.title +
              " → " +
              d.name +
              " +" +
              d.days +
              "d · forecast " +
              d.after,
            d.before,
            +x.owner!,
            "Overview",
            true,
            x.id,
          );
      }
      if (x.kind === "Link" && x.state === "IFC" && !x.ack)
        add(
          "Approvals",
          "Acknowledge " + x.title + " · " + x.rev,
          undefined,
          +x.owner!,
          "Overview",
          false,
          x.id,
        );
      if (x.kind === "Package" && !["Received", "Closed"].includes(x.state))
        add(
          "Purchasing",
          x.title + " · " + chain(x, r.jobs),
          x.required,
          Number(x.owner),
          "Overview",
          false,
          x.id,
        );
      if (["Blocked", "Failed", "Revise"].includes(x.state))
        add(
          "Approvals",
          x.title + " · " + x.state,
          x.date,
          Number(x.owner),
          "Overview",
          true,
          x.id,
        );
    }
    for (const w of r.jobs) {
      const untracked = w.materials.filter(
        (m) =>
          !items.some(
            (x) =>
              x.kind === "Equipment" &&
              x.wo === String(w.id) &&
              x.material === String(m.id),
          ),
      );
      for (const m of untracked.filter(
        (m) => m.type === "Equipment" && materialStage(m) !== "received",
      ))
        add(
          "Deliveries",
          "#" + w.id + " · " + m.item + " · " + (m.eta || "No ETA"),
          m.eta,
          p.ownerId,
          "Overview",
          false,
          "equipment",
        );
      const need = untracked.filter(
        (m) => m.type !== "Equipment" && materialStage(m) === "to-order",
      );
      if (need.length)
        add(
          "Purchasing",
          "#" +
            w.id +
            " · " +
            need.length +
            " lines marked to order · verify status",
          undefined,
          p.ownerId,
          "Procurement",
        );
    }
    for (const ev of sources.filter(
      (v) =>
        v.project === p.id &&
        v.source === "Email" &&
        !items.some((x) => x.ref === v.id || x.evidence === v.id),
    ))
      add(
        "Waiting on",
        "Review message · " + ev.title,
        undefined,
        p.ownerId,
        "Overview",
        false,
        ev.id,
      );
    const next = plans[p.id] || p.progressIssues?.at(-1)?.next;
    add(
      "Reports",
      plans[p.id]
        ? "Scheduled PDF"
        : next
          ? "Progress report due"
          : "Set weekly reporting baseline",
      next,
      p.ownerId,
      "Reports",
    );
  }
  return rows.sort(
    (a, b) =>
      Number(b.urgent) - Number(a.urgent) ||
      (a.due || "z").localeCompare(b.due || "z") ||
      a.p.id - b.p.id,
  );
}
