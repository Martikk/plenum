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
| Home | All Held Postings grid (Roles On Hold) › columns WO ID, Client, Address, Role / Skills, Sched End, Due Date, Status | column | Roles in status Holding/Posted awaiting a tech; Role/Skills lists required skills | Home › Roles On Hold |
| Home | All Held Postings › Held Postings Filter | filter | Client-side filter | Home › Roles On Hold |
| Home | Roles in Pool section | column | Posted roles a technician may take (count shown on tab); same grid layout as Held Postings | Home › Roles in Pool |
| Home | Cust Requests section | column | Work requested online by customers (portal), count on tab; grid empty in test | Home › Cust Requests |
| Home | Unassigned Service/Install Work Orders (Max 200) grid › columns ID, Type, Client, Address, Due Date, Status, Assigned, Created | column | Max 200 rows; Type `(S-P-WO)` / `(S-P-QO)`; Client cell includes description; Status `Unasn` + parts counter; Assigned lists roles e.g. "Quoted By: <name> (Lead), Comp" | Home › Unassigned Orders |
| Home | Unassigned Orders › filter, Excel, CSV | filter | Client-side filter + export | Home › Unassigned Orders |
| Home | Technician Status grid › columns (status dot), Technician, Responded, Due, Location, Time Off Start/End, Hrs Load, WIP $ | column | Dot: Green (D) = Day Is Done, Amber (N) = Day Is Not Done, Black (V) = On Vacation | Home › Technicians |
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
