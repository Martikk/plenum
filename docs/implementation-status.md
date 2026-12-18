# Plenum implementation status

Local changes based on frontend 6df5c60 and API bd1d4c6. The local preview uses fictional data. No customer data was imported.

## Try the new workflows

1. Open Dispatch. Scroll vertically inside the schedule and use the bottom slider, Shift + wheel or trackpad to move between hours. Try Week, zoom, full screen and Hide backlog.
2. Open Work orders. Preview a row and navigate with Previous and Next. Open a record without a linked project and choose Create project. Review the prefilled name, description and customer, then save.
3. In the modern project view, add two milestones. In Timeline set start and due dates and select a predecessor. The timeline reports overlaps and blocks circular links. Use the cascade checkbox to move overlapping dependent dates. Drag bars, resize the right edge or use arrow keys and Shift. The slider above a wide timeline scrolls horizontally.
4. Schedule shows the linked work orders’ visits. Pick a day to open Dispatch. Only the backlog is scoped to the project so other bookings remain visible. Use Tasks to assign work on a linked record. Procurement opens the corresponding purchasing filter.
5. Register tracks change orders, RFIs, submittals, deficiencies, daily reports, progress claims and warranties. Accepted changes update revised project value. Accepted claims and completed milestones can be billed as drafts in Financials. Sending and approval stay in Invoices.
6. Purchasing separates negative and zero quantities for review. These queues do not issue credits. Filtering by missing cost excludes explicit zeroes. Select all covers matching rows beyond the first 100.
7. My jobs includes a staff field log and an optional draft report with review when the existing AI service is enabled. Use the device keyboard for dictation. Check suggestions for internal details before appending.
8. The public page accepts pricing and walkthrough requests through Netlify Forms. Before launch, check form detection, configure notifications for plenum-sales, verify the destination and test a submission. The local static server does not process requests.

## Verification

Run npm ci in both repositories. Run npm run build and npm test in the API repository. Use an isolated PostgreSQL database with an ordinary role for npm run test:int. Build the frontend without NEXT_PUBLIC_API_URL for local demonstration. Serve out with clean URLs at http://127.0.0.1:3127 and run sh e2e/local-review.sh with Playwright installed. Set CHROME_CHANNEL=chrome for installed Chrome.

The browser checks cover the static demo. They do not exercise server persistence, live email, paid AI calls or accounting exports. Run the existing end-to-end suite against isolated API data before release. Tests that target previously visible secondary actions need to open More actions. Release the validated API before the frontend.

## Remaining scope

- Scheduling and planning — draggable backlog width, travel and territory scoring, trade and vehicle availability, overtime impact, longer-range capacity forecasting.
- Project delivery — sign-off evidence, separate approval roles for contract changes, automatic reconciliation of purchase commitments, commissioning and warranty tracking.
- Collaboration — drawing markup, migration of legacy attachments, task hierarchy, email ingestion and cross-device preference sync.
- Purchasing — partial receipts, credits, duplicate detection, supplier grouping, imported history rules and supplier invoice extraction. Audit origin fields before excluding old transactions.
- Field and AI — integrated dictation, nameplate recognition, additional scanning, personal device testing, automated quote drafts and forecasting. Existing features should be validated before building replacements.
- Reliability — large-data profiling, further server paging, concurrency checks, offline conflict regression, full end-to-end suite and restore drills.
- Launch — legal text, sales routing, live form receipt and production rollout. No deployment or merge has been performed.

## Project feed update

In the modern project workspace, office users can switch between Activity and Documents. Search across linked records or select one source. Create task copies up to 200 characters into an editable draft. Choose an owner and confirm the work order before saving. Private and encrypted notes stay on the source record. The project file index references original files, without copying them or changing customer visibility.

