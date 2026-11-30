"use client";
import { useEffect } from "react";
import { reportError } from "@/lib/monitor";

/** A page crashed while rendering: report it and offer a way back instead of a blank screen. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { reportError(`Render: ${error.name}: ${error.message}`, error.stack); }, [error]);
  return (
    <div className="max-w-md mx-auto mt-16 card p-6 space-y-3" role="alert">
      <h1 className="text-[18px] font-semibold">Something went wrong on this page</h1>
      <p className="text-[13.5px] text-ink-2">The problem has been reported automatically. Your saved work is safe.</p>
      <div className="flex gap-2"><button className="btn btn-primary" onClick={reset}>Try again</button><button className="btn" onClick={() => { window.location.href = "/"; }}>Go to Today</button></div>
    </div>
  );
}
