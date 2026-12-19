"use client";
import {renewalGap} from "@/lib/launch-controls";
import {supplyReview} from "@/lib/supply-review";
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
import {
  apiEnabled,
  ensureArchive,
  operations,
  files,
  authorizeQbo,
} from "@/lib/api";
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
import { needsDecision, openChanges, splitAmounts } from "@/lib/operations";
import { PayImport, SupplierMatch } from "./controls";
import { replacementYear } from "@/lib/control-model";
import Finance from "./finance";
import { pendingPayroll, effectiveRate, feeSchedule } from "@/lib/operations";
import Routes from "./routes";
import Takeoff from "./takeoff";
import "./style.css";
type View = Section | "Routes" | "Overview" | "Takeoff";
const title: Record<View, string> = {
  Finance: "Financial Control Center",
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
  "Quantity UnitCost Subtotal Odometer Cost NextKm Minimum Amount Hours Rate Markup Year File Charge Life Acquisition Burden Litres Net Gross Deductions Tax EmployerCost Months".split(
    " ",
  );
const dates = "Date WorkDate Due Warranty Expected".split(" ");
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
  Shares: "Destination IDs and percentages",
  RequestID: "Request number",
  Tax: "Tax included in deductions · CAD",
  EmployerCost: "Additional employer contributions · CAD",
  Months: "Interval in months",
  Gross: "Provider gross · CAD",
  Net: "Provider net · CAD",
  Group: "Multi-line order reference",
  Target: "Destination project",
  EntryID: "Journal entry to reverse",
  Burden: "Employer burden %",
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
  const [hidden, hide] = useState<string[]>([]);
  const [sort, order] = useState({ index: -1, sign: 1 });
  const [filter, set] = useState("");
  const [page, go] = useState(0);
  const size = 50;
  const matching = !filter
    ? rows
    : rows.filter(
        (row) =>
          row.some(
            (x) =>
              (typeof x === "string" || typeof x === "number") &&
              String(x).toLowerCase().includes(filter.toLowerCase()),
          ) || !filter,
      );
  const readCell = (cell: ReactNode) =>
    typeof cell === "string" || typeof cell === "number" ? String(cell) : "";
  const shown =
    sort.index < 0
      ? matching
      : [...matching].sort((a, b) => {
          const x = readCell(a[sort.index]),
            y = readCell(b[sort.index]);
          const n = (s: string) => Number(s.replace(/[$,%]/g, ""));
          return (
            sort.sign *
            (x && y && Number.isFinite(n(x)) && Number.isFinite(n(y))
              ? n(x) - n(y)
              : x.localeCompare(y, "en", { numeric: true }))
          );
        });
  const start =
    Math.min(page, Math.max(0, Math.ceil(shown.length / size) - 1)) * size;
  return (
    <div className="card overflow-hidden">
      {heads.length > 4 && (
        <details className="px-3 py-2 text-sm">
          <summary className="cursor-pointer">
            Columns · {heads.length - hidden.length} / {heads.length}
          </summary>
          <div className="flex flex-wrap gap-3 py-2">
            {heads.slice(1).map((h) => (
              <label key={h}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(h)}
                  onChange={() =>
                    hide(
                      hidden.includes(h)
                        ? hidden.filter((x) => x !== h)
                        : [...hidden, h],
                    )
                  }
                />{" "}
                {h}
              </label>
            ))}
          </div>
        </details>
      )}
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
              {heads.map(
                (h, i) =>
                  !hidden.includes(h) && (
                    <th
                      key={h}
                      aria-sort={
                        sort.index === i
                          ? sort.sign === 1
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      {rows.some((r) => readCell(r[i])) ? (
                        <button
                          className="cursor-pointer"
                          onClick={() => {
                            order({
                              index: i,
                              sign: sort.index === i ? -sort.sign : 1,
                            });
                            go(0);
                          }}
                        >
                          {h}
                          {sort.index === i
                            ? sort.sign === 1
                              ? " ↑"
                              : " ↓"
                            : ""}
                        </button>
                      ) : (
                        h
                      )}
                    </th>
                  ),
              )}
            </tr>
          </thead>
          <tbody>
            {shown.slice(start, start + size).map((r, i) => (
              <tr key={i}>
                {r.map(
                  (x, j) => !hidden.includes(heads[j]) && <td key={j}>{x}</td>,
                )}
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
    [connection, status] = useState(""),
    [view, set] = useState<View>("Overview");
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (
      apiEnabled &&
      params.has("state") &&
      (params.has("code") || params.has("error"))
    ) {
      history.replaceState(null, "", location.pathname + "?area=Finance");
      set("Finance");
      status("Checking QuickBooks authorization…");
      if (!params.has("code")) status("Authorization cancelled");
      else
        void authorizeQbo({
          code: params.get("code")!,
          realmId: params.get("realmId") || "",
          state: params.get("state")!,
        })
          .then(() => status("QuickBooks connected"))
          .catch((e) => status(e.message));
      return;
    }
    const a = params.get("area") as Section;
    if (
      sections.includes(a) ||
      params.get("area") === "Takeoff" ||
      params.get("area") === "Routes"
    )
      set(a);
  }, []);
  if (
    (view === "Finance" && !can("invoices.approve")) ||
    (view === "Time" && !can("payroll.approve"))
  )
    return <Link href="/operations">Restricted view · Back to operations</Link>;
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
          .filter(
            (k) =>
              (k !== "Time" || can("payroll.approve")) &&
              (k !== "Finance" || can("invoices.approve")),
          )
          .map((k) => (
            <button
              key={k}
              className="od-tab"
              aria-pressed={view === k}
              onClick={() => {
                set(k);
                history.replaceState(
                  null,
                  "",
                  k !== "Overview" ? "?area=" + k : location.pathname,
                );
              }}
            >
              {k === "Supply"
                ? "Inventory & POs"
                : k === "Time"
                  ? "Payroll"
                  : k}
            </button>
          ))}
      </nav>
      {connection && (
        <p role="status" className="my-2">
          {connection}
        </p>
      )}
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
      if (
        !apiEnabled &&
        f.RequestID &&
        rows.find((e) => e.id === +f.RequestID)?.by === s.persona
      )
        throw Error("Another approver must decide this request");
      if (
        f.Shares &&
        [...splitAmounts(f).keys()].some(
          (id) => !s.projects.some((p) => p.id === id),
        )
      )
        throw Error("Unknown project");

      if (area === "Time" && verb === "Close through") {
        const pending = pendingPayroll(rows, s.workOrders, f.Date);
        if (pending.length)
          throw Error(
            pending.length +
              " unapproved time entries. Check WO / line " +
              pending.slice(0, 5).join(", "),
          );
      }
      const entry = apiEnabled
        ? await operations.save(
            area,
            rows.filter((e) => e.id > 0).length,
            verb,
            f,
          )
        : {
            area,
            pending: needsDecision(area, verb),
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
      note(
        verb +
          (entry.pending
            ? " awaiting independent approval · #"
            : " recorded · #") +
          entry.id,
      );
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const choices = useMemo<Record<string, string[][]>>(() => {
    const employeeIds = new Set(
      area === "Time"
        ? s.workOrders.flatMap((w) => w.time.map((t) => t.personId))
        : [],
    );
    const sites = new Map(s.buildings.map((b) => [b.id, b.name]));
    const clients = new Map(s.orgs.map((o) => [o.id, o.name]));
    return {
      Employee: s.people
        .filter(
          (p) => area === "Time" && (p.employeeNo || employeeIds.has(p.id)),
        )
        .map((p) => [String(p.id), p.name]),
      Target: s.projects.map((p) => [
        String(p.id),
        "#" + p.id + " · " + p.name,
      ]),
      Equipment: (area === "Assets" || area === "Inspections"
        ? s.equipment
        : []
      ).map((e) => [
        String(e.id),
        e.tag + " · " + (sites.get(e.buildingId) || e.type),
      ]),
      Customer: s.orgs.map((o) => [String(o.id), o.name]),
      Project: s.projects.map((p) => [
        String(p.id),
        "#" + p.id + " · " + p.name,
      ]),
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
    s.people,
    s.orgs,
    s.equipment,
    s.projects,
    s.workOrders,
    s.contracts,
  ]);
  function choose(verb: string, data: Fields = {}) {
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLSelectElement>('select[aria-label="Action"]')
        ?.focus(),
    );
    pick(verb);
    set(data);
    fail("");
    note("");
  }
  const editor = (
    <aside className="card p-4 self-start space-y-3">
      <h3 className="font-semibold">Record activity</h3>
      {area==="Time" && <>
        <p className="text-sm text-ink-2">Include the payroll source in Notes. A second approver must confirm the effective date, wage, direct cost and burden.</p>
        {openChanges(rows).filter(e=>e.action==="Set rate").map(e=><div className="bg-sunken p-3 rounded-lg text-sm space-y-2" key={e.id}>
          <strong>Rate request #{e.id} · Employee {e.fields.Employee}</strong>
          <p>From {e.fields.Date} · Wage {e.fields.Rate} · Cost {e.fields.Cost} · Burden {e.fields.Burden}%</p>
          <p>{e.fields.Notes} · {e.by}</p>
          {["Approve change","Reject change"].map(verb=><button type="button" className="btn btn-sm" key={verb} onClick={()=>choose(verb,{RequestID:String(e.id)})}>{verb.replace("change","rate")}</button>)}
        </div>)}
      </>}
      <select
        aria-label="Action"
        className="field"
        value={action}
        onChange={(e) => choose(e.target.value)}
      >
        {Object.keys(flows[area])
          .filter((k) => area !== "Time" || !["Approve", "Revoke"].includes(k))
          .filter(
            (k) =>
              manager ||
              ![
                "Approve",
                "Match bill",
                "Supplier return",
                "Release",
                "Recall",
              ].includes(k),
          )
          .map((k) => (
            <option key={k}>{k}</option>
          ))}
      </select>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (
            action === "Close through" &&
            !confirm(
              "Lock this journal through " +
                fields.Date +
                "? Earlier entries cannot be added or revoked.",
            )
          )
            return;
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
                {action === "Historical labour" && name === "Date"
                  ? "Posting date"
                  : name === "WorkDate"
                    ? "Date worked"
                    : action === "Set rate" && name === "Cost"
                      ? "Direct cost per hour before burden"
                      : names[name] || name}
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
        {needsDecision(area, action) && (
          <p className="od-note">
            A second approver must confirm before totals change.
          </p>
        )}
        {action.startsWith("Split ") && (
          <SplitPreview fields={fields} update={set} />
        )}
        {action === "Pay statement" && (
          <p className="od-note">
            Use Date and Due for the first and last day of the pay period. Enter
            the amounts from the payroll provider. No payout is initiated.
          </p>
        )}
        {action === "Fixed fee" && (
          <p className="od-note">
            Enter the first charge date, final billing date and pre-tax amount
            per cycle. Schedules are for review and never issue invoices.
          </p>
        )}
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
          {busy
            ? "Saving…"
            : needsDecision(area, action)
              ? "Submit for approval"
              : area === "Finance" && fields.RequestID
                ? action + " #" + fields.RequestID
                : "Save " + action.toLowerCase()}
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
          {ready && (
            <>
              <h3 className="font-semibold mt-4">Activity · {rows.length}</h3>
              <Table
                heads={["Event", "Details", "By", "Recorded"]}
                rows={rows
                  .slice()
                  .reverse()
                  .map((e) => [
                    (e.id < 0 ? "WO #" + e.fields.WorkOrder : "#" + e.id) +
                      " · " +
                      e.action +
                      (e.pending
                        ? " · " +
                          (openChanges(rows).includes(e)
                            ? "Pending"
                            : rows.find((r) => +r.fields.RequestID === e.id)
                                  ?.action === "Approve change"
                              ? "Approved"
                              : "Rejected")
                        : ""),
                    Object.entries(e.fields)
                      .map(([k, v]) => k + " " + v)
                      .join(" · "),
                    e.by,
                    e.at ? new Date(e.at).toLocaleString() : "From work order",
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
    [checking, check] = useState(false),
    [coverage, report] = useState({ from: "", text: "" }),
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
  if (area === "Finance")
    return (
      <Finance rows={rows} choose={choose} payroll={can("payroll.approve")} />
    );
  if (area === "Supply") {
    const orders = supplyReview(rows,day);
    const bins = new Map<string, Fields>();
    for (const { fields: f } of rows)
      for (const loc of [f.Source, f.Destination])
        if (loc && f.SKU) bins.set(JSON.stringify([loc, f.SKU]), { loc, sku: f.SKU });
    return (
      <>
        <p className="od-note">
          Assign each line a unique PO and reuse the group for one supplier.
          Match partial receipts by quantity. Tracked truck parts post directly
          from work orders. Use the exact part name as SKU. Do not issue those
          parts twice.
        </p>
        {can("invoices.approve") && (
          <SupplierMatch rows={rows} choose={choose} />
        )}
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
            "Inbound",
            "Short after deliveries",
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
            const incoming=orders.filter(o=>o.f.SKU===sku&&o.f.Destination===loc).reduce((sum,o)=>sum+o.due,0);
            const short=Math.max(0,+(min-qty-incoming).toFixed(2));
            return [
              sku,
              loc,
              qty,
              min,
              +incoming.toFixed(2),
              short,
              short>0
                ? edit("Order", {
                    SKU: sku,
                    Destination: loc,
                    Quantity: String(short),
                  })
                : qty<min ? "Check incoming PO" : edit("Transfer", { SKU: sku, Source: loc }),
            ];
          })}
        />
        <h3>Purchase orders</h3>
        <p className="od-note">{orders.filter(o=>o.late).length} late · {orders.filter(o=>o.credit>0).length} credit checks. Returns reduce the quantity eligible for billing. Replacement deliveries require a separate order.</p>
        <Table
          heads={["Order","Supplier","Item","Expected","Ordered","Received","Returned","Net","Billed","Before tax","Status","Next"]}
          rows={orders.map(({f,received,returned,net,billed,due,billable,credit,status}) => [
            [f.Group,f.PO].filter(Boolean).join(" / "),f.Supplier,f.SKU,f.Expected||"—",+f.Quantity,
            received,returned,net,billed,cash(+f.Quantity * +f.UnitCost),credit ? status+" · "+credit : status,
            <div className="flex flex-wrap gap-2" key={f.PO}>
              {due>0 && edit("Receive",{PO:f.PO,Quantity:due.toFixed(2)})}
              {billable>0 && (can("invoices.approve") ? edit("Match bill",{PO:f.PO,Quantity:billable.toFixed(2),Subtotal:(Math.round(billable*+f.UnitCost*100)/100).toFixed(2)}) : "Awaiting review")}
              {credit>0 && "Verify credit with accounting"}
            </div>
          ])}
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
          "Fuel · L",
          "Cost / km since first log",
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
            history
              .reduce((v, e) => v + Number(e.fields.Litres || 0), 0)
              .toFixed(1),
            +f.Odometer > +history[0].fields.Odometer
              ? cash(
                  history
                    .slice(1)
                    .reduce((v, e) => v + Number(e.fields.Cost), 0) /
                    (+f.Odometer - +history[0].fields.Odometer),
                )
              : "—",
            service?.Due && service.Due<=day ? "Service due by date" : km == null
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
    const equipment = new Map(s.equipment.map((e) => [e.id, e]));
    const lives = new Map<string, number[]>();
    const retired = new Set<number>();
    for (const unit of s.equipment) {
      const old = unit.replacesId && equipment.get(unit.replacesId);
      if (!old || retired.has(old.id)) continue;
      retired.add(old.id);
      if (
        !old.installedYear ||
        !unit.installedYear ||
        unit.type !== old.type ||
        unit.installedYear <= old.installedYear
      )
        continue;
      const ages = lives.get(old.type) ?? [];
      ages.push(unit.installedYear - old.installedYear);
      lives.set(old.type, ages);
    }

    const year = Number(day.slice(0, 4));
    return (
      <>
        <p className="od-note">
          Direct cost on loaded service jobs. Shared jobs are excluded from unit
          costs. ¹ Installation year plus your useful life assumption. Published
          proposals appear in Capital plan. Peer estimates use the median
          replacement age of at least three retired units of the same type. The
          three-year replacement budget uses the planned amount and includes
          overdue replacements.
        </p>
        <Table
          heads={[
            "Unit",
            "Building",
            "Age",
            "Replacement year¹",
            "Peer estimate",
            "3-year budget",
            "Installed + service",
            "Service jobs",
            "Direct cost",
            "Plan",
            "Warranty",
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
            const ages = lives.get(e.type) ?? [];
            const peer = replacementYear(e.installedYear, ages);
            const expected =
              peer ??
              (e.installedYear && f?.Life
                ? e.installedYear + Number(f.Life)
                : Number(f?.Year));
            return [
              e.tag + " · " + e.type,
              sites.get(e.buildingId),
              e.installedYear
                ? new Date().getFullYear() - e.installedYear
                : "—",
              f?.Life && e.installedYear
                ? e.installedYear + Number(f.Life)
                : "—",
              retired.has(e.id)
                ? "Replaced"
                : peer
                  ? peer + " · n=" + ages.length
                  : "Insufficient history",
              retired.has(e.id)
                ? "—"
                : !expected
                  ? "Need plan"
                  : expected > year + 2
                    ? "Outside window"
                    : f?.Amount
                      ? cash(+f.Amount)
                      : "Get quote",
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
              due(f?.Warranty),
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
            "Held",
            "Subcontracts",
            "Open defects",
            "Baseline finish",
            "Cost to finish",
            "Overdue items",
            "Plan",
          ]}
          rows={s.projects.map((p) => {
            const r = projectRollup(p, s);
            const log = rows.filter((e) => +e.fields.Project === p.id);
            const held = log.reduce(
              (v, e) =>
                v +
                (e.action === "Holdback"
                  ? 1
                  : e.action === "Release"
                    ? -1
                    : 0) *
                  Number(e.fields.Amount || 0),
              0,
            );

            return [
              p.name,
              cash(r.invoiced),
              r.incomplete || r.missing ? "Check costs" : cash(r.cost),
              cash(held),
              cash(
                log
                  .filter((e) => e.action === "Subcontract")
                  .reduce((n, e) => n + Number(e.fields.Amount), 0),
              ),
              latest(
                log.filter((e) => ["Deficiency", "Resolve"].includes(e.action)),
                "Code",
              ).filter((e) => e.action === "Deficiency").length,
              log.filter((e) => e.action === "Schedule baseline").at(-1)?.fields
                .Due || "—",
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
            "Target price · same scope",
            "Scheduled fees to date",
            "Renewal stage",
            "Next step",
          ]}
          rows={s.contracts
            .filter((c) => c.active && c.type === "Maintenance")
            .sort((a, b) => (a.end || "z").localeCompare(b.end || "z"))
            .map((c) => {
              const renewal = rows
                .filter(
                  (r) =>
                    r.action === "Renewal" &&
                    r.fields.Contract === String(c.id),
                )
                .at(-1)?.fields;
              const fee = rows
                .filter(
                  (r) =>
                    r.action === "Fixed fee" && +r.fields.Contract === c.id,
                )
                .at(-1)?.fields;
              const jobs = s.workOrders.filter(
                (w) => w.kind === "WO" && !w.voided && w.contractId === c.id,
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
                gap = renewalGap(jobs,s.people,s.projects),
                unknown = !!gap || costs.some((x) => x.missingCost);
              return [
                "#" +
                  c.id +
                  " " +
                  (s.orgs.find((o) => o.id === c.orgId)?.name || ""),
                due(c.end),
                c.responseTimeHrs ? c.responseTimeHrs + " h" : "—",
                cash(rev),
                unknown ? gap || "Missing cost" : cash(cost),
                unknown || rev<=0 || cost<=0
                  ? "—"
                  : (((rev - cost) / rev) * 100).toFixed(1) + "%",
                unknown || cost<=0 || target>=1 || target<0 ? "Review costs" : cash(cost/(1-target)),
                fee
                  ? cash(feeSchedule(fee, day).length * +fee.Amount)
                  : edit("Fixed fee", {
                      Contract: String(c.id),
                      Date: c.start,
                      Due: c.end || day,
                      Months: "1",
                    }),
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
                    unknown || cost<=0 || target>=1 || target<0 ? "" : (cost / (1 - target)).toFixed(2),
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
              related.at(-1)?.action === "Recall"
                ? "Recalled"
                : related.at(-1)?.action === "Acknowledge"
                  ? "Acknowledged"
                  : related.at(-1)?.action === "Issue"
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
          const dated = effectiveRate(rows, input.Employee, input.Date);
          const base = valid
            ? last.fields.Rate
            : (dated?.Rate ?? rates[w.id + "-" + t.id] ?? "");
          const gross =
            Math.round(Number(base) * PAY_RATE[t.type] * t.hours * 100) / 100;
          return { p, t, w, input, base, gross, valid, last };
        }),
    );
    const approved = lines.filter((l) => l.valid);
    const grossByEmployee = new Map<string, number>();
    for (const l of approved)
      grossByEmployee.set(
        l.input.Employee,
        (grossByEmployee.get(l.input.Employee) || 0) +
          Math.round(l.gross * 100),
      );
    const statements = rows.filter(
      (e) =>
        e.action === "Pay statement" &&
        e.fields.Date === from &&
        e.fields.Due === to,
    );
    const employees = [
      ...new Set([
        ...grossByEmployee.keys(),
        ...statements.map((e) => e.fields.Employee),
      ]),
    ];
    const closed = rows.filter((e) => e.action === "Close through").at(-1)
      ?.fields.Date;
    return (
      <>
        <div className="flex flex-wrap gap-3 items-center">
          <PayImport key={from} rows={rows} choose={choose} />
          <input
            aria-label="Pay period containing"
            type="date"
            className="field !w-auto"
            value={from}
            onChange={(e) => {
              if (e.target.value)
                shift(
                  Math.floor(
                    daysBetween(
                      payPeriod(day, s.settings.payroll)[0],
                      e.target.value,
                    ) /
                      (daysBetween(from, to) + 1),
                  ),
                );
            }}
          />
          {apiEnabled && (
            <>
              <button
                className="btn"
                disabled={checking}
                onClick={async () => {
                  check(true);
                  try {
                    const ids = await operations.payrollJobs(from, to);
                    const loaded = new Set(
                      useStore.getState().workOrders.map((w) => w.id),
                    );
                    const missing = ids.filter((id) => !loaded.has(id));
                    for (let i = 0; i < missing.length; i += 200)
                      await ensureArchive({
                        ids: missing.slice(i, i + 200).join(","),
                      });
                    const current = new Set(
                      useStore.getState().workOrders.map((w) => w.id),
                    );
                    const count = ids.filter((id) => !current.has(id)).length;
                    report({
                      from,
                      text: count
                        ? count + " jobs unavailable. Check voided jobs."
                        : ids.length + " jobs in period · all loaded",
                    });
                  } catch {
                    report({
                      from,
                      text: "Cannot verify archived jobs. Retry before exporting.",
                    });
                  } finally {
                    check(false);
                  }
                }}
              >
                {checking ? "Checking…" : "Check archive for period"}
              </button>
              <span role="status">
                {coverage.from === from ? coverage.text : "Loaded jobs only"}
              </span>
            </>
          )}
          <p className="w-full od-note">
            Approved gross{" "}
            {approved.length
              ? cash(approved.reduce((n, l) => n + l.gross, 0))
              : "—"}{" "}
            · {approved.length} of {lines.length} lines ·{" "}
            {lines.filter((l) => !l.base).length} without wages.{" "}
            {lines.some((l) => !l.base) &&
              "Set effective wages before approval."}{" "}
            {closed && "Locked through " + closed} Wage history supplies
            unapproved lines. Approved wages stay fixed.
          </p>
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
        {employees.length > 0 && (
          <Table
            heads={[
              "Employee",
              "Approved gross",
              "Provider gross",
              "Deductions",
              "Tax included",
              "Employer cost incl. gross",
              "Net",
              "Variance",
            ]}
            rows={employees.map((id) => {
              const v = statements.find(
                  (e) => e.fields.Employee === id,
                )?.fields,
                amount = (grossByEmployee.get(id) || 0) / 100;
              return [
                s.people.find((p) => p.id === +id)?.name || id,
                cash(amount),
                v ? cash(+v.Gross) : "—",
                v ? cash(+v.Deductions) : "—",
                v?.Tax ? cash(+v.Tax) : "—",
                v?.EmployerCost ? cash(+v.Gross + +v.EmployerCost) : "—",
                v ? cash(+v.Net) : "—",
                v
                  ? cash(+v.Gross - amount)
                  : edit("Pay statement", {
                      Employee: id,
                      Date: from,
                      Due: to,
                      Gross: amount.toFixed(2),
                    }),
              ];
            })}
          />
        )}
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
                readOnly={!!effectiveRate(rows, input.Employee, input.Date)}
                value={base}
                onChange={(e) =>
                  rate({ ...rates, [w.id + "-" + t.id]: e.target.value })
                }
              />
            ),
            base ? cash(gross) : "—",
            <button
              key={t.id}
              className="btn btn-sm"
              disabled={
                busy ||
                (last?.action !== "Approve" && !(+base > 0)) ||
                !!(closed && input.Date <= closed)
              }
              onClick={() =>
                save(last?.action === "Approve" ? "Revoke" : "Approve", {
                  ...input,
                  Rate: base,
                })
              }
            >
              {valid
                ? "Revoke · " + last?.by
                : last?.action === "Approve"
                  ? "Revoke outdated approval"
                  : "Approve"}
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

function SplitPreview({
  fields,
  update,
}: {
  fields: Fields;
  update: (v: Fields) => void;
}) {
  const projects = useStore((s) => s.projects);
  let message =
    "Enter project ID and share, e.g. 15:60, 21:40. Include the source to retain a share.";
  if (fields.Shares && fields.Amount)
    try {
      message = [...splitAmounts(fields)]
        .map(
          ([id, n]) =>
            (projects.find((p) => p.id === id)?.name ?? "Unknown #" + id) +
            " · " +
            (n / 100).toFixed(2) +
            " CAD",
        )
        .join(" / ");
    } catch (e) {
      message = (e as Error).message;
    }
  return (
    <div className="space-y-2">
      <select
        aria-label="Add destination"
        className="field"
        value=""
        onChange={(e) =>
          update({
            ...fields,
            Shares: [fields.Shares, e.target.value + ":"]
              .filter(Boolean)
              .join(", "),
          })
        }
      >
        <option value="" disabled>
          Add destination…
        </option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            #{p.id} · {p.name}
          </option>
        ))}
      </select>
      <p className="od-note" role="status">
        {message}
      </p>
    </div>
  );
}
