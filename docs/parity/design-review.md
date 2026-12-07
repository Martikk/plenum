# Plenum design review: what GamePlanPro users expect

Date: 2026-12-06. Reviewer: product design (field service, commercial HVAC and plumbing).
Plenum ran locally (frontend :3000, API :4000) on demo data. GPP was not opened. The GPP side comes from `gpp-inventory.md`, `spec-notes.md` and `design-research.md`, so every GPP click count below is an **estimate** read off the menu paths in the inventory.

Method:
- I drove all 10 screens with Playwright at 1440×900 and at 375×812 (touch), deviceScaleFactor 1, in both layouts (Modern and Classic (GPP)).
- I signed in as `manager@plenum.demo` (Morgan Hale), `dispatch@plenum.demo` (Rafael Ortiz) and `tech@plenum.demo` (Marco Bellini, Team Leader).
- Accessibility: axe-core with tags wcag2a, wcag2aa, wcag21a and wcag21aa, plus a 45-stop Tab walk per screen and checks of the hotkeys.
- Click counts were performed for real, end to end, on one test work order.

Screenshots (annotated, Plenum demo data only) are in `design-shots/`.

---

## 1. Summary

Plenum already beats GPP on the paths people use most. Logging time on a phone takes **3 taps against roughly 11**. Assigning a tech takes **5–6 clicks against roughly 12**, or one drag. Invoicing takes **7 clicks against roughly 16**, with automatic pre-send checks that GPP does not have.

The Classic (GPP) layout is faithful where it counts: card tabs in GPP order, label-left forms, search screens and a resource-group schedule. A GPP user can find nearly everything. The gaps are uneven.

The four things a GPP user will hit in week one:

1. **"Create invoice" on the work order header makes a blank $0 invoice.** In GPP, Action › Create Invoice builds the invoice from labour and materials. In Plenum the header button creates `Work Noted Above … $0.00` (typed "Final"). The useful action, **Final invoice**, is a second, lower button on the Invoices tab. The header button also stays active, so repeated clicks create duplicates. I reproduced this: invoice 31013.
2. **The Modern layout has no building record.** GPP users live on the Building card (access, keys, people, equipment, contracts, quotes, WOs, invoices, history). In Modern, building names are not links. `/buildings?id=105` renders a card only in Classic, and switching to Modern from that URL drops back to the list.
3. **At 375 px, several office screens scroll sideways.** Buildings is 760 px wide; Quote, Equipment card, Contracts and Reports are 391–409 px. The WO list is a sideways-scrolling table with Status pushed off-screen, where GPP reflows rows into stacked cards with an **Open** button.
4. **Keyboard users must Tab through 33 stops** (the sidebar and header) before reaching page content on every screen, because there is no skip link. GPP power users are keyboard-heavy (Alt Q/S/N/A, Ctrl+Alt+…).

Also notable:
- On a failed save the edit is silently rolled back. The typed text disappears, the toast shows the raw server message, and the footer still says "Synced".
- The technician's "I'm off site and safe" box is **pre-ticked** by default (`app/my/page.tsx:165`, `useState(true)`), which defeats a safety attestation.

Desktop axe: **0 violations** on all 24 screen/layout combinations. At 375 px: one serious violation on every page (the mobile logo link has no name) and 3 non-focusable scroll regions on Reports.

---

## 2. Click counts for the five most frequent tasks

How I counted:
- Every pointer click or tap counts, starting from the home screen after login.
- A native `<select>` counts as 2 (open, pick).
- Focusing a text field to type counts as 1. Typing itself is not counted.
- Scrolling is not counted.

All Plenum paths were performed for real on test work order **#43037** (see section 7).

