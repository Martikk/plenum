"use client";
import {UnassignedImports} from "@/components/unassigned-imports";
import { hasPerm } from "@/lib/perms";
import { BuildingLink } from "@/components/building-ui";
import { CopyEquipment } from "@/components/copy-record";
import { MergeInto } from "@/components/admin-tools";
import { useArchive } from "@/lib/archive";
import { UnitReadings } from "@/components/unit-tasks";
import { PendingWorkOnUnit } from "@/components/wave6";
import Link from "next/link";
import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Wrench, CalendarClock, Plus } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { deriveStatus, fmtDate, underWarranty } from "@/lib/logic";
import { Empty, QuoteStatusBadge, WOStatusBadge } from "@/components/ui";
import { EquipmentList, EquipmentSpecs, WarrantyBadge } from "@/components/equipment-ui";
import { RecordFiles } from "@/components/record-files";
import { EquipmentAssistant } from "@/components/assistant";
import { LayoutSwitch, useLayout } from "@/components/classic";
import { ClassicEquipmentCard, ClassicEquipmentSearch } from "./classic";

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** M-351: open a unit by its tag (a GPP sticker scanned, or typed): one match goes straight to it, several are listed. */
function TagLookup({ tag }: { tag: string }) {
  const equipment = useStore((s) => s.equipment); const L = useLookups(); const router = useRouter();
  const t = tag.trim().toLowerCase(); const hits = equipment.filter((e) => e.tag?.trim().toLowerCase() === t);
  const one = hits.length === 1 ? hits[0].id : null;
  useEffect(() => { if (one != null) router.replace(`/equipment?id=${one}`); }, [one, router]);
  if (hits.length === 1) return <Empty>Opening {hits[0].tag}…</Empty>;
  if (!hits.length) return <Empty>No unit has the tag “{tag}”. <Link className="text-primary" href="/equipment">All equipment</Link></Empty>;
  return (
    <section className="card p-4" aria-labelledby="tag-h"><h1 id="tag-h" className="font-semibold mb-2">{hits.length} units have the tag “{tag}”</h1>
      <ul className="space-y-1 text-[13.5px]">{hits.map((e) => <li key={e.id}><Link className="text-primary" href={`/equipment?id=${e.id}`}>{e.tag} · {e.type}</Link> <span className="text-ink-3">{L.building(e.buildingId)?.name}</span></li>)}</ul></section>
  );
}

