# End-to-end checks

Browser scripts (Playwright) that drive the real app against a local API, one per production wave.
They print one numbered line per check; read the output — a wrong value is a failure even if the script exits 0.

## Run locally

```bash
# 1. API with a local Postgres (demo data, demo logins with password plenum-demo)
cd ../plenum-api && npm run build
DATABASE_URL=postgres://plenum:plenum@localhost:5432/plenum PORT=4000 DEMO_PASSWORD=plenum-demo node dist/server.js

# 2. Frontend built against it
NEXT_PUBLIC_API_URL=http://localhost:4000 npm run build && npx serve@14.2.4 out -l 3000

# 3a. Everything, checked against e2e/expectations.json (resets data before each wave, loads archive rows where needed)
node e2e/run-all.mjs                  # or: node e2e/run-all.mjs wave15 wave16
# 3b. One wave by hand: reset demo data first, read the printed lines
node e2e/wave11-conflicts-private-admin.js /tmp/shots
```

`run-all.mjs` refuses to run if the build in `out/` points at production. In CI (plenum-api repo, workflow "E2E")
the same runner runs on every API push and nightly. When a change alters what a wave prints on purpose, run
`node e2e/run-all.mjs --update`, review the diff of `expectations.json`, and commit it with the change.

Reset between runs: sign in as manager@plenum.demo and use "Reset demo data", or `POST /api/admin/reset`.

`live-empty-db.js` is for a database that has gone live (no demo data): it signs in as a real owner account and
opens every page to make sure nothing crashes on empty collections. Edit the email/password at the top first.
Never run any of these against production.

## Large history (wave13-archive.js)

Generates 6,000 closed work orders 5 months – 4 years old (with paid invoices) on top of the demo data,
so sign-in can be checked to load only active records while history arrives on demand.

```bash
# the same SQL is in e2e/archive.sql (run-all.mjs loads it for wave13 and wave17)
psql postgres://plenum:plenum@localhost:5432/plenum <<'SQL'
INSERT INTO entities (kind, id, data, updated_at)
SELECT 'wo', 100000 + g,
  (SELECT data FROM entities WHERE kind='wo' AND id=42978) || jsonb_build_object(
    'id', 100000 + g, 'name', 'Archive-' || g || '-WO', 'closed', true,
    'createdAt', to_char(now() - ((g % 1500) + 150) * interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'customerRequest', CASE WHEN g = 4242 THEN 'Glycol leak at heat exchanger HX-7, needle valve weeping' ELSE 'Archived service call ' || g END,
    'buildingId', 101 + (g % 8), 'orgId', (SELECT (data->>'orgId')::int FROM entities WHERE kind='building' AND id = 101 + (g % 8)),
    'equipmentIds', CASE WHEN g % 10 = 0 THEN '[506]'::jsonb ELSE '[]'::jsonb END),
  now() - ((g % 1500) + 150) * interval '1 day'
FROM generate_series(1, 6000) g;
INSERT INTO entities (kind, id, data)
SELECT 'invoice', 200000 + g, jsonb_build_object('id', 200000 + g, 'woId', 100000 + g, 'date', to_char(now() - ((g % 1500) + 150) * interval '1 day', 'YYYY-MM-DD'),
  'status', 'Paid', 'progress', false, 'lines', '[{"kind":"Labour","description":"Service call","amount":420}]'::jsonb)
FROM generate_series(1, 6000) g;
SQL
```
"Reset demo data" removes them again.

## wave15-2fa.js

Two-step sign-in (setup, code login, replay guard, recovery codes), company 2FA policy, admin reset, session revocation
on password change, and the production Content-Security-Policy (read from `netlify.toml`, injected locally).
The test restores the policy and the coordinator password when it finishes. If it is interrupted, clean up with:

```bash
PGPASSWORD=plenum_app psql -h localhost -U plenum_app plenum_app -c "SET app.bypass='on'; UPDATE entities SET data = data - 'require2fa' WHERE kind='settings'; UPDATE users SET totp_enabled=false, totp_secret=NULL, recovery_codes=NULL;"
```

## wave16-pwa-push-calendar.js

Installability (manifest, icons, Chromium's own check), push notifications end to end and the calendar feed.
A fake push service on `localhost:9911` stands in for Google/Apple/Mozilla (the API accepts localhost endpoints only
outside production): the test verifies the VAPID signature and decrypts the RFC 8291 payload, then delivers a push
into the real service worker over CDP. Needs the full headless Chromium (`channel: 'chromium'`) with a persistent
profile; in a sandbox without access to Google's push service the in-browser "Turn on notifications" step reports
that the service can't be reached, which is the expected message.

## wave17-reports-monitoring.js

Server-side reports and error monitoring. Load the "Large history" rows first so the 4-year report has archive work to
scan (check 4 prints how many work orders it scanned and the server's compute time). Checks: numbers match the loaded
data, custom period, CSV export, tech blocked, browser errors grouped and scrubbed (emails, query strings), the
React #418 hydration notice ignored, resolve/reopen, company isolation, anonymous errors visible only to the platform
owner, and the per-IP flood limit.
