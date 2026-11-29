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

# 3. Reset demo data, then run a wave (screenshots go to the folder given)
node e2e/wave11-conflicts-private-admin.js /tmp/shots
```

Reset between runs: sign in as manager@plenum.demo and use "Reset demo data", or `POST /api/admin/reset`.

`live-empty-db.js` is for a database that has gone live (no demo data): it signs in as a real owner account and
opens every page to make sure nothing crashes on empty collections. Edit the email/password at the top first.
Never run any of these against production.
