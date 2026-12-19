"use client";
import {usePaging} from "@/components/paging";
import {RecordSheet} from "@/components/record-sheet";
import { RecordFiles } from "@/components/record-files";
import { useCan } from "@/lib/perms";
import { BuildingLink } from "@/components/building-ui";
import { CopyProfile } from "@/components/copy-record";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ClassicCard, ClassicSearch, CRow, LayoutSwitch, RO, useLayout, type Layout } from "@/components/classic";
import { EquipGrid, WoGrid } from "@/components/classic-records";
import clsx from "clsx";
import { CalendarClock, CalendarPlus, Pencil, Plus } from "lucide-react";
import { useLookups, useStore } from "@/lib/store";
import { Avatar, Chip, Field, PageHeader } from "@/components/ui";
import { FiltersToOrder, MaintReport, ProfileEditor } from "@/components/maint-extra";
import { FeeIncrease } from "@/components/contract-tools";
import { fmtDate, money2 } from "@/lib/logic";

const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const ymOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

export default function MaintenancePage() { return <Suspense><Switch /></Suspense>; }
function Switch() {
  const [layout, setLayout] = useLayout();
  const id = Number(useSearchParams().get("id"));
  if (layout === "classic" && id) return <ClassicProfileCard key={id} id={id} setLayout={setLayout} />;
  return <Maintenance layout={layout} setLayout={setLayout} />;
}

/** M-452: GPP's Maintenance Runs — each period × business unit that generated PM work orders, with undo while untouched. */
function PmRuns() {
  const s = useStore(); const L = useLookups(); const office = useCan()("office.records");
  const [msg, setMsg] = useState("");
  const all = [...s.workOrders, ...s.voidedWorkOrders].filter((w) => w.pmPeriod && w.profileId != null);
  const runs = new Map<string, { ym: string; unit: string; ids: number[]; voided: number; at: string }>();
  for (const w of all) {
    const unit = L.contract(w.contractId)?.businessUnit ?? ""; const k = `${w.pmPeriod}|${unit}`;
    const r = runs.get(k) ?? { ym: w.pmPeriod!, unit, ids: [], voided: 0, at: w.createdAt };
    if (w.voided) r.voided++; else r.ids.push(w.id);
    if (w.createdAt < r.at) r.at = w.createdAt; runs.set(k, r);
  }
  const list = [...runs.values()].sort((a, b) => b.ym.localeCompare(a.ym) || a.unit.localeCompare(b.unit)).slice(0, 24);
  if (!list.length) return null;
  return (
    <section className="card mb-4" aria-label="Maintenance runs">
      <div className="px-4 h-11 flex items-center gap-2 border-b border-line"><CalendarClock size={15} /><h2 className="font-semibold">Maintenance runs</h2>{msg && <span role="status" className="ml-auto text-[12.5px] text-ink-2">{msg}</span>}</div>
      <div className="overflow-x-auto"><table className="w-full text-[13px]">
        <thead><tr className="text-left text-ink-3 text-[12px]"><th className="px-4 py-1.5 font-medium">Period</th><th className="font-medium">Business unit</th><th className="font-medium text-right">Work orders</th><th className="font-medium text-right">Voided</th><th className="font-medium">Generated</th><th /></tr></thead>
        <tbody>{list.map((r) => (
          <tr key={`${r.ym}|${r.unit}`} className="border-t border-line">
            <td className="px-4 py-1.5 num">{r.ym}</td><td>{r.unit || "—"}</td>
            <td className="text-right num"><Link className="text-primary" href={`/search?e=wo&f.ids=${r.ids.join(",")}`}>{r.ids.length}</Link></td>
            <td className="text-right num text-ink-3">{r.voided || ""}</td><td className="num text-ink-3">{r.at.slice(0, 10)}</td>
            <td className="text-right pr-4">{office && r.ids.length > 0 && <button className="btn btn-sm" onClick={() => {
              if (!window.confirm(`Undo the ${r.ym}${r.unit ? ` ${r.unit}` : ""} run? Work orders not started yet are voided (kept in the audit trail) and can be generated again.`)) return;
              const x = s.undoPmRun(r.ym, r.unit || undefined);
              setMsg(`Voided ${x.voided.length} work order(s)${x.kept.length ? `; kept ${x.kept.length} already started (${x.kept.map((i) => `#${i}`).join(", ")})` : ""}.`);
            }}>Undo run</button>}</td>
          </tr>))}</tbody>
      </table></div>
    </section>
  );
}

