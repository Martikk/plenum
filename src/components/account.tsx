"use client";
import { useEffect, useState } from "react";
import { Check, ShieldCheck } from "lucide-react";
import { apiEnabled, auditLog, devices, logout, passwordChanged, twoFactor, type AuditRow, type DeviceRow, users } from "@/lib/api";
import { fmtDateTime } from "@/lib/logic";
import { Field } from "./ui";

export function MyPassword() {
  const [cur, setCur] = useState(""); const [next, setNext] = useState(""); const [rep, setRep] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  if (!apiEnabled) return null;
  const save = async () => {
    if (next !== rep) return setMsg({ ok: false, t: "New passwords don't match" });
    try { await users.changeMine(cur, next); setMsg({ ok: true, t: "Password changed" }); setCur(""); setNext(""); setRep(""); }
    catch (e) { setMsg({ ok: false, t: (e as Error).message }); }
  };
  return (
    <section className="card p-5">
      <h2 className="font-semibold mb-3">My password</h2>
      <div className="grid sm:grid-cols-3 gap-3">
        <Field label="Current"><input type="password" className="field" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
        <Field label="New (min 10 characters)"><input type="password" className="field" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        <Field label="Repeat new"><input type="password" className="field" autoComplete="new-password" value={rep} onChange={(e) => setRep(e.target.value)} /></Field>
      </div>
      <div className="flex items-center gap-3 mt-3">
        <button className="btn" disabled={!cur || next.length < 10 || !rep} onClick={save}>Change password</button>
        {msg && <span className="inline-flex items-center gap-1 text-[13px]" style={{ color: msg.ok ? "var(--ok)" : "var(--danger)" }}>{msg.ok && <Check size={14} />}{msg.t}</span>}
      </div>
    </section>
  );
}

