"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./job-flow.module.css";
import { JobFlow } from "./job-flow";
import { Logo } from "@/components/logo";
import { Field } from "@/components/ui";
import { apiEnabled, login, login2fa, passwordReset, tenantBySlug } from "@/lib/api";

/** Sign-in layout: the form, and on wide screens a short product panel beside it. */
function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.frame+" min-h-screen grid lg:grid-cols-[1fr_minmax(420px,0.9fr)] bg-bg"}>
      <main className="flex flex-col px-4 py-6">
        <div className="flex items-center justify-between max-w-sm w-full mx-auto lg:mx-0 lg:max-w-none">
          <a href="https://drevark.com/" className="text-[13px] text-ink-2 hover:text-ink">← About Drevark</a>
        </div>
        <div className="flex-1 grid place-items-center py-8">{children}</div>
        <p className="text-[12px] text-ink-3 text-center">© {new Date().getFullYear()} Drevark · <Link href="/legal/privacy" className="hover:underline">Privacy</Link> · <Link href="/legal/terms" className="hover:underline">Terms</Link></p>
      </main>
      <aside className="hidden lg:flex flex-col justify-center gap-6 p-12 bg-[#10243b] text-white" aria-label="About Drevark">
        <h2 className="text-[36px] leading-tight font-semibold tracking-tight">Your crew’s day at a glance.</h2>
        <p className="text-[17px] text-[#c4d8e9]">See service calls, installations and scheduled maintenance on one dispatch board.</p>
        <JobFlow />
      </aside>
    </div>
  );
}

export default function Login() {
  const [interactive, enable] = useState(false);
  useEffect(()=>enable(true),[]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [company, setCompany] = useState<string | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [remember, setRemember] = useState(false);
  const [forgot, setForgot] = useState(false); const [sent, setSent] = useState<string | null>(null);
  // Company sub-domain (acme.drevark…): show whose sign-in page this is.
  useEffect(() => { const parts = window.location.hostname.split("."); if (parts.length > 2 && !["www", "app", "plenum-fsm", "localhost"].includes(parts[0])) tenantBySlug(window.location.hostname === "allied.drevark.com" ? "allied-plumbing" : parts[0]).then((t) => setCompany(t.name)).catch(() => {}); }, []);
  if (!apiEnabled) return <p className="text-ink-2">Running in local demo mode: no sign-in needed.</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try {
      const data=new FormData(e.currentTarget as HTMLFormElement);
      const r = await login(String(data.get("email")||"").trim(),String(data.get("password")||""),remember);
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
    <Frame>
      <form onSubmit={submitForgot} className="card p-6 w-full max-w-sm space-y-4" aria-label="Reset your password">
        <div className="flex items-center gap-2.5"><Logo size={30} /><h1 className="text-[19px] font-semibold tracking-tight">Reset your password</h1></div>
        <p className="text-[13px] text-ink-2">Enter the email you sign in with. We&apos;ll email a link to choose a new password.</p>
        <Field label="Email"><input className="field" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        {sent && <p role="status" className="text-[13px] rounded-md p-2 bg-sunken">{sent}</p>}
        {err && <p role="alert" className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy || !email.trim()}>{busy ? "Sending…" : sent ? "Send again" : "Email me a reset link"}</button>
        <button type="button" className="btn w-full justify-center" onClick={() => { setForgot(false); setSent(null); setErr(null); }}>Back to sign in</button>
      </form>
    </Frame>
  );
  if (ticket) return (
    <Frame>
      <form onSubmit={submitCode} className="card p-6 w-full max-w-sm space-y-4">
        <div className="flex items-center gap-2.5"><Logo size={30} /><h1 className="text-[19px] font-semibold tracking-tight">Two-step sign-in</h1></div>
        <p className="text-[13px] text-ink-2">Enter the 6-digit code from your authenticator app. Lost your phone? Use one of your recovery codes.</p>
        <Field label="Code"><input className="field font-mono text-[18px] tracking-widest" inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={(e) => setCode(e.target.value)} placeholder="123 456" /></Field>
        {err && <p className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy || code.trim().length < 6}>{busy ? "Checking…" : "Sign in"}</button>
        <button type="button" className="btn w-full justify-center" onClick={() => { setTicket(null); setCode(""); setErr(null); }}>Back</button>
      </form>
    </Frame>
  );

  return (
    <Frame>
      <form method="post" onSubmit={submit} className="card p-6 w-full max-w-sm space-y-4">
        <div className="flex items-center gap-2.5"><Logo size={30} /><h1 className="text-[19px] font-semibold tracking-tight">{company ?? "Drevark"}</h1></div>
        <Field label="Email">
          <input className="field" type="email" name={interactive?"email":undefined} disabled={!interactive} required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
        </Field>
        <Field label="Password"><input type="password" name={interactive?"password":undefined} disabled={!interactive} required className="field" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus autoComplete="current-password" /></Field>
        <div className="flex items-center justify-between gap-2 text-[13px]">
          <label className="inline-flex items-center gap-1.5"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Keep me signed in on this device</label>
          <button type="button" className="text-primary hover:underline" onClick={() => { setForgot(true); setErr(null); }}>Forgot password?</button>
        </div>
        {remember && <p className="text-[12px] text-ink-3 -mt-2">For 30 days. Don&apos;t tick on a shared computer.</p>}
        {err && <p className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={!interactive || busy}>{busy ? "Signing in…" : "Sign in"}</button>
        {!company && <p className="text-[13px] text-ink-2 text-center">New to Drevark? <Link className="text-primary font-medium" href="/signup">Start a free 14-day trial</Link></p>}
      </form>
    </Frame>
  );
}
