"use client";
import { useEffect } from "react";
import { reportError } from "@/lib/monitor";

/** A page crashed while rendering: report it and offer a way back instead of a blank screen. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const stale = error.name === "ChunkLoadError" || /Loading (?:CSS )?chunk [^ ]+ failed/i.test(error.message);
  useEffect(() => {
    if (!stale || !navigator.onLine) return;
    // Retry once per tab per minute, even if several chunks fail together.
    try {
      const key = "plenum:chunk-retry";
      const now = Date.now();
      if (now - Number(sessionStorage.getItem(key)) < 60000) return;
      sessionStorage.setItem(key, String(now));
      window.location.reload();
    } catch { /* Storage unavailable. Keep the manual refresh action. */ }
  }, [stale]);
  useEffect(() => { reportError(`Render: ${error.name}: ${error.message}`, error.stack); }, [error]);
  return (
    <div className="max-w-md mx-auto mt-16 card p-6 space-y-3" role="alert">
      <h1 className="text-[18px] font-semibold">{stale ? "This page needs a refresh" : "Something went wrong on this page"}</h1>
      <p className="text-[13.5px] text-ink-2">{stale ? "Check your connection and refresh to load the latest version." : "The problem has been reported automatically. Your saved work is safe."}</p>
      <div className="flex gap-2"><button className="btn btn-primary" onClick={stale ? () => window.location.reload() : reset}>{stale ? "Refresh page" : "Try again"}</button><button className="btn" onClick={() => { window.location.href = "/"; }}>Go to Today</button></div>
    </div>
  );
}
