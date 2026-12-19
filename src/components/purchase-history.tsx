"use client";
import { downloadCSV } from "@/lib/csv";
import Link from "next/link";
import {RecordPreview} from "./record-preview";
import { useEffect, useState } from "react";
import { purchaseHistory, type PurchaseHistoryRow } from "@/lib/api";
import { money2 } from "@/lib/logic";
export function PurchaseHistory({ scope, project }: { scope: string;project:string }) {
  const [q, search] = useState(""),
    [mode, filter] = useState("all"),
    [page, go] = useState(0),
    [reload, retry] = useState(0);
  const [result, set] = useState<{
      rows: PurchaseHistoryRow[];
      total: number;
    } | null>(null),
    [error, fail] = useState("");
  useEffect(() => {
    const url = new URLSearchParams(window.location.search);
    search(url.get("po")?.slice(0, 100) || "");
  }, []);
  useEffect(() => {
    const abort = new AbortController();
    set(null);
    fail("");
    const timer = setTimeout(() => {
      purchaseHistory(
        new URLSearchParams({ wo: scope, ...(project?{project}:{}), q, mode, page: String(page) }),
        abort.signal,
      )
        .then((r) => {
          if (!abort.signal.aborted) set(r);
        })
        .catch((e) => {
          if (!abort.signal.aborted) fail(e.message || "History unavailable");
        });
    }, 220);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [scope, project, q, mode, page, reload]);
  const customer = mode === "customer";
  return (
    <section className="card p-4 space-y-3">
      <header className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="font-semibold">
          {project?"Project PO history":"All company PO history"} · all dates {scope && "· WO #" + scope}
        </h2>
        <button className="btn btn-sm" onClick={() => retry((n) => n + 1)}>
          Refresh history
        </button>
      </header>
      <div className="flex gap-2 flex-wrap">
        <input
          className="field flex-1 min-w-48"
          aria-label="Search PO history"
          type="search"
          maxLength={100}
          placeholder="PO #, material ID, supplier, invoice, work order or note"
          value={q}
          onChange={(e) => {
            search(e.target.value);
            go(0);
          }}
        />
        <select
          className="field !w-auto"
          aria-label="Reference type"
          value={mode}
          onChange={(e) => {
            filter(e.target.value);
            go(0);
          }}
        >
          <option value="all">All actual materials</option>
          <option value="material">Without supplier PO</option>
          <option value="explicit">With supplier PO</option>
          <option value="customer">Customer POs</option>
        </select>
      </div>
      <p className="text-ink-2 text-sm">
        {customer
          ? "Customer references from work orders, including closed jobs."
          : "Material IDs identify individual lines. Check the supplier reference and original order before reordering. Includes stock, returns and closed jobs."}
      </p>
      {error ? (
        <p role="alert">{error}</p>
      ) : !result ? (
        <p role="status">Searching history…</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 items-center text-sm">
            <span className="mr-auto" role="status">
              {result.total
                ? page * 50 +
                  1 +
                  "–" +
                  (page * 50 + result.rows.length) +
                  " of " +
                  result.total.toLocaleString("en-CA") +
                  (customer ? (result.total===1?" job":" jobs") : (result.total===1?" line":" lines"))
                : "No results for these filters"}
            </span>
            <button
              className="btn btn-sm"
              disabled={!result.rows.length}
              onClick={() => {
                const safe = (v: string | null) =>
                  v && /^[\s]*[=+@-]/.test(v) ? "'" + v : v;
                downloadCSV(
                  "Purchase-history-page-" + (page + 1),
                  [
                    "Work order",
                    "Name",
                    "Customer PO",
                    "Material ID",
                    "Supplier PO",
                    "Part",
                    "Supplier",
                    "Qty",
                    "Unit cost",
                    "Invoice",
                    "Invoice date",
                    "Status",
                    "Created",
                    "Note",
                  ],
                  result.rows.map((r) => [
                    r.wo,
                    safe(r.job),
                    safe(r.customer),
                    r.material,
                    safe(r.ref),
                    safe(r.item),
                    safe(r.vendor),
                    r.qty === null ? null : Number(r.qty),
                    r.cost === null ? null : Number(r.cost),
                    safe(r.invoice),
                    r.invoiced,
                    r.status,
                    r.day,
                    safe(r.note),
                  ]),
                );
              }}
            >
              CSV · this page
            </button>
            <button
              className="btn btn-sm"
              disabled={!page}
              onClick={() => go(0)}
            >
              First
            </button>
            <button
              className="btn btn-sm"
              disabled={!page}
              onClick={() => go(page - 1)}
            >
              Previous 50
            </button>
            <button
              className="btn btn-sm"
              disabled={(page + 1) * 50 >= result.total}
              onClick={() => go(page + 1)}
            >
              Next 50
            </button>
            <button
              className="btn btn-sm"
              disabled={(page + 1) * 50 >= result.total}
              onClick={() => go(Math.ceil(result.total / 50) - 1)}
            >
              Last
            </button>
          </div>
          {result.total > 0 && (
            <div
              className="overflow-auto max-h-80"
              tabIndex={0}
              role="region"
              aria-label="Historical purchases"
            >
              <table className="tbl w-full text-sm">
                <thead className="sticky top-0 bg-surface z-10">
                  <tr>
                    {(customer
                      ? ["Customer PO", "Work order", "Created", "Status"]
                      : [
                          "Supplier PO / Material",
                          "Work order",
                          "Item & supplier",
                          "Qty",
                          "Unit cost",
                          "Invoice",
                          "Status",
                          "Created",
                          "Internal note",
                        ]
                    ).map((x) => (
                      <th key={x}>{x}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((r) => {
                    const job = "/work-orders/view?id=" + r.wo;
                    const link = customer
                      ? job
                      : job + "&tab=materials&grid=1&material=" + r.material;
                    return (
                      <tr key={r.wo + "-" + r.material}>
                        <td>
                          <Link
                            className="text-primary font-medium"
                            href={link}
                          >
                            {customer ? r.customer : r.ref || "No linked PO"}
                          </Link>
                          {!customer && <RecordPreview title={"Material #"+r.material} href={link} label="Open material">
                            <p>{r.item} · WO #{r.wo}</p>
                            <p>Supplier · {r.vendor || "Unknown"}</p><p>Supplier PO · {r.ref || "Unconfirmed"}</p>
                            <p>Invoice · {r.invoice || "Not linked"}</p><p>Status · {r.status || "Unknown"}</p>
                            <p>{r.note}</p>
                            {!r.ref && <p className="review-note">Verify the original supplier order before linking. A reference in a note may belong to a return or another job.</p>}
                          </RecordPreview>}
                          {!customer && (
                            <small className="block text-ink-2 whitespace-nowrap">
                              {"Material " + r.material}
                            </small>
                          )}
                        </td>
                        <td>
                          <Link className="text-primary" href={job}>
                            #{r.wo}
                          </Link>
                          <div className="max-w-52 truncate" title={r.job}>
                            {r.job}
                          </div>
                        </td>
                        {customer ? (
                          <>
                            <td>{r.day?.slice(0, 10)}</td>
                            <td>{r.closed === "true" ? "Closed" : "Open"}</td>
                          </>
                        ) : (
                          <>
                            <td>
                              <div className="min-w-44 max-w-72 whitespace-normal">
                                {r.item}
                              </div>
                              <small className="text-ink-2">{r.vendor}</small>
                            </td>
                            <td>{r.qty}</td>
                            <td>
                              {r.cost == null ? "—" : money2(Number(r.cost))}
                            </td>
                            <td>
                              {r.invoice || "—"}
                              <small className="block">{r.invoiced}</small>
                            </td>
                            <td>{r.status || "—"}</td>
                            <td>{r.day?.slice(0, 10)}</td>
                            <td>
                              <div className="min-w-48 max-w-80 whitespace-normal">
                                {r.note}
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
