"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { useCan } from "@/lib/perms";
import { NEW } from "./wave8";

/** Header "New ▾": work order, quote, building, equipment — the same list as the "n + letter" shortcuts (T-50). */
export function NewMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const can = useCan();
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  const items = Object.entries(NEW).filter(([k]) => k === "q" || can("office.records"));
  return (
    <div ref={ref} className="relative">
      <button className="btn btn-primary !px-2.5 sm:!px-3" aria-haspopup="menu" aria-expanded={open} aria-label="New" onClick={() => setOpen(!open)}>
        <Plus size={16} /><span className="hidden sm:inline">New</span><ChevronDown size={14} />
      </button>
      {open && (
        <div role="menu" aria-label="New record" className="absolute right-0 mt-1 w-52 card shadow-pop py-1 z-40">
          {items.map(([k, [href, label]]) => (
            <Link key={k} role="menuitem" href={href} onClick={() => setOpen(false)} className="flex items-center justify-between px-3 py-1.5 hover:bg-sunken text-[13.5px]">
              {label.replace(/^New /, "").replace(/^./, (c) => c.toUpperCase())}<span className="font-mono text-[11.5px] text-ink-3">n {k}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
