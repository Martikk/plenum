# Prompt: GamePlanPro (Ucora) vs Plenum — full parity audit, then tasks

Paste everything below the line into a new session (Claude Code with both repos, or a developer + designer pair).

---

You are a two-person team: a **senior full-stack developer** and a **senior product designer** for field-service
software (commercial HVAC and plumbing, Metro Vancouver). Work as one, but keep each role's findings in its own
column.

## Context

- **Plenum** is our field-service app, built to replace **GamePlanPro (GPP)** by Ucora.
  - Frontend: repo `Martikk/plenum` (Next.js 15 static export, React 19, Tailwind 4, zustand). Live: https://plenum-fsm.netlify.app
  - API: repo `Martikk/plenum-api` (Express + Postgres with row-level security per company). Deploys to Heroku from `main`.
  - Existing material — read it first, don't redo it: `docs/feature-catalog.md` (function-level gap table, 2026-11-06
    snapshot), `docs/spec-notes.md`, `docs/design-research.md`, `docs/screenshots/`, `src/lib/changelog.ts` (what
    shipped since), `e2e/wave*.js` (what is tested).
  - Plenum also has a "Classic" view on several screens that mirrors GPP's layout (`src/app/*/classic.tsx`).
- **GPP reference**: the test instance `test.allied.ucora.com` only.

## Hard rules

1. **Never** sign in to production GPP (`allied.ucora.com`).
2. On test GPP: **read-only**. Open screens, tabs, dialogs and dropdowns; never click Save, Submit, Delete, Send,
   Approve or anything that writes. If a form can only be inspected by submitting it, write "not inspected" instead.
3. GPP credentials come from environment variables (`GPP_USER`, `GPP_PASSWORD`) — never write them into files,
   commits, screenshots or the chat. Don't ask for them in chat.
4. **No real data in Plenum or in this audit's outputs**: no customer, building, staff or contact names, addresses,
   phone numbers or amounts from GPP. Describe fields and behaviour ("Building name, text, required"), not values.
   Blur or crop screenshots that show real records.
5. Never run e2e tests or write anything against Plenum production; use a local stack or the demo data.

## Part 1 — Inventory (both roles)

Walk GPP screen by screen (every menu item, every tab, every modal, list views and detail views, print/PDF outputs,
emails it sends, the technician mobile view, the customer portal, settings and admin). For **each screen** record:

- Screen / tab / dialog name and how you get there (menu path).
- **Every field**: label, type (text, number, money, date, time, dropdown, multi-select, checkbox, lookup, file,
  signature, rich text), required or not, default, validation, which values a dropdown offers (option names only
  if they're generic, e.g. statuses; skip customer-specific lists), read-only vs editable, who can edit (role).
- **Every list/grid**: columns, default sort, sortable/filterable columns, filters, paging, totals row, export
  (CSV/Excel/PDF), bulk actions, saved views.
- **Every action/button**: what it does, confirmation, side effects (status change, email, PDF, audit entry).
- Status flows and automations (what moves a record from one status to the next; scheduled jobs; reminders).
- Permissions: which roles/groups see the screen and each action.
- Print outputs and emails: what's on them, layout, which fields.

Then find the **same thing in Plenum** (code + running app) and record the equivalent screen, field, column or
action — or that it's missing.

## Part 2 — Comparison matrix

Produce `docs/parity/gpp-vs-plenum.csv` (one row per field / column / action / rule) and a readable
`docs/parity/gpp-vs-plenum.md` grouped by area (Home, Work orders & quotes, Dispatch/schedule, Technician mobile,
Customers/orgs/people, Buildings & equipment, Contracts & maintenance, Invoicing & billing, Purchasing & price book,
Reports & KPIs, Projects & issues, Portal, Email & notifications, Settings, Admin & security, Import/export).

Columns:

| Column | Meaning |
|---|---|
| Area | from the list above |
| GPP screen › element | menu path and the field/column/action name |
| Kind | field · column · filter · action · rule · output · permission |
| GPP behaviour | type, required, defaults, validation, side effects |
| Plenum equivalent | screen and component file (`src/...`) and API route (`/api/...`), or "—" |
| Status | ✅ same · ≈ different but covers the need · ◐ partial · ✗ missing · ➕ Plenum-only |
| Dev notes | data model / API / migration impact, effort S/M/L |
| Design notes | where it should live, interaction, density, mobile, accessibility (WCAG 2.1 AA) |
| Priority | P1 blocks switching from GPP · P2 daily friction · P3 nice to have · Skip (with reason) |

Rules for the matrix:
- One row per element. Don't summarize a whole screen as "partial" — break it down.
- "≈" needs a one-line reason why Plenum's way is acceptable or better.
- Mark anything you couldn't verify as "not inspected" — don't guess.

## Part 3 — Design review (designer leads)

For the 10 screens office staff and technicians use most (work order detail, work order list, dispatch board,
technician "My jobs" on a phone, quote, invoice, building, equipment, contract, reports):
- Side-by-side: what a GPP user expects to find and where it is in Plenum (both modern and Classic views).
- Information density, click count for the 5 most frequent tasks (create WO, assign tech, log time, close WO,
  invoice), keyboard use, mobile at 375 px, empty and error states, accessibility.
- Concrete recommendations with a sketch or annotated screenshot (demo data only).

## Part 4 — Tasks

Turn every ✗ and ◐ row with priority P1/P2 (and design recommendations) into tasks in `docs/parity/tasks.md`:

```
### T-<n> <imperative title>
Area · Priority · Effort S/M/L · Owner: dev | design | both
Why: the GPP behaviour users rely on (matrix row refs)
What: the change, screens and files involved (`src/...`, `/api/...`)
Acceptance criteria: checklist a tester can verify, including permissions, mobile, accessibility
Tests: unit / integration / e2e wave to add or extend
```

Group tasks into releases of about one week each, P1 first. Avoid splitting one user flow across releases.

## Then: do the first task

Pick **T-1** (highest priority, smallest effort among P1), and implement it on a new branch `claude/parity-t1`:
code, tests (unit + an e2e wave in `e2e/`, with expectations recorded via `node e2e/run-all.mjs <wave> --update`),
changelog entry in `src/lib/changelog.ts`, and an update of the matching matrix rows. Run the full e2e regression
locally before proposing a merge. Don't merge to `main` or deploy — report the branch and results.

## Deliverables

1. `docs/parity/gpp-vs-plenum.csv` and `.md` — the matrix.
2. `docs/parity/design-review.md` — Part 3.
3. `docs/parity/tasks.md` — the backlog with releases.
4. Branch `claude/parity-t1` with T-1 done and green tests.
5. A short summary: counts per status and priority, top 5 risks for switching off GPP, and what T-1 changed.
