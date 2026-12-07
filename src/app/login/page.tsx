"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/shell";
import { Field } from "@/components/ui";
import { apiEnabled, login, login2fa, passwordReset, storedUser, tenantBySlug } from "@/lib/api";

const DEMO = [
  ["dispatch@plenum.demo", "Dispatch"],
  ["coordinator@plenum.demo", "Service Coordinator"],
  ["tech@plenum.demo", "Senior Tech"],
  ["manager@plenum.demo", "Coordination Manager"],
  ["ceo@plenum.demo", "CEO"],
  ["customer@plenum.demo", "Customer (portal)"],
];

export default function Login() {
  const [email, setEmail] = useState(DEMO[0][0]);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [company, setCompany] = useState<string | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [remember, setRemember] = useState(false);
  const [forgot, setForgot] = useState(false); const [sent, setSent] = useState<string | null>(null);
  // Company sub-domain (acme.plenum…): show whose sign-in page this is.
  useEffect(() => { const parts = window.location.hostname.split("."); if (parts.length > 2 && !["www", "app", "plenum-fsm", "localhost"].includes(parts[0])) tenantBySlug(parts[0]).then((t) => setCompany(t.name)).catch(() => {}); }, []);
  if (!apiEnabled) return <p className="text-ink-2">Running in local demo mode: no sign-in needed.</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      // A different account on this device: drop the previous company's cached data first.
      const prev = storedUser(); if (prev && prev.email !== email.toLowerCase()) { try { localStorage.removeItem("plenum-demo-v1"); localStorage.removeItem("plenum-outbox"); } catch {} }
      const r = await login(email, password, remember);
      if ("twoFactor" in r) { setTicket(r.ticket); return; }
      const u = r; const next = new URLSearchParams(window.location.search).get("next"); window.location.href = u.role === "customer" ? "/portal" : next && next.startsWith("/") && !next.startsWith("//") ? next : u.role === "tech" ? "/my" : "/"; }
    catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { const u = await login2fa(ticket!, code); const next = new URLSearchParams(window.location.search).get("next"); window.location.href = u.role === "customer" ? "/portal" : next && next.startsWith("/") && !next.startsWith("//") ? next : u.role === "tech" ? "/my" : "/"; }
    catch (x) { setErr((x as Error).message); if (/timed out/.test((x as Error).message)) setTicket(null); }
    finally { setBusy(false); }
  };
  const submitForgot = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { setSent((await passwordReset.request(email.trim())).message); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  if (forgot) return (
    <div className="min-h-[70vh] grid place-items-center">
      <form onSubmit={submitForgot} className="card p-6 w-full max-w-sm space-y-4" aria-label="Reset your password">
        <div className="flex items-center gap-2.5"><Logo size={30} /><h1 className="text-[19px] font-semibold tracking-tight">Reset your password</h1></div>
        <p className="text-[13px] text-ink-2">Enter the email you sign in with. We&apos;ll email a link to choose a new password.</p>
        <Field label="Email"><input className="field" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        {sent && <p role="status" className="text-[13px] rounded-md p-2 bg-sunken">{sent}</p>}
        {err && <p role="alert" className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy || !email.trim()}>{busy ? "Sending…" : sent ? "Send again" : "Email me a reset link"}</button>
        <button type="button" className="btn w-full justify-center" onClick={() => { setForgot(false); setSent(null); setErr(null); }}>Back to sign in</button>
      </form>
    </div>
  );
  if (ticket) return (
    <div className="min-h-[70vh] grid place-items-center">
      <form onSubmit={submitCode} className="card p-6 w-full max-w-sm space-y-4">
        <div className="flex items-center gap-2.5"><Logo size={30} /><span className="text-[19px] font-semibold tracking-tight">Two-step sign-in</span></div>
        <p className="text-[13px] text-ink-2">Enter the 6-digit code from your authenticator app. Lost your phone? Use one of your recovery codes.</p>
        <Field label="Code"><input className="field font-mono text-[18px] tracking-widest" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="123 456" /></Field>
        {err && <p className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy || code.trim().length < 6}>{busy ? "Checking…" : "Sign in"}</button>
        <button type="button" className="btn w-full justify-center" onClick={() => { setTicket(null); setCode(""); setErr(null); }}>Back</button>
      </form>
    </div>
  );

  return (
    <div className="min-h-[70vh] grid place-items-center">
      <form onSubmit={submit} className="card p-6 w-full max-w-sm space-y-4">
        <div className="flex items-center gap-2.5"><Logo size={30} /><span className="text-[19px] font-semibold tracking-tight">{company ?? "Plenum"}</span></div>
        <Field label="Email">
          <input className="field" type="email" list="demo-accounts" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
          <datalist id="demo-accounts">{DEMO.map(([e, l]) => <option key={e} value={e}>{l}</option>)}</datalist>
        </Field>
        <Field label="Password"><input type="password" className="field" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" /></Field>
        <div className="flex items-center justify-between gap-2 text-[13px]">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Keep me signed in on this device</label>
          <button type="button" className="text-primary hover:underline" onClick={() => { setForgot(true); setErr(null); }}>Forgot password?</button>
        </div>
        {remember && <p className="text-[12px] text-ink-3 -mt-2">For 30 days. Don&apos;t tick on a shared computer.</p>}
        {err && <p className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy || !password}>{busy ? "Signing in…" : "Sign in"}</button>
        <p className="text-[13px] text-ink-2 text-center">New to Plenum? <Link className="text-primary font-medium" href="/signup">Start a free 14-day trial</Link></p>
      </form>
    </div>
  );
}
