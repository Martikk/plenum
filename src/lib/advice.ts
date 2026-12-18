import { predict } from "./learn";
import {
  missingSkills,
  roleSkills,
  offDuring,
  ymd,
  economics,
  deriveStatus,
  invoiceSubtotal,
} from "./logic";
import type {
  Person,
  Role,
  WorkOrder,
  TimeOff,
  Project,
  Invoice,
  Contract,
} from "./types";

export function candidates(
  role: Role,
  staff: Person[],
  jobs: WorkOrder[],
  off: TimeOff[],
  projects: Project[],
  date: string,
  hours: number,
  now = new Date(),
  travelMinutes = 0,
) {
  const first = new Date(date + "T00:00");
  if (!Number.isFinite(+first) || hours <= 0 || hours > 8) return [];
  const busy = new Map<number, number[][]>();
  for (const w of jobs)
    if (w.kind === "WO" && !w.closed && !w.voided)
      for (const r of w.roles) {
        if (
          r === role ||
          !r.personId ||
          !r.start ||
          !r.end ||
          r.status === "Declined" ||
          r.status === "Complete"
        )
          continue;
        const a = busy.get(r.personId) ?? [];
        a.push([Date.parse(r.start), Date.parse(r.end)]);
        busy.set(r.personId, a);
      }
  const holds = projects.flatMap((p) =>
    ["Done", "Cancelled"].includes(p.status) ? [] : (p.allocations ?? []),
  );
  const skills = roleSkills(role);
  // Imported staff may carry a default trade group even for non-field accounts.
  const field = new Set<number>();
  for (const job of jobs) {
    if (job.kind !== "WO" || job.voided) continue;
    for (const r of job.roles) {
      if (
        r.personId &&
        ["Primary Tech", "Secondary Tech", "Team Leader"].includes(r.type) &&
        ["Complete", "Responding", "Incomplete"].includes(r.status)
      )
        field.add(r.personId);
    }
  }
  const eligible = staff.filter(
    (p) =>
      !p.anonymizedAt &&
      p.group !== "Office" &&
      !/\b(accounting|reception|payroll|bookkeeping|office admin|dispatcher)\b/i.test(
        p.name + " " + (p.title ?? ""),
      ) &&
      (field.has(p.id) ||
        !!p.skills?.length ||
        !!p.teamLeaderId ||
        p.group === "Apprentice"),
  );
  const target = jobs.find((w) => w.roles.includes(role));
  const known = new Map<number, Set<number>>();
  if (target)
    for (const job of jobs) {
      if (
        job.id === target.id ||
        job.kind !== "WO" ||
        job.voided ||
        !job.equipmentIds.some((id) => target.equipmentIds.includes(id))
      )
        continue;
      for (const r of job.roles)
        if (
          r.personId &&
          r.status === "Complete" &&
          (!r.end || Date.parse(r.end) <= +now)
        ) {
          const set = known.get(r.personId) ?? new Set<number>();
          set.add(job.id);
          known.set(r.personId, set);
        }
    }
  const buffer = Math.min(120, Math.max(0, travelMinutes)) * 60000;
  const learned = dispatchModel(role, eligible, jobs, now);
  return eligible
    .flatMap((p) => {
      const missing = missingSkills(role, p);
      if (role.skillRequired && missing.length) return [];
      const visits = busy.get(p.id) ?? [];
      for (let d = 0; d < 7; d++) {
        const t = new Date(first);
        t.setDate(t.getDate() + d);
        if ([0, 6].includes(t.getDay())) continue;
        const day = ymd(t),
          lo = +t + 8 * 3600000,
          hi = lo + 8 * 3600000;
        const booked = visits.reduce(
          (n, [a, b]) =>
            n + Math.max(0, Math.min(b, hi) - Math.max(a, lo)) / 36e5,
          0,
        );
        const held = holds
          .filter(
            (x) =>
              x.resource === "staff:" + p.id && x.start <= day && day <= x.end,
          )
          .reduce((n, x) => n + x.hours, 0);
        if (booked + held + hours > 8) continue;
        for (let m = 480; m + hours * 60 <= 960; m += 30) {
          const start = lo + (m - 480) * 60000;
          if (
            start < +now ||
            offDuring(off, p.id, day, m, m + hours * 60) ||
            visits.some(
              ([a, b]) =>
                a < start + hours * 36e5 + buffer && b > start - buffer,
            )
          )
            continue;
          return [
            {
              p,
              day,
              start,
              time: new Date(start).toTimeString().slice(0, 5),
              experience: learned?.id === p.id ? learned.count : 0,
              familiar: known.get(p.id)?.size ?? 0,
              load: booked + held,
              matched: skills.filter((k) => !missing.includes(k)),
              missing,
            },
          ];
        }
      }
      return [];
    })
    .sort(
      (a, b) =>
        a.missing.length - b.missing.length ||
        a.day.localeCompare(b.day) ||
        b.familiar - a.familiar ||
        b.experience - a.experience ||
        a.start - b.start ||
        a.load - b.load ||
        a.p.name.localeCompare(b.p.name),
    )
    .slice(0, 3);
}

