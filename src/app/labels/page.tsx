"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { Printer } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";

/** Printable QR labels (2 × 4 in grid). Scanning opens the unit's page: specs, history, next PM. */
function Labels() {
  const q = useSearchParams();
  const s = useStore(); const L = useLookups();
  const ids = (q.get("ids") ?? "").split(",").map(Number).filter(Boolean);
  const building = Number(q.get("building"));
  const units = building ? s.equipment.filter((e) => e.buildingId === building) : s.equipment.filter((e) => ids.includes(e.id));
  const [svgs, setSvgs] = useState<Record<number, string>>({});
  useEffect(() => {
    const origin = window.location.origin;
    Promise.all(units.map(async (e) => [e.id, await QRCode.toString(`${origin}/equipment?id=${e.id}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" })] as const))
      .then((pairs) => setSvgs(Object.fromEntries(pairs)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [units.map((u) => u.id).join(",")]);
  useEffect(() => { const el = document.documentElement; el.setAttribute("data-theme", "light"); return () => el.removeAttribute("data-theme"); }, []);

  return (
    <div className="bg-white min-h-screen text-[#111] p-6 print:p-0">
      <div className="flex justify-between items-center mb-4 print:hidden max-w-[8.5in] mx-auto">
        <span className="text-[13px] text-ink-2">{units.length} label{units.length === 1 ? "" : "s"} · print on letter paper or 2×4 in label stock</span>
        <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} />Print</button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-[0.125in] max-w-[8.5in] mx-auto">
        {units.map((e) => (
          <div key={e.id} className="border border-black/30 rounded-md p-3 flex gap-3 items-center h-[2in] break-inside-avoid">
            <div className="w-[1.4in] h-[1.4in] shrink-0 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: svgs[e.id] ?? "" }} />
            <div className="min-w-0">
              <div className="font-mono text-[20px] font-bold leading-tight">{e.tag}</div>
              <div className="text-[13px] font-medium">{e.type}</div>
              <div className="text-[11px] mt-1 leading-snug">{[e.manufacturer, e.model].filter(Boolean).join(" ")}{e.serial ? <><br />S/N {e.serial}</> : null}</div>
              <div className="text-[11px] mt-1 leading-snug">{L.building(e.buildingId)?.name}{e.location ? ` · ${e.location}` : ""}</div>
              <div className="text-[10px] mt-1 text-black/60">Scan for service history · Drevark #{e.id}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Page() { return <Suspense><Labels /></Suspense>; }
