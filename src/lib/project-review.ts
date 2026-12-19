import type { Project, WorkOrder } from "./types";
import type { SiteRecord } from "./api";
import { key, tradeBalance, compareTrade } from "./trades";
import { sections, complete } from "./follow-ups";
import { received, safeURL, shift, validDay } from "./project-desk";
import { materialCostKey, timeCostKey, money2 } from "./logic";

export const areas = ["Costs", "Subtrades", "Equipment", "Documents"] as const;
type Area = (typeof areas)[number];
export type ReviewRow = {
  area: Area;
  item: string;
  source: string;
  action: string;
  href: string;
  priority: boolean;
};
export const equipmentReference = (subject: string) =>
  /\bpumps?\b|equipment|fan coil|boiler|chiller|compressor|air handler|\bAHU\b/i.test(
    subject,
  );

export function issuedIFC(current: SiteRecord[], wo: number) {
  return current.some(
    (x) =>
      x.wo === wo &&
      x.kind === "Drawing" &&
      x.stage === "Issued" &&
      x.ref?.trim() &&
      /\bIFC\b/i.test(x.subject) &&
      !current.some(
        (y) =>
          y.wo === wo &&
          y.kind === "Drawing" &&
          y.root > x.root &&
          y.subject.toLowerCase() === x.subject.toLowerCase(),
      ),
  );
}
export function projectReview(
  p: Project,
  jobs: WorkOrder[],
  projects: Project[],
  events: SiteRecord[] | undefined,
  today: string,
) {
  const rows: ReviewRow[] = [];
  const add = (
    area: Area,
    item: string,
    source: string,
    action: string,
    href: string,
    priority = false,
  ) => rows.push({ area, item, source, action, href, priority });
  const link = (v: string) => "/projects?id=" + p.id + "&view=" + v;
  const work = jobs.filter(
    (w) => !w.voided && w.kind === "WO" && p.woIds.includes(w.id),
  );
  const packages = p.trades || [];
  const vendors = new Map<
    string,
    {
      vendor: string;
      wo: number;
      lines: number;
      po: Set<string>;
      bill: Set<string>;
      missing: number;
    }
  >();
  for (const id of new Set(p.woIds)) {
    if (!jobs.some((w) => w.id === id && !w.voided))
      add(
        "Costs",
        "WO or quote " + id,
        "Record unavailable",
        "Check linked records before using totals",
        link("Overview"),
        true,
      );
  }
  for (const w of work) {
    const wo = "WO " + w.id,
      ledger = p.importedCosts?.[w.id],
      href = "/work-orders/view?id=" + w.id + "&tab=materials&grid=1";
    const shared = projects.filter(
      (q) => q.id !== p.id && q.woIds.includes(w.id),
    );
    if (shared.length)
      add(
        "Costs",
        wo,
        shared.map((q) => q.name).join(", "),
        "Review shared costs and revenue",
        link("Financials"),
        true,
      );
    if (ledger) {
      if (ledger.zeroHours)
        add(
          "Costs",
          wo + " · " + ledger.zeroHours + " hours at zero cost",
          "Imported total only. No employee inferred.",
          "Verify dated labour rates",
          "/work-orders/view?id=" + w.id + "&tab=time",
          true,
        );
      const drift = (
        data: Record<number, string>,
        entries: { id: number; value: string }[],
      ) => {
        const current = new Map(entries.map((e) => [e.id, e.value]));
        return Object.entries(data).filter(([id, v]) => current.get(+id) !== v)
          .length;
      };
      const changed =
        drift(
          ledger.materials,
          w.materials.map((m) => ({ id: m.id, value: materialCostKey(m) })),
        ) +
        drift(
          ledger.time,
          w.time.map((t) => ({ id: t.id, value: timeCostKey(t) })),
        );
      if (changed)
        add(
          "Costs",
          wo,
          changed + " imported entries changed or missing",
          "Reconcile original ledger",
          link("Financials"),
          true,
        );
      const visible = w.materials.filter(
        (m) =>
          Object.hasOwn(ledger.materials, m.id) && m.qty !== 0 && !m.unitCost,
      ).length;
      if (visible !== ledger.zeroItems)
        add(
          "Costs",
          wo,
          ledger.zeroItems +
            " original gaps · " +
            visible +
            " visible on imported lines",
          "Verify historical count",
          href,
          true,
        );
    }
    for (const m of w.materials) {
      const vendor = m.vendor?.trim(),
        po = m.orderRef?.trim(),
        bill = m.vendorInvoice?.trim();
      const missing = m.qty !== 0 && !m.unitCost;
      const outside = ledger && !Object.hasOwn(ledger.materials, m.id);
      if (outside && m.qty === 0)
        add(
          "Costs",
          m.item || "Unnamed material",
          [
            wo,
            "Material " + m.id,
            vendor || "Supplier unknown",
            "Outside imported ledger · Qty 0",
          ].join(" · "),
          "Verify quantity and source",
          href,
          true,
        );
      if (missing)
        add(
          "Costs",
          m.item || "Unnamed material",
          [
            wo,
            "Material " + m.id,
            vendor || "Supplier unknown",
            "Qty " + m.qty + (outside ? " · Outside imported ledger" : ""),
            po ? "PO " + po : "PO unconfirmed",
            bill ? "Bill " + bill : "Bill unconfirmed",
          ].join(" · "),
          m.qty < 0 ? "Verify credit cost" : "Verify unit cost",
          href,
          true,
        );
      if (m.type !== "Subtrade") continue;
      const id = w.id + "|" + (vendor?.toLowerCase() || "");
      const v = vendors.get(id) || {
        vendor: vendor || "",
        wo: w.id,
        lines: 0,
        po: new Set<string>(),
        bill: new Set<string>(),
        missing: 0,
      };
      v.lines++;
      if (po) v.po.add(po);
      if (bill) v.bill.add(bill);
      if (missing) v.missing++;
      vendors.set(id, v);
    }
  }
  for (const v of vendors.values()) {
    const matches = packages.filter(
      (t) =>
        v.vendor && key(t.vendor) === key(v.vendor) && (!t.wo || t.wo === v.wo),
    );
    const refs = (kind: string) =>
      new Set(
        matches.flatMap((t) =>
          t.docs
            .filter((d) => d.kind === kind && !d.voidReason)
            .map((d) => key(d.ref)),
        ),
      );
    const orders = refs("Award / PO"),
      bills = new Set([...refs("Bill"), ...refs("Credit")]);
    const unlinked = [
      ...[...v.po].filter((x) => !orders.has(key(x))).map((x) => "PO " + x),
      ...[...v.bill].filter((x) => !bills.has(key(x))).map((x) => "Bill " + x),
    ];
    const gaps = [
      !v.vendor
        ? "Identify supplier"
        : !matches.length
          ? "Review package candidate"
          : matches.length > 1
            ? "Confirm scope"
            : null,
      v.missing ? v.missing + " unpriced" : null,
      !v.po.size ? "Check PO" : null,
      !v.bill.size ? "Check bill" : null,
      unlinked.length ? "Match " + unlinked.join(", ") : null,
    ].filter(Boolean);
    if (gaps.length)
      add(
        "Subtrades",
        v.vendor || "Unknown supplier",
        "WO " +
          v.wo +
          " · " +
          v.lines +
          " actual lines · " +
          v.po.size +
          " PO refs · " +
          v.bill.size +
          " bill refs",
        gaps.join(" · "),
        link("Subtrades&vendor=" + encodeURIComponent(v.vendor)),
        v.missing > 0,
      );
  }
  for (const t of packages) {
    const b = tradeBalance(t);
    const expired = !!t.insurance && t.insurance <= today;
    const issues = [
      b.warning,
      !t.agreement?.trim() && "Contract reference missing",
      !t.insurance
        ? "Verify insurance"
        : expired
          ? "Insurance due or expired · " + t.insurance
          : t.insurance <= shift(today, 30) &&
            "Insurance expires " + t.insurance,
      !t.clearance && "Review WorkSafeBC clearance",
      t.docs.filter(
        (d) =>
          !d.voidReason &&
          !d.file &&
          ["Quote", "Award / PO", "Bill", "Credit"].includes(d.kind),
      ).length > 0 && "Check supporting files",
      !t.owner && "Assign owner",
      t.due && t.due < today && t.next && "Follow up overdue",
      b.payable > 0 && "Check outstanding balance",
      b.held > 0 && "Check holdback",
      ...compareTrade(t, work)
        .filter((x) => x.difference !== 0)
        .map(
          (x) =>
            x.ref +
            " · " +
            (!x.count
              ? "no match"
              : x.difference == null
                ? "price unverified"
                : "variance " + money2(x.difference / 100)),
        ),
    ].filter(Boolean);
    if (issues.length)
      add(
        "Subtrades",
        t.vendor + " · " + t.scope,
        "Committed " +
          money2(b.committed / 100) +
          " · Net bills " +
          money2(b.billed / 100) +
          " · Recorded payments " +
          money2(b.payment / 100) +
          " · Held " +
          money2(b.held / 100),
        issues.join(" · "),
        link("Subtrades"),
        !!b.warning || expired || !!(t.due && t.due < today && t.next),
      );
  }
  const units = (p.desk || []).filter((x) => x.kind === "Equipment");
  for (const x of units) {
    const releaseBy =
      !received(x) &&
      !x.po &&
      x.required &&
      validDay(x.required) &&
      x.lead &&
      +x.lead > 0
        ? shift(x.required, -Math.min(3650, Math.ceil(+x.lead)))
        : "";
    const late =
      !received(x) &&
      !!(
        (x.eta && x.eta < today) ||
        (x.required &&
          (x.required <= today || (x.eta && x.eta > x.required))) ||
        (releaseBy && releaseBy <= today)
      );
    const issues = [
      !x.owner && "Assign owner",
      ...(received(x)
        ? [
            !x.model && "Model",
            !x.serial && "Serial number",
            !x.startup && "Startup date",
            !x.proof && "Closeout evidence",
          ]
        : [
            !x.po && (releaseBy ? "Confirm release by " + releaseBy : "PO"),
            !x.required && "Required date",
            !x.eta ? "Request ETA" : !x.confirmed ? "Confirm ETA" : "",
            late && "Check delivery risk",
          ]),
    ].filter(Boolean);
    if (issues.length)
      add(
        "Equipment",
        x.title,
        [
          x.party,
          x.po && "PO " + x.po,
          x.state,
          x.eta && "ETA " + x.eta,
          x.required && "Required " + x.required,
          x.owner,
        ]
          .filter(Boolean)
          .join(" · "),
        issues.join(" · "),
        link("Delivery&focus=" + encodeURIComponent(x.id)),
        late,
      );
  }
  const current = [...new Map((events || []).map((x) => [x.root, x])).values()];
  for (const x of current.filter(
    (x) =>
      x.kind === "Reference" &&
      equipmentReference(x.subject) &&
      !current.some(
        (y) =>
          y.kind === "Equipment" && x.wo === y.wo && x.subject === y.subject,
      ),
  )) {
    if (
      !units.some(
        (u) =>
          u.title.toLowerCase() === x.subject.toLowerCase() &&
          (!u.wo || +u.wo === x.wo),
      )
    )
      add(
        "Equipment",
        x.subject,
        "WO " + x.wo + " · " + x.ref,
        "Verify source before tracking",
        link("Delivery&source=" + x.root),
      );
  }
  for (const x of current.filter(
    (x) =>
      x.kind === "Equipment" &&
      !["Delivered", "Installed", "Commissioned", "Closed"].includes(x.stage),
  )) {
    const late = !!x.due && x.due < today;
    if (!x.due || late || !x.owner)
      add(
        "Equipment",
        x.subject,
        ["WO " + x.wo, x.stage, x.ref, x.due, x.owner]
          .filter(Boolean)
          .join(" · "),
        [
          late ? "Check overdue site record" : !x.due ? "Confirm date" : "",
          !x.owner && "Assign owner",
        ]
          .filter(Boolean)
          .join(" · "),
        link("Site&panel=Log&record=" + x.root),
        late,
      );
  }
  const ifc = (p.desk || []).filter(
    (x) =>
      x.kind === "Link" &&
      x.state === "IFC" &&
      x.rev?.trim() &&
      safeURL(x.url || ""),
  );
  if (events)
    for (const w of work) {
      const issued = issuedIFC(current, w.id);
      if (!issued)
        add(
          "Documents",
          "WO " + w.id + " · IFC",
          ifc.some((x) => !x.wo || +x.wo === w.id)
            ? "Office revision linked · field issue unconfirmed"
            : "No current issued IFC found in site log",
          "Check revision and field issue",
          link("Site&panel=Drawings"),
          true,
        );
    }
  for (const section of sections) {
    const docs = (p.followUps || []).filter(
      (x) => x.om && x.category === section,
    );
    if (!docs.length)
      add(
        "Documents",
        section,
        "O&M · No review recorded",
        "Check required documents",
        link("O%26M"),
      );
    for (const d of docs)
      if (
        !complete(d) ||
        (d.status === "Accepted" && !d.ref?.trim() && !d.source?.trim())
      )
        add(
          "Documents",
          section + " · " + d.subject,
          [d.status, d.party, d.due].filter(Boolean).join(" · "),
          complete(d) ? "Verify acceptance evidence" : "Follow up",
          link("O%26M"),
          !!d.due && d.due < today,
        );
  }
  return rows.sort((a, b) => Number(b.priority) - Number(a.priority));
}
