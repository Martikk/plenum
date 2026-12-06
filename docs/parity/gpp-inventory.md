# GamePlanPro (GPP) inventory — parity audit

Read-only walk-through of the GPP **test** instance (client ver. 5380, system ver. 8.280), 2026-12-06.
Structure only: labels, field types, validation rules (taken from the client-side `validate[...]` classes), option lists of generic dropdowns, grid columns, buttons, tabs, menu items, tooltips. No customer/staff/building data, amounts or record numbers are recorded. Option lists that consist of people (technicians, users, contacts) are noted as "staff list" only.

Conventions used in "Behaviour":
- **req** = client-side `validate[required]`; **opt** = optional with format check.
- `currency` = money, `2decimal` = number with 2 decimals, `dateFormat` = date picker (YYYY-MM-DD), `dateTimeFormat` = date+time picker.
- "RO" = read-only/calculated on screen.
- Search screens: every filter is an AND-combined criterion; every search grid has paging (First / Previous 50 / Next 50 / Last), **Show Max**, **Excel** and **CSV** export, and **Add to list** (bulk-pick IDs) unless stated otherwise. Range filters are pairs (from / to).
- All record cards share: tab bar, **Expand All (Ctrl+Alt+A)** toggle, **Save** button per tab, **History & Files** tab (see Home / common rows), and an **Action** menu with Refresh, Share This Screen, Make Note, Open In New Tab, Admin Screen, Ask Ucora, Log Out.

URL pattern: `#?ptxUserType=M&ptxModule=<Module>&ptxAction=s&ptxSubAction=&ptxSubSubAction=&pidObjID=<id>` for cards; `ptxModule=Search&ptxAction=x&ptxSubAction=<WO|Org|Person|Con|Bldg|Equip|Project|Vac|Profile|Inv|WOAssign|Time|Part|Proc|SavedSearch|Touch|History>` for search screens.

## Home

| Area | GPP screen › element | Kind | Behaviour | How to reach |
|---|---|---|---|---|
| Home | Top bar › company logo + "Testing" badge | output | Environment badge; banner "Testing System. No live data." dismissible (×) | any screen |
| Home | Top bar › Find (button + text box) | action | Global quick search. Tooltip: search by entity name or ID; `+` prefix = starts-with; suffix `-*` = most recent WO of a customer (e.g. `Mayfair*-*`); `my` = your most recent WO; tag + space = equipment by tag; Ctrl+click opens new tab | Top bar |
| Home | Top bar › Find dropdown | action | 17 search screens: Work Orders/Quotes, Organizations, People, Contracts, Buildings, Equipment, Projects, Time Off, Maint Profiles, Invoices/Credits, Roles Assigned, Time Entries, Material Entries, Procedures, Saved Searches, User Activity, History | Top bar › Find ▾ |
| Home | Top bar › Action dropdown (global) | action | Refresh, Open In New Tab, Day Done, Schedule, Your Time Summary, Assignments Map, Admin Screen, Help Screen, Ask Ucora, Log Out. On a record card the menu becomes context-specific (see each card) | Top bar › Action ▾ |
| Home | Top bar › user name | output | Shows logged-in user's name (link to own Person card) | Top bar |
| Home | Footer › company name + phone; "GamePlanPro System by Ucora" | output | Static | every screen |
| Home | Login dialog › Username, Password, Remember Me (checkbox with help icon), Forgot Password? link, Log in / Cancel | field | Username text, password masked; Remember Me keeps session; message "You must log in and have adequate permissions to access the system." for guest | Landing page › Login |
| Home | Dashboard › tab bar | action | Tabs with live counts: Your Assignments (n), Roles in Pool (n), Roles On Hold (n), Cust Requests (n), Unassigned Orders (n), Technicians; ⤢ Expand All (Ctrl+Alt+A). Tabs scroll to sections of one long page | Home |
| Home | Dashboard › activity ticker | output | "N days ago, <user> viewed <entity>. Click for more…" recent-activity ticker; **Dismiss** link | Home (top) |
| Home | Company Notices grid › columns ID, Note, Alert, Pending, By, Date | column | Notes flagged as alerts (e.g. attached PDF on-call schedules) shown company-wide; Alert shown in red; ID links to history note | Home › Your Assignments |
| Home | Company Notices › Alerts Filter | filter | Client-side text filter over the grid | Home |
| Home | Company Notices › Excel / CSV icons | output | Export grid | Home |
| Home | Your Active Assignments grid › columns WO ID/Status, Bldg Name/Location, Sched Start, Est/Worked, Type, City, Other Techs, Team Leader, Status & Parts, Assigned, Created | column | Grouped by contract type rows ("Service Work Orders", "Installation Work Orders", …). Bldg cell shows Location + Summary (truncated customer request). Est/Worked = estimated vs worked hours + "Left". Type = `Service-Plumbing (S-P-WO)` | Home › Your Assignments |
| Home | Your Active Assignments › Respond button per row | action | Sets the user's role on that WO to Responding (write – not clicked) | Home › Your Assignments |
| Home | Your Active Assignments › Schedule button | action | Opens the Schedule calendar | Home |
| Home | Your Active Assignments › WO Assignments Filter, Excel, CSV | filter | Client-side filter + export | Home |
| Home | Status & Parts column › help | rule | Tooltip: "Parts Required / Parts Ordered / Parts Received"; "Part status is # of parts received, over # of parts the warehouse is handling, over the total # of parts" (rendered e.g. `0/0/1`) | Home |
| Home | All Held Postings grid (Roles On Hold) › columns WO ID, Type, Client, Address, Role / Skills, Sched Start, Sched End, Due Date, Status, Assigned, Created | column | Roles in status Holding/Posted awaiting a tech; Role/Skills lists required skills | Home › Roles On Hold |
| Home | All Held Postings › Held Postings Filter | filter | Client-side filter | Home › Roles On Hold |
| Home | Roles in Pool section | column | Posted roles a technician may take (count shown on tab); same grid layout as Held Postings | Home › Roles in Pool |
| Home | Cust Requests section | column | Work requested online by customers (portal), count on tab; grid empty in test | Home › Cust Requests |
| Home | Unassigned Service/Install Work Orders (Max 200) grid › columns ID, Type, Client, Address, Due Date, Status, Assigned, Created | column | Max 200 rows; Type `(S-P-WO)` / `(S-P-QO)`; Client cell includes description; Status `Unasn` + parts counter; Assigned lists roles e.g. "Quoted By: <name> (Lead), Comp" | Home › Unassigned Orders |
| Home | Unassigned Orders › filter, Excel, CSV | filter | Client-side filter + export | Home › Unassigned Orders |
| Home | Technician Status grid › columns ID (status dot), Technician, Responded, Sched Start, Sched End, Due, Location, Time Off Start/End, Hrs Load, WIP $ | column | Dot: Green (D) = Day Is Done, Amber (N) = Day Is Not Done, Black (V) = On Vacation | Home › Technicians |
| Home | Technician Status › Hrs Load | rule | "Estimated hours of incomplete quoted time. Updated hourly." | Home › Technicians |
| Home | Technician Status › WIP $ | rule | "Estimated dollars not yet billed for. Updated hourly." | Home › Technicians |
| Home | Technician Status › Technicians Filter | filter | Client-side filter | Home › Technicians |
| Home | Any card › History & Files tab › Upload Files, Show Images, Select Images | action | Attach files to the entity; image gallery view; multi-select images | every card |
| Home | Any card › History & Files grid › columns ID, Type, History, Access, Alert, Pending, By, Date | column | Type filter dropdown: (All), Note, Quote, File, Change, Doc, Email Sent, Invoice Reminder, Procedure, Alert: Responding - Tech/Mgmt, Alert: WCB - Tech/Mgmt, Alert: Day Done - Tech/Mgmt, Day Done Registered, Quote Reminder | every card |
| Home | Action › Make Note (dialog "Note (Ctrl+Alt+I)") | field | Preset (dropdown of note presets), Note (textarea), checkboxes Public / Alert / Pending / Reminder (hot list), Email (TO) staff list (multi rows); Save / Cancel. Saving writes a History note and optionally emails | any card › Action › Make Note |
| Home | Action › Share This Screen | action | Creates a short link to the current screen (server write "ShortLink:create_link") and offers to send it — not inspected (write) | any card › Action |
| Home | Action › Ask Ucora | action | Modal "Ask Ucora" (vendor AI/help assistant), Close | Action ▾ |
| Home | Action › Open In New Tab / Refresh | action | Duplicate current screen in a browser tab / reload entity (warns if unsaved changes) | Action ▾ |
| Home | Unsaved-changes guard | rule | Navigation actions call "check if dirty" and warn before leaving a modified form | all cards |

