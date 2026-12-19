export const sections = [
  "Finance",
  "Supply",
  "Fleet",
  "Sales",
  "Assets",
  "Projects",
  "Maintenance",
  "Documents",
  "Time",
  "Inspections",
  "Safety",
  "Estimates",
] as const;
export type Section = (typeof sections)[number];
export type Fields = Record<string, string>;
export type Entry = {
  id: number;
  area: Section;
  action: string;
  fields: Fields;
  pending?: boolean;
  by: string;
  at: string;
};
export const flows: Record<Section, Record<string, string>> = {
  Finance: {
    "Move cost": "Project Target Amount Date Reference Notes",
    "Move revenue": "Project Target Amount Date Reference Notes",
    "Split cost": "Project Shares Amount Date Reference Notes",
    "Split revenue": "Project Shares Amount Date Reference Notes",
    "Historical labour":
      "Project WorkOrder TimeID WorkDate Amount Date Reference Notes",
    "Approve change": "RequestID Date Notes",
    "Reject change": "RequestID Date Notes",
    Overhead: "Project Amount Date Reference Notes",
    Reverse: "EntryID Date Notes",
    "Close through": "Date Notes",
  },
  Supply: {
    Request: "RFQ SKU Quantity Destination Due Owner",
    Bid: "RFQ Supplier UnitCost Expected",
    Order:
      "PO Supplier SKU Quantity UnitCost Destination Expected? RFQ? Group?",
    Receive: "PO Quantity",
    "Supplier return": "PO Quantity Source SKU Reference Notes",
    "Match bill": "PO Bill Quantity Subtotal",
    "Opening stock": "SKU Quantity Destination",
    Transfer: "SKU Quantity Source Destination",
    Issue: "SKU Quantity Source WorkOrder",
    Return: "SKU Quantity Destination WorkOrder",
    Minimum: "SKU Source Minimum",
  },
  Fleet: {
    Fuel: "Vehicle Odometer Cost Litres Driver?",
    Service: "Vehicle Odometer Cost NextKm Due Work Driver?",
    Expense: "Vehicle Odometer Cost Work Driver?",
  },
  Sales: { Opportunity: "Opportunity Customer Owner Stage Amount Due Notes?" },
  Assets: {
    Plan: "Equipment Condition Year Amount Proposal Warranty? Acquisition? Life? Publish",
  },
  Projects: {
    "Schedule baseline": "Project Code Date Due Amount",
    Holdback: "Project Code Amount Due Notes",
    Release: "Project Code Amount Date Notes",
    Subcontract: "Project Code Supplier Amount Due Notes",
    Commissioning: "Project Code Result Owner Date Notes",
    Deficiency: "Project Code Owner Due Notes",
    Resolve: "Project Code Date Notes",
    "Site log": "Project Code Work Hours Cost Due? Owner?",
    Commitment: "Project Code Supplier Amount Due Notes?",
  },
  Maintenance: {
    "Fixed fee": "Contract Date Due Amount Months Notes",
    Renewal: "Contract Owner Due Stage Amount Notes?",
  },
  Documents: {
    Submit: "Document Revision File Owner",
    Acknowledge: "Document Revision Recipient",
    Recall: "Document Revision Notes",
    Approve: "Document Revision",
    Issue: "Document Revision Recipient",
  },
  Time: {
    "Set rate": "Employee Date Rate Cost Burden Notes",
    "Approve change": "RequestID Date Notes",
    "Reject change": "RequestID Date Notes",
    "Pay statement":
      "Employee Date Due Gross Deductions Net Reference Tax? EmployerCost?",
    "Close through": "Date Notes",
    Approve: "WorkOrder TimeID Employee Hours Date Type Rate",
    Revoke: "WorkOrder TimeID",
  },
  Inspections: {
    HVAC: "Equipment Refrigerant Charge Pressure Temperature Result Notes?",
    Plumbing: "Equipment Device Permit Pressure Result Notes?",
    Electrical: "Equipment Panel Circuit Reading Result Notes?",
  },
  Safety: { Track: "Category Item Owner Due Notes?" },
  Estimates: {
    Assembly: "Assembly Quantity UnitCost Hours Rate Markup Notes?",
  },
};
export function remaining(rows: Entry[], sku: string, site: string) {
  return rows.reduce((sum, e) => {
    if (e.area !== "Supply") return sum;
    const f = e.fields,
      order =
        e.action === "Receive"
          ? rows.find((x) => x.action === "Order" && x.fields.PO === f.PO)
              ?.fields
          : f;
    if (
      !order ||
      order.SKU !== sku ||
      ![
        "Receive",
        "Transfer",
        "Issue",
        "Return",
        "Opening stock",
        "Supplier return",
      ].includes(e.action)
    )
      return sum;
    return (
      sum +
      Number(f.Quantity) *
        (Number(order.Destination === site) - Number(order.Source === site))
    );
  }, 0);
}
export function validate(
  rows: Entry[],
  area: Section,
  action: string,
  input: Fields,
  manager: boolean,
) {
  const spec = flows[area]?.[action];
  if (typeof spec !== "string") throw Error("Unknown action");
  if (
    (area === "Time" ||
      area === "Finance" ||
      action === "Recall" ||
      action === "Release" ||
      action === "Supplier return" ||
      action === "Approve" ||
      action === "Match bill" ||
      (area === "Assets" && input.Publish === "Yes")) &&
    !manager
  )
    throw Error("Approval permission required");
  const f: Fields = {};
  for (const label of spec.split(" ")) {
    const key = label.replace("?", ""),
      v = input[key];
    if (label.endsWith("?") && !v) continue;
    if (
      typeof v !== "string" ||
      !v.trim() ||
      v.length > 250 ||
      /[\x00-\x1f]/.test(v)
    )
      throw Error("Check " + key);
    f[key] = v.trim();
    if (
      [
        "SKU",
        "PO",
        "Bill",
        "Group",
        "Reference",
        "RFQ",
        "Vehicle",
        "Source",
        "Destination",
        "Document",
        "Opportunity",
        "Revision",
      ].includes(key)
    )
      f[key] = f[key].toUpperCase();
    if (
      [
        "Quantity",
        "UnitCost",
        "Subtotal",
        "Odometer",
        "Cost",
        "NextKm",
        "Minimum",
        "Amount",
        "Hours",
        "Rate",
        "Markup",
        "Burden",
        "Litres",
        "Net",
        "Gross",
        "Tax",
        "EmployerCost",
        "Deductions",
        "Months",
      ].includes(key) &&
      (!/^\d{1,8}(\.\d{1,2})?$/.test(v) || (key === "Quantity" && +v <= 0))
    )
      throw Error("Check " + key);
    if (
      [
        "Target",
        "RequestID",
        "EntryID",
        "TimeID",
        "WorkOrder",
        "Equipment",
        "Project",
        "Contract",
        "Employee",
        "File",
        "Customer",
      ].includes(key) &&
      (!/^[1-9]\d{0,15}$/.test(v) || !Number.isSafeInteger(+v))
    )
      throw Error("Invalid " + key);
    if (
      ["Due", "Date", "WorkDate", "Warranty", "Expected"].includes(key) &&
      (!/^\d{4}-\d\d-\d\d$/.test(v) ||
        !Number.isFinite(Date.parse(v)) ||
        new Date(v).toISOString().slice(0, 10) !== v)
    )
      throw Error("Invalid date");
  }
  if (
    area === "Assets" &&
    (!/^20\d\d$/.test(f.Year) || !["Yes", "No"].includes(f.Publish))
  )
    throw Error("Check year and visibility");
  if (
    area === "Assets" &&
    !manager &&
    rows.filter((e) => e.fields.Equipment === f.Equipment).at(-1)?.fields
      .Publish === "Yes"
  )
    throw Error("Approval permission required to change a published plan");
  if (
    action === "Fixed fee" &&
    (!["1", "2", "3", "4", "6", "12"].includes(f.Months) ||
      f.Date > f.Due ||
      !+f.Amount)
  )
    throw Error("Check fee, term and billing interval");
  if (action === "Pay statement") {
    if (
      f.Date > f.Due ||
      +f.Tax > +f.Deductions ||
      !+f.Gross ||
      Math.round(+f.Gross * 100) !==
        Math.round(+f.Net * 100) + Math.round(+f.Deductions * 100)
    )
      throw Error(
        "Check gross = net + deductions and tax included in deductions",
      );
    if (
      rows.some(
        (e) =>
          e.action === action &&
          (e.fields.Reference === f.Reference ||
            (e.fields.Employee === f.Employee &&
              e.fields.Due >= f.Date &&
              e.fields.Date <= f.Due)),
      )
    )
      throw Error("Check provider reference or overlapping pay period");
  }
  if (area === "Finance" || area === "Time") {
    const closed = rows.filter((e) => e.action === "Close through").at(-1)
      ?.fields.Date;
    if (action === "Revoke") {
      const prev = rows
        .filter(
          (e) =>
            e.fields.WorkOrder === f.WorkOrder && e.fields.TimeID === f.TimeID,
        )
        .at(-1);
      if (prev?.action !== "Approve") throw Error("No approved entry");
      f.Date = prev.fields.Date;
    }
    if (area === "Time" && f.RequestID) {
      const rate = openChanges(rows).find(e => e.area==="Time" && e.action==="Set rate" && e.id===+f.RequestID);
      if (!rate) throw Error("Select a pending payroll rate");
      if (action==="Approve change" && closed && rate.fields.Date<=closed)
        throw Error("Rate falls in a closed period");
    }
    if (area==="Time" && action==="Close through" && openChanges(rows).some(e=>e.action==="Set rate" && e.fields.Date<=f.Date))
      throw Error("Decide pending payroll rates before closing the period");
    if (closed && f.Date <= closed)
      throw Error("Period closed through " + closed);
    if (
      action === "Set rate" &&
      (!+f.Rate ||
        !+f.Cost ||
        +f.Burden > 100 ||
        unrejected(rows).some(
          (e) =>
            e.action === action &&
            e.fields.Employee === f.Employee &&
            e.fields.Date === f.Date,
        ))
    )
      throw Error(
        "Use positive wage and cost, 0–100% burden and a new effective date",
      );
    if (action === "Approve") {
      const prior = rows
        .filter(
          (e) =>
            e.fields.WorkOrder === f.WorkOrder && e.fields.TimeID === f.TimeID,
        )
        .at(-1);
      if (prior?.action === "Approve")
        throw Error("Revoke the previous approval first");
      const rate = effectiveRate(rows, f.Employee, f.Date);
      if (rate && +rate.Rate !== +f.Rate)
        throw Error("Use the effective wage for this date");
    }
    if (area === "Finance") {
      if (f.Shares) splitAmounts(f);
      if (f.RequestID) {
        const request = openChanges(rows).find((x) => x.id === +f.RequestID);
        if (!request || f.Date < request.fields.Date)
          throw Error("Select an open request and valid decision date");
        if (
          action === "Approve change" &&
          closed &&
          request.fields.Date <= closed
        )
          throw Error("Original period closed");
      }
      if (
        action === "Close through" &&
        openChanges(rows).some((x) => x.fields.Date <= f.Date)
      )
        throw Error("Decide pending changes first");
      if (
        action === "Historical labour" &&
        (f.Date < f.WorkDate ||
          f.Reference !== "LAB-" + f.WorkOrder + "-" + f.TimeID)
      )
        throw Error("Choose a historical recommendation");
      if (f.Target === f.Project && f.Project)
        throw Error("Select two different projects");
      if (f.Amount && !+f.Amount) throw Error("Amount must be positive");
      if (
        f.Reference &&
        unrejected(rows).some((e) => e.fields.Reference === f.Reference)
      )
        throw Error("Reference already posted");
      if (action === "Reverse") {
        const source = posted(rows).find((e) => e.id === +f.EntryID);
        if (
          !source?.fields.Amount ||
          source.fields.Date > f.Date ||
          unrejected(rows).some((e) => e.fields.EntryID === f.EntryID)
        )
          throw Error("Choose an unreversed entry on or before this date");
      }
    }
  }
  if (area === "Projects") {
    const group = rows.filter(
      (e) => e.fields.Project === f.Project && e.fields.Code === f.Code,
    );
    if (action === "Schedule baseline" && f.Date > f.Due)
      throw Error("Finish precedes start");
    if (
      action === "Release" &&
      Math.round(+f.Amount * 100) >
        group.reduce(
          (n, e) =>
            n +
            (e.action === "Holdback" ? 1 : e.action === "Release" ? -1 : 0) *
              Math.round(Number(e.fields.Amount || 0) * 100),
          0,
        )
    )
      throw Error("Release exceeds held amount");
    if (
      action === "Resolve" &&
      group.filter((e) => ["Deficiency", "Resolve"].includes(e.action)).at(-1)
        ?.action !== "Deficiency"
    )
      throw Error("No open deficiency");
  }
  if (area === "Time" && action === "Approve" && (!+f.Rate || !+f.Hours))
    throw Error("Check rate and hours");
  if (f.Life && !/^[1-9]\d?$/.test(f.Life))
    throw Error("Enter useful life in whole years");
  if (f.Acquisition && !/^\d{1,8}(\.\d{1,2})?$/.test(f.Acquisition))
    throw Error("Check acquisition cost");
  if (area === "Sales" && f.Stage === "Lost" && !f.Notes)
    throw Error("Record why this opportunity was lost in Notes");
  if (area === "Fleet") {
    if (action === "Fuel" && !+f.Litres) throw Error("Enter fuel volume");
    const last = rows
      .filter((e) => e.area === area && e.fields.Vehicle === f.Vehicle)
      .at(-1);
    if (
      (last && +last.fields.Odometer > +f.Odometer) ||
      (action === "Service" && +f.NextKm <= +f.Odometer)
    )
      throw Error("Check odometer and next service distance");
  }
  if (area === "Supply") {
    if (f.RFQ) {
      const history = rows.filter((r) => r.fields.RFQ === f.RFQ);
      const request = history.find((r) => r.action === "Request")?.fields;
      if (action === "Request" && request)
        throw Error("Request already exists");
      if (action !== "Request" && !request) throw Error("Unknown request");
      if (history.some((r) => r.action === "Order"))
        throw Error("Request already ordered");
      if (
        action === "Order" &&
        request &&
        (request.SKU !== f.SKU ||
          +request.Quantity !== +f.Quantity ||
          request.Destination !== f.Destination ||
          !history.some(
            (r) =>
              r.action === "Bid" &&
              r.fields.Supplier === f.Supplier &&
              +r.fields.UnitCost === +f.UnitCost,
          ))
      )
        throw Error("Select a matching supplier bid");
    }
    const po = rows.filter((e) => e.area === area && e.fields.PO === f.PO),
      order = po.find((e) => e.action === "Order")?.fields;
    if (
      action === "Order" &&
      f.Group &&
      rows.some(
        (e) => e.fields.Group === f.Group && e.fields.Supplier !== f.Supplier,
      )
    )
      throw Error("Use one supplier per group");
    if (action === "Supplier return") {
      if (
        !order ||
        order.SKU !== f.SKU ||
        remaining(rows, f.SKU, f.Source) < +f.Quantity ||
        rows.some((e) => e.fields.Reference === f.Reference)
      )
        throw Error("Check PO, stock and return reference");
      if (
        po.reduce(
          (s, e) =>
            s +
            (e.action === "Receive"
              ? 1
              : e.action === "Supplier return"
                ? -1
                : 0) *
              Math.round(+e.fields.Quantity * 100),
          0,
        ) < Math.round(+f.Quantity * 100)
      )
        throw Error("Return exceeds receipts");
    }
    if (action === "Order" && order) throw Error("PO already exists");
    if (action === "Receive" || action === "Match bill") {
      if (!order) throw Error("Order not found");
      const received = po.reduce(
        (s, e) =>
          s +
          (e.action === "Receive"
            ? Math.round(+e.fields.Quantity * 100)
            : e.action === "Supplier return" && action === "Match bill"
              ? -Math.round(+e.fields.Quantity * 100)
              : 0),
        0,
      );
      if (
        action === "Receive" &&
        received + Math.round(+f.Quantity * 100) >
          Math.round(+order.Quantity * 100)
      )
        throw Error("Receipt exceeds order");
      if (
        action === "Match bill" &&
        (received <
          Math.round(+f.Quantity * 100) +
            po
              .filter((e) => e.action === "Match bill")
              .reduce((n, e) => n + Math.round(+e.fields.Quantity * 100), 0) ||
          Math.round(+f.Subtotal * 100) !==
            Math.round(+f.Quantity * +order.UnitCost * 100) ||
          rows.some(
            (e) =>
              e.action === "Match bill" &&
              billKey(e.fields.Bill) === billKey(f.Bill) &&
              (e.fields.PO === f.PO ||
                !order.Group ||
                !rows.some(
                  (x) =>
                    x.action === "Order" &&
                    x.fields.Group === order.Group &&
                    x.fields.PO === e.fields.PO,
                )),
          ))
      )
        throw Error("Check quantity, receipts, price and duplicate bills");
    }
    if (
      ["Transfer", "Issue"].includes(action) &&
      (f.Source === f.Destination ||
        remaining(rows, f.SKU, f.Source) + 1e-8 < +f.Quantity)
    )
      throw Error("Check available stock and destination");
    if (
      action === "Return" &&
      rows.reduce(
        (s, e) =>
          s +
          (e.fields.WorkOrder === f.WorkOrder && e.fields.SKU === f.SKU
            ? (e.action === "Issue" ? 1 : -1) * Number(e.fields.Quantity)
            : 0),
        0,
      ) +
        1e-8 <
        +f.Quantity
    )
      throw Error("Return exceeds issued stock");
  }
  if (area === "Documents") {
    const doc = rows.filter(
        (e) => e.area === area && e.fields.Document === f.Document,
      ),
      latest = doc.filter((e) => e.action === "Submit").at(-1);
    if (
      action === "Submit" &&
      doc.some((e) => e.fields.Revision === f.Revision)
    )
      throw Error("Use a new revision");
    if (action !== "Submit" && latest?.fields.Revision !== f.Revision)
      throw Error("Choose the current revision");
    const approved = doc.some(
      (e) => e.fields.Revision === f.Revision && e.action === "Approve",
    );
    const events = doc.filter((e) => e.fields.Revision === f.Revision);
    if (events.some((e) => e.action === "Recall"))
      throw Error("Revision recalled");
    if (
      action === "Acknowledge" &&
      (!events.some(
        (e) => e.action === "Issue" && e.fields.Recipient === f.Recipient,
      ) ||
        events.some(
          (e) =>
            e.action === "Acknowledge" && e.fields.Recipient === f.Recipient,
        ))
    )
      throw Error("Check recipient and previous acknowledgements");
    if (action === "Recall" && !approved)
      throw Error("Only approved revisions can be recalled");
    if ((action === "Approve" && approved) || (action === "Issue" && !approved))
      throw Error("Check approval status");
  }
  return f;
}
export function latest(rows: Entry[], key: string) {
  const seen = new Set<string>();
  return rows
    .slice()
    .reverse()
    .filter((e) => {
      const v = e.fields[key];
      if (!v || seen.has(v)) return false;
      seen.add(v);
      return true;
    });
}

