# GPP parity backlog

Built from `gpp-vs-plenum.csv` (row IDs `M-nnn`) and `design-review.md` (`D-n` = recommendation n in its section 4). Every ✗/◐ row at P1 or P2 is covered
by a task below. Releases are about one week of work each, P1 first; a user flow is never split across releases.

Effort: S ≤ 1 day · M 2–4 days · L ≥ 1 week. Owner: dev · design · both.

Standard for every task (not repeated below):
- Server checks the same permission the UI hides behind; a UI-hidden action returns 403 from the API for roles without it.
- Works at 375 px (no horizontal scroll, touch targets ≥ 44 px), keyboard-reachable, axe clean (WCAG 2.1 AA).
- Changelog entry in `src/lib/changelog.ts`; matrix rows updated to ✅/≈ with the commit.
- Demo data stays fictional.

## Release plan

| Release | Theme | Tasks | Priority mix |
|---|---|---|---|
| R1 | Quick P1 wins | T-1 ✔, T-2 ✔, T-3 ✔, T-4 ✔, T-5 ✔, T-6 ✔, T-7 ✔, T-44 ✔, T-47 ✔ (branch `claude/parity-r1`) | P1 |
| R2 | Lone-worker safety and equipment on jobs | T-8 ✔, T-9 ✔, T-10 ✔ (branch `claude/parity-r2`) | P1 |
| R3 | Usability blockers from the design review | T-45 ✔, T-46 ✔, T-48 ✔ (branch `claude/parity-r3`) | P1 |
| R4 | Contract parties and billing routing | T-11 ✔, T-12 ✔, T-13 ✔, T-14 ✔ (branch `claude/parity-r4`) | P1 + P2 |
| R5 | Accounting exports (QuickBooks, payroll) | T-15 ✔, T-16 ✔, T-17 ◐, T-18 ✔ (branch `claude/parity-r5`) | P1 |
| R6 | Sign-in, roles, business units | T-19 ✔, T-20 ✔, T-21 ✔, T-22 ✔ (branch `claude/parity-r6`) | P1 + P2 |
| R7 | Email and documents | T-23 ✔, T-24 ✔, T-25 ✔ (branch `claude/parity-r7`) | P1 + P2 |
| R8 | Invoice and quote detail, milestones, reports | T-26 ✔, T-27 ✔, T-49 ✔ (branch `claude/parity-r8`) | P2 |
| R9 | Work order editing and materials | T-28 ✔, T-29 ✔, T-30 ✔, T-50 ✔ (branch `claude/parity-r9`) | P2 |
| R10 | Technician phone and home screen | T-31 ✔, T-32 ✔, T-33 ✔, T-51 ✔ (branch `claude/parity-r10`) | P2 |
| R11 | Customer, building and equipment records | T-34 ✔, T-35 ✔, T-36 ✔, T-37 ✔, T-38 ✔, T-39 ✔, T-40 ✔, T-41 ✔, T-42 ✔ (branch `claude/parity-r11`) | P2 |
| R12 | Design polish | T-43 ✔ (branch `claude/parity-r12`) | P3 |
| R13 | Remaining P1/P2 gaps that need no business input | T-52 ✔, T-53 ✔, T-54 ✔, T-55 ✔, T-56 ✔, T-57 ✔ (branch `claude/parity-r13`) | P1 + P2 |
| R19 | Search registers, invoice detail, WO history, shortcuts | T-58 (branch `claude/parity-r19`, API `claude/parity-r19`) | P3 |

Cut-over gate: R1–R7 done = every P1 row closed. GPP can then run read-only in parallel while R7+ ship.

---

## R1 — Quick P1 wins

### T-1 Make "Approve & email" send the invoice, and add cancel / mark sent  ✔ done on `claude/parity-t1`
Invoicing & billing · P1 · Effort S · Owner: both
Why: GPP approves and uploads/sends in one step; Plenum's "Approve & email" only changed status, so customers never got
the invoice (matrix invoice approve/send/cancel rows, now ✅).
What: `src/app/invoices/page.tsx`, `src/components/email.tsx` (`InvoiceEmail`, `Composer` `initial`/`onSent`).
Approve & email → status Approved → email composer prefilled with the invoice → status Sent only when the mail service
reports sent. "Approve only", "Email to customer", "Mark as sent (sent another way)", "Cancel invoice" with confirm.
Approved invoices stay in the review queue until sent.
Acceptance criteria:
- [x] Approve & email opens the composer with the invoice attached as the document kind; on send the invoice is Sent.
- [x] A failed send leaves it Approved with an error shown.
- [x] Approved invoices show "not sent to the customer yet" and stay in the queue.
- [x] Cancel asks for confirmation; only Draft/Review/Changes/PO Requested/Approved can be cancelled.
- [x] Dispatcher (no `invoices.approve`) sees no approve buttons and the API returns 403.
Tests: e2e `wave41-invoice-approve-send.js` (9 steps); full regression 38/38 waves green.