## Work orders & quotes

| Area | GPP screen › element | Kind | Behaviour | How to reach |
|---|---|---|---|---|
| Work orders & quotes | Search Work Orders & Quotes › header | output | Title with total count "(n)" | Find › Work Orders/Quotes |
| Work orders & quotes | WO search › ID(s) | filter | Text, list of IDs | Find › Work Orders/Quotes |
| Work orders & quotes | WO search › Previous ID | filter | Text (parent/previous WO id) | same |
| Work orders & quotes | WO search › WO/Quo Name | filter | Text | same |
| Work orders & quotes | WO search › Business Unit | filter | Select: Allied, Island, Lower Mainland | same |
| Work orders & quotes | WO search › WO/Quote | filter | Select: Work Order, Quote | same |
| Work orders & quotes | WO search › Contract Type | filter | Select: Installation, Maintenance, Service | same |
| Work orders & quotes | WO search › Service Type | filter | Select: Consult, Controls, Fleet, HVAC, Hydronics, Meetings, Piping, Plumbing, Standby, Tools, Training | same |
| Work orders & quotes | WO search › Internal | filter | Select: Internal, Not Internal | same |
| Work orders & quotes | WO search › Bill Type (billable flag) | filter | Select: Billable, Non-Billable | same |
| Work orders & quotes | WO search › Org / C/O Org / Parent Org | filter | Text (customer, care-of org, parent org) | same |
| Work orders & quotes | WO search › Bill Type (detailed) | filter | Select: Billable, Non-Billable All-Inclusive, Non-Billable Other, Non-Billable Training, Non-Billable Warranty | same |
| Work orders & quotes | WO search › Estimate Type | filter | Select: Not PM Proposal, PM Proposal, Firm Price Or Estimated, Firm Price, Estimated, Not Quoted Nor Estimated | same |
| Work orders & quotes | WO search › Price Pending | filter | Select: Price Pending, Show Price | same |
| Work orders & quotes | WO search › Callback | filter | Select: Callback, Not Callback | same |
| Work orders & quotes | WO search › Requested Online | filter | Select: Requested Online (portal requests) | same |
| Work orders & quotes | WO search › Hold | filter | Select: On Hold, Not On Hold | same |
| Work orders & quotes | WO search › GPP-AI Use | filter | Select: GPP-AI Used, GPP-AI Not Used | same |
| Work orders & quotes | WO search › Description | filter | Text | same |
| Work orders & quotes | WO search › Equip ID / Equip Tag | filter | Text | same |
| Work orders & quotes | WO search › Building ID / Building/Address / Location / Parent Building | filter | Text | same |
| Work orders & quotes | WO search › Bldg City | filter | Select of 34 cities (Metro Vancouver, Island, a few out-of-province) | same |
| Work orders & quotes | WO search › Reconciled | filter | Select: Reconciled, Unreconciled, No Material | same |
| Work orders & quotes | WO search › Material / Labour | filter | Selects: Has / Has No Material; Has / Has No Labour | same |
| Work orders & quotes | WO search › GPS (from/to) | filter | Coordinate range; used with proximity sort | same |
| Work orders & quotes | WO search › KPI Exclusion | filter | Select: Excluded from KPI, Included in KPI | same |
| Work orders & quotes | WO search › PO # | filter | Text | same |
| Work orders & quotes | WO search › GP% Margin | filter | Select: At or above 40%, Less than 40%, Crossed above 40% (threshold is 40% in this build) | same |
| Work orders & quotes | WO search › GP% Alerted Date | filter | Date range | same |
| Work orders & quotes | WO search › Sales Rep | filter | Text (person) | same |
| Work orders & quotes | WO search › Assigned Person + role | filter | Text person + Select role: Copy To, Internal, Invoice Contact, Key Contact, PO# Contact, Primary Tech, Property Contact, Quote Contact, Secondary Tech, Team Leader | same |
| Work orders & quotes | WO search › While Quoting | filter | Select: Not While Quoting, While Quoting | same |
| Work orders & quotes | WO search › Quote Sent / Quote Approved | filter | Date ranges | same |
| Work orders & quotes | WO search › Quote Reject Reason | filter | Select: None Specified, Client decided to go with another vendor, Client postponed or canceled the project, Lack of urgency or follow-up, Missing details or unclear information, Price is too high, Project timeline is too long or not acceptable, Scope does not meet expectations | same |
| Work orders & quotes | WO search › Quoted Amount / Invoiced Amount | filter | Money ranges | same |
| Work orders & quotes | WO search › WO Date Complete / QO Date Complete / Date Closed / Created Date / Updated Date / Due Date | filter | Date ranges | same |
| Work orders & quotes | WO search › Maint Run (year + month) | filter | Year text (YYYY) + month select | same |
| Work orders & quotes | WO search › Quote Urgency | filter | Select: High, Low, Medium | same |
| Work orders & quotes | WO search › Invoice | filter | Select: Progress Billed, Has No Invoice, Has Invoice | same |
| Work orders & quotes | WO search › Import Processed | filter | Select: Import Processed, Import Not Processed | same |
| Work orders & quotes | WO search › Team Leader | filter | Select (staff list) | same |
| Work orders & quotes | WO search › Quote (follow-up state) | filter | Select: Quote Sent No Followup 2, Quote Sent No Followup, Quote Sent, Quote Not Sent, Incomplete Recommendation | same |
| Work orders & quotes | WO search › Status | filter | Select: Approval Required, Work In Progress, Not Closed, Unassigned, Assigned, Responding, Incomplete, Complete, Closed | same |
| Work orders & quotes | WO search › Report Options | output | Select switches grid to a report: Pull Through Report, Monthly Revenue Report, Quote Report, Total WIP, Total Est/Act Time, Average Times | same |
| Work orders & quotes | WO search › result columns | column | ID, Proximity, WO/QO, Type, Client, Address/Description/Equip, Urgency, QO Sent Date, Quoted, Invoiced, Technician, Status & Parts, Created | same |
| Work orders & quotes | WO search › totals | output | Read-only totals of Quoted (sell) and Invoiced for the result set | same |
| Work orders & quotes | WO search › "Click to find nearby Work Orders" | action | Proximity search around a result row | same |
| Work orders & quotes | WO card › header | output | Icon + ID badge, "<Contract type> <Service type> ● Work Order / Quote", [location] | WO card |
| Work orders & quotes | WO card › tabs | action | Main, Fees, Roles, Equipment, Materials, Time, Invoices, Past WOs, History & Files (count badge), ⤢, Save | WO card |
| Work orders & quotes | WO Main › Work Order | field | RO, generated name `<Contract name>-<id>-WO` | WO card › Main |
| Work orders & quotes | WO Main › Status | field | RO. Rule (tooltip): "The WO Status is derived from the status of all the Roles. When converted from a quote, Roles assigned while quoting are ignored." | WO card › Main |
| Work orders & quotes | WO Main › Caller | field | Text | WO card › Main |
| Work orders & quotes | WO Main › Previous WO | field | Integer (opt); links a follow-up WO | WO card › Main |
| Work orders & quotes | WO Main › PO # | field | Text; contract may make PO required / default it | WO card › Main |
| Work orders & quotes | WO Main › Organization | field | RO, derived from contract; label is a link to the Org card (opens new tab) | WO card › Main |
| Work orders & quotes | WO Main › Building Address | field | **req**; lookup "Search Building (or * for all)"; "+" creates new building; map icon "View on Map" | WO card › Main |
| Work orders & quotes | WO Main › Location | field | **req** text (free-text site address shown on WO) | WO card › Main |
| Work orders & quotes | WO Main › Zone | field | RO (from building/locker) | WO card › Main |
| Work orders & quotes | WO Main › Contract | field | **req** lookup; tooltip: search by company, service type, building; `(S-H)` = Service-HVAC, `(M-H)` = Maintenance-HVAC; wildcards `dorset*(S-P)*123 Street`; "+" creates contract | WO card › Main |
| Work orders & quotes | WO Main › Building Access (Show Info / Hide Info) | output | Expands building access notes/keys from the building card | WO card › Main |
| Work orders & quotes | WO Main › Building Contacts | output | List of building positions (position, name, phone, email links) | WO card › Main |
| Work orders & quotes | WO Main › Bill Type | field | **req** select: Billable, Non-Billable All-Inclusive, Non-Billable Other, Non-Billable Training, Non-Billable Warranty | WO card › Main |
| Work orders & quotes | WO Main › Date Due | field | dateTime (opt) | WO card › Main |
| Work orders & quotes | WO Main › Urgency | field | Select: High, Low, Medium | WO card › Main |
| Work orders & quotes | WO Main › Notes | output | Banner "See bldg access info above"; "N Notes need review – View" (pending notes) | WO card › Main |
| Work orders & quotes | WO Main › Customer Request | field | Textarea. Rule: displayed on invoices; always visible to the customer (portal), even before completion | WO card › Main |
| Work orders & quotes | WO Main › Internal Instructions | field | Textarea; internal, not visible to customer | WO card › Main |
| Work orders & quotes | WO Main › GPP-AI-MOTIV Instructions | action | Generates "IVY" motivation instructions for the primary tech from their career goals (AI) | WO card › Main |
| Work orders & quotes | WO Main › Work Performed | field | Textarea; help gives template: Title / Work Performed / Equipment Details; "Replace Brackets" helper | WO card › Main |
| Work orders & quotes | WO Main › GPP-AI Work | field | Textarea with AI-rewritten work description; actions "GPP-AI" (generate) and "Overwrite Original" | WO card › Main |
| Work orders & quotes | WO Main › Detail Info (expander) | action | Reveals extra fields below | WO card › Main |
| Work orders & quotes | WO Main › Quote Approved (by) | field | Person lookup | WO card › Main › Detail Info |
| Work orders & quotes | WO Main › Hold | field | Checkbox (puts WO on hold) | WO card › Main › Detail Info |
| Work orders & quotes | WO Main › Closed | field | Checkbox RO (closed state) | WO card › Main › Detail Info |
| Work orders & quotes | WO Main › C/O Org | field | Lookup; "Care-of company on the invoice" | WO card › Main › Detail Info |
| Work orders & quotes | WO Main › Callback | field | Checkbox "Is this a potential callback?" | WO card › Main › Detail Info |
| Work orders & quotes | WO Main › Schedule Colour | field | Colour picker; colour of WO on the schedule | WO card › Main › Detail Info |
| Work orders & quotes | WO Main › Date Created / WO Closed | field | RO timestamps | WO card › Main › Show More Dates |
| Work orders & quotes | WO Main › Quote Assigned / Quote Responded / Quote Complete / Quote Sent / Quote Approved | field | dateTime (opt). Rule: "Quotes with a Quote Sent date are visible by customers when they log in." | WO card › Main › Show More Dates |
| Work orders & quotes | WO Main › Followed-up 1 / Followed-up 2 | field | date (opt); feeds "Quote Sent, No Followup (2)" filters and Quote Reminder history | WO card › Main › Show More Dates |
| Work orders & quotes | WO Main › WO Assigned / WO Responded / WO Complete / Invoiced | field | dateTime (opt) milestone stamps (used by Average Times / KPI reports) | WO card › Main › Show More Dates |
| Work orders & quotes | WO Roles grid › columns ID, Role / Person Assigned, Scheduled Start / End, Status / Date / Complete All, Instruction | column | One row per role; "Lists date role created and date of last status change" (hover shows who created/updated) | WO card › Roles |
| Work orders & quotes | WO Roles › new row: Role | field | Select: Copy To, Internal, Invoice Contact, Key Contact, PO# Contact, Primary Tech, Property Contact, Quote Contact, Secondary Tech, Team Leader. Rule: "Only roles associated with the Contract can be selected" for contact roles | WO card › Roles |
| Work orders & quotes | WO Roles › Assigned Contact | field | Person lookup. Prefixes: `+~` company staff, `+-` staff with matching mandatory skills (rotating or by name), `++` client contacts only, `*` all | WO card › Roles |
| Work orders & quotes | WO Roles › Sched Start / Sched End | field | dateTime (opt); rule Start < End, End > Start | WO card › Roles |
| Work orders & quotes | WO Roles › Status | field | Select: Holding, Posted, Assigned, Declined, Responding, Incomplete, Complete | WO card › Roles |
| Work orders & quotes | WO Roles › Instruction | field | Textarea per role | WO card › Roles |
| Work orders & quotes | WO Roles › Complete All | action | "Set all assignments to Complete" (write – not clicked) | WO card › Roles |
| Work orders & quotes | WO Roles › Clear Assignee / Delete Role | action | Per-row buttons (write – not clicked) | WO card › Roles |
| Work orders & quotes | WO Roles › Required skills sub-rows | field | Skill select (15 skills: Backflow Ticket, Boiler Tech / Hydronic Heating Specialist, Carpentry, Controls Tech, Drainage Tech, Gas Fitter - A/B Ticket, HVAC - Apprentice/Journeyman, Island Department, Plumber - Apprentice/Journeyman, Refrigeration Mechanic, Service Coordinator, Warehouse Assistant) + "Mandatory Skill?" checkbox | WO card › Roles (tech rows) |
| Work orders & quotes | WO Roles › Alert sub-rows | rule | Alert on (dateTime) + status + Alert Contact. "Specify a date to have an alert emailed if the specified status has not been achieved prior. No date = email when status is achieved. Blank contact = yourself; `.` = the person assigned to the role" | WO card › Roles (tech rows) |
| Work orders & quotes | WO Roles › Request Confirmation | action | Sends schedule-confirmation request to customer; checkboxes "confirmation requested?" and "scheduled date confirmed?" (feeds Confirmation Was Received / Is Late filters) | WO card › Roles |
| Work orders & quotes | WO Roles › IVY icon per person | output | Opens person's IVY career goals | WO card › Roles |
| Work orders & quotes | WO Equipment › Filter Equipment List + Sort By | filter | Text filter "Eq Name / ID / Tag / Note…"; sort select (11 options) | WO card › Equipment |
| Work orders & quotes | WO Equipment grid › columns ID, Select Existing Equipment, Tag / Location / Info, Actions, Sort | column | Equipment linked to the WO | WO card › Equipment |
| Work orders & quotes | WO Equipment › Select existing… / New Equip | field | Lookup by tag/wildcards (`misc-drain*6022`) or create new equipment inline; buttons Quote / WO per equipment (create quote/WO for that equipment – not clicked) | WO card › Equipment |
| Work orders & quotes | WO Equipment rule | rule | Print Report is refused if no equipment: "Equipment must be assigned before printing the report." | WO card › Action › Print Report |
| Work orders & quotes | WO Materials grid › columns ID, Rec'd, Worker, Qty, Part, Type, Vendor, Internal Note, Pretax Unit Cost, PST Exempt, Override and Price, Part Sell, Vendor Invoice, Invoice Date, Status, ETA | column | Material lines; totals "Parts Cost" and "Act Total" RO | WO card › Materials |
| Work orders & quotes | WO Materials › Rec'd | field | Checkbox (reconciled/received by accounting) | WO card › Materials |
| Work orders & quotes | WO Materials › Worker | field | Select (WO staff) | WO card › Materials |
| Work orders & quotes | WO Materials › Qty | field | 2decimal (opt) | WO card › Materials |
| Work orders & quotes | WO Materials › Part / Vendor / Internal Note | field | Text / vendor lookup / textarea | WO card › Materials |
| Work orders & quotes | WO Materials › Type | field | Select: Equipment, Filters from Stock, Materials, Other, Parts, Quote Fee, Refrigerant Purchased, Refrigerant from Stock, Subtrade, Supplies, Tools, Truck Charge, Truck Stock Purchased, Truck Stock from Stock | WO card › Materials |
| Work orders & quotes | WO Materials › Pretax Unit Cost | field | **req** currency | WO card › Materials |
| Work orders & quotes | WO Materials › PST Exempt | field | Checkbox | WO card › Materials |
| Work orders & quotes | WO Materials › Override price? + price | field | Checkbox enables manual sell price (**req** currency); otherwise Part Sell calculated (RO) from cost × markup | WO card › Materials |
| Work orders & quotes | WO Materials › Vendor Invoice / Invoice Date | field | Text / date (opt) | WO card › Materials |
| Work orders & quotes | WO Materials › Status | field | Select: Tech to Order, Taken from Truck, Tech to Pickup, Office to Order, Ordered-Tech, Ordered-Office, Tech Received, Office Received (default Tech to Order) | WO card › Materials |
| Work orders & quotes | WO Materials › ETA | field | date (opt) | WO card › Materials |
| Work orders & quotes | WO Materials › Copy | action | Copy a material line | WO card › Materials |
| Work orders & quotes | WO Time grid › columns ID, Worker, Date of Work, Total Hours, Type, Internal Note, Created By | column | Labour lines; total "Total Actual Work Hrs" RO | WO card › Time |
| Work orders & quotes | WO Time › Date of Work | rule | dateTime (opt). "Leave date blank for estimated time. Enter a date for actual time." (same grid holds estimate and actual) | WO card › Time |
| Work orders & quotes | WO Time › Total Hours | field | 2decimal, min −1000, max 1000 | WO card › Time |
| Work orders & quotes | WO Time › Type | field | Select (default Regular): Regular, OT 1.5 (over 8 hours) Mon-Fri, OT 2.0 (over 12 hours) Mon-Fri, Call Out 1.5 (first 8 hours) Evenings & Sat/Sun/Stat, Call Out 2.0 (first 8 hours) Evenings & Sat/Sun/Stat, Call Out 2.0 (over 8 hours) Sat/Sun/Stat, OT 1.5 Accounting Use only | WO card › Time |
| Work orders & quotes | WO Fees › Rates › Proposal Name | field | RO here; "Entering a proposal name turns this quote into a PM proposal" | WO card › Fees |
| Work orders & quotes | WO Fees › Rates › Quote Approved | field | RO (who approved) | WO card › Fees |
| Work orders & quotes | WO Fees › Rates › Apprentice Rate / Journeyman Rate | field | **req** currency ≥0; defaulted from contract | WO card › Fees |
| Work orders & quotes | WO Fees › Rates › Response Time Hrs | field | **req** 2decimal 0–48 | WO card › Fees |
| Work orders & quotes | WO Fees › Rates › Subtrade Markup | field | **req** 2decimal 0–2 (multiplier) | WO card › Fees |
| Work orders & quotes | WO Fees › Rates › Installation Markup | rule | **req** 0–2. "Straight materials markup on install work orders only. Overrides the subtrade markup on installs. Does not impact labour markup." | WO card › Fees |
| Work orders & quotes | WO Fees › Rates › Quote Markup | rule | **req** 0–2. "Markup applies to quoted labour only. Does not impact materials. Applies to all contract types." | WO card › Fees |
| Work orders & quotes | WO Fees › Estimate vs Actual panel | output | RO rows (Actual + Margin): Work Time, Work & Quote Time, Labour Cost, Labour Sell (+margin), Parts Cost, Parts Cost with PST, Parts Sell (+margin), Total Cost, Total Cost with PST, Total Sell Calc, Sell Override, Total Sell (+margin, red if negative), Total Invoices (+ invoice margin using actual labour + parts cost incl. PST), WIP, WIP with PST. Note "Est includes Quo Markup. Act does not." | WO card › Fees |
| Work orders & quotes | WO Fees › Sell Override (quotes) | field | "Override calculated quote amount?" checkbox + amount | Quote card › Fees |
| Work orders & quotes | WO Invoices › Progress Bill | field | Checkbox: "If more than one invoice is required, check this box until all invoices are sent." | WO card › Invoices |
| Work orders & quotes | WO Invoices grid › columns Invoice #, Date, SubTotal, Taxed Amount | column | Invoices generated from this WO | WO card › Invoices |
| Work orders & quotes | WO Past WOs › Quotes grid › columns ID, Quote, Type, Service, Description, Urgency, Status, Created | column | Other quotes at the same building | WO card › Past WOs |
| Work orders & quotes | WO Past WOs › Work Orders grid › columns ID, Work Order, Type, Service, Description, Urgency, Status, Created | column | Past WOs at the same building | WO card › Past WOs |
| Work orders & quotes | WO card › Action menu | action | Refresh, Delete, Share This Screen, Lookup Equip, Make Note, Add Procedure, Print Report, Create Invoice, Copy To New, Open In New Tab, Admin Screen, Ask Ucora, Log Out | WO card › Action ▾ |
| Work orders & quotes | WO Action › Lookup Equip | action | Opens Equipment search pre-linked to this WO (source WO), to pick equipment | WO card › Action |
| Work orders & quotes | WO Action › Print Report | output | Opens "WOPrint" in new tab: WORK REPORT header with business-unit name + phone, customer mailing address, Work Order #, Account (customer acct code), Status, Date Printed, Buildings, Equipment (tag, type, BU tag #), Work Performed (placeholder until complete), Disclaimer text | WO card › Action › Print Report |
| Work orders & quotes | WO Action › Create Invoice | action | Generates an invoice from WO labour + materials (write – not clicked) | WO card › Action |
| Work orders & quotes | WO Action › Copy To New | action | Copies WO into a new record (write – not clicked) | WO card › Action |
| Work orders & quotes | WO Action › Delete | action | Deletes WO (not clicked) | WO card › Action |
| Work orders & quotes | Client actions found in code (other WO/quote menu items) | action | Preview Invoice / Invoice PDF, Generate Quote (`woquo`), Copy Quote, Carry files to new WO, All New (WO+quote) / All New no WO, Customer "open new" request, Inspection open, New Issue | WO/Quote card › Action (depends on state) |
| Home | Search screens (all) › Action menu | action | Create New (WO search only), Share This Search (email link to the search), Save Search (stores criteria as Saved Search), Clear Parameters, Configure Your Screen (choose which filters show; saved per user), Show N Hidden Parameters, Open In New Tab | any Find screen › Action ▾ |
| Home | Search screens (all) › date-range help | rule | Tooltip: Param1 only = ≥ value; Param2 only = ≤ value; both = between inclusive; equal values = exact day | any Find screen |
| Home | Keyboard shortcuts | action | Alt Q quick-search menu, Alt S search menu, Alt N new menu, Alt A action menu; Ctrl Alt I Make Note; Ctrl Alt H refresh; Ctrl Alt O/P/W/E quick-search Org/Person/WO/Document; Ctrl Alt S (or J) save / run search; Ctrl Alt N create new from search; Ctrl Alt T open in new tab; Ctrl Alt A expand/collapse all; Ctrl Alt D duplicate record (Copy To New); Ctrl Alt U User Activity; Ctrl Alt C Schedule; Ctrl Alt L Time Summary; Ctrl Alt V Version log | Help Screen › Shortcut Keys |
| Home | Find menu › magnifier icon per entity | action | Opens a quick-search prompt for that entity type | Find ▾ |
| Home | Find menu › "+" per entity | action | Opens a blank "New" form (Work Orders/Quotes "+" has submenu Work Order / Quote). Available for WO/Quote, Organization, Person, Contract, Building, Equipment, Project, Time Off, Maint Profile. Not available for Invoices, Roles, Time, Material, Procedures, Saved Searches, User Activity, History | Find ▾ › + |
| Home | New-record forms (common) | rule | Same layout as the existing card; header "New / <Entity> ● New"; the per-tab Save buttons read **Create**; nothing is stored until Create is pressed | Find ▾ › + |
| Home | Help Screen › sections | output | System Help and Tips: Role Statuses, Shortcut Keys, Easy Date/Time Entry (Date, Datetime, Relative demo fields), Setting Reminders (Notes, Reminder Notes, Future Reminders, Entity Watches, Role Alerts, Company Notices), Security Tips, Misc Tips, Setting Contract Rates, General Tips, System Features, Data Diagram | Action › Help Screen |
| Home | Help Screen › System Features checklist | field | Grid ID / Acknowledged (checkbox) / Feature / Description — "Track your learning by checking off each feature". 32 features: Entities, Consistent Screens, Universal History Log, Powerful Notes, Reminders, Tasks, Preset Notes, Quick Searching, Powerful Searching, Email Searches, Email Entities, Email Documents, Document Templates, Work Order Roles, Status Alerts, Copy-to-New, Move, Issue Posting, Flexible Security, Version Control, User Activity Log, Activity Statistics, User Metrics, Filtering and Sorting, All Platforms, Scheduling Calendar, Proposal Generator, Wikis, Vacation Management, Scheduled Maintenance, Role Management, Video Calling | Action › Help Screen |
| Home | Help › Easy date entry | rule | Date fields accept typed shortcuts and relative values (demo fields "Try a date", "Try a date and time", "Try a relative to datetime field") | Action › Help Screen |
| Home | Misc tips (documented behaviour) | rule | Undo a pending insert by clicking the green "New" indicator; undo a pending delete by clicking the trash can again; Ctrl+click / long-press to open in new tab; quick search `my`, `mine`, `.` = most recent entity you viewed | Action › Help Screen |