| # | Task (role, device) | Plenum path as performed | Plenum clicks | GPP path (from inventory) | GPP clicks (**estimate**) |
|---|---|---|---|---|---|
| 1 | Create a WO (dispatcher, desktop) | Work orders › New work order › Building select (2) › "What's wrong" › PO # (contract requires a PO) › Create work order | **7** | Find ▾ › + Work Orders/Quotes › Work Order › Building lookup (click + pick) › Location › Contract lookup (click + pick) › Bill Type select (2) › Customer Request › PO › Create | **~13** (12–14) |
| 2 | Assign a tech (dispatcher, desktop) | Dispatch › Schedule… on backlog card › Technician select (2) › Start time › Schedule | **6** (5 if the default time is accepted; **2** by dragging the card onto a row) | Find (type WO#) › Roles tab › new row Role select (2) › Assigned Contact lookup `+-` (2) › Sched Start picker (2) › Sched End picker (2) › Status select Assigned (2) › Save | **~13** (11–14) |
| 3 | Log time (tech, 375 px phone) | My jobs tab › expand #43037 › **+1 h** | **3** | Home panel "Your Assignments" › Open › FAB jump list › Time › new row › Worker select (2) › Date picker (2) › Hours › Save | **~11** (10–12) |
| 4 | Close a WO (manager, desktop) | Work orders › #43037 › Close job › Close anyway (the panel listed "1 invoice not sent yet") | **4** | Find (type WO#) › Roles › Complete All › Main › Detail Info › Closed › Save. The Closed checkbox was read-only for the inspected account, so the real path is unconfirmed | **~7** (6–8) |
| 5 | Invoice a WO, create + approve (manager, desktop) | Work orders › Ready to invoice chip › #43037 › Invoices tab › **Final invoice** (opens the review panel) › Submit for review › Approve & email customer | **7** (+1 to send the email: "Record (not sent)", since no provider is configured) | WO › Action ▾ › Create Invoice › Status select Review Reqd (2) › Save, then approver: Find › Invoices/Credits › Status filter (2) › Search › open › Status select Approved (2) › Save | **~16** (14–17), +2 to Action › Email Invoice |

Notes on the counts:
- **Task 1** has no header shortcut for a new work order. The global header button and the `n` hotkey both open **New quote**. Dispatchers create WOs far more often than quotes, so a `New ▾` (Work order / Quote) would make the path 5 clicks from anywhere. The form also cannot assign a tech on create; GPP does both on one card.
- **Task 2:** the inline schedule form defaulted to **08:00 today** while the local time was after 18:00. I had to type 17:00 to avoid booking into the past and over an existing 8.5 h block.
- **Task 3:** the tech lands on **Today**, not **My jobs**, which costs one tap every time. Starting on My jobs makes it 2.
- **Task 5:**
  - The manager owns the draft and must still press **Submit for review** before approving. Letting approvers approve from Draft saves 1 click on every invoice.
  - "Approve & email customer" leaves the invoice in **Approved** and opens an email dialog. It is not Sent until that dialog is confirmed.
  - If the user uses the header **Create invoice** instead of Final invoice, they get a $0 draft and must type the amount by hand (`08-wo-create-invoice-blank.jpg`).

---

## 3. Per-screen review

Ratings: ✓ meets GPP expectation · ◐ partial · ✕ missing or worse.

### 3.1 Work order detail (`/work-orders/view?id=…`)

**GPP user expects** a WO card with tabs Main · Fees · Roles · Equipment · Materials · Time · Invoices · Past WOs · History & Files, and an Action ▾ menu (Make Note, Print Report, Create Invoice, Copy To New…). Main holds the request, work performed, internal instructions, PO, bill type and building access. Fees holds the estimate-vs-actual panel.

| Aspect | Modern | Classic (GPP) |
|---|---|---|
| Where things are | Header: status, type code `(I-H-WO)`, urgency, action buttons, and an economics strip (sell, labour, materials +PST, hours, GP% vs 20%) ✓. Tabs: Overview, Roles, Materials, Time, Invoices, Photos & files, History. Equipment, contract rates, site access and tasks sit in the right column. No Fees or Past WOs tab; their content is spread around the page ◐ | Same tab set and order as GPP, including Fees, Equipment and Past WOs ✓. Label-left form, "Saved automatically" ✓. Detail Info expander as in GPP ✓ |
| Density | Low above the fold. Document text, Customer signature, Open issues and Procedures cards come **before** Customer request and Work performed, which start at y≈860 px on a 900 px screen (`01-wo-detail-modern.jpg`) ✕ | High, close to GPP ✓ |
| Actions | Field report, Copy, Watch, Email, Hold, Complete all, Close job, **Create invoice** (makes a $0 blank draft, section 1) ✕ | Header buttons in mixed sizes (Field report and Copy small; Email and Close job large). No Action ▾ menu, so Make Note, Print Report and Copy To New are not where GPP users look ◐ |
| Empty / error | `?id=99999` → "Work order 99999 not found. Back to list" ✓. Margin banner "1 material line(s) have no purchase cost — margin is overstated" with a **Fix** link ✓. Save error: the edit is rolled back, the toast shows the raw server text, and the footer says "Synced" (`e_save500` test) ✕ | Same |
| Keyboard | ⌘K or `/` opens search; `43018` + Enter opens the WO ✓. 33 Tab stops before content ✕ | Same |
| 375 px | No page overflow. 6 controls under 24 px tall | Same, plus a 19-element overflow inside the tab strip |
| Accessibility (axe) | 0 desktop; mobile: `link-name` (logo) | Same |

### 3.2 Work order list (`/work-orders`)

**GPP user expects** Find › Work Orders/Quotes: about 40 AND-combined filters, paging, totals of Quoted and Invoiced, Excel/CSV export, saved searches and report options.

| Aspect | Modern | Classic (GPP) |
|---|---|---|
| Where things are | Quick-filter chips: Open, Unassigned, In progress, Ready to invoice, GP < 20%, On hold, All. Contract type select, free-text filter, Save view, Copy link, CSV ✓ (`03-wo-list-modern.jpg`) | "Search Work Orders & Quotes (n)": 20 filters, Search, Clear, CSV ✓. No result **totals** row and no Report Options ◐ |
| Density | 14 rows at 61 px each, with type code, request, status, tech avatars, urgency, quoted, cost and GP% meter ✓. Quoted, Cost and GP% are "—" for most open jobs, which wastes three columns ◐ | GPP-like ✓ |
| Empty | "No work orders match." No hint to clear filters ◐ | — |
| Errors | API down: "No connection. You can keep…" banner, offline outbox ✓ | Same |
| Keyboard | `g w` jumps here ✓ | Same |
| 375 px | Table scrolls sideways inside its card; Status, Techs and Urgency are off-screen ✕. GPP stacks rows into label/value cards with **Open** | Same ✕ |
| Accessibility | 0 desktop; mobile `link-name` | Same |
| Other | The Classic **Quotes** page heading reads "(18)" while listing 4 quotes (it shows the WO + quote total) | |

### 3.3 Dispatch board (`/dispatch`)

**GPP user expects** Action › Schedule: a FullCalendar resource timeline from 6am to 9pm (scrollable to 11pm), numbered resource groups (1) Stat Day, 2) Other/Unassigned, 3) Journeyman, 5) Staff), views day / 7 days / week / month / list, "Colour By WO# / City / Worker", and bars titled `<WO#> <Worker> - <address> <building> - <summary>`.

