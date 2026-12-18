# Plenum implementation status

Local changes based on frontend 6df5c60 and API bd1d4c6. The local preview uses fictional data. No customer data was imported.

## Try the new workflows

1. Open Dispatch. Scroll vertically inside the schedule and use the bottom slider, Shift + wheel or trackpad to move between hours. Try Week, zoom, full screen and Hide backlog.
2. Open Work orders. Preview a row and navigate with Previous and Next. Open a record without a linked project and choose Create project. Review the prefilled name, description and customer, then save.
3. In the modern project view, add two milestones. In Timeline set start and due dates and select a predecessor. The timeline reports overlaps and blocks circular links. It does not move dependent dates automatically.
4. Schedule shows the linked work orders’ visits. Pick a day to open Dispatch. Only the backlog is scoped to the project so other bookings remain visible. Use Tasks to assign work on a linked record. Procurement opens the corresponding purchasing filter.
5. Register tracks change orders, RFIs, submittals, deficiencies, daily reports, progress claims and warranties. Accepted amounts are tracking totals only. There is no automatic contract amendment, customer approval, payment, invoice or accounting entry.
6. Purchasing separates negative and zero quantities for review. These queues do not issue credits. Filtering by missing cost excludes explicit zeroes. Select all covers matching rows beyond the first 100.
7. My jobs includes a staff field log and an optional draft report with review when the existing AI service is enabled. Use the device keyboard for dictation. Check suggestions for internal details before appending.
8. The public page accepts pricing and walkthrough requests through Netlify Forms. Before launch, check form detection, configure notifications for plenum-sales, verify the destination and test a submission. The local static server does not process requests.

## Verification

Run npm ci in both repositories. Run npm run build and npm test in the API repository. Use an isolated PostgreSQL database with an ordinary role for npm run test:int. Build the frontend without NEXT_PUBLIC_API_URL for local demonstration. Serve out with clean URLs at http://127.0.0.1:3127 and run sh e2e/local-review.sh with Playwright installed. Set CHROME_CHANNEL=chrome for installed Chrome.

The browser checks cover the static demo. They do not exercise server persistence, live email, paid AI calls or accounting exports. Run the existing end-to-end suite against isolated API data before release. Tests that target previously visible secondary actions need to open More actions. Release the validated API before the frontend.

## Remaining scope

- Scheduling and planning — draggable backlog width, resource reservations beyond visits, travel and territory scoring, trade and vehicle availability, overtime impact, automatic dependency rescheduling and project capacity forecasting.
- Project delivery — controlled revisions, sign-off evidence, permissions for approval, change order and progress billing integration, retainage, commissioning, asset installation and warranty-to-maintenance automation.
- Collaboration — cross-record file links, drawing markup and revisions, threaded discussions, inbox and task hierarchy, email ingestion, unified search and personal workspace preferences.
- Purchasing — partial receipts, credits, duplicate detection, supplier grouping, imported history rules and supplier invoice extraction. Audit origin fields before excluding old transactions.
- Field and AI — integrated dictation, nameplate recognition, additional scanning, personal device testing, automated quote drafts and forecasting. Existing features should be validated before building replacements.
- Reliability — large-data profiling, further server paging, concurrency checks, offline conflict regression, full end-to-end suite and restore drills.
- Launch — legal text, sales routing, live form receipt and production rollout. No deployment or merge has been performed.

## Project feed update

In the modern project workspace, office users can switch between Activity and Documents. Search across linked records or select one source. Create task copies up to 200 characters into an editable draft. Choose an owner and confirm the work order before saving. Private and encrypted notes stay on the source record. The project file index references original files, without copying them or changing customer visibility.

The local static demo exercises work order activity and task creation. Attachments and project notes require the API. On a disposable local seeded API, run node scripts/check-project-feed.mjs with PORT and DEMO_PASSWORD set. It adds fictional files and a note, checks that unrelated documents stay out of the project, and checks that global search still finds all three files. The project index returns up to 5,000 recent files and 5,000 notes. Drawing revisions, annotation and threaded conversations remain outstanding.
