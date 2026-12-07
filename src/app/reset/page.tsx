"use client";
/* Choose a new password from the emailed link (T-19). The token is single-use and expires after an hour; every session
   and remembered device of the account is signed out when it's used. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { Logo } from "@/components/shell";
import { Field } from "@/components/ui";
import { passwordReset } from "@/lib/api";

export default function ResetPassword() {
  const [token, setToken] = useState("");
  const [next, setNext] = useState(""); const [rep, setRep] = useState("");
  const [err, setErr] = useState<string | null>(null); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token") ?? "");
    // Keep the token out of the address bar (history, screenshots) once read.
    window.history.replaceState(null, "", "/reset");
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null);
    if (next !== rep) return setErr("The two passwords don't match");
    setBusy(true);
    try { await passwordReset.confirm(token, next); setDone(true); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="min-h-[70vh] grid place-items-center">
      <form onSubmit={submit} className="card p-6 w-full max-w-sm space-y-4" aria-label="Choose a new password">
        <div className="flex items-center gap-2.5"><Logo size={30} /><h1 className="text-[19px] font-semibold tracking-tight">Choose a new password</h1></div>
        {done ? (
          <>
            <p role="status" className="text-[13px] inline-flex items-center gap-1.5" style={{ color: "var(--ok)" }}><Check size={14} />Password changed. You&apos;re signed out everywhere else.</p>
            <Link className="btn btn-primary w-full justify-center" href="/login">Sign in</Link>
          </>
        ) : !token ? (
          <p className="text-[13px] text-ink-2">This page needs the link from the reset email. <Link className="text-primary" href="/login">Ask for a new link</Link>.</p>
        ) : (
          <>
            <Field label="New password (min 10 characters)"><input type="password" className="field" autoComplete="new-password" autoFocus value={next} onChange={(e) => setNext(e.target.value)} /></Field>
            <Field label="Repeat new password"><input type="password" className="field" autoComplete="new-password" value={rep} onChange={(e) => setRep(e.target.value)} /></Field>
            {err && <p role="alert" className="text-[13px]" style={{ color: "var(--danger)" }}>{err} {/expired|invalid/.test(err) && <Link className="text-primary" href="/login">Ask for a new link</Link>}</p>}
            <button className="btn btn-primary w-full justify-center" disabled={busy || next.length < 10 || !rep}>{busy ? "Saving…" : "Set new password"}</button>
          </>
        )}
      </form>
    </div>
  );
}
