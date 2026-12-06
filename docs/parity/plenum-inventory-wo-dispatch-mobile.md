# Plenum inventory — Work orders & Quotes, Dispatch / Schedule, Technician mobile

Read-only code inventory for parity comparison against GamePlanPro. Source: `/home/user/plenum` (frontend, paths below relative to `src/`) and `/home/user/plenum-api/src` (API). Labels are as written in UI code. "Classic" = the GamePlanPro-style layout chosen with `LayoutSwitch` ("Modern" / "Classic (GPP)"), kept per device in localStorage `plenum-wo-layout`. Work orders and quotes are the same record (`WorkOrder.kind` = "WO" or "QO") and share one view page.

## Conventions, statuses and cross-cutting rules

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| All | Save path for WO/QO | rule | Every WO/QO edit is a local store patch, then auto-pushed as the whole record: PUT `/api/work-orders/:id` (versioned `_v`, 409 on conflict, offline outbox; offline WO edits rebased three-way onto server copy) | lib/store.ts `patchWO`; lib/api.ts `push`, `rebaseWorkOrder`; server.ts `PUT /api/work-orders/:id` |
| All | Server WO guard | rule | Each save runs `checkWorkOrder` + `guardPrivate` + `lockedTimeChange`; any error → 403 and client rolls back by re-pulling | server.ts `PUT /api/work-orders/:id`; rules.ts |
| All | Audit / versions | rule | Server `put()` stores a version per save (action "update"/"create"); versions listed on WO History ("Saved versions") | server.ts `put`, `GET /api/versions/work-orders/:id` |
| All | Push notifications on save | rule | After WO save: new assignment / visit moved / please confirm → assignee; part ordered / ready for pickup → tech; part to order → office; new Alert note → watchers + techs. Not for quotes or closed WOs | api push.ts `woEvents`; notify.ts `notifyWorkOrder` |
| All | Record numbering | rule | New WO/QO id = max existing id + 1 (client); name = "{building name}-{id}-WO" / "-QO" | lib/store.ts `createWorkOrder`, `createQuote` |
| All | Type code | rule | Shown as "(Type-Service-WO/QO)", first letters; Hydronics → "Y" e.g. "(S-H-WO)" | lib/logic.ts `typeCode` |
| All | WO status (derived) | rule | Not set directly. Closed flag → "Closed"; else from tech roles (Primary/Secondary Tech, Team Leader, Internal; excl. Service Coordinator) that have a person and are not Declined/Holding/Posted: none → Unassigned; all Complete → Complete; any Incomplete → Incomplete; any Responding → Responding; else Assigned | lib/logic.ts `deriveStatus` |
| All | WO status values | rule | Unassigned, Assigned, Responding, Incomplete, Complete, Closed | lib/types.ts `WOStatus` |
| All | Role status values | rule | Holding, Posted, Assigned, Declined, Responding, Incomplete, Complete | lib/types.ts `RoleStatus` |
| All | Quote status values | rule | Draft ("Draft"), Pricing ("Needs pricing"), Sent ("Sent · on portal"), Approved, Declined | lib/types.ts `QuoteStatus`; components/ui.tsx `QuoteStatusBadge` |
| All | Status change log | rule | When derived WO status changes, history gets Status entry "WO status A → B" (role status, complete all, schedule, remove role, close, reopen) | lib/store.ts `withStatusLog` |
| All | Role types | rule | Tech roles: Primary Tech, Secondary Tech, Team Leader, Internal, Service Coordinator. Contact roles: Invoice Contact, Key Contact, Property Contact, PO# Contact, Quote Contact, Copy To | lib/types.ts `RoleType`, `TECH_ROLES` |
| All | Bill types | rule | Billable, Non-Billable All-Inclusive, Non-Billable Warranty, Non-Billable Training, Non-Billable Other | lib/types.ts `BillType` |
| All | Urgency | rule | High, Medium, Low | lib/types.ts |
| All | Material types | rule | Equipment, Materials, Parts, Supplies, Tools, Subtrade, Quote Fee, Truck Charge, Other, Filters from Stock, Refrigerant Purchased, Refrigerant from Stock, Truck Stock Purchased, Truck Stock from Stock | lib/types.ts `MaterialType` |
| All | Material purchasing statuses | rule | Taken from Truck, Tech to Order, Office to Order, Ordered-Tech, Ordered-Office, Tech to Pickup, Tech Received, Office Received; stages to-order / ordered / pickup / received / untracked; first "Ordered*" stamps orderedAt, first received status stamps received date | lib/types.ts `MATERIAL_STATUSES`; lib/logic.ts `materialStage`, `withStatus` |
| All | Time types | rule | Regular, OT 1.5, OT 2.0, Call Out 1.5, Call Out 2.0 (rate multipliers 1/1.5/2/1.5/2) | lib/types.ts; lib/logic.ts `TIME_MULT` |
| All | Auto time split | rule | "Auto" time entry split into Regular/OT/Call Out by day, hours already logged that day and approved stat holidays | lib/logic.ts `splitHours`; lib/store.ts `addTimeAuto` |
| All | Economics | rule | Labour sell = hours × contract rate (Journeyman/Apprentice by person group) × multiplier; material sell = manual sellPrice or cost × (1+markup) (Subtrade→subtrade markup; Installation contract→installation markup; else material markup); cost +PST unless pstExempt; actual sell = invoiced when done, else max(T&M, invoiced); margin = (sell − cost+PST)/sell | lib/logic.ts `economics`, `materialSell`, `timeSell` |
| All | Margin threshold | rule | Default 20% (settings `marginThreshold`); below it margin shown red / "GP < 20%" filter | lib/logic.ts `MARGIN_THRESHOLD` |
| All | Closed accounting period | rule | Time entries dated on/before `booksClosedThrough` can't be added/changed/removed (client refuses with event, server 403 "Books are closed through …") | lib/logic.ts `lockedTimeChange`; lib/store.ts `patchWO` |
| All | Private notes | permission | History notes flagged Private stripped from GET/PUT responses for users without `notes.private`; such users can't add Private notes ("You are not allowed to write private notes") | rules.ts `stripPrivate`, `guardPrivate` |
| All | Tech role guard | permission | Without `schedule.others`: may change only own role rows; can't take someone else's assignment; can claim only Posted/Holding unassigned role; may add contact roles / Service Coordinator; self-schedule needs `person.canSelfSchedule` or `schedule.self`; can't remove others' roles | rules.ts `checkWorkOrder` |
| All | Close / reopen guard | permission | Changing `closed` needs `invoices.approve` ("You are not allowed to close/reopen work orders") | rules.ts `checkWorkOrder` |
| All | Quote send guard | permission | QO → Sent needs `person.canSendQuotes` or `quotes.send`; refused if any quoted material has no/zero cost | rules.ts `checkWorkOrder`, `missingCosts` |
| All | WO→QO guard | rule | "A work order cannot be turned back into a quote" | rules.ts `checkWorkOrder` |
| All | Invoice-only guard | rule | Invoice-only PM WOs: adding time or materials refused | rules.ts `checkWorkOrder` |
| All | Signature guard | rule | Signature = name ≤100, ISO time, PNG data URL ≤120 kB; can't change once WO closed | rules.ts `checkWorkOrder` |
| All | Persona gates (non-perm) | permission | Several UI elements check `persona !== "tech"` rather than a perm (noted per row) | various |
| All | Nav counts | output | Sidebar "Dispatch" badge = count of Unassigned WOs; "Quotes" badge = count of quotes in Pricing | components/shell.tsx `useCounts` |
| All | Hotkeys | action | g+w Work orders, g+q Quotes, g+d Dispatch, g+j My jobs; n = new quote | components/wave8.tsx `Hotkeys` |
| All | Global search | action | Header search matches WOs/quotes and links to `/work-orders/view?id=` | components/shell.tsx |
| All | Header "New quote" | action | Global header button → `/quotes/new` (all personas) | components/shell.tsx |