## Dispatch/schedule

| Area | GPP screen › element | Kind | Behaviour | How to reach |
|---|---|---|---|---|
| Dispatch/schedule | Schedule › calendar | output | Resource timeline (FullCalendar scheduler). Title shows current date; rows = resources grouped, each group collapsible (▼) | Action › Schedule (or Ctrl Alt C, or Home › Schedule) |
| Dispatch/schedule | Schedule › resource groups | output | Numbered groups: 1) Stat Day (row "Stat Day"), 2) Other (row "Unassigned"), 3) Journeyman (one row per tech), 5) Staff | Action › Schedule |
| Dispatch/schedule | Schedule › toolbar | action | today, ‹ ›, Refresh; views day / 7 days / week / month / list | Action › Schedule |
| Dispatch/schedule | Schedule › colouring select | filter | Colour By WO# / Colour By City / Colour By Worker (WO colour can be set per WO via Schedule Colour) | Action › Schedule |
| Dispatch/schedule | Schedule › time axis | output | Day view hourly columns 12am–11pm, visible window ~6am–11pm | Action › Schedule |
| Dispatch/schedule | Schedule › event bar | output | One bar per scheduled role: "<WO#> <Worker> - <site address> <building> - <summary>"; spans Sched Start→End | Action › Schedule |
| Dispatch/schedule | Schedule › drag/resize event | action | Moving an event writes new role dates (server call "Sched:setcalevent", blocked in read-only mode) — not inspected | Action › Schedule |
| Dispatch/schedule | Stat days on schedule | rule | Statutory days (Admin › Statutory Days) are shown in the "Stat Day" resource row | Action › Schedule |
| Dispatch/schedule | Assignments Map | output | Google map embedded above the Home dashboard with a pin per assignment building (titles = building names); Map/Satellite, full-screen, Street View, zoom; dashboard grids remain below | Action › Assignments Map |
| Dispatch/schedule | WO Roles › schedule conflict check | rule | Client calls "WO:checkSchedConflict" when role dates are entered (warns of overlapping bookings) | WO card › Roles |
| Dispatch/schedule | Search Roles screen › Role ID, Person/Role/Status (person + role select + status select) | filter | Status: Holding, Posted, Assigned, Declined, Responding, Incomplete, Complete; Role: same 10 roles as WO | Find › Roles Assigned |
| Dispatch/schedule | Search Roles › Assigned | filter | Assigned / Not Assigned | Find › Roles Assigned |
| Dispatch/schedule | Search Roles › While Quoting | filter | While Quoting / While Not Scheduled | Find › Roles Assigned |
| Dispatch/schedule | Search Roles › Sched Start Date, Sched Range | filter | Date ranges (start in range; overlaps range) | Find › Roles Assigned |
| Dispatch/schedule | Search Roles › Scheduled | filter | Scheduled / Not Scheduled | Find › Roles Assigned |
| Dispatch/schedule | Search Roles › WO ID, WO/Quo Name, WO/Quote, Business Unit, Contract Type, Service Type, WO Desc, Role Instructions, Address, Bldg City, GPS, Client, Role Created Date | filter | Same semantics as WO search | Find › Roles Assigned |
| Dispatch/schedule | Search Roles › WO/QO Status | filter | Confirmation Was Received, Confirmation Received Is Late, Confirmation Request Is Late, Not Closed, Unassigned, Assigned, Responding, Incomplete, Complete, Closed | Find › Roles Assigned |
| Dispatch/schedule | Search Roles › columns | column | Role ID, WO ID, Person, Type, Client, Address, Sched Start, Sched End, Due Date, Role Status, Assigned, Others | Find › Roles Assigned |
| Dispatch/schedule | Role status lifecycle (documented) | rule | Holding = not assigned, not posted; Posted = not assigned, posted to pool; Assigned = assigned to someone; Declined = assignee declined (must contact office); Responding = tech heading to / on site (mandatory to use); Incomplete = started, not finished; Complete = role's work done | Help Screen › Role Statuses |
| Dispatch/schedule | Day Done | action | Precheck: if user is still Responding on a WO → "Please complete your work order before selecting Day Done." Otherwise confirm "Do you want inform the system that you are done for the day?" → registers Day Done (history type "Day Done Registered"; drives green D dot on Technician Status). Write — confirm not accepted | Action › Day Done |
| Dispatch/schedule | Day-done / responding / WCB alerts | rule | History types "Alert: Day Done - Tech/Mgmt", "Alert: Responding - Tech/Mgmt", "Alert: WCB - Tech/Mgmt" exist: automatic emails to tech and management when day-done is missing, a tech stays Responding, or WCB (worker-safety check-in) is missed — thresholds not visible | Find › History › Type |
| Dispatch/schedule | Search Time Off › Vac ID, Worker (staff list), Start Date, End Date, Vac Note, Created By, Created Date | filter | Ranges for dates | Find › Time Off |
| Dispatch/schedule | Search Time Off › Status | filter | Requested, Withdrawn, Approved, Rejected | Find › Time Off |
| Dispatch/schedule | Search Time Off › columns | column | ID, Time Off For Worker, Time Off Begin Date, Time Off End Date, Time Off Days, Note, Created, By, Status | Find › Time Off |
| Dispatch/schedule | Time Off card › Time Off For Worker | field | **req** select (defaults to current user on new) | Find › Time Off › record / + |
| Dispatch/schedule | Time Off card › Start / End Date | field | **req** dateTime. "Time is important. 00:00 is the start of that day. 23:59 is the end of the day." RO once processed | Time Off card |
| Dispatch/schedule | Time Off card › Time Off Days | field | **req** integer | Time Off card |
| Dispatch/schedule | Time Off card › Time Off Notes | field | Textarea | Time Off card |
| Dispatch/schedule | Time Off card › Paid Date | field | date | Time Off card |
| Dispatch/schedule | Time Off card › Skip Email Notice | field | Checkbox: suppress the email notice for this save only | Time Off card |
| Dispatch/schedule | Time Off card › Status | field | RO text (Requested → Approved/Rejected/Withdrawn by a Vacation Manager group member) | Time Off card |
| Dispatch/schedule | Time Off card › Action menu | action | Refresh, Share This Screen, Make Note, Send Email, Open In New Tab | Time Off card |
| Dispatch/schedule | Admin › Posted Time Off | output | Same Time Off search, opened from Admin | Admin › View › Posted Time Off |
| Dispatch/schedule | Admin › Statutory Days search › Stat Day ID, Stat Day Name, Start Date, End Date, Created By, Created Date | filter | Columns: ID, Stat Day, Stat Day Begin Date, Stat Day End Date, Created, By | Admin › View › Statutory Days |
| Dispatch/schedule | Home › Technicians tab | output | Per-tech status (Day Done / Not Done / Vacation), responding WO, due, location, time off, hours load, WIP $ | Home › Technicians |

