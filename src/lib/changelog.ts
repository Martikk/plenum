/**
 * What's new in Plenum — shown to users in the header ("What's new"). Newest first.
 * Add an entry with every release that changes what people see or do. Plain language, no internals;
 * `for` limits an entry to roles it matters to (omit = everyone).
 */
export type Audience = "office" | "tech" | "management";
export interface Release { date: string; title: string; items: string[]; for?: Audience[] }

export const CHANGELOG: Release[] = [
  {
    date: "2027-02-24", title: "Ready for a company's full history",
    items: [
      "Companies moving from GamePlanPro can bring their full history: closed work orders stay closed, with their time, materials, roles, notes and invoices.",
      "A company with years of records opens faster: data comes compressed, and the copy kept on the device moves to the browser's larger storage when it no longer fits.",
    ], for: ["office", "management"],
  },
  {
    date: "2027-02-23", title: "Site contacts confirm visits from the reminder email",
    items: [
      "The day-before visit reminder now has a link: the property or key contact confirms the time, or asks for another one with a note — no account needed.",
      "Their answer shows on the work order (Roles) and the dispatch board like a portal answer, is logged in the history as \"Site contact (email link)\", and the office gets a notification.",
      "The link only works for that visit: once the visit is moved, or an hour after it, it stops answering.",
    ], for: ["office", "management"],
  },
  {
    date: "2027-02-22", title: "Margin threshold per contract type",
    items: [
      "Settings › Taxes & margin has separate GP% thresholds for installation and maintenance contracts; blank uses the general one. Margin alerts, the low-margin filter, invoice checks, reports and the morning email use the threshold of the job's contract type.",
      "New companies start with 40% (service and maintenance) and 25% (installation).",
      "The margin bar on lists now follows your threshold instead of a fixed 20%.",
    ],
  },
  {
    date: "2027-02-21", title: "Saving taxes and margin keeps your other settings",
    items: [
      "Fixed: saving Settings › Taxes & margin replaced all company settings with just those values, so letterhead, zones, QuickBooks, payroll, automatic emails, access groups and the two-step sign-in policy could be lost. Now only those fields change.",
      "The server also keeps any setting a save leaves out, so a partial save can't wipe the rest.",
    ],
  },
  {
    date: "2027-02-20", title: "QuickBooks export: only what the customer has",
    items: [
      "The QuickBooks export takes invoices once they're sent (or paid); approved invoices wait until they go to the customer. Approved credit notes still go as credit memos.",
      "Work on internal contracts stays out of the export unless you tick \"Include internal contracts\". The export says what it left out and why.",
    ],
  },
  {
    date: "2027-02-19", title: "Organization balance says it's before GST",
    items: [
      "The outstanding amount on an organization card is now labelled \"before GST\", so it isn't mistaken for the statement's balance due, which includes GST.",
    ],
  },
  {
    date: "2027-02-18", title: "Read notifications stay read on every device",
    items: [
      "Notifications you open or mark as read in the bell are remembered for your login, so your phone and your desk computer show the same unread count.",
    ],
  },
  {
    date: "2027-02-17", title: "Statements cover the whole customer group",
    items: [
      "A customer's statement and quote statement now include organizations at every level under it, not only the ones directly under it, so they match the totals on the organization card.",
      "In Admin, the two-step sign-in policy is read-only for people who can't change company settings, instead of offering a Save that the server would refuse.",
    ],
  },
  {
    date: "2027-02-16", title: "Work orders read better on a phone",
    items: [
      "On a phone, a work order's roles, time, materials and invoices show as cards, each value with its column name, instead of a table you scroll sideways.",
    ],
  },
  {
    date: "2027-02-15", title: "Import projects from GamePlanPro", for: ["office", "management"],
    items: [
      "Import › Projects: name, status, customer, start and due dates, description, parent project and budget. GamePlanPro statuses map to Plenum's: Draft → Planning, Started → Active, Hold → On hold, Complete / Closed → Done, Cancelled → Cancelled.",
      "Importing the same file again updates the projects and keeps their work orders, milestones and wiki page.",
    ],
  },
  {
    date: "2027-02-14", title: "Import filter definitions and belts", for: ["office", "management"],
    items: [
      "Import › Price book also takes GamePlanPro filter definitions and belts: size or belt code, media (MERV) and a cost override, which wins over the cost. They join the equipment filter and belt catalog.",
    ],
  },
  {
    date: "2027-02-13", title: "Due time on work orders",
    items: [
      "Work orders: set a time of day on the due date (Classic: 'Time Due'). Clearing the date clears the time.",
    ],
  },
  {
    date: "2027-02-12", title: "Time summary and reminders on a person's card", for: ["office", "management"],
    items: [
      "Staff cards show the person's hours: today, yesterday, this and last week, this and last month, and each day of a week (Classic: 'Time Summary' tab).",
      "Staff cards list the reminders and tasks assigned to that person; add one right there (Classic: 'Reminder Notes' tab).",
    ],
  },
  {
    date: "2027-02-11", title: "GamePlanPro import keeps more, notices to CSV", for: ["office", "management"],
    items: [
      "Import › Organizations: parent organization, short name, phone and email.",
      "Import › Contacts: GamePlanPro's First name, Last name and Salutation, and the contact's organization. Contacts have a Salutation field.",
      "Import › Equipment: separate Manufacturer, Model and Serial columns (the combined Mfg/Model/Serial still works).",
      "Import › Open work orders: the GamePlanPro work order name is kept, and its Location is added to the request.",
      "Home (Classic) › Company Notices: export the list to CSV.",
    ],
  },
  {
    date: "2027-02-10", title: "Several skills per role",
    items: [
      "Work order › Roles: tick every skill a job needs (for example Gas Fitter A and Backflow Ticket) and mark them Mandatory.",
      "Only people with all mandatory skills can take the job from the open-jobs pool or be dropped on it in Dispatch; Dispatch suggests the best match.",
      "Advanced search › Roles › Skill required finds roles by any of their skills.",
    ],
  },
  {
    date: "2027-02-09", title: "See what changed on a record", for: ["office", "management"],
    items: [
      "Files & notes on organizations, buildings, units, contracts, people, projects, invoices and maintenance profiles now lists what each save changed, field by field (for example 'City: Burnaby → Vancouver'), with who saved it and when.",
    ],
  },
  {
    date: "2027-02-08", title: "More queues on Reports, printable equipment list",
    items: [
      "Reports › My queues also counts overdue date confirmations, quotes not sent after 5 days, quotes needing follow-up, open work orders by contract type and invoices in Draft, Review Reqd, Changes Reqd and Approved. Each row opens the matching search.",
      "Buildings and organizations: 'Equipment list' prints every active unit with tag, make and model, serial, location, filters, belts and warranty. For an organization it covers its sub-organizations' buildings too.",
    ],
  },
  {
    date: "2027-02-07", title: "\"Is not\" filters, working days on time off, quotes needing attention",
    items: [
      "Advanced search: most dropdown filters can be flipped to 'is not' (for example, every work order not in a given status).",
      "Time off shows working days (weekdays minus stat holidays); search shows the same count.",
      "Search people by the work-order role they hold; search equipment by filter size and type. Classic maintenance list shows when filters were last changed.",
      "Reports › Quote pipeline lists the quotes needing attention now. Responding from the classic home page marks your role as Responding.",
      "Time entries must have numeric hours between -1000 and 1000.",
    ],
  },
  {
    date: "2027-02-06", title: "Search by complex, more list columns, open a unit by its tag",
    items: [
      "Advanced search › Work orders: filter by complex (a parent building and the buildings under it). Roles show the due date and the other people on the job.",
      "Classic lists: organizations show short name, lineage and created date; people show buildings, address and created date; maintenance profiles show start, contract status, third tech, filter change and created date.",
      "Scanning or typing /equipment?tag=… opens the unit with that tag, so the old stickers keep working.",
    ],
  },
  {
    date: "2027-02-05", title: "More addresses per building, backlog hours, building contacts on work orders",
    items: [
      "Buildings: list other civic addresses (another entrance, a second street front), one per line. They show on the card and are found by search.",
      "Advanced search › Contracts › Report by shows distinct complexes and distinct buildings.",
      "Home › Technicians now: 'Hrs load' shows quoted hours each tech hasn't worked yet on open jobs.",
      "Work orders list the building's contacts (site contact, caretaker…) next to the work order's own contacts.",
      "Time-off requests and decisions are emailed to people who don't have app notifications on. Tick 'Skip email notice' to send none.",
    ],
  },
  {
    date: "2027-02-04", title: "Invoice detail per invoice, quote follow-ups, time entry author",
    items: [
      "Invoices: choose which detail the PDF shows (none, labour, materials or both) on each invoice. It is saved, so re-prints and emails match what was reviewed.",
      "Statements sent from the server can be narrowed to one contract or to picked invoices, like the printed one.",
      "Quotes: 'Log follow-up' records a phone call or visit in History and restarts the 'needs chasing' clock. Advanced search shows follow-up counts and the last follow-up date.",
      "Time entries show who entered them.",
      "The email composer offers the office's note presets.",
    ],
  },
  {
    date: "2027-02-03", title: "Double-booking warning, overdue confirmations, city list",
    items: [
      "Dispatch: dropping a tech onto a visit that overlaps another of their visits asks before double-booking.",
      "Advanced search › Roles: the Date confirmation filter can show only overdue confirmations (asked 24 h+ ago, or the visit starts within 24 h).",
      "Advanced search › Work orders: filter by whether supplier bills for the parts are reconciled. Time entries show their ID.",
      "City fields suggest BC municipalities and cities already used.",
      "Help lists every role status with its colour and the build you are on. The person menu links to your own person record.",
    ],
  },
  {
    date: "2027-02-02", title: "Maintenance runs, stored invoice PDFs, productivity report", for: ["office", "management"],
    items: [
      "Maintenance: generate a month's PM work orders for one business unit at a time. Each run is listed with its work orders, and a run can be undone while its jobs haven't started.",
      "Invoices: 'Save PDF to files' keeps the invoice as it stands today in the invoice's files.",
      "Advanced search › Time entries › Report by Worker now shows actual, billable and overtime hours and productivity (billable ÷ actual).",
    ],
  },
  {
    date: "2027-02-01", title: "Site alerts, reminders in History, saved-search shortcuts",
    items: [
      "Notes on a building, customer or unit can be flagged Alert or Pending. Alerts (a dog on site, a locked gate) show at the top of the card and on every work order there until someone resolves them.",
      "Advanced search › History & notes: tasks show as reminders, with a Reminder filter. Flagged notes on records count as unresolved.",
      "Saved searches: add a description and a Ctrl Alt 1–9 shortcut with the edit button on the search's chip.",
    ],
  },
  {
    date: "2027-01-31", title: "PO per invoice, part filter, task clean-up", for: ["office", "management"],
    items: [
      "Each invoice can carry its own PO # (handy for progress bills). Left empty, it uses the work order's PO. The PO shows on the printed invoice, in the email and in the QuickBooks file.",
      "Exports: filter inventory purchases, receipts and materials by Part ID, work order or description.",
      "Tasks can only be deleted by the person who created them (or a user administrator). Anyone can still tick them done.",
    ],
  },
  {
    date: "2027-01-30", title: "Stat-day call-outs and tidier buttons", for: ["office", "management"],
    items: [
      "Dispatch: a stat holiday no longer blocks scheduling outright. Pick an on-call tech and confirm the stat-day call-out. Personal time off still blocks.",
      "Buttons for adding work orders, procedures, equipment notes and staff details now follow each person's access group, so nobody sees a button they can't use.",
    ],
  },
  {
    date: "2027-01-29", title: "Invoice from actuals, fuller exports, quote print", for: ["office", "management"],
    items: [
      "Work order › Billing › Invoice from actuals: labour per person at contract rates and each part at its sell price, less what's already billed.",
      "Invoice lines export takes a date range and adds quantity, unit price, WO, contract, BU code, progress flag, PO and invoice total.",
      "Contracts CSV adds the customer account code and business-unit code.",
      "Quotes print the quote type, urgency, who requested it and a table of the units (manufacturer, model, serial).",
    ],
  },
  {
    date: "2027-01-28", title: "More KPIs, AI scope for quotes, shortcuts", for: ["office", "management"],
    items: [
      "Reports › KPI history adds 30-day revenue, billable hours and productivity, unsent quotes over 7 days, service WIP and pending PM proposals.",
      "On a quote, the assistant can draft the customer-facing scope (Work recommended) from the request, units and notes.",
      "Ctrl Alt O copies the open record to a new one; Ctrl Alt S saves the current Advanced search.",
    ],
  },
  {
    date: "2027-01-27", title: "Card payments to QuickBooks, WIP with PST, role alert recipients", for: ["office", "management"],
    items: [
      "Invoices paid by credit card carry the payment date, drop off statements and balances, and go to QuickBooks as payments (card-payments file).",
      "Work order register and Fees show WIP both without and with PST.",
      "Role alerts can fire when a status is reached, and can email anyone you pick — staff, the assignee or the customer's contacts.",
      "Projects: start the description from a template (Settings › Document templates › Project description).",
    ],
  },
  {
    date: "2027-01-26", title: "Equipment worksheet, note alerts on any card", for: ["office", "management"],
    items: [
      "Quotes have a Worksheet button: a printable list of the units with nameplate data and space for readings and parts.",
      "Notes on customers, buildings, units, contracts, people and other cards can notify staff by email (Notify…).",
      "Project milestones have a status (Not started, In progress, On hold, Done).",
      "A person's card shows their sign-in account under System Access.",
    ],
  },
  {
    date: "2027-01-25", title: "Search by map position, copy files to the quote", for: ["office", "management"],
    items: [
      "Work order and role searches: GPS latitude / longitude ranges. Role search: Role created date (roles added from now on).",
      "Work order search › Estimate type: PM proposal and Not quoted.",
      "Quote made from a work order (and the other way): Copy files from #… brings the photos and files across.",
      "Settings: Voltages, Filter sizes and Filter types lists, suggested on each unit.",
      "Classic Home grids: the Role / Skills column is labelled as such.",
    ],
  },
  {
    date: "2027-01-24", title: "Schedule colours, building status and more", for: ["office", "management"],
    items: [
      "Work order › Schedule Colour: pick a colour for the schedule (Dispatch › Colour by › Work order); Automatic keeps the old colours.",
      "Building card: Building Active (inactive buildings keep their history but leave the new-work picker) and Copy to new building. Building search: Status.",
      "Maintenance profile card › History & Files: notes, files and change history.",
      "Admin › Staff: KPI exclusion leaves a person out of Technician performance.",
      "Search box: type a customer name then -* (e.g. harbour*-*) to open their latest work order.",
    ],
  },
  {
    date: "2027-01-23", title: "Notes and files on people", for: ["office", "management"],
    items: [
      "Person card › History & Files: dated notes, files (signed forms, certificates) and who changed the record. Office only.",
      "History & notes search: Entity Type › Person.",
      "Merging duplicates now carries notes and files to the record you keep; removing a contact's personal information deletes theirs.",
      "Time entry search: Created date filter and column (entries recorded from now on).",
      "Contract card › Quotes and Invoices: tick rows to print a Quote or Invoice statement of just those.",
      "Dispatch › Time off: type dates as shortcuts (t, tm, +3, fri, 15) on a computer; phones keep the date picker.",
    ],
  },
  {
    date: "2027-01-22", title: "More search filters from GamePlanPro", for: ["office", "management"],
    items: [
      "Work order and role searches: Bill type › Any non-billable; GP% alerted date (when the low-margin email went).",
      "Contract search: Account issue and Created date (new contracts from now on). Organization search: Status.",
      "Organization card › Contracts shows the C/O organization. Company Notices: Alerts only.",
    ],
  },
  {
    date: "2027-01-21", title: "Follow buildings, organizations and contracts", for: ["office", "management"],
    items: [
      "Watch on a building, organization or contract card: new work orders, quotes and notes there show in your bell.",
      "Settings › Automatic emails: Watch digest — every morning each follower gets the day's new work and notes on what they follow.",
    ],
  },
  {
    date: "2027-01-20", title: "Part-day time off, timed email reminders and a low-margin email",
    items: [
      "Time off can start or end part-way through a day (Off from / Back at): the schedule blocks only those hours and the rest of the day can still be booked.",
      "Tasks and reminders: pick a time on the due date and tick Email reminder — Plenum emails the person then, once.",
      "Settings › Automatic emails: Low margin alert — a morning email listing open work orders that fell below the margin threshold, each once.",
      "History & notes search: File, Access, Alert and Pending columns.",
    ],
  },
  {
    date: "2027-01-19", title: "Contract bulk statuses, team leaders and your own search columns", for: ["office", "management"],
    items: [
      "Contract card: Set quotes to Sent (ready quotes with every cost filled), Set quotes to Approved, and Set approved invoices to Sent.",
      "Staff: pick a team leader for each person; People search filters and groups by Team leader.",
      "Search: Columns lets you hide columns you don't use — each register remembers your choice and whether all filters are open.",
    ],
  },
  {
    date: "2027-01-18", title: "Searches, invoice detail and work order history: more from GamePlanPro", for: ["office", "management"],
    items: [
      "Roles search: Business unit, Service type, Work order description, Building / address, and Scheduled during — finds bookings that overlap the dates (multi-day installs too).",
      "Time entries search: Time ID(s), Work vs quote prep, Quote vs WO, Contract ID(s), Service type and Estimate type.",
      "Invoices: the Status filter offers Sent or Paid and PO Required (contract needs a PO and the work order has none); a Cancelled chip on the invoice list.",
      "Contracts: with Invoice Detail on, choose Labour detail and Material detail separately for the printed invoice.",
      "Work order history: filter by type (notes, changes, status, emails, files) or by note flag.",
      "Keyboard: Ctrl+Alt+I makes a note on the open work order, Ctrl+Alt+L opens My hours, Ctrl+Alt+C the schedule.",
      "Organizations and people: Created date in search (new records from now on). The organization card can start a new project.",
      "New contracts need a business unit when the company uses them (the form offers the first one).",
      "Admin › Read-only mode: freeze all changes (e.g. during a data migration) with a reason shown to everyone.",
    ],
  },
  {
    date: "2027-01-17", title: "Buildings, equipment and purchasing: more from GamePlanPro", for: ["office", "management"],
    items: [
      "Buildings and equipment keep the date they were created; search them by Created date (new records from now on).",
      "Buildings: with the assistant switched on, Summarize work performed and Summarize outstanding quotes on the building.",
      "Material entries search: Contract ID(s), Business unit, Contract service, Internal note and Created date; new columns Note, Sell, Supplier invoice date, Reconciled and Created.",
      "Parts counter on work order lists and Classic Home: Parts to order / on order / in.",
    ],
  },
  {
    date: "2027-01-16", title: "Projects, invoices and Home: more from GamePlanPro", for: ["office", "management"],
    items: [
      "Projects: a Description, a Parent project with a Sub-projects list, Created date, an assignee on each milestone and Copy To New. Classic search by description, parent, due date and created date.",
      "Invoices: Copy To New makes a new draft on the same work order with the lines copied.",
      "Home (Classic): every grid has a Filter box, and the assignment grids export to CSV. Roles On Hold and Roles in Pool show Sched End and Due Date.",
      "Technicians now: a filter box and WIP $ (work done but not billed yet on each tech's open work orders).",
    ],
  },
  {
    date: "2027-01-15", title: "Organizations, people, contracts and maintenance: more from GamePlanPro", for: ["office", "management"],
    items: [
      "Organizations: a Short name. Search by Vendor code and Org lineage (everything under a parent). The Contracts grid shows each contract's last work order.",
      "People: search by Org position, Org type, Building position, Building and Possible duplicates. A contact's card lists the contracts they are a party on.",
      "Contracts: the maintenance annual fee from active PM profiles; search by Team leader and Has contacts.",
      "Maintenance profiles: a Due day for generated visits (default: the month's last day, so 31-day months are right). Search by business unit, contract and service type, equipment type and any tech.",
    ],
  },
  {
    date: "2027-01-14", title: "Buildings, equipment and work orders: more from GamePlanPro", for: ["office", "management"],
    items: [
      "Equipment: Horsepower and Notes on the spec sheet; the office can move a unit to another building. A printable equipment report (Print report).",
      "Buildings: a Description. Nearby buildings and Nearby work (within 5 km). New filters: street number range, province, parent org, sales rep, has contacts and possible duplicates.",
      "Work order search: C/O Org, Parent org, Invoice (has / none / progress billed), Maint run month and Within 5 km of a building.",
      "Work orders: Clear takes the person off a role (back to Posted, with undo); Copy duplicates a material line; large equipment lists can be filtered and sorted; previous work at the site shows quotes too and Show all.",
      "Field reports warn on screen when no equipment is on the work order.",
    ],
  },
  {
    date: "2027-01-13", title: "More record fields and filters from GamePlanPro", for: ["office", "management"],
    items: [
      "Equipment: Voltage, Phase, Economizer and Year mfg on the spec sheet and in Advanced search.",
      "Organizations: Website, Phone 2 and a Physical address (copy from the mailing address); a Duplicates filter for similar names.",
      "Contacts: a second email and a postal address. Staff: an email signature that closes every email you draft.",
      "Contracts: Name suffix and Credit approved, Auto-renew, Internal and KPI exclusion flags. Work on excluded contracts is left out of KPIs.",
      "Time off: Paid date. Invoices: Service type and WO closed date filters. Buildings: contract business unit and status filters.",
    ],
  },
  {
    date: "2027-01-12", title: "Invoice search by care-of and parent organization", for: ["office"],
    items: ["Invoices (Classic and Advanced search) filter by C/O Org and Parent Org, next to Accounting code; both show a C/O column."],
  },
  {
    date: "2027-01-11", title: "Payroll exports, unit logos and building / maintenance PDFs", for: ["office", "management"],
    items: [
      "Reports › Payroll: new Payroll (Service) and Labour transactions CSVs (cost rate × multiplier per entry).",
      "Invoices print the caller and the equipment worked on; invoices have an Accounting code field.",
      "New KPIs: complete work not invoiced, unsent quotes and sent quotes waiting (in dollars). Work-order search has an Updated date filter.",
      "Organizations can carry extra categories (e.g. a customer that is also a vendor). Equipment flags duplicate tags as well as serials.",
      "Settings: upload a logo for the company and for each business unit; it prints on that unit's letterhead and PDFs.",
      "Building reports download as PDF and attach to building emails. A work order with unit checks prints as a Maintenance report with tasks and readings.",
    ],
  },
  {
    date: "2027-01-04", title: "History & notes search covers every record", for: ["office"],
    items: [
      "Advanced search › History & notes now finds notes and files on customers, buildings, units, contracts, projects and invoices, plus files on work orders.",
      "New filters: Entity Type, Entity ID, File Name, Access (public / internal), Updated By and Updated Date. Each row links to its record.",
    ],
  },
  {
    date: "2026-12-28", title: "Polish: tidier invoices, reports and lists", for: ["office"],
    items: [
      "Invoices: the QuickBooks export sits behind one \"QuickBooks Online\" button, so the review queue comes first.",
      "Reports: rates show how many they're based on (\"100% · 1 of 1 decided\"), a \"My queues\" table shows open work assigned to you and in total, and wide tables scroll with the keyboard on phones.",
      "\"Merge duplicate\" moved into the \"⋯\" menu on buildings, customers, people, units and contracts. Tonnage reads in tons (TR).",
      "Classic searches count what the filters show and total Quoted and Invoiced on work orders and quotes.",
      "Classic building card: extra address line, province, postal code, parent building, belts included, and a History & Files tab.",
      "Empty lists offer \"Clear filters\".",
    ],
  },
  {
    date: "2026-12-21", title: "Customer, building and equipment records", for: ["office"],
    items: [
      "Organizations have a status (Active, Unlinkable, Inactive, Defunct) and a structured mailing address. Inactive and defunct customers drop out of pickers and the list (a checkbox shows them).",
      "Contacts can hold positions at several organizations and buildings, and have mobile, direct and main phone numbers. \"Hand over\" moves a contact's positions and contract roles to someone else.",
      "Buildings list their site contacts; a new work order takes the building's Property Manager or Site Contact unless the contract names one.",
      "Files and notes on customers, buildings, units, contracts, projects and invoices, with the record's change history.",
      "Equipment: full refrigerant list (editable in Settings), warranty date with an \"Under warranty\" badge, sort order, type short codes. Buildings get an equipment table with Add unit and a printable building report.",
      "Contracts list: search, parent org, sales rep and business-unit filters; invoice and quote statements per contract.",
      "Invoices: building, location, sales-rep and parent filters, Parent column and totals.",
      "Customer portal: an Equipment tab (print / PDF) and Upcoming visits the customer can confirm or ask to move; dispatch shows the answer.",
      "Possible-duplicate filters on organizations, people and buildings.",
    ],
  },
  {
    date: "2026-12-14", title: "Technician phone shell, notices with files, notes that notify", for: ["tech", "office"],
    items: [
      "Technicians land on My jobs. On a phone they get a bottom bar (My jobs, Map, Time, More) and a short menu instead of the office one; one job card is open at a time.",
      "On a job card, \"Other date, type or note\" logs time for today or the last 7 days with a type and a note. \"My hours\" shows today, yesterday, this and last week, this and last month, and each day of a week.",
      "Company notices can carry one PDF or photo, such as the on-call schedule.",
      "\"Notify…\" under a work-order note tells the chosen staff by push and email; the history shows who was told.",
      "Home: one Technicians table with a status dot (on site, scheduled, free, off, done, not safe), now/next job, hours and whether the day is closed.",
      "Search (⌘K) also finds customers, people and equipment tags; type \"my\" for your open work orders.",
    ],
  },
  {
    date: "2026-12-13", title: "Faster work-order entry, void and per-job rates", for: ["office", "tech", "management"],
    items: [
      "A \"New\" menu in the header for a work order, quote, building or unit; on the keyboard press n, then w, q, b or e.",
      "New work order: find the building by typing part of its name or address (* matches anything), and assign a technician to the next free slot in the same step.",
      "Move a work order to another building or contract while nothing is invoiced; labour re-prices at the new contract's rates. People who edit contracts can set this job's own journeyman and apprentice rates.",
      "Void a work order with a reason: it leaves every list, report and search, stays in the history, and the office can restore it. \"Quote from WO\" starts a linked quote with the same site, request and rates.",
      "Each material line has Details: who used it, an internal note, PST exempt and a manual price. Roles take an instruction when added and can be edited in place.",
      "Removing a role, material or time line shows Undo for a few seconds.",
      "Overview starts with the request, the work performed and the instructions; Dispatch has compact blocks; the contract page shows its term and whether it is active, ending soon or expired.",
    ],
  },
  {
    date: "2026-12-12", title: "Invoice lines, milestones and new reports", for: ["office", "management"],
    items: [
      "Invoice lines can be quantity × rate, and each line can be marked \"no GST\"; the GST, the PDF, the customer portal and the QuickBooks file follow it.",
      "A note printed on the invoice, the customer's request printed on it, and a \"Paid by credit card\" box with a filter in Invoices.",
      "Approvers can approve a draft invoice in one step; if any pre-send check fails, you see the list and confirm. Classic opens a draft on Lines & Review, and tax shows as \"GST @ 5%\".",
      "Work orders and quotes record when they were first assigned, responded, completed, closed, and when a quote was sent, approved or declined, and by whom (Milestones panel). Older records got theirs from their history.",
      "Declining a quote asks why (the customer can say on the portal too). A quote sent again after changes becomes revision B, C … and prints that way.",
      "Reports: quote pull-through with reasons for declines, average times between milestones, work in progress now, and estimated vs actual hours. Advanced search adds Bill type, Contract ID, Closed, WIP and hours columns, and completed / closed / approved date filters.",
    ],
  },
  {
    date: "2026-12-11", title: "Email: copies, attachments, PDFs and reminders", for: ["office", "management"],
    items: [
      "Email composer: Cc and Bcc, saved messages (Settings › Saved email messages), and attachments: files on the work order or from your computer, up to 8 MB per message.",
      "Email an organization, a contact or a building straight from its page, not only from a work order.",
      "Quotes, invoices and field reports go out with the document attached as a PDF. A copy of each sent invoice, quote or report is kept in the work order's Files with the date it was sent. \"Download PDF\" on every printed document.",
      "Unpaid-invoice reminders (Settings › Automatic emails): once an invoice is past its terms, then every 14 days (adjustable) until paid. Optional second quote follow-up.",
      "Organizations can be opted out of invoice reminders or quote follow-ups.",
    ],
  },
  {
    date: "2026-12-10", title: "Sign-in, roles and business units",
    items: [
      "\"Forgot password?\" on the sign-in page emails a link that works once, for an hour. Setting a new password signs you out everywhere else.",
      "\"Keep me signed in on this device\": stay signed in for 30 days of use. Settings › Signed-in devices lists your devices and signs any of them out; an admin can sign a login out of every device (Admin › Logins).",
      "Access groups: the 17 GamePlanPro security groups are mapped to Plenum roles and can be added in one click (Settings › Access groups). Approving time off and managing account issues are now permissions of their own.",
      "Own work orders only: put a tech login in a group with this option (e.g. Contractor) and it sees only the jobs it is on.",
      "Business units can have their own letterhead and export code (Settings › Company & documents). A contract's unit picks the header on its invoices, quotes, field reports and statements; exports use the code, and QuickBooks Location can be the unit.",
    ],
  },
  {
    date: "2026-12-09", title: "QuickBooks and payroll exports", for: ["office", "management"],
    items: [
      "QuickBooks export remembers what went in: the next export only has new approved, sent and paid invoices (credit notes go as credit memos). Invoices › \"Not yet in QuickBooks\" filter.",
      "An invoice already in QuickBooks says so and its lines are locked. \"Prepare for re-export\" unlocks it and puts it in the next file.",
      "Invoice date can be changed until the invoice is sent, but never into a period whose books are closed.",
      "Payroll export: employee # (Admin › Staff), earning code per time type (Settings › Payroll export), \"This pay period\" / \"Last pay period\" presets, employee and business-unit filters; the file has Emp #, earning code, rate, hours, business unit and time ID.",
      "Suppliers as organizations: set the QuickBooks vendor name on a Supplier organization; the order form suggests your suppliers and the bills export uses the vendor name QuickBooks expects. Older lines typed with the supplier's name are matched automatically.",
    ],
  },
  {
    date: "2026-12-08", title: "Contract parties, billing c/o, pre-authorized amounts, account issues", for: ["office", "management"],
    items: [
      "Contracts › Parties: list who is on the account and as what (Invoice Contact, Quote Contact, Property Contact…), and tick whether each is added to new work orders and to PM work orders. Invoice and quote emails go to the Invoice and Quote Contact.",
      "Billed care of: set \"c/o\" on a contract (e.g. Strata Plan c/o the management company). New work orders copy it, invoices print \"Customer c/o …\" and QuickBooks bills the c/o organization. Invoices › \"Billed c/o only\" filter.",
      "Pre-authorized amount per work order: set it on the contract or the job. Techs see the limit on their phone; the work order warns when time + materials pass it.",
      "Invoice note (printed on every invoice), invoice procedure (shown when reviewing the invoice) and an account-issue flag that shows a banner on new work orders, the work order and the dispatch board.",
      "Contract CSV import updates what the file carries and keeps the parties and billing settings.",
    ],
  },
  {
    date: "2026-12-07", title: "Building page, phone-size screens, no lost edits",
    items: [
      "Building page: click any building name to see the site at a glance: access and codes, open work orders and quotes, equipment, contracts, contacts and invoices. Office can edit it there; Back returns to the same building in the list.",
      "Phones: every screen now fits a phone without sideways scrolling; wide tables scroll inside their own box.",
      "If the server has a problem saving a change, your edit stays on screen, the sidebar says \"Not saved\" and a Retry button sends it again (it also retries by itself every 30 seconds).",
    ],
  },
  {
    date: "2026-12-07", title: "Safety alerts from the server, units on jobs, fuller maintenance profiles",
    items: [
      "Lone-worker safety alerts (Settings): sent by the server every 15 minutes, evenings and weekends too: a tech on site past the safety-check hours with no update, a tech who worked today and hasn't closed the day by the hour you set, and a day closed without \"off site and safe\". Push to the tech and the office, email to the tech and your on-call list.",
      "Close my day: \"I'm off site and safe\" starts unticked and must be ticked (or the problem described); closing is blocked while you're still Responding on a job, and asks first if no time is logged.",
      "Role alerts: on a work order role, \"Alert if not Responding / Complete by …\" notifies the coordinator (or the office) and the tech when the time passes.",
      "Work orders: add a unit found on site (one of the building's units or a new one) and remove units added by mistake, also from the phone.",
      "Maintenance profiles: choose the units, up to three techs with hours each, a PO and filter-ordering instructions; generated PM work orders carry all of them.",
    ],
  },
  {
    date: "2026-12-07", title: "New buildings, contract buildings, quote price, 24-hour schedule",
    items: [
      "New building: add a site from Buildings or straight from the New work order form.",
      "Contracts: add or remove buildings on an existing contract (Buildings section / tab). Open work orders keep their contract.",
      "Quotes: set a lump-sum \"Quoted price\" instead of the calculated one; the PDF, email and portal show it, with the margin at that price. Locked once the quote is approved.",
      "Schedule board covers the whole day, so evening and night call-outs fit; it still opens at 06:00.",
      "New contracts can use all 11 service types (Fleet, Meetings, Standby, Tools, Training added).",
      "Quotes show their own \"Valid until\" date instead of a fixed 30 days.",
      "\"Create invoice\" on a work order now builds the invoice from the job (not a blank $0 one) and opens it; if a draft already exists the button opens that draft.",
      "Keyboard: a \"Skip to content\" link is the first Tab stop on every page.",
    ],
  },
  {
    date: "2026-12-06", title: "Invoices: approve, email, mark sent, cancel",
    items: [
      "\"Approve & email customer\" now opens the email with the invoice filled in. The invoice is marked Sent only when the email actually goes out; until then it stays Approved and in the review queue.",
      "\"Approve only\" approves without emailing; \"Mark as sent\" is for invoices sent another way (mail, accounting system).",
      "Cancel an invoice that hasn't been sent yet (it stays on record as Cancelled).",
    ],
    for: ["office", "management"],
  },
  {
    date: "2026-12-06", title: "Merge more duplicates, encrypted notes, status emails, test copy, AI report analysis",
    items: [
      "Merge duplicate people, units and contracts (before: only organizations and buildings). Roles, time, maintenance profiles, tasks, time off and issues move to the record you keep; missing phone, email, serial and similar details are filled in from the duplicate.",
      "Encrypted notes on work orders: pick \"Encrypted\" in the note flag. The text is stored encrypted; only the author and people allowed to read private notes can open it, and every read goes into User activity.",
      "Automatic emails: tell the customer when a work order is scheduled and when the work is done (for work orders opened after you switch it on), and a morning email to the office listing work nobody is assigned to after N days.",
      "Schedule: colour by city, technician or work order.",
      "Reports: the headline numbers open the work orders behind them.",
      "Contracts: \"Invoice Detail\" prints every invoice with the labour and material detail by default.",
      "Copy a unit, a contract or a maintenance profile.",
      "Test copy (Admin): a separate copy of all your company's records to train on or try things in. You sign in to it as name+test@… with your usual password; emails and phone notifications never leave it, and nothing you change there touches live work. Refresh or delete it any time.",
      "Reports: \"Analyze with AI\" writes a short analysis of the period against the previous one — what changed, what stands out, what to check. Only the report's totals are sent; it needs the assistant turned on in Settings.",
    ],
    for: ["office", "management"],
  },
  {
    date: "2026-12-06", title: "User activity log, catalogs and more Classic screens",
    items: [
      "User activity (like GPP's Find › User Activity): who created, changed, deleted or opened which record, and every login. Search by record type, ID or name, activity, person, user group and dates; CSV. Opening a record counts once per person every 10 minutes. Managers only.",
      "User activity stats: a table of people × screens with totals for the same filters.",
      "New Find registers: Equipment Types (with active units and their procedure), Filter Definitions and Belts (from the price book, with how many are fitted in active units).",
      "Reports: Work order backlog — open work by contract type with the value logged so far, incomplete service and completed work not invoiced.",
      "Reports: Billable hours by month — the last 12 months split Service / Maintenance / Install, by the date the hours were logged.",
      "Classic layout for the Price book (edit costs in the grid, add items), Procedure setups and Issues (open issues first, every field searchable).",
    ],
    for: ["office", "management"],
  },
  {
    date: "2026-12-05", title: "Classic layout for Home, Schedule and Find",
    items: [
      "Home in the Classic (GPP) layout: tabs for Your Assignments, Roles in Pool, Roles On Hold, Cust Requests, Unassigned Orders and Technicians, each with its count, and the Company Notices grid.",
      "Work order lists on Home use GPP's columns (WO ID/Status, building and location, scheduled start, estimated and worked hours, type, city, other techs, team leader, status and parts) and are grouped by contract type.",
      "Schedule in the Classic layout: today, back/forward and Refresh, the day as the title, day / 7 days / week / month / list, Colour By, resource groups you can fold, and bars labelled with the WO number, name, address and description. Drag-and-drop and the Schedule… form work as before.",
      "Advanced search in the Classic layout looks like GPP's Find screens: \"Search Roles (n)\", a Find picker for the register, every filter label-left, \"Search Results (1 to n of m)\". Saved searches, report mode and selection still work.",
      "Two new registers in Advanced search: Time Off (who, dates, days, status) and Procedures (checklists and unit tasks on work orders, done or not).",
      "Every Classic search screen has a CSV button under the results.",
    ],
  },
  {
    date: "2026-12-02", title: "Classic (GamePlanPro) layout on every screen",
    items: [
      "Buildings, organizations, people, contracts, equipment, invoices, projects, maintenance profiles, work orders and quotes can all be shown the GamePlanPro way: “Search … (count)” with the filters labelled on the left and the results grid with GPP's columns, and record cards with the number badge, GPP's tabs and label-left forms with Save.",
      "One switch — Modern / Classic (GPP), top right of any of these screens — changes the whole app, and is remembered on this device.",
      "Work orders and quotes can be shown the GamePlanPro way: number badge, the tab bar Main · Fees · Roles · Equipment · Materials · Time · Invoices · Past WOs · History & Files with expand-all, and the Main form with labels on the left in GPP's order.",
      "Fees shows the contract rates beside Estimate vs Actual (costs, sell, invoices, WIP) with margins.",
      "Switch with Modern / Classic (GPP) at the top right of any work order; your choice is remembered on that device.",
    ],
  },
  {
    date: "2026-12-04", title: "Customer signature, automatic emails, moving from GamePlanPro",
    items: [
      "Customer signature on the tech's phone (works offline): it prints on the field report and shows in the customer portal.",
      "Automatic emails (Settings): quote follow-up, visit reminder the day before, weekly summary to management — each sent once, with a preview of what would go out now.",
      "Import: open work orders and the price book, template CSVs, a step-by-step order for moving from GamePlanPro, and the skipped rows as a CSV to fix.",
    ],
  },
  {
    date: "2026-12-03", title: "Assistant, address lookup and drive-time estimates",
    items: [
      "Assistant (when your company turns it on in Settings): summarize a work order for hand-over, draft “Work performed” from the techs' notes, or summarize a unit's service history. Always marked as AI-written so you check it first.",
      "Buildings: look up a building's map position from its address, or locate all buildings without one (OpenStreetMap).",
      "Assignments map: each tech's day shows an estimated drive time next to the distance; Open route in Google Maps gives live traffic.",
    ],
  },
  {
    date: "2026-12-03", title: "Email from work orders and quotes",
    items: [
      "Email on a quote or work order: choose the contacts, and the quote, invoice or service-report message is drafted for you (with the portal link and your signature). Replies come to your own address; the email is noted in the record's history.",
      "Settings → Email: delivery status, a test message to yourself, and a log of every email.",
      "Until an email service is connected, messages are recorded but not delivered — the screen says so.",
    ],
    for: ["office", "management"],
  },
  {
    date: "2026-12-03", title: "Closed periods, encrypted access codes, shared saved searches",
    items: [
      "Close the books through a date (Settings): time and invoices in a closed period can't be changed; sent invoices can still be marked paid.",
      "Access codes for a building (lockbox, alarm, gate) are stored encrypted and shown only when someone presses Reveal; every reveal is logged.",
      "Saved searches and work-order views now live on your account — they follow you to every device and can be shared with the team.",
    ],
  },
  {
    date: "2026-12-02", title: "Help guides, accessibility and your personal data",
    items: [
      "Help: short guides for technicians, dispatch, coordinators, management and customers.",
      "Download my data (account menu; My data in the customer portal) gives you everything the company holds about you.",
      "Management can download a person's data or remove a customer contact's personal details on request (PIPEDA); remaining mentions in notes are listed for review.",
      "Accessibility: every backlog card on Dispatch has a Schedule… form, so scheduling works without drag and drop; better contrast, labelled form fields, underlined links, and pages fit a 320-pixel screen.",
    ],
  },
  {
    date: "2026-12-02", title: "Issues and document templates",
    items: [
      "Issues: report a deficiency, complaint, warranty or internal problem from any work order (techs too), with severity, owner, due date and resolution. Safety and high issues notify the office; the owner is notified when assigned.",
      "Turn an issue into a quote in one step: site, equipment and description are filled in, and the issue links to the quote.",
      "Work orders show the open issues at their site.",
      "Document templates (Settings): opening, scope, exclusions, terms and closing text for quotes, invoices and field reports, with fields like {customer}, {site}, {total}, {valid_until}. Defaults can be per business unit or contract type; pick others on each quote or work order.",
    ],
  },
  {
    date: "2026-12-02", title: "Inventory exports and full-route directions",
    items: [
      "Exports page: inventory purchase (parts ordered), inventory receipt (parts received) and materials on closed jobs, with filters for status, paid by card, reconciled and business unit. Preview, totals and CSV; links to every other export.",
      "Assignments map: open a tech's whole day in Google Maps with every stop in order.",
      "Close job on the work order: shows what's still open (field work, amount not invoiced, unsent invoices, unreleased holdback, parts on order, lines without cost) before closing; management can reopen.",
    ],
    for: ["office", "management"],
  },
  {
    date: "2026-12-02", title: "Projects, dispatch zones and the assignments map",
    items: [
      "Projects: group work orders and quotes under one project with an owner, due date, budget, milestones and a wiki page. Hours, cost, value and invoiced roll up from the work orders.",
      "Work orders that belong to a project show a link to it.",
      "Dispatch zones (Settings → Company): each building gets a zone; filter the dispatch backlog, Buildings and Advanced search by zone.",
      "Assignments map: each tech's visits for a day in order, with straight-line distance, or all open work by zone. Set a building's position by pasting a Google Maps link or coordinates.",
    ],
    for: ["office", "management"],
  },
  {
    date: "2026-12-01", title: "Time off requests, holidays, automatic overtime, filter & belt catalog",
    items: [
      "Request time off from My jobs; dispatch approves or rejects it (with a reason) and you get a notification. Only approved time off blocks scheduling.",
      "Dispatch → Time off: add British Columbia's statutory holidays for a year in one click.",
      "Hours split themselves into Regular, OT 1.5/2.0 and Call Out 1.5/2.0 by the day (weekends and holidays), and by what's already logged that day.",
      "Price book: catalog of filters (size + type) and belts with prices. Each unit lists its filters and belts with their cost, plus tonnage, quantity, customer ref # and Active/Inactive.",
      "Filters to order for the month now shows unit and total cost, and leaves out inactive units.",
    ],
  },
  {
    date: "2026-11-30", title: "Maintenance, sales and KPI reports", for: ["office", "management"],
    items: [
      "Reports → Maintenance: premiums by contract and month, planned hours by profile and by technician, and monthly tracking (due, generated, done; estimated vs actual hours).",
      "Reports → Sales: customers, work orders, open quotes and revenue year-to-date vs last year for each salesperson. Set the sales rep on each contract.",
      "Reports → KPI history: margin, quote accuracy and closing ratio, follow-up, callbacks, work not invoiced and more — recorded every day so you can see the trend.",
      "Maintenance profiles: a price per visit can now be set on any profile (used for the premiums report).",
    ],
  },
  {
    date: "2026-11-30", title: "Purchasing: parts from order to supplier invoice",
    items: [
      "New Purchasing page: parts to order, on order with ETA (late ones flagged), waiting for pickup, supplier invoices to match, and bills ready for QuickBooks — select lines and act on them together.",
      "Techs mark each part as from the truck, “I'll order it” or “office to order”, see when it's ordered and its ETA, and tap Picked up. Notifications: part ordered, part ready for pickup; the office hears when a part is needed.",
      "Each material line on a work order shows its status, ETA and the supplier's invoice; reconcile the cost against the invoice in one click.",
      "QuickBooks bill export (same columns as GPP), with expense accounts and tax codes under Settings → QuickBooks.",
    ],
  },
  {
    date: "2026-11-30", title: "Advanced search for every register", for: ["office", "management"],
    items: [
      "Search work orders, roles, time entries, material entries, invoices, equipment, buildings, organizations, people, contracts and notes — over 40 filters for work orders alone.",
      "Report by: group the results (e.g. hours by worker, materials by vendor, invoices by status) with counts and totals.",
      "Tick rows to show only those, copy their IDs or export them; sort by any column; save a search or share its link.",
      "Include all history brings archived work into the search; add a date filter to reach further back.",
    ],
  },
  {
    date: "2026-11-30", title: "Tasks and readings for every piece of equipment",
    items: [
      "Each unit on a work order now has a Tasks button with the standard PM tasks for its type — tick them off and enter readings (pressures, amps, temperatures) right there, on the phone or in the office.",
      "Readings outside the expected range are highlighted and posted as an alert on the work order. The equipment page shows every reading taken on that unit.",
      "The work order shows progress: how many units are done and how many readings are out of spec.",
      "Procedures: set up tasks per equipment type (with other names like “PRV”), or add the standard PM task list for 17 common types in one click.",
    ],
  },
  {
    date: "2026-11-30", title: "Faster with years of history; this list",
    items: [
      "Sign-in, archive search and reports stay fast as history grows — big reports no longer slow down everyone else.",
      "This “What's new” list: a dot on the ✨ button means something changed since you last looked.",
    ],
  },
  {
    date: "2026-11-30", title: "Reports for any period, and problems reported automatically",
    items: [
      "Reports now cover all history, including archived work, for any dates you pick (Custom).",
      "New: revenue and margin by customer, comparison with the previous period, and Export CSV for the whole report.",
      "If a page ever fails, you'll see a “Try again” screen instead of a blank page — and we're told about it automatically.",
      "Admin → Errors lists problems people ran into, so they can be fixed and marked resolved.",
    ],
    for: ["office", "management"],
  },
  {
    date: "2026-11-30", title: "Plenum on your phone: install, notifications, calendar",
    items: [
      "Install Plenum like an app (Settings or My jobs → This device). It opens full-screen and works offline.",
      "Turn on notifications to hear about new assignments, moved visits, requests to confirm and alert notes. The office also gets new portal requests and quote decisions.",
      "Add your visits to Google Calendar, Outlook or Apple Calendar — they update by themselves.",
    ],
  },
  {
    date: "2026-11-30", title: "Two-step sign-in",
    items: [
      "Protect your account with a code from an authenticator app (Settings → Two-step sign-in). Keep the recovery codes somewhere safe.",
      "Managers can require it for management, office staff or everyone (Admin → Security policy) and reset it for someone who lost their phone.",
      "Changing your password now signs out your other devices.",
    ],
  },
  {
    date: "2026-11-29", title: "Works without signal, history on demand, more control",
    items: [
      "Keep working with no connection: changes are saved on the device and sent when you're back online. If the office changed the same job meanwhile, both sets of changes are kept.",
      "Sign-in is fast even with years of history: older work loads when you open or search for it.",
      "Access groups: give individual people extra permissions (e.g. a senior dispatcher who can approve invoices).",
      "Private notes visible only to management.",
      "Reminders to follow up on quotes that are waiting for a decision, about to expire or stuck in draft.",
      "Invoices export for QuickBooks Online.",
      "If two people edit the same work order at once, the second save is stopped with a clear message instead of overwriting.",
    ],
  },
  {
    date: "2026-11-28", title: "Plenum is live",
    items: [
      "Quotes → work orders → dispatch → field app → margin → invoice review → customer portal, in one place.",
      "QR labels on equipment, maintenance profiles, contracts with rates and budgets, price book, knowledge base, reports.",
    ],
  },
];