## Work orders list (`/work-orders`, Modern)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO | Work orders › page | rule | Title "Work orders", sub "Status is derived from the roles on each work order."; lists kind=WO only; Classic layout swaps to Classic search | app/work-orders/page.tsx |
| WO | Work orders › New work order | action | Link to `/work-orders/new`; hidden when persona = tech | app/work-orders/page.tsx |
| WO | Work orders › Open | filter | Chip with count; status ≠ Closed (default) | app/work-orders/page.tsx |
| WO | Work orders › Unassigned | filter | Chip; status Unassigned | app/work-orders/page.tsx |
| WO | Work orders › In progress | filter | Chip; status Assigned, Responding or Incomplete | app/work-orders/page.tsx |
| WO | Work orders › Ready to invoice | filter | Chip; status Complete | app/work-orders/page.tsx |
| WO | Work orders › GP < 20% | filter | Chip; Billable, actual sell > 0, actual margin < threshold | app/work-orders/page.tsx |
| WO | Work orders › On hold | filter | Chip; onHold true | app/work-orders/page.tsx |
| WO | Work orders › All | filter | Chip; everything incl. Closed (filter value "Closed" exists in code but no chip) | app/work-orders/page.tsx |
| WO | Work orders › Contract type | filter | Select "All contract types"/Service/Maintenance/Installation | app/work-orders/page.tsx |
| WO | Work orders › Filter by ID, building, PO, text | filter | Free text over id, customer request, building name/address, PO, org name | app/work-orders/page.tsx |
| WO | Work orders › URL state | rule | Filters mirrored to `?f=&q=&t=` and read on load | app/work-orders/page.tsx |
| WO | Work orders › saved view chips | filter | Bookmark chips for own + shared views (register "wo-list"); click applies f/q/t; "×" removes own view | app/work-orders/page.tsx; PUT/DELETE `/api/saved-searches/:id` |
| WO | Work orders › Save view | action | Prompt "Name this view"; confirm "Share this view with the team? (Cancel keeps it private.)"; same name overwrites own view | app/work-orders/page.tsx; PUT `/api/saved-searches/:id` |
| WO | Saved view permission | permission | Only owner can change; owner or office (`office.records`) can delete a shared one | server.ts saved-searches routes |
| WO | Work orders › Copy link | action | Copies current filtered URL to clipboard | app/work-orders/page.tsx |
| WO | Work orders › CSV | output | "work-orders" CSV of filtered list: WO, Type, Status, Building, City, Organization, Request, Urgency, PO, Techs, Quoted sell, Cost to date, GP%, Created | app/work-orders/page.tsx; lib/csv.ts |
| WO | Work orders › WO | column | Id link + type code | app/work-orders/page.tsx |
| WO | Work orders › Building · request | column | Building name · city; customer request | app/work-orders/page.tsx |
| WO | Work orders › Status | column | Derived status badge; "On hold" tag | app/work-orders/page.tsx |
| WO | Work orders › Techs | column | Avatars of Primary/Secondary Tech/Team Leader with a person, not Declined | app/work-orders/page.tsx |
| WO | Work orders › Urgency | column | Urgency tag | app/work-orders/page.tsx |
| WO | Work orders › Quoted | column | Quoted sell or "—" | app/work-orders/page.tsx |
| WO | Work orders › Cost to date | column | Actual total cost incl. PST or "—" | app/work-orders/page.tsx |
| WO | Work orders › GP% | column | Margin meter; "Non-billable" if not Billable | app/work-orders/page.tsx |
| WO | Work orders › Created | column | Created date | app/work-orders/page.tsx |
| WO | Work orders › sort | rule | Fixed: id descending; no column sorting | app/work-orders/page.tsx |
| WO | Work orders › paging | rule | None (all rows); empty "No work orders match." | app/work-orders/page.tsx |
| WO | Work orders › row click | action | Opens `/work-orders/view?id=` | app/work-orders/page.tsx |
| WO | Work orders › bulk actions | action | None | app/work-orders/page.tsx |

## Work Orders & Quotes search (Classic layout of `/work-orders` and `/quotes`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO/QO | Classic search › title | rule | "Search Work Orders & Quotes (n)"; one search for both kinds, newest id first | components/classic-wo-search.tsx; components/classic.tsx `ClassicSearch` |
| WO/QO | Classic search › initial filters | rule | From /work-orders: WO/Quote = "Work Order", Closed = "No"; from /quotes: WO/Quote = "Quote" | components/classic-wo-search.tsx |
| WO/QO | Classic search › + Work order / + Quote | action | Links to `/work-orders/new`, `/quotes/new`; hidden for persona tech | components/classic-wo-search.tsx |
| WO/QO | Classic search › ID(s) | filter | text | components/classic-wo-search.tsx |
| WO/QO | Classic search › Previous ID | filter | text (previousWoId) | components/classic-wo-search.tsx |
| WO/QO | Classic search › WO/Quo Name | filter | text (record name) | components/classic-wo-search.tsx |
| WO/QO | Classic search › Business Unit | filter | select (contract business unit) | components/classic-wo-search.tsx |
| WO/QO | Classic search › WO/Quote | filter | select Work Order / Quote | components/classic-wo-search.tsx |
| WO/QO | Classic search › Contract Type | filter | select Service / Maintenance / Installation | components/classic-wo-search.tsx |
| WO/QO | Classic search › Service Type | filter | select (from data) | components/classic-wo-search.tsx |
| WO/QO | Classic search › Bill Type | filter | select | components/classic-wo-search.tsx |
| WO/QO | Classic search › Org | filter | text | components/classic-wo-search.tsx |
| WO/QO | Classic search › Building | filter | text over name, address, city | components/classic-wo-search.tsx |
| WO/QO | Classic search › Estimate Type | filter | select Firm Price / Estimate | components/classic-wo-search.tsx |
| WO/QO | Classic search › Price Pending | filter | select Yes / No | components/classic-wo-search.tsx |
| WO/QO | Classic search › Urgency | filter | select | components/classic-wo-search.tsx |
| WO/QO | Classic search › Hold | filter | select Yes / No | components/classic-wo-search.tsx |
| WO/QO | Classic search › Closed | filter | select Yes / No | components/classic-wo-search.tsx |
| WO/QO | Classic search › Status | filter | select; quote status for QO, derived status for WO | components/classic-wo-search.tsx |
| WO/QO | Classic search › Technician | filter | select (Primary Tech name) | components/classic-wo-search.tsx |
| WO/QO | Classic search › PO # | filter | text | components/classic-wo-search.tsx |
| WO/QO | Classic search › Description | filter | text over request, work recommended, work performed | components/classic-wo-search.tsx |
| WO/QO | Classic search › Equip ID | filter | text over equipment ids | components/classic-wo-search.tsx |
| WO/QO | Classic search › Search / Clear | action | Search scrolls to results (filtering live); Clear resets | components/classic.tsx |
| WO/QO | Classic search › columns | column | ID, WO/QO, Type (Type-Service), Client, Address/Description/Equip (address, request or recommended, equipment tags), Urgency, QO Sent Date, Quoted (QO sell), Invoiced (WO invoiced), Technician, Status, Created | components/classic-wo-search.tsx |
| WO/QO | Classic search › paging | rule | 200 rows; "Show 200 more"; "{n} found · showing {shown}" | components/classic.tsx |
| WO/QO | Classic search › CSV | output | `plenum-work-orders-quotes` CSV of all hits, visible columns | components/classic.tsx |
| WO/QO | Classic search › saved views | filter | None in Classic (Modern only) | components/classic.tsx |

## New work order (`/work-orders/new`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO | New work order › page | rule | Title "New work order", sub "Log a service call. It lands in the dispatch backlog as a posted Primary Tech role."; prefill `?building=&equipment=` (equipment page / QR) | app/work-orders/new/page.tsx |
| WO | New work order › empty state | rule | No buildings → "Add a customer, a building and a contract first (…)" | app/work-orders/new/page.tsx |
| WO | New work order › Building | field | select "name — address, city"; default from URL/equipment/first; change resets contract and equipment | app/work-orders/new/page.tsx |
| WO | New work order › Contract | field | select "Type-Service · #id" of active contracts on building; default Service contract else first; hint "No active contract on this building — add one first" | app/work-orders/new/page.tsx |
| WO | New work order › card warning | rule | Shows if contract card on file expired/expiring: "Card on file (…) expired/expires … — get an updated card before invoicing" | components/wave9.tsx `CardWarning` |
| WO | New work order › What's wrong * | field | textarea, required (Create disabled when blank); placeholder "As the caller described it" → customerRequest | app/work-orders/new/page.tsx |
| WO | New work order › Caller | field | text "Name, phone" | app/work-orders/new/page.tsx |
| WO | New work order › Urgency | field | select High/Medium/Low, default Medium | app/work-orders/new/page.tsx |
| WO | New work order › PO # / PO # (required) | field | text; placeholder = contract PO default; hint = contract PO note; if contract poRequired and no PO and no default → red border, "This contract requires a PO.", Create disabled | app/work-orders/new/page.tsx |
| WO | New work order › Equipment | field | checkboxes of building's units (tag + type); "No units on file for this building." | app/work-orders/new/page.tsx |
| WO | New work order › Skill needed | field | select "Any" + skills found on staff; stored on Primary Tech role (preferred, not required) | app/work-orders/new/page.tsx |
| WO | New work order › Callback (return visit for the same problem) | field | checkbox → callback flag | app/work-orders/new/page.tsx |
| WO | New work order › Create work order | action | Creates WO: Primary Tech role status Posted (unassigned), contract default role people added as Property Contact (Assigned); billType Non-Billable All-Inclusive if contract allInclusive else Billable; estimate "Estimate"; history "Work order created"; opens view | app/work-orders/new/page.tsx; lib/store.ts `createWorkOrder`; PUT `/api/work-orders/:id` |
| WO | New work order › Recent work at this site | output | Side panel: last 6 WOs at building / same units, "N still open here — check it isn't the same problem before creating another." | components/wave9.tsx `PastWork`; GET `/api/archive` |
| WO | New work order › permission | permission | Page itself has no perm/persona gate (entry links hidden for tech); server create allowed for any staff via checkWorkOrder | app/work-orders/new/page.tsx; rules.ts |

