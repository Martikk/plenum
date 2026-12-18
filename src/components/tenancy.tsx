"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Building, CheckCircle2, Circle, CreditCard, Rocket } from "lucide-react";
import { useStore } from "@/lib/store";
import { billing, platform, useSync, type Billing, type PlatformTenant } from "@/lib/api";
import { fmtDate, fmtDateTime, PLANS } from "@/lib/logic";
import { Field } from "@/components/ui";

const daysLeft = (iso: string | null) => (iso ? Math.ceil((new Date(iso).getTime() - Date.now()) / 864e5) : null);

/** Top-of-app banner: trial ending soon, or read-only because the trial/subscription stopped. */
export function TenantBanner() {
  const t = useSync((s) => s.tenant); const freeze = useStore((s) => s.settings.freeze);
  if (freeze) return (
    <div role="alert" className="px-4 py-1.5 text-[13px] font-medium border-b" style={{ background: "var(--warn-bg)", color: "var(--warn)", borderColor: "var(--warn)" }}>
      Read-only mode{freeze.note ? `: ${freeze.note}` : ""} — changes can&apos;t be saved until an administrator switches it off (Admin). Since {new Date(freeze.at).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false })} by {freeze.by}.
    </div>);
  if (!t || t.plan === "demo") return null;
  const d = daysLeft(t.trialEnds);
  if (t.readOnly) return (
    <div role="alert" className="px-4 py-1.5 text-[13px] font-medium border-b" style={{ background: "var(--danger-bg)", color: "var(--danger)", borderColor: "var(--danger)" }}>
      {t.status === "trialing" ? "Your free trial has ended." : "The subscription is not active."} The system is read-only — <Link className="underline" href="/admin#subscription">choose a plan</Link> to keep working.
    </div>);
  if (t.status === "trialing" && d != null && d <= 7) return (
    <div role="status" className="px-4 py-1.5 text-[13px] font-medium border-b" style={{ background: "var(--warn-bg)", color: "var(--warn)", borderColor: "var(--warn)" }}>
      Free trial: {d} day{d === 1 ? "" : "s"} left. <Link className="underline" href="/admin#subscription">Choose a plan</Link>
    </div>);
  return null;
}

/** Admin → Subscription. */
export function Subscription() {
  const [b, setB] = useState<Billing | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { billing().then(setB).catch((e) => setErr(e.message)); }, []);
  if (err) return <p style={{ color: "var(--danger)" }}>{err}</p>;
  if (!b) return null;
  const t = b.tenant; const d = daysLeft(t.trialEnds);
  return (
    <section id="subscription" className="card p-5">
      <h2 className="font-semibold flex items-center gap-1.5 mb-2"><CreditCard size={16} />Subscription</h2>
      <div className="grid sm:grid-cols-4 gap-px bg-line rounded-lg overflow-hidden border border-line mb-4 text-[13px]">
        <div className="bg-surface p-3"><div className="label">Plan</div><div className="font-semibold mt-0.5">{b.plans[t.plan]?.label ?? t.plan}</div></div>
        <div className="bg-surface p-3"><div className="label">Status</div><div className="font-semibold mt-0.5" style={{ color: t.readOnly ? "var(--danger)" : undefined }}>{t.readOnly ? "Read-only" : t.status === "trialing" ? `Trial · ${d} day${d === 1 ? "" : "s"} left` : t.status}</div></div>
        <div className="bg-surface p-3"><div className="label">Staff logins</div><div className="font-semibold mt-0.5 num">{b.seatsUsed} / {t.seats ?? "unlimited"}</div></div>
        <div className="bg-surface p-3"><div className="label">Workspace</div><div className="font-semibold mt-0.5 font-mono">{t.slug}</div></div>
      </div>
      <div className="grid sm:grid-cols-3 gap-3">{(["starter", "team", "business"] as const).map((k) => (
        <div key={k} className="rounded-lg border p-3" style={{ borderColor: t.plan === k ? "var(--primary)" : "var(--border)" }}>
          <div className="font-semibold">{b.plans[k].label}</div><div className="text-[13px] text-ink-2">{b.plans[k].blurb}</div>
          {t.plan === k ? <div className="text-[12.5px] mt-2" style={{ color: "var(--primary)" }}>Current plan</div> : <button className="btn btn-sm mt-2" disabled={!b.paymentProvider} title={b.paymentProvider ? "" : "Online payment is not connected yet"}>Choose</button>}
        </div>))}</div>
      {!b.paymentProvider && <p className="text-[12.5px] text-ink-3 mt-3">Online payment isn&apos;t connected yet. To change plan or extend your trial, contact the Plenum team — it&apos;s done on our side within one business day.</p>}
    </section>
  );
}

