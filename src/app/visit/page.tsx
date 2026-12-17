"use client";
/* Confirm a visit, or ask for another time, from the link in the reminder email (M-139). No account needed: the signed
   link is the credential and only answers for that one visit, until an hour after it. */
import { useEffect, useState } from "react";
import { CalendarCheck, Check, Phone } from "lucide-react";
import { Logo } from "@/components/shell";
import { Field } from "@/components/ui";
import { visitLink, type VisitLinkData } from "@/lib/api";

const when = (iso: string) => new Date(iso).toLocaleString("en-CA", { timeZone: "America/Vancouver", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });

export default function VisitAnswer() {
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<VisitLinkData | null>(null);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false); const [note, setNote] = useState(""); const [done, setDone] = useState<"confirm" | "change" | null>(null);
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t") ?? ""; setToken(t);
    if (!t) return;
    visitLink.get(t).then(setData, (e) => setErr((e as Error).message));
  }, []);
  const answer = async (a: "confirm" | "change") => {
    if (!token) return; setErr(null); setBusy(true);
    try { await visitLink.answer(token, a, a === "change" ? note : undefined); setDone(a); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const v = data?.visit; const co = data?.company;
  const answered = done ?? v?.answered ?? null;
  return (
    <div className="min-h-[70vh] grid place-items-center px-4">
      <section className="card p-6 w-full max-w-md space-y-4" aria-labelledby="visit-h">
        <div className="flex items-center gap-2.5"><Logo size={30} /><h1 id="visit-h" className="text-[19px] font-semibold tracking-tight">{co?.name ? `${co.name} — your visit` : "Your visit"}</h1></div>
        {token === null ? <p className="text-ink-3">Loading…</p>
          : !token ? <p className="text-[13px] text-ink-2">This page needs the link from the reminder email.</p>
          : !data && !err ? <p className="text-ink-3">Loading…</p>
          : data?.gone ? <p role="status" className="text-[13px] text-ink-2">{data.gone}</p>
          : v ? (
            <>
              <div className="space-y-1">
                <div className="font-medium inline-flex items-center gap-1.5"><CalendarCheck size={16} />{when(v.start)}</div>
                <div className="text-[13px] text-ink-2">{v.building}{v.address ? ` · ${v.address}` : ""} · WO #{v.woId}</div>
                {v.request && <div className="text-[13px] text-ink-2">{v.request}</div>}
              </div>
              {answered === "confirm" || answered === "confirmed" ? (
                <p role="status" className="text-[13px] inline-flex items-center gap-1.5" style={{ color: "var(--ok)" }}><Check size={14} />Visit confirmed — thank you. We&apos;ll see you then.</p>
              ) : answered === "change" ? (
                <p role="status" className="text-[13px]">Thanks — we&apos;ve let our dispatcher know you need another time. They&apos;ll call you to book it.</p>
              ) : v.started ? (
                <p className="text-[13px] text-ink-2">This visit has already started.</p>
              ) : asking ? (
                <>
                  <Field label="What time suits you? (optional)"><textarea className="field !h-20 py-2" maxLength={500} autoFocus value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. any weekday morning, or after 2 pm on Friday" /></Field>
                  <div className="flex flex-wrap gap-2"><button className="btn btn-primary !h-11" disabled={busy} onClick={() => void answer("change")}>{busy ? "Sending…" : "Send"}</button><button className="btn !h-11" disabled={busy} onClick={() => setAsking(false)}>Back</button></div>
                </>
              ) : (
                <div className="flex flex-wrap gap-2"><button className="btn btn-primary !h-11" disabled={busy} onClick={() => void answer("confirm")}>{busy ? "Saving…" : "Confirm this time"}</button><button className="btn !h-11" disabled={busy} onClick={() => setAsking(true)}>Need a different time</button></div>
              )}
            </>
          ) : null}
        {err && <p role="alert" className="text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
        {co?.phone && <p className="text-[13px] text-ink-3 inline-flex items-center gap-1.5"><Phone size={13} />Questions or access changes? Call <a className="text-primary" href={`tel:${co.phone.replace(/[^\d+]/g, "")}`}>{co.phone}</a></p>}
      </section>
    </div>
  );
}
