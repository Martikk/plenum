"use client";
import { useState } from "react";
import { useAi } from "./assistant";
import { aiWorkOrder, useSync } from "@/lib/api";
import { useStore } from "@/lib/store";
import { fmtDateTime } from "@/lib/logic";
import type { WorkOrder } from "@/lib/types";

export function FieldLog({
  job,
  append,
}: {
  job: WorkOrder;
  append: (text: string) => void;
}) {
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ai = useAi();
  const sync = useSync();
  const addNote = useStore((s) => s.addNote);
  const logs = job.history.filter(
    (h) => h.kind === "Note" && !h.flag && h.text.startsWith("Field log · "),
  );
  return (
    <details className="rounded-lg border border-line p-3">
      <summary className="cursor-pointer font-medium">
        Internal field log ({logs.length})
      </summary>
      <p className="text-sm text-ink-2 my-2">
        Use keyboard dictation or type a visit note. Entries stay in job history
        and are visible to staff.
      </p>
      <textarea
        className="field !text-base min-h-24"
        aria-label="Internal visit note"
        maxLength={1800}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="flex flex-wrap gap-2 my-2">
        <button
          className="btn !h-12"
          disabled={!note.trim()}
          onClick={() => {
            addNote(job.id, "Field log · " + note.trim());
            setNote("");
            setDraft("");
          }}
        >
          Add entry
        </button>
        {ai.ready && !job.closed && (
          <button
            className="btn !h-12"
            disabled={
              busy ||
              !!note.trim() ||
              sync.offline ||
              !!sync.pending ||
              !!sync.queued ||
              !!sync.failed.length
            }
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                setDraft((await aiWorkOrder(job.id, "draft-work")).text);
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Drafting…" : "Draft customer report"}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {draft && (
        <div className="space-y-2 my-2">
          <p>
            Check the AI draft for accuracy and remove internal details before
            sharing.
          </p>
          <textarea
            aria-label="Review customer report"
            className="field min-h-28 !text-base"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button
            className="btn !h-12"
            disabled={
              !draft.trim() || /^Not enough information/i.test(draft.trim())
            }
            onClick={() => {
              append(draft.trim());
              setDraft("");
            }}
          >
            Append to customer-visible work performed
          </button>
          <button className="btn !h-12" onClick={() => setDraft("")}>
            Discard
          </button>
        </div>
      )}
      {logs.map((h) => (
        <div key={h.id} className="border-t border-line py-2">
          <p className="label">
            {h.by} · {fmtDateTime(h.at)}
          </p>
          <p className="whitespace-pre-wrap break-words">
            {h.text.slice("Field log · ".length)}
          </p>
        </div>
      ))}
    </details>
  );
}