| Aspect | Modern | Classic (GPP) |
|---|---|---|
| Where things are | Backlog panel with zone filter, "Schedule…" inline form and a "Suggest: Jordan Fraser · 3h this week" hint ✓. Timeline grouped Journeyman / Apprentice, time-off hatching, now-line, status colours with a legend ✓. Colour by status, urgency, contract type, BU, city, tech, WO ✓ | Title "Schedule", lower-case view buttons as in GPP, numbered groups "1) Journeyman (6)", GPP-style bar text ✓. The backlog is still on the left, where GPP had a row called "Unassigned" ◐ |
| Density | Hour columns are about 51 px, so short jobs truncate ("#43021 · A…"). The axis stops at 18:30, while GPP shows 6am–9pm. Backlog cards are about 180 px tall, so only 4 fit (`04-dispatch-schedule.jpg`) ✕ | Same truncation |
| Defaults | The Schedule… form defaults to **08:00 today** even late in the day ✕ | Same |
| Keyboard | The Schedule… button is a full non-drag alternative ✓. `g d` hotkey ✓ | Same |
| 375 px | No page overflow, but the timeline scrolls inside its own region (163 wide elements). The page still says "Drag jobs…" on a touch device ◐ | Same |
| Accessibility | 0 desktop; mobile `link-name` | Same |

### 3.4 Technician "My jobs" on a 375 px phone (`/my`, tech)

**GPP user expects** the same web app reflowed: Home › Your Assignments as collapsible panels, a one-tap **Respond** button, WO tabs as stacked sections, a FAB jump list, time entered on the WO Time tab, Day Done blocked while still Responding, and Your Time Summary.