## Quotes list (`/quotes`, Modern)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| QO | Quotes › page | rule | Title "Quotes", sub "Techs initiate · Service Coordinator fills missing costs · sending posts the quote to the customer portal." | app/quotes/page.tsx |
| QO | Quotes › New quote | action | Link to `/quotes/new` (no gate) | app/quotes/page.tsx |
| QO | Quotes › CSV | output | "quotes" CSV of filtered list: Quote, Stage, Building, Organization, Work recommended, Urgency, Sell, Expected GP%, Missing costs, Created, Sent | app/quotes/page.tsx |
| QO | Quotes › All | filter | Chip with count (default except coordinator) | app/quotes/page.tsx |
| QO | Quotes › Needs follow-up | filter | Chip; quoteFollowUp ≠ null (chase / expiring / expired / stale-draft) | app/quotes/page.tsx; lib/logic.ts `quoteFollowUp` |
| QO | Quotes › Draft / Needs pricing / Awaiting customer / Approved / Declined | filter | Chips per status with counts; persona coordinator defaults to Needs pricing | app/quotes/page.tsx |
| QO | Quotes › Quote | column | Id link + type code | app/quotes/page.tsx |
| QO | Quotes › Building · work recommended | column | Building; work recommended or request | app/quotes/page.tsx |
| QO | Quotes › Stage | column | Status badge; "{n} cost(s) missing" | app/quotes/page.tsx |
| QO | Quotes › By | column | Primary Tech first name + avatar | app/quotes/page.tsx |
| QO | Quotes › Urgency | column | Urgency tag | app/quotes/page.tsx |
| QO | Quotes › Sell | column | Quoted sell | app/quotes/page.tsx |
| QO | Quotes › Expected GP | column | Margin meter (uncertain if costs missing) | app/quotes/page.tsx |
| QO | Quotes › Age | column | Relative age; follow-up tag "follow up" / "expiring" / "expired" (red) / "stuck" | app/quotes/page.tsx |
| QO | Quotes › sort | rule | By stage order Draft→Pricing→Sent→Approved→Declined, then id desc; no column sort, no paging | app/quotes/page.tsx |
| QO | Quote follow-up rule | rule | Sent: expired if validUntil past; expiring if ≤3 days left; chase if sent > N days (settings quoteFollowUpDays, default 7). Draft/Pricing older than 5 days → stale-draft | lib/logic.ts `quoteFollowUp` |
| QO | Quotes › saved views / bulk | filter | None | app/quotes/page.tsx |

## New quote (`/quotes/new`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| QO | New quote › page | rule | Title "New quote", sub "Tech-initiated. Fill what you know; leave unknown costs blank and the Service Coordinator will price them."; prefill `?building=&equip=&request=&issue=` | app/quotes/new/page.tsx |
| QO | New quote › Building address | field | select; change resets contract and equipment | app/quotes/new/page.tsx |
| QO | New quote › Contract | field | select active contracts on building; default first; hint "No active contract on this building"; required (buttons disabled without) | app/quotes/new/page.tsx |
| QO | New quote › Customer request | field | textarea "What the customer reported"; required (buttons disabled when empty) | app/quotes/new/page.tsx |
| QO | New quote › Equipment to be serviced | field | toggle chips of building units | app/quotes/new/page.tsx |
| QO | New quote › Work recommended | field | textarea | app/quotes/new/page.tsx |
| QO | New quote › Hours per tech | field | number step 0.5, default 2 | app/quotes/new/page.tsx |
| QO | New quote › Techs | field | number 1–4, default 1; creates that many quoted time lines (first = current tech, others person id 7 hard-coded) Regular | app/quotes/new/page.tsx |
| QO | New quote › Urgency | field | select, default Medium | app/quotes/new/page.tsx |
| QO | New quote › Materials specification | field | Repeating lines: type (Equipment, Materials, Parts, Supplies, Refrigerant Purchased, Other), item "Spec, size, model (or pick from price book)", qty, "Cost if known"; picking a price-book name fills type + cost | app/quotes/new/page.tsx; lib/price.ts |
| QO | New quote › Line / remove line | action | "+ Line" adds; trash removes | app/quotes/new/page.tsx |
| QO | New quote › Subtrade required | field | checkbox; then description "e.g. crane lift, electrician" + "Cost if known" → Subtrade material line | app/quotes/new/page.tsx |
| QO | New quote › Service Coordinator for pricing | field | select of people titled Service Coordinator; default person 20 | app/quotes/new/page.tsx |
| QO | New quote › Alert me if pricing isn't done in | field | select 1/2/3/5 business days, default 2 → pricingAlertAt (calendar days added in code) | app/quotes/new/page.tsx |
| QO | New quote › Save draft | action | Creates QO status Draft, pricePending false, billType Billable, estimate Firm Price; Primary Tech role = current tech (office user → first field tech) status Complete; opens view | app/quotes/new/page.tsx; lib/store.ts `createQuote`; PUT `/api/work-orders/:id` |
| QO | New quote › Request pricing (n) | action | As Save draft but status Pricing, pricePending, Service Coordinator role (Assigned, instruction "Source and price missing materials / subtrade"), pricingAlertAt set; n = lines without cost | app/quotes/new/page.tsx |
| QO | New quote › from issue | rule | With `?issue=`: links quote to issue and moves issue Open → In progress | app/quotes/new/page.tsx; PUT `/api/simple/issues/:id` |
| QO | New quote › permission | permission | No UI gate; any staff | app/quotes/new/page.tsx |

## WO / Quote view (`/work-orders/view?id=`) — header (Modern)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO/QO | View › load | rule | Record from store; older closed WOs fetched on demand; "Loading work order {id}…" / "Work order {id} not found." | app/work-orders/view/page.tsx; GET `/api/archive` |
| WO/QO | View › layout switch | action | "Work order layout" Modern / Classic (GPP) | components/classic.tsx |
| WO/QO | View › back link | action | "Work orders" or "Quotes" | app/work-orders/view/page.tsx |
| WO/QO | View › Alert banner | output | Unresolved Alert notes pinned on top; "Clear" resolves (hidden for persona tech) | components/wo-extra.tsx `AlertBanner` |
| WO/QO | View › What's new | output | "{n} updates since you last opened this ({time})" from history by others; last-seen per persona in localStorage | components/wo-extra.tsx `WhatsNew`, `useLastSeen` |
| WO/QO | View › badges | output | "Work order"/"Quote", type code, status badge (quote status or derived WO status), urgency, "On hold", non-billable bill type, "Callback", "copy of #id" link | app/work-orders/view/page.tsx |
| WO/QO | View › title | output | "#id building name"; card warning (WO only); "Project: name" links; address, city (zone) · org · PO or red "PO required" | app/work-orders/view/page.tsx |
| WO/QO | View › Quote PDF / Field report | output | Link to `/print?doc=quote` or `/print?doc=wo` | app/work-orders/view/page.tsx; app/print/page.tsx |
| WO/QO | View › Copy | action | "Copy to a new record (same site and scope, no actuals)": new id, copiedFrom, tech roles reset to Holding unassigned, Service Coordinator dropped, quote → Draft; opens copy | app/work-orders/view/page.tsx; lib/store.ts `copyWO` |
| WO/QO | View › Copy permission | permission | `office.records` | app/work-orders/view/page.tsx |
| WO/QO | View › Watch / Unwatch | action | Toggles current person in watchers (count shown); watchers get Alert pushes | components/wave6.tsx `WatchButton`; lib/store.ts `toggleWatch` |
| WO/QO | View › Email | action | Opens email composer (see Email dialog); shown only with API and `office.records` | components/email.tsx |
| WO/QO | View › Hold / Release hold | action | Toggles onHold; history "Put on hold"/"Released from hold"; hold hides from dispatch backlog; `office.records` | app/work-orders/view/page.tsx; lib/store.ts `toggleHold` |
| WO | View › Complete all | action | All roles with a person and not Declined → Complete; history "All assignments set to Complete"; WO only; `schedule.others` | app/work-orders/view/page.tsx; lib/store.ts `completeAllRoles` |
| WO | View › Close job / Reopen | action | See Close job dialog; `invoices.approve` | components/close-job.tsx |
| WO | View › Create invoice | action | New Draft invoice with one line "Work Noted Above · Per work performed · 0"; history "Invoice {id} created"; switches to Invoices tab; WO not closed; `invoices.edit` | app/work-orders/view/page.tsx; lib/store.ts `createInvoice`; PUT `/api/invoices/:id` |
| WO/QO | View › economics strip | output | Sell, Labour cost, Materials cost +PST, Hours: actual "of {quoted} quoted" (WO) or "estimate" (QO); Gross margin meter (quoted/expected, threshold) | app/work-orders/view/page.tsx; lib/logic.ts `economics` |
| WO/QO | View › missing cost warning | output | "{n} material line(s) have no purchase cost — margin is overstated until they're filled." + "Fix" → Materials tab | app/work-orders/view/page.tsx |
| WO/QO | View › tabs | rule | Overview, Roles (n), Materials (n), Time (n), Invoices (n), Photos & files, History (n) | app/work-orders/view/page.tsx |

