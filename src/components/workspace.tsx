"use client";
import { useState, useEffect, useRef } from "react";
import { useStore, useLookups, PERSONAS } from "@/lib/store";
import {
  useSync,
  reviews,
  apiEnabled,
  siteLog,
  type SiteRecord,
} from "@/lib/api";
import { checkedRollup } from "@/lib/project-insight";
import { revisedValue } from "@/lib/planning";
import { invoiceSubtotal, money2, projectRollup } from "@/lib/logic";
import { useCan } from "@/lib/perms";
import { tradeBalance } from "@/lib/trades";
import { nextAction, extract } from "@/lib/project-desk";
import { complete, sections } from "@/lib/follow-ups";
import { siteMaterialGroup } from "@/lib/purchasing";
import {
  active,
  outlook,
  plusDays,
  topics,
  columns,
  cells,
  asAction,
  states,
  validAction,
  planError,
  type Action,
} from "@/lib/workplan";
import { Sheet } from "./sheet";
import { RiskBrief } from "./project-lifecycle";
import { downloadCSV } from "@/lib/csv";
import type { Project, WorkOrder } from "@/lib/types";
import { ArrowUpRight, ChevronRight, Plus, Search, X } from "lucide-react";
import Link from "next/link";
import "./workspace.css";

type Props = { p: Project; jobs: WorkOrder[]; open: (name: string) => void };
type Row = {
  title: string;
  kind: string;
  due?: string;
  party?: string;
  view: string;
  info?: string;
  action?: Action;
  ref?: string;
  blocked?: boolean;
};
const day = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Vancouver" }).format(
    new Date(),
  );
const lanes: Record<string, string[]> = {
  "Project manager": [],
  Dispatch: ["Resources", "Schedule", "Timeline", "Site"],
  Field: ["Site", "Timeline", "Register", "Resources"],
  Purchasing: ["Procurement", "Delivery", "Subtrades"],
  Accounting: ["Financials", "Subtrades"],
  Closeout: ["O&M", "Handover", "Documents"],
};
const viewFor = (kind: string) =>
  (
    ({
      RFQ: "Procurement",
      Delivery: "Procurement",
      Return: "Procurement",
      "Drawing review": "Documents",
      "Trade review": "Subtrades",
      "Client review": "Reviews",
      Commissioning: "Handover",
      Warranty: "O&M",
      "Cash in": "Financials",
      "Cash out": "Financials",
      Safety: "Site",
      Inspection: "Site",
      Constraint: "Timeline",
    }) as Record<string, string>
  )[kind] || "Register";