| Aspect | Plenum (Modern only, purpose-built) |
|---|---|
| Where things are | Today (n) job cards. Expanding one shows Map, Full WO, site access, signature, **On my way / Need return / Complete**, Work performed, equipment tasks, **time chips +0.5 / +1 / +2 / +4 h**, photos (camera), materials "From my truck", then End of day "Close my day", My time off, "Open jobs you can take" with **Take it**, and This device (install, notifications, calendar feed) ✓ (`05-my-jobs-375.jpg`) |
| Density | One long scroll of about 2,460 px with two jobs expanded at once (the in-progress job stays open). Workable, but the second job's controls sit about 1,000 px down ◐ |
| Empty / error | "No time entered today. Add your hours on each job first." shows, but **Close my day stays enabled** at 0.00 h ◐. **"I'm off site and safe" is pre-ticked** ✕. "Complete" uses a disabled style with the reason below ("write what you did under Work performed") ◐ |
| Navigation | The tech lands on Today, not My jobs. The top strip shows **20+ office destinations** (Dispatch, Invoices, Contracts, Admin…) at 28 px tall ✕ |
| Touch targets | 58 targets under 44 px in the header and nav strip (28–35 px tall); job controls are 40–48 px ✓ |
| Accessibility | axe: `link-name` (logo link `.md:hidden[href="/"]` has no text). The time chips "+1 h" etc. have **identical names on every expanded job**, so a screen-reader user cannot tell which job they log to. My own script logged an hour to the wrong job through this ambiguity (since reverted, section 7) ✕ |
| Overflow | None (scrollWidth 375) ✓ |

### 3.5 Quote (`/work-orders/view?id=42997`)

**GPP user expects** the same WO card in QO mode: Fees with Quote Markup and Sell Override, Proposal Name, "Show More Dates" (Quote Sent / Approved / Followed-up 1 and 2), Action › Generate Quote, and the Quote Report.

| Aspect | Modern | Classic (GPP) |
|---|---|---|
| Where things are | A **Quote workflow** stepper (Tech drafts → Coordinator prices → On customer portal → Approved) with "Request pricing from coordinator" and "Send to customer" ✓. The economics strip shows estimate values and margin ✓. PM proposal toggle ✓. "Previous work here" warns about 1 open job at the site ✓ | GPP tabs; "Work Recommended" in place of Work Performed ✓ |
| Density | PM proposal, Document text, Open issues and Previous work all come before the scope (Customer request and Work recommended at y≈940). "PO required" shows in red in the header, but the empty PO field is at y≈1,285 (`06-quote-modern.jpg`) ◐ | ✓ |
| Empty / error | Send is refused if a quoted material has no cost (rules) ✓ | Same |
| 375 px | Page scrolls sideways (scrollWidth **391**) ✕ | No overflow |
| Accessibility | 0 desktop; mobile `link-name` | Same |

### 3.6 Invoice review panel (`/invoices`)

**GPP user expects** Find › Invoices/Credits search with totals, and an Invoice card: Status dropdown (Draft → Review Reqd → Approved → Sent → Paid), line items, Action › Preview / Create PDF / Email Invoice / Upload.

| Aspect | Modern | Classic (GPP) |
|---|---|---|
| Where things are | Status chips (Review queue, Draft, Review Reqd, Changes Reqd, Approved, Sent, Paid, All). Master/detail: the list on the left, review panel on the right. The panel has editable lines, the cost base (hours, labour cost, materials +PST, quoted sell), **Pre-send checks** (PO, work performed, material costs, non-zero, GP% vs 20%), a margin meter, and Approve & email / Approve only / Changes / Ask CEO / Cancel ✓ (`07-invoice-review.jpg`) | "Search Invoices (n)" with 8 filters and a GPP column set ✓. The card opens on a **read-only Main tab**; review and approve live on the second tab "Lines & Review". Tax row label "**GST @ 0.05**" (GPP prints "GST @ 5%") ◐ |
| Density | The QuickBooks Online export panel takes the top 90 px above the queue, every visit ◐. Line type and description inputs truncate ("Work N…", "Total contract val…") ◐ | At 1440 the Status column clips ("Review F…") ◐ |
| Flow | The manager must **Submit for review** on a draft before approving it. "Approve & email customer" can be pressed with failing checks (the label counts them) and no confirmation. It leaves the invoice **Approved** until the email dialog is confirmed ◐ | Same actions |
| Empty | "Nothing here. Select an invoice." on an empty chip: the second sentence is wrong when the list is empty ◐ | — |
| 375 px | No overflow ✓ | ✓ |
| Accessibility | 0 violations on the review panel (desktop). Mobile: `link-name`. One INPUT without a visible focus ring in the Tab walk | Same |

### 3.7 Building

**GPP user expects** a Building card with tabs Main (name, parent building, Bldg Access "appears on work orders", Keys Required, Belts Included, structured civic address, GPS reset) · Extra Addr · People · Equip · Contracts · Quotes · Work Orders · Invoices · History & Files, and Action › Print Report / Equipment List / Find Nearby.