export function effectiveRate(rows: Entry[], employee: string, date: string) {
  return posted(rows)
    .filter(
      (e) =>
        e.area === "Time" &&
        e.action === "Set rate" &&
        e.fields.Employee === employee &&
        e.fields.Date <= date,
    )
    .sort((a, b) => b.fields.Date.localeCompare(a.fields.Date))[0]?.fields;
}
export const billKey = (s: string) =>
  s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/^INV(OICE)?(?=\d)/, "");
export function allocation(rows: Entry[], project: number) {
  rows = posted(rows);
  let cost = 0,
    revenue = 0,
    overhead = 0;
  const reversed = new Set(
    rows.filter((e) => e.action === "Reverse").map((e) => +e.fields.EntryID),
  );
  for (const e of rows) {
    if (reversed.has(e.id) || e.area !== "Finance" || !e.fields.Amount)
      continue;
    const f = e.fields,
      amount = Math.round(+f.Amount * 100),
      delta =
        amount *
        (Number(+f.Target === project) - Number(+f.Project === project));
    if (e.action === "Historical labour" && +f.Project === project)
      cost += amount;
    if (e.action === "Split cost" || e.action === "Split revenue") {
      const share =
        (splitAmounts(f).get(project) ?? 0) -
        (project === +f.Project ? amount : 0);
      if (e.action === "Split cost") cost += share;
      else revenue += share;
    }
    if (e.action === "Move cost") cost += delta;
    if (e.action === "Move revenue") revenue += delta;
    if (e.action === "Overhead" && +f.Project === project) overhead += amount;
  }
  return { cost: cost / 100, revenue: revenue / 100, overhead: overhead / 100 };
}

