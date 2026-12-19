import { quality } from "@/lib/project-insight";
import { coverage } from "@/lib/launch-controls";
import { costSignals, forecastNet } from "@/lib/control-model";
import { projectLinks, reviewKey, relatedDecisions } from "@/lib/cost-review";
import Link from "next/link";
import { useState, useMemo, useEffect } from "react";
import { useStore } from "@/lib/store";
import {
  apiEnabled,
  ensureArchive,
  operations,
  authorizeQbo,
  useSync,
} from "@/lib/api";
import {
  posted,
  historical,
  openChanges,
  unrejected,
  allocation,
  billKey,
  type Entry,
  type Fields,
} from "@/lib/operations";
import {
  deriveStatus,
  invoiceSubtotal,
  money2,
  projectRollup,
  ymd,
  LABOUR_COST,
} from "@/lib/logic";
import { PAY_RATE } from "@/lib/payroll";
import { BookFeed } from "./controls";
import { billing } from "@/lib/logic";
import { revisedValue, daysBetween } from "@/lib/planning";
import { downloadCSV } from "@/lib/csv";

const safeText = (text: string) =>
  /^\s*[=+@-]/.test(text) ? "'" + text : text;
const cents = (v: number) => Math.round(v * 100);
const dollars = (n: number) => money2(n / 100);
type Store = ReturnType<typeof useStore.getState>;
function analyse(s: Store, rows: Entry[], rates: Entry[], day: string) {
  const flags: {
    kind: string;
    id: number;
    text: string;
    project: string;
    notes: ReturnType<typeof relatedDecisions>;
  }[] = [];
  const seen = new Map<string, string>(),
    owners = new Map<number, string>();
  const classify = projectLinks(s.projects);
  const reviews = new Map<string, ReturnType<typeof relatedDecisions>>();
  for (const p of s.projects)
    for (const entry of p.register ?? []) {
      for (const key of reviewKey(entry.text)) {
        if (!p.woIds.includes(+key.split("/")[0])) continue;
        reviews.set(key, [
          ...(reviews.get(key) ?? []),
          { ...entry, projectId: p.id },
        ]);
      }
    }
  const byId = new Map(s.workOrders.map((w) => [w.id, w]));
  const people = new Map(s.people.map((p) => [p.id, p]));
  const issued = new Set(
    s.invoices
      .filter((i) => ["Sent", "Paid"].includes(i.status))
      .map((i) => i.woId),
  );
  const times = new Map<string, Fields[]>();
  for (const e of posted(rates))
    if (e.action === "Set rate") {
      const a = times.get(e.fields.Employee) || [];
      a.push(e.fields);
      times.set(e.fields.Employee, a);
    }
  for (const a of times.values())
    a.sort((a, b) => b.Date.localeCompare(a.Date));
  const linked = new Map<number, number>();
  for (const p of s.projects)
    for (const id of p.woIds) linked.set(id, (linked.get(id) || 0) + 1);
  const approved = posted(rows);
  const reversed = new Set(
    approved
      .filter((e) => e.action === "Reverse")
      .map((e) => +e.fields.EntryID),
  );
  const applied = new Set(
    approved
      .filter((e) => e.action === "Historical labour" && !reversed.has(e.id))
      .map((e) => e.fields.Reference),
  );
  const projects = s.projects.map((p) => {
    const r = projectRollup(p, s, day),
      adj = allocation(rows, p.id);
    let change = 0;
    const shared = p.woIds.some((id) => (linked.get(id) || 0) > 1);
    for (const w of r.jobs) {
      if (owners.has(w.id)) {
        owners.set(w.id, owners.get(w.id) + " / " + p.name);
        continue;
      }
      owners.set(w.id, p.name);
      const ledger = p.importedCosts?.[w.id];
      for (const t of w.time) {
        if (!t.date || (ledger && Object.hasOwn(ledger.time, t.id))) continue;
        const rate = times
          .get(String(t.personId))
          ?.find((f) => f.Date <= t.date!);
        if (rate) {
          const group = people.get(t.personId)?.group ?? "Journeyman";
          change += cents(
            (+rate.Cost * (1 + +rate.Burden / 100) - LABOUR_COST[group]) *
              t.hours *
              PAY_RATE[t.type],
          );
        }
      }
    }
    const revenue = cents(r.invoiced) + cents(adj.revenue),
      cost = cents(r.cost) + change + cents(adj.cost);
    const gross = quality(p,r,s.projects).hold || shared ? null : revenue - cost,
      net = gross == null ? null : gross - cents(adj.overhead);
    const remaining = cents(
      r.outstanding + r.planned + (p.forecast??[]).reduce((n, x) => n + x.remaining + x.committed, 0),
    );
    return {
      id: p.id,
      expected: p.importedCosts&&p.baseValue==null ? 0 : cents(revisedValue(p, r.value)) + cents(adj.revenue),
      empty: !r.jobs.length&&!r.incomplete,
      name: p.name,
      revenue,
      cost,
      gross,
      net,
      change,
      shared,
      overhead: cents(adj.overhead),
      remaining,
      paid: cents(r.collected),
      adjusted: cents(adj.cost),
      moved: cents(adj.revenue),
    };
  });
  const shared = [...linked.values()].some((v) => v > 1);
  const ledger = new Map(
    s.projects.flatMap((p) =>
      Object.entries(p.importedCosts ?? {}).map(([id, v]) => [+id, v] as const),
    ),
  );
  for (const w of s.workOrders) {
    if (w.kind !== "WO") continue;
    const add = (kind: string, text: string) =>
      flags.push({
        kind,
        id: w.id,
        text,
        notes:
          kind === "Materials" || kind === "Labour"
            ? (reviews.get(
                w.id +
                  "/" +
                  kind +
                  (kind === "Materials" ? "/" + text.split(" ")[0] : ""),
              ) ?? [])
            : ["Transfer", "Duplicate", "Billing"].includes(kind)
              ? relatedDecisions(s.projects, w.id, text)
              : [],
        project: owners.get(w.id) || w.name,
      });
    if ((linked.get(w.id) || 0) > 1)
      add("Shared", "Linked to multiple projects");
    if (w.closed && w.billType === "Billable" && !issued.has(w.id))
      add(
        "Billing",
        "Closed without issued invoice · check drafts and progress claims",
      );
    const h = ledger.get(w.id)?.zeroHours;
    const corrected = w.time
      .filter((t) => applied.has("LAB-" + w.id + "-" + t.id))
      .reduce((n, t) => n + t.hours, 0);
    if (h && Math.abs(h-corrected)>1e-6)
      add(
        "Labour",
        Number((h - corrected).toFixed(4)) +
          (h<0?" h · negative time adjustment with zero cost. Verify the reversal.":" imported hours with zero recorded cost"),
      );
    for (const m of w.materials) {
      const ref = "#" + w.id + " / " + m.id;
      if (m.qty && !m.unitCost)
        add(
          "Materials",
          m.id +
            " · " +
            m.item +
            " · " +
            (m.qty < 0 ? "check credit" : "check cost"),
        );
      const bill = billKey(m.vendorInvoice || ""),
        vendor = m.vendorOrgId || m.vendor?.trim().toUpperCase();
      if (vendor && bill && m.qty && m.unitCost) {
        const k = JSON.stringify([vendor, bill, cents(m.qty * m.unitCost)]);
        const prev = seen.get(k);
        if (prev)
          add(
            "Duplicate",
            ref +
              " and " +
              prev +
              " · " +
              bill +
              " · " +
              dollars(cents(m.qty * m.unitCost)),
          );
        else seen.set(k, ref);
      }
    }
    for (const t of w.time) {
      if (!t.date || !t.hours) continue;
      const k = JSON.stringify([
        "time",
        t.personId,
        t.date,
        t.hours,
        t.type,
        t.note?.trim().toLowerCase(),
      ]);
      const prev = seen.get(k);
      if (prev && t.note?.trim())
        add("Duplicate", "Time " + t.id + " and " + prev + " · " + t.date);
      else seen.set(k, "#" + w.id + " / " + t.id);
    }
    const refs = new Set<number>();
    for (const text of [
      w.internalInstructions,
      ...w.time.map((t) => t.note),
      ...w.materials.map((m) => m.note),
    ]) {
      if (
        !text ||
        !/(transfer|moved?|from|cost|billed|billing|under)/i.test(text)
      )
        continue;
      for (const match of text.matchAll(
        /\b(?:WO|work order)\s*#?\s*(\d+)\b/gi,
      )) {
        const id = +match[1];
        if (id !== w.id && byId.has(id)) refs.add(id);
      }
    }
    for (const n of refs)
      add(
        classify(w.id, n),
        "Reference to #" + n + " · " + (owners.get(n) || byId.get(n)?.name),
      );
  }
  const ageing = [0, 0, 0, 0];
  for (const i of s.invoices)
    if (i.status === "Sent" && owners.has(i.woId)) {
      const d = daysBetween(i.date, day);
      ageing[d <= 30 ? 0 : d <= 60 ? 1 : d <= 90 ? 2 : 3] += cents(
        invoiceSubtotal(i),
      );
    }
  const contracts = new Map(s.contracts.map((c) => [c.id, c]));
  const invoices = new Map<number, typeof s.invoices>();
  for (const i of s.invoices)
    if (i.status === "Paid" || i.status === "Sent") {
      const list = invoices.get(i.woId) ?? [];
      list.push(i);
      invoices.set(i.woId, list);
    }
  const wip = s.workOrders
    .flatMap((w) => {
      const c = contracts.get(w.contractId);
      if (
        !c ||
        w.kind !== "WO" ||
        (!w.closed && deriveStatus(w) !== "Complete") ||
        w.billType !== "Billable"
      )
        return [];
      const b = billing(w, c, s.people, invoices.get(w.id) ?? []);
      const unbilled = cents(b.remaining),
        held = cents(b.outstandingHoldback);
      if (!unbilled && !held) return [];
      return [{ id: w.id, name: w.name, unbilled, held }];
    })
    .sort((a, b) => b.unbilled - a.unbilled);
  return { projects, flags, ageing, shared, wip };
}
export default function Finance({
  rows,
  payroll,
  choose,
}: {
  rows: Entry[];
  payroll: boolean;
  choose: (v: string, f?: Fields) => void;
}) {
  const qbo = useSync((x) => x.qboMode);
  const user = useSync((x) => x.user),
    [connection, status] = useState("");
  const s = useStore(),
    [reviewStatus, setReviewStatus] = useState("all"),
    [scope, scopeTo] = useState("projects"),
    [kind, select] = useState("All"),
    [query, filter] = useState(""),
    [limit, more] = useState(40),
    [rates, set] = useState<Entry[] | null>(null),
    [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    if (payroll)
      Promise.resolve()
        .then(() =>
          apiEnabled
            ? operations.load("Time")
            : JSON.parse(
                localStorage.getItem("plenum-office-demo-Time") || "[]",
              ),
        )
        .then((x) => {
          if (live) set(x);
        })
        .catch(() => {
          if (live) fail(true);
        });
    return () => {
      live = false;
    };
  }, [payroll, rows]);
  const [fetching, fetchingNow] = useState(false),
    [archiveError, archiveFail] = useState("");
  const absent = useMemo(() => {
    const have = new Set(s.workOrders.map((w) => w.id));
    return Array.from(
      new Set(s.projects.flatMap((p) => p.woIds.filter((id) => !have.has(id)))),
    );
  }, [s.workOrders, s.projects]);
  async function loadMissing() {
    fetchingNow(true);
    archiveFail("");
    try {
      for (let i = 0; i < absent.length; i += 200)
        await ensureArchive({ ids: absent.slice(i, i + 200).join(",") });
      const have = new Set(useStore.getState().workOrders.map((w) => w.id));
      if (absent.some((id) => !have.has(id)))
        archiveFail(
          "Some links are unavailable. Check voided jobs and access.",
        );
    } catch {
      archiveFail("Archive unavailable. Retry or check your connection.");
    } finally {
      fetchingNow(false);
    }
  }
  const day = ymd(new Date()),
    [apply, toggle] = useState(false);
  const { projects, flags, ageing, shared, wip } = useMemo(
    () => analyse(s, rows, apply && payroll && rates ? rates : [], day),
    [s, rows, apply, payroll, rates, day],
  );
  const projectJobs = useMemo(
    () => new Set(s.projects.flatMap((p) => p.woIds)),
    [s.projects],
  );
  const pending = openChanges(rows);
  const suggestions = useMemo(() => {
    if (!rates?.length) return [];
    const used = new Set(unrejected(rows).map((e) => e.fields.Reference));
    const jobs = new Map(s.workOrders.map((w) => [w.id, w]));
    const links = new Map<number, number>();
    for (const p of s.projects)
      for (const id of p.woIds) links.set(id, (links.get(id) || 0) + 1);
    return s.projects.flatMap((p) =>
      p.woIds.flatMap((id) => {
        const w = jobs.get(id);
        return w && links.get(id) === 1
          ? historical(p, w, rates).filter((f) => !used.has(f.Reference))
          : [];
      }),
    );
  }, [rates, s.projects, s.workOrders, rows]);
  const audit=useMemo(()=>payroll && rates ? coverage(s.projects,s.workOrders,rates):[],[payroll,rates,s.projects,s.workOrders]);
  const dated = rates && posted(rates).some((e) => e.action === "Set rate");
  const matches = flags.filter(
    (f) =>
      (reviewStatus === "all" ||
        (reviewStatus === "pending"
          ? !f.notes.length || f.notes.some((n) => n.state !== "Closed")
          : f.notes.length > 0 &&
            f.notes.every((n) => n.state === "Closed"))) &&
      (scope === "all" || projectJobs.has(f.id)) &&
      (kind === "All" || f.kind === kind) &&
      [f.text, f.project, f.id]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const total = projects.reduce((a, p) => a + (p.net ?? 0), 0);
  const pendingLosses=projects.filter(p=>!p.shared&&p.net===null&&p.revenue<p.cost+p.overhead);
  const valid = !shared && projects.some(p=>!p.empty) && projects.every((p) => p.empty||p.net !== null);
  const [stress, adjust] = useState(0);
  const forecast = (p: (typeof projects)[number]) => forecastNet(p, stress);
  const { assessed, warnings } = useMemo(
    () => costSignals(projects),
    [projects],
  );
  const labels = [
    "Project",
    "Revenue",
    "Direct cost",
    "Overhead",
    "After overhead",
    "Cost to finish",
    "Cost at completion",
    "Expected revenue",
    "Forecast after overhead",
    "Margin %",
    "Labour change",
    "Cost moved",
    "Revenue moved",
  ];
  const values = (p: (typeof projects)[number]) => [
    p.shared ? null : p.revenue,
    p.shared ? null : p.cost,
    p.overhead,
    p.net,
    p.remaining,
    p.gross === null
      ? null
      : p.cost + Math.round((p.remaining * (100 + stress)) / 100),
    p.shared || p.expected <= 0 ? null : p.expected,
    forecast(p),
    forecast(p) === null
      ? null
      : Math.round((forecast(p)! / p.expected) * 10000),
    p.change,
    p.adjusted,
    p.moved,
  ];
  return (
    <>
      {apiEnabled && qbo !== "off" && <BookFeed day={day} />}
      <details className="card p-4 space-y-3">
        <summary className="cursor-pointer">
          Completed work · {dollars(wip.reduce((n, w) => n + w.unbilled, 0))}{" "}
          unbilled · {dollars(wip.reduce((n, w) => n + w.held, 0))} retained
        </summary>
        <p className="od-note">
          Estimate only. Loaded completed billable jobs · expected amounts before tax less issued
          progress billings. Draft invoices still count as unbilled. Review
          imported jobs and credits before invoicing.
        </p>
        <div className="max-h-72 overflow-auto">
          {wip.map((w) => (
            <div className="fc-line" key={w.id}>
              <Link
                className="text-primary"
                href={"/work-orders/view?id=" + w.id}
              >
                #{w.id} · {w.name}
              </Link>
              <span>
                {dollars(w.unbilled)} unbilled · {dollars(w.held)} retained
              </span>
            </div>
          ))}
        </div>
      </details>
      <details className="card p-4 space-y-3">
        <summary className="cursor-pointer">
          Financial controller ·{" "}
          {projects.filter((p) => p.net !== null && p.net < 0).length} current
          losses · {pendingLosses.length} negative balances under review · {warnings.length} {warnings.length===1?"cost anomaly":"cost anomalies"} ·{" "}
          {projects.filter((p) => (forecast(p) ?? 0) < 0).length} forecast
          losses
        </summary>
        {pendingLosses.map(p=><p key={p.id} className="od-note"><Link className="text-primary" href={`/projects?id=${p.id}&view=Overview`}>{p.name}</Link> · {dollars(p.revenue-p.cost-p.overhead)} after recorded costs and overhead. Verify billing and missing costs before treating this as a loss.</p>)}
        <p className="od-note">
          {assessed} of {projects.length} projects have enough comparable
          history. Compares direct costs to the nearest 5–15 projects by
          invoiced revenue with no remaining planned costs. Flags unusually high
          ratios. Partial billing can inflate this ratio. Suggestions only.
        </p>
        {projects
          .filter((p) => p.net !== null && p.net < 0)
          .map((p) => (
            <p key={"actual" + p.id}>
              {p.name} · loss to date {dollars(p.net!)}
            </p>
          ))}
        {warnings.map((w) => (
          <details key={w.id}>
            <summary className="cursor-pointer">
              {w.name} · direct cost {Math.round(w.actual * 100)}% of revenue vs{" "}
              {Math.round(w.typical * 100)}% typical
            </summary>
            <p className="od-note">
              Alert above {(w.limit * 100).toFixed(1)}% · median plus three
              scaled median absolute deviations, at least 15 percentage points.
              Comparable projects · {w.peers.join(", ")}
            </p>
          </details>
        ))}
        {projects
          .filter((p) => (forecast(p) ?? 0) < 0)
          .map((p) => (
            <p key={p.id}>
              {p.name} · forecast {dollars(forecast(p)!)}
            </p>
          ))}
      </details>
      {pending.length > 0 && (
        <section className="card p-4 space-y-3">
          <h3>Awaiting independent approval · {pending.length}</h3>
          {pending.map((e) => (
            <div key={e.id} className="fc-line">
              <div>
                #{e.id} · {e.action} · {e.by}{" "}
                <p className="od-note">
                  {Object.entries(e.fields)
                    .map(([k, v]) => k + " " + v)
                    .join(" · ")}
                </p>
              </div>
              <div className="flex gap-2">
                {["Approve change", "Reject change"].map((action) => (
                  <button
                    key={action}
                    className="btn btn-sm"
                    onClick={() =>
                      choose(action, { RequestID: String(e.id), Date: day })
                    }
                  >
                    {action}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}
      {payroll && (
        <details className="card p-4 space-y-3">
          <summary className="cursor-pointer">
            Historical labour · {suggestions.length}{" "}
            {suggestions.length === 1 ? "recommendation" : "recommendations"}
          </summary>
          <p className="od-note">
            Only unchanged imported jobs with zero labour cost, fully identified
            zero-cost hours and a dated Payroll cost qualify. Review mixed and
            shared jobs manually. The original import stays intact.
          </p>
          {audit.length>0&&<details className="py-2">
            <summary className="cursor-pointer">Payroll coverage · {audit.filter(x=>x.unrated||x.undated||x.missing).length} projects with missing jobs or gaps in non-imported time</summary>
            <p>Approved rates are matched on the date worked. Imported time is checked separately. Work orders with imported labour exceptions across the workspace · {flags.filter(f => f.kind === "Labour").length}. Shared jobs can appear in several rows.</p>
            <div className="overflow-auto max-h-80"><table className="tbl"><thead><tr>{["Project","Covered hours","No rate","Undated","Imported","Jobs missing"].map(h=><th key={h}>{h}</th>)}</tr></thead>
            <tbody>{audit.map(x=><tr key={x.id}><td><a className="text-primary" href={"/projects?id="+x.id+"&view=Checks"}>{x.name}</a></td>
              {[x.covered,x.unrated,x.undated,x.imported].map((n,i)=><td key={i}>{n.toFixed(2)}</td>)}<td>{x.missing}</td></tr>)}</tbody></table></div>
          </details>}
          {rates&&!dated&&<p className="od-note">No dated rates in Payroll. <a className="text-primary underline" href="/operations?area=Time">Review pay history</a> before applying any adjustments.</p>}
          {failed&&<p role="alert">Payroll history unavailable. Refresh before reviewing costs.</p>}
          <div className="max-h-80 overflow-auto">
            {suggestions.map((f) => (
              <div key={f.Reference} className="fc-line py-2">
                <div>
                  WO #{f.WorkOrder} ·{" "}
                  {s.people.find((x) => x.id === +f.Employee)?.name ||
                    "#" + f.Employee}{" "}
                  · {money2(+f.Amount)}
                  <p className="od-note">
                    {f.Notes} · {money2(+f.Cost)}/h + {f.Burden}%
                  </p>
                </div>
                <button
                  className="btn btn-sm"
                  onClick={() =>
                    choose("Historical labour", { ...f, Date: day })
                  }
                >
                  Review recommendation
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
      <section className="card p-4 space-y-3">
        <div className="fc-line">
          <label className="od-note">
            Cost to finish scenario{" "}
            <select
              className="field !w-auto"
              value={stress}
              onChange={(e) => adjust(Number(e.target.value))}
            >
              {[-10, 0, 10, 20, 30].map((n) => (
                <option key={n} value={n}>
                  {n > 0 ? "+" : ""}
                  {n}%
                </option>
              ))}
            </select>
          </label>
          <h3>
            Project result after allocated overhead
            {s.projects.some((p) => p.importedCosts) && " · Provisional"}
          </h3>
          <strong className="text-xl">
            {valid ? dollars(total) : "Check shared or incomplete jobs"}
          </strong>
        </div>
        <p className="od-note">
          Management view · CAD before GST. Approved adjustments affect this
          view only. Forecast uses the revised project value or job billing
          estimates, including accepted changes. Scenarios vary only the
          remaining direct costs. Reversals retain the audit trail. Check
          imported costs and exceptions before relying on totals.
        </p>
        {apiEnabled && absent.length > 0 && (
          <div className="fc-line">
            <button className="btn" disabled={fetching} onClick={loadMissing}>
              {fetching
                ? "Loading…"
                : "Load linked jobs from archive · " + absent.length}
            </button>
            {archiveError && <span role="alert">{archiveError}</span>}
          </div>
        )}
        {payroll && (
          <label className="text-sm">
            <input
              type="checkbox"
              disabled={!dated}
              checked={apply}
              onChange={(e) => toggle(e.target.checked)}
            />{" "}
            Preview dated labour costs with burden for non-imported time{" "}
            {failed
              ? "· Rates unavailable"
              : rates && !dated
                ? "· No dated rates in Payroll"
                : ""}
          </label>
        )}
        {apiEnabled && user && ["manager", "ceo"].includes(user.role) && (
          <div className="fc-line">
            <Link className="text-primary" href="/reconcile">
              Review payments
            </Link>
            {qbo === "off" ? (
              <span className="od-note">
                QuickBooks unavailable · Check server setup, customer mapping
                and invoice permissions.
              </span>
            ) : (
              <button
                className="btn btn-sm"
                onClick={async () => {
                  try {
                    const { url } = await authorizeQbo({ start: true });
                    if (
                      url &&
                      new URL(url).origin === "https://appcenter.intuit.com"
                    )
                      location.assign(url);
                  } catch (e) {
                    status((e as Error).message);
                  }
                }}
              >
                Connect QuickBooks
              </button>
            )}
            {connection && <p role="alert">{connection}</p>}
          </div>
        )}
        <div className="fc-line">
          <h3>Receivables by invoice age</h3>
          <button
            className="btn btn-sm"
            disabled={!valid}
            onClick={() =>
              downloadCSV(
                "project-control",
                labels,
                projects.map((p) => [
                  safeText(p.name),
                  ...values(p).map((n) =>
                    n == null ? "" : (n / 100).toFixed(2),
                  ),
                ]),
              )
            }
          >
            Export projects
          </button>
        </div>
        <div className="fc-age">
          {ageing.map((v, i) => (
            <div key={i}>
              <small>{["0–30", "31–60", "61–90", "91+"][i]} days</small>
              <b>{dollars(v)}</b>
            </div>
          ))}
        </div>
        <div className="fc-scroll">
          <table className="od-table">
            <thead>
              <tr>
                {labels.map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link
                      className="text-primary"
                      href={"/projects?id=" + p.id + "&view=Financials"}
                    >
                      {p.name}
                    </Link>
                  </td>
                  {values(p).map((v, i) => (
                    <td
                      key={i}
                      className={v != null && v < 0 ? "text-danger" : ""}
                    >
                      {v === null
                        ? "Review"
                        : i === 8
                          ? (v / 100).toFixed(2) + "%"
                          : dollars(v)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="card p-4 space-y-3">
        <div className="fc-line">
          <h3>Review queue · {matches.length}</h3>
          <button
            className="btn btn-sm"
            onClick={() =>
              downloadCSV(
                "review-queue",
                ["Reason", "WO", "Context", "Evidence"],
                matches.map((f) => [
                  f.kind,
                  f.id,
                  safeText(f.project),
                  safeText(f.text),
                ]),
              )
            }
          >
            Export queue
          </button>
        </div>
        <p className="od-note">
          Same-project and unresolved links are listed separately. Matches are
          suggestions. Verify the source before moving money.
        </p>
        <div className="fc-line">
          <select
            className="field"
            aria-label="Review scope"
            value={scope}
            onChange={(e) => {
              scopeTo(e.target.value);
              more(40);
            }}
          >
            <option value="projects">Project jobs only</option>
            <option value="all">All loaded jobs</option>
          </select>
          <select
            className="field"
            aria-label="Review status"
            value={reviewStatus}
            onChange={(e) => {
              setReviewStatus(e.target.value);
              more(40);
            }}
          >
            <option value="all">All review states</option>
            <option value="pending">Needs review</option>
            <option value="closed">Notes closed</option>
          </select>
          <select
            className="field"
            aria-label="Reason"
            value={kind}
            onChange={(e) => {
              select(e.target.value);
              more(40);
            }}
          >
            {["All", ...new Set(flags.map((f) => f.kind))].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <input
            className="field"
            placeholder="Find a job, supplier bill or project"
            aria-label="Find exception"
            value={query}
            onChange={(e) => {
              filter(e.target.value);
              more(40);
            }}
          />
        </div>
        <div className="fc-scroll">
          <table className="od-table">
            <tbody>
              {matches.slice(0, limit).map((f, i) => (
                <tr key={i}>
                  <td>
                    <Link
                      className="text-primary"
                      href={"/work-orders/view?id=" + f.id}
                    >
                      #{f.id}
                    </Link>
                    <br />
                    {f.kind}
                  </td>
                  <td>
                    {f.project}
                    <br />
                    <small>{f.text}</small>
                    {f.notes.length > 0 && (
                      <details className="my-2">
                        <summary className="cursor-pointer text-primary">
                          {f.notes.every((n) => n.state === "Closed")
                            ? "Review notes closed"
                            : "Review project notes"}{" "}
                          ({f.notes.length})
                        </summary>
                        {f.notes.map((note) => (
                          <p
                            key={note.projectId + "-" + note.id}
                            className="max-w-lg whitespace-pre-wrap break-words my-2"
                          >
                            <Link
                              className="underline"
                              href={
                                "/projects?id=" +
                                note.projectId +
                                "&view=Register&entry=" +
                                note.id
                              }
                            >
                              Register #{note.id} · {note.state}
                            </Link>{" "}
                            · {note.text}
                          </p>
                        ))}
                      </details>
                    )}
                  </td>
                  <td>
                    {f.kind === "Transfer" && !f.notes.length && (
                      <button
                        className="btn btn-sm"
                        onClick={() =>
                          choose("Move cost", {
                            Date: day,
                            Notes: f.text.slice(0, 240),
                            Project: String(
                              s.projects.find((p) => p.woIds.includes(f.id))
                                ?.id || "",
                            ),
                          })
                        }
                      >
                        Review transfer
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {matches.length > limit && (
          <button className="btn" onClick={() => more(limit + 80)}>
            Show more
          </button>
        )}
        {!matches.length && <p>No matching exceptions</p>}
      </section>
    </>
  );
}
