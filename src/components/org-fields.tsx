"use client";
import { Field } from "@/components/ui";
import { PROVINCES } from "@/lib/logic";
import type { MailAddress, OrgStatus } from "@/lib/types";

export function OrgStatusChip({ s }: { s: OrgStatus }) {
  const tone = s === "Active" ? "var(--ok)" : s === "Unlinkable" ? "var(--warn)" : "var(--danger)";
  return <span className="inline-flex items-center px-2 h-6 rounded-full text-[12px] font-medium border" style={{ color: tone, borderColor: tone }}>{s}</span>;
}

/** Street 1/2, city, province, postal (A1A 1A1), country — the structured mailing address (T-34). */
export function MailFields({ m, legacy, onChange, legend = "Mailing address", extra }: { m?: MailAddress; legacy?: string; onChange: (m?: MailAddress) => void; legend?: string; extra?: React.ReactNode }) {
  const v: MailAddress = m ?? { street1: "", city: "", province: "BC", postal: "", country: "Canada" };
  const set = (p: Partial<MailAddress>) => onChange({ ...v, ...p });
  return (
    <fieldset className="sm:col-span-3 grid sm:grid-cols-3 gap-3">
      <legend className="label mb-1">{legend}{!m && legacy ? <span className="text-ink-3 font-normal"> · now: {legacy}</span> : null}</legend>
      <Field label="Street 1"><input className="field" value={v.street1} onChange={(e) => set({ street1: e.target.value })} /></Field>
      <Field label="Street 2"><input className="field" value={v.street2 ?? ""} onChange={(e) => set({ street2: e.target.value || undefined })} /></Field>
      <Field label="City"><input className="field" list="plenum-cities" autoComplete="off" value={v.city} onChange={(e) => set({ city: e.target.value })} /></Field>
      <Field label="Province / state"><select className="field" value={v.province} onChange={(e) => set({ province: e.target.value })}>{[...new Set([v.province, ...PROVINCES])].map((x) => <option key={x}>{x}</option>)}</select></Field>
      <Field label="Postal code"><input className="field font-mono uppercase" placeholder="A1A 1A1" value={v.postal} onChange={(e) => set({ postal: e.target.value })} /></Field>
      <Field label="Country"><select className="field" value={v.country} onChange={(e) => set({ country: e.target.value })}><option>Canada</option><option>USA</option></select></Field>
      <div className="flex gap-2 sm:col-span-3 empty:hidden">{extra}{m && <button type="button" className="btn btn-sm w-fit" onClick={() => onChange(undefined)}>Clear {legend.toLowerCase()}</button>}</div>
    </fieldset>
  );
}

/** Extra categories as checkboxes (M-261): an org can be a Customer and a Supplier at once. */
export function AlsoCategories({ main, value, all, onChange, disabled }: { main: string; value?: string[]; all: string[]; onChange: (v?: string[]) => void; disabled?: boolean }) {
  const cur = (value ?? []).filter((c) => c !== main);
  return (
    <fieldset className="flex flex-wrap gap-x-3 gap-y-1 text-[13px]" disabled={disabled}><legend className="label mb-1">Also</legend>
      {all.filter((c) => c !== main).map((c) => <label key={c} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={cur.includes(c)}
        onChange={(e) => { const n = e.target.checked ? [...cur, c] : cur.filter((x) => x !== c); onChange(n.length ? n : undefined); }} />{c}</label>)}
    </fieldset>
  );
}
