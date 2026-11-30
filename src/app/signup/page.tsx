"use client";
import { useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/shell";
import { Field } from "@/components/ui";
import { apiEnabled, signup } from "@/lib/api";

/** New company: 14-day trial, the person signing up becomes its manager. */
export default function Signup() {
  const [f, setF] = useState({ company: "", name: "", email: "", password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  if (!apiEnabled) return <p className="text-ink-2">Sign-up needs the live server.</p>;
  const ok = f.company.trim().length >= 2 && f.name.trim().length >= 2 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email) && f.password.length >= 10 && agree;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await signup(f); window.location.href = "/"; }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-[80vh] grid place-items-center">
      <form onSubmit={submit} className="card p-6 w-full max-w-md space-y-4">
        <div className="flex items-center gap-2.5"><Logo size={30} /><span className="text-[19px] font-semibold tracking-tight">Start your free trial</span></div>
        <p className="text-[13px] text-ink-2">14 days, no card needed. Your company gets its own private workspace — no other company can see your data.</p>
        <Field label="Company name"><input className="field" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} autoComplete="organization" /></Field>
        <Field label="Your name"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field>
        <Field label="Work email"><input className="field" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></Field>
        <Field label="Password (min 10 characters)"><input className="field" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /></Field>
        <label className="flex items-start gap-2 text-[13px] text-ink-2"><input type="checkbox" className="mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>I agree to the <Link className="text-primary" href="/legal/terms" target="_blank">Terms of Service</Link> and <Link className="text-primary" href="/legal/privacy" target="_blank">Privacy Policy</Link>.</span></label>
        {err && <p className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy || !ok}>{busy ? "Creating your workspace…" : "Create company account"}</button>
        <p className="text-[13px] text-ink-2 text-center">Already have an account? <Link className="text-primary font-medium" href="/login">Sign in</Link></p>
      </form>
    </div>
  );
}
