# Plenum inventory — Home, Customer portal, Email & notifications, Settings, Admin & security, Search & knowledge

Read-only code inventory for parity comparison against GamePlanPro. Source: `/home/user/plenum` (frontend) and `/home/user/plenum-api` (API). Labels are as written in UI code. "Classic" = the GamePlanPro-style layout toggled by `LayoutSwitch`. "Office" (in a permission cell) = client gate `persona !== "tech"`, not a permission name. Settings saves go through the store and are pushed as `PUT /api/settings` (server needs `settings.edit`).

## Permissions (src/lib/logic.ts `PERMS`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Security | invoices.edit — "Create and edit draft invoices" | permission | Server: any invoice save refused without it; client: create invoice on WO view | rules.ts `checkInvoice`; src/app/work-orders/view/page.tsx |
| Security | invoices.approve — "Approve, send and close invoices" | permission | Server: invoice status → Approved/Sent/Paid/Cancelled; closing/reopening a WO. Client: invoices page, close-job, QBO export | rules.ts `checkInvoice`, `checkWorkOrder`; invoices/page.tsx; close-job.tsx; qbo.tsx |
| Security | invoices.credit — "Raise credit notes" | permission | Server: creating a credit note (total must be ≤ 0) | rules.ts `checkInvoice`; invoices/page.tsx |
| Security | quotes.send — "Send quotes to customers" | permission | Server: QO → Sent (or person flag canSendQuotes); also blocks if material lines lack cost | rules.ts `checkWorkOrder` |
| Security | schedule.others — "Schedule and reassign anyone" | permission | Without it techs may only change own roles; approving/rejecting time off | rules.ts; server.ts `PUT /api/simple/timeoff`; dispatch/page.tsx; timeoff.tsx |
| Security | schedule.self — "Self-schedule onto own row" | permission | Setting start on own role (or person flag canSelfSchedule) | rules.ts; dispatch/page.tsx |
| Security | office.records — "Edit customers, buildings, notices, procedures, knowledge base, maintenance profiles" | permission | Server: records, simple kinds (notices, articles, procedures, projects, issues, doctemplates…), versions, mail status/log/send/preview, site codes edit, file edits, geo; Nav: Purchasing, Exports | server.ts (many); shell.tsx NAV |
| Security | pricebook.edit — "Edit the price book" | permission | Server PUT/DELETE `/api/price/:id` | server.ts; pricebook/page.tsx |
| Security | contracts.edit — "Edit contracts, rates and budgets" | permission | Server contract save | rules.ts `checkContract` |
| Security | maintenance.fees — "Change fixed maintenance fees" | permission | Server: changing a profile's price | server.ts `PUT /api/profiles/:id` |
| Security | records.merge — "Merge duplicate customers and buildings" | permission | Server `POST /api/merge`; client MergeInto | server.ts; admin-tools.tsx |
| Security | audit.view — "See the activity log and usage metrics" | permission | Server: `/api/audit`, `/api/activity*`, `/api/metrics`, `/api/errors*`. Client: Settings › Usage + Activity log, Admin › Errors, User activity search | server.ts; settings/page.tsx; admin/page.tsx; activity.tsx |
| Security | users.manage — "Manage user accounts and access groups" | permission | Server: `/api/users*`, staff records, admin status, billing, privacy export of others/anonymize; test copy & go-live (with settings.edit). Nav: Admin | server.ts; shell.tsx; admin/page.tsx |
| Security | settings.edit — "Change settings, taxes and documents" | permission | Server: `PUT /api/settings`, `/api/import`, `/api/admin/reset`; go-live & test copy (with users.manage) | server.ts |
| Security | notes.private — "Read and write private (management-only) notes" | permission | Server strips Private notes from bootstrap/WO/versions/exports; refuses new Private notes; reveals encrypted notes of others | rules.ts `guardPrivate`, `stripPrivate`; server.ts |
| Security | Role defaults | rule | dispatcher: invoices.edit, quotes.send, schedule.others, schedule.self, office.records, pricebook.edit; coordinator: same + invoices.credit; manager, ceo: all; tech, customer: none | logic.ts `ROLE_PERMS` |
| Security | Effective permissions | rule | Access group (if assigned) replaces role defaults; manager/ceo always keep users.manage + settings.edit; customer always none | logic.ts `effectivePerms` |
| Security | Client permission check | rule | `useCan()` uses server-sent perms when API on, else persona defaults | src/lib/perms.ts |
| Security | Customer API fence | rule | Customer role may only call `/api/portal*`, `/api/me*` and GET own `/api/privacy/person/:id`; else 403 "Not available on the customer portal" | server.ts middleware |
| Security | Read-only subscription | rule | Non-GET blocked (402) when trial ended / subscription inactive, except `/me/password`, `/billing`, `/platform` | server.ts middleware |

