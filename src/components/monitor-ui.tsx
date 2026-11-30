"use client";
/** Admin → Errors: problems people hit in the app or on the server, grouped, newest first. */
import { useEffect, useState } from "react";
import { Bug, Check, ChevronRight, RotateCcw } from "lucide-react";
import { monitoring, type ErrorGroup } from "@/lib/api";
import { fmtDateTime, relTime } from "@/lib/logic";

function Row({ e, onToggle, showCompany }: { e: ErrorGroup; onToggle?: () => void; showCompany?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="border-b border-line last:border-0">
      <div className="flex items-start gap-3 px-4 py-2.5">
        <button className="mt-0.5 text-ink-3" aria-expanded={open} aria-label={open ? "Hide details" : "Show details"} onClick={() => setOpen(!open)}><ChevronRight size={15} className={open ? "rotate-90 transition-transform" : "transition-transform"} /></button>
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-medium break-words">{e.message}</div>
          <div className="text-[12px] text-ink-3 flex flex-wrap gap-x-3">
            <span className="uppercase tracking-wide" style={{ color: e.source === "server" ? "var(--danger)" : "var(--warn)" }}>{e.source === "server" ? "Server" : "App"}</span>
            {showCompany && <span>{e.company ?? "before sign-in"}</span>}
            <span>{e.count}× · {e.users} {e.users === 1 ? "person" : "people"}</span>
            <span title={fmtDateTime(e.last_seen)}>last {relTime(e.last_seen)}</span>
            {e.url && <span className="font-mono">{e.url}</span>}
          </div>
          {open && (
            <div className="mt-2 text-[12px] space-y-1">
              <div className="text-ink-3">First seen {fmtDateTime(e.first_seen)}{e.release ? ` · build ${e.release}` : ""}{e.last_agent ? ` · ${e.last_agent}` : ""}</div>
              {e.stack && <pre className="bg-sunken rounded p-2 overflow-x-auto whitespace-pre-wrap text-[11.5px] max-h-64">{e.stack}</pre>}
            </div>
          )}
        </div>
        {onToggle && <button className="btn btn-sm shrink-0" onClick={onToggle}>{e.resolved_at ? <><RotateCcw size={13} />Reopen</> : <><Check size={13} />Resolved</>}</button>}
      </div>
    </li>
  );
}

export function ErrorsPanel() {
  const [status, setStatus] = useState<"open" | "resolved">("open");
  const [rows, setRows] = useState<ErrorGroup[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const load = () => monitoring.list(status).then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { setRows(null); load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="card overflow-hidden" aria-labelledby="errors-h">
      <div className="px-4 py-3 border-b border-line flex flex-wrap items-center gap-2">
        <h2 id="errors-h" className="font-semibold inline-flex items-center gap-1.5"><Bug size={16} />Errors</h2>
        <span className="text-[12.5px] text-ink-3">Problems people hit in the app or on the server, reported automatically. A resolved error reopens if it happens again.</span>
        <div className="ml-auto flex gap-1">{(["open", "resolved"] as const).map((s) => <button key={s} className={`btn btn-sm ${status === s ? "btn-primary" : ""}`} aria-pressed={status === s} onClick={() => setStatus(s)}>{s === "open" ? "Open" : "Resolved"}</button>)}</div>
      </div>
      {err ? <p className="p-4 text-[13px]" style={{ color: "var(--danger)" }}>{err}</p>
        : !rows ? <p className="p-4 text-ink-3">Loading…</p>
        : !rows.length ? <p className="p-4 text-ink-3">{status === "open" ? "No open errors. 👍" : "Nothing resolved yet."}</p>
        : <ul>{rows.map((e) => <Row key={e.id} e={e} onToggle={() => monitoring.resolve(e.id, !e.resolved_at).then(load)} />)}</ul>}
    </section>
  );
}

export function PlatformErrors() {
  const [rows, setRows] = useState<ErrorGroup[] | null>(null);
  useEffect(() => { monitoring.platform().then(setRows).catch(() => setRows([])); }, []);
  return (
    <section className="card overflow-hidden">
      <div className="px-4 py-3 border-b border-line font-semibold inline-flex items-center gap-1.5 w-full"><Bug size={16} />Open errors, all companies</div>
      {!rows ? <p className="p-4 text-ink-3">Loading…</p> : !rows.length ? <p className="p-4 text-ink-3">No open errors.</p> : <ul>{rows.map((e) => <Row key={e.id} e={e} showCompany />)}</ul>}
    </section>
  );
}
