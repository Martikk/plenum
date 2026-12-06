"use client";
import { useEffect, useMemo, useState } from "react";
import { Mail, Send, X } from "lucide-react";
import { apiEnabled, autoMailPreview, mailLog, mailStatus, sendEmail, type MailLogRow, type MailStatus } from "@/lib/api";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { economics, fmtDate, fmtDateTime, GST, invoiceSubtotal, money2 } from "@/lib/logic";
import { docTextFor } from "./doc-templates";
import { useCompany } from "./wave7";
import type { RoleType, WorkOrder } from "@/lib/types";

type Kind = "quote" | "invoice" | "report" | "note";
const CONTACT_ROLES: RoleType[] = ["Quote Contact", "Invoice Contact", "Property Contact", "Key Contact", "PO# Contact", "Copy To"];
const PREFERRED: Record<Kind, RoleType[]> = { quote: ["Quote Contact"], invoice: ["Invoice Contact"], report: ["Property Contact", "Key Contact"], note: [] };
const PROVIDER_NOTE = "No email provider is set up yet: the message is recorded but not delivered.";

/** "Email" on a work order or quote: pick who, the draft is filled in from the record; the result lands in its history. */
export function EmailButton({ w }: { w: WorkOrder }) {
  const s = useStore(); const can = useCan(); const company = useCompany();
  const [open, setOpen] = useState(false);
  if (!apiEnabled || !can("office.records")) return null;
  return (<>
    <button className="btn" onClick={() => setOpen(true)}><Mail size={15} />Email</button>
    {open && <Composer w={w} onClose={() => setOpen(false)} company={company} s={s} />}
  </>);
}

/** Email one invoice from the invoice review: same composer, invoice preselected. `onSent` runs only when the provider
 *  actually delivered it (not when it was only recorded), so the invoice is marked Sent only if it really went out. */
export function InvoiceEmail({ w, invoiceId, onClose, onSent }: { w: WorkOrder; invoiceId: number; onClose: () => void; onSent: () => void }) {
  const s = useStore(); const company = useCompany();
  return <Composer w={w} onClose={onClose} company={company} s={s} initial={{ kind: "invoice", invoiceId }} onSent={onSent} />;
}