## View › Overview tab (Modern; also inside Classic "Main" / "Detail Info")

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO | Overview › Possible return visit | output | Shown if completed WO at same site (same equipment if any) created within 30 days before: "Possible return visit: #id … was completed …" | app/work-orders/view/page.tsx `Overview` |
| WO | Overview › Callback (same problem came back) | field | checkbox → callback; shown with possible return visit or when already set | app/work-orders/view/page.tsx |
| WO | Overview › invoice-only notice | output | "Invoice-only PM visit: billed at the profile's fixed price. Time and materials are not entered on this work order." | app/work-orders/view/page.tsx |
| QO | Quote workflow › stepper | output | Steps "Tech drafts" → "Coordinator prices" → "On customer portal" → "Approved" (Declined shown at step 3) | app/work-orders/view/page.tsx `QuoteFlow` |
| QO | Quote workflow › Request pricing from coordinator | action | Draft → Pricing; pricePending true; history "Quote → Pricing" | app/work-orders/view/page.tsx; lib/store.ts `setQuoteStatus` |
| QO | Quote workflow › Send to customer | action | Draft → Sent; disabled unless current person canSendQuotes and no missing costs; sets quoteSentAt, validUntil (keeps future one else today + quoteValidDays, default 30), history "Quote sent – posted to Customer Portal" | app/work-orders/view/page.tsx; lib/store.ts; rules.ts |
| QO | Quote workflow › Mark "Date Sent" → portal | action | Pricing → Sent, same rules; warning "Fill {n} missing cost(s) in Materials first" | app/work-orders/view/page.tsx |
| QO | Quote workflow › send permission (UI) | permission | UI checks `person.canSendQuotes` only (not `quotes.send`); text "Only senior techs and office can send quotes."; server accepts canSendQuotes or `quotes.send` | app/work-orders/view/page.tsx; rules.ts |
| QO | Quote workflow › Record approval (email/phone) | action | Sent → Approved; history "Quote → Approved"; no gate | app/work-orders/view/page.tsx |
| QO | Quote workflow › Declined | action | Sent → Declined; no gate | app/work-orders/view/page.tsx |
| QO | Quote workflow › Valid until / Expired | field | date (when Sent); red "Expired" when past; portal refuses approval after it | app/work-orders/view/page.tsx; portal.ts `decideQuote` |
| QO | Quote workflow › sent info | output | "Sent {time} · customer can also approve on the portal" | app/work-orders/view/page.tsx |
| QO | Quote workflow › portal decision | rule | Customer approve/decline on portal (name ≥2 chars, optional comment) → Approved/Declined, history by "Customer Portal", office push | POST `/api/portal/quotes/:id/decision`; portal.ts |
| QO | Quote workflow › Convert to work order | action | Approved, not closed, no PM proposal: kind → WO, name -QO → -WO, Service Coordinator role removed, Primary Tech reset to Holding unscheduled; history "Approved quote converted to work order" (same id) | app/work-orders/view/page.tsx; lib/store.ts `convertQuote` |
| QO | Quote workflow › Create maintenance profile | action | Approved with PM proposal: creates invoice-only maintenance profile (months, hours, price, procedure, Primary Tech, equipment); quote closed; history note | app/work-orders/view/page.tsx; lib/store.ts `proposalToProfile`; PUT `/api/profiles/:id` |
| QO | Quote workflow › pricing alert | output | "Tech status alert fires {time} if pricing isn't done." (red when past); no server job found that fires it | app/work-orders/view/page.tsx |
| QO | PM proposal › This quote proposes a maintenance plan | field | checkbox (office only = persona ≠ tech; not closed) | components/wo-extra.tsx `PmProposal` |
| QO | PM proposal › months | field | Jan–Dec toggles, default Mar, Sep | components/wo-extra.tsx |
| QO | PM proposal › Hours / visit | field | number, default 2 | components/wo-extra.tsx |
| QO | PM proposal › Price / visit | field | number; must be > 0 to save | components/wo-extra.tsx |
| QO | PM proposal › Procedure | field | select None / procedures | components/wo-extra.tsx |
| QO | PM proposal › annual value | output | "{n} visit(s)/yr · annual value $" | components/wo-extra.tsx |
| QO | PM proposal › Save proposal | action | Saves pmProposal (needs ≥1 month and price > 0) | components/wo-extra.tsx |
| WO/QO | Document text › Choose | action | Per slot select: "Default: {name}" / "— leave out —" / templates. Quote slots Opening, Scope of work, Exclusions, Terms, Closing note; WO: Invoice (Opening, Terms, Closing note) + Field report (Opening, Closing note) | components/doc-templates.tsx `DocTextPicker` |
| WO/QO | Document text › permission | permission | Editable with `office.records` and not closed | components/doc-templates.tsx |
| WO/QO | Site notes | output | Knowledge-base articles tagged with the building name | components/wave8.tsx `SiteArticles` |
| WO/QO | Assistant › Summarize | action | AI summary of record (only if AI configured + enabled); audit "ai-summary"; private notes stripped unless `notes.private` | components/assistant.tsx; POST `/api/ai/wo/:id` |
| WO | Assistant › Draft work performed | action | AI draft; "Use as / Append to Work performed" button writes workPerformed; WO not closed | components/assistant.tsx; POST `/api/ai/wo/:id` |
| WO | Customer signature › Get signature | action | Canvas pad + "Name of person signing" (prefilled Property/Key Contact); "Clear"; "Save signature" (needs ink + name); "Cancel" | components/signature.tsx |
| WO | Customer signature › signed | output | "Signed by {name}" + time + image; "Sign again" (confirm "Remove this signature so the customer can sign again?") needs `office.records`, not closed | components/signature.tsx |
| WO/QO | Open issues at this site | output | Open/in-progress issues at building or on this WO (severity, title, status, date) | components/issues-ui.tsx |
| WO/QO | Open issues › Report issue | action | Link `/issues?new=1&wo={id}` | components/issues-ui.tsx |
| WO/QO | Previous work here | output | Last 6 WOs at site/units (excl. this), "same unit", status; open-count warning | components/wave9.tsx `PastWork` |
| WO | Pending work on these units | action | Checkbox per open pending item on the WO's units → done (doneBy, doneWO) | components/wave6.tsx `PendingWorkOnWO`; PUT `/api/records/equipment/:id` |
| WO | Procedures › tick item | action | Checkbox per step; stores by/at | components/checklists.tsx; lib/store.ts `tickItem` |
| WO | Procedures › Attach a procedure… / Attach | action | Copies procedure steps as checklist; history "Procedure "X" attached"; persona ≠ tech | components/checklists.tsx; lib/store.ts `attachProcedure` |
| WO/QO | Overview › Customer request | field | textarea → customerRequest; no gate; saves on change | app/work-orders/view/page.tsx |
| QO | Overview › Work recommended | field | textarea (QO only) | app/work-orders/view/page.tsx |
| WO | Overview › Work performed | field | textarea (WO only); hint "Posted to the customer portal when the tech marks the role Complete." | app/work-orders/view/page.tsx |
| WO/QO | Overview › Internal instructions | field | textarea | app/work-orders/view/page.tsx |
| WO/QO | Overview › PO # | field | text; hint "Required by contract" or "Default {po}"; red border if required and empty (not blocking) | app/work-orders/view/page.tsx |
| WO/QO | Overview › Caller | field | text | app/work-orders/view/page.tsx |
| WO/QO | Overview › Bill type | field | select (5 bill types) | app/work-orders/view/page.tsx |
| WO/QO | Overview › Urgency | field | select High/Medium/Low | app/work-orders/view/page.tsx |
| WO/QO | Overview › Pricing | field | select Firm Price / Estimate (estimate flag) | app/work-orders/view/page.tsx |
| WO/QO | Overview › Due date | field | date | app/work-orders/view/page.tsx |
| WO/QO | Overview › field permissions | permission | Overview form fields have no UI or server perm gate beyond tech-role and closed-period rules | app/work-orders/view/page.tsx; rules.ts |