The local static demo exercises work order activity and task creation. Attachments and project notes require the API. On a disposable local seeded API, run node scripts/check-project-feed.mjs with PORT and DEMO_PASSWORD set. It adds fictional files and a note, checks that unrelated documents stay out of the project, and checks that global search still finds all three files. The project index returns up to 5,000 recent files and 5,000 notes. The new office library keeps separate revision history. Existing attachments retain their original visibility and storage.

## Operations workspace

- The modern project workspace uses the right column for work orders and milestones. At widths under 1260 pixels these sections follow the primary panel. Resources shows overlapping reservations from open projects alongside technician visits. Capacity defaults to eight hours per day. A planner can confirm a conflict. Asset IDs are shared by name and time off flags the whole day for review.
- Financials uses linked work order economics, an optional base value and accepted changes. Code budgets replace the project budget on application. Update outstanding commitments and estimates as costs post. The CSV includes budget lines, totals and invoice references. Billing checks use loaded records and include drafts. Use existing review and accounting workflows. Simultaneous billing from different browsers still needs server-side reconciliation.
- Documents and discussions are visible to authorized office users in the same company. Record links organize content. Avoid private information in these threads. Each new file revision has a 4 MiB limit. The demo uses IndexedDB. API mode stores revisions in PostgreSQL. Conversation read markers and Today widget layouts are browser-specific. Open Inbox for discussions, alerts, pending notes and reminders.
- Edit sheets stage changes, support rectangular paste, undo and validate before application. Existing permissions and record restrictions apply. Each record syncs separately. Lists cover organizations, customer contacts, buildings, equipment, contracts, open issues, maintenance, draft invoices, price book, work orders, purchasing, projects and cost codes. Calculated and locked fields remain outside the sheets.
- In Handover, choose an active contract, buildings, recurrence and hours. Marking a configured project Done in the app creates recurring profiles. The Maintenance run still generates visits. The project save and profile saves are separate requests. Review missing sites in Handover after a sync interruption. Direct imports and external status mutations do not run the client trigger.

Run the API script scripts/check-office.cjs against an isolated seeded local database only. It writes test files, posts, a project and a maintenance profile. Run the browser suite with the static demo separately.

## Connected operations

Open a project in Modern and choose New work order. The form filters eligible projects by building customer. Creating a follow-up quote from a service job attaches it when exactly one eligible project is linked and has room. Conversion keeps the quote's record ID. Generated maintenance visits appear in Overview through their profile, outside the installation cost calculation unless explicitly linked.

Gross profit uses sent and paid subtotals including credits, less labour at configured rates and direct material costs including applicable PST. Zero is a valid entered cost. Untracked materials count as used. Open orders and requests feed forecast cost separately. Missing costs suppress gross profit. Draft invoices reserve billing capacity without contributing to revenue. The figure excludes overhead and does not represent net income. Shared jobs appear at full value in each linked project.

Document revisions support inline previews for PDF, PNG, JPEG, WebP and text or CSV (first 50,000 bytes). Each discussion can target a specific revision. The inbox retains the download link to that version.

## Reconciliation and shared email

Open Commercial → Reconciliation. Download the CSV template or paste a tab-separated ledger including the same header. Use CAD, positive decimal amounts and YYYY-MM-DD dates. These examples show the format with fictional references.

```csv
type,reference,date,number,amount,currency,vendor,order
payment,TX-221,2026-12-05,31000,105.00,CAD,,
bill,,2026-12-05,B-228,100.00,CAD,Example Supply,PO-14
```

Matching runs on import against the current loaded records. Payment totals include GST. Bill totals exclude tax. Supplier bills require one vendor and order on one open work order with all matching lines received and eligible. Use manual review for partial payments, mixed orders, credits and exceptions. Confirming the batch changes records individually through normal sync. Check the sync indicator before exporting. Reconciliation does not initiate a transfer or poll a bank. A matched payment locks the Paid status. Closed periods are excluded.

Open Inbox → Email for the shared mailbox. Open or refresh to load the latest messages. Select a job before sharing an email as an internal discussion or sending via the configured provider. The local static demo offers a mail client draft. Server configuration is documented in the API repository.