function queue(
  { p, jobs }: Props,
  who: (id?: number) => string,
  today: string,
  events: SiteRecord[],
) {
  const rows: Row[] = [];
  for (const x of new Map(events.map((x) => [x.root, x])).values()) {
    if (
      [
        "Closed",
        "Completed",
        "Acknowledged",
        "Rejected",
        "Reviewed",
        "Delivered",
        "Linked to change",
        "Approved",
      ].includes(x.stage) ||
      ["Code", "Allocation"].includes(x.kind)
    )
      continue;
    const ref = x.kind === "Reference";
    rows.push({
      title: x.subject,
      kind: ref ? "Verify source" : x.kind,
      party: x.owner,
      due: x.due || undefined,
      view: "Site",
      info: [
        "WO " + x.wo,
        x.stage,
        x.ref,
        ref
          ? "Check the original before using dates or prices."
          : x.details?.slice(0, 240),
      ]
        .filter(Boolean)
        .join(" · "),
      blocked: x.stage === "Blocked",
    });
  }
  for (const a of p.workplan || [])
    if (active(a))
      rows.push({
        title: a.title,
        kind: a.kind,
        party: a.party,
        due: a.due,
        view: viewFor(a.kind),
        info: [a.state, a.ref, a.note].filter(Boolean).join(" · "),
        action: a,
        blocked: a.state === "Blocked",
      });
  for (const m of p.milestones || [])
    if (!m.done)
      rows.push({
        title: m.text,
        kind: "Milestone",
        due: m.due,
        party: who(m.ownerId),
        view: "Timeline",
        blocked: m.status === "On hold",
      });
  for (const x of p.register || [])
    if (["Open", "Submitted"].includes(x.state))
      rows.push({
        title: x.text,
        kind: x.kind,
        party: who(x.ownerId),
        due: x.due,
        info: x.state,
        view: "Register",
      });
  for (const a of p.followUps || [])
    if (!complete(a))
      rows.push({
        title: a.subject,
        kind: a.category,
        party: a.party || who(a.owner),
        due: a.due,
        view: a.om ? "O&M" : "Follow-ups",
        info: a.status + " " + a.ref,
      });
  for (const x of p.desk || []) {
    const n = nextAction(x, today);
    if (
      n ||
      (x.kind === "Equipment" &&
        !["Maintenance", "Commissioned"].includes(x.state))
    )
      rows.push({
        title: x.title,
        kind: x.kind,
        due: n?.date || x.eta || x.required,
        party: x.party || x.owner,
        view: "Delivery",
        info: [
          n?.task,
          x.state,
          x.po,
          x.eta,
          x.required && "Needed " + x.required,
        ]
          .filter(Boolean)
          .join(" · "),
        blocked:
          x.state === "Blocked" ||
          !!(x.eta && x.required && x.eta > x.required),
      });
  }
  for (const t of p.trades || []) {
    const b = tradeBalance(t);
    if (t.next || b.warning || b.payable > 0)
      rows.push({
        title: t.next || t.scope,
        party: t.vendor,
        kind: "Subtrade",
        due: t.due,
        view: "Subtrades",
        info: [b.warning, "Payable " + money2(b.payable / 100), t.scope]
          .filter(Boolean)
          .join(" · "),
        blocked: !!b.warning,
      });
  }
  for (const w of jobs.filter((w) => w.kind === "WO" && !w.voided)) {
    const gaps = w.materials.filter((m) => m.qty !== 0 && !m.unitCost).length,
      h = p.importedCosts?.[w.id]?.zeroHours;
    if (gaps || h)
      rows.push({
        title: "Check direct costs · WO " + w.id,
        kind: "Cost review",
        view: "Financials",
        blocked: true,
        info: [
          gaps ? gaps + " unpriced lines" : "",
          h ? h + " hours without cost" : "",
        ]
          .filter(Boolean)
          .join(" · "),
      });
    for (const r of w.roles)
      if (
        !r.quoteOnly &&
        r.start &&
        r.start.slice(0, 10) >= today &&
        !["Complete", "Declined"].includes(r.status)
      )
        rows.push({
          title: w.name || "WO " + w.id,
          kind: "Visit",
          party: who(r.personId),
          due: r.start.slice(0, 10),
          view: "Resources",
          info: r.status + " · WO " + w.id,
        });
    for (const m of w.materials) {
      const stage = siteMaterialGroup(m);
      if (stage && !w.closed)
        rows.push({
          title: m.item,
          kind: stage,
          party: m.vendor,
          due: m.eta,
          view: "Procurement",
          ref: w.id + "/" + m.id,
          info: [
            "WO " + w.id,
            "Material " + m.id,
            m.orderRef ? "PO " + m.orderRef : "PO unconfirmed",
            "Qty " + m.qty,
            m.vendorInvoice && "Bill " + m.vendorInvoice,
          ]
            .filter(Boolean)
            .join(" · "),
        });
    }
  }
  return rows.sort(
    (a, b) =>
      Number(!!b.blocked) - Number(!!a.blocked) ||
      (a.due || "z").localeCompare(b.due || "z"),
  );
}
const clean = (s: string) => (/^[\s]*[=+@-]/.test(s) ? "'" + s : s);
export function Workspace(props: Props) {
  const { p, open } = props,
    s = useStore(),
    L = useLookups(),
    sync = useSync(),
    today = day(),
    plan = p.workplan || [];
  const key =
    "dv.queue." + sync.tenant?.id + "." + PERSONAS[s.persona].personId;
  const [role, setRole] = useState(() => {
    try {
      const v = localStorage.getItem(key);
      return v && Object.hasOwn(lanes, v) ? v : "Project manager";
    } catch {
      return "Project manager";
    }
  });
  const [term, search] = useState(""),
    [period, filter] = useState("All"),
    [index, pick] = useState(0),
    [limit, more] = useState(30),
    [draft, edit] = useState<Action>(),
    [error, warn] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const [events, read] = useState<SiteRecord[]>([]),
    [notice, notify] = useState("");
  useEffect(() => {
    let live = true;
    if (apiEnabled && p.woIds.length) {
      notify("Loading site log…");
      siteLog(p.id)
        .then((log) => {
          if (live) {
            read(log.events);
            notify("");
          }
        })
        .catch(() => {
          if (live)
            notify("Site log unavailable. Showing office actions only.");
        });
    }
    return () => {
      live = false;
    };
  }, [p.id, p.woIds.length]);
  const rows = queue(props, (id) => L.person(id)?.name || "", today, events);
  for (const t of s.tasks)
    if (t.woId && p.woIds.includes(t.woId) && !t.done)
      rows.push({
        kind: "Task",
        title: t.text,
        due: t.due,
        party: L.person(t.assigneeId)?.name,
        view: "Tasks",
        info: "WO " + t.woId,
      });
  const packageRows = sections.map((section) => {
    const parts =
      p.followUps?.filter((a) => a.om && a.category === section) || [];
    return [
      section,
      parts.length
        ? parts.every(complete)
          ? "Reviewed"
          : "Outstanding"
        : "Unverified",
      parts.map((a) => a.subject + " · " + a.status).join(", "),
    ];
  });
  const assets = (p.desk || [])
    .filter((x) => x.kind === "Equipment")
    .map((x) => [
      x.title,
      x.state,
      [
        x.model || "Model missing",
        x.serial || "Serial missing",
        x.startup || "Startup missing",
        x.proof || "Evidence missing",
        x.interval || "Interval missing",
      ].join(" · "),
    ]);
  const packet = [...packageRows, ...assets];
  const scope = rows.filter(
    (r) =>
      (!lanes[role].length || lanes[role].includes(r.view)) &&
      [r.title, r.party, r.kind, r.info, r.due]
        .join(" ")
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  );
  const buckets: Record<string, Row[]> = {
    All: scope,
    Blocked: scope.filter((r) => r.blocked),
    Overdue: scope.filter((r) => r.due && r.due < today),
  };
  for (let i = 0; i < 3; i++)
    buckets["Week " + (i + 1)] = scope.filter(
      (r) =>
        r.due &&
        r.due >= plusDays(today, 7 * i) &&
        r.due < plusDays(today, 7 * (i + 1)),
    );
  buckets.Undated = scope.filter((r) => !r.due);
  const shown = buckets[period],
    r = shown[index] || shown[0];
  function start(a?: Action) {
    if (dialog.current) dialog.current.dataset.original = JSON.stringify(a);
    warn("");
    edit(
      a ||
        asAction(crypto.randomUUID(), [
          "Meeting action",
          "",
          "",
          "",
          "Open",
          "",
          "",
          "",
        ]),
    );
    dialog.current?.showModal();
  }
  function save(changes: Action[]) {
    const merged = [
      ...plan.filter((a) => !changes.some((b) => b.id === a.id)),
      ...changes,
    ];
    const message = planError(merged);
    if (message) {
      warn(message);
      return;
    }
    s.saveProject({ ...p, workplan: merged });
    warn("");
    dialog.current?.close();
    edit(undefined);
    pick(0);
  }
  const summary = shown
    .slice(0, 12)
    .map((x) =>
      [x.due || "No date", x.kind, x.title, x.party, x.info]
        .filter(Boolean)
        .join(" · "),
    );
  return (
    <div className="dv-plan">
      <header>
        <h2>Three-week lookahead</h2>
        <select
          className="field"
          aria-label="Focus"
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            filter("All");
            search("");
            more(30);
            pick(0);
            try {
              localStorage.setItem(key, e.target.value);
            } catch {}
          }}
        >
          {Object.keys(lanes).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button className="btn btn-primary" onClick={() => start()}>
          <Plus size={16} /> Add action
        </button>
      </header>
      {notice && <p role="status">{notice}</p>}
      {role === "Closeout" && (
        <details open>
          <summary>
            O&M readiness ·{" "}
            {packageRows.filter((r) => r[1] === "Reviewed").length} of{" "}
            {sections.length} categories reviewed
          </summary>
          <div className="dv-lines">
            {packet.map((line, i) => (
              <p key={i}>{line.filter(Boolean).join(" · ")}</p>
            ))}
          </div>
          {!assets.length && (
            <p>
              No tracked equipment. Verify the equipment register before
              handover.
            </p>
          )}
          <button
            className="btn"
            onClick={() =>
              downloadCSV(
                "closeout-" + p.id,
                ["Item", "State", "Evidence or gaps"],
                packet.map((row) => row.map(clean)),
              )
            }
          >
            Export closeout checklist
          </button>
          <button className="btn" onClick={() => open("Handover")}>
            Review service handover
          </button>
        </details>
      )}
      <div className="dv-horizon">
        {Object.entries(buckets).map(([label, list], i) => (
          <button
            key={label}
            aria-pressed={label === period}
            onClick={() => {
              filter(label);
              pick(0);
              more(30);
            }}
          >
            <span>{label}</span>
            <strong>{list.length}</strong>
            {i >= 3 && i < 6 && (
              <small>
                {plusDays(today, 7 * (i - 3)).slice(5)} –{" "}
                {plusDays(today, 7 * (i - 2) - 1).slice(5)}
              </small>
            )}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {[...new Set(scope.map((x) => x.kind))]
          .map((k) => ({ k, n: scope.filter((x) => x.kind === k).length }))
          .sort((a, b) => b.n - a.n)
          .slice(0, 4)
          .map(({ k, n }) => (
            <button
              className="btn btn-sm"
              key={k}
              onClick={() => {
                search(k);
                pick(0);
                filter("All");
              }}
            >
              {k} · {n}
            </button>
          ))}
        {term && (
          <button
            className="btn btn-sm"
            onClick={() => {
              search("");
              pick(0);
            }}
          >
            Clear search
          </button>
        )}
      </div>
      <div className="dv-queue">
        <div className="min-w-0">
          <label className="flex gap-2 items-center pb-2">
            <Search size={17} />
            <input
              className="field"
              type="search"
              placeholder="Find an action, owner, PO or WO"
              aria-label="Search lookahead"
              value={term}
              onChange={(e) => {
                search(e.target.value);
                pick(0);
              }}
            />
          </label>
          <div className="dv-lines">
            {shown.slice(0, limit).map((x, i) => (
              <button key={i} aria-pressed={x === r} onClick={() => pick(i)}>
                <span>
                  <strong>{x.title}</strong>
                  <small>
                    {x.kind} · {x.party || "Unassigned"}
                  </small>
                </span>
                <time
                  className={
                    x.blocked || (x.due && x.due < today) ? "dv-late" : ""
                  }
                >
                  {x.due || "No date"}
                </time>
                <ChevronRight size={15} />
              </button>
            ))}
            {!shown.length && (
              <p className="py-6">No matching actions in this view.</p>
            )}
            {shown.length > limit && (
              <button onClick={() => more(limit + 30)}>Show more</button>
            )}
          </div>
        </div>
        {r && (
          <aside>
            <small>{r.kind}</small>
            <h3>{r.title}</h3>
            <p>
              {r.party || "Unassigned"} · {r.due || "Date needed"}
            </p>
            <p>{r.info}</p>
            {r.action?.value && (
              <p>
                {["Delivery", "Return"].includes(r.kind)
                  ? r.action.value + " units"
                  : money2(+r.action.value)}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {r.action ? (
                <button
                  className="btn btn-primary"
                  onClick={() => start(r.action)}
                >
                  Edit action
                </button>
              ) : (
                <button
                  className="btn"
                  onClick={() =>
                    start(
                      asAction(crypto.randomUUID(), [
                        "Constraint",
                        r.title,
                        r.party || "",
                        r.due || "",
                        "Open",
                        r.ref || r.kind,
                        "",
                        r.info || "",
                      ]),
                    )
                  }
                >
                  Log constraint
                </button>
              )}
              <button className="btn" onClick={() => open(r.view)}>
                Open {r.view}
                <ArrowUpRight size={14} />
              </button>
            </div>
          </aside>
        )}
      </div>
      <div className="flex gap-2 items-center flex-wrap">
        <button
          className="btn btn-sm"
          disabled={!shown.length}
          onClick={() =>
            downloadCSV(
              "lookahead-" + p.id,
              ["Type", "Action", "Owner", "Due", "Detail"],
              shown.map((x) =>
                [x.kind, x.title, x.party || "", x.due || "", x.info || ""].map(
                  clean,
                ),
              ),
            )
          }
        >
          Export view
        </button>
        <button className="btn btn-sm" onClick={() => open("Workbook")}>
          All actions · {plan.length}
        </button>
      </div>
      {summary.length > 0 && <RiskBrief id={p.id} items={summary} />}
      <dialog
        ref={dialog}
        className="dv-editor"
        onClose={() => edit(undefined)}
      >
        {draft && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const old = plan.find((a) => a.id === draft.id);
              if (
                old &&
                JSON.stringify(old) !== dialog.current?.dataset.original
              ) {
                warn("Action changed. Reopen to review.");
                return;
              }
              save([draft]);
            }}
          >
            <header>
              <h2>Project action</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </header>
            {columns.map((name, i) => {
              const field = (
                  [
                    "kind",
                    "title",
                    "party",
                    "due",
                    "state",
                    "ref",
                    "value",
                    "note",
                  ] as const
                )[i],
                options = i === 0 ? topics : i === 4 ? states : null;
              const change = (v: string) => edit({ ...draft, [field]: v });
              return (
                <label key={field}>
                  {name}
                  {options ? (
                    <select
                      className="field"
                      value={draft[field]}
                      onChange={(e) => change(e.target.value)}
                    >
                      {options.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  ) : i === 7 ? (
                    <textarea
                      rows={3}
                      className="field"
                      value={draft.note}
                      onChange={(e) => change(e.target.value)}
                    />
                  ) : (
                    <input
                      required={i === 1}
                      className="field"
                      type={i === 3 ? "date" : "text"}
                      value={draft[field]}
                      onChange={(e) => change(e.target.value)}
                    />
                  )}
                </label>
              );
            })}
            <p className="text-sm">
              Internal plan only. No orders, payments or portal posts.
            </p>
            {error && <p role="alert">{error}</p>}
            <button className="btn btn-primary">Save action</button>
          </form>
        )}
      </dialog>
    </div>
  );
}
import { readBill } from "@/lib/bill";
import {
  payPeriod,
  payrollLines,
  payrollRows,
  PAYROLL_HEADERS,
  missingEmpNo,
} from "@/lib/payroll";
export function Workbook({ p, jobs, open }: Props) {
  const s = useStore(),
    plan = p.workplan || [],
    [message, warn] = useState(""),
    [text, set] = useState("");
  const [date, bill, total, vendor, order, currency] = readBill(text),
    { po, eta } = extract(text),
    ref = order || po;
  const matches = jobs
    .filter((w) => w.kind === "WO" && !w.voided)
    .flatMap((w) =>
      w.materials
        .filter(
          (m) => ref && m.orderRef?.trim().toLowerCase() === ref.toLowerCase(),
        )
        .map((m) => ({ w, m })),
    );
  const offered = plan
    .filter((a) => active(a) && a.kind === "RFQ")
    .sort((a, b) => a.ref.localeCompare(b.ref) || +a.value - +b.value);
  const movement = new Map<string, number>();
  for (const a of plan)
    if (["Delivery", "Return"].includes(a.kind) && a.state === "Done")
      movement.set(
        a.ref,
        (movement.get(a.ref) || 0) +
          Number(a.value) * (a.kind === "Return" ? -1 : 1),
      );
  const ledger = jobs
    .filter((w) => w.kind === "WO" && !w.voided)
    .flatMap((w) => w.materials.map((m) => ({ w, m, key: w.id + "/" + m.id })))
    .filter(
      (x) => movement.has(x.key) || (!x.w.closed && !!siteMaterialGroup(x.m)),
    );
  const [find, search] = useState("");
  const [show, setShow] = useState("All");
  const [selected, inspect] = useState("");
  const [limit, more] = useState(50);
  const missingPO = ledger.filter((x) => !x.m.orderRef?.trim()).length;
  const current = ledger.find((x) => x.key === selected);
  const lines = ledger
    .filter(
      (x) =>
        show === "All" ||
        (show === "No PO"
          ? !x.m.orderRef?.trim()
          : show === "With PO"
            ? !!x.m.orderRef?.trim()
            : movement.has(x.key)),
    )
    .filter(({ key, m }) =>
      [key, m.item, m.vendor, m.orderRef]
        .join(" ")
        .toLowerCase()
        .includes(find.toLowerCase()),
    );
  function save(changes: Action[]) {
    const merged = [
      ...plan.filter((a) => !changes.some((b) => b.id === a.id)),
      ...changes,
    ];
    const error = planError(merged);
    if (error) {
      warn(error);
      return;
    }
    s.saveProject({ ...p, workplan: merged });
    warn(
      "Updated " +
        changes.length +
        " actions. Check sync status before leaving.",
    );
  }
  return (
    <section className="dv-plan">
      <header>
        <h2>Action workbook</h2>
        <button className="btn btn-sm" onClick={() => open("Lookahead")}>
          Back to lookahead
        </button>
      </header>
      <p>
        Paste rows from Excel. Use the same reference for comparable offers. For
        receipts and returns use the WO/material key below. Mark Done after
        verifying the slip. Planning rows never change inventory or post to
        accounting.
      </p>
      <details>
        <summary>Accepted values and templates</summary>
        <p>{topics.join(" · ")}</p>
        <p>
          {states.join(" · ")}. Dates use YYYY-MM-DD. Cash, RFQ and material
          movements need a party, reference, date and positive value.
        </p>
        <button
          className="btn"
          onClick={() =>
            downloadCSV(
              "action-template",
              columns,
              topics.map((k) => [k]),
            )
          }
        >
          Download template
        </button>
      </details>
      <Sheet
        allowAdd
        name="Edit actions in bulk"
        columns={columns}
        rows={plan.map((a, i) => ({
          id: a.id,
          label: String(i + 1),
          cells: cells(a),
        }))}
        validate={(v) => validAction(asAction("draft", v))}
        save={(rows) =>
          save(
            rows.map((r) =>
              asAction(
                r.id.startsWith("new") ? crypto.randomUUID() : r.id,
                r.cells,
              ),
            ),
          )
        }
      />
      {message && <p role="status">{message}</p>}
      <details>
        <summary>All actions · {plan.length}</summary>
        <div className="dv-lines">
          {plan.map((a) => (
            <p key={a.id}>{cells(a).filter(Boolean).join(" · ")}</p>
          ))}
        </div>
      </details>
      <details open>
        <summary>Supplier comparison · {offered.length}</summary>
        {offered.length ? (
          offered.map((a) => (
            <p key={a.id}>
              {a.ref} · {a.party} · {money2(+a.value)} · {a.title} · {a.due}
            </p>
          ))
        ) : (
          <p>
            Add RFQ rows to compare CAD offers by reference, lowest amount
            first.
          </p>
        )}
      </details>
      <details open>
        <summary>Receiving and returns · {ledger.length}</summary>
        <p>
          Open material checks and logged movements. A missing PO needs
          verification before ordering. The key identifies the work order and
          material only.
        </p>
        <div className="flex flex-wrap gap-2 my-2">
          {[
            ["All", ledger.length],
            ["No PO", missingPO],
            ["With PO", ledger.length - missingPO],
            ["Logged", ledger.filter((x) => movement.has(x.key)).length],
          ].map(([title, count]) => (
            <button
              className={"btn btn-sm " + (show === title ? "btn-primary" : "")}
              key={title}
              aria-pressed={show === title}
              onClick={() => {
                setShow(String(title));
                inspect("");
                more(50);
              }}
            >
              {title} · {count}
            </button>
          ))}
        </div>
        <input
          className="field"
          aria-label="Find receiving line"
          placeholder="Filter by key, item, supplier or PO"
          value={find}
          onChange={(e) => {
            search(e.target.value);
            inspect("");
            more(50);
          }}
        />
        <div className="dv-lines">
          {!lines.length && <p>No matching material lines.</p>}
          {lines.slice(0, limit).map(({ m, key }) => {
            const received = movement.get(key),
              balance =
                received === undefined
                  ? undefined
                  : Math.round((m.qty - received) * 100) / 100;
            return (
              <button
                key={key}
                aria-pressed={selected === key}
                onClick={() => inspect(selected === key ? "" : key)}
              >
                <span>
                  <strong>{m.item}</strong>
                  <small>
                    {key} · {m.vendor || "Supplier unconfirmed"} ·{" "}
                    {m.orderRef?.trim() ? "PO " + m.orderRef : "PO unconfirmed"}{" "}
                    · {siteMaterialGroup(m) || "Logged"}
                  </small>
                </span>
                <span>
                  Source qty {m.qty} ·{" "}
                  {balance === undefined
                    ? "No logged receipts"
                    : balance < 0 || received! < 0
                      ? "Check quantity"
                      : balance === 0
                        ? "Complete"
                        : "Remaining " + balance}
                </span>
                <ChevronRight size={15} />
              </button>
            );
          })}
          {lines.length > limit && (
            <button onClick={() => more(limit + 50)}>
              Show more · {lines.length - limit}
            </button>
          )}
        </div>
        {current && (
          <form
            className="grid gap-2 p-3 bg-sunken rounded-lg my-2"
            key={selected}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                val = (k: string) => String(f.get(k) || "").trim();
              const row = asAction(crypto.randomUUID(), [
                val("kind"),
                current.m.item,
                val("party"),
                val("date"),
                "Done",
                selected,
                val("qty"),
                val("note"),
              ]);
              const delta =
                Number(row.value) * (row.kind === "Return" ? -1 : 1);
              const total =
                Math.round(100 * ((movement.get(selected) || 0) + delta)) / 100;
              if (total < 0 || total > current.m.qty)
                return warn(
                  "Check quantity against the source and logged receipts.",
                );
              if (
                plan.some(
                  (a) =>
                    a.state === "Done" &&
                    a.ref === selected &&
                    a.kind === row.kind &&
                    a.note.trim() === row.note,
                )
              )
                return warn("Slip already logged for this material.");
              if (validAction(row)) return warn(validAction(row));
              save([row]);
              inspect("");
            }}
          >
            <strong>
              {selected} · {current.m.item}
            </strong>
            <p>
              {current.m.vendorInvoice
                ? "Bill " + current.m.vendorInvoice
                : "No linked bill"}{" "}
              · {current.m.eta ? "ETA " + current.m.eta : "ETA unconfirmed"} ·{" "}
              {current.m.received
                ? "Source received " + current.m.received
                : "Check receipt"}
            </p>
            <Link
              className="text-primary"
              href={"/work-orders/view?id=" + current.w.id}
            >
              Review original WO {current.w.id}
            </Link>
            {current.m.qty > 0 && (
              <>
                <label>
                  Movement
                  <select className="field" name="kind">
                    <option>Delivery</option>
                    <option>Return</option>
                  </select>
                </label>
                <label>
                  Supplier
                  <input
                    className="field"
                    name="party"
                    required
                    defaultValue={current.m.vendor}
                  />
                </label>
                <label>
                  Slip reference
                  <input
                    className="field"
                    name="note"
                    required
                    pattern=".*\S.*"
                  />
                </label>
                <label>
                  Movement date
                  <input
                    className="field"
                    name="date"
                    required
                    type="date"
                    max={day()}
                  />
                </label>
                <label>
                  Quantity
                  <input
                    className="field"
                    type="number"
                    name="qty"
                    step=".01"
                    min=".01"
                    required
                  />
                </label>
                <button className="btn">
                  Log verified movement in workbook
                </button>
              </>
            )}
            <p role="status">{message}</p>
          </form>
        )}
        {[...movement.keys()]
          .filter((k) => !ledger.some((x) => x.key === k))
          .map((k) => (
            <p key={k} className="dv-late">
              Unmatched receipt reference · {k}
            </p>
          ))}
      </details>
      <details>
        <summary>Check an email, delivery notice or bill</summary>
        <textarea
          rows={5}
          className="field"
          aria-label="Source text"
          placeholder="Paste text for a local check"
          value={text}
          onChange={(e) => set(e.target.value)}
        />
        {text && (
          <>
            <p>
              {[
                vendor,
                ref && "PO " + ref,
                bill && "Bill " + bill,
                date,
                total && "Subtotal " + total,
                currency,
                eta && "ETA " + eta,
              ]
                .filter(Boolean)
                .join(" · ") || "No labelled fields detected"}
            </p>
            <p>
              {matches.length} matching PO lines. Verify the supplier, currency
              and quantity before recording.
            </p>
            {matches.map(({ w, m }) => (
              <p key={w.id + "/" + m.id}>
                {w.id}/{m.id} · {m.item} · {m.vendor} · {m.qty} ×{" "}
                {m.unitCost == null ? "Unknown" : money2(m.unitCost)}{" "}
                {m.vendorInvoice && " · Existing bill " + m.vendorInvoice}
              </p>
            ))}
            {bill &&
              jobs.some((w) =>
                w.materials.some(
                  (m) =>
                    m.vendorInvoice?.trim().toLowerCase() ===
                    bill.toLowerCase(),
                ),
              ) && (
                <p className="dv-late">
                  Possible duplicate bill. Check the supplier.
                </p>
              )}
          </>
        )}
      </details>
      <Link className="text-primary" href={"/purchasing?project=" + p.id}>
        Open purchasing and PO history
      </Link>
    </section>
  );
}
export function Cash({ p, jobs }: Props) {
  const s = useStore(),
    can = useCan(),
    L = useLookups(),
    today = day(),
    plan = p.workplan || [],
    [offset, setOffset] = useState(0);
  const [stress, adjust] = useState(0);
  const roll = checkedRollup(p, projectRollup(p, s), s.projects);
  const unfinished =
    roll.outstanding +
    roll.planned +
    (p.forecast || []).reduce((v, c) => v + c.remaining + c.committed, 0);
  const forecast = roll.cost + unfinished * (1 + stress / 100);
  const confirmed = p.baseValue != null ? revisedValue(p, roll.value) : null;
  const [from, to] = payPeriod(today, s.settings.payroll, offset);
  const wo = jobs.filter((w) => w.kind === "WO" && !w.voided);
  const invoices = s.invoices.filter(
    (i) => wo.some((w) => w.id === i.woId) && i.status === "Sent",
  );
  const lookup = {
    person: L.person,
    site: (w: WorkOrder) => L.building(w.buildingId)?.name,
    bu: (w: WorkOrder) => L.contract(w.contractId)?.businessUnit,
  };
  const lines = can("payroll.approve")
    ? payrollLines(wo, { from, to }, lookup)
    : [];
  const missing = missingEmpNo(lines, L.person);
  const unknown = lines.filter((l) => !L.person(l.t.personId)).length;
  const late = plan.filter(
    (a) => active(a) && a.kind.startsWith("Cash ") && a.due < today,
  );
  return (
    <div className="dv-plan">
      <h2>Planned cash flow · CAD</h2>
      <details>
        <summary>Forecast sensitivity</summary>
        <label>
          Increase remaining costs by {stress}%
          <input
            className="block w-full"
            type="range"
            min="0"
            max="50"
            value={stress}
            onChange={(e) => adjust(+e.target.value)}
          />
        </label>
        <p>
          Remaining costs and commitments · {money2(unfinished)}. Scenario cost
          · {money2(forecast)}.
        </p>
        <p>
          {confirmed === null || roll.profit === null || !p.forecast?.length
            ? "Profit withheld. Confirm contract, cost history and completion plan."
            : "Scenario gross profit · " + money2(confirmed - forecast)}
        </p>
        <p>
          Project plan only. Excludes ledger adjustments. This scenario does not
          change the forecast.
        </p>
      </details>
      <p>
        Only open Cash in and Cash out rows from the workbook. Actual invoices
        appear separately to avoid counting the same payment twice.
      </p>
      <div className="dv-cash">
        {[30, 60, 90].map((n) => {
          const x = outlook(plan, today, n);
          return (
            <div key={n}>
              <small>Next {n} days</small>
              <h3>{x.count ? money2(x.incoming - x.outgoing) : "No plan"}</h3>
              {!!x.count && (
                <p>
                  In {money2(x.incoming)} · Out {money2(x.outgoing)}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {late.map((a) => (
        <p className="dv-late" key={a.id}>
          Past due · {a.due} · {a.party} · {a.ref} · {money2(+a.value)}
        </p>
      ))}
      <h3>Sent invoices · {invoices.length}</h3>
      {invoices.map((i) => (
        <p key={i.id}>
          #{i.id} · {i.date} · WO {i.woId} · {money2(invoiceSubtotal(i))} before
          tax {i.qboExportedAt ? "· Exported" : "· Check export"}
        </p>
      ))}
      {can("invoices.approve") && (
        <Link className="text-primary" href="/operations?area=Finance">
          QuickBooks and reconciliation
        </Link>
      )}
      {can("payroll.approve") && (
        <>
          <h3>
            Payroll review · {from} – {to}
          </h3>
          <p>
            {lines.length} entries ·{" "}
            {lines.reduce((v, l) => v + l.t.hours, 0).toFixed(2)} hours ·{" "}
            {missing.length} missing employee numbers · {unknown} unknown staff
            entries · {wo.flatMap((w) => w.time).filter((t) => !t.date).length}{" "}
            undated entries across the project
          </p>
          <div className="flex gap-2 flex-wrap">
            <button className="btn" onClick={() => setOffset(offset - 1)}>
              Previous
            </button>
            <button
              className="btn"
              disabled={!offset}
              onClick={() => setOffset(offset + 1)}
            >
              Next
            </button>
            <button
              className="btn"
              disabled={!lines.length || !!missing.length || !!unknown}
              onClick={() =>
                downloadCSV(
                  "project-" + p.id + "-review-" + from,
                  PAYROLL_HEADERS,
                  payrollRows(lines, lookup, s.settings.payroll).map((row) =>
                    row.map((v) => (typeof v === "string" ? clean(v) : v)),
                  ),
                )
              }
            >
              Export review CSV
            </button>
            <Link className="btn" href="/operations?area=Time">
              Check approvals
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
export function Reviews({ p }: { p: Project }) {
  const s = useStore(),
    [rows, list] = useState<Awaited<ReturnType<typeof reviews.list>>>([]),
    [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const targets = s.orgs.filter(
    (o) =>
      o.id === p.orgId ||
      (o.category === "Subtrade" &&
        p.trades?.some(
          (t) => t.vendor.trim().toLowerCase() === o.name.trim().toLowerCase(),
        )),
  );
  useEffect(() => {
    let live = true;
    if (apiEnabled)
      reviews
        .list(p.id)
        .then((r) => {
          if (live) list(r);
        })
        .catch((e) => {
          if (live) warn(e.message);
        });
    return () => {
      live = false;
    };
  }, [p.id]);
  async function send(
    data: Parameters<typeof reviews.publish>[1],
    form?: HTMLFormElement,
  ) {
    wait(true);
    warn("");
    try {
      await reviews.publish(p.id, data);
      form?.reset();
      list(await reviews.list(p.id));
    } catch {
      warn(
        "Could not confirm the change. Refresh the page before trying again.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="dv-plan">
      <h2>Portal reviews</h2>
      <p>
        Only the selected organization can see the question and due date in its
        portal. No email is sent. Replies are for coordination only.
      </p>
      {apiEnabled && targets.length > 0 ? (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget,
              d = new FormData(f),
              org = Number(d.get("org")),
              message = String(d.get("message")),
              due = String(d.get("due"));
            const recipient = targets.find((t) => t.id === org);
            if (
              recipient &&
              confirm(
                "Publish in " +
                  recipient.name +
                  " (#" +
                  org +
                  ") portal?\n" +
                  message +
                  "\nDue " +
                  due,
              )
            )
              void send(
                {
                  org,
                  message,
                  due,
                  type: org === p.orgId ? "Client" : "Subtrade",
                },
                f,
              );
          }}
        >
          <select
            required
            className="field"
            name="org"
            aria-label="Recipient organization"
            defaultValue=""
          >
            <option value="">Select a linked organization</option>
            {targets.map((o) => (
              <option value={o.id} key={o.id}>
                {o.name} · #{o.id}
              </option>
            ))}
          </select>
          <textarea
            required
            maxLength={1200}
            className="field"
            name="message"
            aria-label="Portal question"
            placeholder="Question visible to this organization"
          />
          <input
            className="field"
            type="date"
            name="due"
            aria-label="Reply due"
            required
          />
          <button disabled={busy} className="btn">
            Review before publishing
          </button>
        </form>
      ) : (
        <p>
          Requires a connected workspace and a linked client or matching
          subtrade organization.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {rows.map((r) => (
        <article key={r.key}>
          <strong>
            {s.orgs.find((o) => o.id === r.org)?.name} · {r.due}
          </strong>
          <p>{r.message}</p>
          <p>{r.reply || "Awaiting reply"}</p>
          {r.withdrawn ? (
            "Withdrawn"
          ) : (
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                if (confirm("Withdraw this question from the portal?"))
                  void send({ key: r.key });
              }}
            >
              Withdraw
            </button>
          )}
        </article>
      ))}
    </div>
  );
}
