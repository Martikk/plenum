"use client";
import { useState, useRef } from "react";
import { sections } from "@/lib/follow-ups";
import type { Project } from "@/lib/types";
export function Manuals({ p }: { p: Project }) {
  const [docs, set] = useState<{ file: File; section: string }[]>([]),
    [busy, wait] = useState(false),
    [msg, note] = useState("");
  async function build() {
    wait(true);
    note("");
    try {
      const { PDFDocument } = await import("pdf-lib"),
        { reportPdf } = await import("@/lib/report-pdf");
      const rows = docs
        .slice()
        .sort(
          (a, b) => sections.indexOf(a.section) - sections.indexOf(b.section),
        );
      const body = await PDFDocument.create();
      const index: string[] = [];
      for (const { file, section } of rows) {
        const input = await PDFDocument.load(await file.arrayBuffer());
        if (!input.getPageCount()) throw Error();
        index.push(
          section +
            " · " +
            file.name +
            " · appendix p. " +
            (body.getPageCount() + 1),
        );
        for (const page of await body.copyPages(input, input.getPageIndices()))
          body.addPage(page);
      }
      const cover = await reportPdf(
        "Contents",
        p.name,
        "O&M   /   Contents · appendix page numbers",
        index,
        [],
        false,
      );
      const result = await PDFDocument.load(await cover.arrayBuffer());
      for (const page of await result.copyPages(body, body.getPageIndices()))
        result.addPage(page);
      const url = URL.createObjectURL(
        new Blob([new Uint8Array(await result.save())], {
          type: "application/pdf",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "OM-" + p.id + ".pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      note(
        result.getPageCount() + " pages prepared. Review before distribution.",
      );
    } catch {
      note("Check for locked or invalid PDFs. No partial manual exported.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="p-3 border-t border-line">
      <summary className="cursor-pointer text-primary">
        Build O&M PDF · combine approved files
      </summary>
      <p className="text-xs my-2">
        Choose approved PDFs from Dropbox or this device. Local processing only.
        The combined copy does not preserve digital signatures.
      </p>
      <input
        aria-label="O&M documents"
        type="file"
        multiple
        accept="application/pdf"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          note("");
          set([]);
          if (files.reduce((a, f) => a + f.size, 0) > 80 * 1024 * 1024)
            return note("Limit this bundle to 80 MB.");
          set(files.map((file) => ({ file, section: "" })));
        }}
      />
      {docs.map((x, i) => (
        <label className="block my-2" key={i}>
          {x.file.name}
          <select
            className="field"
            value={x.section}
            onChange={(e) =>
              set(
                docs.map((a, j) =>
                  j === i ? { ...a, section: e.target.value } : a,
                ),
              )
            }
          >
            <option value="">Choose section</option>
            {sections.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
      ))}
      <button
        className="btn btn-sm"
        disabled={busy || !docs.length || docs.some((x) => !x.section)}
        onClick={build}
      >
        {busy ? "Combining…" : "Download combined PDF"}
      </button>
      <p role="status">{msg}</p>
    </details>
  );
}
export function CompareDrawings({
  onPin,
}: { onPin?: (value: string) => void } = {}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [files, set] = useState<File[]>([]),
    [page, num] = useState(1),
    [msg, note] = useState(""),
    [busy, wait] = useState(false);
  async function compare() {
    wait(true);
    note("");
    const out = canvas.current!;
    out.width = 0;
    try {
      const lib = await import("pdfjs-dist");
      lib.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();
      const images: ImageData[] = [];
      for (const file of files) {
        const pdf = await lib.getDocument({
          data: await file.arrayBuffer(),
          isEvalSupported: false,
        }).promise;
        try {
          const sheet = await pdf.getPage(page),
            size = sheet.getViewport({ scale: 1 });
          const viewport = sheet.getViewport({
            scale: 1800 / Math.max(size.width, size.height),
          });
          const c = document.createElement("canvas");
          c.width = Math.round(viewport.width);
          c.height = Math.round(viewport.height);
          await sheet.render({ canvas: c, viewport }).promise;
          images.push(
            c.getContext("2d")!.getImageData(0, 0, c.width, c.height),
          );
        } finally {
          await pdf.destroy();
        }
      }
      const [a, b] = images;
      if (a.width !== b.width || a.height !== b.height)
        return note("Page shapes differ. Align sheets before comparison.");
      let n = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        const delta = Math.max(
          ...[0, 1, 2].map((j) => Math.abs(a.data[i + j] - b.data[i + j])),
        );
        if (delta > 36) {
          n++;
          a.data[i] = 225;
          a.data[i + 1] = 45;
          a.data[i + 2] = 65;
        }
      }
      out.width = a.width;
      out.height = a.height;
      out.getContext("2d")!.putImageData(a, 0, 0);
      note(
        "Changed pixels in red · " +
          ((100 * n) / (a.width * a.height)).toFixed(2) +
          "%. Check alignment and scale manually.",
      );
    } catch {
      note("Check both PDFs and page number.");
    } finally {
      wait(false);
    }
  }
  return (
    <details className="col-span-full">
      <summary className="cursor-pointer text-primary">
        Compare two drawing PDFs
      </summary>
      <input
        aria-label="Two drawing revisions"
        type="file"
        multiple
        accept="application/pdf"
        disabled={busy}
        onChange={(e) => {
          set(Array.from(e.target.files || []));
          note("");
          canvas.current!.width = 0;
        }}
      />
      <label>
        Page
        <input
          className="field"
          type="number"
          min={1}
          value={page}
          onChange={(e) => num(+e.target.value)}
        />
      </label>
      <button
        type="button"
        className="btn btn-sm"
        disabled={busy || files.length !== 2 || page < 1}
        onClick={compare}
      >
        Compare page
      </button>
      <p role="status">{msg}</p>
      {onPin && (
        <p>
          Click the compared sheet to prepare a deficiency at that position, or
          enter a page and grid reference manually.
        </p>
      )}
      <canvas
        width={0}
        ref={canvas}
        className="max-w-full cursor-crosshair"
        onClick={(e) => {
          if (!onPin || !files[1]) return;
          const r = e.currentTarget.getBoundingClientRect();
          onPin(
            (
              files[1].name.slice(0, 100) +
              " · p." +
              page +
              " · X " +
              Math.round(((e.clientX - r.x) / r.width) * 100) +
              "% Y " +
              Math.round(((e.clientY - r.y) / r.height) * 100) +
              "% · "
            ).slice(0, 150),
          );
        }}
      />
    </details>
  );
}