export function feeSchedule(f: Fields, asOf: string) {
  const [year, month, day] = f.Date.split("-").map(Number);
  const due: string[] = [];
  for (let offset = 0; offset <= 1200; offset += Number(f.Months)) {
    const m = month - 1 + offset,
      d = Math.min(day, new Date(Date.UTC(year, m + 1, 0)).getUTCDate());
    const date = new Date(Date.UTC(year, m, d)).toISOString().slice(0, 10);
    if (date > f.Due || date > asOf) break;
    due.push(date);
  }
  return due;
}

/** Match the decision against the current hours, not just the line id. */
export function pendingPayroll(
  rows: Entry[],
  jobs: {
    id: number;
    time: {
      id: number;
      date?: string;
      personId: number;
      hours: number;
      type: string;
    }[];
  }[],
  through: string,
) {
  const decisions = new Map<string, Entry>();
  let closed = "";
  for (const row of rows) {
    if (row.action === "Close through") closed = row.fields.Date;
    if (row.fields.TimeID)
      decisions.set(row.fields.WorkOrder + "/" + row.fields.TimeID, row);
  }
  const pending: string[] = [];
  for (const w of jobs)
    for (const t of w.time) {
      if (!t.hours || !t.date || t.date <= closed || t.date > through) continue;
      const key = w.id + "/" + t.id;
      const entry = decisions.get(key);
      if (
        entry?.action !== "Approve" ||
        entry.fields.Date !== t.date ||
        +entry.fields.Employee !== t.personId ||
        +entry.fields.Hours !== t.hours ||
        entry.fields.Type !== t.type
      )
        pending.push(key);
    }
  return pending;
}

