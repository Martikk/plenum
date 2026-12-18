"use client";
import {usePaging} from "@/components/paging";
import {RecordSheet} from "@/components/record-sheet";
import { BuildingLink } from "@/components/building-ui";
import Link from "next/link";
import { useLookups, useStore } from "@/lib/store";
import { fmtDate, money, pct, typeCode, unitCode } from "@/lib/logic";
import { Empty, PageHeader } from "@/components/ui";
import { Lock, Download, Plus, Search } from "lucide-react";
import { useState } from "react";
import { CanEditContracts, NewContract } from "@/components/contract-tools";
import { downloadCSV } from "@/lib/csv";
import { LayoutSwitch, useLayout, type Layout } from "@/components/classic";
import { ClassicContractSearch } from "./classic";

export default function Contracts() {
  const [layout, setLayout] = useLayout();
  if (layout === "classic") return <ClassicContractSearch setLayout={setLayout} />;
  return <ModernContracts layout={layout} setLayout={setLayout} />;
}

function ModernContracts({ layout, setLayout }: { layout: Layout; setLayout: (l: Layout) => void }) {
  const s = useStore();
  const L = useLookups();
  const [adding, setAdding] = useState(false);
  // Search and filters (T-38): ID, name, building, customer or c/o, parent org, business unit, sales rep, active.
  const [q, setQ] = useState(""); const [parent, setParent] = useState(""); const [rep, setRep] = useState(""); const [bu, setBu] = useState(""); const [act, setAct] = useState("active");
  const qq = q.trim().toLowerCase();
  const parentOf = (orgId: number) => s.orgs.find((o) => o.id === orgId)?.parentId;
  const list = s.contracts.filter((c) => {
    if (act === "active" && !c.active) return false;
    if (act === "inactive" && c.active) return false;
    if (parent && parentOf(c.orgId) !== Number(parent) && c.orgId !== Number(parent)) return false;
    if (rep && c.salesRepId !== Number(rep)) return false;
    if (bu && c.businessUnit !== bu) return false;
    if (!qq) return true;
    return [c.id, c.type, c.serviceType, typeCode(c, "WO"), L.org(c.orgId)?.name, L.org(c.coOrgId)?.name, L.org(parentOf(c.orgId))?.name, c.businessUnit, ...c.buildingIds.map((b) => `${L.building(b)?.name} ${L.building(b)?.address}`)].join(" ").toLowerCase().includes(qq);
  });
  const parents = [...new Set(s.contracts.map((c) => parentOf(c.orgId)).filter((x): x is number => !!x))].map((id) => L.org(id)).filter((o): o is NonNullable<typeof o> => !!o).sort((a, b) => a.name.localeCompare(b.name));
  const reps = [...new Set(s.contracts.map((c) => c.salesRepId).filter((x): x is number => !!x))].map((id) => L.person(id)).filter((p): p is NonNullable<typeof p> => !!p);
  const units = [...new Set(s.contracts.map((c) => c.businessUnit).filter((x): x is string => !!x))].sort();
  const paged=usePaging(list);
  return (
    <div>
      <PageHeader title="Contracts" sub="Contracts carry the business rules: rates, markups, PO policy, default roles and buildings." actions={<div className="flex flex-wrap gap-2 items-center"><LayoutSwitch layout={layout} setLayout={setLayout} className="" /><CanEditContracts><button className="btn btn-primary" onClick={() => setAdding(!adding)}><Plus size={15} />New contract</button></CanEditContracts><button className="btn" onClick={() => downloadCSV("contracts", ["ID", "Type", "Service", "Customer", "Buildings", "Journeyman rate", "Apprentice rate", "Material markup", "Subtrade markup", "Installation markup", "Quote markup", "PO required", "All-inclusive", "Rates locked", "Start", "End", "Active", "Customer code", "BU code", "Business unit", "Description"],
        list.map((c) => [c.id, c.type, c.serviceType, L.org(c.orgId)?.name, c.buildingIds.map((b) => L.building(b)?.name).join("; "), c.rates.journeyman, c.rates.apprentice, c.materialMarkup, c.subtradeMarkup, c.installationMarkup, c.quoteMarkup, c.poRequired ? "yes" : "", c.allInclusive ? "yes" : "", c.lockRates ? "yes" : "", c.start, c.end, c.active ? "yes" : "no", L.org(c.orgId)?.accountCode ?? "", unitCode(s.settings.unitProfiles, c.businessUnit), c.businessUnit ?? "", `${c.type} – ${c.serviceType}${c.buildingIds.length === 1 ? ` · ${L.building(c.buildingIds[0])?.name ?? ""}` : ""}`]))}><Download size={15} />CSV</button></div>} />
      {adding && <NewContract onClose={() => setAdding(false)} />}
      <div className="card overflow-x-auto">
        <div className="p-3 border-b border-line flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-56 max-w-md"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input className="field !pl-8" aria-label="Find contract" placeholder="ID, customer, c/o, building, code" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <select className="field !w-auto" aria-label="Status" value={act} onChange={(e) => setAct(e.target.value)}><option value="active">Active</option><option value="inactive">Inactive</option><option value="">All</option></select>
          {parents.length > 0 && <select className="field !w-auto" aria-label="Parent organization" value={parent} onChange={(e) => setParent(e.target.value)}><option value="">Any parent org</option>{parents.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>}
          {reps.length > 0 && <select className="field !w-auto" aria-label="Sales rep" value={rep} onChange={(e) => setRep(e.target.value)}><option value="">Any sales rep</option>{reps.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
          {units.length > 0 && <select className="field !w-auto" aria-label="Business unit" value={bu} onChange={(e) => setBu(e.target.value)}><option value="">Any business unit</option>{units.map((u) => <option key={u}>{u}</option>)}</select>}
          <span className="text-ink-3 text-[12.5px] ml-auto">{list.length} of {s.contracts.length}</span>
        </div>
      <RecordSheet kind="contract" records={list}/>
      {paged.controls}
        <table className="tbl">
          <thead><tr><th>ID</th><th>Contract</th><th>Buildings</th><th className="text-right">Journeyman</th><th className="text-right">Mat. markup</th><th>Rules</th><th>Open WOs</th><th>Start</th></tr></thead>
          <tbody>
            {paged.visible.map((c) => {
              const o = L.org(c.orgId)!;
              const open = s.workOrders.filter((w) => w.contractId === c.id && !w.closed).length;
              return (
                <tr key={c.id}>
                  <td><Link href={`/contracts/view?id=${c.id}`} className="num font-semibold text-primary">{c.id}</Link></td>
                  <td><div className="font-medium">{c.type}-{c.serviceType} <span className="font-mono text-[12px] text-ink-3">{typeCode(c, "WO").replace("-WO", "")}</span></div><div className="text-ink-2">{o.name}{c.coOrgId ? <span className="text-ink-3"> c/o {L.org(c.coOrgId)?.name}</span> : null}{c.businessUnit ? <span className="text-ink-3"> · {c.businessUnit}</span> : null}</div></td>
                  <td className="text-ink-2">{c.buildingIds.map((id, i) => <span key={id}>{i ? ", " : ""}<BuildingLink id={id} /></span>)}</td>
                  <td className="text-right num">{money(c.rates.journeyman)}</td>
                  <td className="text-right num">{pct(c.type === "Installation" ? c.installationMarkup : c.materialMarkup)}</td>
                  <td className="text-[12.5px] space-x-1.5 whitespace-nowrap">
                    {c.poRequired && <span className="px-1.5 py-0.5 rounded bg-sunken">PO req.</span>}
                    {c.allInclusive && <span className="px-1.5 py-0.5 rounded bg-sunken">All-inclusive</span>}
                    {c.lockRates && <span className="px-1.5 py-0.5 rounded bg-sunken inline-flex items-center gap-1"><Lock size={11} />Rates locked</span>}
                    {c.ratesTemplate && <span className="px-1.5 py-0.5 rounded bg-sunken">Template</span>}
                  </td>
                  <td className="num">{open}</td>
                  <td className="num text-ink-2">{fmtDate(c.start)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && <Empty>No contracts match these filters.<div className="mt-3"><button className="btn btn-sm" onClick={() => { setQ(""); setParent(""); setRep(""); setBu(""); setAct(""); }}>Clear filters</button></div></Empty>}
      </div>
    </div>
  );
}