## View › Roles tab

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO/QO | Roles › Role | column | Role type; skill (+ " · required") | app/work-orders/view/page.tsx `Roles` |
| WO/QO | Roles › Person | column | Avatar + name or "Unassigned"; role instruction | app/work-orders/view/page.tsx |
| WO/QO | Roles › Scheduled | column | Start – end time, or "Schedule" link to /dispatch for tech roles | app/work-orders/view/page.tsx |
| WO/QO | Roles › Date confirmed | column | Confirmed time (green); or "Asked {time}" + "Mark confirmed"; or "Ask to confirm"; buttons persona ≠ tech | app/work-orders/view/page.tsx |
| WO/QO | Roles › Ask to confirm | action | Sets confirmRequestedAt, clears confirmedAt; history "Date confirmation requested"; push "Please confirm" to assignee | lib/store.ts `requestConfirm`; push.ts |
| WO/QO | Roles › Mark confirmed | action | Sets confirmedAt; history Status "Visit date confirmed" | lib/store.ts `confirmDate` |
| WO/QO | Roles › Status | field | Badge + select of 7 role statuses (tech roles); history "{type} → {status}"; contacts show "Contact" | app/work-orders/view/page.tsx; lib/store.ts `setRoleStatus` |
| WO/QO | Roles › Hand off | action | Icon → "Hand off to…" staff (label "Name · title · Nh this wk · off today") → OK; keeps schedule, status Assigned if scheduled (Posted→Holding), clears confirmation; history "… handed off from A to B"; tech roles, persona ≠ tech, not Complete | components/wave7.tsx `HandoffRole`; lib/store.ts `handoffRoles` |
| WO/QO | Roles › Remove role | action | Trash; no confirm; status log | lib/store.ts `removeRole` |
| WO/QO | Roles › Add role | field | select of 11 role types; Primary Tech hidden when one exists ("One Primary Tech per work order.") | app/work-orders/view/page.tsx |
| WO/QO | Roles › Person (add) | field | "— Leave unassigned (Holding) —" + staff (tech roles) or contacts (contact roles) | app/work-orders/view/page.tsx |
| WO/QO | Roles › Add | action | New role, status Assigned if person else Holding; history "Added role {type}" | lib/store.ts `addRole` |
| WO/QO | Roles › permissions | permission | No UI perm gate on status/remove/add; server tech-role guard applies without `schedule.others` | rules.ts `checkWorkOrder` |

## View › Materials tab

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO/QO | Materials › lists | rule | QO: "Quoted materials" (editable). WO: "Actual materials" + "Quoted (for comparison)" read-only when quoted lines exist | app/work-orders/view/page.tsx `Materials` |
| WO/QO | Materials › columns | column | Type, Item (+ vendor · order ref), Purchasing (actual only), Qty, Unit cost, Cost +PST, Sell | app/work-orders/view/page.tsx |
| WO/QO | Materials › missing cost row | rule | Rows with null/0 cost highlighted; "Highlighted rows have no purchase cost. Sell = cost × (1 + markup) …" | app/work-orders/view/page.tsx |
| WO/QO | Materials › Unit cost (inline) | field | number ≥0 step 0.01, placeholder "missing", saves on blur | app/work-orders/view/page.tsx; lib/store.ts `setMaterialCost` |
| WO/QO | Materials › Use price book $x | action | Shown for missing cost when item matches price book; fills cost | app/work-orders/view/page.tsx; lib/price.ts |
| WO/QO | Materials › Remove | action | Trash, no confirm (not on read-only quoted list) | lib/store.ts `removeEntry` |
| WO/QO | Materials › add Type | field | select of 14 material types, default Parts | app/work-orders/view/page.tsx |
| WO/QO | Materials › add Item | field | text with price-book datalist "Type or pick from price book"; match fills type, cost, vendor; required for Add | app/work-orders/view/page.tsx |
| WO/QO | Materials › add Qty | field | number, default 1 | app/work-orders/view/page.tsx |
| WO/QO | Materials › add Unit cost | field | number "optional" (blank = missing) | app/work-orders/view/page.tsx |
| WO/QO | Materials › add Vendor | field | text | app/work-orders/view/page.tsx |
| WO/QO | Materials › Add | action | Adds line; hidden on invoice-only WOs | lib/store.ts `addMaterial` |
| WO | Purchasing › status | field | select "— status —" / "Received {date}" + 8 statuses; stamps orderedAt/received; push to tech/office per status | components/purchasing-cell.tsx; lib/store.ts `updateMaterials`; push.ts |
| WO | Purchasing › ETA | field | date when stage ordered; red if past | components/purchasing-cell.tsx; lib/logic.ts `etaLate` |
| WO | Purchasing › Supplier inv # | field | text (shown when bill needed or already set), saves on blur | components/purchasing-cell.tsx |
| WO | Purchasing › Reconcile | action | Needs supplier invoice + cost; stamps reconciledAt/By, vendorInvoiceDate; then "Bill {no} reconciled" | components/purchasing-cell.tsx |
| WO | Purchasing › Paid by company card | field | checkbox when received, no bill, not from truck | components/purchasing-cell.tsx |
| WO/QO | Materials › permissions | permission | No UI perm gate; server rules: invoice-only, closed period | rules.ts |

## View › Time tab

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO/QO | Time › lists | rule | QO: "Estimated time" (editable). WO: "Time entries" + "Quoted (estimate)" read-only; header total hours | app/work-orders/view/page.tsx `Time` |
| WO/QO | Time › columns | column | Who, Date (lock icon if in closed period; "estimate" if none), Type, Hours, Note | app/work-orders/view/page.tsx; components/period-lock.tsx `LockMark` |
| WO/QO | Time › Remove | action | Trash, no confirm (not on read-only list); refused in closed period | lib/store.ts `removeEntry` |
| WO/QO | Time › Tech | field | select of staff not in Office group | app/work-orders/view/page.tsx |
| WO | Time › Date | field | date, default today (WO only) | app/work-orders/view/page.tsx |
| WO/QO | Time › Type | field | WO: "Auto (by day & hours)" default + 5 types; QO: 5 types (Regular default) | app/work-orders/view/page.tsx |
| WO/QO | Time › Hours | field | number step 0.25, default 1 | app/work-orders/view/page.tsx |
| WO/QO | Time › Internal note | field | text | app/work-orders/view/page.tsx |
| WO/QO | Time › Add | action | Auto → split entries, toast "Added 8 h Regular + …"; else one entry; hidden on invoice-only | lib/store.ts `addTime`, `addTimeAuto` |
| WO/QO | Time › rule text | rule | "An entry without a date is an estimate; with a date it's actual time (matches GPP behaviour)." | app/work-orders/view/page.tsx |

## View › Invoices tab (Billing)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO | Invoices › Contract value | output | Firm price = quoted (or actual); Estimate = max(quoted, T&M) | app/work-orders/view/page.tsx `Billing`; lib/logic.ts `billing` |
| WO | Invoices › Billed to date | output | Gross of non-cancelled invoices, % and progress count; progress bar | app/work-orders/view/page.tsx |
| WO | Invoices › Remaining / Holdback held | output | Remaining = value − gross; holdback held (released amount) | app/work-orders/view/page.tsx |
| WO | Invoices › Progress % | field | number 1–100, default 25 | app/work-orders/view/page.tsx |
| WO | Invoices › Holdback % | field | number 0–20, default 10 for Installation else 0 | app/work-orders/view/page.tsx |
| WO | Invoices › Progress invoice ($) | action | Draft progress invoice: line Progress "Progress billing #n: p% of value" (capped at remaining) + Holdback line; history; opens `/invoices?open=` | lib/store.ts `createProgressInvoice`; PUT `/api/invoices/:id` |
| WO | Invoices › Final invoice | action | Draft: "Total contract value", "Less progress billings to date", "Release of holdback"; history; opens invoice | lib/store.ts `createFinalInvoice` |
| WO | Invoices › Blank invoice | action | Draft with one zero "Work Noted Above" line; opens invoice | lib/store.ts `createInvoice` |
| WO | Invoices › billing buttons gate | permission | UI: persona ≠ tech and kind WO; server: `invoices.edit` | app/work-orders/view/page.tsx; rules.ts `checkInvoice` |
| WO | Invoices › lien note | output | Installation: "BC Builders Lien Act: 10% holdback is typical …" | app/work-orders/view/page.tsx |
| WO | Invoices › grid | column | Invoice, Date, Type (Progress billing/Final), Subtotal, Status; row click opens invoice; empty "No invoices yet." | app/work-orders/view/page.tsx |

