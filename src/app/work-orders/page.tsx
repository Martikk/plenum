"use client";
import { hasPerm } from "@/lib/perms";
import { BuildingLink } from "@/components/building-ui";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Search, Download, Bookmark, Link2, Plus } from "lucide-react";
import { downloadCSV } from "@/lib/csv";
import { LayoutSwitch, useLayout } from "@/components/classic";
import { ClassicWoSearch } from "@/components/classic-wo-search";
import { PartsCount } from "@/components/wave8";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { deriveStatus, economics, fmtDate, money, typeCode, marginThresholdFor } from "@/lib/logic";
import { Avatar, Chip, MarginMeter, PageHeader, UrgencyTag, WOStatusBadge, Empty } from "@/components/ui";
import type { WOStatus, WorkOrder } from "@/lib/types";

type F = "open" | "Unassigned" | "active" | "Complete" | "low" | "hold" | "Closed" | "all";

export default function WorkOrdersPage() {
  const [layout, setLayout] = useLayout();
  if (layout === "classic") return <ClassicWoSearch kind="WO" setLayout={setLayout} />;
  return <><LayoutSwitch layout={layout} setLayout={setLayout} className="float-right ml-3" /><WorkOrders /></>;
}

function WorkOrders() {
  const s = useStore();
  const L = useLookups();
  const [f, setF] = useState<F>("open");
  const [q, setQ] = useState("");
  const [ctype, setCtype] = useState<string>("");
  // Saved views live on the account (Advanced-search saved searches, register "wo-list"): they follow you across devices and can be shared.
  const meId = PERSONAS[s.persona].personId;
  const saved = s.savedSearches.filter((x) => x.entity === "wo-list" && (x.ownerId === meId || x.shared)).map((x) => { let v = { f: "open" as F, q: "", t: "" }; try { v = { ...v, ...JSON.parse(x.qs) }; } catch {} return { ...x, ...v }; });
  useEffect(() => {
    const u = new URLSearchParams(window.location.search);
    if (u.get("f")) setF(u.get("f") as F); if (u.get("q")) setQ(u.get("q")!); if (u.get("t")) setCtype(u.get("t")!);
    try { // one-time move of views saved in this browser by older versions
      const old = JSON.parse(localStorage.getItem("plenum-saved-wo") ?? "null") as { name: string; f: F; q: string; t: string }[] | null;
      if (old) { const s0 = useStore.getState(); const me = PERSONAS[s0.persona].personId; for (const v of old) if (!s0.savedSearches.some((x) => x.entity === "wo-list" && x.ownerId === me && x.name === v.name)) s0.saveSearch({ entity: "wo-list", name: v.name, qs: JSON.stringify({ f: v.f, q: v.q, t: v.t }), shared: false }); localStorage.removeItem("plenum-saved-wo"); }
    } catch {}
  }, []);
  useEffect(() => {
    const u = new URLSearchParams(); if (f !== "open") u.set("f", f); if (q) u.set("q", q); if (ctype) u.set("t", ctype);
    window.history.replaceState(null, "", `/work-orders${u.toString() ? `?${u}` : ""}`);
  }, [f, q, ctype]);

  const rows = useMemo(() => s.workOrders.filter((w) => w.kind === "WO").map((w) => {
    const c = L.contract(w.contractId)!;
    const e = economics(w, c, s.people, s.invoices);
    return { w, c, e, st: deriveStatus(w) as WOStatus };
  }), [s.workOrders, s.invoices, s.people, L]);

  const test: Record<F, (r: (typeof rows)[number]) => boolean> = {
    open: (r) => r.st !== "Closed",
    Unassigned: (r) => r.st === "Unassigned",
    active: (r) => ["Assigned", "Responding", "Incomplete"].includes(r.st),
    Complete: (r) => r.st === "Complete",
    low: (r) => r.w.billType === "Billable" && r.e.actual.sell > 0 && (r.e.actual.margin ?? 1) < marginThresholdFor(r.c?.type),
    hold: (r) => !!r.w.onHold,
    Closed: (r) => r.st === "Closed",
    all: () => true,
  };

  const qq = q.trim().toLowerCase();
  const list = rows.filter(test[f]).filter((r) => !ctype || r.c.type === ctype).filter((r) => {
    if (!qq) return true;
    const b = L.building(r.w.buildingId);
    return `${r.w.id} ${r.w.customerRequest} ${b?.name} ${b?.address} ${r.w.po ?? ""} ${L.org(r.w.orgId)?.name}`.toLowerCase().includes(qq);
  }).sort((a, b) => b.w.id - a.w.id);

  const count = (k: F) => rows.filter(test[k]).length;
  const techs = (w: WorkOrder) => w.roles.filter((r) => r.personId && ["Primary Tech", "Secondary Tech", "Team Leader"].includes(r.type) && r.status !== "Declined").map((r) => L.person(r.personId)!);

  return (
    <div>
      <PageHeader title="Work orders" sub="Status is derived from the roles on each work order." actions={hasPerm(s, "office.records") ? <Link className="btn btn-primary" href="/work-orders/new"><Plus size={15} />New work order</Link> : undefined} />
      <div className="card">
        <div className="p-3 flex flex-wrap gap-2 items-center border-b border-line">
          <Chip active={f === "open"} onClick={() => setF("open")} count={count("open")}>Open</Chip>
          <Chip active={f === "Unassigned"} onClick={() => setF("Unassigned")} count={count("Unassigned")}>Unassigned</Chip>
          <Chip active={f === "active"} onClick={() => setF("active")} count={count("active")}>In progress</Chip>
          <Chip active={f === "Complete"} onClick={() => setF("Complete")} count={count("Complete")}>Ready to invoice</Chip>
          <Chip active={f === "low"} onClick={() => setF("low")} count={count("low")}>GP &lt; 20%</Chip>
          <Chip active={f === "hold"} onClick={() => setF("hold")} count={count("hold")}>On hold</Chip>
          <Chip active={f === "all"} onClick={() => setF("all")} count={count("all")}>All</Chip>
          {saved.map((v) => (
            <span key={v.id} className="inline-flex items-center">
              <Chip active={f === v.f && q === v.q && ctype === v.t} onClick={() => { setF(v.f); setQ(v.q); setCtype(v.t); }}><Bookmark size={12} />{v.name}</Chip>
              {v.ownerId === meId && <button className="text-ink-3 hover:text-ink -ml-1 px-1" aria-label={`Remove ${v.name}`} onClick={() => s.removeSearch(v.id)}>×</button>}
            </span>
          ))}
          <button className="btn btn-ghost btn-sm" onClick={() => { const name = prompt("Name this view")?.trim(); if (!name) return; const shared = confirm("Share this view with the team? (Cancel keeps it private.)"); const ex = saved.find((x) => x.ownerId === meId && x.name === name); s.saveSearch({ ...(ex ? { id: ex.id } : {}), entity: "wo-list", name, qs: JSON.stringify({ f, q, t: ctype }), shared }); }}><Bookmark size={12} />Save view</button>
          <button className="btn btn-ghost btn-sm" onClick={() => navigator.clipboard?.writeText(window.location.href)} title="Copy a link to this filtered list"><Link2 size={12} />Copy link</button>
          <button className="btn btn-sm" title="Export the filtered list" onClick={() => downloadCSV("work-orders", ["WO", "Type", "Status", "Building", "City", "Organization", "Request", "Urgency", "PO", "Techs", "Quoted sell", "Cost to date", "GP%", "Created"],
            list.map(({ w, c, e, st }) => [w.id, typeCode(c, "WO"), st, L.building(w.buildingId)?.name, L.building(w.buildingId)?.city, L.org(w.orgId)?.name, w.customerRequest, w.urgency, w.po, techs(w).map((p) => p.name).join("; "),
              e.quote.sell.toFixed(2), e.actual.totalCostPst.toFixed(2), e.actual.margin == null ? "" : (e.actual.margin * 100).toFixed(1), w.createdAt.slice(0, 10)]))}><Download size={13} />CSV</button>
          <div className="flex-1" />
          <select className="field !w-auto" aria-label="Contract type" value={ctype} onChange={(e) => setCtype(e.target.value)}>
            <option value="">All contract types</option><option>Service</option><option>Maintenance</option><option>Installation</option>
          </select>
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
            <input className="field !pl-8 !w-64" placeholder="Filter by ID, building, PO, text" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr>
              <th>WO</th><th>Building · request</th><th>Status</th><th>Techs</th><th>Urgency</th>
              <th className="text-right">Quoted</th><th className="text-right">Cost to date</th><th>GP%</th><th>Created</th>
            </tr></thead>
            <tbody>
              {list.map(({ w, c, e, st }) => {
                const b = L.building(w.buildingId);
                return (
                  <tr key={w.id} className="cursor-pointer" onClick={() => (window.location.href = `/work-orders/view?id=${w.id}`)}>
                    <td className="whitespace-nowrap">
                      <Link href={`/work-orders/view?id=${w.id}`} className="num font-semibold text-primary">{w.id}</Link>
                      <div className="text-[11.5px] text-ink-3 font-mono">{typeCode(c, "WO")}</div>
                    </td>
                    <td className="max-w-[420px]">
                      <div className="font-medium truncate"><BuildingLink id={b?.id} /> <span className="text-ink-3 font-normal">· {b?.city}</span></div>
                      <div className="text-ink-2 truncate">{w.customerRequest}</div>
                    </td>
                    <td><WOStatusBadge s={st} size="sm" />{w.onHold && <div className="text-[11.5px] mt-1" style={{ color: "var(--warn)" }}>On hold</div>}<div><PartsCount w={w} /></div></td>
                    <td><div className="flex -space-x-1.5">{techs(w).map((p) => <Avatar key={p.id} initials={p.initials} title={p.name} />)}</div></td>
                    <td><UrgencyTag u={w.urgency} /></td>
                    <td className="text-right num">{e.quote.sell ? money(e.quote.sell) : "—"}</td>
                    <td className="text-right num">{e.actual.totalCostPst ? money(e.actual.totalCostPst) : "—"}</td>
                    <td>{w.billType !== "Billable" ? <span className="text-[12px] text-ink-3">Non-billable</span> : <MarginMeter margin={e.actual.margin} type={c?.type} />}</td>
                    <td className="num text-ink-2 whitespace-nowrap">{fmtDate(w.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {list.length === 0 && <Empty>No work orders match{f !== "all" || q || ctype ? " these filters" : ""}.{(f !== "all" || q || ctype) && <div className="mt-3"><button className="btn btn-sm" onClick={() => { setF("all"); setQ(""); setCtype(""); }}>Clear filters</button></div>}</Empty>}
        </div>
      </div>
    </div>
  );
}
