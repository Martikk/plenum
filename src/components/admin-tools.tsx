"use client";
import { useCan } from "@/lib/perms";
import { useEffect, useState } from "react";
import { Activity, GitMerge } from "lucide-react";
import { useStore } from "@/lib/store";
import { apiEnabled, mergeRecords, metrics, pull, type Metrics } from "@/lib/api";
import { fmtDateTime } from "@/lib/logic";
import { Field } from "@/components/ui";
import type { MergeKind } from "@/lib/merge";

/** Merge a duplicate record (organization, building, person, unit or contract) into the one being viewed. Management only. */
const KIND_NAME: Record<MergeKind, string> = { org: "organization", building: "building", person: "person", equipment: "unit", contract: "contract" };
export function MergeInto({ kind, keepId, onDone }: { kind: MergeKind; keepId: number; onDone?: () => void }) {
  const s = useStore();
  const [open, setOpen] = useState(false);
  const [drop, setDrop] = useState<number | "">("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const can = useCan();
  if (!can("records.merge")) return null;
  const list: { id: number; name: string }[] = (() => {
    if (kind === "org") return s.orgs.filter((o) => o.id !== keepId);
    if (kind === "building") { const k = s.buildings.find((b) => b.id === keepId); return s.buildings.filter((b) => b.id !== keepId && b.orgId === k?.orgId); }
    if (kind === "person") { const k = s.people.find((p) => p.id === keepId); return s.people.filter((p) => p.id !== keepId && p.kind === k?.kind && (k?.kind === "staff" || p.orgId === k?.orgId) && !p.anonymizedAt); }
    if (kind === "equipment") { const k = s.equipment.find((e) => e.id === keepId); return s.equipment.filter((e) => e.id !== keepId && e.buildingId === k?.buildingId).map((e) => ({ id: e.id, name: [e.tag, e.type, e.serial].filter(Boolean).join(" · ") })); }
    const k = s.contracts.find((c) => c.id === keepId);
    return s.contracts.filter((c) => c.id !== keepId && c.orgId === k?.orgId).map((c) => ({ id: c.id, name: `${c.type} · ${c.serviceType}${c.active ? "" : " (inactive)"}` }));
  })();
  const options = list;
  const label = (id: number) => (id === keepId ? "this record" : list.find((o) => o.id === id)?.name) ?? `#${id}`;
  const noun = KIND_NAME[kind];
  const go = async () => {
    if (drop === "" || !confirm(`Merge "${label(drop)}" into ${label(keepId)}? Everything that points to it moves here and "${label(drop)}" is deleted. This cannot be undone.`)) return;
    setBusy(true); setMsg(null);
    try {
      let n: number;
      if (apiEnabled) { n = (await mergeRecords(kind, keepId, drop)).moved; await pull(); }
      else { const r = s.mergeLocal(kind, keepId, drop); if (typeof r === "string") throw new Error(r); n = r; }
      setMsg(`Merged. ${n} record${n === 1 ? "" : "s"} moved.`); setDrop(""); onDone?.();
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  if (!open) return <button className="btn btn-sm" onClick={() => setOpen(true)}><GitMerge size={13} />Merge duplicate</button>;
  return (
    <div className="flex flex-wrap items-end gap-2 mt-3 pt-3 border-t border-line">
      <Field label={`Duplicate ${noun} to fold into this one`}>
        <select className="field min-w-64" value={drop} onChange={(e) => setDrop(e.target.value ? Number(e.target.value) : "")}>
          <option value="">Choose…</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name} (#{o.id})</option>)}
        </select>
      </Field>
      <button className="btn btn-primary" disabled={drop === "" || busy} onClick={go}><GitMerge size={14} />{busy ? "Merging…" : "Merge"}</button>
      <button className="btn" onClick={() => { setOpen(false); setMsg(null); }}>Close</button>
      {msg && <span className="text-[13px] text-ink-2">{msg}</span>}
      {!options.length && <span className="text-[12.5px] text-ink-3">No other {noun} to merge here{kind === "org" || kind === "person" ? "" : " (same " + (kind === "equipment" ? "building" : "organization") + " only)"}.</span>}
    </div>
  );
}

/** Usage over the last 30 days, from the audit log. */
export function UsageMetrics() {
  const [m, setM] = useState<Metrics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canM = useCan(); const mgmt = canM("audit.view");
  useEffect(() => { if (apiEnabled && mgmt) metrics().then(setM).catch((e) => setErr(e.message)); }, [mgmt]);
  if (!mgmt) return null;
  if (!apiEnabled) return <section className="card p-4"><h2 className="font-semibold flex items-center gap-1.5"><Activity size={15} />Usage</h2><p className="text-ink-3 mt-1">Usage metrics come from the server audit log; not available in local demo mode.</p></section>;
  const max = Math.max(1, ...(m?.byDay ?? []).map((d) => d.n));
  return (
    <section className="card p-4">
      <h2 className="font-semibold flex items-center gap-1.5 mb-3"><Activity size={15} />Usage · last 30 days</h2>
      {err && <p style={{ color: "var(--danger)" }}>{err}</p>}
      {m && <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-3">
          <div className="label mb-1">Changes per day</div>
          <div className="flex items-end gap-[3px] h-20" role="img" aria-label="Changes per day">
            {m.byDay.map((d) => <div key={d.day} title={`${d.day}: ${d.n}`} className="flex-1 rounded-t-sm" style={{ height: `${(d.n / max) * 100}%`, minHeight: 2, background: "var(--primary)" }} />)}
            {!m.byDay.length && <span className="text-ink-3">No activity yet.</span>}
          </div>
        </div>
        <div><div className="label mb-1">By user</div><table className="tbl text-[13px]"><tbody>{m.byUser.map((u) => <tr key={u.email}><td>{u.email}</td><td className="text-right num">{u.n}</td></tr>)}</tbody></table></div>
        <div><div className="label mb-1">By record type</div><table className="tbl text-[13px]"><tbody>{m.byKind.map((k) => <tr key={k.kind}><td>{k.kind}</td><td className="text-right num">{k.n}</td></tr>)}</tbody></table></div>
        <div><div className="label mb-1">Last sign-in</div><table className="tbl text-[13px]"><tbody>{m.logins.map((u) => <tr key={u.email}><td>{u.email}</td><td className="text-right text-ink-2">{u.last ? fmtDateTime(u.last) : "never"}</td></tr>)}</tbody></table></div>
      </div>}
    </section>
  );
}