## View › Photos & files tab

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO/QO | Files › Take photo | action | Camera capture upload | components/files.tsx; POST `/api/work-orders/:id/files` |
| WO/QO | Files › Upload | action | Multiple images/PDF; JPEG/PNG/WebP/HEIC/PDF only, < 4 MB; audit "upload to WO" | components/files.tsx; server.ts |
| WO/QO | Files › Show to customer | field | checkbox default on → public flag for new uploads | components/files.tsx |
| WO/QO | Files › Public / Internal toggle | action | Per file; techs only own uploads | components/files.tsx; PATCH `/api/files/:id` |
| WO/QO | Files › Delete | action | Confirm "Delete this file?"; techs only own uploads; audited | components/files.tsx; DELETE `/api/files/:id` |
| WO/QO | Files › offline / no API | rule | Offline: "Photos and files need a connection …"; no API: "Photo and file upload needs the API backend." | components/files.tsx |

## View › History tab

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO/QO | History › note text | field | text; placeholder varies by flag; Enter adds | app/work-orders/view/page.tsx `HistoryPanel` |
| WO/QO | History › Note flag | field | select Internal / Public / Pending / Alert / Private (`notes.private` only) / Encrypted (API only) | app/work-orders/view/page.tsx |
| WO/QO | History › Add | action | Adds Note with flag; Encrypted goes to secure endpoint (≤4000 chars) | lib/store.ts `addNote`; POST `/api/secure/wo/:id/notes` |
| WO/QO | History › note templates | action | Chips from settings noteTemplates fill the box | components/wave6.tsx `NoteTemplateChips` |
| WO/QO | History › list | column | Text, flag chip, "{kind} · {by} · {time}", "resolved by …"; entries newer than last visit highlighted | app/work-orders/view/page.tsx; components/wo-extra.tsx `FlagChip` |
| WO/QO | History › Resolve | action | On unresolved Pending/Alert notes; persona ≠ tech | lib/store.ts `resolveNote` |
| WO/QO | History › Encrypted note Show/Hide | action | Fetches text (author or `notes.private`), auto-hides after 60 s; audited "reveal-note" | components/wo-extra.tsx `EncryptedNote`; GET `/api/secure/wo/:id/notes/:noteId` |
| WO/QO | History › note flags meaning | rule | Public → customer portal; Pending → office queue until resolved; Alert → banner + push; Private → management only | lib/types.ts `HistoryItem`; components/wo-extra.tsx |
| WO/QO | History › Saved versions | output | Versions with "Changed after this: …" diff; `office.records` + API | components/wave7.tsx `Versions`; GET `/api/versions/work-orders/:id` |
| WO/QO | History › Restore | action | Confirm "Restore version {n}? Current values are kept as a new version."; keeps history; `settings.edit` | components/wave7.tsx |

## View › context rail (Modern)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO/QO | Tasks › list | column | Open tasks on record: done checkbox, text, assignee, "due/overdue {date}"; "Show done (n)"/"Hide done" | components/tasks.tsx |
| WO/QO | Tasks › add | field | Text "Add a task or reminder…", Assignee (staff, default me), Due (quick date: t, tm, +3, +2w, fri, 15, ISO) | components/tasks.tsx; components/wave6.tsx `QuickDateInput` |
| WO/QO | Tasks › Add / Delete | action | Save task (text ≤500, assignee required); delete on hover | components/tasks.tsx; PUT/DELETE `/api/simple/tasks/:id` |
| WO/QO | Site card | output | Building name, address, access notes | app/work-orders/view/page.tsx |
| WO/QO | Access codes › Reveal / Hide | action | Encrypted codes shown 60 s; each reveal logged | components/site-codes.tsx; GET `/api/secure/building/:id` |
| WO/QO | Access codes › Add / Edit / Save codes / Remove codes | action | `office.records` | components/site-codes.tsx; PUT `/api/secure/building/:id` |
| WO/QO | Contract card | output | "{Type}-{Service} contract" link; Journeyman, Apprentice rates; Material, Subtrade, Quote markup; PO note; all-inclusive note | app/work-orders/view/page.tsx |
| WO | Equipment › unit list | output | Tag, type, make/model/location; "N of M units done"; "N readings out of spec" | components/unit-tasks.tsx `UnitTasks` |
| WO | Equipment › Tasks n/m | action | Expands unit's procedure (matched by equipment type/alias) | components/unit-tasks.tsx |
| WO | Equipment › task checkbox | field | Done ticks with by/at; disabled when closed | components/unit-tasks.tsx; lib/store.ts `unitTask` |
| WO | Equipment › reading | field | Number with unit, spec "min–max"; out of range → red + Alert note "… — outside spec" (push) | components/unit-tasks.tsx; lib/store.ts `unitTask` |
| QO | Equipment (quote) | output | Simple unit list | app/work-orders/view/page.tsx |
| WO/QO | Contacts | output | Contact roles with name · role, phone, email; "No contacts on this work order/quote." | app/work-orders/view/page.tsx |

## Email dialog (View › Email)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO/QO | Email › Type | field | Quote (QO) / Service report (WO) / Invoice (WO with non-draft invoices) / Message; default by kind | components/email.tsx `Composer` |
| WO/QO | Email › Invoice | field | select non-draft, non-cancelled invoices "#id · date · $" | components/email.tsx |
| WO/QO | Email › To | field | Checkboxes of contact-role people + org/parent-org contacts with email; preselects Quote Contact / Invoice Contact / Property-Key Contact | components/email.tsx |
| WO/QO | Email › Other addresses | field | comma-separated | components/email.tsx |
| WO/QO | Email › Subject / Message | field | Prefilled drafts: "Quote #id – site" (uses quote intro template), "Invoice #id – site (WO #id)", "Service report – site – WO #id", "site – WO #id" | components/email.tsx |
| WO/QO | Email › Send / Record (not sent) | action | Needs recipient, subject, body; server: 1–10 to, ≤10 cc, body ≤10,000, daily limit; appends company footer + portal link; history "Email Sent" entry | components/email.tsx; POST `/api/mail/send` |
| WO/QO | Email › no provider | rule | "No email provider is set up yet: the message is recorded but not delivered." | components/email.tsx |
| WO/QO | Email › permission | permission | `office.records` (UI and server); API mode only | components/email.tsx; server.ts |

## Close job dialog

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO | Close job › checks | output | Lists open items: field work not Complete; amount not invoiced (Billable); holdback not released; invoices not sent; material lines without cost; parts to order/on order; else "Everything is done and invoiced." | components/close-job.tsx `closeChecks` |
| WO | Close job › Close work order / Close anyway | action | Sets closed (status Closed, history status log); ends costing; no confirm beyond the popover | components/close-job.tsx; lib/store.ts `closeWO` |
| WO | Close job › Cancel | action | Closes popover | components/close-job.tsx |
| WO | Reopen | action | Confirm "Reopen work order #id? It goes back to the open list and can be edited again." | components/close-job.tsx; lib/store.ts `reopenWO` |
| WO | Close / Reopen permission | permission | `invoices.approve` (UI hides; server enforces) | components/close-job.tsx; rules.ts |

## WO / Quote view — Classic layout

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| WO/QO | Classic view › header | output | Clipboard icon + id pill; "{Type} {Service} • Work Order/Quote"; "[address city building]"; status, urgency, On hold, Project links | app/work-orders/view/page.tsx `ClassicWO` |
| WO/QO | Classic view › actions | action | Quote PDF/Field report, Email, Copy (`office.records`), Close job, Create invoice (`invoices.edit`). Differs from Modern: no Watch, Hold, Complete all buttons | app/work-orders/view/page.tsx |
| WO/QO | Classic view › tabs | rule | Main, Fees, Roles (n), Equipment (n), Materials (n), Time (n), Invoices (n), Past WOs, History & Files (n) | app/work-orders/view/page.tsx |
| WO/QO | Classic view › Expand all | action | Shows every section on one page | app/work-orders/view/page.tsx |
| WO/QO | Classic view › Saved automatically | rule | Label: "Changes save as you type" | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Work Order / Quote | field | read-only record name | app/work-orders/view/page.tsx `ClassicMain` |
| WO/QO | Classic Main › Status | field | read-only quote status or derived status (+ " · closed") | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Caller | field | text | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Previous WO | field | numeric → previousWoId; "Open" link (Classic only) | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › PO # | field | text, red border + placeholder "Required by contract" when required | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Organization | field | read-only, label links to org | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Building Address | field | read-only + "View on Map" (Google Maps by lat/lng or address) | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Zone | field | read-only building zone | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Contract | field | read-only "type code · Type-Service · org [id]", link | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Building Access | field | "Show Info" disclosure: access notes, "Keys required", access codes | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Building Contacts | field | List "role, name, phone, email" (tel/mailto) or "No contacts on this record (add them under Roles)." | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Bill Type / Date Due / Urgency / Pricing | field | Same as Modern Overview fields | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Notes | field | "{n} notes need review" (unresolved Pending/Alert) + "View" → History tab | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Customer Request / Internal Instructions / Work Recommended (QO) / Work Performed (WO) | field | textareas | app/work-orders/view/page.tsx |
| WO/QO | Classic Main › Detail Info | action | Disclosure with Quote workflow, PM proposal, Document text, Signature, Site issues, Site notes, Pending work, Procedures, Tasks (Assistant above) | app/work-orders/view/page.tsx |
| WO/QO | Classic Fees › Rates | output | Read-only: Journeyman Rate, Apprentice Rate, Travel Rate, Travel Hours Cap, Response Time Hrs, Material/Subtrade/Installation/Quote Markup; "(locked)" | app/work-orders/view/page.tsx `ClassicFees` |
| WO/QO | Classic Fees › Estimate vs Actual | output | Rows Hours, Labour Cost, Labour Sell, Parts Cost, Parts Cost with PST, Parts Sell, Total Cost with PST, Total Sell, Total Invoices, WIP × columns Estimate/Quoted, Actual, Margin (red under threshold) | app/work-orders/view/page.tsx |
| WO | Classic Equipment tab | output | Unit tasks (WO) or unit links (QO) | app/work-orders/view/page.tsx |
| WO/QO | Classic Past WOs tab | output | Previous work here, or "No other work orders or quotes at this site." | app/work-orders/view/page.tsx |
| WO/QO | Classic History & Files tab | output | History panel + files together | app/work-orders/view/page.tsx |
| WO/QO | Classic vs Modern | rule | Classic lacks context rail (tasks in Detail Info), What's new banner, economics strip (Fees tab instead), missing-cost banner | app/work-orders/view/page.tsx |

