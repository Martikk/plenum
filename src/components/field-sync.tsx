"use client";
import { useEffect, useState } from "react";
import { deviceStorage } from "@/lib/idbstore";
import { useStore } from "@/lib/store";
import {
  apiEnabled,
  pull,
  useSync,
  resolveOffline,
  flushOutbox,
} from "@/lib/api";
export function ConflictReview() {
  const { review, pending } = useSync();
  if (!review) return null;
  const show = (x: unknown) =>
    x === undefined ? "Removed" : JSON.stringify(x).slice(0, 350);
  return (
    <details open className="card p-3 m-2 space-y-2 max-h-72 overflow-auto">
      <summary>
        WO #{review.id} · both sides changed {review.items.length}{" "}
        {review.items.length === 1 ? "field" : "fields"}. Choose which version
        to keep for the conflicts below.
      </summary>
      {review.items.map((c, i) => (
        <div key={i} className="text-sm break-all">
          <b>
            {c.field} {c.id}
          </b>
          <p>Device · {show(c.mine)}</p>
          <p>Office · {show(c.office)}</p>
        </div>
      ))}
      <button
        disabled={!!pending}
        className="btn"
        onClick={() => resolveOffline(false)}
      >
        Keep device values
      </button>{" "}
      <button
        disabled={!!pending}
        className="btn"
        onClick={() => resolveOffline(true)}
      >
        Keep office values
      </button>
    </details>
  );
}
export function FieldSync() {
  const { queued, offline, pending, failed } = useSync();
  const stamp = useStore((s) => s.deviceSync);
  const [message, note] = useState(""),
    [checking, check] = useState(false);
  async function prepare() {
    check(true);
    note("Refreshing jobs…");
    try {
      await pull(true);
      const state = useSync.getState(),
        copy = useStore.getState().deviceSync;
      if (
        !copy ||
        state.pending ||
        state.queued ||
        state.offline ||
        state.failed.length
      )
        throw Error("Finish syncing and retry while online.");
      const entry = useStore.persist.getOptions();
      if (!entry.name || !entry.partialize)
        throw Error("Offline storage unavailable");
      const snapshot = JSON.stringify({
        state: entry.partialize(useStore.getState()),
        version: entry.version ?? 0,
      });
      await deviceStorage.setItem(entry.name, snapshot);
      const saved = await deviceStorage.getItem(entry.name);
      if (!saved || JSON.parse(saved)?.state?.deviceSync?.at !== copy.at)
        throw Error("Could not verify the device copy. Check available space.");
      note(
        "Saved jobs verified on this device. Files and live updates require a connection.",
      );
    } catch (e) {
      note((e as Error).message);
    } finally {
      check(false);
    }
  }
  const [cached, mark] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator && "caches" in window)
      void navigator.serviceWorker.ready
        .then(async () =>
          mark(
            !!((await caches.match("/my")) || (await caches.match("/my.html"))),
          ),
        )
        .catch(() => {});
  }, []);
  if (!apiEnabled) return null;
  return (
    <details className="card p-3 text-sm space-y-2">
      <summary className="cursor-pointer">
        {offline
          ? "Offline"
          : pending
            ? "Saving…"
            : failed.length
              ? "Needs attention"
              : "Online"}{" "}
        · {queued} {queued === 1 ? "change" : "changes"} waiting ·{" "}
        {cached ? "Jobs page cached" : "Checking offline access"}
      </summary>
      {stamp && <p>Last refresh · {new Date(stamp.at).toLocaleString()}</p>}
      <button
        className="btn"
        disabled={
          !cached ||
          offline ||
          !!queued ||
          !!pending ||
          checking ||
          !!failed.length
        }
        onClick={prepare}
      >
        Prepare for offline work
      </button>
      {message && <p role="status">{message}</p>}
      <p>
        Open My jobs online before leaving. Keep this account signed in. Private
        photos sync separately when Plenum is open with a connection.
      </p>
      <p>
        Install on your phone using Share → Add to Home Screen on iPhone or
        Install app in the Android browser menu.
      </p>
      <button
        className="btn"
        disabled={!queued || !!pending}
        onClick={() => void flushOutbox()}
      >
        Retry sync
      </button>
    </details>
  );
}