/** Devices where this account stays signed in ("Keep me signed in", T-20): sign any of them out. */
export function MyDevices() {
  const [rows, setRows] = useState<DeviceRow[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = () => devices.mine().then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { if (apiEnabled) load(); }, []);
  if (!apiEnabled) return null;
  return (
    <section className="card p-5" aria-label="Signed-in devices">
      <h2 className="font-semibold mb-1">Devices that stay signed in</h2>
      <p className="text-[12.5px] text-ink-3 mb-3">Where you ticked &quot;Keep me signed in on this device&quot; (30 days). Lost a phone? Sign it out here.</p>
      {err && <p role="alert" className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
      {rows && !rows.length && <p className="text-ink-3 text-[13px]">None.</p>}
      <ul className="divide-y divide-line">{(rows ?? []).map((d) => (
        <li key={d.id} className="py-2 flex flex-wrap items-center gap-2 text-[13px]">
          <span className="font-medium">{d.label}</span>{d.current && <span className="text-[11.5px] rounded-full px-1.5 bg-primary-soft text-primary">this device</span>}
          <span className="text-ink-3">last used {fmtDateTime(d.lastUsed)} · since {fmtDateTime(d.createdAt)}</span>
          <button className="btn btn-sm ml-auto" onClick={() => (d.current ? logout() : devices.signOut(d.id).then(load).catch((e) => setErr(e.message)))}>Sign out</button>
        </li>))}</ul>
    </section>
  );
}

export function AuditLog() {
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (apiEnabled) auditLog().then(setRows).catch((e) => setErr(e.message)); }, []);
  if (!apiEnabled) return null;
  const label: Record<string, string> = { wo: "Work order", invoice: "Invoice", contract: "Contract", profile: "PM profile", settings: "Settings", price: "Price book", file: "File", org: "Organization", building: "Building", equipment: "Equipment", person: "Contact" };
  return (
    <section className="card p-5">
      <h2 className="font-semibold mb-1">Activity log</h2>
      <p className="text-[12.5px] text-ink-3 mb-3">Last 200 changes, newest first.</p>
      {err && <p style={{ color: "var(--danger)" }}>{err}</p>}
      <div className="max-h-96 overflow-auto" tabIndex={0} role="region" aria-label="Activity log entries">
        <table className="tbl">
          <thead><tr><th>When</th><th>Who</th><th>What</th><th>Action</th></tr></thead>
          <tbody>{(rows ?? []).map((r) => (
            <tr key={r.id}><td className="num text-ink-2 whitespace-nowrap">{fmtDateTime(r.at)}</td><td>{r.email ?? "—"}</td>
              <td>{label[r.kind] ?? r.kind}{r.entity_id ? <span className="num text-ink-3"> #{r.entity_id}</span> : null}</td><td className="text-ink-2">{r.action}</td></tr>))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** First sign-in with a temporary password: the user must choose their own before using the app. */
export function ForcePassword() {
  const [cur, setCur] = useState(""); const [next, setNext] = useState(""); const [rep, setRep] = useState("");
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const save = async () => {
    if (next !== rep) return setErr("New passwords don't match");
    setBusy(true); setErr(null);
    try { await users.changeMine(cur, next); passwordChanged(); window.location.reload(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-screen grid place-items-center p-4">
      <div className="card p-6 w-full max-w-sm space-y-3">
        <h1 className="text-[19px] font-semibold">Choose your password</h1>
        <p className="text-[13px] text-ink-2">You signed in with a temporary password. Pick your own to continue — at least 10 characters.</p>
        <Field label="Temporary password"><input type="password" className="field" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></Field>
        <Field label="New password"><input type="password" className="field" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></Field>
        <Field label="Repeat new password"><input type="password" className="field" autoComplete="new-password" value={rep} onChange={(e) => setRep(e.target.value)} /></Field>
        {err && <p className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
        <button className="btn btn-primary w-full justify-center" disabled={busy || !cur || next.length < 10 || !rep} onClick={save}>{busy ? "Saving…" : "Save and continue"}</button>
        <button className="btn w-full justify-center" onClick={() => logout()}>Sign out</button>
      </div>
    </div>
  );
}

/** Two-step sign-in: set up with an authenticator app (QR), recovery codes shown once, turn off with password. */
export function TwoFactorCard({ forced }: { forced?: boolean }) {
  const [st, setSt] = useState<{ enabled: boolean; recoveryCodesLeft: number; required: boolean } | null>(null);
  const [setup, setSetup] = useState<{ secret: string; url: string; svg: string } | null>(null);
  const [code, setCode] = useState(""); const [pw, setPw] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const load = () => twoFactor.status().then(setSt).catch((e) => setErr(e.message));
  useEffect(() => { if (apiEnabled) load(); }, []);
  if (!apiEnabled || !st) return null;
  const start = async () => {
    setErr(null); setBusy(true);
    try { const r = await twoFactor.setup(); const QR = (await import("qrcode")).default; setSetup({ ...r, svg: await QR.toString(r.url, { type: "svg", margin: 1, errorCorrectionLevel: "M" }) }); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const enable = async () => { setErr(null); setBusy(true); try { const r = await twoFactor.enable(code); setCodes(r.recoveryCodes); setSetup(null); setCode(""); load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  const disable = async () => { setErr(null); setBusy(true); try { await twoFactor.disable(pw); setPw(""); load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  return (
    <section className="card p-5">
      <h2 className="font-semibold mb-1 inline-flex items-center gap-1.5"><ShieldCheck size={16} />Two-step sign-in</h2>
      <p className="text-[12.5px] text-ink-3 mb-3">After your password, enter a 6-digit code from an authenticator app on your phone (Google Authenticator, Microsoft Authenticator, 1Password…). A stolen password alone is then not enough to get in.</p>
      {codes && (
        <div className="rounded-lg border p-3 mb-3" style={{ borderColor: "var(--warn)", background: "var(--warn-bg)" }} role="status">
          <div className="font-medium" style={{ color: "var(--warn)" }}>Save your recovery codes now — they are shown only once.</div>
          <p className="text-[12.5px] text-ink-2 mb-2">Each code works once if you lose your phone. Keep them somewhere safe (a password manager or printed).</p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-1 font-mono text-[13px]">{codes.map((c) => <span key={c} className="px-2 py-1 rounded bg-surface">{c}</span>)}</div>
          <div className="flex gap-2 mt-2"><button className="btn btn-sm" onClick={() => navigator.clipboard?.writeText(codes.join("\n"))}>Copy all</button><button className="btn btn-sm" onClick={() => { setCodes(null); if (forced) window.location.reload(); }}>I&apos;ve saved them</button></div>
        </div>
      )}
      {st.enabled ? (
        <div className="space-y-2 text-[13px]">
          <p style={{ color: "var(--ok)" }} className="font-medium">On · {st.recoveryCodesLeft} recovery code{st.recoveryCodesLeft === 1 ? "" : "s"} left</p>
          {st.required ? <p className="text-ink-3">Your company requires two-step sign-in for your role. To move to a new phone, ask an administrator to reset it.</p> : (
            <div className="flex flex-wrap items-end gap-2"><Field label="Password to turn it off"><input type="password" className="field" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" /></Field><button className="btn" disabled={!pw || busy} onClick={disable}>Turn off</button></div>)}
        </div>
      ) : setup ? (
        <div className="grid sm:grid-cols-[200px_1fr] gap-4 items-start">
          <div className="rounded-lg border border-line p-2 bg-white" aria-label="QR code for your authenticator app" dangerouslySetInnerHTML={{ __html: setup.svg }} />
          <div className="space-y-2 text-[13px]">
            <ol className="list-decimal pl-5 space-y-1"><li>Open your authenticator app and add an account by scanning this code.</li><li>Can&apos;t scan? Enter this key: <code className="font-mono break-all">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code></li><li>Type the 6-digit code it shows:</li></ol>
            <div className="flex gap-2 items-end"><input className="field !w-36 font-mono text-[17px] tracking-widest" inputMode="numeric" autoComplete="one-time-code" aria-label="Code from the app" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" /><button className="btn btn-primary" disabled={code.replace(/\s/g, "").length !== 6 || busy} onClick={enable}>Turn on</button></div>
          </div>
        </div>
      ) : <button className="btn btn-primary" disabled={busy} onClick={start}>Set up two-step sign-in</button>}
      {err && <p className="text-[13px] mt-2" style={{ color: "var(--danger)" }}>{err}</p>}
    </section>
  );
}

/** Company requires 2FA for this role and the user hasn't set it up: nothing else until they do. */
export function Force2FA() {
  return (
    <div className="min-h-screen grid place-items-center p-4">
      <div className="w-full max-w-2xl space-y-3">
        <h1 className="text-[20px] font-semibold">Set up two-step sign-in</h1>
        <p className="text-[13.5px] text-ink-2">Your company requires it for your role. It takes about a minute with an authenticator app on your phone.</p>
        <TwoFactorCard forced />
        <button className="btn" onClick={() => logout()}>Sign out</button>
      </div>
    </div>
  );
}
