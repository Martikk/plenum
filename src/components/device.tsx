"use client";
/** This phone/computer: install as an app, push notifications, and the personal calendar feed. */
import { useEffect, useState } from "react";
import { Bell, CalendarDays, Copy, Download, RefreshCw, Smartphone } from "lucide-react";
import { apiEnabled, device } from "@/lib/api";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let installEvent: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e as InstallEvent; listeners.forEach((f) => f()); });
  window.addEventListener("appinstalled", () => { installEvent = null; listeners.forEach((f) => f()); });
}
const standalone = () => typeof window !== "undefined" && (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
const isIos = () => typeof navigator !== "undefined" && /iPhone|iPad|iPod/.test(navigator.userAgent);
const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const keyBytes = (b64u: string) => { const s = atob(b64u.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64u.length % 4)) % 4)); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };

async function subscribeThisDevice() {
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await device.pushKey();
  // The browser registers with its vendor's push service (Google, Apple, Mozilla); don't spin forever if that's unreachable.
  const timeout = new Promise<never>((_, no) => setTimeout(() => no(new Error("Couldn't reach the browser's notification service. Check the connection and try again.")), 20_000));
  const sub = (await reg.pushManager.getSubscription()) ?? await Promise.race([reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }), timeout]);
  await device.subscribe(sub.toJSON());
}

/** Mounted once in the shell: the browser can rotate a subscription; register the new one. */
export function usePushKeepAlive() {
  useEffect(() => {
    if (!apiEnabled || !pushSupported()) return;
    const onMsg = (e: MessageEvent) => { if (e.data?.type === "push-resubscribe" && Notification.permission === "granted") subscribeThisDevice().catch(() => {}); };
    navigator.serviceWorker.addEventListener("message", onMsg);
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, []);
}

export function DeviceCard() {
  const [, bump] = useState(0);
  const [push, setPush] = useState<"unsupported" | "denied" | "off" | "on" | "ios-install">("off");
  const [cal, setCal] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  useEffect(() => {
    const f = () => bump((n) => n + 1); listeners.add(f);
    (async () => {
      if (!pushSupported()) { setPush(isIos() && !standalone() ? "ios-install" : "unsupported"); return; }
      if (Notification.permission === "denied") { setPush("denied"); return; }
      const reg = await navigator.serviceWorker.getRegistration();
      setPush(Notification.permission === "granted" && (await reg?.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => {});
    device.calendar().then((r) => setCal(r.url)).catch(() => {});
    return () => { listeners.delete(f); };
  }, []);
  if (!apiEnabled) return null;
  const say = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 4000); };
  const turnOn = async () => {
    setBusy(true);
    try {
      const p = await Notification.requestPermission();
      if (p !== "granted") { setPush(p === "denied" ? "denied" : "off"); if (p !== "denied") say("Notifications weren't allowed. Tap Turn on again and choose Allow when the browser asks."); return; }
      await subscribeThisDevice(); setPush("on"); await device.testPush(); say("Done — a test notification is on its way.");
    } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  const turnOff = async () => {
    setBusy(true);
    try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) { await device.unsubscribe(sub.endpoint); await sub.unsubscribe(); } setPush("off"); }
    catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  const install = async () => { if (!installEvent) return; await installEvent.prompt(); await installEvent.userChoice; installEvent = null; bump((n) => n + 1); };
  const webcal = cal?.replace(/^https?:/, "webcal:");
  return (
    <section className="card p-5 space-y-5" aria-labelledby="device-h">
      <h2 id="device-h" className="font-semibold inline-flex items-center gap-1.5"><Smartphone size={16} />This device</h2>

      <div>
        <h3 className="text-[13.5px] font-medium mb-1 inline-flex items-center gap-1.5"><Download size={14} />App</h3>
        {standalone() ? <p className="text-[13px]" style={{ color: "var(--ok)" }}>Running as an installed app.</p>
          : installEvent ? <div className="flex flex-wrap items-center gap-2"><button className="btn btn-primary" onClick={install}>Install Drevark</button><span className="text-[12.5px] text-ink-3">Opens full-screen from your home screen or dock, works offline.</span></div>
          : isIos() ? <p className="text-[13px] text-ink-2">In Safari tap <b>Share</b> → <b>Add to Home Screen</b>. Notifications on iPhone need the app added this way.</p>
          : <p className="text-[13px] text-ink-2">Use your browser&apos;s menu → <b>Install app</b> (Chrome, Edge) or <b>Add to Home Screen</b> (Android).</p>}
      </div>

      <div>
        <h3 className="text-[13.5px] font-medium mb-1 inline-flex items-center gap-1.5"><Bell size={14} />Notifications</h3>
        <p className="text-[12.5px] text-ink-3 mb-2">New assignments, moved visits, requests to confirm, alert notes on your jobs; for the office also new portal requests and quote decisions.</p>
        {push === "on" ? <div className="flex flex-wrap items-center gap-2"><span className="font-medium" style={{ color: "var(--ok)" }}>On for this device</span><button className="btn btn-sm" disabled={busy} onClick={() => device.testPush().then(() => say("Test sent."))}>Send test</button><button className="btn btn-sm" disabled={busy} onClick={turnOff}>Turn off</button></div>
          : push === "off" ? <button className="btn btn-primary" disabled={busy} onClick={turnOn}>Turn on notifications</button>
          : push === "denied" ? <p className="text-[13px]" style={{ color: "var(--warn)" }}>Blocked in this browser. Allow notifications for this site in the browser&apos;s site settings, then reload.</p>
          : push === "ios-install" ? <p className="text-[13px] text-ink-2">Add Drevark to your Home Screen first (above), open it from there, then turn notifications on.</p>
          : <p className="text-[13px] text-ink-3">This browser doesn&apos;t support notifications.</p>}
      </div>

      {cal && (
        <div>
          <h3 className="text-[13.5px] font-medium mb-1 inline-flex items-center gap-1.5"><CalendarDays size={14} />My visits in my calendar</h3>
          <p className="text-[12.5px] text-ink-3 mb-2">Your scheduled visits appear in Google Calendar, Outlook or Apple Calendar and update by themselves (the calendar app checks every few hours). One-way: changes are made in Drevark. Anyone with this link can see your visits — don&apos;t share it.</p>
          <div className="flex flex-wrap gap-2 items-center">
            <input readOnly className="field !w-full sm:!w-[420px] font-mono text-[12px]" value={cal} aria-label="Calendar link" onFocus={(e) => e.currentTarget.select()} />
            <button className="btn btn-sm" onClick={() => navigator.clipboard?.writeText(cal).then(() => say("Link copied."))}><Copy size={13} />Copy</button>
          </div>
          <div className="flex flex-wrap gap-2 mt-2">
            <a className="btn btn-sm" target="_blank" rel="noreferrer" href={`https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal!)}`}>Add to Google Calendar</a>
            <a className="btn btn-sm" target="_blank" rel="noreferrer" href={`https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(cal)}&name=Drevark`}>Add to Outlook</a>
            <a className="btn btn-sm" href={webcal}>Apple Calendar</a>
            <button className="btn btn-sm" onClick={() => { if (confirm("Make a new link? The old one stops working, and you'll need to add the new one to your calendar again.")) device.newCalendar().then((r) => { setCal(r.url); say("New link made."); }); }}><RefreshCw size={13} />New link</button>
          </div>
        </div>
      )}
      {msg && <p className="text-[13px]" role="status">{msg}</p>}
    </section>
  );
}
