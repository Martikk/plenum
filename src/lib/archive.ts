"use client";
import { useEffect, useState } from "react";
import { apiEnabled, ensureArchive, useSync, type ArchiveQuery } from "./api";

/** Load older records for this view (no-op in local demo mode). Pass null to skip. */
export function useArchive(q: ArchiveQuery | null) {
  const ready = useSync((s) => s.ready);
  const [state, setState] = useState<{ loading: boolean; truncated: boolean; error: string | null }>({ loading: false, truncated: false, error: null });
  const key = q ? JSON.stringify(q) : "";
  useEffect(() => {
    if (!q || !apiEnabled || !ready) return;
    let live = true;
    setState((s) => ({ ...s, loading: true }));
    ensureArchive(q).then((r) => live && setState({ loading: false, truncated: r.truncated, error: null }))
      .catch((e) => live && setState({ loading: false, truncated: false, error: (e as Error).message }));
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ready]);
  return state;
}
/** Cut-off date (YYYY-MM-DD) before which closed work orders are not loaded at sign-in. */
export function useArchiveCutoff() {
  const a = useSync((s) => s.archive);
  return a ? new Date(Date.now() - a.activeDays * 864e5).toISOString().slice(0, 10) : null;
}
