"use client";
import {Profit} from "./profit";
import { useState } from "react";
import { downloadCSV } from "@/lib/csv";
import { checkedRollup } from "@/lib/project-insight";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { money2, invoiceSubtotal, projectRollup } from "@/lib/logic";
import { revisedValue } from "@/lib/planning";
import type { Project, Invoice } from "@/lib/types";
import { Sheet, validMoney } from "./sheet";

export function Financials({ project: p }: { project: Project }) {
  const s = useStore(),
    can = useCan();
  const [error, setError] = useState("");
  const [created, setCreated] = useState(0);
  const rollup = checkedRollup(p,projectRollup(p, s),s.projects);
  const jobs = rollup.wos.filter((w) => w.kind === "WO");
  const billable = jobs.filter(
    (w) => !w.closed && !w.onHold && w.billType === "Billable",
  );
  const ids = new Set(jobs.map((w) => w.id));
  const invoices = s.invoices.filter(
    (i) => ids.has(i.woId) && i.status !== "Cancelled",
  );
  const budget = p.forecast ?? [];
  const committed = budget.reduce((a, r) => a + r.committed, 0);
  const remaining = budget.reduce((a, r) => a + r.remaining, 0);
  const forecast = rollup.cost + rollup.outstanding + rollup.planned + committed + remaining;
  const needsBase = !!p.importedCosts && p.baseValue == null;
  const value = revisedValue(p, rollup.value);
  const hold = (i: Invoice) =>
    i.lines.reduce(
      (n, l) =>
        n -
        (l.kind === "Holdback" || l.kind === "Holdback release" ? l.amount : 0),
      0,
    );
  const held = invoices.reduce((a, i) => a + hold(i), 0);
  const gross = invoices.reduce((a, i) => a + invoiceSubtotal(i) + hold(i), 0);
  const paid = invoices
    .filter((i) => i.status === "Paid")
    .reduce((n, i) => n + invoiceSubtotal(i), 0);
  const unpaid = invoices
    .filter((i) => i.status === "Sent")
    .reduce((n, i) => n + invoiceSubtotal(i), 0);
  const claims = (p.register ?? []).filter(
    (x) => (x.kind === "Progress claim" || (x.kind==="Change order" && (x.amountCents??0)>0)) && x.state === "Accepted",
  );
  const partial = rollup.incomplete ||
    rollup.wos.length !== p.woIds.length ||
    rollup.wos.some((w) => !s.contracts.some((c) => c.id === w.contractId));

  const [ref, setRef] = useState("");
  const eligible =
    ref === "release"
      ? jobs.filter(
          (w) =>
            invoices
              .filter((i) => i.woId === w.id)
              .reduce((n, i) => n + hold(i), 0) > 0,
        )
      : billable;
  const claim = claims.find((c) => ref === "claim" + c.id);
  const change = value - (p.baseValue ?? rollup.value);
  const tag = (id: string) => "[Project " + p.id + " / " + id + "]";
  const used = (id: string) =>
    invoices.some((i) => i.lines.some((l) => l.description.includes(tag(id))));
  const summary = Object.entries({
    "Base contract": needsBase ? null : p.baseValue ?? rollup.value,
    "Accepted changes": change,
    "Revised contract": needsBase ? null : value,
    "Actual labour": rollup.labour,
    "Materials incl. PST": rollup.materials,
    "Actual costs": rollup.cost,
    "Purchases on order":rollup.outstanding,"To order":rollup.planned,"Other commitments": committed,
    "Uncommitted to finish": remaining,
    "Forecast cost": forecast,
    "Forecast profit": needsBase || rollup.profit==null?null:value - forecast,
    "Budget remaining": p.budget == null ? null : p.budget - forecast,
    "Issued before holdback": invoices.filter(i=>i.status==="Sent"||i.status==="Paid").reduce((n,i)=>n+invoiceSubtotal(i)+hold(i),0),
    "Reserved, incl. drafts": gross,
    "Available to bill": needsBase ? null : value - gross,
    "Holdback incl. drafts": held,
    "Marked paid": paid,
    "Sent and unpaid": unpaid,
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Project finances</h2>
        <button
          className="btn btn-sm"
          disabled={partial}
          onClick={() =>
            downloadCSV(
              "project-" + p.id + "-finances",
              ["Category", "Item", "CAD", "Committed", "To finish"],
              [
                ...summary.map(([k, n]) => [
                  "Summary",
                  k,
                  n == null ? null : n.toFixed(2),
                ]),
                ...budget.map((row) => [
                  "Budget",
                  /^[=+@-]/.test(row.code.trim()) ? "'" + row.code : row.code,
                  row.budget,
                  row.committed,
                  row.remaining,
                ]),
                ...invoices.map((i) => [
                  "Invoice",
                  i.id + " · " + i.date + " · " + i.status,
                  invoiceSubtotal(i).toFixed(2),
                ]),
              ],
            )
          }
        >
          Export CSV
        </button>
      </div>
      <Profit project={p}/>
      {p.register?.some(item=>item.text.startsWith("Cost review · "))&&
        <details className="card p-3 text-sm">
          <summary className="cursor-pointer font-semibold">Cost review · {p.register.filter(item=>item.text.startsWith("Cost review · ")&&item.state!=="Closed").length} open notes</summary>
          {p.register.filter(item=>item.text.startsWith("Cost review · ")).map(item=>
            <p key={item.id} className="whitespace-pre-wrap py-2 border-b border-line">
              <a href={"/projects?id="+p.id+"&view=Register&entry="+item.id} className="text-primary underline">#{item.id} · {item.state}</a>{" "}{item.text}
            </p>)}
        </details>}
      {needsBase && <p className="text-sm">Enter the signed contract amount to enable project billing and forecasts. Historical invoices are shown below.</p>}
      {partial && (
        <p role="alert">
          Some work orders or contracts are missing. Cost totals are partial and
          billing is disabled.
        </p>
      )}
      <p className="label">
        CAD before tax · All non-cancelled invoices count toward billing limits,
        including drafts.
      </p>
      <div className="grid sm:grid-cols-3 grid-cols-2 gap-3">
        {summary.map(([name, n]) => (
          <div key={name} className="border-b border-line pb-2">
            <div className="label">{name}</div>
            <strong
              className="num"
              style={{
                color: n != null && n < 0 ? "var(--danger)" : undefined,
              }}
            >
              {n == null ? "—" : money2(n)}
            </strong>
          </div>
        ))}
        <div>
          <div className="label">Forecast margin</div>
          <strong>
            {!needsBase && value > 0 && rollup.profit!=null
              ? (((value - forecast) * 100) / value).toFixed(1) + "%"
              : "—"}
          </strong>
        </div>
      </div>
      <form
        key={String(p.baseValue)}
        className="flex gap-2 items-end flex-wrap"
        onSubmit={(e) => {
          e.preventDefault();
          const v = String(new FormData(e.currentTarget).get("base"));
          s.saveProject({ ...p, baseValue: v ? Number(v) : undefined });
        }}
      >
        <label className="label">
          Base contract before changes
          <input
            className="field block"
            type="number"
            name="base"
            step=".01"
            min={0}
            max={999999999}
            placeholder={needsBase ? "Signed amount" : "Use linked value"}
            defaultValue={p.baseValue}
          />
        </label>
        <button className="btn">Save base value</button>
      </form>
      <div className="flex justify-between gap-2">
        <h3 className="font-semibold">Cost plan</h3>
      </div>
      <p className="text-sm text-ink-2">
        Enter commitments outside linked purchases and the additional cost to
        finish. Reduce these balances when costs post. Applying the plan
        replaces the project budget with the sum of its codes.
      </p>
      <div className="overflow-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>Cost code</th>
              <th>Budget</th>
              <th>Open commitments</th>
              <th>To finish</th>
            </tr>
          </thead>
          <tbody>
            {budget.map((r, i) => (
              <tr key={i}>
                <td>{r.code}</td>
                <td>{money2(r.budget)}</td>
                <td>{money2(r.committed)}</td>
                <td>{money2(r.remaining)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="space-y-2">
        <h3 className="font-semibold">Change orders · billing status</h3>
        {!(p.register??[]).some(c=>c.kind==="Change order")&&<p>No changes recorded. Add a change order in Register.</p>}
        {(p.register??[]).filter(c=>c.kind==="Change order").map(c=>{
          const linked=invoices.filter(i=>i.lines.some(l=>l.description.includes(tag("claim"+c.id))))
          return <div key={c.id} className="flex gap-3 flex-wrap border-t border-line py-2">
            <strong>{c.text}</strong><span>{c.state}</span>
            <span>{c.amountCents==null?"Not priced":money2(c.amountCents/100)}</span>
            {linked.map(i=><span key={i.id}>Invoice #{i.id} · {i.status}</span>)}
            {!linked.length&&c.state==="Accepted"&&<span>No linked invoice · check previous claims</span>}
          </div>
        })}
      </section>
      <Sheet
        name="Edit cost plan"
        allowAdd
        columns={["Cost code", "Budget", "Committed", "To finish"]}
        rows={budget.map((r, i) => ({
          id: String(i),
          label: String(i + 1),
          cells: [
            r.code,
            String(r.budget),
            String(r.committed),
            String(r.remaining),
          ],
        }))}
        validate={([code, ...nums]) =>
          !code.trim() || code.length > 120
            ? "Check cost code"
            : nums.some((n) => !validMoney(n))
              ? "Enter non-negative amounts including zero"
              : ""
        }
        save={(updates) => {
          const rows = [...budget];
          for (const {
            id,
            cells: [code, b, c, r],
          } of updates) {
            const item = { code, budget: +b, committed: +c, remaining: +r };
            if (id.startsWith("new")) rows.push(item);
            else rows[+id] = item;
          }
          if (
            rows.length > 500 ||
            rows.reduce((n, x) => n + x.budget, 0) >= 1e9
          ) {
            setError(
              "Cost plans support up to 500 rows and a total below $1 billion.",
            );
            return;
          }
          s.saveProject({
            ...p,
            forecast: rows,
            budget:
              Math.round(100 * rows.reduce((n, x) => n + x.budget, 0)) / 100,
          });
        }}
      />
      <h3 className="font-semibold">Progress billing</h3>
      {can("invoices.edit") && !needsBase && !partial && (billable.length > 0 || held > 0) ? (
        <form
          className="flex gap-2 flex-wrap items-end"
          onSubmit={(e) => {
            e.preventDefault();
            setError("");
            setCreated(0);
            const f = new FormData(e.currentTarget),
              woId = Number(f.get("wo")),
              release = ref === "release",
              cents =
                claim?.amountCents ?? Math.round(Number(f.get("amount")) * 100);
            const available = release
              ? invoices
                  .filter((i) => i.woId === woId)
                  .reduce((n, i) => n + hold(i), 0)
              : value - gross;
            if (
              !cents ||
              cents < 0 ||
              cents > Math.round(available * 100) ||
              !eligible.some((w) => w.id === woId)
            ) {
              setError(
                "Check available balance for this billing type and work order.",
              );
              return;
            }
            if (ref && !release && used(ref)) {
              setError("This item already has an invoice.");
              return;
            }
            const phrase =
              claim?.text ||
              p.milestones.find((m) => ref === "ms" + m.id)?.text ||
              "Progress billing";
            const lines: Invoice["lines"] = [
              {
                kind: release ? "Holdback release" : "Progress",
                description:
                  tag(ref || "progress") +
                  " " +
                  (release ? "Holdback release" : phrase),
                amount: cents / 100,
              },
            ];
            const retention = release
              ? 0
              : Math.round((cents * Number(f.get("percent"))) / 100);
            if (retention)
              lines.push({
                kind: "Holdback",
                description: "Project holdback",
                amount: -retention / 100,
              });
            setCreated(s.createInvoice(woId, lines));
            setRef("");
            e.currentTarget.reset();
          }}
        >
          <label className="label">
            Bill against
            <select
              className="field block !w-52"
              value={ref}
              onChange={(e) => setRef(e.target.value)}
            >
              <option value="">Progress amount</option>
              <option value="release">Holdback release</option>
              {claims.map((c) => (
                <option
                  key={c.id}
                  value={"claim" + c.id}
                  disabled={used("claim" + c.id)}
                >
                  {c.kind} · {c.text}
                </option>
              ))}
              {p.milestones
                .filter((m) => m.done)
                .map((m) => (
                  <option
                    key={m.id}
                    value={"ms" + m.id}
                    disabled={used("ms" + m.id)}
                  >
                    Milestone · {m.text}
                  </option>
                ))}
            </select>
          </label>
          <label className="label">
            Work order
            <select className="field block !w-32" name="wo">
              {eligible.map((w) => (
                <option key={w.id} value={w.id}>
                  #{w.id}
                </option>
              ))}
            </select>
          </label>
          <label className="label">
            Gross amount
            <input
              className="field block !w-36"
              name="amount"
              key={ref}
              defaultValue={claim ? (claim.amountCents ?? 0) / 100 : undefined}
              readOnly={!!claim}
              required
              type="number"
              min=".01"
              step=".01"
            />
          </label>
          {ref !== "release" && (
            <label className="label">
              Holdback %
              <input
                className="field block !w-28"
                name="percent"
                required
                type="number"
                min={0}
                max={100}
                step=".01"
                defaultValue={0}
              />
            </label>
          )}
          <button disabled={!eligible.length} className="btn btn-primary">
            Create draft invoice
          </button>
        </form>
      ) : (
        <p>
          Billing requires invoice access, loaded records and an open billable
          work order.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {created > 0 && <p role="status">Draft #{created} created for review.</p>}
      {invoices.map((i) => (
        <Link
          className="block text-primary"
          key={i.id}
          href={"/invoices?open=" + i.id}
        >
          #{i.id} · {i.date} · {i.status} · {money2(invoiceSubtotal(i))}
        </Link>
      ))}
    </div>
  );
}
