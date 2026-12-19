"use client";
import { useState } from "react";
import { money2, ymd } from "@/lib/logic";
import type { Project, WorkOrder } from "@/lib/types";
import type { SiteRecord } from "@/lib/api";
export function LineReview({
  p,
  jobs,
  records,
  save,
}: {
  p: Project;
  jobs: WorkOrder[];
  records: SiteRecord[];
  save: (b: object) => Promise<void>;
}) {
  const [mode, set] = useState("Missing price"),
    [q, find] = useState(""),
    [page, go] = useState(0);
  const rows = jobs
    .filter((w) => w.kind === "WO" && !w.voided)
    .flatMap((w) => [
      ...w.materials.map((m) => ({
        wo: w.id,
        ref: "M" + m.id,
        name: m.item + " · " + (m.vendor || "No supplier"),
        amount: m.unitCost ? m.qty * m.unitCost : null,
        hours: 0,
        missing: m.qty !== 0 && !m.unitCost,
      })),
      ...w.time.map((t) => ({
        wo: w.id,
        ref: "T" + t.id,
        name: [t.date, t.type, t.note].filter(Boolean).join(" · "),
        amount: null,
        hours: t.hours,
        missing: false,
      })),
    ])
    .map((r) => ({
      ...r,
      code:
        records.find(
          (x) => x.kind === "Allocation" && x.wo === r.wo && x.ref === r.ref,
        )?.subject ||
        records.find(
          (x) => x.kind === "Code" && x.wo === r.wo && x.ref === "whole-wo",
        )?.subject ||
        "",
    }));
  const filtered = rows.filter(
    (r) =>
      (mode === "All" ||
        (mode === "Missing price" && r.missing) ||
        (mode === "Time" && r.ref.startsWith("T")) ||
        (mode === "Unassigned" && !r.code)) &&
      [r.name, r.wo, r.ref, r.code]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const codes = Array.from(
    new Set([
      ...(p.forecast?.map((x) => x.code) || []),
      ...records
        .filter((x) => x.kind === "Code" || x.kind === "Allocation")
        .map((x) => x.subject),
    ]),
  );
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">
        Line allocation · {filtered.length} of {rows.length}
      </h3>
      <p>
        Review only. Codes classify the original entries without posting new
        costs. Material totals exclude tax. Labour hours are separate.
      </p>
      {codes.map((c) => {
        const group = rows.filter((r) => r.code === c);
        if (!group.length) return null;
        return (
          <p key={c}>
            <b>{c}</b> · {group.reduce((a, x) => a + x.hours, 0)} h ·{" "}
            {money2(group.reduce((a, x) => a + (x.amount ?? 0), 0))} priced
            materials · {group.filter((x) => x.missing).length} missing prices
          </p>
        );
      })}
      <div className="flex gap-2 flex-wrap">
        <select
          aria-label="Cost line filter"
          className="field !w-auto"
          value={mode}
          onChange={(e) => {
            set(e.target.value);
            go(0);
          }}
        >
          {["Missing price", "Unassigned", "Time", "All"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <input
          type="search"
          className="field flex-1"
          placeholder="Material, time ID, supplier or code…"
          aria-label="Search cost lines"
          value={q}
          onChange={(e) => {
            find(e.target.value);
            go(0);
          }}
        />
      </div>
      <datalist id="budget-codes">
        {codes.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </datalist>
      {filtered.slice(page * 10, page * 10 + 10).map((r) => (
        <form
          key={r.wo + r.ref + r.code}
          className="flex flex-wrap items-center gap-2 border-t border-line py-2"
          onSubmit={(e) => {
            e.preventDefault();
            const subject = String(
              new FormData(e.currentTarget).get("code"),
            ).trim();
            if (subject && subject !== r.code)
              void save({
                kind: "Allocation",
                wo: r.wo,
                ref: r.ref,
                subject,
                date: ymd(new Date()),
              });
          }}
        >
          <div className="flex-1 min-w-48 break-words">
            <b>{r.ref}</b> · {r.name}
            <div>
              <a
                className="text-primary"
                href={
                  "/work-orders/view?id=" +
                  r.wo +
                  "&tab=" +
                  (r.ref.startsWith("T") ? "time" : "materials")
                }
              >
                WO #{r.wo} ↗
              </a>{" "}
              ·{" "}
              {r.ref.startsWith("T")
                ? r.hours + " h"
                : r.amount == null
                  ? "Price unknown"
                  : money2(r.amount)}
            </div>
          </div>
          <input
            className="field !w-36"
            list="budget-codes"
            name="code"
            aria-label={"Code for " + r.ref}
            required
            maxLength={120}
            defaultValue={r.code}
            placeholder="Cost code…"
          />
          <button className="btn">Assign</button>
        </form>
      ))}
      {!filtered.length && <p>No matching entries.</p>}
      {filtered.length > 10 && (
        <div className="flex gap-2">
          <button
            className="btn"
            disabled={page === 0}
            onClick={() => go(page - 1)}
          >
            Previous
          </button>
          <button
            className="btn"
            disabled={(page + 1) * 10 >= filtered.length}
            onClick={() => go(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
