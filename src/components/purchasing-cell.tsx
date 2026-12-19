"use client";
/** Purchasing state of one material line, edited in place on the work order. */
import { Check, CreditCard } from "lucide-react";
import { useStore } from "@/lib/store";
import { etaLate, materialStage, needsBill, ymd } from "@/lib/logic";
import { MATERIAL_STATUSES, type MaterialEntry } from "@/lib/types";

export function PurchasingCell({ woId, m, compact }: { woId: number; m: MaterialEntry; compact?: boolean }) {
  const s = useStore();
  const up = (patch: Partial<MaterialEntry>) => s.updateMaterials([{ woId, matId: m.id }], patch);
  const stage = materialStage(m);
  return (
    <div className="space-y-1 min-w-44">
      <select className="field !h-8 !py-0 text-[12.5px]" aria-label={`Status of ${m.item}`} value={m.status ?? ""} onChange={(e) => e.target.value && up({ status: e.target.value as MaterialEntry["status"] })}>
        <option value="">{m.received ? `Received ${m.received}` : "— status —"}</option>{MATERIAL_STATUSES.map((x) => <option key={x}>{x}</option>)}
      </select>
      {m.status === "On hold" && <p className="text-xs max-w-64">Ordering paused. {m.note || "Confirm with the technician before changing status."}</p>}
      {stage === "ordered" && (
        <label className="flex items-center gap-1 text-[12px]"><span className="text-ink-3 w-8">ETA</span>
          <input type="date" className="field !h-7 !py-0 !w-36 text-[12px]" aria-label={`ETA of ${m.item}`} value={m.eta ?? ""} onChange={(e) => up({ eta: e.target.value || undefined })}
            style={etaLate(m) ? { borderColor: "var(--danger)", color: "var(--danger)" } : undefined} />
        </label>
      )}
      {!compact && (needsBill(m) || m.vendorInvoice) && (m.reconciledAt ? (
        <div className="text-[12px] inline-flex items-center gap-1" style={{ color: "var(--ok)" }}><Check size={12} aria-hidden />Bill {m.vendorInvoice} reconciled</div>
      ) : (
        <div className="flex items-center gap-1">
          <input className="field !h-7 !py-0 !w-28 text-[12px] font-mono" placeholder="Supplier inv #" aria-label={`Supplier invoice for ${m.item}`} defaultValue={m.vendorInvoice ?? ""} key={m.vendorInvoice ?? ""}
            onBlur={(e) => e.target.value.trim() !== (m.vendorInvoice ?? "") && up({ vendorInvoice: e.target.value.trim() || undefined })} />
          <button className="btn btn-sm !h-7" disabled={!m.vendorInvoice || m.unitCost == null} title={m.unitCost == null ? "Enter the cost first" : "Cost matches the supplier's invoice"}
            onClick={() => up({ reconciledAt: new Date().toISOString(), vendorInvoiceDate: m.vendorInvoiceDate ?? ymd(new Date()) })}><Check size={12} />Reconcile</button>
        </div>
      ))}
      {!compact && stage === "received" && !m.vendorInvoice && m.status !== "Taken from Truck" && (
        <label className="flex items-center gap-1 text-[12px] text-ink-3"><input type="checkbox" checked={!!m.paidByCard} onChange={(e) => up({ paidByCard: e.target.checked })} /><CreditCard size={12} aria-hidden />Paid by company card</label>
      )}
    </div>
  );
}
