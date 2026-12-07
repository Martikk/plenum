"use client";
import { useState } from "react";
import { BellRing, X } from "lucide-react";
import { useStore } from "@/lib/store";

/** "Notify…" under a note (T-32): pick staff who get a push (and an email if they have one) when the note is saved. */
export function NotifyPicker({ value, onChange }: { value: number[]; onChange: (ids: number[]) => void }) {
  const people = useStore((s) => s.people);
  const [open, setOpen] = useState(false); const [q, setQ] = useState("");
  const staff = people.filter((p) => p.kind === "staff");
  const hits = staff.filter((p) => !value.includes(p.id) && `${p.name} ${p.title ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8);
  return (
    <div className="px-3 pt-2 flex flex-wrap items-center gap-1.5 text-[13px]">
      <button type="button" className="btn btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}><BellRing size={13} />Notify…</button>
      {value.map((id) => { const p = staff.find((x) => x.id === id); return (
        <span key={id} className="inline-flex items-center gap-1 px-2 h-7 rounded-full bg-primary-soft text-primary">{p?.name ?? `#${id}`}
          <button type="button" aria-label={`Don't notify ${p?.name ?? id}`} onClick={() => onChange(value.filter((x) => x !== id))}><X size={12} /></button></span>); })}
      {open && (
        <div className="w-full mt-1 flex flex-wrap items-center gap-1.5">
          <input className="field !h-8 !w-48" aria-label="Find staff to notify" placeholder="Name or role" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          {value.length < 20 && hits.map((p) => <button type="button" key={p.id} className="btn btn-sm" onClick={() => { onChange([...value, p.id]); setQ(""); }}>{p.name}</button>)}
          {value.length >= 20 && <span className="text-ink-3">Up to 20 people.</span>}
        </div>
      )}
    </div>
  );
}
