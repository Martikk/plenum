"use client";
import { useEffect, useRef, useState } from "react";
import { Eraser, PenLine, RotateCcw } from "lucide-react";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { fmtDateTime } from "@/lib/logic";
import type { WorkOrder } from "@/lib/types";

const W = 600, H = 200;

/** Customer sign-off on the tech's phone: draw with a finger, type the name, saved with the work order (works offline). */
export function SignaturePad({ w, onEditing }: { w: WorkOrder; onEditing?: (editing:boolean)=>void }) {
  const s = useStore(); const can = useCan();
  const ref = useRef<HTMLCanvasElement>(null);
  const [open, setOpen] = useState(false); const [name, setName] = useState(""); const [ink, setInk] = useState(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const c = ref.current; if (!open || !c) return;
    const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
    g.strokeStyle = "#0f172a"; g.lineWidth = 2.5; g.lineCap = "round"; g.lineJoin = "round";
  }, [open]);
  if (w.kind !== "WO") return null;
  const contact = w.roles.map((r) => (["Property Contact", "Key Contact"].includes(r.type) ? s.people.find((p) => p.id === r.personId)?.name : undefined)).find(Boolean);
  const pt = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  const clear = () => { const g = ref.current!.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); setInk(false); };

  if (w.signature) return (
    <section className="card p-3" aria-label="Customer signature">
      <div className="flex flex-wrap items-center gap-2"><PenLine size={14} className="text-ink-3" /><span className="font-semibold text-[14px] flex-1 min-w-24 break-words">Signed by {w.signature.name}</span><span className="text-[12px] text-ink-3">{fmtDateTime(w.signature.at)}</span></div>
       
      <img src={w.signature.image} alt={`Signature of ${w.signature.name}`} className="mt-2 max-h-24 bg-white rounded border border-line" />
      {can("office.records") && !w.closed && <button className="btn btn-sm btn-ghost mt-1" onClick={() => { if (confirm("Remove this signature so the customer can sign again?")) s.updateWO(w.id, { signature: undefined }); }}><RotateCcw size={12} />Sign again</button>}
    </section>);
  if (w.closed) return null;
  return (
    <section className="card p-3" aria-label="Customer signature">
      <div className="flex flex-wrap items-center gap-2"><PenLine size={14} className="text-ink-3" /><span className="font-semibold text-[14px] flex-1 min-w-24 break-words">Customer signature</span>
        {!open && <button className="btn btn-sm" onClick={() => { last.current = null; setInk(false); onEditing?.(true); setOpen(true); setName(contact ?? ""); }}>Get signature</button>}</div>
      {open && (
        <div className="mt-2 space-y-2">
          <canvas ref={ref} width={W} height={H} className="w-full max-w-xl rounded border border-line bg-white touch-none cursor-crosshair" style={{ aspectRatio: `${W} / ${H}` }}
            aria-label="Sign here with a finger or the mouse"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = pt(e); }}
            onPointerMove={(e) => { if (!last.current) return; const p = pt(e); const g = e.currentTarget.getContext("2d")!; g.beginPath(); g.moveTo(last.current.x, last.current.y); g.lineTo(p.x, p.y); g.stroke(); last.current = p; setInk(true); }}
            onPointerUp={() => { last.current = null; }} onPointerCancel={() => { last.current = null; }} />
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 min-w-36"><span className="label block mb-1">Name of person signing</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" /></label>
            <button className="btn btn-sm" onClick={clear}><Eraser size={13} />Clear</button>
            <button className="btn btn-sm btn-primary" disabled={!ink || !name.trim()} onClick={() => {
              const image = ref.current!.toDataURL("image/png");
              s.updateWO(w.id, { signature: { name: name.trim().slice(0, 100), at: new Date().toISOString(), image } }); setOpen(false); onEditing?.(false);
            }}>Save signature</button>
            <button className="btn btn-sm btn-ghost" onClick={() => { setOpen(false); onEditing?.(false); }}>Cancel</button>
          </div>
          <p className="text-[12px] text-ink-3">The signature confirms the work in the field report. It appears on the report and in the customer portal.</p>
        </div>)}
    </section>
  );
}
