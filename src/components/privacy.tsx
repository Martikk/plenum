"use client";
import Link from "next/link";
import { useState } from "react";
import { Download, ShieldCheck, UserX } from "lucide-react";
import { apiEnabled, privacyAnonymize, privacyExport, pull, whoAmI } from "@/lib/api";
import { personFootprint, anonymizedContact } from "@/lib/privacy";
import { useStore } from "@/lib/store";
import { useCan } from "@/lib/perms";
import { fmtDate } from "@/lib/logic";
import type { Person } from "@/lib/types";

function save(name: string, data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const localFootprint = (p: Person) => { const s = useStore.getState(); return personFootprint(p, s); };

/** Download everything held about a person (as a JSON file). The server adds account, device and activity details. */
export async function downloadPersonalData(p: Person) {
  const data = apiEnabled ? await privacyExport(p.id) : { generatedAt: new Date().toISOString(), ...localFootprint(p) };
  save(`personal-data-${p.id}-${new Date().toISOString().slice(0, 10)}.json`, data);
}

/** On a person's page (management): access request and, for contacts, removal of personal details. */
export function PrivacyPanel({ p }: { p: Person }) {
  const s = useStore(); const can = useCan();
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null);
  const [review, setReview] = useState<{ woId: number; where: string; excerpt: string }[] | null>(null);
  if (!can("users.manage")) return null;
  const f = personFootprint(p, s);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setMsg(null); try { await fn(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); } };
  return (
    <section className="card p-4 space-y-2" aria-labelledby="privacy-h">
      <h2 id="privacy-h" className="font-semibold flex items-center gap-1.5"><ShieldCheck size={15} />Personal information</h2>
      {p.anonymizedAt ? <p className="text-[13.5px]">Personal details were removed on {fmtDate(p.anonymizedAt)}. Past work keeps this record under its number.</p> : (
        <p className="text-[13px] text-ink-2">On file: {f.roles.length} assignment(s), {f.time.length} time entr{f.time.length === 1 ? "y" : "ies"}, {f.authored.length} note(s) written, {f.mentions.length} mention(s) in notes and requests{f.issues.length ? `, ${f.issues.length} issue(s)` : ""}.</p>)}
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-sm" disabled={busy} onClick={() => run(async () => { await downloadPersonalData(p); setMsg("Downloaded. The request is recorded in the activity log."); })}><Download size={13} />Download their data</button>
        {p.kind === "contact" && !p.anonymizedAt && (
          <button className="btn btn-sm" disabled={busy} onClick={() => {
            if (!confirm(`Remove ${p.name}'s personal details? Name, email, phone, title and notes are erased and any portal login is closed. Work history stays under "Former contact #${p.id}". This can't be undone.`)) return;
            void run(async () => {
              if (apiEnabled) { const r = await privacyAnonymize(p.id); await pull(); setReview(r.mentionsToReview); setMsg(`Removed.${r.accountsClosed ? ` ${r.accountsClosed} portal login closed.` : ""}`); }
              else { s.saveRecord("contact", anonymizedContact(p) as unknown as Record<string, unknown>); setReview(f.mentions); setMsg("Removed."); }
            });
          }}><UserX size={13} />Remove personal details</button>)}
      </div>
      {msg && <p role="status" className="text-[13px]">{msg}</p>}
      {review && review.length > 0 && (
        <div className="rounded-md p-2 text-[13px]" style={{ background: "var(--warn-bg)" }}>
          <p className="font-medium" style={{ color: "var(--warn)" }}>Their name or contact details still appear in free text — review and edit these:</p>
          <ul className="mt-1 space-y-0.5">{review.map((m, i) => <li key={i}><Link className="text-primary num" href={`/work-orders/view?id=${m.woId}`}>#{m.woId}</Link> <span className="text-ink-3">{m.where}</span> — {m.excerpt}</li>)}</ul>
        </div>)}
      <p className="text-[12px] text-ink-3">Under PIPEDA a person can ask what you hold about them and to correct or remove it. Staff records are kept as employment records.</p>
    </section>
  );
}

/** "Download my data": the signed-in person's own information (staff menu and customer portal). */
export async function downloadMyData() {
  if (apiEnabled) { const me = await whoAmI(); save(`my-data-${new Date().toISOString().slice(0, 10)}.json`, await privacyExport(me.person.id)); return; }
  const s = useStore.getState(); const { PERSONAS } = await import("@/lib/store");
  const p = s.people.find((x) => x.id === PERSONAS[s.persona].personId); if (p) await downloadPersonalData(p);
}
