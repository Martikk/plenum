"use client";
import { useEffect, useState } from "react";
import { Check, Sparkles } from "lucide-react";
import { aiBuilding, aiEquipment, aiReport, aiStatus, aiWorkOrder, apiEnabled, type AiStatus } from "@/lib/api";
import { useStore } from "@/lib/store";
import { useCan, hasPerm } from "@/lib/perms";
import type { WorkOrder } from "@/lib/types";

let cached: Promise<AiStatus | null> | null = null;
/** Assistant availability (server key + company switch); fetched once per page load. */
export function useAi() {
  const [st, setSt] = useState<AiStatus | null>(null);
  useEffect(() => { if (!apiEnabled) return; cached ??= aiStatus().catch(() => null); cached.then(setSt); }, []);
  return { status: st, ready: !!st?.configured && !!st?.enabled, refresh: () => { cached = null; aiStatus().then(setSt).catch(() => {}); } };
}

const Out = ({ text, children }: { text: string; children?: React.ReactNode }) => (
  <div className="mt-2 rounded-md border border-line p-2.5 text-[13.5px]">
    <div className="whitespace-pre-wrap">{text}</div>
    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">AI-written from this record — check before relying on it.{children}</div>
  </div>);

/** On a work order: hand-over summary, and a draft of "Work performed" from the techs' notes. */
export function WoAssistant({ w }: { w: WorkOrder }) {
  const ai = useAi(); const s = useStore();
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  const [sum, setSum] = useState<string | null>(null); const [draft, setDraft] = useState<string | null>(null); const [scope, setScope] = useState<string | null>(null);
  const office = hasPerm(s, "office.records");
  if (!ai.ready) return null;
  const run = async (task: "summary" | "draft-work" | "draft-scope") => { setBusy(task); setErr(null); try { const r = await aiWorkOrder(w.id, task); if (task === "summary") setSum(r.text); else if (task === "draft-scope") setScope(r.text); else setDraft(r.text); } catch (e) { setErr((e as Error).message); } finally { setBusy(null); } };
  return (
    <section className="card p-3" aria-label="Assistant">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles size={14} className="text-ink-3" /><span className="font-semibold text-[14px] flex-1">Assistant</span>
        <button className="btn btn-sm" disabled={!!busy} onClick={() => run("summary")}>{busy === "summary" ? "Working…" : "Summarize"}</button>
        {w.kind === "QO" && !w.closed && office && <button className="btn btn-sm" disabled={!!busy} onClick={() => run("draft-scope")}>{busy === "draft-scope" ? "Working…" : "Draft customer scope"}</button>}
        {w.kind === "WO" && !w.closed && <button className="btn btn-sm" disabled={!!busy} onClick={() => run("draft-work")}>{busy === "draft-work" ? "Working…" : "Draft work performed"}</button>}
      </div>
      {err && <p role="alert" className="mt-1 text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
      {sum && <Out text={sum} />}
      {scope && <Out text={scope}>{!/^Not enough information/.test(scope) && <button className="btn btn-sm ml-auto" onClick={() => { s.updateWO(w.id, { workRecommended: scope }); setScope(null); }}><Check size={13} />{w.workRecommended ? "Replace Work recommended" : "Use as Work recommended"}</button>}</Out>}
      {draft && <Out text={draft}>{!/^Not enough information/.test(draft) && <button className="btn btn-sm ml-auto" onClick={() => { s.updateWO(w.id, { workPerformed: w.workPerformed ? `${w.workPerformed}\n\n${draft}` : draft }); setDraft(null); }}><Check size={13} />{w.workPerformed ? "Append to Work performed" : "Use as Work performed"}</button>}</Out>}
    </section>
  );
}

/** On a unit: summary of its service history across work orders. */
export function EquipmentAssistant({ id }: { id: number }) {
  const ai = useAi();
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [out, setOut] = useState<{ text: string; n: number } | null>(null);
  if (!ai.ready) return null;
  return (
    <div className="mt-2">
      <button className="btn btn-sm" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { const r = await aiEquipment(id); setOut({ text: r.text, n: r.workOrders }); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}><Sparkles size={13} />{busy ? "Working…" : "Summarize service history"}</button>
      {err && <p role="alert" className="mt-1 text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
      {out && <Out text={out.text}><span>· from {out.n} work order{out.n === 1 ? "" : "s"}</span></Out>}
    </div>
  );
}

/** On a building: GPP-AI style summary of work performed, or of the outstanding quotes (M-336/M-337). */
export function BuildingAssistant({ id, mode }: { id: number; mode: "work" | "quotes" }) {
  const ai = useAi();
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [out, setOut] = useState<{ text: string; n: number } | null>(null);
  if (!ai.ready) return null;
  return (
    <div className="mb-2">
      <button className="btn btn-sm" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { const r = await aiBuilding(id, mode); setOut({ text: r.text, n: r.workOrders }); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>
        <Sparkles size={13} />{busy ? "Working…" : mode === "quotes" ? "Summarize outstanding quotes" : "Summarize work performed"}</button>
      {err && <p role="alert" className="mt-1 text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
      {out && <Out text={out.text}><span>· from {out.n} {mode === "quotes" ? "quote" : "work order"}{out.n === 1 ? "" : "s"}</span></Out>}
    </div>
  );
}

/** On Reports: a short written analysis of the period against the previous one — what changed, outliers, what to check. */
export function ReportAssistant({ from, to }: { from: string; to: string }) {
  const ai = useAi();
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const [out, setOut] = useState<{ key: string; text: string } | null>(null);
  const key = `${from}|${to}`;
  if (!ai.ready) return null;
  const shown = out?.key === key ? out.text : null;   // a new period hides the old analysis
  return (
    <section className="card p-3" aria-label="Analysis of this period">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles size={14} className="text-ink-3" /><span className="font-semibold text-[14px] flex-1">Analysis of this period</span>
        <button className="btn btn-sm" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { const r = await aiReport(from, to); setOut({ key, text: r.text }); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>
          <Sparkles size={13} />{busy ? "Working…" : shown ? "Analyze again" : "Analyze with AI"}</button>
      </div>
      {err && <p role="alert" className="mt-1 text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>}
      {shown && <div className="mt-2 rounded-md border border-line p-2.5 text-[13.5px]">
        <div className="whitespace-pre-wrap">{shown}</div>
        <div className="mt-1.5 text-[12px] text-ink-3">AI-written from this report&apos;s numbers — check before acting on it.</div>
      </div>}
    </section>
  );
}

/** Settings: switch the assistant on for the company (management), with what it sends where. */
export function AssistantSettings() {
  const ai = useAi(); const s = useStore(); const can = useCan();
  if (!apiEnabled || !can("settings.edit") || !ai.status) return null;
  const st = ai.status;
  return (
    <section className="card p-5 space-y-2" aria-labelledby="ai-h">
      <h2 id="ai-h" className="font-semibold flex items-center gap-1.5"><Sparkles size={15} />Assistant (AI)</h2>
      <p className="text-[13px] text-ink-2">Summaries of a work order or a unit&apos;s history, a written analysis of a report period, and a draft of &quot;Work performed&quot; from the techs&apos; notes. To write them, the text of that record (notes, equipment, contact names) or the report&apos;s totals (customers, technicians, amounts) is sent to Anthropic&apos;s Claude API. Private management notes are only included for people who can read them. Mention this in your privacy policy before turning it on.</p>
      {!st.configured ? <p className="text-[13px]" style={{ color: "var(--warn)" }}>Not set up on the server: it needs an <code>ANTHROPIC_API_KEY</code>.</p> : (
        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-[14px]"><input type="checkbox" checked={!!s.settings.aiEnabled} onChange={(e) => { s.setSettings({ ...s.settings, aiEnabled: e.target.checked }); setTimeout(ai.refresh, 1500); }} />Turn on the assistant for everyone on staff</label>
          <span className="text-[12.5px] text-ink-3">{st.used} of {st.limit} requests in the last 24 hours · {st.model}</span>
        </div>)}
    </section>
  );
}