| Aspect | Modern | Classic (GPP) |
|---|---|---|
| Where things are | `/buildings` is a card grid. Each card shows address, customer, zone, access codes, an access note, equipment chips, recent WOs and QR labels ✓. **There is no building record.** The name is not a link, and `/buildings?id=105` falls back to the list in Modern ✕ (`09-buildings-modern.jpg`) | "Search Buildings (n)" → `/buildings?id=105`: tabs Main · People · Equip · Contracts · Quotes · Work Orders · Invoices ✓. Missing: **History & Files**, Extra Addr, structured address (one Street field), Parent Bldg, Belts Included, Print Report ◐ |
| Density | Generous: 3 cards per row, 8 buildings fill 1,340 px. Will not scale to hundreds of sites ◐ | ✓ |
| Actions | "Merge duplicate" appears on **every** card (8×) at the same weight as Zone / position ◐ | Explicit **Save** button. WOs autosave; buildings and contracts do not ◐ |
| Empty | "0 of 8" counter and nothing else ◐ | — |
| 375 px | **Page scrolls sideways (760 px)**; equipment chips and WO rows are cut off (`10-buildings-375.jpg`) ✕ | 48 elements overflow inside the table; the page is OK |
| Accessibility | 0 desktop; mobile `link-name` | Same |

### 3.8 Equipment (`/equipment`, `/equipment?id=506`)

**GPP user expects** Search Equipment (tag, type of 369, refrigerant, filter type/size, mfg/model/serial), and an Equipment card with Main (tag with Mod11, type, refrigerant, voltage/phase, tonnage, warranty) · Filters · Belts · Profiles · Quotes · Work Orders · History & Files, plus Print Report.

| Aspect | Modern | Classic (GPP) |
|---|---|---|
| Where things are | List with search over tag, model, serial, refrigerant, filter size and address; type and refrigerant selects; CSV; Add unit ✓. Card: header actions **Work order for this unit / Quote / Copy unit** ✓, a strip (last inspected, last service, next PM, high-urgency calls), Specifications incl. filters ("4 × 20x25x2 MERV 8 · $9.40 ea") and belts ✓, "Next visit" notes ✓, service history, maintenance profiles ✓ (`11-equipment-card.jpg`) | Tabs Main · Pending Work · Readings · Profiles · Quotes · Work Orders ✓. No History & Files ◐ |
| Density | Good ✓. Tonnage "12.5 t" reads as metric tonnes; HVAC users expect "tons" or "TR" ◐ | ✓ |
| Empty | Card `?id=99999` → "Equipment not found." ✓. List search with no match → "0 of 15" and an empty table, no message ◐ | — |
| 375 px | Card scrolls sideways (scrollWidth **399**) ✕; the list table scrolls inside its card ◐ | OK |
| Accessibility | 0 desktop; mobile `link-name` | Same |

### 3.9 Contract (`/contracts`, `/contracts/view?id=1001`)

**GPP user expects** Contract card tabs Main (BU, customer, C/O org, type/service, All-Inclusive, PO Required / Default / Note, CC expiry, Note On Invoice, Invoice Procedure, Auto-Renew, Start/End, Status) · Fees (rates, travel, response time, markups, Pre-Authorization, Lock Rates, Rates Template / Set All Rates) · Roles · Buildings · Quotes · Work Orders · Invoices · History & Files, and Action › Quote / Invoice Statement.

| Aspect | Modern | Classic (GPP) |
|---|---|---|
| Where things are | Header with revenue to date, cost incl. PST, hours and GP% ✓. Rates & markups ✓. Rules: All-Inclusive, PO Required, Lock Rates, Rates Template, Invoice Detail; card on file; budget; BU; sales rep ✓. Auto-added contact, PO note, combined Quotes & work orders list ✓. **Start/End dates and Active status are not on the Modern view** ✕ | Tabs Main · Fees · Roles · Buildings · Quotes · Work Orders · Invoices ✓, with Start, End and Active ✓. No History & Files, no Statements ◐ |
| Save model | Explicit "Save contract" button (disabled until dirty), while WOs autosave ◐ | Explicit Save ◐ |
| 375 px | List scrolls sideways (scrollWidth **406**) ✕; card OK | OK |
| Accessibility | 0 desktop; mobile `link-name` | Same |

### 3.10 Reports (`/reports`)

**GPP user expects** Admin › Performance Insights: a business dashboard (revenue and margin trend, billable hours mix, WO backlog, quote and invoice pipelines, technician productivity, callbacks, maintenance plan health), a **status table** ("# assigned to you / total / View"), 23 KPIs with trend, and KPI logs. Also report options on the search screens (Pull Through, Monthly Revenue, Total WIP, Average Times).

