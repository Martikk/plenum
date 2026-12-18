"use client";
import Link from "next/link";
import {
  useState,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import { PERSONAS, useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { apiEnabled, operations, files } from "@/lib/api";
import {
  money2,
  ymd,
  projectRollup,
  economics,
  deriveStatus,
  invoiceSubtotal,
} from "@/lib/logic";
import {
  flows,
  latest,
  remaining,
  sections,
  validate,
  type Section,
  type Entry,
  type Fields,
} from "@/lib/operations";
import { payPeriod, PAY_RATE, DEFAULT_PAY_CODES } from "@/lib/payroll";
import { downloadCSV } from "@/lib/csv";
import { daysBetween } from "@/lib/planning";
import { RefreshCw, ArrowUpRight, CheckCircle2 } from "lucide-react";
import Routes from "./routes";
import Takeoff from "./takeoff";
import "./style.css";
type View = Section | "Routes" | "Overview" | "Takeoff";
const title: Record<View, string> = {
  Overview: "Today’s exceptions",
  Supply: "Purchasing & inventory",
  Fleet: "Fleet service",
  Sales: "Sales pipeline",
  Assets: "Equipment & capital plan",
  Projects: "Construction control",
  Maintenance: "Contract renewals",
  Documents: "Document control",
  Time: "Payroll review",
  Safety: "Safety & compliance",
  Inspections: "Trade inspections",
  Estimates: "Quote assemblies",
  Routes: "Route review",
  Takeoff: "Drawing takeoff",
};
const today = () => ymd(new Date());
const cash = (n: number) => money2(Math.round(n * 100) / 100);
const wo = (id: number) => (
  <Link className="text-primary" href={"/work-orders/view?id=" + id}>
    #{id}
  </Link>
);
const numberFields =
  "Quantity UnitCost Subtotal Odometer Cost NextKm Minimum Amount Hours Rate Markup Year File Charge Life Acquisition".split(
    " ",
  );
const dates = "Date Due Warranty Expected".split(" ");
const options: Record<string, string[]> = {
  Publish: ["No", "Yes"],
  Condition: ["Good", "Monitor", "Repair", "Replace"],
  Result: ["Pass", "Follow-up", "Failed"],
  Category: [
    "Certification",
    "Tool calibration",
    "Permit",
    "Safety meeting",
    "Incident",
    "Insurance",
  ],
  Stage: [
    "New",
    "Qualified",
    "Proposal",
    "Negotiating",
    "Won",
    "Lost",
    "Deferred",
  ],
};
const names: Record<string, string> = {
  Life: "Useful life · years",
  Acquisition: "Installed cost · CAD",
  RFQ: "Request reference",
  UnitCost: "Unit cost · CAD",
  NextKm: "Service at km",
  Odometer: "Odometer · km",
  File: "Work order file ID",
  Amount: "Amount · CAD",
  Markup: "Parts markup %",
  Publish: "Publish in customer portal",
  Warranty: "Contractor warranty ends",
  Minimum: "Reorder point",
  Rate: "Hourly rate · CAD",
  PO: "Order reference",
  Source: "From location",
  Destination: "To location",
  Charge: "Charge · lb",
};
function Table({
  heads,
  rows,
  empty = "Nothing recorded yet.",
}: {
  heads: string[];
  rows: ReactNode[][];
  empty?: string;
}) {
  const [filter, set] = useState("");
  const [page, go] = useState(0);
  const size = 50;
  const shown = !filter
    ? rows
    : rows.filter(
        (row) =>
          row.some(
            (x) =>
              (typeof x === "string" || typeof x === "number") &&
              String(x).toLowerCase().includes(filter.toLowerCase()),
          ) || !filter,
      );
  const start =
    Math.min(page, Math.max(0, Math.ceil(shown.length / size) - 1)) * size;
  return (
    <div className="card overflow-hidden">
      {rows.length > 5 && (
        <div className="px-3 py-2">
          <input
            type="search"
            className="field"
            placeholder="Filter rows"
            aria-label={"Filter " + heads[0]}
            value={filter}
            onChange={(e) => {
              go(0);
              set(e.target.value);
            }}
          />
        </div>
      )}
      {rows.length > size && (
        <div className="flex items-center gap-2 flex-wrap px-3 pb-2 text-sm">
          <span aria-live="polite" className="mr-auto">
            {shown.length ? start + 1 : 0}–
            {Math.min(start + size, shown.length)} of {shown.length}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!start}
            onClick={() => go(start / size - 1)}
          >
            Previous rows
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={start + size >= shown.length}
            onClick={() => go(start / size + 1)}
          >
            Next rows
          </button>
        </div>
      )}
      <div key={start} className="overflow-auto max-h-[52vh]">
        <table className="od-table">
          <thead>
            <tr>
              {heads.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.slice(start, start + size).map((r, i) => (
              <tr key={i}>
                {r.map((x, j) => (
                  <td key={j}>{x}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && (
          <p className="p-4 text-ink-3">
            {filter ? "No matching rows" : empty}
          </p>
        )}
      </div>
    </div>
  );
}
export default function Desk() {
  const can = useCan(),
    [view, set] = useState<View>("Overview");
  useEffect(() => {
    const a = new URLSearchParams(location.search).get("area") as Section;
    if (sections.includes(a) && a !== "Time") set(a);
  }, []);
  if (!can("office.records")) return <p>Office access required.</p>;
  return (
    <div className="od p-4 md:p-6">
      <div className="flex items-baseline justify-between flex-wrap mb-4">
        <h1 className="text-2xl font-semibold">Operations desk</h1>
        <span className="text-ink-2 text-sm">
          {today()} · CAD ·{" "}
          {apiEnabled ? "Company workspace" : "Demo · this browser"}
        </span>
      </div>
      <nav aria-label="Operations tools" className="flex flex-wrap gap-1 mb-5">
        {(["Overview", "Routes", ...sections, "Takeoff"] as View[])
          .filter((k) => k !== "Time" || can("payroll.approve"))
          .map((k) => (
            <button
              key={k}
              className="od-tab"
              aria-pressed={view === k}
              onClick={() => set(k)}
            >
              {k === "Supply"
                ? "Inventory & POs"
                : k === "Time"
                  ? "Payroll"
                  : k}
            </button>
          ))}
      </nav>
      {view === "Routes" ? (
        <Routes />
      ) : view === "Takeoff" ? (
        <Takeoff />
      ) : view === "Overview" ? (
        <Overview />
      ) : (
        <Workspace key={view} area={view} />
      )}
    </div>
  );
}
function Overview() {
  const s = useStore(),
    todayISO = today();
  const rows: ReactNode[][] = [];
  for (const w of s.workOrders) {
    if (
      w.kind === "WO" &&
      w.billType === "Billable" &&
      (w.closed || deriveStatus(w) === "Complete") &&
      !s.invoices.some((i) => i.woId === w.id && i.status !== "Cancelled")
    )
      rows.push(["Completed without invoice", w.id, w.name, wo(w.id)]);
    if (w.materials.some((m) => m.unitCost == null))
      rows.push(["Material cost missing", w.id, w.name, wo(w.id)]);
    if (
      w.kind === "QO" &&
      w.quoteStatus === "Sent" &&
      w.validUntil &&
      w.validUntil < todayISO
    )
      rows.push(["Quote expired", w.id, w.validUntil, wo(w.id)]);
  }
  for (const i of s.issues)
    if (!i.quoteId && !i.resolvedAt)
      rows.push([
        "Review finding",
        i.id,
        i.title,
        <Link key={i.id} href={"/issues?id=" + i.id}>
          Review →
        </Link>,
      ]);
  return (
    <>
      <h2>{title.Overview}</h2>
      <p className="od-note">
        Loaded jobs and issues · review before billing or quoting
      </p>
      <Table
        heads={["Needs review", "Record", "Details", "Open"]}
        rows={rows}
        empty="No exceptions in loaded records."
      />
      <div className="flex gap-3 flex-wrap mt-5">
        {[
          "dispatch",
          "projects",
          "maintenance",
          "purchasing",
          "reconcile",
          "invoices",
          "exports",
        ].map((k) => (
          <Link key={k} href={"/" + k} className="btn capitalize">
            {k}
            <ArrowUpRight size={14} />
          </Link>
        ))}
      </div>
    </>
  );
}
function RecordPicker({
  name,
  list,
  value,
  onPick,
  required,
}: {
  name: string;
  list: string[][];
  value: string;
  onPick: (id: string) => void;
  required: boolean;
}) {
  const [query, search] = useState("");
  const matches = list.filter(([id, text]) =>
    (id + " " + text).toLowerCase().includes(query.toLowerCase().trim()),
  );
  const visible = matches.slice(0, 80);
  const selected = list.find(([id]) => id === value);
  if (selected && !visible.includes(selected)) visible.unshift(selected);
  return (
    <div className="space-y-1">
      <label className="label block">
        {names[name] || name}
        <input
          type="search"
          className="field"
          placeholder="Search name or ID"
          aria-label={"Search " + name}
          value={query}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
          onChange={(e) => {
            search(e.target.value);
            if (value) onPick("");
          }}
        />
      </label>
      <select
        aria-label={name}
        className="field"
        required={required}
        value={value}
        onChange={(e) => onPick(e.target.value)}
      >
        <option value="">Select…</option>
        {visible.map(([id, text]) => (
          <option key={id} value={id}>
            {text} · #{id}
          </option>
        ))}
      </select>
      <p className="od-note" aria-live="polite">
        {matches.length > 80
          ? "First 80 of " + matches.length + " · refine your search"
          : matches.length + " matches"}
      </p>
    </div>
  );
}
function Workspace({ area }: { area: Section }) {
  const s = useStore(),
    can = useCan(),
    manager = can(area === "Time" ? "payroll.approve" : "invoices.approve");
  const [rows, load] = useState<Entry[]>([]),
    [ready, setReady] = useState(false),
    [busy, lock] = useState(false),
    [error, fail] = useState(""),
    [message, note] = useState("");
  const [action, pick] = useState(Object.keys(flows[area])[0]),
    [fields, set] = useState<Fields>({});
  const key = "plenum-office-demo-" + area;
  const refresh = useCallback(async () => {
    setReady(false);
    fail("");
    try {
      load(
        apiEnabled
          ? await operations.load(area)
          : JSON.parse(localStorage.getItem(key) || "[]"),
      );
      setReady(true);
    } catch (e) {
      fail((e as Error).message);
    }
  }, [area, key]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  async function save(verb: string, values: Fields) {
    if (busy || !ready) return;
    lock(true);
    fail("");
    note("");
    try {
      if (
        !apiEnabled &&
        area === "Time" &&
        verb === "Approve" &&
        +values.Employee === PERSONAS[s.persona].personId
      )
        throw Error("Self approval is unavailable");
      const f = validate(rows, area, verb, values, manager);
      const entry = apiEnabled
        ? await operations.save(area, rows.length, verb, f)
        : {
            area,
            id: rows.length + 1,
            action: verb,
            fields: f,
            at: new Date().toISOString(),
            by: s.persona,
          };
      const next = [...rows, entry];
      if (!apiEnabled) localStorage.setItem(key, JSON.stringify(next));
      load(next);
      set({});
      note(verb + " recorded · #" + entry.id);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const choices = useMemo<Record<string, string[][]>>(() => {
    const sites = new Map(s.buildings.map((b) => [b.id, b.name]));
    const clients = new Map(s.orgs.map((o) => [o.id, o.name]));
    return {
      Equipment: (area === "Assets" || area === "Inspections"
        ? s.equipment
        : []
      ).map((e) => [
        String(e.id),
        e.tag + " · " + (sites.get(e.buildingId) || e.type),
      ]),
      Customer: s.orgs.map((o) => [String(o.id), o.name]),
      Project: s.projects.map((p) => [String(p.id), p.name]),
      WorkOrder: s.workOrders
        .filter((w) => w.kind === "WO")
        .map((w) => [String(w.id), "#" + w.id + " " + w.name]),
      Contract: s.contracts
        .filter((c) => c.active && c.type === "Maintenance")
        .map((c) => [
          String(c.id),
          "#" + c.id + " " + c.type + " · " + clients.get(c.orgId),
        ]),
    };
  }, [
    area,
    s.buildings,
    s.orgs,
    s.equipment,
    s.projects,
    s.workOrders,
    s.contracts,
  ]);
  function choose(verb: string, data: Fields = {}) {
    pick(verb);
    set(data);
    fail("");
    note("");
  }
  const editor = area !== "Time" && (
    <aside className="card p-4 self-start space-y-3">
      <h3 className="font-semibold">Record activity</h3>
      <select
        aria-label="Action"
        className="field"
        value={action}
        onChange={(e) => choose(e.target.value)}
      >
        {Object.keys(flows[area])
          .filter((k) => manager || !["Approve", "Match bill"].includes(k))
          .map((k) => (
            <option key={k}>{k}</option>
          ))}
      </select>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save(action, fields);
        }}
      >
        {flows[area][action].split(" ").map((token) => {
          const name = token.replace("?", ""),
            list = choices[name] ?? options[name]?.map((x) => [x, x]);
          const props = {
            required: !token.endsWith("?"),
            value: fields[name] ?? "",
            className: "field",
            onChange: (e: { target: { value: string } }) =>
              set({ ...fields, [name]: e.target.value }),
          };
          if (list && list.length > 150)
            return (
              <RecordPicker
                key={action + name}
                name={name}
                list={list}
                required={props.required}
                value={props.value}
                onPick={(v) => set({ ...fields, [name]: v })}
              />
            );
          return (
            <label key={name}>
              <span className="label block mb-1">
                {names[name] || name}
                {!props.required ? " (optional)" : ""}
              </span>
              {list ? (
                <select {...props}>
                  <option value="">Select…</option>
                  {list
                    .filter(
                      ([v]) => name !== "Publish" || manager || v === "No",
                    )
                    .map(([v, t]) => (
                      <option value={v} key={v}>
                        {t}
                      </option>
                    ))}
                </select>
              ) : (
                <input
                  {...props}
                  type={
                    dates.includes(name)
                      ? "date"
                      : numberFields.includes(name)
                        ? "number"
                        : "text"
                  }
                  step={name === "Year" || name === "File" ? 1 : "0.01"}
                  min={numberFields.includes(name) ? 0 : undefined}
                  maxLength={250}
                />
              )}
            </label>
          );
        })}
        {action === "Assembly" && (
          <strong>
            Before tax ·{" "}
            {cash(
              (+fields.Quantity *
                +fields.UnitCost *
                (1 + Number(fields.Markup || 0) / 100) || 0) +
                (+fields.Hours * +fields.Rate || 0),
            )}
          </strong>
        )}
        {action === "Issue" && area === "Documents" && (
          <p>Records a handoff only. No email is sent.</p>
        )}
        <button
          className="btn btn-primary justify-center"
          disabled={!ready || busy}
        >
          {busy ? "Saving…" : "Save " + action.toLowerCase()}
        </button>
      </form>
    </aside>
  );
  return (
    <>
      <header className="flex items-center justify-between gap-3 mb-3">
        <h2>{title[area]}</h2>
        <button className="btn" disabled={busy} onClick={refresh}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </header>
      {error && (
        <p
          role="alert"
          className="card p-3 mb-3"
          style={{ color: "var(--danger)" }}
        >
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="flex gap-2 items-center mb-3 text-sm">
          <CheckCircle2 size={16} />
          {message}
        </p>
      )}
      <div className={editor ? "od-layout" : ""}>
        <div className="min-w-0 space-y-4">
          {ready && <Summary {...{ area, rows, save, choose, busy }} />}
          {area !== "Time" && ready && (
            <>
              <h3 className="font-semibold mt-4">Activity · {rows.length}</h3>
              <Table
                heads={["Event", "Details", "By", "Recorded"]}
                rows={rows
                  .slice()
                  .reverse()
                  .map((e) => [
                    e.action,
                    Object.entries(e.fields)
                      .map(([k, v]) => k + " " + v)
                      .join(" · "),
                    e.by,
                    new Date(e.at).toLocaleString(),
                  ])}
              />
            </>
          )}
        </div>
        {editor}
      </div>
    </>
  );
}

type Props = {
  area: Section;
  rows: Entry[];
  save: (verb: string, f: Fields) => Promise<void>;
  choose: (verb: string, f?: Fields) => void;
  busy: boolean;
};
function Summary({ area, rows, choose, save, busy }: Props) {
  const s = useStore(),
    day = today(),
    [offset, shift] = useState(0),
    [rates, rate] = useState<Fields>({}),
    [problem, warn] = useState("");
  const can = useCan();
  const edit = (verb: string, f: Fields) => (
    <button className="btn btn-sm" onClick={() => choose(verb, f)}>
      {verb}
    </button>
  );
  const due = (date?: string) => {
    if (!date) return "—";
    const diff = daysBetween(day, date);
    return diff < 0
      ? "Overdue · " + date
      : diff < 1
        ? "Today"
        : date + " · " + diff + " days";
  };
  if (area === "Supply") {
    const bins = new Map<string, Fields>();
    for (const { fields: f } of rows)
      for (const loc of [f.Source, f.Destination])
        if (loc) bins.set(JSON.stringify([loc, f.SKU]), { loc, sku: f.SKU });
    return (
      <>
        <p className="od-note">
          Use one PO per line. Receiving adds stock. Issues track movement only.
          Record job costing in Work Orders.
        </p>
        <h3>Supplier comparison</h3>
        <Table
          heads={[
            "Request",
            "Item",
            "Due",
            "Supplier",
            "Total",
            "Delivery",
            "Next step",
          ]}
          rows={rows
            .filter(
              (e) =>
                e.action === "Request" &&
                !rows.some(
                  (r) => r.action === "Order" && r.fields.RFQ === e.fields.RFQ,
                ),
            )
            .flatMap(({ fields: f }) => {
              const bids = rows
                .filter((e) => e.action === "Bid" && e.fields.RFQ === f.RFQ)
                .sort((a, b) => +a.fields.UnitCost - +b.fields.UnitCost);
              const header: ReactNode[] = [
                f.RFQ,
                f.Quantity + " × " + f.SKU,
                due(f.Due),
                f.Owner,
                "—",
                "—",
                edit("Bid", { RFQ: f.RFQ }),
              ];
              return [
                header,
                ...bids.map(({ fields: b }) => [
                  f.RFQ,
                  f.SKU,
                  "",
                  b.Supplier,
                  cash(+b.UnitCost * +f.Quantity),
                  b.Expected,
                  edit("Order", { ...f, ...b }),
                ]),
              ];
            })}
          empty="No open requests. Start with Request or create an order directly."
        />
        <h3>Stock by location</h3>
        <Table
          heads={[
            "SKU",
            "Location",
            "On hand",
            "Minimum",
            "To replenish",
            "Action",
          ]}
          rows={[...bins.values()].map(({ loc, sku }) => {
            const qty = Number(remaining(rows, sku, loc).toFixed(2)),
              min = Number(
                rows
                  .filter(
                    (e) =>
                      e.action === "Minimum" &&
                      e.fields.SKU === sku &&
                      e.fields.Source === loc,
                  )
                  .at(-1)?.fields.Minimum || 0,
              );
            return [
              sku,
              loc,
              qty,
              min,
              Math.max(0, min - qty).toFixed(2),
              qty < min
                ? edit("Order", {
                    SKU: sku,
                    Destination: loc,
                    Quantity: String(+(min - qty).toFixed(2)),
                  })
                : edit("Transfer", { SKU: sku, Source: loc }),
            ];
          })}
        />
        <h3>Purchase orders</h3>
        <Table
          heads={[
            "Order",
            "Supplier",
            "Item",
            "Received",
            "Before tax",
            "Next",
          ]}
          rows={rows
            .filter((e) => e.action === "Order")
            .map(({ fields: f }) => {
              const po = rows.filter((e) => e.fields.PO === f.PO),
                qty =
                  po
                    .filter((e) => e.action === "Receive")
                    .reduce(
                      (v, e) => v + Math.round(+e.fields.Quantity * 100),
                      0,
                    ) / 100;
              const amount = Math.round(+f.Quantity * +f.UnitCost * 100) / 100;
              return [
                f.PO,
                f.Supplier,
                f.SKU,
                qty + " / " + f.Quantity,
                cash(amount),
                po.some((e) => e.action === "Match bill")
                  ? "Matched"
                  : qty < +f.Quantity
                    ? edit("Receive", {
                        PO: f.PO,
                        Quantity: (+f.Quantity - qty).toFixed(2),
                      })
                    : can("invoices.approve")
                      ? edit("Match bill", {
                          PO: f.PO,
                          Quantity: f.Quantity,
                          Subtotal: String(amount),
                        })
                      : "Awaiting review",
              ];
            })}
        />
      </>
    );
  }
  if (area === "Fleet")
    return (
      <Table
        heads={[
          "Vehicle",
          "Last km",
          "Recorded costs",
          "Next service",
          "Due",
          "Action",
        ]}
        rows={latest(rows, "Vehicle").map(({ fields: f }) => {
          const history = rows.filter((e) => e.fields.Vehicle === f.Vehicle),
            service = history
              .filter((e) => e.action === "Service")
              .at(-1)?.fields;
          const km = service ? +service.NextKm - Number(f.Odometer) : null;
          return [
            f.Vehicle,
            f.Odometer,
            cash(history.reduce((sum, e) => sum + Number(e.fields.Cost), 0)),
            km == null
              ? "Set interval"
              : km <= 0
                ? "Service now"
                : km + " km left",
            due(service?.Due),
            edit("Service", { Vehicle: f.Vehicle, Odometer: f.Odometer }),
          ];
        })}
      />
    );
  if (area === "Sales") {
    const deals = latest(rows, "Opportunity");
    return (
      <>
        <p className="od-note">
          Open pipeline ·{" "}
          {cash(
            deals
              .filter((d) => !["Won", "Lost"].includes(d.fields.Stage))
              .reduce((sum, e) => sum + Number(e.fields.Amount), 0),
          )}{" "}
          · <Link href="/issues">Review field findings →</Link>
        </p>
        <Table
          heads={[
            "Deal",
            "Customer",
            "Owner",
            "Stage",
            "Value",
            "Next contact",
            "Update",
          ]}
          rows={deals.map(({ fields: f }) => [
            f.Opportunity,
            s.orgs.find((o) => o.id === +f.Customer)?.name,
            f.Owner,
            f.Stage,
            cash(+f.Amount),
            due(f.Due),
            edit("Opportunity", f),
          ])}
        />
      </>
    );
  }
  if (area === "Assets") {
    const byUnit = new Map<number, typeof s.workOrders>();
    for (const w of s.workOrders)
      if (w.kind === "WO")
        for (const id of new Set(w.equipmentIds ?? [])) {
          const jobs = byUnit.get(id) ?? [];
          jobs.push(w);
          byUnit.set(id, jobs);
        }
    const contracts = new Map(s.contracts.map((c) => [c.id, c]));
    const sites = new Map(s.buildings.map((b) => [b.id, b.name]));
    const plans = new Map(rows.map((r) => [+r.fields.Equipment, r.fields]));
    return (
      <>
        <p className="od-note">
          Direct cost on loaded service jobs. Shared jobs are excluded from unit
          costs. ¹ Installation year plus your useful life assumption. Published
          proposals appear in Capital plan.
        </p>
        <Table
          heads={[
            "Unit",
            "Building",
            "Age",
            "Replacement year¹",
            "Installed + service",
            "Service jobs",
            "Direct cost",
            "Plan",
            "Review",
          ]}
          rows={s.equipment.map((e) => {
            const jobs = byUnit.get(e.id) ?? [],
              single = jobs.filter((w) => w.equipmentIds.length === 1);
            const amounts = single.map((w) => {
              const c = contracts.get(w.contractId);
              if (!c) return null;
              const a = economics(w, c, s.people, []).actual;
              return a.missingCost ? null : a.totalCostPst;
            });
            const f = plans.get(e.id);
            return [
              e.tag + " · " + e.type,
              sites.get(e.buildingId),
              e.installedYear
                ? new Date().getFullYear() - e.installedYear
                : "—",
              f?.Life && e.installedYear
                ? e.installedYear + Number(f.Life)
                : "—",
              f?.Acquisition && !amounts.includes(null)
                ? cash(
                    +f.Acquisition +
                      amounts.reduce<number>((n, v) => n + (v ?? 0), 0),
                  )
                : "—",
              jobs.length + (single.length !== jobs.length ? " · shared" : ""),
              amounts.includes(null)
                ? "Check costs"
                : cash(amounts.reduce<number>((n, v) => n + (v ?? 0), 0)),
              f ? f.Year + " · " + cash(+f.Amount) + " · " + f.Condition : "—",
              edit("Plan", { Equipment: String(e.id), ...f, Publish: "No" }),
            ];
          })}
        />
      </>
    );
  }
  if (area === "Projects")
    return (
      <>
        <p className="od-note">
          Forecast uses project cost plans. Site logs and commitment entries
          below are a separate register for review.
        </p>
        <Table
          heads={[
            "Project",
            "Issued",
            "Direct cost",
            "Cost to finish",
            "Overdue items",
            "Plan",
          ]}
          rows={s.projects.map((p) => {
            const r = projectRollup(p, s);
            return [
              p.name,
              cash(r.invoiced),
              r.incomplete || r.missing ? "Check costs" : cash(r.cost),
              p.forecast?.length
                ? cash(
                    p.forecast.reduce(
                      (n, f) => n + f.remaining + f.committed,
                      0,
                    ),
                  )
                : "—",
              p.register?.filter(
                (x) =>
                  x.due &&
                  x.due < day &&
                  ["Open", "Submitted"].includes(x.state),
              ).length ?? 0,
              <Link key={p.id} href={"/projects?id=" + p.id}>
                Open →
              </Link>,
            ];
          })}
        />
      </>
    );
  const target = s.settings.renewalMargin ?? 0.3;
  if (area === "Maintenance")
    return (
      <>
        <p className="od-note">
          Active maintenance contracts · loaded jobs only · issued revenue
          before GST less direct cost. Renewal offer uses a{" "}
          {Number((target * 100).toFixed(1))}% target gross margin over the same
          scope.
        </p>
        <Table
          heads={[
            "Contract",
            "End",
            "SLA",
            "Revenue",
            "Cost",
            "Margin",
            "Renewal stage",
            "Next step",
          ]}
          rows={s.contracts
            .filter((c) => c.active && c.type === "Maintenance")
            .sort((a, b) => (a.end || "z").localeCompare(b.end || "z"))
            .map((c) => {
              const renewal = rows
                .filter((r) => r.fields.Contract === String(c.id))
                .at(-1)?.fields;
              const jobs = s.workOrders.filter(
                (w) => w.kind === "WO" && w.contractId === c.id,
              );
              const rev = s.invoices
                .filter(
                  (i) =>
                    jobs.some((w) => w.id === i.woId) &&
                    ["Sent", "Paid"].includes(i.status),
                )
                .reduce((v, i) => v + invoiceSubtotal(i), 0);
              const costs = jobs.map(
                  (w) => economics(w, c, s.people, []).actual,
                ),
                cost = costs.reduce((v, x) => v + x.totalCostPst, 0),
                unknown = costs.some((x) => x.missingCost);
              return [
                "#" +
                  c.id +
                  " " +
                  (s.orgs.find((o) => o.id === c.orgId)?.name || ""),
                due(c.end),
                c.responseTimeHrs ? c.responseTimeHrs + " h" : "—",
                cash(rev),
                unknown ? "Missing cost" : cash(cost),
                unknown || !rev
                  ? "—"
                  : (((rev - cost) / rev) * 100).toFixed(1) + "%",
                renewal
                  ? renewal.Stage +
                    " · " +
                    renewal.Owner +
                    " · " +
                    due(renewal.Due)
                  : "—",
                edit("Renewal", {
                  Contract: String(c.id),
                  Due: c.end || day,
                  Stage: "New",
                  Amount:
                    unknown || !cost ? "" : (cost / (1 - target)).toFixed(2),
                  ...renewal,
                }),
              ];
            })}
        />
      </>
    );
  if (area === "Documents")
    return (
      <>
        <p className="od-note">
          Register a work order file by ID. The newest submission supersedes
          earlier revisions. Issue records the recipient.
        </p>
        {problem && <p role="alert">{problem}</p>}
        <Table
          heads={["Document", "Revision", "Owner", "Status", "File", "Next"]}
          rows={latest(
            rows.filter((e) => e.action === "Submit"),
            "Document",
          ).map(({ fields: f }) => {
            const related = rows.filter(
                (e) =>
                  e.fields.Document === f.Document &&
                  e.fields.Revision === f.Revision,
              ),
              approved = related.some((e) => e.action === "Approve");
            return [
              f.Document,
              f.Revision,
              f.Owner,
              related.at(-1)?.action === "Issue"
                ? "Issued"
                : approved
                  ? "Approved"
                  : "Pending",
              <button
                key={f.File}
                className="btn"
                onClick={async () => {
                  try {
                    const a = document.createElement("a");
                    a.href = await files.url(+f.File);
                    a.download = f.Document + "-" + f.Revision;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
                  } catch (e) {
                    warn((e as Error).message);
                  }
                }}
              >
                File #{f.File}
              </button>,
              approved
                ? edit("Issue", f)
                : can("invoices.approve")
                  ? edit("Approve", f)
                  : "Awaiting approval",
            ];
          })}
        />
      </>
    );
  if (area === "Time") {
    const [from, to] = payPeriod(day, s.settings.payroll, offset);
    const lines = s.workOrders.flatMap((w) =>
      w.time
        .filter((t) => t.date && t.date >= from && t.date <= to)
        .map((t) => {
          const p = s.people.find((x) => x.id === t.personId);
          const input = {
            Employee: String(t.personId),
            WorkOrder: String(w.id),
            TimeID: String(t.id),
            Hours: String(t.hours),
            Type: t.type,
            Date: t.date!,
          };
          const last = rows
            .filter(
              (e) =>
                e.fields.WorkOrder === input.WorkOrder &&
                e.fields.TimeID === input.TimeID,
            )
            .at(-1);
          const valid =
            last?.action === "Approve" &&
            Object.entries(input).every(([k, v]) => last.fields[k] === v);
          const base = valid ? last.fields.Rate : rates[input.Employee] || "";
          const gross =
            Math.round(Number(base) * PAY_RATE[t.type] * t.hours * 100) / 100;
          return { p, t, w, input, base, gross, valid, last };
        }),
    );
    const approved = lines.filter((l) => l.valid);
    return (
      <>
        <div className="flex flex-wrap gap-3 items-center">
          <button className="btn" onClick={() => shift(offset - 1)}>
            Previous
          </button>
          {from} – {to}
          <button
            className="btn"
            disabled={offset >= 0}
            onClick={() => shift(offset + 1)}
          >
            Next
          </button>
          <button
            className="btn btn-primary"
            disabled={
              !approved.length || approved.some((l) => !l.p?.employeeNo)
            }
            onClick={() =>
              downloadCSV(
                "approved-time-" + from,
                [
                  "Employee number",
                  "Name",
                  "Work order",
                  "Time ID",
                  "Date",
                  "Code",
                  "Hours",
                  "Base rate",
                  "Multiplier",
                  "Gross CAD",
                  "Reviewer",
                ],
                approved.map(({ p, t, w, base, gross, last }) => [
                  p?.employeeNo,
                  p?.name,
                  w.id,
                  t.id,
                  t.date,
                  s.settings.payroll?.codes?.[t.type] ||
                    DEFAULT_PAY_CODES[t.type],
                  t.hours,
                  base,
                  PAY_RATE[t.type],
                  gross,
                  last?.by,
                ]),
              )
            }
          >
            Export approved
          </button>
        </div>
        <p className="od-note">
          {approved.length} approved ·{" "}
          {cash(approved.reduce((n, l) => n + l.gross, 0))} gross before
          deductions. Enter hourly pay per employee. Employee numbers required
          for export. Loaded work orders only.
        </p>
        <Table
          heads={[
            "Employee",
            "Date",
            "Job",
            "Hours",
            "Type",
            "Hourly CAD",
            "Gross",
            "Decision",
          ]}
          rows={lines.map(({ p, t, w, input, base, gross, valid, last }) => [
            p?.name || t.personId,
            t.date,
            wo(w.id),
            t.hours,
            t.type,
            valid ? (
              base
            ) : (
              <input
                key={t.id}
                className="field !w-24"
                type="number"
                min="0"
                step=".01"
                aria-label={"Hourly pay for " + p?.name + " on " + t.date}
                value={base}
                onChange={(e) =>
                  rate({ ...rates, [t.personId]: e.target.value })
                }
              />
            ),
            base ? cash(gross) : "—",
            <button
              key={t.id}
              className="btn btn-sm"
              disabled={busy || !(+base > 0)}
              onClick={() =>
                save(valid ? "Revoke" : "Approve", { ...input, Rate: base })
              }
            >
              {valid ? "Revoke · " + last?.by : "Approve"}
            </button>,
          ])}
        />
      </>
    );
  }
  if (area === "Safety")
    return (
      <Table
        heads={["Item", "Category", "Responsible", "Due", "Update"]}
        rows={latest(rows, "Item").map(({ fields: f }) => [
          f.Item,
          f.Category,
          f.Owner,
          due(f.Due),
          edit("Track", f),
        ])}
      />
    );
  if (area === "Estimates")
    return (
      <Table
        heads={["Assembly", "Parts", "Labour", "Before tax", "Adjust"]}
        rows={latest(rows, "Assembly").map(({ fields: f }) => {
          const parts =
              +f.Quantity * +f.UnitCost * (1 + Number(f.Markup) / 100),
            labour = +f.Hours * +f.Rate;
          return [
            f.Assembly,
            cash(parts),
            cash(labour),
            cash(parts + labour),
            edit("Assembly", f),
          ];
        })}
      />
    );
  return (
    <p className="od-note">
      Record test values with units. Use the equipment ID to connect readings
      across visits. <Link href="/issues">Open findings →</Link>
    </p>
  );
}
