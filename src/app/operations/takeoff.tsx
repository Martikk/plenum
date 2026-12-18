import { useState } from "react";
import { downloadCSV } from "@/lib/csv";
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
        Open a PNG or JPEG plan. For PDFs export one page as an image. Select
        two points a known distance apart. Check scale before quoting. Export
        before leaving this tool or changing drawings.
      </p>
      <input
        type="file"
        aria-label="Plan image"
        accept="image/jpeg,image/png"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onerror = () => alert("Cannot read drawing");
            img.onload = () => {
              set({
                name: file.name,
                url: img.src,
                w: img.width,
                h: img.height,
              });
              save([]);
              calibrate(0);
              reset("Scale");
            };
            img.src = String(reader.result);
          };
          reader.readAsDataURL(file);
        }}
      />
      {drawing.url && (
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
                disabled={!qty || !label.trim() || !value || +value < 0}
                onClick={() => {
                  save([
                    ...items,
                    [
                      drawing.name,
                      label,
                      qty.toFixed(3),
                      unit,
                      value,
                      (qty * +value).toFixed(2),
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
          {items.map((r, i) => (
            <div key={i}>
              {r.slice(1).join(" · ")}{" "}
              <button
                className="btn"
                onClick={() => save(items.filter((_, j) => i !== j))}
              >
                Remove
              </button>
            </div>
          ))}
          <button
            className="btn"
            disabled={!items.length}
            onClick={() => downloadCSV("takeoff", headers, items)}
          >
            Export · CAD{" "}
            {items.reduce((s, r) => s + Number(r[5]), 0).toFixed(2)}
          </button>
        </>
      )}
    </section>
  );
}
