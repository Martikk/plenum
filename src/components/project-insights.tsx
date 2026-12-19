"use client";
import {RateReview} from "./report-schedule"
import Link from "next/link";
import { useState, useRef } from "react";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { apiEnabled, ensureArchive, operations } from "@/lib/api";
import { invoiceSubtotal, money2, projectRollup } from "@/lib/logic";
import {
  projectHistory,
  quality,
  statement,
  type Rollup,
} from "@/lib/project-insight";
import type { Entry } from "@/lib/operations";
import type { Project } from "@/lib/types";
import { downloadCSV } from "@/lib/csv";
import {ForecastReview} from "./forecast-review";
import { MoneyPanel, Meter, dollars } from "./money-panel";
import css from "./project-insights.module.css";

export function ProjectInsights({
  project: p,
  open,
}: {
  project: Project;
  open: (name: string) => void;
}) {
  const s = useStore(),
    can = useCan();
  const access = can("invoices.approve");
  const [entries, postings] = useState<Entry[] | null>(null);
  const [status, setStatus] = useState("");
  const [busy, loading] = useState(false);
  const filterRef = useRef<HTMLSelectElement>(null);
  const [filter, setFilter] = useState("All jobs");
  const [month, pick] = useState("");
  const [limit, more] = useState(6);
  const [period, setPeriod] = useState(6);
  const r = projectRollup(p, s);
  const q = quality(p, r, s.projects);
  const adjusted = access && entries !== null;
  const data = statement(p, r, q.hold, adjusted ? entries : []);
  const linked = new Set(r.wos.map((w) => w.id));
  const absent = p.woIds.filter((id) => !linked.has(id));
  const excluded = s.invoices.filter(
    (i) => linked.has(i.woId) && i.status !== "Sent" && i.status !== "Paid",
  );
  const months = projectHistory(p, r, s.invoices, s.people);
  const billedJobs = new Set(
    months.flatMap((m) => m.invoices.map((i) => i.woId)),
  );
  const visible = [
    ...months.filter((m) => m.label !== "Undated").slice(0, period),
    ...months.filter((m) => m.label === "Undated"),
  ];
  const selected = visible.find((m) => m.label === month) ?? visible[0];
  const peak = Math.max(
    1,
    ...visible.flatMap((m) => [
      Math.abs(m.issued),
      Math.abs(m.paid),
      Math.abs(m.cost),
    ]),
  );
  const flagged = new Set(
    r.lines
      .filter(({ w, unknown }) => {
        const ledger = p.importedCosts?.[w.id];
        return (
          unknown ||
          ledger?.zeroHours ||
          ledger?.zeroItems ||
          q.shared.includes(w.id) ||
          q.noCost.includes(w.id) ||
          w.materials.some(
            (m) =>
              m.qty &&
              !m.unitCost &&
              !(ledger && Object.hasOwn(ledger.materials, m.id)),
          )
        );
      })
      .map((x) => x.w.id),
  );
  const lines = r.lines
    .filter(
      (l) =>
        filter === "All jobs" ||
        (filter === "Needs review"
          ? flagged.has(l.w.id)
          : filter === "Negative spread"
            ? l.profit < 0
            : filter === "No invoice"
              ? !billedJobs.has(l.w.id)
              : l.revenue !== l.paid),
    )
    .sort((a, b) => a.profit - b.profit);
  async function load(kind: "archive" | "finance") {
    setStatus("");
    loading(true);
    try {
      if (kind === "finance") {
        const rows = apiEnabled
          ? await operations.load("Finance")
          : JSON.parse(
              localStorage.getItem("plenum-office-demo-Finance") || "[]",
            );
        postings(rows);
      } else {
        for (let i = 0; i < absent.length; i += 200)
          await ensureArchive({ ids: absent.slice(i, i + 200).join(",") });
        if (
          absent.some(
            (id) => !useStore.getState().workOrders.some((w) => w.id === id),
          )
        )
          setStatus(
            "Some records could not be loaded. Check access and archived jobs.",
          );
      }
    } catch {
      setStatus("Could not load records. Check your connection and retry.");
      if (kind === "finance") postings(null);
    } finally {
      loading(false);
    }
  }
  if (q.empty)
    return (
      <p className={css.hint}>
        No linked work orders. Billing, costs and profit are unavailable.
      </p>
    );
  return (
    <section className={css.insights} aria-label="Financial dashboard">
      <MoneyPanel data={data} adjusted={adjusted} />
      {q.hold && !q.shared.length && r.profit!=null && <p className="review-note">Recorded gross before finance postings · <strong>{money2(r.profit)}</strong>. Final profit pending checks on {q.hours} hours, {q.items} materials and {q.noCost.length} billed jobs without costs.</p>}
      {r.invoiced===0 && r.cost>0 && !absent.length && <div className="review-note">
        <strong>Check revenue · {money2(r.cost)} in direct costs with no net issued revenue</strong>
        <p>Compare the customer, contract and invoice register before allocating any revenue.</p>
        {s.invoices.filter(i=>linked.has(i.woId) && i.status==="Cancelled").map(i=><p key={i.id}>Cancelled invoice #{i.id} · WO #{i.woId} · {money2(invoiceSubtotal(i))} excluded</p>)}
        {r.lines.map(l=><Link key={l.w.id} className="btn btn-sm mr-2" href={"/work-orders/view?id="+l.w.id+"&tab=invoices"}>WO #{l.w.id} · invoices</Link>)}
        <Link href="/invoices" className="text-primary">Invoice register →</Link>
      </div>}
      {["manager","ceo"].includes(s.persona)&&<RateReview key={p.id} id={p.id} gross={adjusted || q.shared.length ? null : r.profit}/> }
      <ForecastReview project={p} data={data}/>
      <div className={css.tools}>
        {access && (
          <>
            <button
              className="btn btn-sm"
              disabled={busy}
              onClick={() => load("finance")}
            >
              {adjusted ? "Refresh postings" : "Include approved postings"}
            </button>
            {adjusted && (
              <button className="btn btn-sm" onClick={() => postings(null)}>
                Show work orders only
              </button>
            )}
            <Link className="text-primary" href="/operations?area=Finance">
              Financial Control Center →
            </Link>
          </>
        )}
        <button className="btn btn-sm" onClick={() => open("Financials")}>
          Budget &amp; billing →
        </button>
      </div>
      <p className={css.hint} role="status">
        {busy
          ? "Loading records…"
          : status ||
            (adjusted
              ? "Revenue transfers " +
                dollars(data.revenueTransfer) +
                " · Approved postings included above. Job and invoice details stay at source values."
              : "Work order basis. Excludes transfers, overhead and unposted rate changes.")}
      </p>
      {(q.hold ||
        p.importedCosts ||
        data.billed !== data.paid ||
        (p.budget != null && data.cost + data.remaining > data.budget!)) && (
        <div className={css.alerts}>
          {q.hold && (
            <p>
              {adjusted
                ? "Adjusted revenue less recorded direct costs"
                : "Issued less recorded direct costs"}{" "}
              {dollars(data.revenue - data.cost)}. Profit is withheld until
              records are verified.
            </p>
          )}
          {p.importedCosts && <p>Imported costs are provisional.</p>}
          {!!q.noCost.length && (
            <p>
              Revenue without direct costs on{" "}
              {q.noCost.map((id) => (
                <Link key={id} href={"/work-orders/view?id=" + id}>
                  #{id}{" "}
                </Link>
              ))}
              . Check for consolidated billing or missing entries.
            </p>
          )}
          {!!flagged.size && (
            <button
              onClick={() => {
                setFilter("Needs review");
                more(6);
                filterRef.current?.focus({ preventScroll: true });
                filterRef.current?.scrollIntoView({ block: "center" });
              }}
            >
              Review flagged jobs ({flagged.size})
            </button>
          )}
          {!!absent.length && (
            <p>
              {absent.length} linked records unavailable.{" "}
              {apiEnabled && (
                <button disabled={busy} onClick={() => load("archive")}>
                  Load archived records
                </button>
              )}
            </p>
          )}
          {r.lines.some((l) => l.unknown) && (
            <p>
              Check changed imports, contract links or missing staff on flagged
              jobs.
            </p>
          )}
          {!!q.shared.length && (
            <p>
              Shared jobs need allocation:{" "}
              {q.shared.map((id) => (
                <Link key={id} href={"/work-orders/view?id=" + id}>
                  #{id}{" "}
                </Link>
              ))}
            </p>
          )}
          {!!q.hours && (
            <p>{q.hours.toFixed(2)} imported hours at zero cost.</p>
          )}
          {!!q.items && (
            <p>
              {q.items}{" "}
              {q.items === 1 ? "material line needs" : "material lines need"} a
              price check.{" "}
              <Link href={"/purchasing?project=" + p.id}>Review purchases</Link>
            </p>
          )}
          {data.budget != null && data.cost + data.remaining > data.budget && (
            <p>
              Forecast exceeds budget by{" "}
              {dollars(data.cost + data.remaining - data.budget)}.{" "}
              <button onClick={() => open("Financials")}>
                Review forecast
              </button>
            </p>
          )}
          {data.billed !== data.paid && (
            <p>
              Sent balance {dollars(data.billed - data.paid)}.{" "}
              <button
                onClick={() => {
                  setFilter("Unpaid");
                  more(6);
                  filterRef.current?.focus({ preventScroll: true });
                  filterRef.current?.scrollIntoView({ block: "center" });
                }}
              >
                Show related jobs
              </button>
            </p>
          )}
        </div>
      )}
      <div className={css.tools}>
        <h3>Monthly billing & costs</h3>
        {months.length > 6 && (
          <select
            aria-label="Activity months"
            className="field !w-auto"
            value={period}
            onChange={(e) => setPeriod(+e.target.value)}
          >
            <option value={6}>Latest 6</option>
            <option value={12}>Latest 12</option>
            <option value={Math.max(13, months.length)}>All months</option>
          </select>
        )}
      </div>
      {!selected ? (
        <p className={css.hint}>No issued invoices or recorded costs yet.</p>
      ) : (
        <>
          <p className={css.hint}>
            Select an active month. Billing uses invoice dates, labour uses work
            dates and parts use vendor bill, receipt or reconciliation dates.
            Undated includes imported totals. Paid amounts follow the original
            invoice month.
          </p>
          <div className={css.months}>
            {visible.map((m) => (
              <button
                key={m.label}
                aria-pressed={selected.label === m.label}
                onClick={() => pick(m.label)}
              >
                <strong>{m.label}</strong>
                <span>Issued {dollars(m.issued)}</span>
                <Meter value={m.issued} max={peak} tone="#5499dc" />
                <span>Costs {dollars(m.cost)}</span>
                <Meter value={m.cost} max={peak} tone="#e99140" />
                <span>Paid status {dollars(m.paid)}</span>
                <Meter value={m.paid} max={peak} tone="#29a687" />
              </button>
            ))}
          </div>
          <div className={css.hint} aria-live="polite">
            {selected.label} · Labour {dollars(selected.labour)} · Materials{" "}
            {dollars(selected.materials)} · {selected.invoices.length} issued
          </div>
          <div className={css.bills}>
            {selected.invoices.map((i) => (
              <Link key={i.id} href={"/invoices?open=" + i.id}>
                <b>#{i.id}</b>
                <span>{i.date}</span>
                <span>{i.status}</span>
                <strong>{money2(invoiceSubtotal(i))}</strong>
              </Link>
            ))}
          </div>
        </>
      )}
      {!!excluded.length && (
        <details>
          <summary className="cursor-pointer text-sm font-semibold">
            Excluded from revenue · {excluded.length} invoices
          </summary>
          <p className={css.hint}>
            Cancelled invoices and invoices awaiting issue do not count as
            revenue. Check the original before reissuing.
          </p>
          <div className={css.bills}>
            {excluded.map((i) => (
              <Link key={i.id} href={"/invoices?open=" + i.id}>
                <b>#{i.id}</b>
                <span>{i.date}</span>
                <span>{i.status}</span>
                <strong>{money2(invoiceSubtotal(i))}</strong>
              </Link>
            ))}
          </div>
        </details>
      )}
      <div className={css.tools}>
        <h3>Work order detail · {lines.length}</h3>
        <select
          ref={filterRef}
          aria-label="Filter job results"
          className="field !w-auto"
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            more(6);
          }}
        >
          {[
            "All jobs",
            "Needs review",
            "Negative spread",
            "No invoice",
            "Unpaid",
          ].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button
          className="btn btn-sm"
          disabled={!lines.length}
          onClick={() =>
            downloadCSV(
              "project-" + p.id + "-jobs",
              [
                "Work order",
                "Billed",
                "Paid status amount",
                "Labour",
                "Materials",
                "Gross profit",
                "Data",
              ],
              lines.map((l) => [
                l.w.id,
                l.revenue.toFixed(2),
                l.paid.toFixed(2),
                l.labour.toFixed(2),
                l.materials.toFixed(2),
                q.hold ? null : l.profit.toFixed(2),
                q.hold
                  ? "Review required"
                  : p.importedCosts
                    ? "Provisional"
                    : "Work orders",
              ]),
            )
          }
        >
          Export CSV
        </button>
      </div>
      <p className={css.hint}>
        Lowest billed revenue less recorded cost first. Unbilled work can show a
        negative spread.
      </p>
      {lines.length ? (
        <div className={css.table}>
          <table>
            <thead>
              <tr>
                {[
                  "Work order",
                  "Billed",
                  "Labour",
                  "Materials",
                  "Gross profit",
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.slice(0, limit).map((l) => (
                <tr key={l.w.id}>
                  <td>
                    <Link href={"/work-orders/view?id=" + l.w.id}>
                      #{l.w.id} · {l.w.name || l.w.customerRequest}
                    </Link>
                    {flagged.has(l.w.id) && " · Check records"}
                  </td>
                  <td>{money2(l.revenue)}</td>
                  <td>{money2(l.labour)}</td>
                  <td>{money2(l.materials)}</td>
                  <td
                    style={{
                      color:
                        !q.hold && l.profit < 0 ? "var(--danger)" : undefined,
                    }}
                  >
                    {q.hold ? "—" : money2(l.profit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No matching work orders.</p>
      )}
      {lines.length > limit && (
        <button className="btn btn-sm" onClick={() => more(limit + 20)}>
          Show more
        </button>
      )}
    </section>
  );
}

export function PortfolioChart({
  items,
}: {
  items: { p: Project; r: Rollup }[];
}) {
  const [sort, order] = useState("Largest bills");
  const rows = [...items]
    .sort((a, b) =>
      sort === "Largest bills"
        ? b.r.invoiced - a.r.invoiced
        : sort === "Highest costs"
          ? b.r.cost - a.r.cost
          : b.r.invoiced - b.r.collected - (a.r.invoiced - a.r.collected),
    )
    .slice(0, 5);
  const peak = Math.max(
    1,
    ...rows.flatMap(({ r }) => [Math.abs(r.cost), Math.abs(r.invoiced)]),
  );
  if (!rows.length) return null;
  return (
    <section
      className={"card p-4 " + css.insights}
      aria-label="Project comparison"
    >
      <div className={css.tools}>
        <h3>Billing vs. direct costs</h3>
        <select
          className="field !w-auto"
          aria-label="Rank projects"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          {["Largest bills", "Highest costs", "Largest unpaid balance"].map(
            (k) => (
              <option key={k}>{k}</option>
            ),
          )}
        </select>
      </div>
      <p className={css.hint}>
        Top {rows.length} in this view · Work order amounts, before allocations.
        Open a project for details.
      </p>
      {rows.map(({ p, r }) => (
        <Link key={p.id} href={"/projects?id=" + p.id} className={css.compare}>
          <strong>{p.name}</strong>
          <span>
            Billed {money2(r.invoiced)}
            <Meter value={r.invoiced} max={peak} tone="#5499dc" />
          </span>
          <span>
            Costs {money2(r.cost)}
            <Meter value={r.cost} max={peak} tone="#e99140" />
          </span>
          <span>Unpaid {money2(r.invoiced - r.collected)}</span>
        </Link>
      ))}
    </section>
  );
}