| Aspect | Plenum (no Classic variant) |
|---|---|
| Where things are | Period chips (30 days / 90 days / 12 months / Custom); tabs Overview · Maintenance · Sales · KPI history; KPI tiles that link to the lists; comparison with the previous period; revenue, margin by month and billable hours; margin by contract type; quote pipeline; tech load; jobs below margin; WO backlog; billing pipeline; hours structure; Payroll CSV ✓ (`12-reports.jpg`) |
| Density | Good. The "Compared with the previous 90 days" row spends 120 px saying "no prior data" five times. "Quote win rate 100%" does not show *n* (1 decided quote) ◐. The billable-hours table renders blank rows for empty months ◐ |
| GPP gaps | No status table with "assigned to you" counts. No Average Times report. No Pull Through report ◐ |
| 375 px | Page scrolls sideways (scrollWidth **409**) ✕ |
| Accessibility | 0 desktop. Mobile: `link-name` + **`scrollable-region-focusable` ×3** (chart and table scroll containers cannot be reached by keyboard) |

---

## 4. Recommendations

Priority: P1 = fix before GPP users switch; P2 = within the first release cycle; P3 = polish. Effort: S ≤ 2 days, M ≤ 1 week, L > 1 week.

| # | Screen | Problem | Proposed change | Pri | Effort |
|---|---|---|---|---|---|
| 1 | WO detail (both layouts) | Header **Create invoice** creates a blank $0 "Final" draft (`store.createInvoice`); GPP builds the invoice from labour + materials. The button stays live, so it creates duplicates | Make the header button call the same logic as **Final invoice** (or open the Progress / Final / Blank chooser) and navigate to the review panel. Disable or relabel it ("Open invoice 31014") when a draft already exists | P1 | S |
| 2 | Building (Modern) | No building record: names are not links, and `?id=` is ignored in Modern; GPP's most-used card | Add a Modern building page (`/buildings?id=`): access + keys, people, equipment, contracts, open quotes, WOs, invoices, history & files, print/email building report. Link the name from every card, WO site panel, equipment and invoice | P1 | M |
| 3 | My jobs (tech, phone) | "I'm off site and safe" is pre-ticked; "Close my day" is enabled at 0.00 h | Default the box to unchecked and require it. Disable "Close my day" (or confirm) when no time is logged, as GPP blocks Day Done while Responding | P1 | S |
| 4 | All screens at 375 px | Page-level sideways scroll on Buildings (760 px), Reports (409), Contracts list (406), Equipment card (399), Quote (391). WO list hides Status off-screen | Below 640 px, render list rows as stacked label/value cards with an Open action (as GPP does). Wrap the building card's chip rows and WO rows. Cap tables at 100% width | P1 | M |
| 5 | All screens (keyboard) | No skip link; 33 Tab stops before main content on every page | Add a "Skip to content" link targeting `<main>`, and make the sidebar a single landmark with roving focus | P1 | S |
| 6 | WO detail / all autosaved records | On a failed save the edit is rolled back silently; the toast shows the raw server message; footer still "Synced" | Keep the user's text in the field and mark it unsaved. Show "Couldn't save #43036 — <reason>. Retry / Copy text". Set the footer to "1 change not saved" | P1 | M |
| 7 | Invoice review | The manager must Submit for review before approving their own draft. "Approve & email" with failing checks has no confirmation and ends in Approved, not Sent, until the email dialog is confirmed | Approvers can approve straight from Draft. With failing checks, show a confirm listing them. Rename the primary action to "Approve & email…" (opens the dialog), and set Sent only after Send / Mark sent | P2 | S |
| 8 | Header (all) | The global primary button and `n` hotkey create a **quote**; no header path to a new WO | Replace it with a `New ▾` split button (Work order · Quote · Building · Equipment), mirroring GPP Find ▾ +, plus a hotkey (`n w` / `n q`) | P2 | S |
| 9 | WO detail (Modern) | Request / Work performed / Internal instructions start at y≈860; document text, signature, issues and procedures come first. Equipment is only a side card | Order the Overview as: request → work performed → internal instructions → PO / bill / urgency → equipment, then secondary cards collapsed. Add an Equipment tab for parity with Classic | P2 | S |
| 10 | Dispatch | Schedule… defaults to 08:00 today even after hours. The axis ends 18:30 (GPP 6–21h). Short blocks truncate. Backlog cards are about 180 px tall (4 visible). "Drag" wording on touch | Default to the next free slot for the chosen tech. Show 06:00–21:00, scrollable to 23:00. Add a tooltip and a compact block format (`#43021 Cedarp…` → hover card). Add a compact backlog density (about 72 px rows). Use "Tap Schedule…" copy on touch | P2 | M |
| 11 | My jobs (tech) | Lands on Today (+1 tap). Office nav (20+ items, 28 px) shown to techs. "+1 h" chips have identical accessible names across jobs | Land techs on My jobs. Show a 4-item tech bottom bar (My jobs, Map, Time, More). Label the chips `aria-label="Add 1 hour to #43037"`. Expand only the selected job | P2 | S |
| 12 | New work order | No tech assignment or scheduling on create; Building is a plain `<select>` (fine for 8 sites, not 800) | Add a building typeahead with GPP-style wildcards (`*`, tag) and an optional "Assign & schedule" section (tech, start, hours) that writes the Primary Tech role | P2 | M |
| 13 | Contract (Modern) | Start/End dates and Active status are missing (present in Classic). Explicit Save on contracts and buildings while WOs autosave | Add Term (start, end, auto-renew) and Status to the Modern header. Pick one save model app-wide (autosave with "Saved" indicator) | P2 | S |
| 14 | Invoice (Classic) | The card opens on a read-only Main tab; review actions sit on the "Lines & Review" tab. Tax label "GST @ 0.05". Status column clipped at 1440 | Open on Lines & Review when status is Draft or Review Reqd, or show the action bar in the header. Print "GST @ 5%". Let the Status column wrap or show the icon only | P2 | S |
| 15 | Invoices (Modern) | The QuickBooks export block sits above the review queue on every visit | Move it to Exports or collapse it into a "QuickBooks ▾" button by CSV | P3 | S | ✅ R12: QuickBooks Online (n) button opens the export; queue first (`claude/parity-r12`)
| 16 | Reports | No *n* on rates ("100% win rate"); the comparison row spends 120 px on "no prior data". Scroll regions not keyboard-focusable on mobile. No GPP status table or Average Times | Show "100% (1 of 1)". Collapse the comparison row when there is no prior period. Add `tabindex="0"` + label to scroll containers. Add a "My queues" table (assigned to you / total) and an Average Times report | P3 | M | ✅ R12: "x of y decided", My queues, compact comparison, focusable scroll areas (Average times already in Operations) (`claude/parity-r12`)
| 17 | Buildings (Modern) / Equipment | "Merge duplicate" on every building card (8×) and in the equipment header. Tonnage shown as "12.5 t" | Move Merge duplicate into a "⋯" overflow menu. Display tonnage as "12.5 tons (TR)" | P3 | S | ✅ R12: Merge duplicate in a ⋯ menu (Escape closes); tonnage "tons (TR)" (`claude/parity-r12`)
| 18 | Mobile header (all) | The logo link has no accessible name (axe `link-name`, serious, every page at 375 px) | Add `aria-label="Plenum home"` | P3 | S | ✅ R12: logo link labelled "Plenum home" (earlier release) (`claude/parity-r12`)
| 19 | Classic lists | The Quotes page heading shows "(18)" for 4 quotes. Search lists lack GPP's Quoted/Invoiced totals row | Count the filtered result set. Add a totals footer row to the WO and Invoice searches | P3 | S | ✅ R12: Classic headings count the filtered set; WO/quote search totals Quoted and Invoiced; invoice totals since R11 (`claude/parity-r12`)
| 20 | Building (Classic) | No History & Files, Extra Addr, Parent Bldg, Belts Included, or structured civic address | Add a History & Files tab (shared component) and the missing Main fields | P3 | M | ✅ R12: Classic building: Extra Addr, Province, Postal Code, Parent Bldg, Belts Included, History & Files tab (server-validated) (`claude/parity-r12`)
| 21 | Empty states | "No work orders match." and "0 of 15" have no recovery action. Invoices empty chip says "Select an invoice" | Add "Clear filters" to empty lists. Use "No invoices in Changes Reqd." for an empty chip | P3 | S | ✅ R12: "Clear filters" on WO, building, contract, invoice and Classic search empty states; "No invoices in <status>." (`claude/parity-r12`)

