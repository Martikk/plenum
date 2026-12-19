"use client";
import { useRef, useState } from "react";
export function TicketSign() {
  const canvas = useRef<HTMLCanvasElement>(null),
    down = useRef(false),
    [value, set] = useState("");
  return (
    <fieldset className="sm:col-span-2 space-y-2">
      <legend>Optional site acknowledgement · no price approval</legend>
      <label>
        Witness name
        <input
          name="witness"
          className="field"
          required={!!value}
          maxLength={100}
        />
      </label>
      <canvas
        aria-label="Site witness signature"
        className="w-full max-w-sm bg-white rounded-lg border border-line touch-none"
        width={560}
        height={150}
        ref={canvas}
        onPointerDown={(e) => {
          const c = e.currentTarget;
          c.setPointerCapture(e.pointerId);
          const r = c.getBoundingClientRect(),
            ctx = c.getContext("2d")!;
          ctx.beginPath();
          ctx.lineWidth = 2;
          ctx.moveTo(
            ((e.clientX - r.left) * 560) / r.width,
            ((e.clientY - r.top) * 150) / r.height,
          );
          down.current = true;
        }}
        onPointerMove={(e) => {
          if (!down.current) return;
          const c = e.currentTarget,
            r = c.getBoundingClientRect(),
            ctx = c.getContext("2d")!;
          ctx.lineTo(
            ((e.clientX - r.left) * 560) / r.width,
            ((e.clientY - r.top) * 150) / r.height,
          );
          ctx.stroke();
        }}
        onPointerUp={(e) => {
          down.current = false;
          set(e.currentTarget.toDataURL());
        }}
        onPointerCancel={() => {
          down.current = false;
        }}
      />
      <input type="hidden" name="sign" value={value} />
      <button
        className="btn"
        type="button"
        onClick={() => {
          canvas.current?.getContext("2d")?.clearRect(0, 0, 560, 150);
          set("");
        }}
      >
        Clear signature
      </button>
    </fieldset>
  );
}
