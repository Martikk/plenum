"use client";
import { useState } from "react";
import { files, recordFiles, apiEnabled } from "@/lib/api";
import { useStore, useLookups } from "@/lib/store";
import { money2, ymd } from "@/lib/logic";
import {
  compareTrade,
  settlementError,
  sourceTrades,
  docError,
  tradeBalance,
  key,
  type Trade,
  type TradeDoc,
} from "@/lib/trades";
import type { Project, WorkOrder } from "@/lib/types";
import Link from "next/link";
export function Trades({
  project: p,
  jobs,
}: {
  project: Project;
  jobs: WorkOrder[];
}) {
  const rows = p.trades || [],
    s = useStore(),
    L = useLookups(),
    today = ymd(new Date());
  const [form, edit] = useState<Partial<Trade> | null>(null),
    [busy, set] = useState(false),
    [error, fail] = useState(""),
    [q, find] = useState("");
  const source = sourceTrades(jobs);
  const filtered = source.filter(({ wo, m }) =>
    [wo, m.item, m.vendor, m.vendorInvoice, m.orderRef]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  function save(t: Trade) {
    const invalid = settlementError(t);
    if (invalid) {
      fail(invalid);
      return false;
    }
    const current = useStore.getState().projects.find((x) => x.id === p.id);
    if (!current || current.updatedAt !== p.updatedAt) {
      fail(
        "Project changed. Check Documents for any uploaded file and refresh before saving.",
      );
      return false;
    }
    s.saveProject({
      ...current,
      trades: [t, ...rows.filter((x) => x.id !== t.id)],
    });
    fail("");
    return true;
  }
  return (
    <div className="space-y-3">
      <div className="flex justify-between flex-wrap gap-2">
        <h2 id="trade-start" className="font-semibold">
          Subtrades · {rows.length} packages
        </h2>
        {!form && (
          <button className="btn btn-primary" onClick={() => edit({})}>
            + Add subtrade
          </button>
        )}
      </div>
      <p className="text-ink-2">
        CAD before tax · Latest quote compared with the award and approved
        extras. Bills less credits are tracked here for review. Post costs only
        once in the work order.
      </p>
      {error && <p role="alert">{error}</p>}
      {form && (
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 p-3 bg-sunken rounded-lg"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              v = (k: string) => String(f.get(k) || "").trim();
            if (!key(v("vendor")) || !v("scope") || !v("next"))
              return fail("Add a vendor, scope and action.");
            if (
              save({
                id: form.id || crypto.randomUUID(),
                vendor: v("vendor"),
                scope: v("scope"),
                next: v("next"),
                owner: Number(v("owner")),
                due: v("due"),
                insurance: v("insurance"),
                clearance: v("clearance"),
                agreement: v("agreement"),
                wo: Number(v("wo")) || undefined,
                docs: form.docs || [],
              })
            ) {
              edit(null);
              find("");
            }
          }}
        >
          <label>
            Company
            <input
              name="vendor"
              className="field"
              readOnly={!!form.docs?.length}
              defaultValue={form.vendor}
              maxLength={120}
              required
            />
          </label>
          <label>
            Scope
            <input
              name="scope"
              className="field"
              defaultValue={form.scope}
              maxLength={240}
              required
            />
          </label>
          <label>
            Work order
            <select className="field" name="wo" defaultValue={form.wo || ""}>
              <option value="">Project</option>
              {jobs
                .filter((w) => w.kind === "WO")
                .map((w) => (
                  <option value={w.id} key={w.id}>
                    #{w.id}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Next action
            <input
              name="next"
              className="field"
              defaultValue={form.next}
              maxLength={240}
              required
            />
          </label>
          <label>
            Due
            <input
              type="date"
              className="field"
              name="due"
              defaultValue={form.due || today}
              required
            />
          </label>
          <label>
            Insurance expiry
            <input
              type="date"
              name="insurance"
              className="field"
              defaultValue={form.insurance}
            />
          </label>
          <label>
            WorkSafeBC clearance review
            <input
              type="date"
              name="clearance"
              className="field"
              defaultValue={form.clearance}
            />
          </label>
          <label>
            Contract reference
            <input
              name="agreement"
              maxLength={140}
              className="field"
              defaultValue={form.agreement}
            />
          </label>
          <label>
            Owner
            <select
              name="owner"
              className="field"
              defaultValue={form.owner || p.ownerId || ""}
              required
            >
              <option value="">Choose staff</option>
              {s.people
                .filter((x) => x.kind === "staff")
                .map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          <div className="flex gap-2">
            <button className="btn btn-primary">Save package</button>
            <button type="button" className="btn" onClick={() => edit(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <input
        type="search"
        aria-label="Find subtrade"
        className="field"
        placeholder="Company, scope, PO, quote or bill number"
        value={q}
        onChange={(e) => find(e.target.value)}
      />
      {source.length > 0 && (
        <details open={!rows.length} className="rounded-lg p-3 bg-sunken">
          <summary className="cursor-pointer font-medium">
            Linked work & quote lines · {filtered.length} ·{" "}
            {filtered.filter((x) => !x.m.unitCost).length} without price
          </summary>
          <p className="text-ink-2 py-2">
            Original line amounts before tax. One bill can cover several lines.
            Package totals above or below exclude these references to prevent
            double counting.
          </p>
          <div className="max-h-96 overflow-auto divide-y divide-line">
            {filtered.map(({ wo, m, quote }, i) => (
              <div
                className="grid gap-2 sm:grid-cols-3 py-2 break-words"
                key={i}
              >
                <div>
                  <Link
                    className="text-primary"
                    href={"/work-orders/view?id=" + wo}
                  >
                    #{wo} · {quote ? "Estimate" : "Work order"} →
                  </Link>
                  <strong className="block">
                    {m.vendor || "Unknown vendor"}
                  </strong>
                  {m.item}
                </div>
                <div>
                  {m.orderRef && <p>PO {m.orderRef}</p>}
                  {!quote && (
                    <p>
                      {m.vendorInvoice
                        ? "Bill " + m.vendorInvoice
                        : "No bill reference"}{" "}
                      {m.vendorInvoiceDate}
                    </p>
                  )}
                  {m.reconciledAt
                    ? "Cost checked"
                    : m.vendorInvoice
                      ? "Check cost"
                      : m.status}
                </div>
                <div>
                  <strong>
                    {m.unitCost ? money2(m.qty * m.unitCost) : "Check price"}
                  </strong>
                  {!form && !busy && (
                    <button
                      className="btn btn-sm block mt-1"
                      onClick={() => {
                        edit({
                          vendor: m.vendor,
                          scope: m.item.slice(0, 240),
                          wo:
                            jobs.find((w) => w.id === wo)?.kind === "WO"
                              ? wo
                              : undefined,
                          next: quote
                            ? "Confirm award"
                            : "Verify supplier bill " + (m.vendorInvoice || ""),
                        });
                        document
                          .getElementById("trade-start")
                          ?.scrollIntoView({ block: "center" });
                      }}
                    >
                      Start package
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
      {rows
        .filter((t) =>
          [t.vendor, t.scope, t.wo, ...t.docs.map((x) => x.ref)]
            .join(" ")
            .toLowerCase()
            .includes(q.trim().toLowerCase()),
        )
        .map((t) => {
          const b = tradeBalance(t);
          return (
            <section
              className="space-y-3 rounded-lg border border-line p-3 break-words"
              key={t.id}
            >
              <div className="flex justify-between gap-2">
                <strong>
                  {t.vendor} · {t.scope}
                  <small className="block font-normal">
                    Contract {t.agreement || "missing"} · Insurance{" "}
                    {t.insurance || "unverified"} · WorkSafeBC review{" "}
                    {t.clearance || "missing"}
                  </small>
                </strong>
                <button
                  className="btn btn-sm"
                  disabled={busy || !!form}
                  onClick={() => edit(t)}
                >
                  Edit
                </button>
              </div>
              <p>
                {L.person(t.owner)?.name} · {t.due < today ? "Overdue " : ""}
                {t.due} · {t.next}{" "}
                {t.wo && (
                  <Link
                    className="text-primary"
                    href={"/work-orders/view?id=" + t.wo}
                  >
                    #{t.wo}
                  </Link>
                )}
              </p>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {[
                  b.quote,
                  b.committed,
                  b.billed,
                  b.left,
                  b.held,
                  b.payment,
                  b.payable,
                  b.billed - b.payment,
                ].map((n, i) => (
                  <div key={i} className="p-2 bg-sunken rounded">
                    <span className="text-ink-2">
                      {
                        [
                          "Latest quote",
                          "Award + extras",
                          "Net bills",
                          "Left to bill",
                          "Held",
                          "Paid",
                          "Due now",
                          "Unpaid incl. holdback",
                        ][i]
                      }
                    </span>
                    <strong className="block">
                      {n == null ? "—" : money2(n / 100)}
                    </strong>
                  </div>
                ))}
              </div>
              <p className="text-ink-2">
                Reconciliation ·{" "}
                {b.warning ||
                  (!b.committed
                    ? "Waiting for PO"
                    : b.left
                      ? "Partial billing"
                      : b.payable
                        ? "Payment pending"
                        : b.held
                          ? "Release pending"
                          : "Balanced")}{" "}
                · Recorded payments only, no bank transfer.
              </p>
              {b.warning && <p style={{ color: "var(--warn)" }}>{b.warning}</p>}
              {compareTrade(t, jobs).map((x) => (
                <p key={x.id} className="text-sm">
                  WO check · {x.ref} ·{" "}
                  {!x.count
                    ? "No matching supplier and reference"
                    : x.difference == null
                      ? "Price missing"
                      : x.difference === 0
                        ? "Matched " + x.count + " lines"
                        : "Variance " + money2(x.difference / 100)}
                </p>
              ))}
              {t.docs.map((d) => (
                <div
                  className="flex gap-2 flex-wrap items-center border-t border-line pt-2"
                  key={d.id}
                >
                  <span className={d.voidReason ? "line-through" : ""}>
                    {d.date} · {d.kind} {d.ref} · {money2(d.cents / 100)}
                  </span>
                  {d.file && (
                    <button
                      className="text-primary break-all"
                      onClick={async () => {
                        try {
                          const a = document.createElement("a");
                          a.href = await files.url(d.file!);
                          a.download = d.name || d.ref;
                          a.click();
                        } catch (e) {
                          fail((e as Error).message);
                        }
                      }}
                    >
                      ↓ {d.name}
                    </button>
                  )}
                  {d.voidReason ? (
                    "Void · " + d.voidReason
                  ) : (
                    <button
                      className="text-ink-2 ml-auto"
                      disabled={busy || !!form}
                      onClick={() => {
                        const reason = prompt(
                          "Reason for voiding " + d.ref,
                        )?.trim();
                        if (reason)
                          save({
                            ...t,
                            docs: t.docs.map((x) =>
                              x === d ? { ...x, voidReason: reason } : x,
                            ),
                          });
                      }}
                    >
                      Void
                    </button>
                  )}
                </div>
              ))}
              {!form && (
                <form
                  className="flex flex-wrap gap-2 items-end"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const el = e.currentTarget,
                      f = new FormData(el),
                      doc: TradeDoc = {
                        id: crypto.randomUUID(),
                        date: String(f.get("date")),
                        kind: String(f.get("kind")),
                        ref: String(f.get("ref")).trim(),
                        cents: Math.round(Number(f.get("amount")) * 100),
                      };
                    const err = docError(rows, t, doc);
                    if (err) return fail(err);
                    const file = f.get("file") as File | null;
                    set(true);
                    try {
                      if (file?.name) {
                        doc.file = (
                          await recordFiles.upload("project", p.id, file)
                        ).id;
                        doc.name = file.name;
                      }
                      if (save({ ...t, docs: [...t.docs, doc] })) el.reset();
                    } catch (e) {
                      fail((e as Error).message);
                    } finally {
                      set(false);
                    }
                  }}
                >
                  <label>
                    Document
                    <select name="kind" className="field">
                      {[
                        "Quote",
                        "Award / PO",
                        "Approved extra",
                        "Bill",
                        "Credit",
                        "Holdback",
                        "Release",
                        "Payment",
                      ].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Reference
                    <input
                      name="ref"
                      className="field !w-36 block"
                      maxLength={90}
                      required
                    />
                  </label>
                  <label>
                    Amount (CAD)
                    <input
                      name="amount"
                      className="field !w-36 block"
                      type="number"
                      min="0.01"
                      step=".01"
                      required
                    />
                  </label>
                  <label>
                    Date
                    <input
                      name="date"
                      className="field"
                      type="date"
                      defaultValue={today}
                      required
                    />
                  </label>
                  {apiEnabled ? (
                    <label className="max-w-full">
                      Internal PDF or photo · up to 4 MB
                      <input
                        type="file"
                        className="block max-w-full"
                        name="file"
                        accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
                      />
                    </label>
                  ) : (
                    <small>Attachments require a connected workspace.</small>
                  )}
                  <button disabled={busy} className="btn btn-primary">
                    Add record
                  </button>
                </form>
              )}
            </section>
          );
        })}
    </div>
  );
}
