# Open questions for the business before GPP cut-over

These 13 matrix rows can't be closed from code: each needs a decision, a sample, or a look at GPP that only the office, accounting, or a GPP login can give. For each row:
- **Now in Plenum:** what Plenum does today.
- **Question:** the decision or sample we need.
- **Options:** the possible answers.

My default is in **bold**. If nobody objects, it ships that way.

## What to ask Allied for (access and samples)
These rows were never inspected in GPP. Test GPP is read-only for us, and these checks need a write action, a login we don't have, or production data. Asking for these items closes them:

| # | Ask | Closes | Who |
|---|---|---|---|
| 1 | A **GPP customer test login** for one test customer | M-618 | GPP admin |
| 2 | A **GPP Technician test login** | M-700, part of M-727 | GPP admin |
| 3 | **Forward one real email each** GPP sent to a customer: invoice, quote, building report. We need the headers, body, PDF and from-address | M-643 | office |
| 4 | **One sample** of a GPP quote statement and an invoice statement (PDF), and how often they are sent | M-644 | accounting |
| 5 | One example of a **Watch** email and a **Reminder** email from GPP | M-645, M-619 | anyone who gets them |
| 6 | **Export of GPP users:** username, email, security group. Names stay out of the repo; the export is used only at cut-over | M-699 | GPP admin |
| 7 | Do GPP **Doc Templates / Wiki / Mind Map** hold anything we must carry over? Yes/no plus a list | M-675 | office |
| 8 | The cut-over scope: which WOs, notes and invoices to bring across | M-720 | office + accounting |
| 9 | Holdback and lien rule; who may change prices and rates | M-726, M-727 | accounting + owner |

Until these arrive, the draft answers below are the working defaults.

## A. Customer-facing (P1)

### M-618 — Customer portal vs GPP portal
**Now in Plenum:** customers sign in and see:
- requests;
- quotes, which they can approve or decline;
- field reports;
- invoices;
- buildings and equipment;
- upcoming visits, which they can confirm;
- a data download.

We have never seen GPP's customer view.

**Question:** what do customers use in GPP today, and what would they miss?

**Options:**
1. **Give us one GPP customer test login. We compare screen by screen and add only what they actually use.**
2. Go live with the Plenum portal as is. Collect feedback in the first month.
3. Keep the portal off at go-live. Customers keep getting email only.