---

## 5. Accessibility findings

axe-core (wcag2a, wcag2aa, wcag21a, wcag21aa), run on 12 views × 2 layouts × 2 viewports, plus My jobs as the tech at 375 px.

| Viewport | Result |
|---|---|
| Desktop 1440×900, Modern and Classic, all 12 views | **0 violations** |
| 375×812, every page (both layouts) | `link-name` (serious, 1 node): mobile logo link `a.md:hidden[href="/"]` has no accessible text |
| 375×812, Reports | `scrollable-region-focusable` (serious, 3 nodes): chart and table scroll containers can't be reached by keyboard |
| 375×812, My jobs (tech) | `link-name` as above |

Manual checks (beyond axe):
- **Skip link: none.** The first focusable element in `<main>` is Tab stop #34 on every screen tested (WO detail, WO list, Dispatch, Invoices, Buildings, Equipment, Contract, Reports).
- **Focus visibility:** every Tab stop in the 45-stop walk had a visible outline or ring, except one INPUT in the invoice panel.
- **Hotkeys:** `/` and ⌘K open search, and a WO number + Enter opens the record ✓. `g d`, `g w` and the other `g` + letter shortcuts work, and `?` lists them ✓. There is no new-WO shortcut, and GPP's Ctrl+Alt+I (Make Note) and Ctrl+Alt+N (create new) have no equivalent.
- **Non-drag alternatives:** Dispatch "Schedule…" fully replaces drag-and-drop ✓ (WCAG 2.5.7).
- **Ambiguous names:** on My jobs, "+0.5 h / +1 h / +2 h / +4 h", "On my way", "Complete" and "Add" repeat for every expanded job with no job context (WCAG 2.4.6 / 2.5.3 risk).
- **Target size:**
  - At 375 px, the nav strip, header icons and filter chips are 28–35 px tall. That is below 44 px (AAA) but above the 24 px minimum (2.5.8, WCAG 2.2).
  - Building cards had 58 controls under 24 px at 375 px.