## Home — Today dashboard (src/app/page.tsx)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Home | Today › layout toggle | action | "Modern" / "Classic (GPP)"; Classic renders ClassicHome | page.tsx; classic.tsx `LayoutSwitch` |
| Home | Today › greeting | output | "Good morning/afternoon/evening, {first name}" (<12, <17) + date + "viewing as {persona label}" | page.tsx |
| Home | Today › Getting started card | output | "Set up {company}": Company details, Add your team, Customers and buildings, Contracts, First work order; ticks when done; hidden on demo plan or when all done | tenancy.tsx `GettingStarted` |
| Home | Today › Notices | output | Company notices (see Notices table) | notices.tsx |
| Home | Today › Pending notes | output | Unresolved WO notes flagged Pending (oldest first, max 12); hidden for tech | wo-extra.tsx `PendingNotes` |
| Home | Pending notes › Resolve | action | Marks note resolved on the WO (no confirm) | wo-extra.tsx; PUT `/api/work-orders/:id` |
| Home | Today › stat tile "Unassigned work orders" | output | WOs status Unassigned, not on hold → /dispatch | page.tsx |
| Home | Today › stat tile "On site now" | output | WOs status Responding → /dispatch | page.tsx |
| Home | Today › stat tile "Quotes need pricing" | output | QOs quoteStatus Pricing → /quotes | page.tsx |
| Home | Today › stat tile "Awaiting customer" | output | QOs quoteStatus Sent → /quotes | page.tsx |
| Home | Today › stat tile "Invoices to review" | output | Invoices status "Review Reqd" → /invoices | page.tsx |
| Home | Today › queue (dispatcher) "Needs a tech (n)" | output | Unassigned WOs; portal requests first, then High urgency; badges "Portal request", urgency, age; button "Open dispatch board" | page.tsx |
| Home | Today › queue (coordinator) "Quotes waiting for your pricing (n)" | output | Pricing QOs with "{n} cost(s) missing" and "Tech alert {date}" (red if overdue); "All quotes" | page.tsx |
| Home | Today › queue (tech) "My open jobs (n)" | output | WOs where my role not Complete/Declined; role status + start or "Not scheduled"; "Schedule myself" | page.tsx |
| Home | Today › queue (manager/ceo) "Invoices to review (n)" | output | Review Reqd invoices with subtotal + status; "Review queue" | page.tsx |
| Home | Today › queue row | column | WO #, building · city, customer request, right-side badges; click → WO view | page.tsx |
| Home | Today › "Margin alerts" | output | Billable WOs with actual GP below threshold ("GP below {n}%"), margin meter, cost · sell | page.tsx; logic.ts `MARGIN_THRESHOLD` |
| Home | Today › Activity feed | output | Last 2 days of WO history, max 15; toggle "All"/"Mine" (default Mine for tech); "Nothing in the last two days." | wave8.tsx `ActivityFeed` |
| Home | Today › "My tasks & reminders" | output | Tasks assigned to me (see Tasks table) | tasks.tsx |
| Home | Today › "Day done" | output | Per field tech: hours logged today, "closed HH:MM" / "NOT safe" / "open"; "{closed}/{n} closed"; hidden for tech | page.tsx `DayStatus` |
| Home | Today › "Technicians now" | column | Tech, Now (Off today / On site #… since / Next … / Free), Today, Hours logged, Open; hidden for tech | wave8.tsx `TechStatus` |
| Home | Technicians now › safety check | rule | Row red + "· check in" when Responding longer than safetyCheckHours (default 4) with no WO history in that window (client-side only) | wave8.tsx |
| Home | Today › "Today's schedule" | column | Time (24h), avatar, building, person · role type · #WO, role status; "Board" link | page.tsx |
| Home | Today › status footnote | output | Explains WO status follows techs (shown when any on site) | page.tsx |
| Home | Tasks › list | column | Done checkbox, text, assignee (not in "mine"), "due/overdue {date}" (red if overdue) or "no due date", #WO link | tasks.tsx |
| Home | Tasks › "Show done (n)" / "Hide done" | filter | Toggles completed tasks | tasks.tsx |
| Home | Tasks › add field | field | Text "Add a reminder…" / "Add a task or reminder…" (required), Assignee select (not in mine view; default me), Due date (QuickDateInput, optional) | tasks.tsx |
| Home | Tasks › Add / Enter | action | Creates task (done=false) | tasks.tsx; PUT `/api/simple/tasks/:id` |
| Home | Tasks › Done checkbox | action | Toggles done | tasks.tsx; PUT `/api/simple/tasks/:id` |
| Home | Tasks › Delete task | action | Removes, no confirm (hover icon) | tasks.tsx; DELETE `/api/simple/tasks/:id` |
| Home | Tasks › permission | permission | Any staff may save/delete tasks (server exempts "task" from office.records); server validates text ≤500 and integer assigneeId | server.ts `PUT /api/simple/:kind/:id` |
| Home | Notices › list | output | Active (until ≥ today) notices; alerts first then newest; text, by · age · "until {date}" | notices.tsx |
| Home | Notices › Hide for me (X) | action | Hides non-alert notice in this browser (localStorage, last 200) | notices.tsx |
| Home | Notices › Delete notice for everyone | action | Confirm "Delete this notice for everyone?" | notices.tsx; DELETE `/api/simple/notices/:id` |
| Home | Notices › "Post a company notice" | action | Opens form | notices.tsx |
| Home | Notices form › text | field | Textarea "Notice for everyone (on-call schedule, safety bulletin, office closure…)"; required; server ≤1000 chars | notices.tsx; server.ts |
| Home | Notices form › "Alert (can't be hidden)" | field | Checkbox, default off | notices.tsx |
| Home | Notices form › "Show until" | field | Date, optional | notices.tsx |
| Home | Notices form › Post / Cancel | action | Saves notice | notices.tsx; PUT `/api/simple/notices/:id` |
| Home | Notices › permission | permission | Client: Office; server: office.records | notices.tsx; server.ts |
| Home | Classic Home › tabs | filter | "Your Assignments", "Roles in Pool", "Roles On Hold", "Cust Requests", "Unassigned Orders", "Technicians" (office only), with counts; expand-all button | classic-home.tsx |
| Home | Classic Home › Company Notices grid | column | ID, Note, Alert, Until, By, Date, delete (office); "New notice" form (Note, Alert, Show until, Post/Cancel) | classic-home.tsx `NoticesGrid` |
| Home | Classic Home › assignments grid | column | WO ID / Status, Bldg Name / Location, Sched Start, Est / Worked (+Left), Type, City, Other Techs, Team Leader, Status & Parts, Assigned, Created; grouped "{contract type} Work Orders" | classic-home.tsx `WoTable` |
| Home | Classic Home › Respond | action | Link to WO when my role is Assigned | classic-home.tsx |
| Home | Classic Home › Take it | action | Tech claims a Posted pool role; disabled if required skill not held | classic-home.tsx; PUT `/api/work-orders/:id` |
| Home | Classic Home › Schedule / Dispatch | action | Links to /dispatch from Your Assignments / Unassigned Orders | classic-home.tsx |

## Shell — navigation, header, banners (src/components/shell.tsx)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Shell | Sidebar nav | output | Today, My jobs, Dispatch, Assignments map, Work orders, Quotes, Invoices, Purchasing, Exports, Contracts, Projects, Issues, Organizations, People, Buildings, Equipment, Maintenance, Procedures, Price book, Advanced search, Knowledge base, Reports, Settings, Admin, Platform, Customer portal, Help | shell.tsx `NAV` |
| Shell | Nav › Purchasing, Exports | permission | Shown only with office.records | shell.tsx |
| Shell | Nav › Admin | permission | Shown only with users.manage | shell.tsx |
| Shell | Nav › Platform | permission | Shown only to platform owner (PLATFORM_ADMINS email) | shell.tsx; server.ts bootstrap |
| Shell | Nav count badges | output | Dispatch = unassigned WOs; Quotes = Pricing QOs; Invoices = Review Reqd; Purchasing = materials to-order or ETA late | shell.tsx `useCounts` |
| Shell | Sync status footer | output | "Offline"/"Syncing · n waiting", "Saving…"/"Synced", or "Local demo · fictional data" | shell.tsx |
| Shell | Header › search box (⌘K, /) | action | Command search over WOs (id, name, request, address, building, PO), buildings, contracts; max 12; arrows/Enter | shell.tsx `CommandSearch` |
| Shell | Header › "New quote" | action | → /quotes/new | shell.tsx |
| Shell | Header › Notifications bell | output | See In-app notifications table | notifications.tsx |
| Shell | Header › What's new | output | Changelog dialog filtered by audience (tech/office/management); dot when unread; seen date per device | whats-new.tsx |
| Shell | Header › keyboard shortcuts | action | ⌘K or / Search; n New quote; g+t/d/w/q/i/m/r/k/s/j go to page; ? help | wave8.tsx `Hotkeys` |
| Shell | Header › theme toggle | action | system → light → dark (localStorage) | shell.tsx `ThemeToggle` |
| Shell | Persona menu › "View as (demo)" | action | Demo: switch persona; API: "Signed in as {email}" | shell.tsx `PersonaSwitch` |
| Shell | Persona menu › "Reset demo data" | action | API: confirm "Reset shared demo data for everyone?"; settings.edit; refused on live system | shell.tsx; POST `/api/admin/reset` |
| Shell | Persona menu › "Download my data" | action | JSON export of own personal data | privacy.tsx; GET `/api/privacy/person/:id` |
| Shell | Persona menu › "Sign out" | action | Confirms if offline outbox has unsent records | shell.tsx |
| Shell | Offline banner | output | "No connection." / "Back online — sending changes…" with queued count | shell.tsx |
| Shell | Test copy banner | output | "Test copy of {company} — changes here don't touch live work. Emails and phone notifications are switched off." | shell.tsx |
| Shell | Trial / read-only banner | output | Trial ≤7 days: "Free trial: n days left. Choose a plan"; read-only: "Your free trial has ended./The subscription is not active. The system is read-only — choose a plan" | tenancy.tsx `TenantBanner` |
| Shell | Toasts | output | Green notice / red error toasts with Dismiss | shell.tsx |
| Shell | Forced password change | rule | User with mustChange sees "Choose your password" screen only | shell.tsx; account.tsx `ForcePassword` |
| Shell | Forced 2FA | rule | must2fa → "Set up two-step sign-in" screen only | shell.tsx; account.tsx `Force2FA` |
| Shell | Customer redirect | rule | Customer role always redirected to /portal | shell.tsx |
| Shell | Record view tracking | rule | Opening a record card logs one "view" per user/record per 10 min | activity.tsx `ViewTracker`; POST `/api/activity/view` |
| Shell | Service worker / push keep-alive | rule | Registers sw.js in production; re-subscribes push on rotation | shell.tsx; device.tsx |

## Customer portal (src/app/portal/page.tsx)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Portal | Portal › load | rule | Customer sees own org; staff preview any org via ?org | portal/page.tsx; GET `/api/portal` |
| Portal | Portal › header | output | Logo, company name, "Customer portal"; customer: "My data", "Sign out"; staff: "Back to Plenum" | portal/page.tsx |
| Portal | Portal › "Staff preview" org select | filter | Staff choose org (excludes Subtrade); "Only customers can approve." | portal/page.tsx |
| Portal | Portal › summary | output | Org name; "{n} quote(s) waiting for your decision." or "Nothing waiting for you right now." | portal/page.tsx |
| Portal | Portal › tabs | filter | "Service requests", "Quotes" (default), "Service reports", "Invoices" with counts | portal/page.tsx |
| Portal | Service requests › list | column | #id, status pill, building, request, "Update {date}: …" public notes, date, "visit {date}" | portal/page.tsx `Requests` |
| Portal | Service requests › status mapping | rule | Unassigned→Received, Assigned→Scheduled, Responding→Technician on the way, Incomplete→Follow-up needed, else Completed | portal.ts `buildPortal` |
| Portal | "Request service" | action | Customers only; opens form | portal/page.tsx |
| Portal | Request form › Building | field | Select of org's buildings; default first; server: must belong to org | portal/page.tsx; portal API |
| Portal | Request form › "What's the problem?" | field | Textarea; required 5–2000 chars | portal/page.tsx; server.ts |
| Portal | Request form › "How urgent?" | field | High "Urgent: no heat, no water, leak" / Medium "Soon: this week" (default) / Low "Whenever convenient" | portal/page.tsx |
| Portal | Request form › "Preferred time / access" | field | Text, optional, ≤200 | portal/page.tsx; server.ts |
| Portal | Request form › "Your name" | field | Required ≥2 chars | portal/page.tsx; server.ts |
| Portal | Request form › "Phone for the technician" | field | Optional, ≤40 | portal/page.tsx; server.ts |
| Portal | Request form › "Send request" / Cancel | action | Creates WO (Billable, Firm Price, Primary Tech Holding, Property Contact = requester, history note "Service request submitted on portal…"); flash "Request #{id} received…"; push to office "New service request: {building}" | POST `/api/portal/requests` |
| Portal | Request › contract rule | rule | Uses building's active Service contract (else any active); none → "No active service agreement for this building. Please call our office." | server.ts |
| Portal | Quotes › card | output | Quote #, status pill ("Awaiting your decision"/Approved/Declined), building, address, sent date, valid until/expired, "Your request", "What we recommend", Equipment | portal/page.tsx `QuoteCard` |
| Portal | Quotes › lines | column | "Labour — {h} h" + each quoted material × qty with sell amount; Subtotal, GST n%, Total CAD | portal.ts; portal/page.tsx `Totals` |
| Portal | Quotes › footnote | output | "Estimate…"/"Firm price for the scope above." + hard-coded "Valid 30 days." | portal/page.tsx |
| Portal | Quotes › shown statuses | rule | Only QOs Sent/Approved/Declined; Sent first | portal.ts |
| Portal | Quote decision › "Your full name" | field | Required ≥2 chars | portal/page.tsx; portal.ts `decideQuote` |
| Portal | Quote decision › "Comment (optional)" | field | Text, stored ≤500 in history | portal/page.tsx; portal.ts |
| Portal | Quote decision › Approve / Decline | action | Customer only; Approve disabled if expired; sets quoteStatus, history "Quote approved/declined on portal by {name}"; push to office "Quote #{id} approved/declined by customer"; flash | POST `/api/portal/quotes/:id/decision` |
| Portal | Quote decision › rules | rule | Must be Sent; expiry checked against validUntil (Vancouver date); decision approve/decline only | portal.ts |
| Portal | Print / PDF | action | Prints the single card (quote, report, invoice) | portal/page.tsx `PrintBtn` |
| Portal | Service reports › card | output | WO #, building, address, completed date, Request, Work performed, "Signed on site" (image, name, date), "Notes from our team" (Public notes), photo thumbs, technicians (first names), hours, equipment | portal/page.tsx; portal.ts |
| Portal | Service reports › inclusion | rule | WO Complete/Closed with non-empty workPerformed; files only those marked public | portal.ts; server.ts |
| Portal | Service reports › file download | action | Public file of own org only | GET `/api/portal/files/:id` |
| Portal | Invoices › card | output | "Invoice"/"Progress invoice" #, Paid/Due pill, building, date, WO #, PO; lines kind/description/amount; totals | portal/page.tsx |
| Portal | Invoices › inclusion | rule | Only status Sent or Paid | portal.ts |
| Portal | "My data" | action | Downloads customer's own data (org-scoped WOs) | privacy.tsx; GET `/api/privacy/person/:id` |
| Portal | Permission | permission | Decisions/requests customers only (403 otherwise); costs and internal notes not exposed | server.ts |

## Email (src/components/email.tsx, mailer.ts)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Email | WO/Quote › "Email" button | action | Opens composer; hidden in demo and without office.records | email.tsx `EmailButton` |
| Email | Composer › provider warning | output | "No email provider is set up yet: the message is recorded but not delivered." | email.tsx |
| Email | Composer › Type | field | Quote (QO) / Service report (WO) / Invoice (WO with non-draft invoice) / Message; default by record | email.tsx |
| Email | Composer › Invoice | field | Select non-cancelled, non-draft invoices "#id · date · subtotal" (Invoice type only) | email.tsx |
| Email | Composer › To | field | Checkboxes of contacts from roles (Quote/Invoice/Property/Key/PO#/Copy To) + org and parent-org contacts; preselect preferred role | email.tsx |
| Email | Composer › "Other addresses" | field | Comma/space separated | email.tsx |
| Email | Composer › Subject | field | Prefilled; required | email.tsx |
| Email | Composer › Message | field | Prefilled draft; required; ≤10,000 | email.tsx; server.ts |
| Email | Draft "Quote" | output | Subject "Quote #{id} – {site}"; quote template intro or "Our quote… {total} plus GST", Scope, portal note | email.tsx |
| Email | Draft "Invoice" | output | Subject "Invoice #{id} – {site} (WO #{wo})"; subtotal + GST = total, payment terms | email.tsx |
| Email | Draft "Service report" | output | Subject "Service report – {site} – WO #{id}"; request, work performed, recommended, time on site | email.tsx |
| Email | Draft "Message" | output | Subject "{site} – WO #{id}", greeting only | email.tsx |
| Email | Composer › Send / "Record (not sent)" | action | Sends; adds WO history "Emailed — …" or "Email recorded, not sent (no provider)" | POST `/api/mail/send` |
| Email | Send › server rules | rule | 1–10 To, ≤10 Cc, valid addresses, kind quote/invoice/report/note/test, invoice must be on WO, daily limit (MAIL_DAILY_LIMIT default 300) → 429 | server.ts; mailer.ts |
| Email | Send › footer | output | Appends "{company} · phone · email" + "View and approve online: {APP_URL}/portal"; Reply-To = sender | server.ts |
| Email | Send › permission | permission | office.records ("Only the office can send email") | server.ts |
| Email | Mail log | rule | Every message (sent/not-sent/failed) stored in mail_log per company | mailer.ts |
| Email | Test copy / no provider | rule | Test copy: never sent ("Test copy: emails are switched off"); no provider: "not-sent" | mailer.ts |
| Email | Provider | rule | POSTMARK_TOKEN or RESEND_API_KEY; MAIL_FROM required; HTML from plain text | mailer.ts |
| Email | Settings › Email section | output | Provider status "Sending through {Postmark/Resend} as {from}. n of limit sent in the last 24 hours." | email.tsx `MailSettings`; GET `/api/mail/status` |
| Email | Settings › "Send me a test" | action | Sends "Plenum test message" to own address | POST `/api/mail/send` (kind test) |
| Email | Settings › email log | column | When, To, Subject, By, Status (not sent/sent/failed — error); last 200 | email.tsx; GET `/api/mail/log` |
| Email | Settings › Email permission | permission | office.records | email.tsx; server.ts |

## Automatic emails (automail.ts; Settings › Automatic emails)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Automail | Scheduler | rule | Runs 90 s after start then hourly for all non-cancelled tenants; skipped if no provider; stops at daily limit; failed sends retried next hour | server.ts `main`; automail.ts `runAutoMail` |
| Automail | "Quote follow-up" | field | Checkbox; hint uses quoteFollowUpDays (default 7) | email.tsx `AutoEmailSettings` |
| Automail | Quote follow-up trigger | rule | Open QO Sent, quoteSentAt older than N days, not yet followed up → Quote/Property/Key Contact; subject "Following up: quote #{id} – {site}"; marks autoFollowUpAt | automail.ts |
| Automail | "Visit reminder" | field | Checkbox | email.tsx |
| Automail | Visit reminder trigger | rule | WO (not closed/on hold) with Primary Tech/Team Leader Assigned/Responding starting tomorrow (Vancouver) → Property/Key Contact; "Visit tomorrow – {site} (WO #{id})"; marks visitReminderFor | automail.ts |
| Automail | "Status emails to the customer" | field | Checkbox; turning on stamps statusSince (only newer WOs) | email.tsx |
| Automail | Status email trigger | rule | WO derived status Assigned → "Scheduled – {site} (WO #{id})"; Complete → "Work completed – {site} (WO #{id})"; once per status (statusMailed) | automail.ts |
| Automail | "Unassigned work alert" | field | Checkbox | email.tsx |
| Automail | "Send the alert to" | field | Address list (≤10), validated on blur "Not an email address: …" | email.tsx |
| Automail | "After (days)" | field | Number 1–30, default 2 | email.tsx |
| Automail | Unassigned alert trigger | rule | Daily from 07:00 Vancouver, once per day (audit marker): open unassigned WOs older than N days, max 50 listed; subject "{n} work order(s) unassigned for over {d} day(s) – {company}" | automail.ts |
| Automail | "Weekly summary" | field | Checkbox | email.tsx |
| Automail | "Send the weekly summary to" | field | Address list (≤10), validated on blur | email.tsx; server.ts |
| Automail | Weekly summary trigger | rule | Monday from 07:00 Vancouver, once per ISO week: open WOs (unassigned, done-not-closed), quotes waiting, invoiced last 7 days, open safety issues; "Weekly summary – {company} – week of {date}" | automail.ts |
| Automail | "Show what would be sent now" | action | Preview list (subject, to, message) or "Nothing is due right now." | GET `/api/mail/auto/preview` |
| Automail | Sent marker | output | Successful WO email adds history "Email Sent" by "Plenum" ("Automatic email — …") | automail.ts |
| Automail | Permission | permission | Section: settings.edit; preview API: office.records | email.tsx; server.ts |
| Automail | Validation gap | rule | Server validates only quoteFollowUp/visitReminder/weeklyReport booleans and weeklyTo; statusEmails/staleAlert/staleTo/staleDays not validated server-side | server.ts `PUT /api/settings` |
| Automail | Test copy | rule | autoEmail cleared in test copy settings | testcopy.ts |

## Push notifications (push.ts, notify.ts; Settings › This device)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Push | "New assignment: {WO #/Quote #} · {place}" | rule | To person newly put on a tech role (Primary/Secondary Tech, Team Leader, Internal, Service Coordinator), not the actor; open WOs only | push.ts `woEvents` |
| Push | "Visit moved: …" | rule | To assignee when role start changes | push.ts |
| Push | "Please confirm: …" | rule | To assignee when confirmRequestedAt set and not confirmed | push.ts |
| Push | "Part ordered: {item}" | rule | Material status → Ordered* to its person or the job's techs | push.ts |
| Push | "Ready for pickup: {item}" | rule | Status Office Received / Tech to Pickup | push.ts |
| Push | "Part needed: {item}" | rule | Office to Order, or new Tech to Order → office | push.ts |
| Push | "Alert on …" | rule | New Note flagged Alert → watchers + techs on the job | push.ts |
| Push | "New service request: {building}" | rule | Portal request → office (dispatcher, coordinator, manager roles) | server.ts; notify.ts `notifyOffice` |
| Push | "Quote #{id} approved/declined by customer" | rule | Portal decision → office | server.ts |
| Push | "Time off request: {who}" / "Time off approved/rejected" | rule | New request → office; decision → the person | notify.ts `notifyTimeOff` |
| Push | "Safety issue reported…/Issue reported…" / "Issue assigned to you…" | rule | New Safety/High issue → office; owner change → owner | notify.ts `notifyIssue` |
| Push | Delivery | rule | Web Push (VAPID, aes128gcm), TTL 1 day; expired subs deleted; disabled users skipped; never from test copy | push.ts; notify.ts |
| Push | This device › App | action | "Install Plenum" (install prompt) or install instructions; "Running as an installed app." | device.tsx `DeviceCard` |
| Push | This device › "Turn on notifications" | action | Browser permission, subscribe, then sends test | POST `/api/me/push`, POST `/api/me/push/test` |
| Push | This device › "Send test" / "Turn off" | action | Test: "Plenum notifications are on"; Off unsubscribes this device | POST `/api/me/push/test`; DELETE `/api/me/push` |
| Push | This device › states | output | On / blocked in browser / iOS needs Home Screen install / unsupported | device.tsx |
| Push | Subscription validation | rule | https endpoint on Google/Mozilla/Apple/Windows push hosts (prod) | push.ts `endpointAllowed` |
| Push | This device › "My visits in my calendar" | output | Personal ICS link (read-only field) with Copy, "Add to Google Calendar", "Add to Outlook", "Apple Calendar" | device.tsx; GET `/api/me/calendar` |
| Push | Calendar › "New link" | action | Confirm "Make a new link? The old one stops working…"; regenerates token | POST `/api/me/calendar` |
| Push | Calendar feed | output | Token URL, staff only, my scheduled visits, cache 5 min | GET `/api/calendar/:token` |

## In-app notifications (src/components/notifications.tsx)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Notify | Bell › list | output | Derived from current data per persona, newest first, max 30; unread count badge (9+); "Nothing needs your attention." | notifications.tsx |
| Notify | Bell › "Mark all read" / click item | action | Seen ids kept in localStorage (per browser, last 500) | notifications.tsx |
| Notify | "Safety check: {tech} on site … for over {h} h with no update" | rule | Office; Responding beyond safetyCheckHours with no history | notifications.tsx |
| Notify | Quote follow-up ("Follow up quote…", "…expires…", "…expired…", "…still in {status} after 5+ days") | rule | Coordinator/manager/ceo or the quote's Primary Tech; uses quoteFollowUpDays | notifications.tsx; logic.ts `quoteFollowUp` |
| Notify | "Watching #{id}: …" | rule | Last 5 history entries in 7 days on watched WOs, by others | notifications.tsx |
| Notify | "Quote #{id} approved/declined on portal" | rule | Office; portal history within 7 days | notifications.tsx |
| Notify | "Please confirm your visit" / "Visit not confirmed yet" | rule | Tech: own unconfirmed; dispatcher: unconfirmed within 48 h | notifications.tsx |
| Notify | "New portal request #{id}" | rule | Dispatcher; unassigned online requests | notifications.tsx |
| Notify | "Pricing overdue on quote #{id}" | rule | Coordinator/manager; Pricing with past pricingAlertAt | notifications.tsx |
| Notify | "{role} declined on #{id} · reassign" | rule | Dispatcher | notifications.tsx |
| Notify | "You're booked: …" | rule | Tech; own Assigned roles from yesterday on | notifications.tsx |
| Notify | "GP {n}% on #{id}" | rule | Manager/ceo; billable WO below margin threshold | notifications.tsx |
| Notify | "Contract #{id} at {n}% of budget" | rule | Manager/ceo; ≥90% of budget | notifications.tsx |
| Notify | "Safety: {name} closed the day NOT safe" | rule | Office; today's day-done not safe | notifications.tsx |
| Notify | "Overdue/Due today: {task}" | rule | My open tasks due ≤ today | notifications.tsx |
| Notify | "Invoice {id} waiting for your review" | rule | Manager/ceo; Review Reqd | notifications.tsx |

## Settings (src/app/settings/page.tsx)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Settings | Header | output | Read-only note "Only the Coordination Manager or CEO can change these." without settings.edit | settings/page.tsx |
| Settings | Taxes & margin › "PST on purchased materials" | field | %, default 7; server 0 ≤ x < 1 | settings/page.tsx; server.ts |
| Settings | Taxes & margin › "GST on invoices" | field | %, default 5 | settings/page.tsx |
| Settings | Taxes & margin › "GP% alert threshold" | field | %, default 20 | settings/page.tsx |
| Settings | Internal labour cost › "Journeyman" | field | $/h, default 58; server 0–999 | settings/page.tsx; server.ts |
| Settings | Internal labour cost › "Apprentice" | field | $/h, default 34 | settings/page.tsx |
| Settings | Internal labour cost › "Office" | field | $/h, default 40 | settings/page.tsx |
| Settings | "Save settings" | action | Saves taxes, margin, labour cost; "Saved" | PUT `/api/settings` |
| Settings | Taxes/labour permission | permission | Fields disabled and save hidden without settings.edit | settings/page.tsx |
| Settings | Notes & quotes › "Note templates (one per line)" | field | ≤30 lines, ≤300 chars each; chips on WO note box | wave6.tsx `OfficeDefaults`; server.ts |
| Settings | Notes & quotes › "Quote valid for (days)" | field | Integer 1–365, default 30 | wave6.tsx; server.ts |
| Settings | Notes & quotes › "Chase sent quotes after (days)" | field | Integer 1–90, default 7 | wave6.tsx; server.ts |
| Settings | Notes & quotes › "Safety check after (hours)" | field | 1–24, default 4 | wave6.tsx; server.ts |
| Settings | Notes & quotes › Save | action | Disabled when out of range; settings.edit | wave6.tsx; PUT `/api/settings` |
| Settings | Company & documents › Company name, Phone, Address, Email, GST registration, Payment terms, Footer line | field | Text; name required; server: name/address ≤200, phone ≤40, gstNo ≤60, terms ≤300, email ≤120, footer ≤300 | wave7.tsx `CompanySettings`; server.ts |
| Settings | Company › "Dispatch zones (one per line)" | field | ≤30, ≤80 chars; deduped | wave7.tsx; server.ts |
| Settings | Company › "Business units (one per line)" | field | ≤20 | wave7.tsx; server.ts |
| Settings | Company › "Equipment types" | field | ≤200 | wave7.tsx; server.ts |
| Settings | Company › "Manufacturers" | field | ≤200 | wave7.tsx; server.ts |
| Settings | Company › "GL account per invoice line" | field | One code per line kind (Labour, Parts, Per Agreement, Retainer, Truck Charge, Work Noted Above, Progress, Holdback, Less previous billing, Holdback release); ≤20 chars | wave7.tsx; server.ts |
| Settings | Company › Save | action | settings.edit; disabled if no name | wave7.tsx; PUT `/api/settings` |
| Settings | Document templates › "New template" | action | Opens editor | doc-templates.tsx `DocTemplatesSettings` |
| Settings | Template › Name | field | Required, ≤120 (server) | doc-templates.tsx; rules.ts `docTemplateError` |
| Settings | Template › Document / Section | field | Doc kind and slot (DOC_SLOTS); must match | doc-templates.tsx |
| Settings | Template › Text | field | Required, ≤8000; merge fields {…} listed | doc-templates.tsx; rules.ts |
| Settings | Template › "Use by default" | field | Checkbox | doc-templates.tsx |
| Settings | Template › "Only for business unit" / "Only for contract type" | field | Any / unit; Any / Service, Maintenance, Installation | doc-templates.tsx |
| Settings | Template › "Save template" / Cancel | action | Saves | PUT `/api/simple/doctemplates/:id` |
| Settings | Template list › edit / delete | action | Delete confirm "Delete template "{name}"?" | DELETE `/api/simple/doctemplates/:id` |
| Settings | Document templates permission | permission | office.records (client and server) | doc-templates.tsx; server.ts |
| Settings | Closed accounting period › "Close through" | field | Date ≤ today; default last month end | period-lock.tsx |
| Settings | "Close books" | action | Confirm "Close the books through {d}?…"; locks time and invoices ≤ date | period-lock.tsx; PUT `/api/settings` |
| Settings | "Reopen" | action | Confirm "Reopen all closed periods?…"; clears booksClosedThrough | period-lock.tsx; PUT `/api/settings` |
| Settings | Closed period permission | permission | settings.edit | period-lock.tsx |
| Settings | Email / Automatic emails | output | See Email and Automatic emails tables | email.tsx |
| Settings | Assistant (AI) › "Turn on the assistant for everyone on staff" | field | Checkbox (aiEnabled); shows "{used} of {limit} requests in the last 24 hours · {model}"; needs ANTHROPIC_API_KEY | assistant.tsx `AssistantSettings`; GET `/api/ai/status` |
| Settings | Assistant permission | permission | settings.edit | assistant.tsx |
| Settings | Import data › "Open import" | action | → /import (settings.edit) | settings/page.tsx; POST `/api/import` |
| Settings | Access groups | output | See Admin & security › Access groups | wave7.tsx |
| Settings | QuickBooks Online export › "Date format in QuickBooks" | field | dd/MM/yyyy (default), MM/dd/yyyy, yyyy-MM-dd | qbo.tsx `QboSettings` |
| Settings | QBO › "Tax code for GST lines" | field | Required, default "GST", ≤40 | qbo.tsx; server.ts |
| Settings | QBO › "Payment terms (days)" | field | Default 30 | qbo.tsx |
| Settings | QBO › "Product/Service per invoice line type" | field | Per line kind; blank = line type | qbo.tsx |
| Settings | QBO › "Bill terms (days)", "Tax code (GST + PST)", "Tax code (PST-exempt lines)" | field | Defaults 30, "GST/PST BC", "GST" | qbo.tsx |
| Settings | QBO › "Expense account per material type" | field | Blank = "Job Materials" | qbo.tsx |
| Settings | QBO › Save / permission | action | settings.edit | qbo.tsx; PUT `/api/settings` |
| Settings | "Users & staff" › "Open Admin" | action | Link (users.manage, API mode) | settings/page.tsx |
| Settings | My password › Current / New (min 10 characters) / Repeat new | field | New ≥10, must match, differ from current | account.tsx `MyPassword` |
| Settings | My password › "Change password" | action | Signs out other devices (token_version++); audit "password changed" | POST `/api/me/password` |
| Settings | Two-step sign-in | output | See Login & 2FA table | account.tsx `TwoFactorCard` |
| Settings | This device | output | See Push table | device.tsx |
| Settings | Usage · last 30 days | output | Changes per day bars; By user; By record type; Last sign-in (audit.view) | admin-tools.tsx `UsageMetrics`; GET `/api/metrics` |
| Settings | Activity log | column | When, Who, What (kind #id), Action; last 200 (audit.view) | account.tsx `AuditLog`; GET `/api/audit` |

## Admin (src/app/admin/page.tsx)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Admin | Page gate | permission | users.manage; demo mode shows "User administration works with the live server…" | admin/page.tsx |
| Admin | Subscription | output | Plan, Status (Read-only / Trial · n days left / status), Staff logins used/seats, Workspace slug | tenancy.tsx `Subscription`; GET `/api/billing` |
| Admin | Subscription › plan cards "Choose" | action | Starter (5), Team (15), Business (unlimited); disabled while no payment provider ("contact the Plenum team") | tenancy.tsx |
| Admin | Security policy › "Require two-step sign-in for" | field | Nobody (optional for everyone) / Managers and CEO / All office staff / Everyone, including techs and customers | admin/page.tsx `SecurityPolicy` |
| Admin | Security policy › Save | action | Saves require2fa; server needs settings.edit (section visible with users.manage) | PUT `/api/settings` |
| Admin | Go live | output | Live: "Live system. Demo data and demo accounts are removed…"; else steps 1–4 and demo login count | admin/page.tsx `GoLive`; GET `/api/admin/status` |
| Admin | Go live › "Confirmation" | field | Must equal "DELETE DEMO DATA"; disabled when signed in as demo account | admin/page.tsx |
| Admin | "Delete demo data and go live" | action | Deletes demo users, all entities except settings and persons with logins, versions, files, audit; sets production | POST `/api/admin/go-live` |
| Admin | Go live permission | permission | users.manage AND settings.edit | server.ts |
| Admin | Test copy | output | Explanation; "Current copy made {date} · sign in as {email}"; hidden inside a copy | admin/page.tsx `TestCopy`; GET `/api/admin/test-copy` |
| Admin | "Make a test copy" / "Refresh test copy" | action | Refresh confirm "Replace the test copy…Everything done in the old copy is lost."; copies all entities, re-encrypts secure notes, clears autoEmail, creates login name+test@ with same password; audit make-test-copy; msg "Copied n records. Sign in as …" | POST `/api/admin/test-copy`; testcopy.ts |
| Admin | "Delete test copy" | action | Confirm "Delete the test copy?"; wipes copy tenant; audit delete-test-copy | DELETE `/api/admin/test-copy` |
| Admin | Test copy rules | rule | One per company; not copied: files, activity log, record history, push subs; no email/push from copy | testcopy.ts |
| Admin | Test copy permission | permission | Client settings.edit; server users.manage AND settings.edit | admin/page.tsx; server.ts |
| Admin | Staff › list | column | Name, Title, Group, Skills, Flags (sends quotes · self-schedules), Edit | admin/page.tsx `Staff` |
| Admin | Staff › "Add staff member" / Edit | action | Opens editor | admin/page.tsx |
| Admin | Staff › "Full name *" | field | Required ≥2 (server ≤80) | admin/page.tsx; server.ts |
| Admin | Staff › Title | field | Optional, placeholder "e.g. Refrigeration Mechanic" | admin/page.tsx |
| Admin | Staff › Group | field | Journeyman (default) / Apprentice / Office; sets labour cost and billing rate | admin/page.tsx; server.ts |
| Admin | Staff › Email, Phone | field | Optional | admin/page.tsx |
| Admin | Staff › "Can send quotes", "Can self-schedule" | field | Checkboxes, default off | admin/page.tsx |
| Admin | Staff › Skills | field | Checkboxes from skills in use | admin/page.tsx |
| Admin | Staff › Save / Cancel | action | Initials derived; new id = max+1 | PUT `/api/records/staff/:id` (users.manage) |
| Admin | Logins › list | column | Email, Person (+org), Role, Access, 2-step (On/Off), Last sign-in, Status (Disabled / Temp password / Active) | admin/page.tsx `Logins`; GET `/api/users` |
| Admin | Logins › Role select | action | Staff roles only (Dispatch, Service Coordinator, Senior Tech, Coordination Manager, CEO); can't drop own management role; customer↔staff not convertible | PUT `/api/users/:id` |
| Admin | Logins › Access select | action | "Role defaults" or an access group | PUT `/api/users/:id` (groupId) |
| Admin | Logins › 2-step "reset" | action | Confirm "Reset two-step sign-in for {email}?…"; clears TOTP, signs out; audit "2FA reset by admin" | PUT `/api/users/:id` (reset2fa) |
| Admin | Logins › "New temporary password" | action | Confirm "Give {email} a new temporary password?…"; must change at next sign-in; signs out | PUT `/api/users/:id` (password) |
| Admin | Logins › Enable / "Disable (keeps history)" | action | No confirm; can't disable yourself; signs out | PUT `/api/users/:id` (disabled) |
| Admin | Logins › "Delete login" | action | Confirm "Delete the login {email}? The person's records and history stay."; can't delete yourself | DELETE `/api/users/:id` |
| Admin | Temporary password panel | output | Shown once with Copy/Done; "Give it to the person directly (not by email)." Format Xxxxxx-9999-xxxx | admin/page.tsx `Shown` |
| Admin | New login › Email | field | Required, pattern x@y | admin/page.tsx; server.ts |
| Admin | New login › Role | field | Staff roles + "Customer (portal)"; default Senior Tech | admin/page.tsx |
| Admin | New login › "Staff member" / "Customer contact" | field | Persons of matching kind without a login; required | admin/page.tsx; server.ts |
| Admin | New login › Organization | field | Customer role only; required | admin/page.tsx; server.ts |
| Admin | "Create login" | action | Temp password generated client-side; must_change=true; 409 "Email already exists" | POST `/api/users` |
| Admin | Seat limit | rule | Non-customer active logins capped by plan seats → 402 | server.ts |
| Admin | Errors | output | Open/Resolved toggle; message, App/Server, count × people, last seen, URL; details (first seen, build, agent, stack) | monitor-ui.tsx `ErrorsPanel`; GET `/api/errors` |
| Admin | Errors › "Resolved" / "Reopen" | action | Toggles resolved_at; reopens automatically if it recurs | PUT `/api/errors/:id` |
| Admin | Errors permission | permission | audit.view | admin/page.tsx; server.ts |
| Admin | Access groups (Settings page) › matrix | column | Rows = each permission label; read-only ✓ columns dispatcher, coordinator, tech, manager; one checkbox column per custom group | wave7.tsx `AccessGroups` |
| Admin | Access groups › permission checkbox | field | Toggle permission for the group | wave7.tsx |
| Admin | Access groups › "remove" | action | Removes group column (unsaved until Save; no confirm) | wave7.tsx |
| Admin | Access groups › "New group" | field | Name, placeholder "e.g. Senior dispatcher"; id slug derived, duplicates ignored | wave7.tsx |
| Admin | Access groups › "Start from" | field | dispatcher (default) / coordinator / tech / manager — copies that role's defaults | wave7.tsx |
| Admin | Access groups › "Add group" | action | Adds column | wave7.tsx |
| Admin | Access groups › "Discard" / "Save groups" | action | Save enabled when changed; "Saved" | PUT `/api/settings` (accessGroups) |
| Admin | Access groups › validation | rule | ≤30 groups; id [a-z0-9-] ≤40; name 1–60; perms must be known keys; assigning unknown group → 400 | server.ts |
| Admin | Access groups › visibility | permission | users.manage | wave7.tsx |

## Platform (src/app/platform/page.tsx)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Platform | Gate | permission | Platform owner (PLATFORM_ADMINS env emails) only | platform/page.tsx; server.ts `platformOnly` |
| Platform | Companies (n) | column | Company (+slug · #id · demo data), Plan, Status, Trial ends, Staff (/seats), Work orders, Last activity, Created | tenancy.tsx `PlatformConsole`; GET `/api/platform/tenants` |
| Platform | Plan select | action | Free trial / Starter / Team / Business; saves on change | PUT `/api/platform/tenants/:id` |
| Platform | Status select | action | trialing / active / past_due / suspended / canceled | PUT `/api/platform/tenants/:id` |
| Platform | Trial ends date | action | Sets trial end 23:59:59Z or clears | PUT `/api/platform/tenants/:id` |
| Platform | Seats | rule | API accepts seats (positive int or null); no UI control | server.ts |
| Platform | "Open errors, all companies" | output | Unresolved errors across tenants with company | monitor-ui.tsx `PlatformErrors`; GET `/api/platform/errors` |

## Login, sign-up & two-step sign-in

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Login | Login › Email | field | Default dispatch@plenum.demo; datalist of 6 demo accounts | login/page.tsx |
| Login | Login › Password | field | Required | login/page.tsx |
| Login | Login › "Sign in" | action | Clears other user's cached data; customer → /portal else ?next or / | POST `/api/auth/login` |
| Login | Login rules | rule | 401 "Wrong email or password"; throttled per IP+email → 429 "…Try again in 15 minutes."; disabled → 403; audit "login"; session JWT 12 h | server.ts |
| Login | Company branding | output | Sub-domain slug shows company name on sign-in | GET `/api/tenant/:slug` |
| Login | Link "Start a free 14-day trial" | action | → /signup | login/page.tsx |
| Login | Sign-up › Company name, Your name, Work email, Password (min 10 characters) | field | Company/name 2–80, valid email ≤120, password ≥10; one email per system (409) | signup/page.tsx; POST `/api/signup` |
| Login | Sign-up rule | rule | Creates tenant (trial, 14 days), settings, Owner person (Office), manager login; ≤5 per IP per hour | server.ts |
| Login | 2FA step › Code | field | 6-digit TOTP or recovery code; min 6 chars | login/page.tsx |
| Login | 2FA step › "Sign in" / "Back" | action | Ticket valid 5 min; each code once; 6 wrong → 429 15 min; recovery code consumed + audit "recovery code used"; audit "login (2FA)" | POST `/api/auth/2fa` |
| Login | Two-step sign-in card › "Set up two-step sign-in" | action | Generates secret; shows QR + key | POST `/api/me/2fa/setup` |
| Login | Two-step › "Code from the app" + "Turn on" | action | Verifies code; returns 10 recovery codes (shown once) and new session; audit "2FA enabled" | POST `/api/me/2fa/enable` |
| Login | Two-step › recovery codes panel | output | "Save your recovery codes now — they are shown only once."; "Copy all", "I've saved them" | account.tsx |
| Login | Two-step › status | output | "On · n recovery codes left" | GET `/api/me/2fa` |
| Login | Two-step › "Password to turn it off" + "Turn off" | action | Requires password; refused when policy requires it for role; audit "2FA disabled" | POST `/api/me/2fa/disable` |
| Login | 2FA policy | rule | none / management (manager, ceo) / office (all but tech, customer) / all; affected users limited to /me and /bootstrap until set up | server.ts `requires2fa`; middleware |
| Login | Forced password screen | field | Temporary password, New password, Repeat new password; "Save and continue", "Sign out" | account.tsx `ForcePassword`; POST `/api/me/password` |

## Security — audit, user activity, privacy, encrypted data

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Security | Audit log rule | rule | Records create/update/delete/import/merge, logins, security events, views, reveals, privacy exports/anonymize, auto-mail markers | server.ts (audit inserts) |
| Security | User activity (Find › User Activity) | output | Advanced search entry "User activity" (audit.view); Entries / Stats toggle | activity.tsx `ActivitySearch` |
| Security | User activity › "Entity Type" | filter | Select of screens (Work Order / Quote, Building, … Login, Security) | activity.tsx `FIELDS` |
| Security | User activity › "Entity ID" | filter | Numeric | activity.tsx |
| Security | User activity › "Entity Name" | filter | Contains (name/tag/title/address/text) | activity.tsx; activity.ts |
| Security | User activity › "Activity Type" | filter | Created, Updated, Deleted, Viewed, Login, Security | activity.tsx |
| Security | User activity › "User" | filter | Email or person name contains | activity.ts |
| Security | User activity › "User Group" | filter | Role (Dispatch … CEO, Customer) | activity.tsx |
| Security | User activity › "Date" | filter | From – to (Vancouver days) | activity.tsx; activity.ts |
| Security | User activity › Search / Clear | action | Filters kept in URL | activity.tsx; GET `/api/activity` |
| Security | User activity › results | column | On Date, User (· role), Activity (· action), Screen, Entity Name (link), Entity ID (link); newest 500 default, max 2000 | activity.tsx; activity.ts |
| Security | User activity › CSV | output | On Date, User, Email, Activity, Action, Screen, Entity Name, Entity ID | activity.tsx |
| Security | User Activity Stats | column | Person × screen counts + Total; CSV with totals row | activity.tsx `StatsTable`; GET `/api/activity/stats` |
| Security | Privacy › own data download | action | JSON: footprint, accounts, devices, activity (≤2000), files; audit privacy-export; never password/2FA secrets | GET `/api/privacy/person/:id` |
| Security | Privacy › others' data | permission | users.manage to download anyone's; PrivacyPanel on People | server.ts; privacy.tsx |
| Security | Privacy › "Remove personal details" | action | Contacts only; confirm; anonymizes, closes portal logins; returns mentions to review | POST `/api/privacy/person/:id/anonymize` (users.manage) |
| Security | Site access codes (Buildings) | rule | AES-256-GCM encrypted; reveal logged "reveal-codes"; edit office.records, audit set/clear-codes | server.ts `/api/secure/building/:id`; secure.ts |
| Security | Encrypted WO notes | rule | Any staff adds; author or notes.private reads; each read logged "reveal-note" | server.ts `/api/secure/wo/:id/notes*` |
| Security | Record versions | output | Last 50 versions with who saved (office.records); private notes stripped | GET `/api/versions/:kind/:id` |
| Security | Error reporting | rule | Browser and server errors grouped; anonymous allowed; 30/min per IP | POST `/api/errors` |

## Advanced search (src/app/search/page.tsx, src/lib/search-defs.ts)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Search | Register chips / Classic "Find" select | filter | 16 registers (below) + "User activity" (audit.view) | search/page.tsx |
| Search | Filter types | rule | text = all words contained; ids = list/ranges "43012, 43018-43020"; select = exact; bool = Any/Yes/No; date/num = from–to | search-defs.ts `matches` |
| Search | Filter groups | filter | Main shown; others via "All {n} filters"/"Fewer filters" | search/page.tsx |
| Search | "Clear {n} filter(s)" / Classic "Search", "Clear" | action | Resets URL | search/page.tsx |
| Search | URL state | rule | e, f.{key}, sort, desc, g in query; legacy WO params mapped | search/page.tsx `LEGACY` |
| Search | "Include all history" | action | Loads archived WOs (≤5,000; date filters narrow); text ≥3 chars/customer/building also search archive (≤2,000) | search/page.tsx; GET `/api/archive` |
| Search | "Report by" | filter | Group by a groupable column; table of key, Count, summed columns, Total | search/page.tsx; search-defs.ts `groupRows` |
| Search | Column header sort | action | Toggle asc/desc | search/page.tsx |
| Search | Row selection | action | Checkboxes, select all shown; "Show only these", "Copy IDs", "Selected CSV", "Clear" | search/page.tsx |
| Search | CSV | output | All result rows, all columns; file plenum-{entity} | search/page.tsx |
| Search | Paging | filter | 100 rows; "Show more"; "Show max (2000)" | search/page.tsx |
| Search | Totals row | output | "Total (n)" with summed columns | search/page.tsx |
| Search | "Save search" | action | Prompt "Name this search"; confirm "Share this search with the team?"; overwrites own same name | search/page.tsx; PUT `/api/saved-searches/:id` |
| Search | Saved search chips | action | Open; "share"/"unshare" (owner); × remove (owner, or office.records for shared) | search/page.tsx; DELETE `/api/saved-searches/:id` |
| Search | Saved search rules | rule | Name ≤80, register, qs ≤4000; only owner changes; bootstrap returns own + shared; old localStorage searches migrated | server.ts |
| Search | "Copy link" | action | Copies current URL | search/page.tsx |
| Search | Work orders & quotes › filters | filter | ID(s); Text (request, work, notes, materials, PO, site); WO / Quote; Status; Business unit; Zone; Contract type; Service type; Bill type; Urgency; Estimate type | search-defs.ts `wo` |
| Search | Work orders & quotes › Where / People filters | filter | Customer; Building; Building / address; City; Equipment tag; Equipment type; PO #; Technician (assigned); Sales rep (contract); Logged time; Team leader; Has unassigned tech role; Caller | search-defs.ts |
| Search | Work orders & quotes › Flags / Money / Quote / Dates filters | filter | Open (work not finished); Callback; On hold; Price pending; Requested online; Invoice-only PM; From a maintenance profile; Has open alert note; Has pending note; Reading out of spec; All unit tasks done; Has labour; Has material; Material without cost; Complete but not invoiced; GP %; Quoted amount $; Actual sell $; Invoiced $; Quote follow-up; Quote sent; Created; Due; Visit scheduled | search-defs.ts |
| Search | Work orders & quotes › columns | column | ID, Kind, Created, Customer, Building, City, Contract type, Business unit, Request, Urgency, Status, Techs, Quoted (Σ), Sell (Σ), Invoiced (Σ), GP %, PO; default sort Created ↓ | search-defs.ts |
| Search | Roles assigned › filters | filter | Person; Role; Role status; Assigned to someone; Scheduled; Scheduled start; Date confirmation; Skill required; Instructions; WO ID(s); WO / Quote; Contract type; Customer; City; WO status | search-defs.ts `roles` |
| Search | Roles assigned › columns | column | WO, Person, Role, Status, Start, End, Hours (Σ), Customer, Building, Confirmed | search-defs.ts |
| Search | Time entries › filters | filter | Actual / estimated; Worker; Entry type; Work date; Note; Hours; Bill type; WO ID(s); Contract type; Business unit; Customer; WO status | search-defs.ts `time` |
| Search | Time entries › columns | column | Date, Worker, Type, Act/Est, Hours (Σ), WO, Customer, Contract type, Bill type, Note | search-defs.ts |
| Search | Material entries › filters | filter | Part / material; Actual / estimated; Type; Vendor; Worker; Status; Purchasing stage; ETA overdue; ETA; Order / PO #; Supplier invoice #; Supplier invoice date; Reconciled; Needs supplier invoice; Paid by company card; Exported to QuickBooks; Received; Received date; Missing cost; PST exempt; Extended cost $; WO ID(s); Contract type; Customer | search-defs.ts `material` |
| Search | Material entries › columns | column | WO, Material, Type, Act/Est, Qty (Σ), Unit cost, Ext cost (Σ), Vendor, Worker, Status, ETA, Supplier inv., Received, Customer | search-defs.ts |
| Search | Invoices & credits › filters | filter | Invoice #(s); Invoice / credit; Status; Progress billed; Invoice date; Amount $ (before tax); WO ID(s); Customer; PO #; Contract type; Business unit | search-defs.ts `invoice` |
| Search | Invoices & credits › columns | column | Invoice #, Date, Status, Kind, Customer, WO, Contract type, Subtotal (Σ) | search-defs.ts |
| Search | Equipment › filters | filter | ID(s); Tag; Equipment type; Manufacturer; Model; Serial #; Duplicate serial; Location / area; Refrigerant; Status; Filter size; Tonnage; Customer ref #; Filters; Belts; Year installed; Has work for next visit; Building; Customer; Last inspected | search-defs.ts `equipment` |
| Search | Equipment › columns | column | Tag, Type, Manufacturer, Model, Serial, Location, Building, Customer, Refrigerant, Filters, Belts, Tons (Σ), Status | search-defs.ts |
| Search | Buildings › filters / columns | filter | ID(s); Name / address; City; Customer; Has contract type; No active contract; Keys required; Zone; No map position — columns Building, Address, City, Customer, Units (Σ), Work orders (Σ) | search-defs.ts `building` |
| Search | Organizations › filters / columns | filter | ID(s); Name; Accounting code; Type; Parent; Has contract type; City — columns Organization, Type, Account code, Parent, Buildings (Σ), Work orders (Σ) | search-defs.ts `org` |
| Search | People › filters / columns | filter | ID(s); Name; Category; Group; Skill; Organization; Phone; Email; Has a role on any WO — columns Person, Category, Title, Group, Organization, Email, Phone, WOs (Σ) | search-defs.ts `person` |
| Search | Contracts › filters | filter | Contract ID(s); Business unit; Contract type; Service type; Customer; Building; Sales rep; Active; Locked rates; Rate template; PO required; All-inclusive; Card on file; Start date; End date | search-defs.ts `contract` |
| Search | Contracts › columns | column | Contract, Type, Service, Business unit, Customer, Buildings (Σ), Start, End, Status, Sales rep, Journeyman $/h | search-defs.ts |
| Search | History & notes › filters / columns | filter | Text; Type; Flag; Unresolved (pending / alert); By; Date; WO ID(s); Customer — columns Date, WO, Type, Flag, By, Text, Customer | search-defs.ts `note` |
| Search | Time off › filters / columns | filter | Vac ID; Worker; Start Date; End Date; Type; Vac Note; Created By; Created Date; Status — columns ID, Time Off For Worker, Type, Time Off Begin Date, Time Off End Date, Time Off Days (Σ), Note, Created, By, Status | search-defs.ts `timeoff` |
| Search | Procedures › filters / columns | filter | Proc ID; Proc Name; Entity Type; Entity ID; Done By; Created Date; Status — columns ID, Procedure Name, Entity Type, Entity, WO, Items Done, Created, By, Status | search-defs.ts `procs` |
| Search | Equipment types › filters / columns | filter | Equip Type Name; Has a procedure; Active units — columns Equipment Type, Active Units (Σ), Procedure, In Settings List | search-defs.ts `etypes` |
| Search | Filter definitions › filters / columns | filter | Filter ID; Filter Name; Filter Size; Filter Type; Filter Cost; Vendor — columns ID, Filter, Size, Type, Cost, Vendor, In Units (qty) (Σ) | search-defs.ts `filters` |
| Search | Belts › filters / columns | filter | Belt ID; Belt Name; Vendor — columns ID, Belt, Description, Cost, Vendor, In Units (qty) (Σ) | search-defs.ts `belts` |
| Search | Permission | permission | Registers computed from data already loaded (bootstrap); private notes stripped server-side without notes.private; User activity needs audit.view | search/page.tsx; server.ts |

## Knowledge base, Help, Features

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Knowledge | List › search box | filter | "Search titles and text" (title, body, tags contains) | knowledge/page.tsx |
| Knowledge | List › tag chips | filter | "All" + each tag with count | knowledge/page.tsx |
| Knowledge | List › rows | column | Pin icon, Title, body excerpt, tags · "updated {date} by {who}"; pinned first then newest | knowledge/page.tsx |
| Knowledge | "New article" | action | Office only → editor | knowledge/page.tsx |
| Knowledge | Editor › "Title *" | field | Required; server ≤200 | knowledge/page.tsx; server.ts |
| Knowledge | Editor › Text | field | Body; server ≤20,000 | knowledge/page.tsx; server.ts |
| Knowledge | Editor › "Tags (comma separated)" | field | Deduped, ≤20, each ≤40; building's exact name shows article on its WOs | knowledge/page.tsx; wave8.tsx `SiteArticles` |
| Knowledge | Editor › "Pin to top" | field | Checkbox | knowledge/page.tsx |
| Knowledge | Editor › Save / Cancel | action | Saves; URL → ?id= | PUT `/api/simple/articles/:id` |
| Knowledge | Article › Edit / Delete | action | Office only; delete confirm "Delete this article?" | DELETE `/api/simple/articles/:id` |
| Knowledge | Permission | permission | Client: Office (persona); server: office.records | knowledge/page.tsx; server.ts |
| Help | Role tabs | filter | Technician, Dispatcher, Service coordinator, Management, Customer (portal); default from persona; ?role= | help/page.tsx |
| Help | Guides | output | Static task guides with links per role | help/page.tsx `GUIDES` |
| Help | Sections | output | "Practice without touching real data", "Accessibility" (WCAG 2.1 AA), "Privacy (PIPEDA)" | help/page.tsx |
| Help | Customer guide wording | rule | Says "New request" but portal button is "Request service" (text mismatch) | help/page.tsx; portal/page.tsx |
| Features | Public page | output | 9 capability sections with bullet points; no sign-in needed | features/page.tsx |
| Features | "Book a walkthrough" | action | mailto hello@example.com | features/page.tsx |
| Features | "Sign in" / "Try the demo" | action | → /login | features/page.tsx |

## Gaps and notes (code-level)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Notes | Access groups › UI vs API permission | permission | Section shown with users.manage; save is PUT `/api/settings` which needs settings.edit (management keeps both; custom group with only users.manage would get 403) | wave7.tsx; server.ts |
| Notes | Security policy › UI vs API permission | permission | Same mismatch as access groups | admin/page.tsx; server.ts |
| Notes | Safety check alert | rule | Only client-side (bell + Technicians now); no server push or email | notifications.tsx; wave8.tsx |
| Notes | In-app notifications | rule | Not stored on server; computed per browser; read state per browser | notifications.tsx |
| Notes | Portal "Valid 30 days." | rule | Hard-coded text, independent of quoteValidDays setting | portal/page.tsx |
| Notes | Subscription "Choose" | action | No payment integration (disabled unless PAYMENT_PROVIDER set; then button has no handler — unclear) | tenancy.tsx |