function Maintenance({ layout, setLayout }: { layout: Layout; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups();
  const office = useCan()("office.records");
  const [ym, setYm] = useState(() => ymOf(new Date()));
  const [result, setResult] = useState<number[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [f, setF] = useState({ name: "", contractId: s.contracts[0]?.id ?? 0, buildingId: s.contracts[0]?.buildingIds[0] ?? 0, months: [] as number[], hours: 2, techId: 0, description: "" });

  const month = Number(ym.slice(5));
  const [unit, setUnit] = useState("");
  const units = s.settings.businessUnits ?? [];
  const due = s.profiles.filter((p) => p.active && p.months.includes(month) && (!unit || L.contract(p.contractId)?.businessUnit === unit));
  const pending = due.filter((p) => !p.generated.includes(ym));
  const techs = s.people.filter((p) => p.kind === "staff" && p.group !== "Office");
  const contract = L.contract(f.contractId)!;

  const paged=usePaging(s.profiles);
  return (
    <div>
      {layout === "classic"
        ? <ClassicSearch title="Maintenance Profiles" setLayout={setLayout} rows={[...s.profiles].sort((a, b) => b.id - a.id)} rowKey={(p) => p.id} href={(p) => `/maintenance?id=${p.id}`}
            actions={office ? <button className="btn btn-sm btn-primary" onClick={() => setAdding(!adding)}><Plus size={14} />New profile</button> : undefined}
            fields={[
              { label: "Profile ID", kind: "text", get: (p) => String(p.id) },
              { label: "Profile", kind: "text", get: (p) => p.name },
              { label: "Contract ID", kind: "text", get: (p) => String(p.contractId) },
              { label: "Organization", kind: "text", get: (p) => L.org(L.contract(p.contractId)?.orgId)?.name },
              { label: "Building", kind: "text", get: (p) => L.building(p.buildingId)?.name },
              { label: "Business Unit", kind: "select", get: (p) => L.contract(p.contractId)?.businessUnit },
              { label: "Contract Type", kind: "select", get: (p) => L.contract(p.contractId)?.type, options: ["Service", "Maintenance", "Installation"] },
              { label: "Service Type", kind: "select", get: (p) => L.contract(p.contractId)?.serviceType },
              { label: "Equipment Type", kind: "select", get: () => null, options: [...new Set(s.equipment.map((e) => e.type))].sort() },
              { label: "Month", kind: "select", get: () => null, options: M },
              { label: "Tech", kind: "select", get: (p) => L.person(p.techIds[0])?.name },
              { label: "Any Tech", kind: "select", get: () => null, options: s.people.filter((x) => x.kind === "staff" && x.group !== "Office").map((x) => x.name).sort() },
              { label: "Status", kind: "select", get: (p) => (p.active ? "Active" : "Inactive"), options: ["Active", "Inactive"] },
            ]}
            match={{ Month: (p, v) => p.months.includes(M.indexOf(v) + 1),
              "Equipment Type": (p, v) => p.equipmentIds.some((id) => L.equip(id)?.type === v),
              "Any Tech": (p, v) => p.techIds.some((id) => L.person(id)?.name === v) }}
            cols={[
              { h: "ID", c: (p) => <Link className="num text-primary font-medium" href={`/maintenance?id=${p.id}`}>{p.id}</Link> },
              { h: "Profile", c: (p) => p.name },
              { h: "Contract", c: (p) => { const c = L.contract(p.contractId); return c && <Link className="text-primary" href={`/contracts/view?id=${c.id}`}>{c.type}-{c.serviceType} | {L.org(c.orgId)?.name}</Link>; } },
              { h: "Start", c: (p) => <span className="num">{L.contract(p.contractId)?.start ? fmtDate(L.contract(p.contractId)!.start) : ""}</span> },
              { h: "Contract Status", c: (p) => (L.contract(p.contractId) ? (L.contract(p.contractId)!.active ? "Active" : "Inactive") : "") },
              { h: "Building", c: (p) => <BuildingLink id={p.buildingId} /> },
              { h: "Months", c: (p) => p.months.map((m) => M[m - 1]).join(", ") },
              { h: "Hours", right: true, c: (p) => p.hours },
              { h: "Price", right: true, c: (p) => (p.price ? money2(p.price) : "") },
              { h: "Tech1", c: (p) => L.person(p.techIds[0])?.name },
              { h: "Tech2", c: (p) => L.person(p.techIds[1])?.name },
              { h: "Tech3", c: (p) => L.person(p.techIds[2])?.name },
              // M-437: filters are changed on this visit when the profile says how, or its units list filters
              { h: "Filter Change", c: (p) => (p.filterInstructions?.trim() || p.equipmentIds.some((id) => L.equip(id)?.filters?.trim()) ? "Yes" : "") },
              { h: "Filter Changed", c: (p) => { const d = p.equipmentIds.map((id) => L.equip(id)?.filtersChangedAt).filter((x): x is string => !!x).sort().pop(); return <span className="num">{d ? fmtDate(d) : ""}</span>; } },
              { h: "Created", c: (p) => <span className="num">{p.createdAt ? fmtDate(p.createdAt) : ""}</span> },
              { h: "Status", c: (p) => (p.active ? "Active" : "Inactive") },
            ]} />
        : <PageHeader title="Maintenance profiles" sub="Recurring PM visits per contract and building. Generate the month's work orders in one click; they land in the dispatch backlog."
            actions={<><LayoutSwitch layout={layout} setLayout={setLayout} className="" />{office && <button className="btn" onClick={() => setAdding(!adding)}><Plus size={15} />New profile</button>}</>} />}

      <div className="card p-4 mb-4 flex flex-wrap items-end gap-4">
        <Field label="Period"><input type="month" className="field" value={ym} onChange={(e) => { setYm(e.target.value); setResult(null); }} /></Field>
        {units.length > 0 && <Field label="Business unit"><select className="field" value={unit} onChange={(e) => { setUnit(e.target.value); setResult(null); }}><option value="">All</option>{units.map((u) => <option key={u}>{u}</option>)}</select></Field>}
        <div className="text-ink-2 pb-1.5"><span className="num font-semibold text-ink">{due.length}</span> profile(s) due in {M[month - 1]} · <span className="num font-semibold text-ink">{pending.length}</span> not generated yet</div>
        <div className="flex-1" />
        {office && <button className="btn btn-primary" disabled={!pending.length} onClick={() => setResult(s.generatePM(ym, unit || undefined))}><CalendarPlus size={15} />Generate {pending.length} work order{pending.length === 1 ? "" : "s"}</button>}
      </div>
      {result && (
        <div className="card p-3 mb-4 text-[13.5px]" style={{ background: "var(--ok-bg)", borderColor: "var(--ok)", color: "var(--ok)" }}>
          Created {result.length} work order(s): {result.map((id) => <Link key={id} className="underline num mr-2" href={`/work-orders/view?id=${id}`}>#{id}</Link>)} · <Link className="underline" href="/dispatch">open dispatch</Link>
        </div>
      )}

      <PmRuns />

      {adding && (
        <div className="card p-4 mb-4 grid md:grid-cols-3 gap-3">
          <Field label="Name" className="md:col-span-2"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Annual boiler cleaning" /></Field>
          <Field label="Hours per visit"><input type="number" step="0.5" className="field num" value={f.hours} onChange={(e) => setF({ ...f, hours: Number(e.target.value) })} /></Field>
          <Field label="Contract"><select className="field" value={f.contractId} onChange={(e) => { const c = L.contract(Number(e.target.value))!; setF({ ...f, contractId: c.id, buildingId: c.buildingIds[0] }); }}>
            {s.contracts.map((c) => <option key={c.id} value={c.id}>{c.type}-{c.serviceType} | {L.org(c.orgId)?.name}</option>)}</select></Field>
          <Field label="Building"><select className="field" value={f.buildingId} onChange={(e) => setF({ ...f, buildingId: Number(e.target.value) })}>
            {(contract?.buildingIds ?? []).map((b) => <option key={b} value={b}>{L.building(b)?.name}</option>)}</select></Field>
          <Field label="Preferred tech"><select className="field" value={f.techId} onChange={(e) => setF({ ...f, techId: Number(e.target.value) })}>
            <option value={0}>— unassigned —</option>{techs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
          <Field label="Months" className="md:col-span-3">
            <div className="flex flex-wrap gap-1.5">{M.map((m, i) => <Chip key={m} active={f.months.includes(i + 1)} onClick={() => setF({ ...f, months: f.months.includes(i + 1) ? f.months.filter((x) => x !== i + 1) : [...f.months, i + 1].sort((a, b) => a - b) })}>{m}</Chip>)}</div>
          </Field>
          <Field label="Scope" className="md:col-span-3"><textarea className="field" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <div className="md:col-span-3 flex gap-2 justify-end">
            <button className="btn" onClick={() => setAdding(false)}>Cancel</button>
            <button className="btn btn-primary" disabled={!f.name || !f.months.length} onClick={() => {
              s.addProfile({ name: f.name, contractId: f.contractId, buildingId: f.buildingId, months: f.months, hours: f.hours, techIds: f.techId ? [f.techId] : [], equipmentIds: [], description: f.description, active: true });
              setAdding(false); setF({ ...f, name: "", months: [], description: "" });
            }}>Save profile</button>
          </div>
        </div>
      )}

      {editing != null && s.profiles.find((p) => p.id === editing) && <div className="mb-4"><ProfileEditor key={editing} p={s.profiles.find((p) => p.id === editing)!} onClose={() => setEditing(null)} /></div>}
      <RecordSheet kind="profile" records={s.profiles.filter(p=>!p.invoiceOnly)}/>
      {layout!=="classic"&&paged.controls}
      {layout !== "classic" && <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Profile</th><th>Contract · building</th><th>Months</th><th className="text-right">Hours</th><th>Tech</th><th>{M[month - 1]}</th><th>Active</th></tr></thead>
          <tbody>
            {paged.visible.map((p) => {
              const c = L.contract(p.contractId); const b = L.building(p.buildingId); const t = L.person(p.techIds[0]);
              const isDue = p.months.includes(month); const done = p.generated.includes(ym);
              return (
                <tr key={p.id} className={clsx(!p.active && "opacity-55")}>
                  <td>{office ? <button className="font-medium text-primary text-left hover:underline" onClick={() => setEditing(p.id)}>{p.name}</button> : <div className="font-medium">{p.name}</div>}
                    <div className="text-[12.5px] text-ink-3 max-w-80 truncate">{p.invoiceOnly ? `Invoice-only ${money2(p.price ?? 0)} · ` : ""}{p.procedureId ? `${s.procedures.find((x) => x.id === p.procedureId)?.name ?? "Procedure"} · ` : ""}{p.description}</div></td>
                  <td><div>{c?.type}-{c?.serviceType}</div><div className="text-ink-2">{b?.name}</div></td>
                  <td><div className="flex gap-0.5 whitespace-nowrap">{M.map((m, i) => <span key={m} className={clsx("text-[11px] px-1 rounded", p.months.includes(i + 1) ? "bg-primary-soft text-primary font-semibold" : "text-ink-3")}>{m[0]}</span>)}</div></td>
                  <td className="text-right num">{p.hours}</td>
                  <td>{t ? <span className="inline-flex items-center gap-1.5"><Avatar initials={t.initials} />{t.name.split(" ")[0]}</span> : <span className="text-ink-3">—</span>}</td>
                  <td className="text-[12.5px]">{!isDue ? <span className="text-ink-3">—</span> : done ? <span style={{ color: "var(--ok)" }}>Generated</span> : <span style={{ color: "var(--warn)" }}>Due</span>}</td>
                  <td><span className="inline-flex items-center gap-2"><input type="checkbox" checked={p.active} disabled={!office} onChange={(e) => s.updateProfile(p.id, { active: e.target.checked })} aria-label="Active" /><CopyProfile p={p} className="btn btn-sm btn-ghost" /></span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>}
      <div className="grid lg:grid-cols-2 gap-4 mt-4 items-start">
        <MaintReport ym={ym} />
        <FiltersToOrder ym={ym} />
        <FeeIncrease />
      </div>
    </div>
  );
}

/* Classic (GamePlanPro) maintenance profile card: Main, Equipment, Months, Work Orders. */
function ClassicProfileCard({ id, setLayout }: { id: number; setLayout: (l: Layout) => void }) {
  const s = useStore(); const L = useLookups(); const office = useCan()("office.records");
  const [edit, setEdit] = useState(false);
  const p = s.profiles.find((x) => x.id === id);
  if (!p) return <p className="py-10 text-center text-ink-3">Profile not found. <Link className="text-primary" href="/maintenance">All profiles</Link></p>;
  const c = L.contract(p.contractId); const b = L.building(p.buildingId);
  const wos = s.workOrders.filter((w) => w.profileId === p.id);
  const eq = s.equipment.filter((e) => p.equipmentIds.includes(e.id));
  return <ClassicCard icon={CalendarClock} id={p.id} title={p.name} sub={b ? `[${b.address} ${b.city} ${b.name}]` : undefined} back={{ href: "/maintenance", label: "Maintenance profiles" }} sections="Profile sections" setLayout={setLayout}
    badges={<span className="text-[12.5px] px-2 py-0.5 rounded-full bg-sunken">{p.active ? "Active" : "Inactive"}</span>}
    actions={office && !edit ? <><button className="btn btn-sm" onClick={() => setEdit(true)}><Pencil size={13} />Edit</button><CopyProfile p={p} /></> : undefined}
    tabs={[
      { key: "main", label: "Main", render: () => edit ? <ProfileEditor p={p} onClose={() => setEdit(false)} /> : (
        <div className="space-y-0.5">
          <CRow label="Profile"><RO>{p.name}</RO></CRow>
          <CRow label="Contract" href={c ? `/contracts/view?id=${c.id}` : undefined}><RO>{c ? `${c.type}-${c.serviceType} | ${L.org(c.orgId)?.name}` : ""}</RO></CRow>
          <CRow label="Building" href={b ? `/buildings?id=${b.id}` : undefined}><RO>{b?.name}</RO></CRow>
          <CRow label="Price Per"><RO>{p.price ? money2(p.price) : ""}</RO></CRow>
          <CRow label="Total Hours"><RO>{p.hours}</RO></CRow>
          <CRow label="Invoice Only"><RO>{p.invoiceOnly ? "Yes" : "No"}</RO></CRow>
          <CRow label="Primary Tech"><RO>{L.person(p.techIds[0])?.name}</RO></CRow>
          {p.techIds.slice(1).map((t, i) => <CRow key={t} label={`Additional Tech ${i + 1}`}><RO>{L.person(t)?.name}</RO></CRow>)}
          <CRow label="Months"><RO>{p.months.map((m) => M[m - 1]).join(", ")}</RO></CRow>
          <CRow label="Procedure"><RO>{s.procedures.find((x) => x.id === p.procedureId)?.name}</RO></CRow>
          <CRow label="Instructions" wide><RO>{p.description}</RO></CRow>
          <CRow label="Profile Status">{office ? <label className="inline-flex items-center gap-2 mt-2"><input type="checkbox" checked={p.active} onChange={(e) => s.updateProfile(p.id, { active: e.target.checked })} />Active</label> : <RO>{p.active ? "Active" : "Inactive"}</RO>}</CRow>
        </div>) },
      { key: "equipment", label: "Equipment", count: eq.length, render: () => <EquipGrid rows={eq} label="Equipment on this profile" /> },
      { key: "months", label: "Months", count: p.months.length, render: () => (
        <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-12 gap-1.5" role="list" aria-label="Months">
          {M.map((m, i) => { const on = p.months.includes(i + 1); const done = p.generated.filter((g) => Number(g.slice(5)) === i + 1).sort().pop();
            return <div role="listitem" key={m} className={clsx("rounded-md border p-2 text-center text-[13px]", on ? "border-primary bg-primary-soft text-primary font-semibold" : "border-line text-ink-3")}>{m}{on && <div className="text-[11px] font-normal text-ink-2">{done ? `done ${done.slice(0, 4)}` : "due"}</div>}</div>; })}
        </div>) },
      { key: "wos", label: "Work Orders", count: wos.length, render: () => <WoGrid rows={wos} label="Work orders from this profile" empty="None generated yet." /> },
      // M-438: notes, files (checklists, site maps) and the change history of the profile.
      ...(office ? [{ key: "files", label: "History & Files", render: () => <RecordFiles kind="profile" id={p.id} title="Profile files & notes" /> }] : []),
    ]} />;
}
