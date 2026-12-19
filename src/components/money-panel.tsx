"use client";
import { useState } from "react";
import type { statement } from "@/lib/project-insight";
import css from "./money-panel.module.css";

const cad = new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
});
export const dollars = (n: number | null) =>
  n == null ? "—" : cad.format(n / 100);
export type Statement = ReturnType<typeof statement>;

export function Meter({
  value,
  max,
  tone,
}: {
  value: number;
  max: number;
  tone: string;
}) {
  return (
    <span className={css.meter} aria-hidden="true">
      <span
        style={{
          background: value < 0 ? "var(--danger)" : tone,
          visibility: value === 0 ? "hidden" : "visible",
          transform:
            "scaleX(" + Math.min(1, Math.abs(value) / (max || 1)) + ")",
        }}
      />
    </span>
  );
}

export function MoneyPanel({
  data: d,
  adjusted = false,
}: {
  data: Statement;
  adjusted?: boolean;
}) {
  const [plan, setPlan] = useState(false);
  const result = d.gross == null ? null : d.gross - d.overhead;
  const forecast = d.cost + d.remaining;
  const expected =
    d.gross == null || d.contract == null ? null : d.contract - forecast;
  const ratio = (n: number | null, base: number | null) =>
    n != null && base != null && base > 0
      ? ((100 * n) / base).toFixed(1) + "% margin"
      : "Margin unavailable";
  const tiles: [string, number | null, string][] = plan
    ? [
        ["Revised contract", d.contract, "Including approved changes"],
        ["Cost at completion", forecast, "Recorded + remaining"],
        [
          "Budget headroom",
          d.budget == null ? null : d.budget - forecast,
          d.budget == null ? "Budget not set" : "Against forecast cost",
        ],
        ["Forecast gross profit", expected, ratio(expected, d.contract)],
      ]
    : [
        [
          adjusted ? "Adjusted revenue" : "Billed revenue",
          d.revenue,
          adjusted ? "Issued + revenue transfers" : "Sent and paid invoices",
        ],
        [
          "Direct costs",
          d.cost,
          adjusted ? "Including cost postings" : "Labour and materials",
        ],
        [
          "Recorded gross profit",
          d.gross,
          d.gross == null ? "Review source data" : ratio(d.gross, d.revenue),
        ],
        adjusted
          ? ["After overhead", result, dollars(d.overhead) + " overhead"]
          : ["Marked paid", d.paid, "By invoice status"],
      ];
  const groups: [string, [string, number, string][]][] = plan
    ? [
        [
          "Cost to finish",
          [
            ["Recorded", d.cost, "#e99140"],
            ["Remaining", d.remaining, "#9b82d7"],
          ],
        ],
        [
          "Forecast comparison",
          [
            ["Total cost", forecast, "#e99140"],
            ...(d.budget == null
              ? []
              : [["Budget", d.budget, "#5499dc"] as [string, number, string]]),
            ...(d.contract == null
              ? []
              : [
                  ["Contract", d.contract, "#36aa90"] as [
                    string,
                    number,
                    string,
                  ],
                ]),
          ],
        ],
      ]
    : [
        [
          "Billing",
          [
            ["Marked paid", d.paid, "#29a687"],
            ["Sent and unpaid", d.billed - d.paid, "#559bdf"],
            ["In review", d.unissued, "#9c88d5"],
          ],
        ],
        [
          "Cost breakdown",
          [
            ["Labour", d.labour, "#e99140"],
            ["Materials incl. PST", d.materials, "#579bdd"],
            ...(adjusted
              ? ([
                  ["Cost postings", d.costTransfer, "#9c88d5"],
                  ["Overhead", d.overhead, "#7b91a7"],
                ] as [string, number, string][])
              : []),
          ],
        ],
      ];
  return (
    <div className={css.panel}>
      <div className={css.head}>
        <h3>
          Project performance <small>CAD</small>
        </h3>
        <div className={css.toggle} role="group" aria-label="Financial view">
          {["To date", "Forecast"].map((name, i) => (
            <button
              key={name}
              aria-pressed={plan === !!i}
              onClick={() => setPlan(!!i)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className={css.tiles} aria-live="polite">
        {tiles.map(([label, value, sub], i) => (
          <div key={i}>
            <span>{label}</span>
            <strong
              style={{
                color:
                  value != null && value < 0
                    ? "var(--danger)"
                    : i === 2 && value != null && value > 0
                      ? "var(--ok)"
                      : undefined,
              }}
            >
              {dollars(value)}
            </strong>
            <small>{sub}</small>
          </div>
        ))}
      </div>
      <div className={css.groups}>
        {groups.map(([title, rows], index) => (
          <div key={index}>
            <h4>{title}</h4>
            {rows.map(([name, value, tone], i) => (
              <div className={css.row} key={i}>
                <span>{name}</span>
                <b>{dollars(value)}</b>
                <Meter
                  value={value}
                  max={Math.max(...rows.map((x) => Math.abs(x[1])))}
                  tone={tone}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
      <small>
        {plan
          ? "Remaining cost includes open purchases, items to order and additional forecast lines. Enter each cost once."
          : "Billing excludes tax and cancelled invoices. Paid status alone does not confirm a bank deposit."}
      </small>
    </div>
  );
}