const tokens = (s: string) =>
  new Set(
    (s.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? []).filter(
      (t) =>
        ![
          "the",
          "and",
          "for",
          "from",
          "with",
          "please",
          "service",
          "check",
          "work",
          "this",
          "building",
          "needs",
          "repair",
          "unit",
        ].includes(t),
    ),
  );
function scope(w: WorkOrder) {
  return [...tokens(w.customerRequest + " " + (w.workRecommended ?? ""))]
    .slice(0, 40)
    .concat([
      "site:" + w.buildingId,
      "contract:" + w.contractId,
      "units:" + w.equipmentIds.length,
      ...w.equipmentIds.slice(0, 8).map((id) => "unit:" + id),
    ]);
}
export function estimate(
  target: WorkOrder,
  s: {
    workOrders: WorkOrder[];
    invoices: Invoice[];
    contracts: Contract[];
    people: Person[];
  },
) {
  const terms = tokens(
    target.customerRequest + " " + (target.workRecommended ?? ""),
  );
  const contracts = new Map(s.contracts.map((c) => [c.id, c]));
  const paid = new Map<number, number>();
  for (const i of s.invoices)
    if (["Paid", "Sent"].includes(i.status))
      paid.set(i.woId, (paid.get(i.woId) || 0) + invoiceSubtotal(i));
  const billedQuotes = new Set(
    s.workOrders
      .filter(
        (w) =>
          w.kind === "WO" &&
          !w.voided &&
          w.quoteId &&
          paid.has(w.id) &&
          (w.closed || deriveStatus(w) === "Complete"),
      )
      .map((w) => w.quoteId),
  );
  const history = s.workOrders.flatMap((w) => {
    if (
      w.id === target.id ||
      billedQuotes.has(w.id) ||
      w.voided ||
      w.billType !== "Billable" ||
      w.createdAt > target.createdAt
    )
      return [];
    const completed =
      w.kind === "WO" && (w.closed || deriveStatus(w) === "Complete");
    if (!completed && !(w.kind === "QO" && w.quoteStatus === "Approved"))
      return [];
    const same = w.equipmentIds.some((id) => target.equipmentIds.includes(id));
    const words = tokens(
      w.customerRequest +
        " " +
        (w.workRecommended ?? "") +
        " " +
        (w.workPerformed ?? ""),
    );
    const common = [...terms].filter((t) => words.has(t));
    if (!common.length || (!same && common.length < 2)) return [];
    const c = contracts.get(w.contractId);
    if (!c || c.internal) return [];
    const price = completed
      ? paid.get(w.id)
      : economics(w, c, s.people, []).quote.sell;
    if (!price || price <= 0 || !Number.isFinite(price)) return [];
    const score =
      common.length / Math.sqrt(terms.size * words.size) +
      (same ? 0.45 : 0) +
      (w.buildingId === target.buildingId ? 0.1 : 0);
    return [
      {
        features: scope(w),
        date: w.createdAt,
        id: w.id,
        price,
        score,
        common,
        completed,
        hours: (completed ? w.time : w.quotedTime).reduce(
          (n, t) => n + t.hours,
          0,
        ),
      },
    ];
  });
  const matches = history
    .slice()
    .sort((a, b) => b.score - a.score || b.id - a.id)
    .slice(0, 9)
    .map(({ id, price, hours, score, common, completed }) => ({
      id,
      price,
      hours,
      score,
      common,
      completed,
    }));
  const median = (values: number[]) => {
    values.sort((a, b) => a - b);
    const m = Math.floor(values.length / 2);
    return values.length % 2 ? values[m] : (values[m] + values[m - 1]) / 2;
  };
  const hours = matches.map((x) => x.hours).filter(Boolean);
  const priceModel = predict(history, scope(target), "price"),
    hoursModel = predict(history, scope(target), "hours");
  return {
    matches,
    priceModel,
    hoursModel,
    price:
      priceModel?.value ??
      (matches.length >= 3
        ? Math.round(median(matches.map((x) => x.price)) * 100) / 100
        : null),
    hours: hoursModel?.value ?? (hours.length >= 3 ? median(hours) : null),
  };
}

