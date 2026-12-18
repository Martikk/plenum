"use client";
import { useState, useRef, useEffect } from "react";
import { criticalChain, datePlus, daysBetween } from "@/lib/planning";
import { ymd } from "@/lib/logic";
import type { Milestone } from "@/lib/types";
export function Gantt({
  items,
  edit,
  update,
}: {
  items: Milestone[];
  edit: boolean;
  update: (id: number, patch: Partial<Milestone>) => void;
}) {
  const [critical, highlight] = useState(false);
  const chain = criticalChain(items);
  const [zoom, setZoom] = useState(18);
  const [drag, setDrag] = useState<{
    id: number;
    x: number;
    offset: number;
    resize: boolean;
  } | null>(null);
  const dates = items
    .flatMap((m) => [m.start, m.due])
    .filter((x): x is string => !!x)
    .sort();
  const scroller = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = scroller.current,
      input = slider.current;
    if (!el || !input) return;
    const sync = () => {
      const max = el.scrollWidth - el.clientWidth;
      input.hidden = !max;
      input.max = String(max);
      input.value = String(el.scrollLeft);
    };
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    observer.observe(el.firstElementChild!);
    el.addEventListener("scroll", sync);
    sync();
    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", sync);
    };
  }, [dates.length]);
  if (!dates.length)
    return (
      <p className="text-ink-2">Set start or due dates to draw milestones.</p>
    );
  const first = datePlus(dates[0], -3),
    span = daysBetween(first, dates[dates.length - 1]) + 5;
  const px = Math.max(0.03, Math.min(zoom, 30000 / span));
  const interval = Math.max(1, Math.ceil(84 / px)),
    today = daysBetween(first, ymd(new Date()));
  function move(m: Milestone, d: number, endOnly: boolean) {
    const start = m.start || m.due!,
      end = m.due || start;
    if (!d) return;
    update(
      m.id,
      endOnly
        ? { start, due: datePlus(end, Math.max(-daysBetween(start, end), d)) }
        : { start: datePlus(start, d), due: datePlus(end, d) },
    );
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <strong>Milestone plan</strong>
        {chain.ids.size > 0 && (
          <button
            className="btn btn-sm"
            aria-pressed={critical}
            title="Longest dependency chain in calendar days without idle gaps"
            onClick={() => highlight(!critical)}
          >
            {critical ? "Hide" : "Show"} critical path · {chain.days} days
          </button>
        )}
        <select
          className="field !w-36"
          aria-label="Gantt scale"
          value={zoom}
          onChange={(e) => setZoom(+e.target.value)}
        >
          <option value={44}>Days</option>
          <option value={18}>Weeks</option>
          <option value={5}>Months</option>
        </select>
      </div>
      <input
        ref={slider}
        type="range"
        min={0}
        className="w-full accent-primary"
        aria-label="Scroll timeline horizontally"
        onInput={(e) => {
          if (scroller.current)
            scroller.current.scrollLeft = Number(e.currentTarget.value);
        }}
      />
      <div
        ref={scroller}
        className="card overflow-auto max-h-96"
        tabIndex={0}
        aria-label="Milestone chart"
      >
        <div style={{ width: 180 + span * px, minWidth: "100%" }}>
          <div className="sticky top-0 z-20 bg-surface h-9 border-b border-line overflow-clip">
            <div className="sticky left-0 z-10 bg-surface h-full w-[180px] px-3 py-2 label">
              Milestone
            </div>
            {Array.from({ length: Math.ceil(span / interval) }, (_, i) => (
              <span
                key={i}
                className="absolute top-2 whitespace-nowrap label"
                style={{ left: 180 + i * interval * px }}
              >
                {new Date(
                  datePlus(first, i * interval) + "T12:00",
                ).toLocaleDateString("en-CA", {
                  month: "short",
                  day: "numeric",
                })}
              </span>
            ))}
          </div>
          {items.map((m) => {
            const a = m.start || m.due,
              b = m.due || m.start,
              delta = drag?.id === m.id ? drag.offset : 0;
            return (
              <div
                key={m.id}
                className="relative h-12 border-b border-line"
                style={{
                  backgroundImage:
                    "linear-gradient(to right,var(--border) 1px,transparent 1px)",
                  backgroundSize: interval * px + "px 100%",
                  backgroundPosition: "180px 0",
                }}
              >
                <div
                  className="sticky left-0 z-10 bg-surface h-full w-[180px] px-3 py-1 truncate border-r border-line"
                  title={m.text}
                >
                  {m.text}
                  <div className="label truncate">
                    {m.afterId
                      ? "After " + items.find((t) => t.id === m.afterId)?.text
                      : m.done
                        ? "Complete"
                        : "Independent"}
                  </div>
                </div>
                {today >= 0 && today < span && (
                  <div
                    className="absolute top-0 bottom-0 border-l-2 border-primary"
                    style={{ left: 180 + today * px }}
                  />
                )}
                {a && b && (
                  <button
                    disabled={!edit || m.done}
                    aria-label={"Move " + m.text}
                    title={m.text + " · " + a + " – " + b}
                    className="absolute top-2 h-8 rounded shadow-sm text-xs cursor-grab touch-none text-white"
                    style={{
                      left:
                        180 +
                        (daysBetween(first, a) + (drag?.resize ? 0 : delta)) *
                          px,
                      width: Math.max(
                        18,
                        (1 + daysBetween(a, b) + (drag?.resize ? delta : 0)) *
                          px,
                      ),
                      outline:
                        critical && chain.ids.has(m.id)
                          ? "3px solid var(--warn)"
                          : "",
                      background: m.done ? "#167458" : "#2468ae",
                    }}
                    onKeyDown={(e) => {
                      if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
                        e.preventDefault();
                        move(m, e.key === "ArrowLeft" ? -1 : 1, e.shiftKey);
                      }
                    }}
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setDrag({
                        id: m.id,
                        x: e.clientX,
                        offset: 0,
                        resize: (e.target as HTMLElement).hasAttribute(
                          "data-end",
                        ),
                      });
                    }}
                    onPointerMove={(e) => {
                      if (drag?.id === m.id)
                        setDrag({
                          ...drag,
                          offset: Math.round((e.clientX - drag.x) / px),
                        });
                    }}
                    onPointerCancel={() => setDrag(null)}
                    onPointerUp={(e) => {
                      if (drag?.id === m.id)
                        move(
                          m,
                          Math.round((e.clientX - drag.x) / px),
                          drag.resize,
                        );
                      setDrag(null);
                    }}
                  >
                    <span
                      className="block truncate px-1"
                      style={{
                        visibility:
                          (daysBetween(a, b) + 1) * px < 32
                            ? "hidden"
                            : undefined,
                      }}
                    >
                      {daysBetween(a, b) + 1}d
                    </span>
                    <span
                      data-end=""
                      className="absolute right-0 top-0 h-full w-2 bg-white/30 cursor-ew-resize"
                    />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {edit && (
        <p className="label">
          Drag a bar to move it or its right edge to resize. Keyboard: ← → move
          a day, Shift + arrow adjusts the end.
        </p>
      )}
    </div>
  );
}