## Print outputs (`/print`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Print | Print › Back / Print / Save as PDF | action | Browser print (light theme forced); PDF via browser | app/print/page.tsx |
| QO | Quote PDF › header | output | Logo, company name/address/phone/email; "QUOTE #id · sent date (or created)" | app/print/page.tsx |
| QO | Quote PDF › parties | output | Customer (org, account code); Site (building, address, PO) | app/print/page.tsx `Parties` |
| QO | Quote PDF › body | output | Opening template, "Your request", "Work recommended", "Scope of work" template, "Equipment" | app/print/page.tsx |
| QO | Quote PDF › lines | output | "Labour — {h} h" + each quoted material "item × qty" with sell; Subtotal, GST 5%, Total CAD; quotedSellOverride replaces subtotal | app/print/page.tsx |
| QO | Quote PDF › terms | output | Estimate vs firm-price sentence; default "Valid 30 days…" if no Terms template; Exclusions, Terms, Closing templates; "Accepted by (name, signature)" / "Date" lines | app/print/page.tsx |
| WO | Field report › content | output | "FIELD REPORT #id · today"; parties; Opening; Request; Work performed; Technicians; Equipment serviced (tag type (location)); Time on site per entry; Materials used (qty × item); Closing; no prices | app/print/page.tsx |
| WO | Field report › signatures | output | Customer signature image + "name, date"; Technician names line | app/print/page.tsx |
| WO | Invoice print (from WO Invoices) | output | `/print?doc=invoice&id=`: Invoice/Progress invoice/Credit note; lines; GST; optional labour & material detail (contract default, `&detail=` toggle) | app/print/page.tsx |
| Print | Merge fields | rule | Templates merge customer, site, address, wo, po, date, valid_until, total, contact, company, phone | lib/logic.ts `MERGE_FIELDS`; components/doc-templates.tsx `docTextFor` |

## Dispatch / Schedule (`/dispatch`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Dispatch | Dispatch › title / mode text | rule | Modern "Dispatch"; Classic "Schedule". Sub: self-only "Self-scheduling: drag a job onto your own row." / "Your account can't self-schedule." / "Read-only view for this persona." / "Drag jobs from the backlog onto a technician's row. Drag blocks to move them." | app/dispatch/page.tsx |
| Dispatch | Dispatch › schedule permission | permission | `schedule.others` = schedule anyone; else self-only if `person.canSelfSchedule` or `schedule.self`; else read-only (no drag, no Schedule…) | app/dispatch/page.tsx; rules.ts |
| Dispatch | Dispatch › Previous / Today / Next | action | Shift by 1 day, 7 (week/7 days), 14 (list), 1 month (month) | app/dispatch/page.tsx |
| Dispatch | Dispatch › date title | output | Modern: day / "Week of …" / month / "… + 14 days"; Classic: centered "{ddd} YYYY-MM-DD" or range | app/dispatch/page.tsx |
| Dispatch | Dispatch › view switch (Modern) | filter | day, week, month, list | app/dispatch/page.tsx |
| Dispatch | Schedule › view switch (Classic) | filter | day, 7 days, week, month, list (7 days = from selected day; week = Mon start) | app/dispatch/page.tsx |
| Dispatch | Schedule › today / Refresh (Classic) | action | "today"; "Refresh" reloads page (Classic only) | app/dispatch/page.tsx |
| Dispatch | Dispatch › Colour / Colour By | filter | Status, Urgency, Contract type, Business unit (if units set), City, Technician, Work order; remembered in localStorage; legend shown on day/week | app/dispatch/page.tsx; components/wave9.tsx `blockTone`, `ColorLegend` |
| Dispatch | Dispatch › Map | action | Link to `/map` | app/dispatch/page.tsx |
| Dispatch | Dispatch › Time off | action | Toggles Time off & holidays panel; count "{n} to approve"; persona ≠ tech | app/dispatch/page.tsx |
| Dispatch | Dispatch › stat holiday banner | output | Day view: "Stat holiday: {note}. Nobody can be scheduled." | app/dispatch/page.tsx |
| Dispatch | Backlog / Unassigned › contents | rule | Panel "Backlog" (Classic "Unassigned"): open, not on hold WOs' Primary/Secondary Tech/Team Leader roles with no person, no start, or status Declined/Holding/Posted; sorted by urgency High→Low; count "{n} roles" | app/dispatch/page.tsx |
| Dispatch | Backlog › zone | filter | "All zones" + settings zones (building zone) | app/dispatch/page.tsx |
| Dispatch | Backlog › card | output | #id link, urgency, role status, building + zone, request, role type · skill (req.) · declined by | app/dispatch/page.tsx |
| Dispatch | Backlog › Suggest | output | "Suggest: {name} · {h}h this week" = least-loaded tech not off today, with skill (required filters) | components/wave9.tsx `useBalance` |
| Dispatch | Backlog › drag to row | action | Drop on tech lane at 30-min snap (06:00–20:00) keeps duration (default 2 h); week view keeps time of day or 08:00 | app/dispatch/page.tsx |
| Dispatch | Backlog › Schedule… form | action | Keyboard form: Technician (Choose…, locked to me if self-only, required), Date, Start (30-min step), Hours (0.5–12); "Schedule" / "Cancel"; start must be 06:00–19:30 | app/dispatch/page.tsx |
| Dispatch | Scheduling rule › time off | rule | Drop refused with toast if person off that day (approved time off or stat holiday) | app/dispatch/page.tsx; lib/logic.ts `offOn` |
| Dispatch | Scheduling rule › skill | rule | Required skill missing → refused "lacks required skill"; preferred skill missing → scheduled with warning | app/dispatch/page.tsx |
| Dispatch | Scheduling rule › self-only | rule | "Senior techs can schedule only themselves" / "Read-only for this persona" | app/dispatch/page.tsx |
| Dispatch | Scheduling › effect | action | Sets person, start, end; status → Assigned (unless Responding); clears confirmation if time/person changed; history "Scheduled {name} {time}"; push "New assignment"/"Visit moved" | lib/store.ts `scheduleRole`; PUT `/api/work-orders/:id`; push.ts |
| Dispatch | Day view › rows | output | Grouped "Journeyman"/"Apprentice" (Classic: collapsible "1) Journeyman (n)"); header "Technician" (Classic "Resource"); "{h}h booked · self" | app/dispatch/page.tsx |
| Dispatch | Day view › blocks | output | Modern "#id · status" + building; Classic "id name - address - request" + building; confirmed tick; red ring + ⚠ on overlap conflict; now line | app/dispatch/page.tsx |
| Dispatch | Day view › drag block | action | Move to another lane/time (same scheduling rules) | app/dispatch/page.tsx |
| Dispatch | Day view › resize | action | Drag right edge; 30-min snap, min 30 min; toast "#id now N h" | app/dispatch/page.tsx |
| Dispatch | Day view › time off lane | output | Hatched "Off · {kind} · note" | app/dispatch/page.tsx |
| Dispatch | Day view › block click | action | Opens WO | app/dispatch/page.tsx |
| Dispatch | Week / 7 days › grid | output | Tech × 7 days; weekly load bar "{h} / 40 h · has room / overbooked"; day header click → day view; holiday names; cells with "HH:MM #id" chips and day hours; "booked while off" warning | app/dispatch/page.tsx |
| Dispatch | Week / 7 days › drop on day | action | Drop chip/backlog card onto a day cell | app/dispatch/page.tsx |
| Dispatch | Month view | output | Mon–Sun grid: visits · hours, holiday, "{n} off", load bar vs available tech hours (8 h each), first 2 visits + "+n more"; click day → day view | app/dispatch/page.tsx `MonthView` |
| Dispatch | List view | output | 14 days from date, grouped by day: time range, tech, building · #id · role, request, confirmed tick, role status; "{n} visits"; click opens WO | app/dispatch/page.tsx `ListView` |
| Dispatch | List view › CSV | output | "schedule" CSV: Date, Start, End, Technician, Role, WO, Building, Address, Request, Status, Confirmed | app/dispatch/page.tsx |
| Dispatch | Dispatch › footer note | rule | "…Required skills block the drop; preferred skills only warn." | app/dispatch/page.tsx |
| Dispatch | Dispatch › closed WOs | rule | Closed WOs and quotes never shown on the board | app/dispatch/page.tsx |
| Dispatch | Time off & holidays › BC holidays {year} | action | Adds BC statutory holidays for this/next year (company-wide, personId 0); `schedule.others` | components/timeoff.tsx `TimeOffPanel`; lib/logic.ts `bcStatHolidays` |
| Dispatch | Time off › Requests awaiting approval | output | Person · kind · dates (days) · note; "Already scheduled then: #ids" clash warning | components/timeoff.tsx |
| Dispatch | Time off › Approve / Reject | action | Reject with "Reason (if rejecting)"; push to person; `schedule.others` (server too) | components/timeoff.tsx; PUT `/api/simple/timeoff/:id`; notify.ts `notifyTimeOff` |
| Dispatch | Time off › upcoming list / remove | action | Upcoming entries with status; trash removes (no confirm; server `office.records`) | components/timeoff.tsx; DELETE `/api/simple/timeoff/:id` |
| Dispatch | Time off › add form | field | Who (Whole company (holiday) / staff), Type (Vacation, Sick, Training, Stat holiday, Other), From, To (inclusive, ≥ From), Note; "Add (approved)" | components/timeoff.tsx |
| Dispatch | Time off › blocking rule | rule | Only approved (or office-entered, no status) time off blocks scheduling | lib/logic.ts `timeOffBlocks` |
| Dispatch | Calendar feed | output | Per-user ICS of own visits (token URL) | GET `/api/calendar/:token`; calendar.ts |

