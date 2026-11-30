/** Sends browser errors to the Plenum API (own monitoring, nothing to third parties). */
import { API_URL, apiEnabled, getToken } from "./api";

const IGNORE = [
  /Minified React error #(418|423|425)/, // hydration notice caused by the host injecting a comment into <head>
  /ResizeObserver loop/,
  /^(TypeError: )?(Failed to fetch|Load failed|NetworkError when attempting to fetch resource)/, // offline: handled by the outbox
  /^Script error\.?$/,                     // cross-origin script with no details
  /AbortError/,
];
const sent = new Set<string>(); let budget = 10;

export function reportError(message: string, stack?: string | null) {
  if (!apiEnabled || typeof window === "undefined" || !message) return;
  if (IGNORE.some((r) => r.test(message)) || /(chrome|moz|safari)-extension:\/\//.test(stack ?? "")) return;
  const key = message.slice(0, 200);
  if (sent.has(key) || budget <= 0) return;
  sent.add(key); budget--;
  const token = getToken();
  fetch(`${API_URL}/api/errors`, {
    method: "POST", keepalive: true,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ message: message.slice(0, 500), stack: stack?.slice(0, 4000), url: location.pathname + location.search, release: process.env.NEXT_PUBLIC_BUILD }),
  }).catch(() => {});
}

let installed = false;
export function installErrorReporting() {
  if (installed || typeof window === "undefined") return; installed = true;
  window.addEventListener("error", (e) => { const err = e.error as Error | undefined; reportError(err?.message ? `${err.name}: ${err.message}` : e.message, err?.stack); });
  window.addEventListener("unhandledrejection", (e) => { const r = e.reason as Error | string; reportError(typeof r === "string" ? r : `${r?.name ?? "Error"}: ${r?.message ?? String(r)}`, typeof r === "string" ? null : r?.stack); });
}
