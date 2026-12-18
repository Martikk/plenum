export const sections = [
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
  by: string;
  at: string;
};
export const flows: Record<Section, Record<string, string>> = {
  Supply: {
    Request: "RFQ SKU Quantity Destination Due Owner",
    Bid: "RFQ Supplier UnitCost Expected",
    Order: "PO Supplier SKU Quantity UnitCost Destination Expected? RFQ?",
    Receive: "PO Quantity",
    "Match bill": "PO Bill Quantity Subtotal",
    "Opening stock": "SKU Quantity Destination",
    Transfer: "SKU Quantity Source Destination",
    Issue: "SKU Quantity Source WorkOrder",
    Return: "SKU Quantity Destination WorkOrder",
    Minimum: "SKU Source Minimum",
  },
  Fleet: {
    Service: "Vehicle Odometer Cost NextKm Due Work Driver?",
    Expense: "Vehicle Odometer Cost Work Driver?",
  },
  Sales: { Opportunity: "Opportunity Customer Owner Stage Amount Due Notes?" },
  Assets: {
    Plan: "Equipment Condition Year Amount Proposal Warranty? Acquisition? Life? Publish",
  },
  Projects: {
    "Site log": "Project Code Work Hours Cost Due? Owner?",
    Commitment: "Project Code Supplier Amount Due Notes?",
  },
  Maintenance: { Renewal: "Contract Owner Due Stage Amount Notes?" },
  Documents: {
    Submit: "Document Revision File Owner",
    Approve: "Document Revision",
    Issue: "Document Revision Recipient",
  },
  Time: {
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
      !["Receive", "Transfer", "Issue", "Return", "Opening stock"].includes(
        e.action,
      )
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
      ].includes(key) &&
      (!/^\d{1,8}(\.\d{1,2})?$/.test(v) || (key === "Quantity" && +v <= 0))
    )
      throw Error("Check " + key);
    if (
      [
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
      ["Due", "Date", "Warranty", "Expected"].includes(key) &&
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
  if (area === "Time" && action === "Approve" && (!+f.Rate || !+f.Hours))
    throw Error("Check rate and hours");
  if (f.Life && !/^[1-9]\d?$/.test(f.Life))
    throw Error("Enter useful life in whole years");
  if (f.Acquisition && !/^\d{1,8}(\.\d{1,2})?$/.test(f.Acquisition))
    throw Error("Check acquisition cost");
  if (area === "Sales" && f.Stage === "Lost" && !f.Notes)
    throw Error("Record why this opportunity was lost in Notes");
  if (area === "Fleet") {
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
    if (action === "Order" && order) throw Error("PO already exists");
    if (action === "Receive" || action === "Match bill") {
      if (!order) throw Error("Order not found");
      const received = po.reduce(
        (s, e) =>
          s +
          (e.action === "Receive" ? Math.round(+e.fields.Quantity * 100) : 0),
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
        (received !== Math.round(+order.Quantity * 100) ||
          +f.Quantity !== +order.Quantity ||
          Math.round(+f.Subtotal * 100) !==
            Math.round(+order.Quantity * +order.UnitCost * 100) ||
          rows.some(
            (e) =>
              e.action === "Match bill" &&
              (e.fields.Bill === f.Bill || e.fields.PO === f.PO),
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
