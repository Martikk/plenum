"use client";
import { useEffect, useState } from "react";
import {
  DownloadCloud,
  CloudOff,
  CloudCheck,
  RefreshCw,
  ChevronDown,
} from "lucide-react";
import { downloads, packJobs, fieldEvent } from "@/lib/field-files";
import { pendingPhotos } from "./offline-files";
import { deviceStorage } from "@/lib/idbstore";
import { PERSONAS, useStore } from "@/lib/store";
import {
  apiEnabled,
  waitingChanges,
  retryFailed,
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
export function FieldSync({ jobs }: { jobs: number[] }) {
  const { tenant, user, review } = useSync();
  const [include, includeFiles] = useState(false),
    [room, storage] = useState(""),
    [photos, setPhotos] = useState<number[]>([]),
    [saved, count] = useState(0),
    [protectedStore, protect] = useState(false);
  const email = user?.email,
    id = tenant?.id;
  useEffect(() => {
    if (!id || !email || !apiEnabled) return;
    let active = true;
    async function refresh() {
      try {
        const [files, queue, info, keep] = await Promise.all([
          downloads(),
          pendingPhotos(id!, email!),
          navigator.storage?.estimate?.(),
          navigator.storage?.persisted?.(),
        ]);
        if (active) {
          setPhotos(queue.map((d) => Number(JSON.parse(d.scope)[2])));
          count(files.length);
          if (info?.quota)
            storage(
              Math.floor(
                (info.quota - (info.usage ?? 0)) / 1048576,
              ).toLocaleString() + " MB available to this site",
            );
          protect(!!keep);
        }
      } catch {
        if (active)
          storage("Device storage unavailable. Reconnect before leaving.");
      }
    }
    void refresh();
    const events = [
      fieldEvent,
      "plenum-photo-change",
      "plenum-photo-sent",
      "focus",
    ];
    events.forEach((e) => window.addEventListener(e, refresh));
    return () => {
      active = false;
      events.forEach((e) => window.removeEventListener(e, refresh));
    };
  }, [email, id]);
  async function sync() {
    check(true);
    note("Checking connection…");
    try {
      if (queued) await flushOutbox();
      if (useSync.getState().failed.length) await retryFailed();
      if (!useSync.getState().queued) await pull(true);
      window.dispatchEvent(new Event("plenum-retry-photos"));
      const state = useSync.getState();
      note(
        state.offline
          ? "Still offline. Changes remain on this device."
          : state.review
            ? "Review conflicting edits above."
            : state.queued || state.failed.length
              ? "Some changes still need attention."
              : "Job records up to date.",
      );
    } catch (e) {
      note((e as Error).message);
    } finally {
      check(false);
    }
  }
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
      if (include) {
        const fresh = useStore.getState();
        const me = PERSONAS[fresh.persona]?.personId;
        if (!me)
          throw Error("Check the current technician before saving files.");
        const ids = fresh.workOrders
          .filter(
            (w) =>
              w.kind === "WO" &&
              !w.closed &&
              w.roles.some(
                (r) =>
                  r.personId === me &&
                  r.status !== "Declined" &&
                  (r.status === "Responding" ||
                    (r.start &&
                      new Date(r.start).toDateString() ===
                        new Date().toDateString())),
              ),
          )
          .map((w) => w.id);
        const { count, failed } = await packJobs(ids, note);
        note(
          "Jobs verified · " +
            count +
            " files saved" +
            (failed
              ? " · " +
                failed +
                " downloads failed. Check those jobs before leaving."
              : ""),
        );
      } else
        note(
          "Jobs verified on this device. Download any required files before leaving.",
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
  const changes = waitingChanges();
  const blocked = offline || !!failed.length || !!review;
  const Icon = offline
    ? CloudOff
    : pending || checking
      ? RefreshCw
      : CloudCheck;
  return (
    <details className="card group text-sm">
      <summary className="cursor-pointer flex items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <Icon
          size={21}
          style={{ color: blocked ? "var(--warn)" : "var(--ok)" }}
        />
        <div className="flex-1 min-w-0">
          <b>
            {offline
              ? "Offline"
              : review || failed.length
                ? "Sync needs attention"
                : pending
                  ? "Saving…"
                  : "Online"}
          </b>
          <span className="text-ink-2">
            {" "}
            · {queued} {queued === 1 ? "change" : "changes"} waiting
            {photos.length ? " · " + photos.length + " photos" : ""}
          </span>
          <div className="text-ink-2 text-xs mt-1">
            {cached ? "Jobs page cached" : "Checking offline access"}
            {stamp
              ? " · Updated " +
                new Date(stamp.at).toLocaleString("en-CA", {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })
              : ""}
          </div>
        </div>
        <ChevronDown size={18} className="group-open:rotate-180 text-ink-2" />
      </summary>
      <div className="border-t border-line p-4 space-y-3">
        <h3 className="font-semibold">Offline work</h3>
        <p className="text-ink-2">
          {new Set(jobs).size} jobs today · {saved} files on device
        </p>
        {jobs.length > 0 && (
          <label className="flex gap-2 items-center min-h-11">
            <input
              type="checkbox"
              className="size-5"
              checked={include}
              onChange={(e) => includeFiles(e.target.checked)}
            />
            Include today’s photos and PDFs for 24 hours
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            className="btn btn-primary"
            disabled={!cached || blocked || !!queued || !!pending || checking}
            onClick={prepare}
          >
            <DownloadCloud size={16} />
            Prepare for offline work
          </button>
          <button
            className="btn"
            disabled={!!pending || checking}
            onClick={sync}
          >
            <RefreshCw size={16} />
            Sync now
          </button>
        </div>
        {message && <p role="status">{message}</p>}
        {(queued > 0 || photos.length > 0) && (
          <div className="max-h-48 overflow-auto border-t border-line pt-2">
            <b>Waiting to sync</b>
            {changes.map((c, i) => (
              <p key={i} className="py-1">
                {c.kind === "work-orders" ? "Work order" : c.kind} #{c.id} ·{" "}
                {new Date(c.at).toLocaleTimeString()}
              </p>
            ))}
            {Array.from(new Set(photos)).map((job) => (
              <p key={job}>
                #{job} · {photos.filter((x) => x === job).length} private photos
              </p>
            ))}
          </div>
        )}
        <p className="text-ink-2 text-xs">
          {room}
          {protectedStore ? " · Persistent storage on" : ""}
        </p>
        {!protectedStore &&
          typeof navigator !== "undefined" &&
          navigator.storage?.persist && (
            <button
              className="btn"
              onClick={async () => {
                const ok = await navigator.storage.persist().catch(() => false);
                protect(ok);
                note(
                  ok
                    ? "Persistent storage enabled."
                    : "The browser did not grant persistent storage. Sync regularly.",
                );
              }}
            >
              Request persistent storage
            </button>
          )}
        <p className="text-ink-2 text-xs">
          Use a trusted device. Stay signed in and reopen Drevark to finish
          uploads after reconnecting. Saved files expire after 24 hours.
        </p>
        <a
          href="#field-install"
          className="inline-flex items-center min-h-11 text-primary"
        >
          Install on iPhone, iPad or Android ↓
        </a>
      </div>
    </details>
  );
}