export function needsDecision(area: Section, action: string) {
  if(area==="Time") return action==="Set rate";
  return (
    area === "Finance" &&
    !["Approve change", "Reject change", "Close through"].includes(action)
  );
}
export function openChanges(rows: Entry[]) {
  const decisions = new Set(
    rows.filter((x) => x.fields.RequestID).map((x) => +x.fields.RequestID),
  );
  return rows.filter((x) => x.pending && !decisions.has(x.id));
}
export function posted(rows: Entry[]) {
  const approvals = new Set(
    rows
      .filter((x) => x.action === "Approve change")
      .map((x) => +x.fields.RequestID),
  );
  return rows.filter((x) => !x.pending || approvals.has(x.id));
}
export function unrejected(rows: Entry[]) {
  const rejected = new Set(
    rows
      .filter((x) => x.action === "Reject change")
      .map((x) => +x.fields.RequestID),
  );
  return rows.filter((x) => !rejected.has(x.id));
}
// Allocate leftover cents to the largest fractional shares, breaking ties by project ID.
export function splitAmounts(f: Fields) {
  const total = Math.round(+f.Amount * 100),
    ids = new Set<number>();
  const parts = f.Shares.split(",").map((pair) => {
    const m = /^([1-9]\d*):([0-9]{1,3}(?:\.\d{1,2})?)$/.exec(pair.trim());
    if (
      !m ||
      !Number.isSafeInteger(+m[1]) ||
      ids.has(+m[1]) ||
      +m[2] <= 0 ||
      +m[2] > 100
    )
      throw Error(
        "Use unique project IDs and positive percentages, e.g. 15:60, 21:40",
      );
    const id = +m[1],
      bps = Math.round(+m[2] * 100);
    ids.add(id);
    return {
      id,
      bps,
      cents: Math.floor((total * bps) / 10000),
      fraction: (total * bps) % 10000,
    };
  });
  if (parts.length < 2 || parts.reduce((n, p) => n + p.bps, 0) !== 10000)
    throw Error("Shares must total 100% across at least two projects");
  let extra = total - parts.reduce((n, p) => n + p.cents, 0);
  return new Map(
    parts
      .sort((a, b) => b.fraction - a.fraction || a.id - b.id)
      .map((p) => [p.id, p.cents + Number(extra-- > 0)] as const),
  );
}
type CostJob = {
  id: number;
  time: {
    id: number;
    date?: string;
    personId: number;
    hours: number;
    type: string;
  }[];
};
type CostProject = {
  id: number;
  woIds: number[];
  importedCosts?: Record<
    number,
    { time: Record<number, string>; labourCents: number; zeroHours: number }
  >;
};
export function historical(p: CostProject, w: CostJob, rates: Entry[]) {
  const ledger = p.importedCosts?.[w.id];
  if (
    !ledger ||
    !p.woIds.includes(w.id) ||
    ledger.labourCents !== 0 ||
    !(ledger.zeroHours > 0)
  )
    return [];
  const lines = w.time.filter((t) => Object.hasOwn(ledger.time, t.id));
  if (
    lines.length !== Object.keys(ledger.time).length ||
    Math.abs(lines.reduce((n, t) => n + t.hours, 0) - ledger.zeroHours) >
      0.00001 ||
    lines.some(
      (t) =>
        ledger.time[t.id] !== JSON.stringify([t.personId, t.type, t.hours]),
    )
  )
    return [];
  return lines.flatMap((t) => {
    const rate = t.date && effectiveRate(rates, String(t.personId), t.date);
    if (!rate || !(t.hours > 0)) return [];
    const multiplier = (
      {
        Regular: 1,
        "OT 1.5": 1.5,
        "OT 2.0": 2,
        "Call Out 1.5": 1.5,
        "Call Out 2.0": 2,
      } as Record<string, number>
    )[t.type];
    const cents = Math.round(
      +rate.Cost * (1 + +rate.Burden / 100) * t.hours * multiplier * 100,
    );
    if (!(cents > 0)) return [];
    return [
      {
        Project: String(p.id),
        WorkOrder: String(w.id),
        TimeID: String(t.id),
        Amount: (cents / 100).toFixed(2),
        Date: t.date!,
        WorkDate: t.date!,
        Reference: "LAB-" + w.id + "-" + t.id,
        Notes:
          "Work " +
          t.date +
          " · " +
          t.hours +
          " h × " +
          multiplier +
          " · rate effective " +
          rate.Date,
        Employee: String(t.personId),
        RateDate: rate.Date,
        Cost: rate.Cost,
        Burden: rate.Burden,
      },
    ];
  });
}