function Composer({ w, onClose, company, s, initial, onSent }: { w: WorkOrder; onClose: () => void; company: ReturnType<typeof useCompany>; s: ReturnType<typeof useStore.getState>; initial?: { kind: Kind; invoiceId?: number }; onSent?: () => void }) {
  const invs = s.invoices.filter((i) => i.woId === w.id && i.status !== "Cancelled" && i.status !== "Draft").sort((a, b) => b.date.localeCompare(a.date));
  const [kind, setKind] = useState<Kind>(initial?.kind ?? (w.kind === "QO" ? "quote" : invs.length ? "invoice" : "report"));
  const [invId, setInvId] = useState<number | undefined>(initial?.invoiceId ?? invs[0]?.id);
  const b = s.buildings.find((x) => x.id === w.buildingId); const c = s.contracts.find((x) => x.id === w.contractId);
  const contacts = useMemo(() => {
    const seen = new Map<string, { email: string; name: string; role: RoleType }>();
    for (const r of w.roles) if (CONTACT_ROLES.includes(r.type) && r.personId) { const p = s.people.find((x) => x.id === r.personId); if (p?.email && !seen.has(p.email)) seen.set(p.email, { email: p.email, name: p.name, role: r.type }); }
    // Also the customer's other contacts (this organization and its parent), e.g. when the record has no contact roles yet.
    const org = s.orgs.find((o) => o.id === w.orgId); const orgIds = new Set([w.orgId, org?.parentId].filter((x): x is number => x != null));
    for (const p of s.people) if (p.kind === "contact" && p.email && p.orgId != null && orgIds.has(p.orgId) && !p.anonymizedAt && !seen.has(p.email)) seen.set(p.email, { email: p.email, name: p.name, role: "Customer contact" as RoleType });
    return [...seen.values()];
  }, [w.roles, w.orgId, s.people, s.orgs]);
  const pick = (k: Kind) => new Set(contacts.filter((x) => PREFERRED[k].includes(x.role)).map((x) => x.email).slice(0, 1).concat(contacts.length === 1 ? [contacts[0].email] : []));
  const draft = (k: Kind, iid?: number) => {
    const site = b?.name ?? "your site"; const who = contacts.find((x) => PREFERRED[k].includes(x.role))?.name.split(" ")[0];
    const hi = `Hello${who ? ` ${who}` : ""},\n\n`;
    if (k === "quote" && c) {
      const e = economics(w, c, s.people, s.invoices); const total = w.quotedSellOverride ?? e.quote.sell;
      const t = docTextFor(s, company, "quote", w, total).intro;
      const intro = t && !/\{[a-z_]+\}/.test(t) ? t : undefined; // a template with an unfilled field falls back to the plain greeting
      return { subject: `Quote #${w.id} – ${site}`, body: (intro ? intro + "\n\n" : hi + `Our quote for ${site} is ready: ${money2(total)} plus GST.\n\n`) + `Scope: ${w.workRecommended || w.customerRequest}\n\nYou can review and approve it in the customer portal (link below).` };
    }
    if (k === "invoice") {
      const inv = s.invoices.find((i) => i.id === iid); if (!inv) return { subject: "", body: "" };
      const sub = invoiceSubtotal(inv);
      return { subject: `Invoice #${inv.id} – ${site} (WO #${w.id})`, body: hi + `Invoice #${inv.id} dated ${fmtDate(inv.date)} for work at ${site}${w.po ? `, PO ${w.po}` : ""}: ${money2(sub)} + GST ${money2(sub * GST)} = ${money2(sub * (1 + GST))}.\n\n${company.paymentTerms}` };
    }
    if (k === "report") {
      const done = w.time.reduce((t, x) => t + x.hours, 0);
      return { subject: `Service report – ${site} – WO #${w.id}`, body: hi + `We've completed the work you requested at ${site}.\n\nRequest: ${w.customerRequest}\nWork performed: ${w.workPerformed || "—"}${w.workRecommended ? `\nRecommended: ${w.workRecommended}` : ""}\nTime on site: ${done.toFixed(1)} h\n\nThe full report is in the customer portal.` };
    }
    return { subject: `${site} – WO #${w.id}`, body: hi };
  };
  const [to, setTo] = useState<Set<string>>(() => pick(kind));
  const [extra, setExtra] = useState("");
  const [msg, setMsg] = useState(() => draft(kind, invId));
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [status, setStatus] = useState<MailStatus | null>(null);
  useEffect(() => { mailStatus().then(setStatus).catch(() => {}); }, []);
  const change = (k: Kind, iid = invId) => { setKind(k); setInvId(iid); setMsg(draft(k, iid)); setTo(pick(k)); };
  const extras = extra.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
  const all = [...to, ...extras];
  const send = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await sendEmail({ kind, woId: w.id, invoiceId: kind === "invoice" ? invId : undefined, to: all, subject: msg.subject, body: msg.body });
      if (r.status === "failed") { setErr(`Not delivered: ${r.error ?? "the email provider refused it"}`); return; }
      s.logEmail(w.id, `${r.status === "sent" ? "Emailed" : "Email recorded, not sent (no provider)"} — ${msg.subject} → ${all.join(", ")}`);
      if (r.status === "sent") onSent?.();
      onClose();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Send email" className="fixed inset-0 z-50 bg-black/40 grid place-items-center p-3" onKeyDown={(e) => e.key === "Escape" && onClose()}>
      <div className="card w-full max-w-2xl p-4 space-y-3 max-h-[92vh] overflow-auto">
        <div className="flex items-center"><h2 className="font-semibold flex-1 flex items-center gap-1.5"><Mail size={16} />Email · #{w.id}</h2><button className="btn btn-ghost btn-sm" aria-label="Close" onClick={onClose}><X size={15} /></button></div>
        {status?.provider === "none" && <p className="text-[13px] rounded-md p-2" style={{ background: "var(--warn-bg)", color: "var(--warn)" }}>{PROVIDER_NOTE}</p>}
        <div className="flex flex-wrap gap-2 items-end">
          <label><span className="label block mb-1">Type</span><select className="field !w-auto" value={kind} onChange={(e) => change(e.target.value as Kind)}>
            {w.kind === "QO" && <option value="quote">Quote</option>}{w.kind === "WO" && <option value="report">Service report</option>}{w.kind === "WO" && invs.length > 0 && <option value="invoice">Invoice</option>}<option value="note">Message</option></select></label>
          {kind === "invoice" && <label><span className="label block mb-1">Invoice</span><select className="field !w-auto" value={invId} onChange={(e) => change("invoice", Number(e.target.value))}>{invs.map((i) => <option key={i.id} value={i.id}>#{i.id} · {fmtDate(i.date)} · {money2(invoiceSubtotal(i))}</option>)}</select></label>}
        </div>
        <fieldset><legend className="label mb-1">To</legend>
          {contacts.length === 0 && <p className="text-[13px] text-ink-3">No contacts with an email on this record — add addresses below.</p>}
          <div className="flex flex-wrap gap-x-4 gap-y-1">{contacts.map((x) => (
            <label key={x.email} className="text-[13.5px] inline-flex items-center gap-1.5"><input type="checkbox" checked={to.has(x.email)} onChange={(e) => { const n = new Set(to); if (e.target.checked) n.add(x.email); else n.delete(x.email); setTo(n); }} />{x.name} <span className="text-ink-3">({x.role}) {x.email}</span></label>))}</div>
          <input className="field mt-2" aria-label="Other addresses" placeholder="Other addresses, separated by commas" value={extra} onChange={(e) => setExtra(e.target.value)} />
        </fieldset>
        <label className="block"><span className="label block mb-1">Subject</span><input className="field" value={msg.subject} onChange={(e) => setMsg({ ...msg, subject: e.target.value })} /></label>
        <label className="block"><span className="label block mb-1">Message</span><textarea className="field min-h-48" value={msg.body} onChange={(e) => setMsg({ ...msg, body: e.target.value })} /></label>
        <p className="text-[12px] text-ink-3">Your signature, the company phone and a link to the customer portal are added at the end. Replies go to your email address.</p>
        {err && <p role="alert" style={{ color: "var(--danger)" }}>{err}</p>}
        <div className="flex gap-2"><button className="btn btn-primary" disabled={busy || !all.length || !msg.subject.trim() || !msg.body.trim()} onClick={send}><Send size={14} />{status?.provider === "none" ? "Record (not sent)" : "Send"}</button><button className="btn" onClick={onClose}>Cancel</button></div>
      </div>
    </div>
  );
}

/** Settings: email provider status, a test message, and the log of what went out. */
export function MailSettings() {
  const can = useCan();
  const [st, setSt] = useState<MailStatus | null>(null); const [log, setLog] = useState<MailLogRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const load = () => { mailStatus().then(setSt).catch(() => {}); mailLog().then(setLog).catch(() => {}); };
  useEffect(load, []);
  if (!apiEnabled || !can("office.records")) return null;
  return (
    <section className="card p-5 space-y-3" aria-labelledby="mail-h">
      <h2 id="mail-h" className="font-semibold flex items-center gap-1.5"><Mail size={15} />Email</h2>
      {st && (st.provider === "none"
        ? <p className="text-[13.5px]">{PROVIDER_NOTE} To deliver email, the server needs <code>POSTMARK_TOKEN</code> or <code>RESEND_API_KEY</code>, and <code>MAIL_FROM</code> with an address on a domain verified with that service.</p>
        : <p className="text-[13.5px]">Sending through <b>{st.provider === "postmark" ? "Postmark" : "Resend"}</b> as <b>{st.from || "— MAIL_FROM not set —"}</b>. {st.sentToday} of {st.limit} sent in the last 24 hours.</p>)}
      <button className="btn btn-sm" onClick={async () => { setMsg(null); try { const r = await sendEmail({ kind: "test", to: [], subject: "Plenum test message", body: "This is a test message from Plenum. If you can read it, email is working." }); setMsg(r.status === "sent" ? "Test sent to your address." : "Recorded, not sent: no provider."); load(); } catch (e) { setMsg((e as Error).message); } }}><Send size={13} />Send me a test</button>
      {msg && <p role="status" className="text-[13px]">{msg}</p>}
      {log.length > 0 && (
        <div className="max-h-72 overflow-auto border border-line rounded-lg" tabIndex={0} role="region" aria-label="Email log">
          <table className="w-full text-[12.5px]"><thead><tr className="text-left label bg-sunken"><th className="px-2 py-1">When</th><th className="px-2 py-1">To</th><th className="px-2 py-1">Subject</th><th className="px-2 py-1">By</th><th className="px-2 py-1">Status</th></tr></thead>
            <tbody>{log.map((r) => <tr key={r.id} className="border-t border-line"><td className="px-2 py-1 num whitespace-nowrap">{fmtDateTime(r.at)}</td><td className="px-2 py-1">{r.recipients.join(", ")}</td><td className="px-2 py-1">{r.subject}</td><td className="px-2 py-1 text-ink-3">{r.by}</td>
              <td className="px-2 py-1" style={r.status === "failed" ? { color: "var(--danger)" } : r.status === "not-sent" ? { color: "var(--warn)" } : { color: "var(--ok)" }}>{r.status === "not-sent" ? "not sent" : r.status}{r.error && r.status === "failed" ? ` — ${r.error}` : ""}</td></tr>)}</tbody></table>
        </div>)}
    </section>
  );
}

/** Settings: which automatic emails go out, with a preview of what would be sent right now. */
export function AutoEmailSettings() {
  const s = useStore(); const can = useCan();
  const a = s.settings.autoEmail ?? {};
  const [to, setTo] = useState((a.weeklyTo ?? []).join(", "));
  const [staleTo, setStaleTo] = useState((a.staleTo ?? []).join(", "));
  const [pv, setPv] = useState<Awaited<ReturnType<typeof autoMailPreview>> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!apiEnabled || !can("settings.edit")) return null;
  const save = (patch: Partial<NonNullable<typeof a>>) => s.setSettings({ ...s.settings, autoEmail: { ...a, ...patch } });
  const list = to.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
  const isMail = (x: string) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(x);
  const bad = list.find((x) => !isMail(x));
  const staleList = staleTo.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);
  const staleBad = staleList.find((x) => !isMail(x));
  const box = (k: "quoteFollowUp" | "visitReminder" | "weeklyReport" | "statusEmails" | "staleAlert", label: string, hint: string) => (
    <label className="flex gap-2 items-start text-[13.5px]"><input type="checkbox" className="mt-1" checked={!!a[k]} onChange={(e) => save({ [k]: e.target.checked, ...(k === "statusEmails" && e.target.checked && !a.statusEmails ? { statusSince: new Date().toISOString() } : {}) })} /><span><span className="font-medium">{label}</span><span className="block text-[12.5px] text-ink-3">{hint}</span></span></label>);
  return (
    <section className="card p-5 space-y-3" aria-labelledby="auto-h">
      <h2 id="auto-h" className="font-semibold">Automatic emails</h2>
      <p className="text-[12.5px] text-ink-3">Checked every hour. Each email goes once; it&apos;s noted in the record&apos;s history and the email log. Nothing is sent until an email provider is set up.</p>
      {box("quoteFollowUp", "Quote follow-up", `To the quote contact when a sent quote has no answer after ${s.settings.quoteFollowUpDays ?? 7} days.`)}
      {box("visitReminder", "Visit reminder", "To the property or key contact the day before a scheduled visit.")}
      {box("statusEmails", "Status emails to the customer", "To the property or key contact when a work order is scheduled and when the work is done. Only for work orders opened after you turn this on.")}
      {box("staleAlert", "Unassigned work alert", `Every morning to the office: work orders nobody is assigned to after ${a.staleDays ?? 2} days.`)}
      {a.staleAlert && <div className="grid sm:grid-cols-[1fr_auto] gap-3">
        <label className="block"><span className="label block mb-1">Send the alert to</span>
          <input className="field" value={staleTo} onChange={(e) => setStaleTo(e.target.value)} onBlur={() => !staleBad && save({ staleTo: staleList.slice(0, 10) })} placeholder="dispatch@yourcompany.ca" aria-invalid={!!staleBad} />
          {staleBad && <span className="text-[12px]" style={{ color: "var(--danger)" }}>Not an email address: {staleBad}</span>}</label>
        <label className="block"><span className="label block mb-1">After (days)</span>
          <input className="field !w-24" type="number" min={1} max={30} value={a.staleDays ?? 2} onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 30) save({ staleDays: n }); }} /></label>
      </div>}
      {box("weeklyReport", "Weekly summary", "Monday morning: open work, unassigned, quotes waiting, invoiced last week, open safety issues.")}
      {a.weeklyReport && <label className="block"><span className="label block mb-1">Send the weekly summary to</span>
        <input className="field" value={to} onChange={(e) => setTo(e.target.value)} onBlur={() => !bad && save({ weeklyTo: list.slice(0, 10) })} placeholder="owner@yourcompany.ca, ops@yourcompany.ca" aria-invalid={!!bad} />
        {bad && <span className="text-[12px]" style={{ color: "var(--danger)" }}>Not an email address: {bad}</span>}</label>}
      <button className="btn btn-sm" onClick={async () => { setErr(null); try { setPv(await autoMailPreview()); } catch (e) { setErr((e as Error).message); } }}>Show what would be sent now</button>
      {err && <p role="alert" style={{ color: "var(--danger)" }}>{err}</p>}
      {pv && (pv.messages.length === 0 ? <p className="text-[13px] text-ink-3">Nothing is due right now.</p> : (
        <ul className="text-[13px] space-y-2">{pv.messages.map((m, i) => <li key={i} className="rounded-md border border-line p-2"><div className="font-medium">{m.subject}</div><div className="text-ink-3 text-[12px]">to {m.to.join(", ")}{pv.provider === "none" ? " · would be sent once email is set up" : ""}</div><details><summary className="text-[12px] cursor-pointer">Message</summary><pre className="whitespace-pre-wrap text-[12.5px] mt-1">{m.body}</pre></details></li>)}</ul>))}
    </section>
  );
}
