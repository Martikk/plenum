"use client";
import { SafetyAlertsSettings } from "@/components/safety";
import { useCan } from "@/lib/perms";
import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { useStore } from "@/lib/store";
import { DEFAULT_SETTINGS } from "@/lib/logic";
import { Field, PageHeader } from "@/components/ui";
import { apiEnabled } from "@/lib/api";
import { AuditLog, MyPassword, TwoFactorCard, MyDevices } from "@/components/account";
import { DeviceCard } from "@/components/device";
import { OfficeDefaults } from "@/components/wave6";
import { AccessGroups, CompanySettings } from "@/components/wave7";
import { DocTemplatesSettings } from "@/components/doc-templates";
import { PeriodLock } from "@/components/period-lock";
import { AutoEmailSettings, EmailPresetSettings, MailSettings } from "@/components/email";
import { AssistantSettings } from "@/components/assistant";
import { QboSettings } from "@/components/qbo";
import { PayrollSettings } from "@/components/wave6";
import { UsageMetrics } from "@/components/admin-tools";

const pctIn = (v: number) => Math.round(v * 1000) / 10;

export default function Settings() {
  const s = useStore();
  const can = useCan();
  const canEdit = can("settings.edit");
  const [f, setF] = useState({
    pst: pctIn(s.settings.pst), gst: pctIn(s.settings.gst), margin: pctIn(s.settings.marginThreshold),
    mInst: s.settings.marginThresholds?.Installation != null ? String(pctIn(s.settings.marginThresholds.Installation)) : "", mMaint: s.settings.marginThresholds?.Maintenance != null ? String(pctIn(s.settings.marginThresholds.Maintenance)) : "",
    j: s.settings.labourCost.Journeyman, a: s.settings.labourCost.Apprentice, o: s.settings.labourCost.Office,
  });
  const [target, setTarget] = useState(String(pctIn(s.settings.renewalMargin ?? 0.30)));
  const [push, setPush] = useState(s.settings.operationsPush);
  const invalidTarget = !/^\d{1,2}(\.\d)?$/.test(target);
  const [saved, setSaved] = useState(false);
  const save = () => {
    // Keep every other setting: this form owns only taxes, margin and labour cost (saving it used to drop the rest).
    const byType = { ...(f.mInst.trim() ? { Installation: Number(f.mInst) / 100 } : {}), ...(f.mMaint.trim() ? { Maintenance: Number(f.mMaint) / 100 } : {}) };
    s.setSettings({ ...s.settings, renewalMargin: Number(target)/100, operationsPush: push, pst: f.pst / 100, gst: f.gst / 100, marginThreshold: f.margin / 100, marginThresholds: byType, labourCost: { Journeyman: f.j, Apprentice: f.a, Office: f.o } });
    setSaved(true); setTimeout(() => setSaved(false), 2500);
  };
  const num = (k: keyof typeof f, label: string, hint: string, suffix: string) => (
    <Field label={label} hint={hint}>
      <div className="relative">
        <input type="number" step="0.1" className="field num !pr-10" disabled={!canEdit} value={f[k]} onChange={(e) => setF({ ...f, [k]: Number(e.target.value) })} />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 text-[12.5px]">{suffix}</span>
      </div>
    </Field>
  );

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Settings" sub={canEdit ? "Calculation rules apply to every margin, quote and invoice check immediately." : "Read-only. Only the Coordination Manager or CEO can change these."} />
      <section className="card p-5">
        <h2 className="font-semibold mb-1">Taxes & margin</h2>
        <p className="text-[12.5px] text-ink-3 mb-4">Confirm these with your accountant before going live.</p>
        <div className="grid sm:grid-cols-3 gap-4">
          {num("pst", "PST on purchased materials", "Added to material cost unless the line is PST-exempt", "%")}
          {num("gst", "GST on invoices", "Shown on invoices and PDFs", "%")}
          {num("margin", "GP% alert threshold", "Below this the job is flagged", "%")}
        </div>
        <div className="grid sm:grid-cols-3 gap-4 mt-4">
          {([["mInst", "GP% threshold — installation contracts", "Recommended 25–30%. Blank: same as above"], ["mMaint", "GP% threshold — maintenance contracts", "Recommended about 40%. Blank: same as above"]] as const).map(([k, label, hint]) => (
            <Field key={k} label={label} hint={hint}>
              <div className="relative">
                <input type="number" step="0.1" className="field num !pr-10" disabled={!canEdit} value={f[k]} placeholder={String(f.margin)} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 text-[12.5px]">%</span>
              </div>
            </Field>))}
        </div>
        <p className="text-[12px] text-ink-3 mt-3">Common HVAC targets on fully loaded cost: service and repair 45–60%, maintenance 35–50%, installation 25–35%. The general threshold applies to service contracts.</p>
      </section>
      <section className="card p-5">
        <h2 className="font-semibold mb-1">Internal labour cost</h2>
        <p className="text-[12.5px] text-ink-3 mb-4">Burdened cost per hour (wage + benefits + vehicle). Used for cost and margin, not for billing rates, which live on contracts.</p>
        <div className="grid sm:grid-cols-3 gap-4">
          {num("j", "Journeyman", `Default ${DEFAULT_SETTINGS.labourCost.Journeyman}`, "$/h")}
          {num("a", "Apprentice", `Default ${DEFAULT_SETTINGS.labourCost.Apprentice}`, "$/h")}
          {num("o", "Office", `Default ${DEFAULT_SETTINGS.labourCost.Office}`, "$/h")}
        </div>
      </section>
      <section className="card p-4 space-y-3">
        <h2 className="font-semibold">Service operations</h2>
        <p className="text-ink-2 text-sm">British Columbia, Canada · CAD · Vancouver time for route planning and reminders</p>
        <label className="block text-sm">Renewal gross margin (%)
          <input className="field num mt-1 max-w-40 block" type="number" min="0" max="99.9" step="0.1" disabled={!canEdit} value={target} aria-invalid={invalidTarget} onChange={e=>{setTarget(e.target.value);setSaved(false)}} />
        </label>
        {invalidTarget ? <p role="alert">Enter 0 to 99.9 with up to one decimal place.</p> :
          <p className="text-sm text-ink-2">For $1,000 in direct costs, suggest {(1000/(1-Number(target)/100)).toLocaleString("en-CA",{style:"currency",currency:"CAD"})} before GST. Existing offers stay unchanged.</p>}
        <label className="flex gap-2 items-center text-sm"><input type="checkbox" disabled={!canEdit} checked={push??false} onChange={e=>{setPush(e.target.checked);setSaved(false)}}/>Push reminders for renewals, fleet service and safety reviews</label>
        <p className="text-sm text-ink-2">Office staff must also enable notifications on their devices. Reminders run only in live companies.</p>
      </section>
      {canEdit && (
        <div className="flex items-center gap-3">
          <button className="btn btn-primary" disabled={invalidTarget} onClick={save}>Save settings</button>
          {saved && <span className="inline-flex items-center gap-1" style={{ color: "var(--ok)" }}><Check size={15} />Saved</span>}
        </div>
      )}
      <OfficeDefaults />
      <SafetyAlertsSettings />
      <CompanySettings />
      <DocTemplatesSettings />
      <PeriodLock />
      <MailSettings />
      <AutoEmailSettings />
      <EmailPresetSettings />
      <AssistantSettings />
      {canEdit && (
        <section className="card p-5 flex items-center gap-4">
          <div className="flex-1"><h2 className="font-semibold">Import data</h2><p className="text-[12.5px] text-ink-3">Organizations, buildings, equipment, contacts and contracts from GamePlanPro CSV exports.</p></div>
          <Link href="/import" className="btn">Open import</Link>
        </section>
      )}
      <AccessGroups />
      <QboSettings />
      <PayrollSettings />
      {apiEnabled && can("users.manage") && <section className="card p-5 flex items-center gap-4"><div className="flex-1"><h2 className="font-semibold">Users & staff</h2><p className="text-[12.5px] text-ink-3">Logins, temporary passwords, staff records and going live moved to Admin.</p></div><Link className="btn" href="/admin">Open Admin</Link></section>}
      <MyPassword />
      <TwoFactorCard />
      <MyDevices />
      <DeviceCard />
      {can("audit.view") && <UsageMetrics />}
      {can("audit.view") && <AuditLog />}
    </div>
  );
}
