"use client";

import { useState } from "react";
import { getSourceNotes, type SourceNotes, apiEnabled } from "@/lib/api";
import { useCan } from "@/lib/perms";

export function ArchivedScope({ id }: { id: number }) {
  const can = useCan();
  const [notes, setNotes] = useState<SourceNotes | null>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!apiEnabled || !can("office.records")) return null;

  async function load() {
    if (busy || notes !== undefined) return;
    setBusy(true);
    setError(false);
    try { setNotes((await getSourceNotes(id)).notes); }
    catch { setError(true); }
    finally { setBusy(false); }
  }

  return <details className="md:col-span-2 text-sm rounded-lg border border-line p-3"
    onToggle={e => { if (e.currentTarget.open) void load(); }}>
    <summary className="cursor-pointer font-medium">Original scope &amp; instructions · Office only</summary>
    {busy && <p role="status">Opening archive…</p>}
    {error && <p role="alert">Archive unavailable. <button type="button" className="btn" onClick={load}>Retry</button></p>}
    {notes === null && <p className="text-ink-2">No separate archived notes for this job.</p>}
    {notes && <>
      <p className="text-ink-2 my-2">Source export · {notes.date} · Reference only. Excluded from client reports and billing.</p>
      {notes.scope && <><strong>Original quote scope</strong><p className="whitespace-pre-wrap break-words my-2">{notes.scope}</p></>}
      {notes.instructions && <><strong>Original internal instructions</strong><p className="whitespace-pre-wrap break-words my-2">{notes.instructions}</p></>}
    </>}
  </details>;
}
