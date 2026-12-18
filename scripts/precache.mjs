// Writes out/precache.json: every page (as its clean URL), its RSC payload, and the hashed build assets.
// The service worker caches these at install so the app opens with no connection.
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const OUT = "out";
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { walk(p); continue; }
    const rel = "/" + relative(OUT, p).split("\\").join("/");
    if (rel.startsWith("/_next/static/")) files.push(rel);
    else if (rel.endsWith(".html") && !rel.endsWith("/404.html") && rel !== "/404.html") files.push(rel === "/index.html" ? "/" : rel.slice(0, -5));
    else if (rel.endsWith(".txt") && !rel.includes("/_next/")) files.push(rel);
  }
};
walk(OUT);
files.push("/takeoff-calibration.pdf", "/favicon.ico", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/badge-96.png", "/icons/apple-touch-icon.png");
writeFileSync(join(OUT, "precache.json"), JSON.stringify({ version: Date.now(), files }));
console.log(`precache.json: ${files.length} files`);
