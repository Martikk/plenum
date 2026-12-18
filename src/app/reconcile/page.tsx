"use client";
import { useState } from "react";
import { PageHeader } from "@/components/ui";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { downloadCSV } from "@/lib/csv";
import { columns, matchLedger } from "@/lib/reconcile";
import { money2 } from "@/lib/logic";
import {ImportBill,header} from "@/components/import-bill";
import Link from "next/link";

export default function Reconcile() {
  const s = useStore(),
    can = useCan();
  const [text, set] = useState(""),
    [msg, note] = useState("");
  if (!can("office.records")) return <p>Office access required.</p>;
  let rows: ReturnType<typeof matchLedger> = [],
    error = "";
  try {
    if (text.trim())
      rows = matchLedger(
        text,
        s.invoices,
        s.workOrders,
        s.settings.booksClosedThrough,
      );
  } catch (e) {
    error = (e as Error).message;
  }
  const ready = rows.filter((x) => !x.reason);
  const authorized = can("invoices.approve") && can("invoices.edit");
  return (
    <div className="space-y-4">
      <PageHeader
        title="Reconciliation"
        sub="Match CAD payments to sent or manually paid invoices and supplier bills to received purchases."
        actions={
          <button
            className="btn"
            onClick={() => downloadCSV("ledger", columns, [])}
          >
            CSV template
          </button>
        }
      />
      <ImportBill approve={authorized} append={row=>set(prev=>(prev.trimEnd()||header)+"\n"+row)}/>
      <section className="card p-4 space-y-3">
        <p>
          Payment · transaction ID, date, invoice number and total including
          GST. Leave vendor and order blank.
        </p>
        <p>
          Bill · supplier invoice number and subtotal before tax. Include vendor
          and order reference. Use YYYY-MM-DD.
        </p>
        <input
          className="max-w-full"
          type="file"
          accept=".csv,.tsv"
          aria-label="Import statement"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) {
              set("");
              note("");
              if (f.size > 5000000) return note("File exceeds 5 MB");
              set(await f.text());
            }
          }}
        />
        <textarea
          aria-label="Statement rows"
          className="field font-mono h-28"
          value={text}
          placeholder={columns.join(",")}
          onChange={(e) => {
            set(e.target.value);
            note("");
          }}
        />
        {error && <p role="alert">{error}</p>}
        {msg && <p role="status">{msg}</p>}
      </section>
      {!!rows.length && (
        <section className="card overflow-auto">
          <div className="p-3 flex flex-wrap gap-3 items-center">
            <strong>
              {ready.length} exact matches · {rows.length - ready.length}{" "}
              excluded
            </strong>
            {authorized ? (
              <button
                disabled={!ready.length}
                className="btn btn-primary ml-auto"
                onClick={() => {
                  if (
                    !confirm(
                      "Match " +
                        ready.filter((x) => x.type === "PAYMENT").length +
                        " payments to invoices and reconcile " +
                        ready.filter((x) => x.type === "BILL").length +
                        " supplier bills? No funds will move.",
                    )
                  )
                    return;
                  for (const x of ready) {
                    if (x.type === "PAYMENT")
                      s.updateInvoice(+x.number, {
                        status: "Paid",
                        settlement: {
                          date: x.date,
                          cents: x.cents,
                          reference: x.reference,
                        },
                      });
                    else
                      s.updateMaterials(x.refs, {
                        vendorInvoice: x.number,
                        vendorInvoiceDate: x.date,
                        reconciledAt: new Date().toISOString(),
                      });
                  }
                  note(
                    ready.length +
                      " matches submitted. Check sync status before exporting.",
                  );
                }}
              >
                Apply exact matches
              </button>
            ) : (
              <p>Invoice approval and editing permissions required to apply.</p>
            )}
          </div>
          <table className="tbl">
            <thead>
              <tr>
                {[
                  "Type",
                  "Number",
                  "Date",
                  "Reference",
                  "Amount",
                  "Result",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((x, i) => (
                <tr key={i}>
                  <td>{x.type}</td>
                  <td>{x.number}</td>
                  <td>{x.date}</td>
                  <td>
                    {x.type === "BILL"
                      ? x.vendor + " · " + x.order
                      : x.reference}
                  </td>
                  <td>
                    {Number.isFinite(x.cents) ? money2(x.cents / 100) : "—"}
                  </td>
                  <td>{x.reason || "Exact match"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <section className="card p-4 space-y-2">
        <h2 className="font-semibold">Matched payments</h2>
        {s.invoices
          .filter((i) => i.settlement)
          .map((i) => (
            <Link
              key={i.id}
              className="block text-primary"
              href={"/invoices?open=" + i.id}
            >
              #{i.id} · {i.settlement!.reference} · {i.settlement!.date} ·{" "}
              {money2(i.settlement!.cents / 100)}
            </Link>
          ))}
        <Link className="block text-primary" href="/purchasing">
          Review supplier bills →
        </Link>
      </section>
    </div>
  );
}
