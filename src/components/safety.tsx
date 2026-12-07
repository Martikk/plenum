"use client";
import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { apiEnabled, safetyPreview } from "@/lib/api";
import { Field } from "@/components/ui";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Settings › Lone-worker safety alerts: sent by the server, so they work evenings and weekends with no office browser open. */
export function SafetyAlertsSettings() {
  const s = useStore(); const can = useCan();
  const cur = s.settings.safetyAlerts ?? {};
  const [on, setOn] = useState(!!cur.enabled);
  const [hour, setHour] = useState(String(cur.dayEndHour ?? 19));
  const [to, setTo] = useState((cur.to ?? []).join(", "));
  const [ok, setOk] = useState(false);
  const [prev, setPrev] = useState<{ provider: string; alerts: { kind: string; subject: string; to: string[] }[] } | null>(null);
  const [err, setErr] = useState("");
  if (!can("settings.edit")) return null;
  const list = to.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
  const bad = list.filter((e) => !EMAIL.test(e));
  const h = Number(hour); const hourOk = Number.isInteger(h) && h >= 12 && h <= 23;
  const save = () => { s.setSettings({ ...s.settings, safetyAlerts: { enabled: on, dayEndHour: h, to: list } }); setOk(true); setTimeout(() => setOk(false), 2000); };
  return (
    <section className="card p-5" aria-labelledby="safety-h">
      <h2 id="safety-h" className="font-semibold mb-1 flex items-center gap-2"><ShieldAlert size={16} />Lone-worker safety alerts</h2>
      <p className="text-[12.5px] text-ink-3 mb-4">Sent by the server every 15 minutes, also evenings and weekends: a tech on site past the safety-check hours with no update, a tech who worked today and hasn&apos;t closed the day by the hour below, and a day closed without &quot;off site and safe&quot;. Push to the tech and the office; email to the tech and the people below (when email is set up).</p>
      <label className="flex items-center gap-2 mb-3"><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />Send safety alerts</label>
      <div className="grid sm:grid-cols-[160px_1fr] gap-4">
        <Field label="Day should be closed by (hour)" hint="12–23, local time"><input className="field num" inputMode="numeric" value={hour} onChange={(e) => setHour(e.target.value)} aria-invalid={!hourOk} /></Field>
        <Field label="Also email (on-call, safety lead)" hint={bad.length ? <span style={{ color: "var(--danger)" }}>Not an email: {bad.join(", ")}</span> : "Up to 10, separated by commas"}>
          <input className="field" value={to} onChange={(e) => setTo(e.target.value)} placeholder="oncall@company.example" aria-invalid={bad.length > 0} /></Field>
      </div>
      <div className="flex flex-wrap items-center gap-3 mt-3">
        <button className="btn btn-primary" disabled={!hourOk || bad.length > 0 || list.length > 10} onClick={save}>Save</button>
        {ok && <span role="status" className="text-[12.5px]" style={{ color: "var(--ok)" }}>Saved</span>}
        {apiEnabled && <button className="btn" onClick={async () => { setErr(""); try { setPrev(await safetyPreview()); } catch (e) { setErr(String((e as Error).message ?? e)); } }}>What would be sent now</button>}
      </div>
      {err && <p role="alert" className="text-[12.5px] mt-2" style={{ color: "var(--danger)" }}>{err}</p>}
      {prev && (
        <div className="mt-3 text-[13px]" role="region" aria-label="Safety alerts due now">
          {prev.alerts.length === 0 ? <p className="text-ink-3">Nothing due right now.</p> : <ul className="space-y-1">{prev.alerts.map((a, i) => <li key={i}>{a.subject}{a.to.length ? <span className="text-ink-3"> → {a.to.join(", ")}</span> : null}</li>)}</ul>}
          {prev.provider === "none" && <p className="text-ink-3 mt-1">No email provider is set up: only push notifications go out.</p>}
        </div>
      )}
    </section>
  );
}