## Technician mobile

| Area | GPP screen › element | Kind | Behaviour | How to reach |
|---|---|---|---|---|
| Technician mobile | Responsive layout | output | No separate tech app: the same web app reflows at phone width. Header keeps logo, a desktop/mobile view toggle icon, Find, Action | any screen on a phone |
| Technician mobile | Dashboard on phone | output | Home tabs become collapsible panels ("Your Assignments (8) ^"); grid rows render as stacked label/value cards with an **Open** button per row | Home on a phone |
| Technician mobile | Floating buttons | action | Round "grid" FAB opens a jump list of sections/tabs; green FAB (window icon) for screen actions | any screen on a phone |
| Technician mobile | WO card on phone | output | Tabs become stacked collapsible sections (Main ^ …) with full-width fields | WO card on a phone |
| Technician mobile | Respond button | action | One-tap Respond on each assignment (sets role to Responding) | Home › Your Assignments |
| Technician mobile | Responding / Day Done workflow | rule | Tech sets role Responding when en route/on site; marks Complete/Incomplete; selects Day Done at end of day (blocked while still Responding) | Home / Action › Day Done |
| Technician mobile | Time entry | field | Tech enters time on WO Time tab (worker, date, hours, type, note) | WO card › Time |
| Technician mobile | Material entry | field | Tech adds materials with status Tech to Order / Taken from Truck / Tech to Pickup etc. | WO card › Materials |
| Technician mobile | Photos / files | action | History & Files › Upload Files / Show Images (camera upload on phone) | any card |
| Technician mobile | Your Time Summary | output | Six panels: Time Entered Total This Day / Previous Day / This Week / Previous Week / This Month / Previous Month; each row User, Start, End, Total + list icon "Click to view time entries" | Action › Your Time Summary (Ctrl Alt L) |
| Technician mobile | Person › Time Summary | output | Same summary for any person | Person card › Action › Time Summary |
| Technician mobile | WO Main › GPP-AI work write-up | action | AI rewrite of tech's work-performed notes into customer-ready text (Title / Work Performed / Equipment Details template) | WO card › Main |