## Technician mobile — My jobs (`/my`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Mobile | My jobs › header | output | "My jobs", name · today's date | app/my/page.tsx |
| Mobile | My jobs › Today (n) | rule | My roles (not Declined) on open WOs starting today or Responding; sorted by start; "Nothing scheduled today." | app/my/page.tsx |
| Mobile | My jobs › Upcoming & open (n) | rule | Other own roles not Complete, by start (unscheduled last) | app/my/page.tsx |
| Mobile | My jobs › permission | permission | No gate; shows the signed-in person's roles (any persona) | app/my/page.tsx |
| Mobile | Job card › summary | output | #id, urgency, role status, building, start or "Not scheduled" · role type, request; Responding card highlighted and auto-open | app/my/page.tsx `JobCard` |
| Mobile | Job card › Map | action | Google Maps for address | app/my/page.tsx |
| Mobile | Job card › Call contact / Full WO | action | tel: first contact with phone, else link to WO view | app/my/page.tsx |
| Mobile | Job card › Confirm I'll be there {time} | action | When office asked; sets confirmedAt; then "Date confirmed {time}" | app/my/page.tsx; lib/store.ts `confirmDate` |
| Mobile | Job card › access | output | Access notes; access codes Reveal | app/my/page.tsx; components/site-codes.tsx |
| Mobile | Job card › Customer signature | action | Signature pad when Responding or Complete | components/signature.tsx |
| Mobile | Job card › instruction | output | Role instruction highlighted | app/my/page.tsx |
| Mobile | Job card › On my way | action | Role → Responding; disabled if already Responding or Complete | app/my/page.tsx; lib/store.ts `setRoleStatus` |
| Mobile | Job card › Need return | action | Saves work performed, role → Incomplete | app/my/page.tsx |
| Mobile | Job card › Complete | action | Requires Work performed text ("Write what you did first"); saves it, role → Complete | app/my/page.tsx |
| Mobile | Job card › Work performed (customer sees this on the portal) | field | textarea "What you found and what you did"; saves on blur | app/my/page.tsx |
| Mobile | Job card › Equipment tasks | action | Compact unit tasks/readings (same as WO view) | components/unit-tasks.tsx |
| Mobile | Job card › invoice-only | rule | "Fixed-price PM visit: no time or materials to enter." hides time/materials | app/my/page.tsx |
| Mobile | Job card › Time today | output | My hours on this WO today; "Logged …" split toast | app/my/page.tsx |
| Mobile | Job card › +0.5 / +1 / +2 / +4 h | action | Auto-split time for today | app/my/page.tsx; lib/store.ts `addTimeAuto` |
| Mobile | Job card › custom hours / Add | field | number step 0.25 "h" | app/my/page.tsx |
| Mobile | Job card › Procedure | action | Compact checklists (tick only; attach is office) | components/checklists.tsx |
| Mobile | Job card › Photos | action | Compact Take photo / Upload / public toggle | components/files.tsx |
| Mobile | Job card › Materials used (n) | output | "qty × item", status tag, "ETA date" | app/my/page.tsx |
| Mobile | Job card › Picked up / Received | action | Tech to Pickup or Office Received → "Picked up"; Ordered-Tech → "Received"; both set Tech Received | app/my/page.tsx; lib/store.ts `updateMaterials` |
| Mobile | Job card › add material | field | "Part / material" (price-book datalist), Quantity, Where it comes from: From my truck / I'll order it / Office to order | app/my/page.tsx |
| Mobile | Job card › material Add | action | Price-book hit fills type/cost/vendor, else Parts with no cost; status stamped; personId = me; "Office to order"/"Tech to order" pushes office | app/my/page.tsx; push.ts |
| Mobile | End of day › summary | output | "{h} h logged today"; warning "No time entered today. Add your hours on each job first." | app/my/page.tsx `EndOfDay` |
| Mobile | End of day › I'm off site and safe | field | checkbox default on; unchecked → "What happened? The office will call you." | app/my/page.tsx |
| Mobile | End of day › Close my day | action | Saves DayDone (hours, safe, note); then "Day closed at … · safety issue reported"; server: own day only unless `office.records` | app/my/page.tsx; PUT `/api/simple/daydone/:id` |
| Mobile | My time off › Request | action | Type (Vacation, Sick, Training, Other), Note, From, To; "Send request" → status Requested; office push | components/timeoff.tsx `MyTimeOff`; PUT `/api/simple/timeoff/:id` |
| Mobile | My time off › list / Withdraw | action | Upcoming own time off with status/decision note; "Withdraw" pending request | components/timeoff.tsx |
| Mobile | Open jobs you can take (n) | output | Posted, unassigned Primary/Secondary Tech roles on open WOs; skill note "you don't have this skill"; persona tech only | components/wave7.tsx `RolePool` |
| Mobile | Open jobs › Take it | action | Claims role (person = me, status Holding); disabled if required skill missing; history "… took the posted role from the pool" | components/wave7.tsx; lib/store.ts `claimRole`; rules.ts |
| Mobile | This device › Install Plenum | action | PWA install prompt / instructions | components/device.tsx `DeviceCard` |
| Mobile | This device › Notifications | action | Turn on (subscribe + test), Send test, Turn off | components/device.tsx; POST/DELETE `/api/me/push`, POST `/api/me/push/test` |
| Mobile | This device › My visits in my calendar | action | Calendar link, Copy, Add to Google Calendar / Outlook / Apple Calendar, "New link" (confirm; old link stops) | components/device.tsx; GET/POST `/api/me/calendar` |
| Mobile | Offline | rule | Edits queued in outbox and merged on reconnect; files need connection | lib/api.ts; components/files.tsx |

## Automations (server, hourly)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Auto | Quote follow-up email | rule | Sent quote, not closed, no answer after quoteFollowUpDays (7) → Quote/Property/Key Contact once; marks autoFollowUpAt | automail.ts |
| Auto | Visit reminder email | rule | Day before a scheduled Primary Tech/Team Leader visit (Assigned/Responding), not on hold → Property/Key Contact once per date | automail.ts |
| Auto | Status emails | rule | WOs created after switch-on: on Assigned ("Scheduled – …") and Complete ("Work completed – …") → Property/Key Contact; once each (statusMailed) | automail.ts |
| Auto | Unassigned work alert | rule | Daily ≥07:00: open, not on hold, Unassigned WOs older than staleDays (2) → staleTo list | automail.ts |
| Auto | Weekly summary | rule | Monday ≥07:00: open/unassigned/complete WOs, quotes waiting, invoiced last 7 days, open safety issues → weeklyTo | automail.ts |
| Auto | Automation settings permission | permission | `settings.edit` (Settings › Automatic emails) | components/email.tsx `AutoEmailSettings` |
