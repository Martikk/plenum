"use client";
import { Readiness } from "./project-lifecycle";
import { LineReview } from "./line-review";
import { RateReview } from "./report-schedule";
import { useState, useEffect } from "react";
import {
  incomingMail,
  scanBill,
  projectEvidence,
  type Evidence,
  type SiteRecord,
} from "@/lib/api";
import type { WorkOrder, Project } from "@/lib/types";
import { useStore } from "@/lib/store";
import { money2, ymd, projectRollup } from "@/lib/logic";
import { checkedRollup } from "@/lib/project-insight";

async function readPDF(file: File) {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const pdf = await lib.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
  }).promise;
  try {
    if (pdf.numPages > 30)
      throw Error("Split this document into sections of 30 pages or less.");
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      let text = (await page.getTextContent()).items
        .map((x) => ("str" in x ? x.str : ""))
        .join(" ");
      if (!text.trim()) {
        const canvas = document.createElement("canvas"),
          v = page.getViewport({ scale: 1 }),
          viewport = page.getViewport({
            scale: 1500 / Math.max(v.width, v.height),
          });
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({
          canvas,
          canvasContext: canvas.getContext("2d")!,
          viewport,
        }).promise;
        text = (await scanBill(canvas.toDataURL().split(",")[1])).text;
      }
      pages.push(text);
    }
    return pages.join("\n");
  } finally {
    await pdf.destroy();
  }
}
export function SiteOffice({
  project: p,
  jobs,
  records,
  save,
}: {
  project: Project;
  jobs: WorkOrder[];
  records: SiteRecord[];
  save: (b: object) => Promise<void>;
}) {
  const s = useStore(),
    [sources, set] = useState<Evidence[]>([]),
    [msg, note] = useState(""),
    [text, input] = useState("");
  useEffect(() => {
    projectEvidence()
      .then((rows) => set(rows.filter((x) => x.project === p.id)))
      .catch(() => note("Project sources unavailable."));
  }, [p.id]);
  const r = checkedRollup(p, projectRollup(p, s), s.projects);
  const orders = jobs.flatMap((w) =>
    w.materials.filter((m) => m.orderRef).map((m) => ({ ...m, wo: w.id })),
  );
  const refs = Array.from(
    text.matchAll(
      /\b(?:P\.?O\.?|purchase order)\s*(?:number|no\.?)?\s*[:#-]?\s*([\w/-]*\d[\w/-]*)/gi,
    ),
    (m) => m[1],
  );
  const eta = text.match(
    /\b(?:ETA|delivery|arriv(?:al|ing|es)|ship date)\b.{0,35}?(\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}\/\d{2,4}|[a-z]{3,9}\s+\d{1,2},?\s+\d{4})/i,
  )?.[1];
  const total = text.match(
    /\b(?:grand total|amount due|total)\s*:?\s*(?:CAD|USD)?\s*\$?([\d,]+\.\d\d)/i,
  )?.[1];
  const num = text.match(
    /\b(quote|invoice|bill|estimate)\s*(?:number|no\.?)?\s*[:#-]?\s*([\w/-]*\d[\w/-]*)/i,
  );
  const dates = records.filter(
    (x) =>
      ["Warranty", "Equipment", "Drawing"].includes(x.kind) &&
      x.stage !== "Withdrawn",
  );
  function manual() {
    const doc = window.open("", "_blank");
    if (!doc) return note("Allow the print window to prepare the manual.");
    doc.opener = null;
    const line = (tag: string, t: string, url?: string) => {
      const el = doc.document.createElement(tag);
      el.textContent = t;
      if (url && url.startsWith("https://")) el.setAttribute("href", url);
      doc.document.body.appendChild(el);
    };
    doc.document.title = p.name + " · O&M";
    doc.document.body.style.cssText =
      "font:16px/1.5 system-ui;margin:6%;overflow-wrap:anywhere";
    line("h1", p.name);
    line("p", "Operations & maintenance · Draft · " + ymd(new Date()));
    for (const k of ["Equipment", "Drawing", "Warranty"]) {
      line("h2", k);
      const section = dates.filter((x) => x.kind === k);
      if (!section.length) line("p", "Missing · review before release");
      for (const x of section) {
        line("h3", x.subject + " " + x.ref);
        line("p", [x.stage, x.date, x.details].join(" · "));
        if (x.url) line("a", x.url, x.url);
      }
    }
    doc.print();
  }
  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-2">
        {[
          "Financials",
          "Register",
          "Subtrades",
          "Reports",
          "Follow-ups",
          "O&M",
          "Handover",
        ].map((x) => (
          <a
            key={x}
            className="btn"
            href={"/projects?id=" + p.id + "&view=" + encodeURIComponent(x)}
          >
            {x}
          </a>
        ))}
      </nav>
      <RateReview id={p.id} gross={null} />
      <LineReview p={p} jobs={jobs} records={records} save={save} />
      <h3 className="font-semibold">Work order costs · CAD</h3>
      <p>
        {r.profit == null || p.importedCosts
          ? "Provisional · verify historical rates, material prices and billing before reporting profit."
          : "Review scope and commitments before closing."}
      </p>
      <div className="overflow-auto">
        <table className="w-full text-left">
          <thead>
            <tr>
              {[
                "WO",
                "Hours",
                "Labour",
                "Materials",
                "Ordered",
                "Issued invoices",
                "Review",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r.lines.map((l) => (
              <tr key={l.w.id}>
                <td>#{l.w.id}</td>
                <td>{l.w.time.reduce((a, t) => a + t.hours, 0)}</td>
                <td>{money2(l.labour)}</td>
                <td>{money2(l.materials)}</td>
                <td>{money2(l.ordered)}</td>
                <td>{money2(l.revenue)}</td>
                <td>
                  {
                    l.w.materials.filter((x) => x.qty !== 0 && !x.unitCost)
                      .length
                  }{" "}
                  unpriced{" "}
                  {l.w.time.length && !l.revenue
                    ? " · Check unbilled work"
                    : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="font-semibold">Cost codes · budget and forecast</h3>
      {!(p.forecast || []).length && (
        <p>
          Add a cost plan under Financials and assign work orders in Labour
          plan.
        </p>
      )}
      {p.forecast?.map((c, i) => {
        const lines = r.lines.filter(
          (l) =>
            records.find(
              (x) =>
                x.kind === "Code" && x.ref === "whole-wo" && x.wo === l.w.id,
            )?.subject === c.code,
        );
        const actual = lines.reduce((n, l) => n + l.labour + l.materials, 0),
          orders = lines.reduce((n, l) => n + l.ordered + l.unplaced, 0);
        return (
          <p key={i}>
            {c.code} · Budget {money2(c.budget)} ·{" "}
            {lines.length
              ? "Recorded " +
                money2(actual) +
                " · Orders & planned " +
                money2(orders) +
                " · Forecast " +
                money2(actual + orders + c.committed + c.remaining)
              : "No WO assigned"}{" "}
            · Extra commitments {money2(c.committed)} · To finish{" "}
            {money2(c.remaining)}
          </p>
        );
      })}
      <Readiness p={p} />
      <h3 className="font-semibold">Labour by work type</h3>
      {jobs.map((w) => {
        const code = records.find(
          (x) => x.kind === "Code" && x.wo === w.id && x.ref === "whole-wo",
        );
        if (code) {
          const hours = w.time.reduce((a, t) => a + t.hours, 0);
          return (
            <p key={w.id}>
              #{w.id} · {code.subject} · {hours} h logged · {code.hours} h
              planned · {(Number(code.hours) - hours).toFixed(2)} h left
            </p>
          );
        }
        const types = new Set(
          [...w.time, ...w.quotedTime].map((t) => String(t.type)),
        );
        records
          .filter((x) => x.kind === "Code" && x.wo === w.id)
          .forEach((x) => types.add(x.subject));
        return Array.from(types).map((type) => {
          const plan = records.find(
              (x) => x.kind === "Code" && x.subject === type && x.wo === w.id,
            ),
            quoted = w.quotedTime.filter((t) => t.type === type),
            hours = w.time
              .filter((t) => t.type === type)
              .reduce((n, t) => n + t.hours, 0);
          const budget = plan
            ? Number(plan.hours)
            : quoted.length
              ? quoted.reduce((n, t) => n + t.hours, 0)
              : null;
          return (
            <p className="border-t border-line pt-2" key={type}>
              #{w.id} · {type} · {hours} h logged ·{" "}
              {budget === null
                ? "No plan"
                : budget +
                  " h planned · " +
                  (budget - hours).toFixed(2) +
                  " h left"}
            </p>
          );
        });
      })}
      <h3 className="font-semibold">Quote, bill & delivery review</h3>
      <p>
        Match explicit PO references only. Review the original before recording
        a delivery or bill.
      </p>
      <div className="flex gap-2 flex-wrap">
        <label>
          Read PDF{" "}
          <input
            type="file"
            accept="application/pdf"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              note("Reading…");
              input("");
              try {
                input(await readPDF(f));
                note("Check the extracted values.");
              } catch (e) {
                note((e as Error).message);
              }
            }}
          />
        </label>
        <button
          className="btn"
          onClick={async () => {
            try {
              const box = await incomingMail();
              const messages = box.messages.filter((m) =>
                jobs.some((w) =>
                  new RegExp("\\b" + w.id + "\\b").test(
                    m.subject + " " + m.body,
                  ),
                ),
              );
              input(messages.map((m) => m.subject + "\n" + m.body).join("\n"));
              note(
                !box.connected
                  ? "Inbox disconnected"
                  : messages.length + " messages matching work order numbers",
              );
            } catch (e) {
              note((e as Error).message);
            }
          }}
        >
          Find linked mail
        </button>
      </div>
      <textarea
        className="field"
        placeholder="Paste one supplier confirmation or invoice"
        value={text}
        onChange={(e) => input(e.target.value)}
      />
      <p role="status">{msg}</p>
      {text && (
        <>
          <p>
            {num?.[0] || "No document number"} · Total {total || "unknown"} ·
            ETA {eta || "unconfirmed"}
          </p>
          {!refs.length && <p>No explicit PO found.</p>}
          {Array.from(new Set(refs)).map((ref) => {
            const lines = orders.filter(
                (m) => m.orderRef?.trim().toLowerCase() === ref.toLowerCase(),
              ),
              evidence = sources.filter(
                (x) => x.source === "Email" && x.title.includes("PO " + ref),
              );
            return (
              <p key={ref}>
                PO {ref} ·{" "}
                {lines.length
                  ? lines.length +
                    " linked lines · " +
                    (lines.some((x) => x.qty !== 0 && !x.unitCost)
                      ? "Incomplete cost"
                      : money2(
                          lines.reduce((n, x) => n + x.qty * x.unitCost!, 0),
                        ) + " pre-tax")
                  : "No linked line"}{" "}
                {evidence.map((x) => x.title).join(" · ")}
              </p>
            );
          })}
          {eta && /^\d{4}-\d\d-\d\d$/.test(eta) && jobs.length === 1 && (
            <button
              className="btn"
              onClick={() =>
                save({
                  kind: "Plan",
                  wo: jobs[0].id,
                  subject: "Confirm delivery " + refs.join(", "),
                  date: ymd(new Date()),
                  due: eta,
                })
              }
            >
              Add crew follow-up for {eta}
            </button>
          )}
        </>
      )}
      <h3 className="font-semibold">Source documents · {sources.length}</h3>
      {sources
        .filter((x) => x.source !== "UCora")
        .map((x) => (
          <p key={x.id}>
            {x.source} ·{" "}
            {x.url?.startsWith("https://") ? (
              <a
                className="underline"
                href={x.url}
                target="_blank"
                rel="noreferrer"
              >
                {x.title} ↗
              </a>
            ) : (
              x.title
            )}{" "}
            · {x.detail}
          </p>
        ))}
      <button className="btn" onClick={manual}>
        Prepare O&M manual · Print / PDF
      </button>
    </div>
  );
}
