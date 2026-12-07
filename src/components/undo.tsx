"use client";
import { useEffect, useRef, useState } from "react";
import { Undo2, X } from "lucide-react";

type Offer = { id: number; label: string; undo: () => void };
let n = 0;
/** Show "Removed X · Undo" for a few seconds (T-30). The removal itself is already saved; Undo puts it back. */
export function offerUndo(label: string, undo: () => void) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<Offer>("plenum-undo", { detail: { id: ++n, label, undo } }));
}

export function UndoToast() {
  const [o, setO] = useState<Offer | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const on = (e: Event) => {
      setO((e as CustomEvent<Offer>).detail);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setO(null), 8000);
    };
    window.addEventListener("plenum-undo", on);
    return () => { window.removeEventListener("plenum-undo", on); if (timer.current) clearTimeout(timer.current); };
  }, []);
  if (!o) return null;
  return (
    <div role="status" aria-live="polite" className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 card shadow-pop px-4 py-2.5 flex items-center gap-3 text-[13.5px]">
      <span>{o.label}</span>
      <button className="btn btn-sm" onClick={() => { o.undo(); setO(null); }}><Undo2 size={14} />Undo</button>
      <button aria-label="Dismiss" className="text-ink-3" onClick={() => setO(null)}><X size={15} /></button>
    </div>
  );
}
