"use client";
import { useState } from "react";
import { tradeBalance } from "@/lib/trades";
import type { Project } from "@/lib/types";
import { dollars, type Statement } from "./money-panel";
export function ForecastReview({
  project: p,
  data: d,
}: {
  project: Project;
  data: Statement;
}) {
  const trades = (p.trades || []).map(tradeBalance);
  const open = trades.reduce((n, b) => n + Math.max(0, b.left), 0);
  const [risk, set] = useState(0),
    [overlap, adjust] = useState(""),
    [extra, change] = useState("");
  const duplicate = Math.round(Number(overlap) * 100),
    uncovered = open - duplicate;
  const invalid =
    duplicate < 0 ||
    duplicate > Math.min(d.remaining, open) ||
    risk < 0 ||
    risk > 100 ||
    Number(extra) < 0;
  const cost =
    d.cost +
    d.remaining +
    uncovered +
    Math.round(Number(extra) * 100) +
    Math.round(((d.remaining + uncovered) * risk) / 100);
  const profit =
    d.contract == null ||
    d.gross == null ||
    invalid ||
    (open > 0 && overlap === "")
      ? null
      : d.contract - cost;
  return (
    <details className="p-3 rounded-lg border border-line">
      <summary className="text-primary cursor-pointer">
        Forecast scenarios · {dollars(open)} subtrade work left to bill
      </summary>
      <p className="text-ink-2 my-2">
        Base forecast includes planned purchases, open orders and cost plans.
        Check overlap before adding the unbilled portion of awards. Scenario
        inputs are temporary.
      </p>
      <div className="flex flex-wrap gap-3">
        <label>
          Already in remaining plan ($)
          <input
            className="field"
            type="number"
            min="0"
            max={Math.min(open, d.remaining) / 100}
            step=".01"
            placeholder={open ? "Enter overlap" : "0"}
            value={overlap}
            onChange={(e) => adjust(e.target.value)}
          />
        </label>
        <label>
          Other unplanned cost ($)
          <input
            className="field"
            type="number"
            min="0"
            step=".01"
            value={extra}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <label>
          Contingency on remaining work · {risk}%
          <input
            className="block w-full"
            type="range"
            min="0"
            max="50"
            value={risk}
            onChange={(e) => set(+e.target.value)}
          />
        </label>
      </div>
      {invalid ? (
        <p role="alert">
          Overlap cannot exceed the open award or the remaining plan. Costs must
          be positive or zero.
        </p>
      ) : (
        <div className="mt-3 space-y-1">
          <p>
            Recorded cost {dollars(d.cost)} · Open plan {dollars(d.remaining)} ·
            Additional award balance {dollars(uncovered)}
          </p>
          <strong>
            Scenario cost {dollars(cost)} · Gross profit {dollars(profit)}{" "}
            {profit != null && d.contract
              ? " · " + ((100 * profit) / d.contract).toFixed(1) + "%"
              : ""}
          </strong>
          {profit == null && (
            <p>
              Confirm contract value, complete cost records and enter any
              overlap to see projected gross profit.
            </p>
          )}
          {d.budget != null && (
            <p>Budget remaining after forecast {dollars(d.budget - cost)}</p>
          )}
        </div>
      )}
    </details>
  );
}