## Customers/orgs/people

| Area | GPP screen › element | Kind | Behaviour | How to reach |
|---|---|---|---|---|
| Customers/orgs/people | Search Organizations › Org ID, Org Name, Accounting Code, Vendor Code, Org Lineage, Parent Org | filter | Text | Find › Organizations |
| Customers/orgs/people | Search Organizations › Type | filter | 32 categories: Association, Charitable Organization, Community Interest Company (CIC), Consortium, Consultant, Contractor, Cooperative (Co-op), Corporation, Customer, Educational Institution, Foundation, Franchise, Holding Company, Joint Venture, Limited Liability Company (LLC), No Invoice Reminder, No Quote Reminder, Non-Governmental Organization (NGO), Nonprofit Organization, Owner, Partnership, Private Company, Property Management Company, Public Company, Sole Proprietorship, Strata Unit, Subtrade, Supplier, Trade Organization, Trust, Union, Warehouse | Find › Organizations |
| Customers/orgs/people | Search Organizations › Has Contract | filter | Installation / Maintenance / Service | Find › Organizations |
| Customers/orgs/people | Search Organizations › City, Created Date, Duplicates | filter | City select; date range; "Duplicates" finds possible duplicate orgs | Find › Organizations |
| Customers/orgs/people | Search Organizations › Status | filter | Active, Unlinkable, Inactive, Defunct | Find › Organizations |
| Customers/orgs/people | Search Organizations › columns | column | ID, Organization, Short Name, Account Code, Parent, Lineage, Created, Address | Find › Organizations |
| Customers/orgs/people | Org card › tabs | action | Main, Address, People, Sub-Orgs, Contracts, Buildings, Work Orders, Projects, Invoices, History & Files | Org card |
| Customers/orgs/people | Org Main › Org Name / Org Name Short | field | Both **req** text | Org card › Main |
| Customers/orgs/people | Org Main › Parent Org | field | Org lookup (hierarchy) | Org card › Main |
| Customers/orgs/people | Org Main › Org Lineage | field | RO; "Lists parent organizations. Only updated upon saving each individual organization." | Org card › Main |
| Customers/orgs/people | Org Main › Category | field | Multi-row select (same 32 categories); "No Invoice Reminder" / "No Quote Reminder" categories act as flags that suppress automatic reminders | Org card › Main |
| Customers/orgs/people | Org Main › Accounting Code | field | Text; "Used to match accounting system customer code" | Org card › Main |
| Customers/orgs/people | Org Main › Vendor Code | rule | "Used to match accounting system vendor code. You must assign Org Category as Supplier." | Org card › Main |
| Customers/orgs/people | Org Main › Phone, Phone 2 | field | Text; "Prefix with + for international numbers. Use 'ext 123' for extensions." | Org card › Main |
| Customers/orgs/people | Org Main › General Email | field | email format | Org card › Main |
| Customers/orgs/people | Org Main › Web | field | Text | Org card › Main |
| Customers/orgs/people | Org Main › Business Unit | rule | Checkbox: makes this org a business unit of your company ("Do NOT check this for customers nor parts suppliers") | Org card › Main |
| Customers/orgs/people | Org Main › Business Unit Code | field | RO; "Used to identify business units when exporting to accounting" | Org card › Main |
| Customers/orgs/people | Org Main › Status | field | Select Active, Unlinkable, Inactive, Defunct | Org card › Main |
| Customers/orgs/people | Org Main › logo | rule | "To upload the company logo, click on the History & Files tab" (logo used on documents for business units) | Org card › Main |
| Customers/orgs/people | Org Address › Mailing Address | field | Street 1, Street 2, City (select), Prov/State, Postal, Country | Org card › Address |
| Customers/orgs/people | Org Address › Copy to Physical Address | action | Copies mailing to physical (client-side) | Org card › Address |
| Customers/orgs/people | Org Address › Physical Address | field | Street 1, Street 2, City, Prov/State, Postal, Country | Org card › Address |
| Customers/orgs/people | Org People grid › columns ID, Person, Position, Title, Status, Date Created | column | Org positions; new row: Person lookup, Position select (54 positions: Account Manager … Warehouse, incl. Property Manager, Strata Manager, Strata Council Member, Accounts Payable, Site Contact, Technician), Title text | Org card › People |
| Customers/orgs/people | Org Sub-Orgs grid › ID, Org | column | Child organizations | Org card › Sub-Orgs |
| Customers/orgs/people | Org Contracts grid › ID, Contract, Customer, C/O Org, Last WO, Status, Created | column | Contracts where org is customer or C/O | Org card › Contracts |
| Customers/orgs/people | Org Buildings grid › ID, Bldg Name, City, Prov, Unit, Street Num, Prefix, Street Name, Type, Suffix, Created | column | Buildings linked via contracts | Org card › Buildings |
| Customers/orgs/people | Org Work Orders grid › ID, Work Order, Type, Details, Building, Customer, C/O Org, Fee Quote, Urgency, Status, Created | column | WOs for the org | Org card › Work Orders |
| Customers/orgs/people | Org Projects grid › ID, Project, Description, Status, Created | column | New row: Project, Description | Org card › Projects |
| Customers/orgs/people | Org Invoices grid › Inv #, Date, Amount, Status | column | Invoices billed to org | Org card › Invoices |
| Customers/orgs/people | Org card › Action menu | action | Refresh, Delete, Move (merge/re-parent records into another org – write), Share This Screen, Send Email, Make Note, Add Procedure, Open In New Tab | Org card › Action |
| Customers/orgs/people | Search People › Person ID, Person Name | filter | Text | Find › People |
| Customers/orgs/people | Search People › Category Is / Is Not | filter | Operator + category: Advisor, Consultant, Contractor, Customer, Employee - Staff Office, Employee - Technician, Owner, Supplier, Worker | Find › People |
| Customers/orgs/people | Search People › Work Order Role | filter | Has WO Role / Has No WO Role | Find › People |
| Customers/orgs/people | Search People › Org Position / Org / Org Type | filter | Position select (54) + org name + org type (32) | Find › People |
| Customers/orgs/people | Search People › Bldg Position / Bldg | filter | Building position select (28: Assistant Operations Manager, Building Access, Building Manager, Building Operator, Care Taker, Care Taker-relief, Concierge, Engineer, Facilities Manager, General Manager, Hotel Manager, IT Manager, Invoice Contact, Maintenance Person, Office Administrator, Operations Manager, Owner, Project Manager, Property Manager, Property Manager Assistant, Quote Contact, Regional Property Manager, Resident Manager, Site Contact, Strata, Temporary Property Mgr., Tenant Contact, Vice President) + building name | Find › People |
| Customers/orgs/people | Search People › Phone, Email | filter | Text | Find › People |
| Customers/orgs/people | Search People › Skill | filter | 15 skills (see WO Roles) | Find › People |
| Customers/orgs/people | Search People › Is User | filter | Has Active User Account / Has No Active User Account | Find › People |
| Customers/orgs/people | Search People › Created Date, Duplicates, Team Leader | filter | Date range; duplicates; team leader (staff list) | Find › People |
| Customers/orgs/people | Search People › columns | column | ID, Person, Email, Organization(s), Building(s), Quotes, WOs, Last Access, Created, Address | Find › People |
| Customers/orgs/people | Person card › tabs | action | Main, Address, Positions, Reminder Notes, Active Assignments, IVY Career Goal, System Access, History & Files | Person card |
| Customers/orgs/people | Person Main › Salutation, First Name (**req**), Last Name, Initials | field | Text | Person card › Main |
| Customers/orgs/people | Person Main › Quotes / WOs | field | RO counters | Person card › Main |
| Customers/orgs/people | Person Main › Category | field | Multi-row select (9 person categories) | Person card › Main |
| Customers/orgs/people | Person Main › Employee # | rule | "For internal staff. Used to match accounting code for payroll." | Person card › Main |
| Customers/orgs/people | Person Main › Direct Phone, Mobile, Main Phone | field | Text; + for international, 'ext 123' | Person card › Main |
| Customers/orgs/people | Person Main › Email, Email2 | field | email format | Person card › Main |
| Customers/orgs/people | Person Main › Email Signature | field | Textarea; "Only used for internal staff" (appended to emails sent from GPP) | Person card › Main |
| Customers/orgs/people | Person Main › profile picture | rule | Upload via History & Files | Person card › Main |
| Customers/orgs/people | Person Address › Street 1, Street 2, City, Prov/State, Postal, Country | field | Text / select | Person card › Address |
| Customers/orgs/people | Person Positions › Organization Positions grid | column | ID, Org, Position, Title, Status, Date Created / Updated; new row: Org lookup, Position (54), Title | Person card › Positions |
| Customers/orgs/people | Person Positions › Contract Roles grid | column | ID, Organization, Building(s), Contract, Role, Status, Date Created / Updated, Swap | Person card › Positions |
| Customers/orgs/people | Person Positions › Building Positions grid | column | ID, Building, Position, Status, Date Created / Updated, Swap | Person card › Positions |
| Customers/orgs/people | Person Positions › Swap (bulk hand-over) | action | Checkboxes "Swap all contract roles" / "Swap all building positions" + "Person to swap to" / "Position to swap to": moves roles/positions to another person on save (write) | Person card › Positions |
| Customers/orgs/people | Person Reminder Notes grid | column | ID, Type, Entity, Note, Alert, Assigned, Display, Watch, By, Date | Person card › Reminder Notes |
| Customers/orgs/people | Person Reminder Notes › Priorities | field | Textarea (personal priorities; feeds GPP-AI Priorities) | Person card › Reminder Notes |
| Customers/orgs/people | Person Active Assignments | column | Same grid as Home "Your Active Assignments" for that person | Person card › Active Assignments |
| Customers/orgs/people | Person IVY Career Goal | field | IVY Career Goal textarea + GPP-AI IVY textarea (AI-generated); used for GPP-AI motivation instructions on WOs | Person card › IVY Career Goal |
| Customers/orgs/people | Person System Access › System Account Setup | permission | Grid of security group memberships (Group, Date). Account credentials not shown to this user | Person card › System Access |
| Customers/orgs/people | Person card › Action menu | action | Refresh, Delete, Move, Share This Screen, Send Email, Make Note, Time Summary, Add Procedure, Email Person, Open In New Tab | Person card › Action |
| Customers/orgs/people | Contact roles on contract (Invoice/Quote/Key/PO#/Property Contact, Copy To) | rule | Contract Roles flagged "WO Role" are auto-added to every new WO (except maintenance-run WOs); Key Contact on contract overrides building Property Manager default | Contract card › Roles |

## Buildings & equipment

| Area | GPP screen › element | Kind | Behaviour | How to reach |
|---|---|---|---|---|
| Buildings & equipment | Search Buildings › ID(s), Building Name, Bldg Desc, Street # (range), Street, City, Province | filter | Text / numeric range / select | Find › Buildings |
| Buildings & equipment | Search Buildings › Org ID, Org, Org Lineage, Sales Rep | filter | Text | Find › Buildings |
| Buildings & equipment | Search Buildings › Contract Business Unit, Contract Type, Contract Status | filter | BU (3), type (3), Active/Inactive | Find › Buildings |
| Buildings & equipment | Search Buildings › Contacts | filter | Has Contacts / Has No Contacts | Find › Buildings |
| Buildings & equipment | Search Buildings › GPS, Created Date, Duplicates | filter | Coordinate range, date range, duplicate finder | Find › Buildings |
| Buildings & equipment | Search Buildings › columns | column | ID, Proximity, Bldg Name, Bldg Desc, City, Prov, Unit, Street#, Street, Org (Customer), Org (C/O) | Find › Buildings |
| Buildings & equipment | Search Buildings › "Click to find nearby Bldgs." | action | Proximity search from a row | Find › Buildings |
| Buildings & equipment | Building card › tabs | action | Main, Extra Addr, People, Equip, Contracts, Quotes, Work Orders, Invoices, History & Files | Building card |
| Buildings & equipment | Building Main › Name, Parent Bldg (lookup), Addr Short (RO, composed), Bldg Desc | field | Text | Building card › Main |
| Buildings & equipment | Building Main › Bldg Access | field | Textarea; "This will appear on work orders" | Building card › Main |
| Buildings & equipment | Building Main › Keys Required | field | Checkbox: "Determines if a Key or an equipment is required to access the building" | Building card › Main |
| Buildings & equipment | Building Main › Belts Included | field | Checkbox (belts included in maintenance) | Building card › Main |
| Buildings & equipment | Building Main › City, Province, Unit, Street # (integer), Street Dir Prefix (E, N, NE, NW, S, SE, SW, W), Street, Street Type (48 types: Avenue, Street, Road, Drive, Boulevard, Crescent, Way, Place, Court, Lane …), Street Dir Suffix | field | Structured civic address | Building card › Main |
| Buildings & equipment | Building Main › GPS Lat/Lon | rule | Decimal; "GPS coordinates will be set upon saving. To reset, clear the coordinates and Save again." **Reset** button | Building card › Main |
| Buildings & equipment | Building Extra Addr grid | column | ID, Street #, Dir Prefix, Street Name, Street Type, Dir Suffix, Created — alternate civic addresses for one building | Building card › Extra Addr |
| Buildings & equipment | Building People grid | column | ID, Person, Position (28 building positions), Phone, Email, Status, Date Created / Updated. Rule: Property Manager position defaults into new WOs if the person also has an org position tied to the building; contract Key Contact overrides | Building card › People |
| Buildings & equipment | Building Equip grid | column | Filter box + Filter button; columns ID, Tag, Sort, Equipment Type, Ref #, Location, Area Served, Profiles, Created; new row: Tag (Mod11 check-digit validation), Sort (integer), Type (370) | Building card › Equip |
| Buildings & equipment | Building Contracts grid | column | ID, Contract, Business Unit, Organization, Status, Created | Building card › Contracts |
| Buildings & equipment | Building Quotes › Summary of Outstanding Quotes | field | GPP-AI generated summary textarea + grid ID, Quote, Type, Service, Description, Urgency, Status, Created | Building card › Quotes |
| Buildings & equipment | Building Work Orders › Summary of Work Performed | field | GPP-AI summary + grid ID, Work Order, Type, Service, Description, Urgency, Status, Created; **Show All** | Building card › Work Orders |
| Buildings & equipment | Building Invoices grid | column | Inv #, Amount, Status | Building card › Invoices |
| Buildings & equipment | Building card › Action menu | action | Refresh, Delete, Move, Share This Screen, Print Report, Equipment List, Find Nearby Bldgs, Find Nearby Work Orders, Make Note, Add Procedure, Copy To New, Open In New Tab | Building card › Action |
| Buildings & equipment | Building Print Report (BldgPrint) | output | Building report: Viewed By, Date Viewed, Work Recommended (open quotes), Work Performed (history), equipment table Equipment / Ref # / Tag / Equipment Type / Location / Area Served / Info. Actions: Create PDF, Email Bldg Report | Building card › Action › Print Report |
| Buildings & equipment | Search Equipment › ID(s), Tag, Name, Quantity (range), Ref #, Location, Area, Manufacturer, Model, Serial # | filter | Text / range | Find › Equipment |
| Buildings & equipment | Search Equipment › Equip Type | filter | 369 equipment types | Find › Equipment |
| Buildings & equipment | Search Equipment › Filter Type / Filter Size | filter | 61 filter types (e.g. MERV 8–16, pleated, washable), 609 filter dimensions | Find › Equipment |
| Buildings & equipment | Search Equipment › Refrigerant | filter | R-1234YF, R-1234ZE, R-134A, R-22, R-290, R-32, R-404A, R-407A, R-407C, R-407F, R-410A, R-417A, R-421A, R-422A, R-422D, R-438A, R-448A, R-600A, R-717, R-744 | Find › Equipment |
| Buildings & equipment | Search Equipment › Building, Org, Created Date, Duplicate Serials, Status (Active/Inactive) | filter | | Find › Equipment |
| Buildings & equipment | Search Equipment › columns | column | ID, Tag, Equipment, Type, Ref #, Location, Area Served, Mfg/Model/Serial, Building, Organization, Filters, Belts | Find › Equipment |
| Buildings & equipment | Equipment card › tabs | action | Main, Filters, Belts, N Profiles, Quotes, Work Orders, History & Files | Equipment card |
| Buildings & equipment | Equipment Main › Equip | field | RO composed name | Equipment card › Main |
| Buildings & equipment | Equipment Main › Building | field | **req** lookup | Equipment card › Main |
| Buildings & equipment | Equipment Main › Type | field | **req** select (369) | Equipment card › Main |
| Buildings & equipment | Equipment Main › Tag | rule | Optional, Mod11 check-digit validated (physical QR/asset tag); **Fake Tag** button generates a placeholder tag | Equipment card › Main |
| Buildings & equipment | Equipment Main › Ref #, Location, Area Served, Manufacturer, Model, Serial, Tonnage, Horse Power | field | Text | Equipment card › Main |
| Buildings & equipment | Equipment Main › Refrigerant | field | Select (20) | Equipment card › Main |
| Buildings & equipment | Equipment Main › Voltage | field | 115, 208/230, 24, 265, 460, 575 | Equipment card › Main |
| Buildings & equipment | Equipment Main › Phase | field | 1, 3 | Equipment card › Main |
| Buildings & equipment | Equipment Main › Economizer | field | No, Yes | Equipment card › Main |
| Buildings & equipment | Equipment Main › Year Mfg | field | integer | Equipment card › Main |
| Buildings & equipment | Equipment Main › Date Installed / Warranty Date | field | date; warranty = "Date the warranty expires" | Equipment card › Main |
| Buildings & equipment | Equipment Main › Update Maintenance | rule | Checkbox: "Informs staff to update the maintenance profiles" | Equipment card › Main |
| Buildings & equipment | Equipment Main › Status | field | Active / Inactive | Equipment card › Main |
| Buildings & equipment | Equipment Filters grid | column | ID, Qty (integer), Filter Size (lookup), Filter Type, Filter Description | Equipment card › Filters |
| Buildings & equipment | Equipment Belts grid | column | ID, Qty (integer), Belt Description (190 belt types) | Equipment card › Belts |
| Buildings & equipment | Equipment Profiles grid | column | ID, Profile, Created (maintenance profiles including this unit) | Equipment card › Profiles |
| Buildings & equipment | Equipment Quotes / Work Orders | column | GPP-AI "Summary of Quotes" / "Summary of Work Performed" + grids ID, Quote/Work Order, Type, Service, Description, Urgency, Status, Created | Equipment card |
| Buildings & equipment | Equipment card › Action menu | action | Refresh, Delete, Share This Screen, Print Report, Make Note, Add Procedure, Copy To New, Open In New Tab | Equipment card › Action |
| Buildings & equipment | Equipment Print Report (EquipPrint) | output | Viewed By, Date Viewed; table Ref #, Tag, Equipment Type, Location, Area Served, Manufacturer, Model, Serial Num, Refrigerant, Manufacture Year, Install Date, Filter Qty, Filter Dimension, Filter Type, Belt Qty, Belt Description. Action: Create PDF | Equipment card › Action › Print Report |
| Buildings & equipment | Admin › Equipment List (customer equipment list) | output | Filters ID(s), Building ID, Building Name, Org, Manufacturer, Model, Cust Ref#, EquipType, Status; columns ID, Building, Organization, Type, Tag, Cust Ref, Location, Area Served, Unit, Serial, Year Mfg, Tonnage. Also opened from Building › Action › Equipment List | Admin › Misc › Equipment List |
| Buildings & equipment | Admin › Equipment Types | field | Search ID, Name; columns ID, Equipment Type, Short Code (369 types; short code used in names like "Misc-Drainage") | Admin › Configuration › Equipment Types |
| Buildings & equipment | Admin › Belt Types | field | ID, Belt (190) | Admin › Configuration › Belt Types |
| Buildings & equipment | Admin › Filter Types | field | ID, Filter Types (61) | Admin › Configuration › Filter Types |
| Buildings & equipment | Admin › Filter Dimensions | field | ID, Filter Dimensions (609) | Admin › Configuration › Filter Dimensions |
| Buildings & equipment | Admin › Filter Definitions | field | Filters by ID, Name, Size, Type; columns ID, Filter, Size, Type, Cost, Cost Override (~31k definitions; drives filter material cost) | Admin › Configuration › Filter Definitions |
| Buildings & equipment | Admin › Equipment Refrigerant | field | ID, Equipment Refrigerants (20) | Admin › Configuration › Equipment Refrigerant |
