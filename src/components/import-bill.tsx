"use client";
import { useState } from "react";
import { apiEnabled, useSync, scanBill, importPayments } from "@/lib/api";
import { readBill } from "@/lib/bill";
import { columns } from "@/lib/reconcile";
export function ImportBill({
  append,
  approve,
}: {
  append: (s: string) => void;
  approve: boolean;
}) {
  const mode=useSync(s=>s.qboMode);
  const [raw, set] = useState(""),
    [fields, edit] = useState(readBill("")),
    [busy, wait] = useState(false),
    [message, note] = useState("");
  function load(text: string) {
    set(text);
    edit(readBill(text));
  }
  async function run(f: () => Promise<void>) {
    wait(true);
    note("");
    try {
      await f();
    } catch (e) {
      note((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="card p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <strong>Import for review</strong>
        {approve && apiEnabled && (!mode||mode==="off")&&<span className="text-ink-2 text-sm">QuickBooks is not connected. Import a statement below.</span>}
        {approve && apiEnabled && (mode==="read"||mode==="create") && (
          <button
            className="btn ml-auto"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const { rows, checked } = await importPayments();
                if (rows.length) append(rows.join("\n"));
                note(
                  rows.length +
                    " full CAD payments matched from " +
                    checked +
                    " exported invoices. Review before applying.",
                );
              })
            }
          >
            Check QuickBooks payments
          </button>
        )}
      </div>
      <details>
        <summary className="cursor-pointer text-primary">
          Read supplier invoice
        </summary>
        <fieldset disabled={busy} className="space-y-3 mt-3">
          {apiEnabled && (
            <label className="block">
              Upload invoice image to Drevark to scan{" "}
              <input
                type="file"
                accept="image/png,image/jpeg"
                className="max-w-full"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    run(async () => {
                      if (file.size > 12000000)
                        throw Error("Choose a photo under 12 MB");
                      const img = await createImageBitmap(file),
                        canvas = document.createElement("canvas"),
                        scale = Math.min(
                          1,
                          2000 / Math.max(img.width, img.height),
                        );
                      canvas.width = img.width * scale;
                      canvas.height = img.height * scale;
                      const ctx = canvas.getContext("2d")!;
                      ctx.fillStyle = "white";
                      ctx.fillRect(0, 0, canvas.width, canvas.height);
                      ctx.filter = "grayscale(100%)";
                      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                      img.close();
                      const data = canvas.toDataURL().split(",")[1];
                      if (data.length > 5300000)
                        throw Error("Crop the invoice and try again");
                      const { text } = await scanBill(data);
                      load(text);
                      note(
                        "Verify the recognized fields against the original.",
                      );
                    });
                }}
              />
            </label>
          )}
          <textarea
            aria-label="Invoice text"
            placeholder="Paste invoice text. Editing this text refreshes the fields below."
            value={raw}
            className="field h-28"
            onChange={(e) => load(e.target.value)}
          />
          <div className="grid gap-2 sm:grid-cols-3">
            {[
              "Invoice date (YYYY-MM-DD)",
              "Bill number",
              "Subtotal before tax",
              "Vendor",
              "Purchase order",
              "Currency (CAD)",
            ].map((label, i) => (
              <label key={label}>
                {label}
                <input
                  className="field"
                  value={fields[i]}
                  onChange={(e) =>
                    edit(fields.map((x, j) => (i === j ? e.target.value : x)))
                  }
                />
              </label>
            ))}
          </div>
          <button
            className="btn"
            disabled={
              fields.some((f) => !f.trim()) ||
              fields[5].trim().toUpperCase() !== "CAD"
            }
            onClick={() => {
              const [date, num, amount, vendor, order] = fields;
              append(
                ["bill", "", date, num, amount, "CAD", vendor, order]
                  .map((s) => '"' + s.trim().replaceAll('"', '""') + '"')
                  .join(","),
              );
              load("");
              note("Added to the statement for review.");
            }}
          >
            Add to review
          </button>
        </fieldset>
      </details>
      <p role="status">{busy ? "Reading…" : message}</p>
    </section>
  );
}
export const header = columns.join(",");
