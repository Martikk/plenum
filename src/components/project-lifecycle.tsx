"use client";
import { useState } from "react";
import type { Project } from "@/lib/types";
import { datePlus } from "@/lib/planning";
import { projectAssistant } from "@/lib/api";
export function Readiness({ p }: { p: Project }) {
  const equipment = p.desk?.filter((x) => x.kind === "Equipment") || [];
  const [review, a] = useState(""),
    [resubmit, b] = useState(""),
    [install, c] = useState(""),
    [lead, d] = useState(""),
    [out, set] = useState("");
  const valid =
    install &&
    [review, resubmit, lead].every(
      (x) => /^\d{1,4}$/.test(x) && Number(x) <= 3650,
    );
  return (
    <section className="space-y-3">
      <h3 className="font-semibold">Installation & service readiness</h3>
      {equipment.map((x) => (
        <div
          className="flex gap-2 items-center flex-wrap border-b border-line py-2"
          key={x.id}
        >
          <a
            className="text-primary"
            href={
              "/projects?id=" +
              p.id +
              "&view=Delivery&focus=" +
              encodeURIComponent(x.id)
            }
          >
            {x.title}
          </a>{" "}
          · {x.state} · {x.serial || "Serial needed"} ·{" "}
          {x.startup || "Startup unknown"} ·{" "}
          {x.proof ? "Proof linked" : "Check proof"}
          <button
            className="btn"
            onClick={() => {
              c(x.required || "");
              d(x.lead || "");
              set("");
            }}
          >
            Use dates
          </button>
        </div>
      ))}
      {!equipment.length && (
        <p>
          No equipment in the delivery register. Verify source references before
          setting service dates.
        </p>
      )}
      <form
        className="grid gap-2 sm:grid-cols-2"
        onChange={() => set("")}
        onSubmit={(e) => {
          e.preventDefault();
          if (valid)
            set(
              "Submit by " +
                datePlus(
                  install,
                  -Number(lead) - Number(review) - Number(resubmit),
                ) +
                " · Release PO by " +
                datePlus(install, -Number(lead)) +
                " · Required " +
                install,
            );
        }}
      >
        <label>
          Required on site
          <input
            className="field"
            type="date"
            value={install}
            onChange={(e) => c(e.target.value)}
            required
          />
        </label>
        {[
          ["Supply lead", lead, d],
          ["Review", review, a],
          ["Resubmission allowance", resubmit, b],
        ].map(([label, value, fn]) => (
          <label key={String(label)}>
            {String(label)} · calendar days
            <input
              type="number"
              min={0}
              max={3650}
              value={String(value)}
              onChange={(e) => (fn as typeof a)(e.target.value)}
              className="field"
              required
            />
          </label>
        ))}
        <button className="btn">Calculate deadlines</button>
        <output>{out}</output>
      </form>
      <div className="flex flex-wrap gap-2">
        {["Delivery", "O&M", "Handover"].map((v) => (
          <a
            className="btn"
            key={v}
            href={"/projects?id=" + p.id + "&view=" + encodeURIComponent(v)}
          >
            {v} →
          </a>
        ))}
      </div>
    </section>
  );
}
export function RiskBrief({ id, items }: { id: number; items: string[] }) {
  const [result, set] = useState(""),
    [busy, wait] = useState(false);
  return (
    <details>
      <summary className="cursor-pointer py-2 font-medium">
        Prepare risk briefing · {items.length} checks
      </summary>
      <p>
        Review the text below before sharing with the configured AI provider.
        Suggestions only.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const text = String(new FormData(e.currentTarget).get("summary"));
          wait(true);
          try {
            set((await projectAssistant(id, "risk", text)).text);
          } catch (err) {
            set((err as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <textarea
          aria-label="Risk summary"
          key={items.join("|")}
          className="field my-2"
          rows={5}
          name="summary"
          required
          maxLength={12000}
          defaultValue={items.join("\n").slice(0, 12000)}
        />
        <button className="btn" disabled={busy}>
          {busy ? "Reviewing…" : "Review with AI"}
        </button>
      </form>
      <p className="whitespace-pre-wrap" role="status">
        {result}
      </p>
    </details>
  );
}
