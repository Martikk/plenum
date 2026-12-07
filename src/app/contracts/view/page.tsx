"use client";
import { BuildingLink } from "@/components/building-ui";
import { CopyContract } from "@/components/copy-record";
import { MergeInto } from "@/components/admin-tools";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { deriveStatus, economics, money, typeCode } from "@/lib/logic";
import { Empty, MarginMeter, QuoteStatusBadge, WOStatusBadge } from "@/components/ui";
import { ContractBuildings, ContractEditor } from "@/components/contract-tools";
import { AccountIssueBanner, ContractBilling, ContractParties } from "@/components/contract-parties";
import { RateLog } from "@/components/wave6";
import { BudgetBar } from "@/components/wave8";
import { CardWarning } from "@/components/wave9";
import { LayoutSwitch, useLayout } from "@/components/classic";
import { ClassicContractCard } from "../classic";

export default function Page() {
  return <Suspense><ContractDetail /></Suspense>;
}

function ContractDetail() {
  const id = useSearchParams().get("id") ?? "";
  const s = useStore();
  const L = useLookups();
  const c = L.contract(Number(id));
  const [layout, setLayout] = useLayout();
  if (!c) return <Empty>Contract not found.</Empty>;
  if (layout === "classic") return <ClassicContractCard key={c.id} c={c} setLayout={setLayout} />;
  const o = L.org(c.orgId)!;
  const wos = s.workOrders.filter((w) => w.contractId === c.id);
  const totals = wos.filter((w) => w.kind === "WO").reduce((a, w) => {
    const e = economics(w, c, s.people, s.invoices);
    return { sell: a.sell + e.actual.sell, cost: a.cost + e.actual.totalCostPst, hours: a.hours + e.actual.hours };
  }, { sell: 0, cost: 0, hours: 0 });
  const gm = totals.sell > 0 ? (totals.sell - totals.cost) / totals.sell : null;

  return (
    <div>
      <LayoutSwitch layout={layout} setLayout={setLayout} />
      <Link href="/contracts" className="inline-flex items-center gap-1 text-ink-2 hover:text-ink mb-3"><ArrowLeft size={15} />Contracts</Link>
      <div className="card p-4 mb-4">
        <div className="font-mono text-[12px] text-ink-3">{typeCode(c, "WO").replace("-WO", "")} · #{c.id}</div>
        <h1 className="text-[22px] font-semibold tracking-tight">{c.type}-{c.serviceType} | {o.name}</h1>
        <p className="text-ink-2">{c.buildingIds.map((b, i) => <span key={b}>{i ? " · " : ""}<BuildingLink id={b} /></span>)}</p>
        <CardWarning c={c} />
        <div className="mt-3"><AccountIssueBanner c={c} /></div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-line rounded-lg overflow-hidden mt-4 border border-line">
          {[["Revenue to date", money(totals.sell)], ["Cost incl. PST", money(totals.cost)], ["Hours", totals.hours.toFixed(1)]].map(([k, v]) => (
            <div key={k} className="bg-surface p-3"><div className="label">{k}</div><div className="num text-[17px] font-semibold mt-1">{v}</div></div>))}
          <div className="bg-surface p-3"><div className="label">Gross margin</div><div className="mt-1.5"><MarginMeter margin={gm} /></div></div>
        </div>
      </div>

      <section className="card p-4 mb-4" aria-labelledby="cb-h"><h2 id="cb-h" className="font-semibold mb-2">Buildings</h2><ContractBuildings c={c} /></section>
      <ContractEditor key={JSON.stringify(c)} c={c} />
      <BudgetBar c={c} />
      <RateLog c={c} />
      <div className="mt-4 flex flex-wrap items-start gap-2"><CopyContract c={c} className="btn btn-sm" /><MergeInto kind="contract" keepId={c.id} /></div>
      <section className="card p-4 mt-4" aria-labelledby="cp-h"><h2 id="cp-h" className="font-semibold mb-1">Parties</h2><ContractParties c={c} />
        {(c.poDefault || c.poNote) && <div className="mt-3 text-[13px] rounded-md bg-sunken p-2">{c.poDefault && <>PO default <span className="font-mono">{c.poDefault}</span>. </>}{c.poNote}</div>}
      </section>
      <section className="card p-4 mt-4" aria-labelledby="cbil-h"><h2 id="cbil-h" className="font-semibold mb-2">Billing &amp; account</h2><ContractBilling key={JSON.stringify(c)} c={c} /></section>

      <div className="card mt-4 overflow-x-auto">
        <div className="px-4 h-11 flex items-center border-b border-line font-semibold">Quotes & work orders</div>
        <table className="tbl">
          <thead><tr><th>ID</th><th>Building · request</th><th>Status</th></tr></thead>
          <tbody>{wos.map((w) => (
            <tr key={w.id}><td><Link href={`/work-orders/view?id=${w.id}`} className="num font-semibold text-primary">{w.id}</Link> <span className="text-[11.5px] text-ink-3">{w.kind}</span></td>
              <td><div className="font-medium"><BuildingLink id={w.buildingId} /></div><div className="text-ink-2">{w.customerRequest}</div></td>
              <td>{w.kind === "QO" ? <QuoteStatusBadge s={w.quoteStatus!} size="sm" /> : <WOStatusBadge s={deriveStatus(w)} size="sm" />}</td></tr>))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