// Bernoulli naive Bayes on completed assignments, one vote per job and person.
// Learn assignment patterns, never infer performance or override eligibility.
function dispatchModel(
  role: Role,
  staff: Person[],
  jobs: WorkOrder[],
  now: Date,
) {
  const current = jobs.find((w) => w.roles.includes(role));
  if (!current) return null;
  const active = new Set(staff.map((p) => p.id));
  const features = (w: WorkOrder, r: Role) =>
    new Set([...scope(w), ...roleSkills(r).map((k) => "skill:" + k)]);
  const rows = jobs
    .filter(
      (w) =>
        w.id !== current.id &&
        !w.voided &&
        w.kind === "WO" &&
        Date.parse(w.createdAt) < +now,
    )
    .flatMap((w) => {
      const seen = new Set<number>();
      return w.roles.flatMap((r) => {
        const id = r.personId;
        if (
          !id ||
          !active.has(id) ||
          seen.has(id) ||
          r.type !== role.type ||
          r.status !== "Complete" ||
          (r.end && Date.parse(r.end) > +now)
        )
          return [];
        seen.add(id);
        return [{ id, date: w.createdAt, x: features(w, r) }];
      });
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-600);
  if (rows.length < 24) return null;
  function train(data: typeof rows) {
    const counts = new Map<number, number>(),
      freq = new Map<string, Map<number, number>>();
    for (const { id, x } of data) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
      for (const k of x) {
        const m = freq.get(k) ?? new Map<number, number>();
        m.set(id, (m.get(id) ?? 0) + 1);
        freq.set(k, m);
      }
    }
    const ids = [...counts.keys()]
      .filter((id) => counts.get(id)! >= 3)
      .sort((a, b) => counts.get(b)! - counts.get(a)!);
    const keys = [...freq].filter(([, m]) => {
      const n = [...m.values()].reduce((a, b) => a + b, 0);
      return n >= 3 && n < data.length;
    });
    function rank(x: Set<string>) {
      if (!keys.some(([k]) => x.has(k))) return [];
      return ids
        .map((id) => {
          const n = counts.get(id)!;
          let score = 0;
          for (const [key, m] of keys) {
            const p = ((m.get(id) ?? 0) + 1) / (n + 2);
            score += Math.log(x.has(key) ? p : 1 - p);
          }
          return { id, score };
        })
        .sort((a, b) => b.score - a.score);
    }
    return { rank, ids };
  }
  const split = rows[Math.floor(rows.length * 0.8)].date,
    training = rows.filter((r) => r.date < split),
    test = rows.slice(training.length);
  if (training.length < 18 || test.length < 5) return null;
  const { ids, rank } = train(training);
  if (ids.length < 2) return null;
  const hits = test.filter((r) => rank(r.x)[0]?.id === r.id).length;
  if (
    hits <= test.filter((r) => r.id === ids[0]).length ||
    hits < test.length * 0.5
  )
    return null;
  const order = train(rows).rank(features(current, role));
  if (order.length < 2 || order[0].score - order[1].score < Math.log(2))
    return null;
  return { id: order[0].id, count: rows.length };
}
