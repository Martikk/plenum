"use client";
import { Copy, Check } from "lucide-react";
import { useState } from "react";
import { poNumber } from "@/lib/po-number";
import type { MaterialEntry } from "@/lib/types";

export function PoNumber({ m }: { m: MaterialEntry }) {
  const number = poNumber(m);
  const [copied, set] = useState("");
  if (!number) return <span className="text-xs text-ink-2">Material #{m.id} · No linked PO</span>;
  return (
    <div className="flex items-center gap-1 whitespace-nowrap">
      <strong className="num">PO #{number}</strong>
      <button
        type="button"
        className="btn btn-sm btn-ghost"
        aria-label={"Copy PO " + number}
        title="Copy PO number"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(number);
            set(number);
            setTimeout(() => set(""), 1800);
          } catch {
            window.prompt("Copy this PO number", number);
          }
        }}
      >
        {copied === number ? <Check size={15} /> : <Copy size={15} />}
      </button>
    </div>
  );
}
