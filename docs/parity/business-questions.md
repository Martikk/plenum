# Open questions for the business before GPP cut-over

These 13 matrix rows can't be closed from code: each needs a decision, a sample, or a look at GPP that only the office, accounting, or a GPP login can give. For each row:
- **Now in Plenum:** what Plenum does today.
- **Question:** the decision or sample we need.
- **Options:** the possible answers.

My default is in **bold**. If nobody objects, it ships that way.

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

### M-643 — What customers receive by email
**Now in Plenum:**
- Quote, invoice, field / maintenance report, statement and building report go out with the PDF attached.
- Mail is sent from the company address with Reply-To set.
- Subject and body come from templates.

**Question:** must the emails match GPP's? That covers the from address, subject format and PDF file name, which accounting may filter on.

**Options:**
1. **Send us one real GPP email of each kind (forwarded, customer details removed). We match subject, file name and sender.**
2. Use Plenum's format and tell key customers in advance.

### M-699 — Staff logins at cut-over
**Now in Plenum:**
- Admin › Logins creates users with access groups that mirror GPP's groups.
- Passwords are never migrated.

**Question:** who gets a login, in which group?

**Options:**
1. **Export from GPP the username, email and group(s) for active staff only. We create the logins and everyone sets a password from an invite email.**
2. The office creates the logins by hand in Plenum (fine for under about 20 people).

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

## C. Accounting

### M-644 — Statements and bulk status changes
**Now in Plenum:**
- Account statement (by business unit) and quote statement are both available as PDF and by email.
- Missing: bulk "set quotes to Sent / Approved" and "set invoices to Sent / Paid".

**Question:** does accounting bulk-update statuses in GPP, for example after a QuickBooks sync?

**Options:**
1. **Add a bulk "Mark sent" / "Mark paid" for selected invoices on the Invoices page (office managers only).**
2. Not needed. The QuickBooks export marks invoices as exported, and payment status stays in QuickBooks.

### M-726 — Closing out a progress-billed job
**Now in Plenum:** the final invoice deducts previous progress billing and releases the holdback.

**Question:**
- When is the holdback released: on the final invoice, or 55 days after substantial completion (the BC Builders Lien Act period)?
- Is it invoiced separately?

**Options:**
1. **A separate "Holdback release" invoice, created as a reminder 55 days after the final invoice.**
2. Release the holdback on the final invoice, as now.
3. Holdback is handled manually in QuickBooks; Plenum only reports it.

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

## D. Data to migrate

### M-675 — Document templates, wiki, mind map
**Now in Plenum:** document templates (intro and closing text on quotes, invoices and reports) and a knowledge base.

**Question:** do GPP's doc templates or wiki hold content we must carry over?

**Options:**
1. **Export them from GPP (copy and paste is fine). We load what's still current.**
2. Start fresh in Plenum.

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

---
Answers can go straight into this file or come back by email. Each answer maps to one task of size S or M, apart from M-618 and M-643: those depend on what the GPP comparison turns up.