- **Colour and status:** status pills always pair an icon with a label (as `design-research.md` requires) ✓. The tech "Complete" button uses a disabled-looking style while it is actually blocked by a rule; the reason is in text below ✓, but the contrast of the white label on the muted blue is low.
- **Errors:** the save-failure toast is a dismissible chip with only the raw server message. It is not tied to the field, and the field value is reverted (WCAG 3.3.1 / 3.3.3).

---

## 6. Screenshots (`design-shots/`)

All are Plenum demo data, deviceScaleFactor 1, JPEG, under 300 KB.

| File | Shows |
|---|---|
| `01-wo-detail-modern.jpg` | Header Create invoice, secondary cards above the request, equipment only in the side panel |
| `02-wo-detail-classic.jpg` | GPP tab order, mixed header buttons, Detail Info expander |
| `03-wo-list-modern.jpg` | Quick filters, header CTA = New quote, empty economics columns |
| `04-dispatch-schedule.jpg` | Inline Schedule… defaulting to 08:00, truncated blocks, 18:30 axis, tall backlog cards |
| `05-my-jobs-375.jpg` | Tech phone: office nav strip, time chips, pre-ticked safety box, Close my day at 0 h |
| `06-quote-modern.jpg` | Quote workflow stepper; secondary panels before the scope; PO field far below |
| `07-invoice-review.jpg` | Review panel with pre-send checks; QuickBooks block above the queue; truncated line inputs |
| `08-wo-create-invoice-blank.jpg` | Result of header Create invoice: $0.00 "Final" draft 31013 |
| `09-buildings-modern.jpg` | Building cards; names not linked; Merge duplicate on each card |
| `10-buildings-375.jpg` | Buildings at 375 px, page 760 px wide |
| `11-equipment-card.jpg` | Equipment card: one-click WO, "12.5 t", Merge duplicate |
| `12-reports.jpg` | KPI tiles, "no prior data" comparison row, win rate without *n* |

---

## 7. Data touched during the review

Everything else was read-only.

- **Created test work order #43037** (Harbour View Tower, PO HPM-99999, request "DESIGN REVIEW TEST – exhaust fan noisy (test WO, safe to delete)"). I then:
  - scheduled Marco Bellini 17:00–19:00;
  - logged 1.0 h as Marco ("Call Out 1.5", auto-split for Sunday);
  - completed it with a test work-performed note;
  - created invoice **31013**: the $0 blank from the header button, then **cancelled** it;
  - created invoice **31014**: Final, $213, Approved, with the email recorded but not delivered because no provider is configured;
  - **closed** the work order (Close anyway).
- **WO #43018:** one 1.0 h time entry (id 39805) was added to the demo WO by mistake, through the ambiguous "+1 h" button described in 3.4. I removed it within a minute with a PUT of the same record, so the time list is back to its 4 original entries. The WO's version history will show the two saves.
- No reset, no bulk changes, and nothing outside localhost.