**Draft answer — option 1 (compare with a GPP test customer), go-live portal on.**
- Ask Ucora/the GPP admin for one *test* customer login on test.allied.ucora.com (never a real customer's), linked to a demo strata. Read-only walkthrough, 30 min, screenshots of each screen.
- Rule for go-live: Plenum's portal is switched **on** for customers who already use GPP's; for everyone else it stays off until the office sends them an invite (Admin › Logins › "Invite customer").
- Must-match list if GPP has them: invoice PDF download, quote approve/decline, service history per building, equipment list. Anything else GPP shows goes to the backlog, not a go-live blocker.
- Owner: Office manager (gets the login) + dev (comparison). Effort after comparison: S–M.

### M-643 — What customers receive by email
**Now in Plenum:**
- Quote, invoice, field / maintenance report, statement and building report go out with the PDF attached.
- Mail is sent from the company address with Reply-To set.
- Subject and body come from templates.

**Question:** must the emails match GPP's? That covers the from address, subject format and PDF file name, which accounting may filter on.

**Options:**
1. **Send us one real GPP email of each kind (forwarded, customer details removed). We match subject, file name and sender.**
2. Use Plenum's format and tell key customers in advance.


**Draft answer — option 1 (match GPP's format).**
- Office forwards one real sent email of each kind: Quote, Invoice, Field report, Statement, Building report. Customer name / address blacked out before forwarding.
- Plenum will match: **From** = `service@<company domain>` with display name of the company (Reply-To = the sender's own address); **Subject** = `Invoice #<no> – <site> (WO #<wo>)` style kept unless GPP's differs; **PDF file name** = `Invoice <no>.pdf` (accounting rules in mail clients often key on this).
- Sending domain: SPF/DKIM set up for the company domain before go-live (IT task), otherwise mail lands in spam.
- Owner: Office manager (samples), IT (DNS), dev (templates). Effort: S.

### M-699 — Staff logins at cut-over
**Now in Plenum:**
- Admin › Logins creates users with access groups that mirror GPP's groups.
- Passwords are never migrated.

**Question:** who gets a login, in which group?

**Options:**
1. **Export from GPP the username, email and group(s) for active staff only. We create the logins and everyone sets a password from an invite email.**
2. The office creates the logins by hand in Plenum (fine for under about 20 people).


**Draft answer — option 1 (export from GPP, invite emails).**
- GPP admin exports: username, email, GPP group(s), active yes/no. Active staff only.
- Group mapping: Technician → Technician; Dispatcher → Dispatch; Service Coordinator → Coordinator; Accounting → Coordinator + invoices.credit; Management → Manager; Owner → CEO. Anything unmapped → Dispatch (least office access) and flagged for review.
- Every login gets an invite email (link valid 7 days) to set their own password; 2-step sign-in required for Manager/CEO roles.
- Leavers in GPP are **not** created. Shared logins (e.g. "office") are split into personal ones.
- Owner: GPP admin (export), Office manager (review list). Effort: S (import script exists).

## B. How people work (P2)

### M-619 — "Request confirmation" of a visit
**Now in Plenum:**
- The office can ask the customer to confirm a scheduled visit.
- The customer confirms or asks for another time in the portal, or by the link in the email.
- Dispatch sees "Customer confirmed".

**Question:** does GPP email the customer automatically when a visit is scheduled, or only when someone clicks?

**Options:**
1. **Only on click, as now.**
2. Automatically for every scheduled visit with a customer email.
3. Automatically, for maintenance (PM) visits only.


**Draft answer — option 3 (automatic for maintenance visits only), others on click.**
- PM visits are planned weeks ahead and often need building access → the customer contact on the contract gets a "please confirm" email automatically **5 business days** before the visit.
- Service calls are same/next-day → no automatic email; the office can still click "Request confirmation".
- No reply after 2 business days → dispatch sees "Unconfirmed" on the board (no further emails to the customer).
- Effort: S (rule in automatic emails).

### M-645 — Note emails: "Email TO staff", Reminder, Watch
**Now in Plenum:**
- A note can email staff.
- "Watch" notifies watchers of changes.
- Pending notes act as reminders.

**Question:** how often should watch and reminder emails go out?

**Options:**
1. **Watch: one email per change. Reminders: a daily digest at 7:00.**
2. Both as a daily digest.
3. Both immediately.


**Draft answer — option 1.**
- **Watch:** one email per change, but grouped: changes on the same record within 15 minutes go out as one email. Your own changes never email you.
- **Reminders / pending notes:** a daily digest at **7:00** (Mon–Fri) listing what is due today and overdue; nothing on weekends.
- **"Email TO staff" on a note:** sent immediately (it's a direct message).
- Everyone can switch watch emails off in My settings. Effort: S.

### M-700 — What a technician may see and do
**Now in Plenum:**
- Technicians see their own jobs and sites.
- They do not see prices, rates or margins.
- They can't approve or send invoices.
- A "full access" option exists for lead techs.

**Question:** in GPP, can techs see:
- prices on materials?
- other techs' jobs?
- customer contact details?

**Options:**
1. **Keep Plenum's default (own jobs, no prices). Lead techs get full access.**
2. Let every tech see all jobs, but not prices.
3. Have someone with a Technician login walk through GPP with us for 20 minutes, then decide.


**Draft answer — option 1 (Plenum default), plus phone numbers.**
- Techs see: their own assigned work orders and quotes, the building, its equipment and full history, site contacts' **names and phone numbers** (needed to get access), customer requests and notes marked internal.
- Techs do **not** see: prices, rates, margins, invoices, other techs' jobs (except via the team leader's crew view), customer emails/billing addresses.
- Techs can: log time and materials (no prices), fill unit tasks and readings, write work performed/recommended, take photos and signatures, create a quote request (office prices it).
- **Lead techs** (named list): Full access to all jobs + can send quotes (already "Can send quotes" in Admin › Staff).
- 20-minute walkthrough in GPP with a Technician login still recommended to catch anything missed. Effort: none / S.

### M-727 — Who can change prices, rates, markups and status
**Now in Plenum:** separate permissions for:
- invoice edit, approve, credit;
- the price book;
- settings;
- office records.

Missing: a permission to override a material's sell price on a work order.

**Question:** should overriding a material price be limited?

**Options:**
1. **Office staff can override. Technicians can't. Every override is logged in the history.**
2. Managers only.
3. Anyone with office access, no log.


**Draft answer — option 1 (office yes, techs no, always logged).**
- Override of a material sell price on a work order: Dispatch, Coordinator, Manager, CEO. Not technicians.
- Every override writes a history line: old price → new price, who, when; overrides more than **25 % below** the calculated price also show on the invoice review queue as "Price overridden".
- Price book, rates, markups, settings: Manager/CEO only (as now). Invoice approve: Manager/CEO; credit notes: Coordinator and up (as now). Effort: S.

## C. Accounting

### M-644 — Statements and bulk status changes
**Now in Plenum:**
- Account statement (by business unit) and quote statement are both available as PDF and by email.
- Missing: bulk "set quotes to Sent / Approved" and "set invoices to Sent / Paid".

**Question:** does accounting bulk-update statuses in GPP, for example after a QuickBooks sync?

**Options:**
1. **Add a bulk "Mark sent" / "Mark paid" for selected invoices on the Invoices page (office managers only).**
2. Not needed. The QuickBooks export marks invoices as exported, and payment status stays in QuickBooks.


**Draft answer — option 1 (bulk "Mark sent / Mark paid"), managers only.**
- On Invoices (Classic and Modern): select rows → "Mark sent" or "Mark paid" with a date; Manager/CEO only; each invoice gets a history line.
- On Quotes (contract card): select → "Mark sent" / "Mark approved", same rule — GPP has it (M-433), it's cheap.
- QuickBooks stays the master for payments: when payments are synced later, "Mark paid" is still useful for cheques recorded outside QB.
- Effort: S.

### M-726 — Closing out a progress-billed job
**Now in Plenum:** the final invoice deducts previous progress billing and releases the holdback.

**Question:**
- When is the holdback released: on the final invoice, or 55 days after substantial completion (the BC Builders Lien Act period)?
- Is it invoiced separately?

**Options:**
1. **A separate "Holdback release" invoice, created as a reminder 55 days after the final invoice.**
2. Release the holdback on the final invoice, as now.
3. Holdback is handled manually in QuickBooks; Plenum only reports it.


**Draft answer — option 1 (separate holdback release invoice, reminder at day 55).**
- Progress invoices hold back **10 %** (BC Builders Lien Act).
- The final invoice deducts previous billing and **keeps** the holdback.
- 55 days after the final invoice (lien period for substantial completion), the office gets a task "Release holdback for WO #…"; one click creates a separate "Holdback release" invoice for the held amount.
- If a lien is filed, the task is snoozed by the office. Accounting to confirm 10 % and the 55-day count from the final invoice date (vs. certificate of completion). Effort: S–M.

### M-660 — Time types and payroll codes
**Now in Plenum:**
- Five types: Regular, OT 1.5, OT 2.0, Call Out 1.5, Call Out 2.0.
- Call-out is applied automatically.
- The payroll export uses an earning code for each type, which can be set in Settings.

GPP has seven types. The two Plenum lacks:
- "OT 1.5 Accounting Use only";
- explicit first-8 / over-8 call-out variants.

**Question:** does payroll need those two as separate codes?

**Options:**
1. **Send us the payroll earning-code list. We add the missing types with their codes.**
2. The five types are enough. Accounting maps the codes in the payroll system.


**Draft answer — option 1 (add the two missing types with codes from payroll).**
- Add types: **"OT 1.5 (accounting only)"** — not billed to the customer, paid at 1.5; and split call-out into **"Call Out – first 8 h (1.5)"** / **"Call Out – over 8 h (2.0)"** applied automatically as now.
- Default earning codes (to be replaced by payroll's list): REG, OT15, OT20, CO15, CO20, OT15A.
- Accounting sends the earning-code list from the payroll provider; codes are editable in Settings › Payroll without a release.
- Effort: S.

### M-091 — Work-order report options
**Now in Plenum:**
- Revenue / gross profit by type, customer and tech.
- KPI history.
- Sales by rep.

Missing:
- pull-through (quotes that became work orders);
- total WIP;
- estimated vs actual time;
- average time between milestones.

**Question:** which of these does management actually look at monthly?

**Options:**
1. **Add pull-through and total WIP now; the others on request.**
2. Add all four.
3. None. The existing reports and Excel export are enough.


**Draft answer — option 1 (pull-through and total WIP now).**
- **Pull-through:** quotes sent in the period → % approved and turned into work orders, and $ value; by sales rep and by business unit.
- **Total WIP:** open work orders with labour/material logged but not invoiced — count and $ at sell price, by business unit; links to the list.
- Est. vs actual time and average milestone times: added later if management asks (data is already captured).
- Shown on Reports and in the monthly KPI email to management. Effort: S–M.

## D. Data to migrate

### M-675 — Document templates, wiki, mind map
**Now in Plenum:** document templates (intro and closing text on quotes, invoices and reports) and a knowledge base.

**Question:** do GPP's doc templates or wiki hold content we must carry over?

**Options:**
1. **Export them from GPP (copy and paste is fine). We load what's still current.**
2. Start fresh in Plenum.


**Draft answer — option 1 (export, load what's current).**
- Office exports GPP document templates (quote / invoice / report wording) and wiki pages as copy-paste into one document.
- Load into Plenum: templates → Settings › Document templates; wiki → Knowledge base (tagged "from GPP").
- Rule: anything not used in the last 12 months is left behind. Mind map: not migrated. Effort: S (manual load).

### M-720 — History and open invoices of migrated work orders
**Now in Plenum:** the import loads:
- organizations, people, buildings, equipment, contracts;
- work orders.

It does not load notes/history or invoices.

**Question:** what history comes over?

**Options:**
1. **Open work orders with their notes, plus unpaid invoices. Closed work orders stay read-only in GPP for lookups.**
2. Everything from the last 2 years.
3. Open work orders only. Unpaid invoices stay in QuickBooks.


**Draft answer — option 1 (open work orders with notes + unpaid invoices).**
- Migrate: all organizations, people, buildings, equipment, contracts, maintenance profiles; **open** work orders and quotes **with their notes/history**; **unpaid invoices** (status, amounts, dates) so statements and reminders work from day one.
- Closed work orders: stay in GPP read-only for 12 months; equipment carries "last serviced" date so PM history isn't lost.
- Cut-over: data frozen in GPP on a Friday after close; import over the weekend; Monday start in Plenum; GPP read-only from then.
- Needs: extend the importer with notes/history and invoices. Effort: M.

---
Draft answers below each question are my proposal — edit them in place (or reply by email); anything left unchanged ships as written.

Answers can go straight into this file or come back by email. Each answer maps to one task of size S or M, apart from M-618 and M-643: those depend on what the GPP comparison turns up.
