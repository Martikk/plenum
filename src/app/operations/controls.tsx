import { useState } from "react";
import { apiEnabled, operations, scanBill } from "@/lib/api";
import { parseCSV } from "@/lib/importer";
import { readBill } from "@/lib/bill";
import {
  matchReceipt,
  validate,
  type Entry,
  type Fields,
} from "@/lib/operations";
import { money2 } from "@/lib/logic";
import { useStore } from "@/lib/store";
import { downloadCSV } from "@/lib/csv";
type Review = { rows: Entry[]; choose: (action: string, f: Fields) => void };
export function BookFeed({ day }: { day: string }) {
  const [kind, select] = useState("Purchase"),
    [from, start] = useState(day.slice(0, 8) + "01"),
    [to, end] = useState(day);
  const [results, set] = useState<Awaited<
      ReturnType<typeof operations.books>
    > | null>(null),
    [error, fail] = useState(""),
    [busy, lock] = useState(false),
    [page, move] = useState(1);
  async function read(n: number) {
    lock(true);
    fail("");
    set(null);
    try {
      set(await operations.books({ kind, from, to, page: String(n) }));
      move(n);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  return (
    <details className="card p-4 space-y-3">
      <summary className="cursor-pointer">QuickBooks · live ledger</summary>
      <p className="od-note">
        Read-only · Use Review payments to reconcile exported invoices.
      </p>
      <fieldset
        disabled={busy}
        onChange={() => set(null)}
        className="flex flex-wrap gap-2"
      >
        <select
          aria-label="Transaction"
          className="field !w-auto"
          value={kind}
          onChange={(e) => select(e.target.value)}
        >
          {["Purchase", "Bill", "Payment", "JournalEntry"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input
          className="field !w-auto"
          type="date"
          aria-label="From"
          value={from}
          onChange={(e) => start(e.target.value)}
        />
        <input
          className="field !w-auto"
          type="date"
          aria-label="Through"
          value={to}
          onChange={(e) => end(e.target.value)}
        />
        <button className="btn" onClick={() => read(1)}>
          {busy ? "Reading…" : "Read transactions"}
        </button>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      {results && (
        <>
          <div className="max-h-80 overflow-auto">
            {results.map((r) => (
              <div key={r.id} className="fc-line">
                <span>
                  {r.date} · #{r.id} {r.doc}
                </span>
                <span>
                  {r.currency} {r.amount?.toFixed(2)}{" "}
                  {r.lines.map((l, i) => (
                    <span className="block" key={i}>
                      {l.account} · {l.side} {l.amount.toFixed(2)}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
          <button
            className="btn"
            disabled={page <= 1 || busy}
            onClick={() => read(page - 1)}
          >
            Previous
          </button>{" "}
          Page {page} · {results.length} rows{" "}
          <button
            className="btn"
            disabled={results.length < 100 || busy}
            onClick={() => read(page + 1)}
          >
            Next
          </button>
        </>
      )}
    </details>
  );
}

export function SupplierMatch({ rows, choose }: Review) {
  const [raw, set] = useState(""),
    [status, note] = useState("");
  let match: Fields | undefined,
    reason = "";
  const invoice = readBill(raw);
  try {
    match = matchReceipt(rows, invoice);
  } catch (e) {
    reason = (e as Error).message;
  }
  return (
    <details className="card p-4 space-y-3">
      <summary className="cursor-pointer">
        Match supplier invoice to PO and receipts
      </summary>
      <p className="od-note">
        Upload a scan or paste invoice text. Exact CAD matches use all received
        units still unbilled after returns. For partial invoices use Match bill.
      </p>
      {apiEnabled && (
        <input
          aria-label="Scan supplier invoice"
          type="file"
          accept="image/jpeg,image/png"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            set("");
            note("Reading invoice…");
            try {
              const image = await createImageBitmap(file),
                canvas = document.createElement("canvas"),
                ratio = Math.min(1, 2000 / Math.max(image.width, image.height));
              canvas.width = image.width * ratio;
              canvas.height = image.height * ratio;
              canvas
                .getContext("2d")!
                .drawImage(image, 0, 0, canvas.width, canvas.height);
              image.close();
              const png = canvas.toDataURL().split(",")[1];
              if (png.length > 5300000)
                throw Error("Crop the invoice and retry");
              set((await scanBill(png)).text);
              note("Check against the original before posting.");
            } catch (err) {
              note((err as Error).message);
            }
          }}
        />
      )}
      <p role="status">{status}</p>
      <textarea
        className="field !h-32"
        aria-label="Supplier invoice text"
        placeholder={"Vendor: ABC\nPO: 101\nInvoice: 123\nSubtotal: 100.00 CAD"}
        value={raw}
        onChange={(e) => set(e.target.value)}
      />
      {raw &&
        (match ? (
          <div className="fc-line">
            <span>
              {invoice[3]} · PO {match.PO} · {match.Quantity} units ·{" "}
              {money2(+match.Subtotal)}
            </span>
            <button
              className="btn"
              onClick={() => choose("Match bill", match!)}
            >
              Review match
            </button>
          </div>
        ) : (
          <p role="status">{reason}</p>
        ))}
    </details>
  );
}

const columns = [
  "EmployeeNo",
  "Date",
  "Due",
  "Gross",
  "Deductions",
  "Tax",
  "Net",
  "EmployerCost",
  "Reference",
];
export function PayImport({ rows, choose }: Review) {
  const people = useStore((s) => s.people);
  const [data, set] = useState<string[][]>([]),
    [error, fail] = useState("");
  return (
    <details className="card p-4 space-y-3">
      <summary className="cursor-pointer">
        Import payroll statements · CSV
      </summary>
      <p className="od-note">
        One row per employee and pay period. Dates YYYY-MM-DD. Tax is included
        in deductions. Employer cost means additional employer contributions.
        Review each statement before posting.
      </p>
      <button
        className="btn"
        onClick={() => downloadCSV("payroll-template", columns, [])}
      >
        CSV template
      </button>
      <input
        className="field"
        aria-label="Payroll provider CSV"
        type="file"
        accept=".csv"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          set([]);
          fail("");
          try {
            if (file.size > 2000000) throw Error("Use a file under 2 MB");
            const [head, ...lines] = parseCSV(await file.text());
            if (
              !head ||
              columns.some((c) => head.filter((k) => k === c).length !== 1) ||
              !lines.length
            )
              throw Error("Check the template headers and employee rows");
            set(
              lines.map((l) =>
                columns.map((c) => l[head.indexOf(c)]?.trim() ?? ""),
              ),
            );
          } catch (err) {
            fail((err as Error).message);
          }
        }}
      />
      {error && <p role="alert">{error}</p>}
      <div className="max-h-72 overflow-auto">
        {data.map((line, i) => {
          const [no, ...rest] = line,
            staff = people.filter((p) => p.employeeNo === no && no);
          try {
            if (staff.length !== 1) throw Error("No unique employee match");
            if (!line[5] || !line[7])
              throw Error(
                "Enter tax and employer contribution, including zero",
              );
            const f = validate(
              rows,
              "Time",
              "Pay statement",
              {
                Employee: String(staff[0].id),
                ...Object.fromEntries(rest.map((v, k) => [columns[k + 1], v])),
              },
              true,
            );
            return (
              <div className="fc-line" key={i}>
                <span>
                  {staff[0].name} · {f.Date} – {f.Due} · total cost{" "}
                  {money2(+f.Gross + +f.EmployerCost)}
                </span>
                <button
                  className="btn btn-sm"
                  onClick={() => choose("Pay statement", f)}
                >
                  Review statement
                </button>
              </div>
            );
          } catch (e) {
            return (
              <p key={i}>
                Row {i + 2} · {(e as Error).message}
              </p>
            );
          }
        })}
      </div>
    </details>
  );
}
