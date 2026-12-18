import { apiEnabled, files, type FileRow } from "@/lib/api";
import { useState, useRef, useEffect } from "react";
import { downloadCSV } from "@/lib/csv";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import Link from "next/link";
type Mark = { points: Point[]; page: number; mode: string; scale: number };
type Point = [number, number];
function distance(a: Point, b: Point) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}
export default function Takeoff() {
  const [drawing, set] = useState({ url: "", name: "", w: 1, h: 1 }),
    [points, plot] = useState<Point[]>([]),
    [mode, change] = useState("Scale"),
    [scale, calibrate] = useState(0),
    [value, edit] = useState(""),
    [label, name] = useState(""),
    [items, save] = useState<(string | number)[][]>([]);
  const [pdf, setPdf] = useState<import("pdfjs-dist").PDFDocumentProxy | null>(
    null,
  );
  const [page, setPage] = useState(1),
    [busy, lock] = useState(false),
    [error, fail] = useState("");
  const fileName = useRef("");
  const [practice, setPractice] = useState(false),
    [job, enterJob] = useState(""),
    [available, list] = useState<FileRow[]>([]);
  async function findFiles() {
    lock(true);
    fail("");
    list([]);
    try {
      const rows = (await files.list(+job)).filter((f) =>
        ["application/pdf", "image/jpeg", "image/png"].includes(f.mime),
      );
      list(rows);
      if (!rows.length)
        fail("No PDF, JPEG or PNG attachments stored in Drevark for this job.");
    } catch {
      fail("Job files unavailable. Check job number and access.");
    } finally {
      lock(false);
    }
  }
  async function openStored(file?: FileRow) {
    lock(true);
    fail("");
    try {
      const response = await fetch(
        file ? await files.url(file.id) : "/takeoff-calibration.pdf",
      );
      if (!response.ok) throw Error();
      await open(
        new File([await response.blob()], file?.name ?? "Practice.pdf", {
          type: file?.mime ?? "application/pdf",
        }),
        !file,
      );
    } catch {
      fail("Could not load drawing.");
    } finally {
      lock(false);
    }
  }
  const [marks, mark] = useState<Mark[]>([]),
    [fingerprint, identify] = useState(""),
    [target, choose] = useState(0);
  const drafts = useStore((s) => s.workOrders).filter(
    (w) => w.kind === "QO" && w.quoteStatus === "Draft" && !w.closed,
  );
  const can = useCan();
  const quote = drafts.find((w) => w.id === target);
  const lines = items.map((r) => ({
    type: "Materials" as const,
    item: r[1] + " (" + r[3] + ")",
    qty: +r[2],
    unitCost: +r[4],
    note: "Takeoff · " + r[0],
  }));
  const duplicate = quote?.quotedMaterials.some((m) =>
    lines.some(
      (l) => m.note === l.note && m.item === l.item && m.qty === l.qty,
    ),
  );
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ fingerprint, items, marks })], {
        type: "application/json",
      }),
    );
    a.download = "plenum-measurements.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  async function restore(file: File) {
    fail("");
    try {
      if (file.size > 10_000_000) throw Error();
      const data = JSON.parse(await file.text());
      if (
        !fingerprint ||
        data.fingerprint !== fingerprint ||
        !Array.isArray(data.items) ||
        !Array.isArray(data.marks) ||
        data.items.length !== data.marks.length ||
        data.items.length > 5000
      )
        throw Error();
      for (const m of data.marks) {
        if (
          !Number.isInteger(m.page) ||
          m.page < 1 ||
          m.page > (pdf?.numPages || 1) ||
          !["Count", "Area", "Length"].includes(m.mode) ||
          !Number.isFinite(m.scale) ||
          m.scale < 0 ||
          !Array.isArray(m.points) ||
          !m.points.length ||
          !m.points.every(
            (p: Point) =>
              Array.isArray(p) && p.length === 2 && p.every(Number.isFinite),
          )
        )
          throw Error();
      }
      for (const r of data.items)
        if (
          !Array.isArray(r) ||
          r.length !== 6 ||
          !r.every((x) => typeof x === "string") ||
          !r[1].trim() ||
          !["m²", "m", "ea"].includes(r[3]) ||
          ![+r[2], +r[4], +r[5]].every((n) => Number.isFinite(n) && n >= 0) ||
          !+r[2] ||
          (+r[2] * +r[4]).toFixed(2) !== r[5]
        )
          throw Error();
      if (items.length && !confirm("Replace current measurements?")) return;
      mark(data.marks);
      save(data.items);
      plot([]);
      calibrate(0);
      reset("Scale");
    } catch {
      fail("Select a valid measurements file for this exact drawing.");
    }
  }
  useEffect(
    () => () => {
      if (pdf) void pdf.destroy();
    },
    [pdf],
  );
  async function renderPage(
    doc: import("pdfjs-dist").PDFDocumentProxy,
    n: number,
  ) {
    const sheet = await doc.getPage(n),
      original = sheet.getViewport({ scale: 1 });
    const viewport = sheet.getViewport({
      scale: Math.min(4, 3000 / Math.max(original.width, original.height)),
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await sheet.render({ canvas, viewport }).promise;
    set({
      url: canvas.toDataURL(),
      name: fileName.current + " · p" + n,
      w: canvas.width,
      h: canvas.height,
    });
    setPage(n);
    calibrate(0);
    reset("Scale");
    sheet.cleanup();
  }
  async function open(file: File, training = false) {
    if (
      items.length &&
      !confirm(
        "Replace drawing and clear its measurements? Export first to keep them.",
      )
    )
      return;
    lock(true);
    fail("");
    try {
      if (file.size > 60 * 1024 * 1024)
        throw Error("Select a drawing under 60 MB");
      const hash = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", await file.arrayBuffer()),
        ),
      ).join(".");
      if (
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf")
      ) {
        const lib = await import("pdfjs-dist");
        lib.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();
        const doc = await lib.getDocument({
          data: await file.arrayBuffer(),
          isEvalSupported: false,
        }).promise;
        fileName.current = file.name;
        try {
          await renderPage(doc, 1);
        } catch (e) {
          await doc.destroy();
          throw e;
        }
        setPdf(doc);
      } else {
        const img = new Image();
        img.src = URL.createObjectURL(file);
        try {
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          canvas.getContext("2d")!.drawImage(img, 0, 0);
          set({
            url: canvas.toDataURL(),
            name: file.name,
            w: img.width,
            h: img.height,
          });
        } finally {
          URL.revokeObjectURL(img.src);
        }
        setPage(1);
        setPdf(null);
        calibrate(0);
        reset("Scale");
      }
      save([]);
      mark([]);
      setPractice(training);
      identify(hash);
      choose(0);
    } catch (e) {
      fail(e instanceof Error ? e.message : "Cannot read drawing");
    } finally {
      lock(false);
    }
  }
  const qty =
    mode === "Count"
      ? points.length
      : mode === "Area"
        ? (Math.abs(
            points.reduce((s, [x, y], i) => {
              const [u, v] = points[(i + 1) % points.length];
              return s + x * v - y * u;
            }, 0),
          ) *
            scale ** 2) /
          2
        : points.slice(1).reduce((s, p, i) => s + distance(p, points[i]), 0) *
          scale;
  const reset = (m: string) => {
    change(m);
    plot([]);
    edit("");
  };
  const unit = mode === "Count" ? "ea" : mode === "Area" ? "m²" : "m";
  const headers = [
    "Drawing",
    "Description",
    "Quantity",
    "Units",
    "CAD/unit",
    "Total CAD",
  ];
  return (
    <section className="card p-4 space-y-4">
      <h2 className="font-semibold">Drawing takeoff</h2>
      <p className="od-note">
        Open a PDF, PNG or JPEG. Calibrate each page separately. Select two
        points a known distance apart. Check scale before quoting. Export before
        leaving this tool or changing drawings.
      </p>
      <input
        type="file"
        aria-label="Plan image"
        accept="application/pdf,image/jpeg,image/png"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void open(f);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="btn btn-sm"
          disabled={busy}
          onClick={() => void openStored()}
        >
          Practice on a sample PDF
        </button>
        {apiEnabled && (
          <>
            <input
              className="field !w-40"
              placeholder="WO or quote #"
              aria-label="WO or quote number"
              disabled={busy}
              value={job}
              inputMode="numeric"
              onChange={(e) => {
                enterJob(e.target.value);
                list([]);
              }}
            />
            <button
              className="btn btn-sm"
              disabled={busy || !/^\d{1,9}$/.test(job) || !+job}
              onClick={() => void findFiles()}
            >
              Find job files
            </button>
          </>
        )}
        {available.map((f) => (
          <button
            className="btn btn-sm"
            disabled={busy}
            key={f.id}
            onClick={() => void openStored(f)}
          >
            {f.name}
          </button>
        ))}
      </div>
      {practice && (
        <p className="od-note">
          Practice only · Adding these measurements to customer quotes is
          disabled.
        </p>
      )}
      {busy && <p role="status">Rendering drawing…</p>}
      {error && <p role="alert">{error}</p>}
      {pdf && (
        <label>
          Page{" "}
          <select
            className="field !w-28"
            value={page}
            disabled={busy}
            onChange={(e) => {
              const n = Number(e.target.value);
              lock(true);
              fail("");
              void renderPage(pdf, n)
                .catch(() => fail("Cannot render page"))
                .finally(() => lock(false));
            }}
          >
            {Array.from({ length: pdf.numPages }, (_, i) => (
              <option key={i}>{i + 1}</option>
            ))}
          </select>{" "}
          of {pdf.numPages}
        </label>
      )}
      {!busy && drawing.url && (
        <>
          <div className="flex gap-2 flex-wrap items-center">
            {["Scale", "Length", "Area", "Count"].map((m) => (
              <button
                className="od-tab"
                aria-pressed={mode === m}
                key={m}
                disabled={!scale && (m === "Length" || m === "Area")}
                onClick={() => reset(m)}
              >
                {m}
              </button>
            ))}
            <button className="btn" onClick={() => plot(points.slice(0, -1))}>
              Undo point
            </button>
            {mode !== "Scale" && (
              <>
                <strong>
                  {qty.toFixed(2)} {unit}
                </strong>
                <input
                  className="field !w-44"
                  placeholder="Description"
                  aria-label="Description"
                  value={label}
                  onChange={(e) => name(e.target.value)}
                />
              </>
            )}
            <label>
              {mode === "Scale" ? "Known metres" : "CAD / " + unit}{" "}
              <input
                className="field !w-24"
                type="number"
                min="0"
                value={value}
                onChange={(e) => edit(e.target.value)}
              />
            </label>
            {mode === "Scale" ? (
              <button
                className="btn btn-primary"
                disabled={
                  points.length !== 2 ||
                  !distance(points[0], points[1]) ||
                  !(+value > 0)
                }
                onClick={() => {
                  calibrate(+value / distance(points[0], points[1]));
                  reset("Length");
                }}
              >
                Set scale
              </button>
            ) : (
              <button
                className="btn btn-primary"
                disabled={
                  !(+qty.toFixed(3) > 0) ||
                  !label.trim() ||
                  !value ||
                  +value < 0
                }
                onClick={() => {
                  mark([...marks, { mode, points, page, scale }]);
                  save([
                    ...items,
                    [
                      drawing.name,
                      label,
                      qty.toFixed(3),
                      unit,
                      value,
                      (+qty.toFixed(3) * +value).toFixed(2),
                    ],
                  ]);
                  plot([]);
                  name("");
                }}
              >
                Add line
              </button>
            )}
          </div>
          <svg
            className="w-full cursor-crosshair bg-white"
            viewBox={"0 0 " + drawing.w + " " + drawing.h}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              plot([
                ...(mode === "Scale" && points.length === 2 ? [] : points),
                [
                  ((e.clientX - r.left) * drawing.w) / r.width,
                  ((e.clientY - r.top) * drawing.h) / r.height,
                ],
              ]);
            }}
          >
            <image href={drawing.url} width={drawing.w} height={drawing.h} />
            {marks.map(
              (m, i) =>
                m.page === page && (
                  <g
                    key={i}
                    stroke="#047857"
                    fill="#059669"
                    strokeWidth={drawing.w / 500}
                  >
                    <title>{items[i]?.[1]}</title>
                    {m.mode === "Area" ? (
                      <polygon fill="#05966933" points={m.points.join(" ")} />
                    ) : m.mode === "Length" ? (
                      <polyline fill="none" points={m.points.join(" ")} />
                    ) : (
                      m.points.map(([x, y], j) => (
                        <circle key={j} cx={x} cy={y} r={drawing.w / 200} />
                      ))
                    )}
                  </g>
                ),
            )}
            {mode !== "Count" && (
              <polyline
                points={(mode === "Area" && points.length
                  ? [...points, points[0]]
                  : points
                ).join(" ")}
                fill={mode === "Area" ? "#2563eb40" : "none"}
                stroke="#2563eb"
                strokeWidth={drawing.w / 400}
              />
            )}
            {points.map(([x, y], i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={drawing.w / 180}
                fill="#dc2626"
              />
            ))}
          </svg>
          <div className="flex gap-2 flex-wrap items-center">
            <button className="btn" disabled={!items.length} onClick={download}>
              Save measurements
            </button>
            <label>
              Restore measurements{" "}
              <input
                type="file"
                accept=".json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void restore(f);
                }}
              />
            </label>
          </div>
          {items.length > 0 && !practice && can("office.records") && (
            <div className="flex gap-2 flex-wrap items-center">
              <select
                aria-label="Draft quote"
                className="field max-w-xs"
                value={target}
                onChange={(e) => choose(+e.target.value)}
              >
                <option value={0}>Select a draft quote</option>
                {drafts.map((w) => (
                  <option key={w.id} value={w.id}>
                    #{w.id} · {w.name}
                  </option>
                ))}
              </select>
              <button
                disabled={!quote || duplicate}
                className="btn"
                onClick={() => {
                  if (
                    quote &&
                    confirm(
                      "Add " +
                        items.length +
                        " lines as material costs to draft #" +
                        quote.id +
                        "? Review markup before sending.",
                    )
                  )
                    useStore.getState().addTakeoff(target, lines);
                }}
              >
                {duplicate ? "Matching line in draft" : "Add material costs"}
              </button>
              {quote && (
                <Link
                  className="text-primary"
                  href={"/work-orders/view?id=" + target}
                >
                  Review draft #{target}
                </Link>
              )}
            </div>
          )}
          {items.map((r, i) => (
            <div key={i}>
              {r.join(" · ")}{" "}
              <button
                className="btn"
                onClick={() => {
                  mark(marks.filter((_, j) => i !== j));
                  save(items.filter((_, j) => i !== j));
                }}
              >
                Remove
              </button>
            </div>
          ))}
          <button
            className="btn"
            disabled={!items.length}
            onClick={() =>
              downloadCSV(
                "takeoff",
                headers,
                items.map((r) =>
                  r.map((x) =>
                    typeof x === "string" && /^\s*[+=@-]/.test(x) ? "'" + x : x,
                  ),
                ),
              )
            }
          >
            Export · CAD{" "}
            {items.reduce((s, r) => s + Number(r[5]), 0).toFixed(2)}
          </button>
        </>
      )}
    </section>
  );
}