function EquipmentView() {
  const sp = useSearchParams(); const id = Number(sp.get("id")); const tag = sp.get("tag");
  const s = useStore(); const L = useLookups();
  const e = L.equip(id);
  const arch = useArchive(id ? { equipmentId: id } : null);
  const [layout, setLayout] = useLayout();
  if (!id && tag) return <TagLookup tag={tag} />;
  if(id&&!e)return <UnassignedImports id={id}/>;
  if (layout === "classic") return id ? <ClassicEquipmentCard key={id} id={id} setLayout={setLayout} /> : <><UnassignedImports/><ClassicEquipmentSearch setLayout={setLayout} /></>;
  if (!id) return <><UnassignedImports/><LayoutSwitch layout={layout} setLayout={setLayout} className="float-right ml-3" /><EquipmentList /></>;
  if (!e) return <Empty>Equipment not found. <Link className="text-primary" href="/buildings">Buildings</Link></Empty>;
  const b = L.building(e.buildingId)!;
  const history = s.workOrders.filter((w) => w.equipmentIds.includes(id)).sort((a, z) => z.createdAt.localeCompare(a.createdAt));
  const profiles = s.profiles.filter((p) => p.equipmentIds.includes(id));
  const now = new Date().getMonth() + 1;
  const nextPM = profiles.filter((p) => p.active).map((p) => { const m = p.months.find((x) => x >= now) ?? p.months[0]; return { p, m }; }).sort((a, z) => ((a.m - now + 12) % 12) - ((z.m - now + 12) % 12))[0];
  const lastService = history.find((w) => w.kind === "WO" && ["Complete", "Closed"].includes(deriveStatus(w)));
  const callbacks = history.filter((w) => w.kind === "WO" && w.billType === "Billable" && w.urgency === "High").length;

  return (
    <div className="space-y-4">
      <LayoutSwitch layout={layout} setLayout={setLayout} />
      <Link href={`/buildings?id=${b.id}`} className="inline-flex items-center gap-1 text-ink-2 hover:text-ink"><ArrowLeft size={15} />{b.name}</Link>
      <div className="card p-4">
        <div className="flex items-start gap-3 flex-wrap">
          <span className="grid place-items-center w-10 h-10 rounded-lg bg-primary-soft text-primary"><Wrench size={19} /></span>
          <div className="flex-1 min-w-0">
            <div className="font-mono text-ink-3 text-[12.5px]">{e.tag} · #{e.id}</div>
            <h1 className="text-[22px] font-semibold tracking-tight">{e.type} {underWarranty(e) && <WarrantyBadge />}</h1>
            {e.warrantyUntil && <p className="text-[12.5px] text-ink-3">Warranty until {fmtDate(e.warrantyUntil)}{underWarranty(e) ? " — bill as Warranty where it applies" : " (expired)"}</p>}
            <p className="text-ink-2">{[e.manufacturer, e.model].filter(Boolean).join(" ") || "Make/model not recorded"}{e.location ? ` · ${e.location}` : ""} · <BuildingLink id={b.id} />, {b.city}</p>
          </div>
          <div className="flex gap-2 flex-wrap">{hasPerm(s, "office.records") && <Link className="btn btn-primary" href={`/work-orders/new?equipment=${e.id}`}><Plus size={15} />Work order for this unit</Link>}<Link className="btn" href={`/quotes/new?building=${e.buildingId}&equip=${e.id}`}><Plus size={15} />Quote</Link><CopyEquipment e={e} /></div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-line rounded-lg overflow-hidden border border-line mt-4">
          {[["Last inspected", e.lastInspected ? fmtDate(e.lastInspected) : "—"], ["Last service", lastService ? `#${lastService.id} · ${fmtDate(lastService.createdAt)}` : "—"],
            ["Next PM", nextPM ? `${M[nextPM.m - 1]} · ${nextPM.p.name.split("–")[0].trim()}` : "No PM profile"], ["High-urgency calls", String(callbacks)]].map(([k, v]) => (
            <div key={k} className="bg-surface p-3"><div className="label">{k}</div><div className="font-semibold mt-0.5 truncate">{v}</div></div>
          ))}
        </div>
        <div className="mt-3"><MergeInto kind="equipment" keepId={e.id} /></div>
      </div>

      <section className="card p-4 space-y-2"><h2 className="font-semibold">Equipment lifecycle</h2>
      <p>Installed {e.installedYear||"year unknown"} · {history.length} service and quote records · {e.status||"Active"}</p>
      {s.equipment.filter(x=>x.id===e.replacesId||x.replacesId===e.id).map(x=><Link className="block text-primary" key={x.id} href={"/equipment?id="+x.id}>{x.id===e.replacesId?"Replaces":"Replaced by"} {x.tag} →</Link>)}
      {hasPerm(s,"office.records")&&e.status!=="Inactive"&&<label>Previous unit at this building<select className="field" value={e.replacesId||""} onChange={ev=>s.saveRecord("equipment",{id:e.id,replacesId:Number(ev.target.value)||undefined})}><option value="">No predecessor</option>{s.equipment.filter(x=>x.buildingId===e.buildingId&&x.status==="Inactive"&&x.id!==e.id&&!s.equipment.some(y=>y.id!==e.id&&y.replacesId===x.id)).map(x=><option key={x.id} value={x.id}>{x.tag} · {x.serial}</option>)}</select></label>}
      {s.projects.filter(p=>p.woIds.some(i=>history.some(w=>w.id===i))).map(p=><Link key={p.id} className="block text-primary" href={"/projects?id="+p.id}>{p.name} · {p.status} →</Link>)}</section>
      <EquipmentSpecs key={`${e.id}-${JSON.stringify(e).length}`} e={e} />
      <EquipmentAssistant id={e.id} />
      <PendingWorkOnUnit e={e} />
      <UnitReadings eqId={e.id} workOrders={history} />

      <section className="card overflow-hidden">
        <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Service history ({history.length}){arch.loading && <span className="ml-2 text-[12px] font-normal text-ink-3">loading older…</span>}</div>
        {history.length === 0 ? <Empty>No work orders or quotes reference this unit yet.</Empty> : (
          <ol>
            {history.map((w) => (
              <li key={w.id} className="border-b border-line last:border-0">
                <Link href={`/work-orders/view?id=${w.id}`} className="flex gap-4 px-4 py-3 hover:bg-primary-soft/50">
                  <span className="num text-ink-3 w-16 shrink-0">{fmtDate(w.createdAt)}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2"><span className="num font-semibold text-primary">#{w.id}</span>
                      {w.kind === "QO" ? <QuoteStatusBadge s={w.quoteStatus ?? "Draft"} size="sm" /> : <WOStatusBadge s={deriveStatus(w)} size="sm" />}</span>
                    <span className="block text-ink-2">{w.customerRequest}</span>
                    {w.workPerformed && <span className="block text-[13px] mt-0.5"><span className="text-ink-3">Done: </span>{w.workPerformed}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      {profiles.length > 0 && (
        <section className="card p-4">
          <h2 className="font-semibold mb-2 inline-flex items-center gap-1.5"><CalendarClock size={15} />Maintenance profiles</h2>
          <ul className="space-y-1.5">{profiles.map((p) => <li key={p.id}><Link href="/maintenance" className="text-primary">{p.name}</Link> <span className="text-ink-3">· {p.months.map((m) => M[m - 1]).join(", ")} · {p.hours} h{p.active ? "" : " · inactive"}</span></li>)}</ul>
        </section>
      )}
      <RecordFiles kind="equipment" id={e.id} title="Photos, files & notes" />
    </div>
  );
}

export default function Page() { return <Suspense><EquipmentView /></Suspense>; }