export function matchReceipt(rows: Entry[], input: string[]) {
  const [, Bill, Subtotal, vendor, po, currency] = input;
  if (!Bill || !vendor || !po || !Subtotal || currency !== "CAD")
    throw Error("Check bill number, supplier, PO, subtotal and CAD currency");
  const group = rows.filter((e) => e.fields.PO === po.toUpperCase()),
    order = group.find((e) => e.action === "Order")?.fields;
  if (!order || order.Supplier.toUpperCase() !== vendor.toUpperCase())
    throw Error("PO or supplier mismatch");
  const units = group.reduce(
    (n, e) =>
      n +
      (e.action === "Receive"
        ? 1
        : ["Supplier return", "Match bill"].includes(e.action)
          ? -1
          : 0) *
        Math.round(+e.fields.Quantity * 100),
    0,
  );
  const data = {
    PO: order.PO,
    Bill,
    Quantity: (units / 100).toFixed(2),
    Subtotal,
  };
  if (units <= 0 || +order.UnitCost <= 0)
    throw Error("No priced, unbilled receipt");
  return validate(rows, "Supply", "Match bill", data, true);
}
export function fieldIssues(
  jobs: {
    id: number;
    kind: string;
    materials: {
      id: number;
      item: string;
      qty: number;
      stockSource?: string;
      status?: string;
      personId?: number;
      createdAt?: string;
    }[];
  }[],
): Entry[] {
  return jobs
    .flatMap((w) =>
      w.kind !== "WO"
        ? []
        : w.materials
            .filter(
              (m) =>
                m.stockSource?.trim() &&
                m.status === "Taken from Truck" &&
                m.qty > 0 &&
                Number.isFinite(m.qty),
            )
            .map((m) => ({
              id: 0,
              area: "Supply" as const,
              action: "Issue",
              by: "Field · " + (m.personId ?? "—"),
              at: m.createdAt ?? "",
              fields: {
                WorkOrder: String(w.id),
                Material: String(m.id),
                Source: m.stockSource!.trim().toUpperCase(),
                SKU: m.item.trim().toUpperCase(),
                Quantity: String(m.qty),
              },
            })),
    )
    .map((e, i) => ({ ...e, id: -i - 1 }));
}