/** First steps for a brand-new company (no customers yet). */
export function GettingStarted() {
  const s = useStore(); const t = useSync((x) => x.tenant);
  if (!t || t.plan === "demo") return null;
  const company = s.settings.company;
  const steps: [boolean, string, string, string][] = [
    [!!company?.address && !!company?.phone, "Company details", "Address, phone and GST number for your documents", "/settings"],
    [s.people.filter((p) => p.kind === "staff").length > 1, "Add your team", "Staff records and logins with temporary passwords", "/admin"],
    [s.orgs.length > 0 && s.buildings.length > 0, "Customers and buildings", "Import from GamePlanPro CSV or add them by hand", "/import"],
    [s.contracts.length > 0, "Contracts", "Rates and markups — every work order uses one", "/contracts"],
    [s.workOrders.length > 0, "First work order", "Log a service call and schedule it", "/work-orders/new"],
  ];
  if (steps.every((x) => x[0])) return null;
  if (s.workOrders.length > 0) return (
    <details className="card px-4 py-2">
      <summary className="cursor-pointer text-ink-2">Company setup · {steps.filter(([done]) => !done).length} remaining</summary>
      {steps.filter(([done]) => !done).map(([, title, , href]) =>
        <Link key={title} href={href} className="block text-primary py-1">{title}</Link>)}
    </details>
  );
  return (
    <section className="card p-5">
      <h2 className="font-semibold flex items-center gap-1.5 mb-1"><Rocket size={16} />Set up {t.name}</h2>
      <p className="text-[13px] text-ink-2 mb-3">Five steps to your first scheduled job. Your data is private to your company.</p>
      <ol className="space-y-2">{steps.map(([done, title, sub, href]) => (
        <li key={title}><Link href={href} className="flex items-start gap-2.5 group">
          {done ? <CheckCircle2 size={18} style={{ color: "var(--ok)" }} className="mt-0.5 shrink-0" /> : <Circle size={18} className="mt-0.5 shrink-0 text-ink-3" />}
          <span><span className={done ? "line-through text-ink-3" : "font-medium group-hover:text-primary"}>{title}</span><span className="block text-[12.5px] text-ink-3">{sub}</span></span></Link></li>))}</ol>
    </section>
  );
}

/** Platform owner: every company, its plan and trial, and manual plan changes until online billing exists. */
export function PlatformConsole() {
  const [rows, setRows] = useState<PlatformTenant[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = () => platform.tenants().then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const upd = (id: number, patch: Parameters<typeof platform.update>[1]) => platform.update(id, patch).then(load).catch((e) => setErr(e.message));
  if (err) return <p style={{ color: "var(--danger)" }}>{err}</p>;
  if (!rows) return <p className="text-ink-3">Loading…</p>;
  return (
    <section className="card overflow-x-auto">
      <div className="px-4 h-11 flex items-center gap-2 border-b border-line font-semibold"><Building size={15} />Companies ({rows.length})</div>
      <table className="tbl text-[13px]"><thead><tr><th>Company</th><th>Plan</th><th>Status</th><th>Trial ends</th><th className="text-right">Staff</th><th className="text-right">Work orders</th><th>Last activity</th><th>Created</th></tr></thead>
        <tbody>{rows.map((t) => (
          <tr key={t.id}>
            <td><div className="font-medium">{t.name}</div><div className="font-mono text-[12px] text-ink-3">{t.slug} · #{t.id}{t.production ? "" : " · demo data"}</div></td>
            <td><select className="field !w-auto !py-0.5" aria-label={`Plan for ${t.name}`} value={t.plan} onChange={(e) => upd(t.id, { plan: e.target.value })}>{Object.entries(PLANS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></td>
            <td><select className="field !w-auto !py-0.5" aria-label={`Status for ${t.name}`} value={t.status} onChange={(e) => upd(t.id, { status: e.target.value })}>{["trialing", "active", "past_due", "suspended", "canceled"].map((x) => <option key={x}>{x}</option>)}</select></td>
            <td><Field label=""><input type="date" className="field !py-0.5 !w-auto" aria-label={`Trial end for ${t.name}`} value={t.trial_ends ? t.trial_ends.slice(0, 10) : ""} onChange={(e) => upd(t.id, { trialEnds: e.target.value ? e.target.value + "T23:59:59Z" : null })} /></Field></td>
            <td className="text-right num">{t.staff}{t.seats ? ` / ${t.seats}` : ""}</td><td className="text-right num">{t.work_orders}</td>
            <td className="text-ink-2 whitespace-nowrap">{t.last_activity ? fmtDateTime(t.last_activity) : "—"}</td><td className="text-ink-2">{fmtDate(t.created_at)}</td>
          </tr>))}</tbody></table>
    </section>
  );
}
