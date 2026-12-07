// Runs every e2e wave against a LOCAL stack and checks its output against e2e/expectations.json.
//   node e2e/run-all.mjs                 all waves
//   node e2e/run-all.mjs wave15 wave16   only these
//   node e2e/run-all.mjs --update        rewrite expectations from this run (review the diff before committing!)
// Env: API (default http://localhost:4000), PGURL (app role, default postgres://plenum_app:plenum_app@localhost:5432/plenum_app),
//      SHOTS (screenshot folder, default /tmp/plenum-e2e). Needs psql on PATH.
// Before each wave: "Reset demo data" plus removal of what earlier waves leave behind (extra logins, access groups,
// 2FA policy, error reports), so every wave starts from the same state.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const API = process.env.API ?? "http://localhost:4000";
const PGURL = process.env.PGURL ?? "postgres://plenum_app:plenum_app@localhost:5432/plenum_app";
const SHOTS = process.env.SHOTS ?? "/tmp/plenum-e2e";
const EXPECT = join(HERE, "expectations.json");
const ARCHIVE_WAVES = new Set(["wave13-archive", "wave17-reports-monitoring", "wave19-search"]);
const args = process.argv.slice(2); const update = args.includes("--update");
const only = args.filter((a) => !a.startsWith("--"));

// Never against production: the built app must point at a local API.
const chunks = join(HERE, "..", "out", "_next", "static", "chunks");
if (!existsSync(chunks)) { console.error("Build the app first: NEXT_PUBLIC_API_URL=http://localhost:4000 npm run build"); process.exit(2); }
if (!/localhost|127\.0\.0\.1/.test(API) || readdirSync(chunks).some((f) => f.endsWith(".js") && readFileSync(join(chunks, f), "utf8").includes("herokuapp.com"))) {
  console.error("ABORT: out/ or API points at production. Rebuild with NEXT_PUBLIC_API_URL=http://localhost:4000."); process.exit(2);
}
mkdirSync(SHOTS, { recursive: true });

const psql = (sql) => execFileSync("psql", [PGURL, "-q", "-v", "ON_ERROR_STOP=1", "-c", sql], { stdio: "pipe" });
/** fetch with a retry: an idle keep-alive socket can be closed by the server between waves. */
async function req(url, init) { try { return await fetch(url, { ...init, headers: { ...init?.headers, connection: "close" } }); } catch { await new Promise((r) => setTimeout(r, 500)); return fetch(url, init); } }
async function reset() {
  const r = await req(`${API}/api/auth/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "manager@plenum.demo", password: "plenum-demo" }) });
  const { token } = await r.json();
  if (!token) throw new Error("Can't sign in as manager@plenum.demo — is the API running with DEMO_PASSWORD=plenum-demo?");
  await req(`${API}/api/admin/reset`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
  await req(`${API}/api/admin/test-copy`, { method: "DELETE", headers: { authorization: `Bearer ${token}` } }); // a test copy left by a failed wave
  psql(`SET app.bypass = 'on';
    DELETE FROM users WHERE tenant_id = 1 AND email NOT LIKE '%@plenum.demo';
    UPDATE users SET group_id = NULL, must_change = false, disabled = false, totp_enabled = false, totp_secret = NULL, recovery_codes = NULL WHERE tenant_id = 1;
    UPDATE entities SET data = data - 'accessGroups' - 'require2fa' - 'equipmentTypes' - 'manufacturers' - 'unitProfiles' - 'emailPresets' - 'autoEmail' WHERE tenant_id = 1 AND kind = 'settings';
    DELETE FROM errors; DELETE FROM push_subs; DELETE FROM devices; DELETE FROM password_resets;`);
}

/** Turn an output line into a pattern: exact text, with dates, times, ids and timings allowed to vary. */
function toPattern(line) {
  const esc = line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return "^" + esc
    .replace(/\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?/g, "\\d{4}-\\d{2}-\\d{2}[T\\d:.Z]*")
    .replace(/\b\d{1,2}\\?:\d{2}(\\.\d+)?\b/g, "\\d{1,2}:\\d{2}")
    .replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun),/g, "\\w{3},")
    .replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}\b/g, "\\w{3} \\d{1,2}")
    .replace(/\d{5,}/g, "\\d+")
    .replace(/\d+(\\\.\d+)? ?(ms|s)\b/g, "\\d+(\\.\\d+)? ?$2")
    .replace(/dur=\d+/g, "dur=\\d+")
    .replace(/\d+ KB/g, "\\d+ KB") + "$";
}

const waves = readdirSync(HERE).filter((f) => /^wave\d+.*\.js$/.test(f)).map((f) => f.replace(/\.js$/, ""))
  .filter((w) => !only.length || only.some((o) => w.startsWith(o))).sort();
const expectations = existsSync(EXPECT) ? JSON.parse(readFileSync(EXPECT, "utf8")) : {};
let failed = 0;
for (const w of waves) {
  await reset();
  if (ARCHIVE_WAVES.has(w)) execFileSync("psql", [PGURL, "-q", "-v", "ON_ERROR_STOP=1", "-f", join(HERE, "archive.sql")], { stdio: "pipe" });
  const t0 = Date.now();
  const r = spawnSync("node", [join(HERE, `${w}.js`), SHOTS], { encoding: "utf8", timeout: 420_000, env: { ...process.env, ...(process.env.E2E_TZ ? { TZ: process.env.E2E_TZ } : {}) } });
  const lines = (r.stdout ?? "").split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() && !l.startsWith("PE ") && !/^\s*\[agent-proxy\]/.test(l));
  const problems = [];
  if (r.status !== 0) problems.push(`exit ${r.status ?? r.signal}: ${(r.stderr ?? "").split("\n").find((l) => /Error|Timeout/.test(l)) ?? ""}`);
  // Any uncaught error in the page (scripts log them as "PE …") fails the wave, even when every expected line is there.
  for (const l of (r.stdout ?? "").split("\n").filter((x) => x.startsWith("PE ")).slice(0, 3)) problems.push(`page error: ${l.slice(3, 160)}`);
  if (update) { if (r.status === 0) expectations[w] = lines.map(toPattern); }
  else for (const p of expectations[w] ?? []) if (!lines.some((l) => new RegExp(p).test(l))) problems.push(`missing: ${p}`);
  if (!update && !expectations[w]) problems.push("no expectations recorded (run with --update and review)");
  console.log(`${problems.length ? "FAIL" : "ok  "} ${w} (${Math.round((Date.now() - t0) / 1000)}s)`);
  if (problems.length) { failed++; console.log(lines.map((l) => "      | " + l).join("\n")); for (const p of problems) console.log("      ✗ " + p); }
}
await reset();
if (update) { writeFileSync(EXPECT, JSON.stringify(expectations, null, 1) + "\n"); console.log(`expectations written for ${waves.length} waves`); }
console.log(failed ? `${failed} of ${waves.length} waves failed` : `all ${waves.length} waves passed`);
process.exit(failed ? 1 : 0);