### T-2 Add a "New building" form
Buildings & equipment · P1 · Effort S · Owner: both
Why: M-384, M-103 — a new customer site can only be created by CSV import (admin only), so office staff can't book the
first job at a new building.
What: "New building" button on `src/app/buildings/page.tsx` and in Classic (`classic.tsx`), plus "+ new building" in
the new-WO building picker. Fields: name (required), org (required), street, city, access notes, keys, zone. Calls
`saveRecord('building')` → `PUT /api/records/building/:id` (already creates; needs `office.records`).
Acceptance criteria:
- [ ] Office user creates a building from the list and from the new-WO form; it is selected in the WO afterwards.
- [ ] Name and org required, inline errors announced to screen readers.
- [ ] Technician and customer roles don't see the button; API returns 403 for them.
Tests: e2e wave (create from list, create inline from new WO, tech 403).

### T-3 Let office staff add and remove buildings on an existing contract
Contracts & maintenance · P1 · Effort S · Owner: dev
Why: M-427 — buildings are only chosen at contract creation; re-importing the CSV resets rates and roles.
What: editable Buildings tab in `src/components/contract-tools.tsx` / Classic contract card; `PUT /api/contracts/:id`
(already validates ≥ 1 building in `rules.ts checkContract`).
Acceptance criteria:
- [ ] Add (building lookup limited to the contract's org and its children) and remove; last building can't be removed.
- [ ] Existing WOs keep their contract; rates and roles unchanged.
- [ ] Needs `contracts.edit`; others read-only, API 403.
Tests: unit for `checkContract`; e2e step in the contract wave.

### T-4 Let the office set a lump-sum quote price
Work orders & quotes · P1 · Effort S · Owner: both
Why: M-170 — GPP's Sell Override; `quotedSellOverride` is already used by print and email but nothing sets it.
What: "Quoted price (override)" field on the quote pricing panel and Classic Fees tab; shows calculated vs override and
the margin at the override price. Locked once the quote is Approved.
Acceptance criteria:
- [ ] Setting it changes the quote PDF, email and portal totals; clearing it returns to calculated.
- [ ] Margin warning uses the override price.
- [ ] Needs `quotes.send`; API rejects for other roles and after approval.
Tests: unit (quote total with override); e2e step in a quote wave.

### T-5 Extend the schedule board to 24 hours
Dispatch/schedule · P1 · Effort S · Owner: both
Why: M-200 — `START_H`/`END_H` in `src/app/dispatch/page.tsx` stop at 06:00–20:00, so night call-outs can't be scheduled.
What: 0–24 axis, default scroll to 06:00, compact off-hours band; drag/drop and resize work across the full day.
Acceptance criteria:
- [ ] A 22:00–01:00 call-out can be placed and is shown on both days.
- [ ] Default view still opens at 06:00; keyboard move works outside business hours.
Tests: e2e step in the dispatch wave.

### T-6 Add GPP's missing service types
Contracts & maintenance · P1 · Effort S · Owner: dev
Why: M-399 — only 6 of 11 service types exist; the contract importer rejects the rest, blocking migration.
What: extend the list in settings/types, importer mapping, filters and reports.
Acceptance criteria:
- [ ] Importing a contract with each of GPP's 11 service types succeeds.
- [ ] Settings shows them; reports group by them.
Tests: unit on the importer; integration import test.

### T-7 Show the quote's own expiry instead of "Valid 30 days"
Portal · P2 (bug) · Effort S · Owner: dev
Why: M-612 — `src/app/portal/page.tsx:70` and `src/app/print/page.tsx:159` hard-code "Valid 30 days." while the server
expires quotes by `validUntil` (`portal.ts isExpired`).
What: render "Valid until <date>" from `validUntil` (fallback `settings.quoteValidDays`).
Acceptance criteria:
- [ ] Portal and printed quote show the same date the server uses to expire it.
Tests: e2e step (quote with a 14-day validity shows that date in portal and print).

### T-44 Build the invoice from labour and materials from the WO header button
Invoicing & billing · P1 · Effort S · Owner: dev
Why: D-1 — header "Create invoice" makes a blank $0 Final draft (`store.createInvoice`) and repeated clicks make more.
What: header button uses the Final invoice logic (or the Progress / Final / Blank chooser) and opens the review panel;
when a draft exists it reads "Open invoice <n>".
Acceptance criteria:
- [ ] One click gives a draft with the WO's time and materials; a second click opens the same draft.
Tests: e2e step in wave41.

### T-47 Add a "Skip to content" link
Cross-area · P1 · Effort S · Owner: dev
Why: D-5 — main content is Tab stop ~34 on every screen.
Acceptance criteria:
- [ ] First Tab shows the link; Enter moves focus to `<main>`; axe clean.
Tests: e2e keyboard step on 3 screens.

## R2 — Lone-worker safety and equipment on jobs

### T-8 Send day-done, still-responding and check-in alerts from the server  ✔ done on `claude/parity-r2`
Dispatch/schedule · Email & notifications · P1 · Effort M · Owner: dev
Why: M-216, M-636, M-215, M-241, M-138, M-628, D-3 — alerts exist only in an open office browser (`src/components/wave8.tsx`);
WorkSafeBC working-alone check-ins need them evenings and weekends. Day Done isn't blocked while a role is Responding.
What: job in `plenum-api/src/automail.ts` (every 15 min): Responding > N h with no activity, day not closed by X,
"not safe" day-done → push + email to tech and an escalation list (Settings). Block Day Done while the tech has a role in
Responding. Generic role alert (`remindIfNotStatus`: status, by, to[]) with UI on the WO role.
Acceptance criteria:
- [x] With no browser open, a stale Responding role produces one alert per interval to tech and escalation list.
- [x] Day Done is refused (UI and API) while Responding, with the job named.
- [x] "I'm off site and safe" starts unticked and is required; closing a day with 0 h logged asks for confirmation (D-3).
- [x] Role alert fires once when the status isn't reached by the time set.
- [x] Escalation list editable with `settings.edit` only.
Tests: integration (job with fake clock, mailer mock); unit for rules; e2e wave for Day Done block and role alert UI.

### T-9 Let techs and office add equipment to a work order after it's created  ✔ done on `claude/parity-r2`
Work orders & quotes · P1 · Effort S–M · Owner: both
Why: M-143, M-176 — `equipmentIds` is fixed at creation; techs find untagged units on site.
What: "Add unit" on the WO Equipment section (modern + Classic + `/my` job): pick from the building's units or create a
new one inline (type, make, model, serial, tag); remove a unit that has no time/material lines.
Acceptance criteria:
- [x] Tech adds an existing unit and creates a new one from the phone; both appear on the building.
- [x] Removing a unit with lines is refused with the reason.
- [x] Works offline-queued like other tech edits.
Tests: unit (rules), e2e wave on 375 px.

### T-10 Make maintenance profiles hold equipment, techs, PO and instructions  ✔ done on `claude/parity-r2`
Contracts & maintenance · P1 · Effort M · Owner: both
Why: M-448, M-442, M-444, M-445 — a profile made in the UI generates PM work orders with no units, one tech, no PO, so
"Filters to order" misses them.
What: `src/components/maint-extra.tsx` `ProfileEditor`: units grid (include, group, order, filters, belts), primary /
apprentice / additional techs with hours, PO (fallback to contract PO default), instructions and filter-order
instructions; `generatePM` in `src/lib/store.ts` copies them; importer gains a profile kind.
Acceptance criteria:
- [x] Generated PM WOs carry the profile's units, all techs, PO and instructions.
- [x] Filters to order includes those units.
Tests: unit on `generatePM`; e2e in the maintenance wave.

## R3 — Usability blockers from the design review

### T-45 Add a building page to the modern layout  ✔ done on `claude/parity-r3`
Buildings & equipment · P1 · Effort M · Owner: both
Why: D-2 — GPP's most-used card; in Modern names aren't links and `?id=` falls back to the list.
What: `/buildings?id=` with access and keys, people, equipment, contracts, open quotes, WOs, invoices, history and files
(T-36), print/email report (T-37 later). Building names link here from every card, WO site panel, equipment and invoice.
Acceptance criteria:
- [x] Every building name in the app opens the page; back returns to the list position.
- [x] Usable at 375 px without sideways scroll.
Tests: e2e wave.

### T-46 Make every list and card fit a 375 px phone  ✔ done on `claude/parity-r3`
Cross-area · P1 · Effort M · Owner: both
Why: D-4 — sideways scroll on Buildings (760 px), Reports, Contracts, Equipment card and Quote; WO list hides Status.
What: below 640 px render list rows as stacked label/value cards with an Open action; wrap chip rows; tables max 100%.
Acceptance criteria:
- [x] Scripted check: `scrollWidth <= 375` on every route for office and tech roles.
Tests: e2e wave looping all routes at 375 px.

### T-48 Keep unsaved edits and offer Retry when a save fails  ✔ done on `claude/parity-r3`
Cross-area · P1 · Effort M · Owner: both
Why: D-6 — failed saves roll back silently and the footer still says "Synced".
What: keep the field value marked unsaved; toast "Couldn't save #n — reason. Retry / Copy text"; footer "1 change not saved".
Acceptance criteria:
- [x] With the API returning 500, the typed text stays and Retry succeeds once the API is back.
Tests: e2e with routed failure.

## R4 — Contract parties and billing routing

### T-11 Edit contract contact roles with their type  ✔ done on `claude/parity-r4`
Contracts & maintenance · Customers · P1 · Effort M · Owner: both
Why: M-426, M-312 — roles grid is read-only; every default person becomes "Property Contact" on new WOs and is also added
to PM WOs (GPP excludes), so invoice and quote contacts are wrong.
What: model `{personId, roleType, status, addToNewWOs}` replacing `defaultRolePersonIds` (migration keeps existing as
Property Contact); editor on the contract card; WO creation and PM generation honour type and flag; email recipients
pick Invoice/Quote Contact.
Acceptance criteria:
- [x] Invoice Contact is preselected in the invoice email; Quote Contact in the quote email.
- [x] PM WOs don't receive contacts unless flagged.
- [x] CSV import keeps roles instead of resetting them.
Tests: integration (migration), unit, e2e step.

### T-12 Add a care-of organisation to contracts, work orders and invoices  ✔ done on `claude/parity-r4`
Contracts · Invoicing · P1 · Effort M · Owner: both
Why: M-398, M-122, M-487, M-471 — "Strata Plan X c/o management company" invoices can't be produced.
What: `coOrgId` on contract, copied to WO and invoice; printed in the invoice parties block; used as QuickBooks customer
when set; invoice register filter.
Acceptance criteria:
- [x] Invoice print shows "Org c/o CoOrg" and the c/o address.
- [x] Changing it on the WO before invoicing updates the draft invoice.
Tests: unit (print data), e2e step.

### T-13 Add a pre-authorized amount per work order  ✔ done on `claude/parity-r4`
Contracts & maintenance · P1 · Effort M · Owner: both
Why: M-421 — techs can't see the spending limit before doing extra work.
What: `contract.preAuth` copied to new WOs, editable on the WO; shown on the tech job screen; warning when time +
materials pass it.
Acceptance criteria:
- [x] Tech sees the limit on `/my`; office sees "over pre-auth by $X" on the WO.
Tests: unit, e2e step.

### T-14 Add invoice note, invoice procedure and credit hold to contracts  ✔ done on `claude/parity-r4`
Contracts & maintenance · P2 · Effort S · Owner: both
Why: M-407, M-408, M-412.
What: `invoiceNote` printed on invoices, `invoiceProcedure` shown in invoice review, `accountIssue` + note banner on
new-WO, WO view and dispatch.
Acceptance criteria:
- [x] Each field shows in the place listed; banner announced to screen readers.
Tests: e2e step.

## R5 — Accounting exports

### T-15 Track which invoices went to QuickBooks and include credit notes  ✔ done on `claude/parity-r5`
Import/export · Invoicing · P1 · Effort M · Owner: dev
Why: M-712, M-713, M-498, M-478, M-484 — re-exporting a period imports invoices twice; credit notes are keyed by hand.
What: `exportedAt/By` and re-export flag on invoices; export stamps them, includes credit notes, skips exported unless
"include re-export"; register filter "Not yet in QuickBooks"; card shows exported date/by and "Prepare for re-export";
lines of an exported invoice frozen in `rules.ts`; audit entry.
Acceptance criteria:
- [x] Exporting the same range twice yields an empty second file.
- [x] Credit notes export as negative invoices/credit memos in the QuickBooks format.
- [x] Only `invoices.approve` can prepare a re-export.
Tests: unit (export builder), integration (stamping), e2e wave.

### T-16 Let the office change the invoice date before it's sent  ✔ done on `claude/parity-r5`
Invoicing & billing · P1 · Effort S · Owner: dev
Why: M-490.
What: editable date while Draft/Review/Changes/Approved; server re-checks `booksClosedThrough` (`logic.ts`).
Acceptance criteria:
- [x] A date inside closed books is refused by UI and API.
Tests: unit, integration.

### T-17 Complete the payroll exports  ◐ partly on `claude/parity-r5`
Import/export · P1 · Effort M · Owner: dev
Why: M-719, M-718, M-296, M-660, M-717.
What: `employeeNo` on staff; time type → payroll code map in Settings (incl. OT 1.5 accounting-use and call-out
first-8/over-8 variants); payroll export columns Emp #, rate, earning, BU, time ID; worker/BU filters; pay-period presets;
labour job-cost export (hours × cost rate) once cost rates are confirmed (spec-notes Q2).
Acceptance criteria:
- [ ] Export for a pay period matches the GPP column layout. ◐ Columns follow M-719's order (Time ID … Bus Unit); to confirm against a real GPP payroll file. Not done: labour job-cost export (M-717, waits on cost rates, spec-notes Q2), M-660 extra time types.
Tests: unit (export builder), e2e download check.

### T-18 Make suppliers organisations with vendor codes  ✔ done on `claude/parity-r5`
Purchasing & price book · Customers · P1 · Effort M · Owner: both
Why: M-533, M-263 — QuickBooks bill import needs vendor names that match exactly.
What: `vendorCode` on Org; supplier picker on material lines (`vendorOrgId`), free text kept as fallback; migration
matches existing free-text suppliers.
Acceptance criteria:
- [x] Bills export uses the vendor code/name from the org.
Tests: integration (migration), unit.

## R6 — Sign-in, roles, business units

### T-19 Add self-service password reset  ✔ done on `claude/parity-r6`
Admin & security · P1 · Effort M · Owner: both
Why: M-687, M-007.
What: `POST /api/auth/forgot` (rate-limited, same response for unknown emails), token table with expiry, email via
`mailer.ts`, `POST /api/auth/reset`; "Forgot password?" on login.
Acceptance criteria:
- [x] Token single-use, expires in 1 h; old sessions revoked on reset.
- [x] No account enumeration (timing and message identical).
Tests: integration, e2e wave.

### T-20 Add "Keep me signed in on this device"  ✔ done on `claude/parity-r6`
Admin & security · P2 · Effort M · Owner: dev
Why: M-688 — techs sign in every day.
What: 30-day refresh token, revocable per device from the user's profile and by admins.
Acceptance criteria:
- [x] Revoking a device signs it out on next request.
Tests: integration.

### T-21 Map GPP security groups to Plenum roles and fix permission mismatches  ✔ done on `claude/parity-r6`
Admin & security · P1 · Effort M · Owner: both
Why: M-684 — 17 GPP groups; no separate time-off approval, issues/safety manager or contractor role. Known mismatch:
access groups are shown with `users.manage` but saving needs `settings.edit` (403). Agent-reported, to verify: knowledge
base and notices gated by role in the UI but `office.records` on the server.
What: written mapping table (`docs/parity/roles-mapping.md`), new perms `timeoff.approve`, `issues.manage`, contractor
role; align every UI gate with its API permission (one shared list).
Acceptance criteria:
- [x] For each GPP group there is a Plenum role/group that gives the same access.
- [x] A scripted check finds no UI action whose API permission differs.
Tests: unit (perm table), e2e per role.

### T-22 Give business units their own letterhead and codes  ✔ done on `claude/parity-r6`
Settings · P1 · Effort M · Owner: both
Why: M-652, M-725, M-504.
What: business units become `{name, code, address, phone, email, logo, gstNo}`; contract BU picks the header on quote,
invoice and statement print; export codes per BU.
Acceptance criteria:
- [x] An Island contract's invoice prints the Island header.
Tests: integration (migration), e2e print check.

## R7 — Email and documents

### T-23 Add Cc/Bcc, presets and attachments to the email composer  ✔ done on `claude/parity-r7`
Email & notifications · P1 · Effort M · Owner: both
Why: M-623.
What: Cc/Bcc (mailer already supports cc), note presets, file attachments (WO files + upload; size limit) via
Postmark/Resend; composer available on org, person, building and invoice list.
Acceptance criteria:
- [x] Attachment over the limit is refused with the size shown.
Tests: unit (mailer payload), e2e wave with mail mock.

### T-24 Render PDFs on the server and keep a copy of every sent invoice  ✔ done on `claude/parity-r7`
Email & notifications · Import/export · P1 · Effort L · Owner: dev
Why: M-624, M-503, M-721 — emails carry links, not PDFs; no record of what the customer received.
What: headless render of the print routes; attach PDF to quote/invoice/statement/work report emails; store under WO files.
Acceptance criteria:
- [x] Sent invoice email has the PDF; WO files list it with the send date.
Tests: integration (render), e2e.

### T-25 Send unpaid-invoice reminders and respect opt-outs  ✔ done on `claude/parity-r7`
Email & notifications · P2 · Effort S–M · Owner: dev
Why: M-508, M-637, M-638, M-607.
What: `automail.ts` invoice reminder (Sent, unpaid, past terms, once per N days); org flags `noInvoiceReminder`,
`noQuoteReminder`; second quote follow-up.
Acceptance criteria:
- [x] Flagged orgs get no reminders; each invoice reminded at most once per interval.
Tests: integration with fake clock.

## R8 — Invoice and quote detail, milestones, reports

### T-26 Add quantity, rate and per-line GST to invoice lines, plus header note and card payment  ✔ done on `claude/parity-r8`
Invoicing & billing · P2 · Effort M · Owner: both
Why: M-495, M-497, M-494, M-493, M-491, M-477.
What: qty × rate lines with per-line GST flag; header note; customer request printed; paid-by-card flag and filter.
Acceptance criteria:
- [x] Totals and GST match a GPP sample (fictional numbers).
Tests: unit (totals), e2e.

### T-27 Record work-order and quote milestones and use them in reports  ✔ done on `claude/parity-r8`
Work orders & quotes · Reports · P2 · Effort M · Owner: dev
Why: M-080, M-081, M-083, M-119, M-125, M-126, M-128, M-601, M-603, M-091, M-556, M-562, M-511, M-715.
What: first-time stamps (assigned, responded, completed, invoiced, closed; quote assigned/sent/approved + by), backfill
from history; quote revision letter and decline reason (portal decline select); reports: pull-through, average times,
WIP and est/actual totals, WO export columns.
Acceptance criteria:
- [x] Backfill reproduces stamps from history for demo data.
Tests: unit, integration (backfill), e2e on reports.

### T-49 Let approvers approve straight from Draft, with a check list confirm  ✔ done on `claude/parity-r8`
Invoicing & billing · P2 · Effort S · Owner: both
Why: D-7, D-14 — extra Submit click; failing checks don't ask; Classic opens on the read-only tab; "GST @ 0.05".
Acceptance criteria:
- [x] Approver approves a Draft in one step; failing checks listed in a confirm; Classic opens on Lines & Review for
  Draft/Review; tax printed "GST @ 5%".
Tests: extend wave41.

## R9 — Work order editing and materials

### T-28 Allow changing building/contract on a WO, rate overrides, void, and quote-from-WO  ✔ done on `claude/parity-r9`
Work orders & quotes · P2 · Effort M · Owner: both
Why: M-103, M-106, M-164, M-180, M-181.
Acceptance criteria:
- [x] Building/contract change allowed only while no invoice exists; rates re-priced.
- [x] Void needs a reason, hides the WO from lists, keeps it in audit.
Tests: unit (rules), e2e.

### T-29 Complete material lines: worker, internal note, PST exempt, manual price  ✔ done on `claude/parity-r9`
Work orders & quotes · Purchasing · P2 · Effort S · Owner: both
Why: M-145, M-152, M-153, M-529.
Tests: unit (costing), e2e.

### T-30 Edit role instructions and undo removals  ✔ done on `claude/parity-r9`
Work orders & quotes · Home · P2 · Effort S · Owner: both
Why: M-134, M-044.
What: instruction textarea on role add/edit; "Undo" toast after removing a role, material or time line.
Tests: e2e.

### T-50 Speed up work-order creation and the WO overview  ✔ done on `claude/parity-r9`
Work orders & quotes · Dispatch · P2 · Effort M · Owner: both
Why: D-8, D-9, D-10, D-12, D-13 — header "New" makes a quote only; request/work performed sit below the fold; schedule
defaults to 08:00 even after hours and short blocks truncate; building is a plain select; Modern contract lacks term
and status.
What: `New ▾` split button (WO, Quote, Building, Equipment) with hotkeys; Overview order request → work performed →
instructions → PO/bill/urgency → equipment; next-free-slot default and compact blocks/backlog; building typeahead with
wildcards and optional "Assign & schedule" on create; contract term and status in Modern.
Acceptance criteria:
- [x] Create + assign a WO in ≤ 6 clicks (design-review section 2 method).
Tests: e2e wave measuring the flow.

## R10 — Technician phone and home screen

### T-31 Let techs log past-day time with a note and see their own hours  ✔ done on `claude/parity-r10`
Technician mobile · P2 · Effort S · Owner: both
Why: M-242, M-245.
What: `/my` time entry with date (last 7 days), type, note; "My hours" (day/week/month, previous periods).
Tests: e2e at 375 px.

### T-32 Attach files to company notices and notify chosen staff from a note  ✔ done on `claude/parity-r10`
Home · Email & notifications · P2 · Effort S–M · Owner: both
Why: M-010, M-030, M-627.
Tests: e2e.

### T-33 Combine technician status on Home and widen quick search  ✔ done on `claude/parity-r10`
Home · P2 · Effort S–M · Owner: both
Why: M-024, M-002 — one status grid with a status dot; Find covers orgs, people and equipment tags.
Tests: e2e.

### T-51 Give technicians a phone-first shell  ✔ done on `claude/parity-r10`
Technician mobile · P2 · Effort S · Owner: both
Why: D-11 — techs land on Today, see 20+ office menu items, and "+1 h" buttons share one accessible name.
What: land techs on My jobs; 4-item bottom bar (My jobs, Map, Time, More); `aria-label="Add 1 hour to #n"`; one job
expanded at a time.
Acceptance criteria:
- [x] Tech sign-in opens My jobs; office nav hidden for the tech role; axe clean at 375 px.
Tests: e2e at 375 px.

## R11 — Customer, building and equipment records

### T-34 Add organisation status, categories and structured address  ✔ done on `claude/parity-r11`
Customers/orgs/people · P2 · Effort M · Owner: both
Why: M-269, M-255, M-261, M-271. Inactive/defunct orgs hidden from pickers.

### T-35 Support people at several organisations, building positions and hand-over  ✔ done on `claude/parity-r11`
Customers/orgs/people · Buildings · P2 · Effort M–L · Owner: both
Why: M-274, M-302, M-333, M-305, M-297, M-296, M-696 (positions model, mobile + second phone, duplicates and move).

### T-36 Add files and history to orgs, buildings, equipment, contracts, projects and invoices  ✔ done on `claude/parity-r11`
Cross-area · P2 · Effort M · Owner: dev
Why: M-257, M-325, M-347, M-393, M-580, M-722, M-692.

### T-37 Complete equipment reference data and building reports  ✔ done on `claude/parity-r11`
Buildings & equipment · Settings · P2 · Effort M · Owner: both
Why: M-353, M-358, M-664, M-334, M-340 (refrigerants, warranty date, reference lists, building equipment grid, building
report print/email).

### T-38 Add search and filters to the contract list and contract statements  ✔ done on `claude/parity-r11`
Contracts & maintenance · P2 · Effort S–M · Why: M-385, M-432.

### T-39 Add filters, columns and totals to the invoice register  ✔ done on `claude/parity-r11`
Invoicing & billing · P2 · Effort S · Why: M-472, M-480.

### T-40 Show equipment in the portal and let customers confirm visits  ✔ done on `claude/parity-r11`
Portal · P2 · Effort M · Why: M-615, M-617.

### T-41 Align skills with GPP  ✔ done on `claude/parity-r11`
Settings · P2 · Effort S · Why: M-659.

### T-42 Add status, type and created columns to the org work-order grid  ✔ done on `claude/parity-r11`
Customers/orgs/people · P2 · Effort S · Why: M-278.

## R12 — Design polish

### T-43 Design polish  ✔ done on `claude/parity-r12`
Cross-area · P3 · Effort M in total · Owner: design → both
Why / What: `design-review.md` D-15 … D-21 (QuickBooks block placement, report sample sizes and focusable scroll areas,
Merge duplicate in an overflow menu, logo link name, Classic counts and totals rows, Classic building fields, empty-state
recovery actions). Each is S except D-16 and D-20.

Acceptance criteria and tests for R11 tasks are written in full when the release is planned; the matrix rows listed hold
the GPP behaviour to match.

## R13 — Remaining P1/P2 gaps that need no business input

Planned after the R12 recount (727 rows; 24 P1/P2 rows open). Rows marked "not inspected" (M-618, M-619, M-643, M-644,
M-645, M-675, M-699, M-700, M-720, M-726, M-727) need answers from the business and stay open. M-091 (GPP per-report
layouts) and M-660 (extra time types) wait for accounting to confirm.

### T-52 Finish the payroll exports  ✔ done on `claude/parity-r13`
Payroll · P1 · Effort S · Owner: dev
Why: M-718, M-717. Add the payroll "Service" layout (Last Name, First Name, Person Code / Emp #, date, hours, earning code)
and a labour job-cost transactions export (per WO and person: hours × labour cost rate).
- [x] Exports offers "Payroll (Service)" and "Labour transactions" CSVs for a period; totals match the time entries.

### T-53 Invoice search by accounting code; fuller invoice print  ✔ done on `claude/parity-r13`
Billing · P2 · Effort S · Owner: dev
Why: M-471, M-504. Accounting code filter in invoice searches (Classic and Advanced); the invoice print shows Caller,
Customer request and Equipment.
- [x] Filter by the customer's accounting code; the print shows the three blocks when present.

### T-54 "Updated" date on work orders; more KPI tiles  ✔ done on `claude/parity-r13`
Work orders / Reports · P2 · Effort S · Owner: dev
Why: M-083, M-556. WO search gets an Updated date (last history entry); KPI history adds unsent quotes ($) and
complete-not-invoiced ($).
- [x] Updated from/to narrows the WO search; the two KPI tiles show values and history.

### T-55 Equipment duplicates; several categories per organization  ✔ done on `claude/parity-r13`
Customers / Equipment · P2 · Effort S · Owner: dev
Why: M-696, M-261. "Possible duplicates" on Equipment (same building and serial, or same building, type and tag);
organizations can carry more than one category.
- [x] Duplicate units are flagged; an org saved with two categories shows both and is found by either.

### T-56 Logo per business unit  ✔ done on `claude/parity-r13`
Settings / Documents · P1 · Effort S · Owner: dev
Why: M-652, M-725. Each business unit can have its own logo (PNG/JPEG ≤ 200 KB) used on its letterhead.
- [x] An invoice for a unit with a logo prints that logo; others keep the company logo.

### T-57 Server PDFs for building and maintenance reports  ✔ done on `claude/parity-r13`
Documents · P1 · Effort M · Owner: dev
Why: M-624, M-721. Building report and maintenance (PM) report as server PDFs, downloadable and attachable to email.
- [x] Download PDF on both print pages returns a PDF with the report's sections.

## R19 — Search registers, invoice detail, WO history, shortcuts (P3)

Picked from the open P3 rows after R18 (the two open P2 rows, M-091 and M-660, still wait for accounting). R14–R18 were
marked in the matrix without task entries; this one is recorded here.

### T-58 Close seven P3 rows in search, billing and history
Search / Billing / Work orders · P3 · Effort M · Owner: dev
Why: M-209, M-211, M-567, M-479, M-413, M-029, M-037.
What: Roles search by business unit, service type, WO description, building/address and "Scheduled during" (overlap);
time-entry search by ID, work vs quote prep, quote vs WO, contract ID(s), service and estimate type; invoice Status
"Sent or Paid" / "PO Required" (Advanced and Classic) and Cancelled / PO Requested chips; contract Labour detail and
Material detail under Invoice Detail (print page and server PDF; `src/lib/docmodel.ts` and API `src/shared/docmodel.ts`);
WO history type/flag filter; Ctrl+Alt+I / L / C.
- [x] A 3-day booking is found by a date range inside it; start-date search alone doesn't find it.
- [x] Time-entry counts per new filter equal the counts computed from the data.
- [x] "Sent or Paid" = Sent + Paid; "PO Required" lists open invoices on PO-required contracts without a PO (Advanced and Classic).
- [x] Unticking Labour detail / Material detail removes only that table from the printed invoice and the PDF.
- [x] History filter shows only the chosen type; Ctrl+Alt+I focuses the note box; '?' lists the Ctrl+Alt keys; axe clean.
Tests: API unit `src/test/r19.test.ts`; e2e `e2e/wave64-parity-r19.js`.
