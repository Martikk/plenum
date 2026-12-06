# Plenum inventory — Invoicing & billing, Purchasing & price book, Reports & KPIs, Projects & issues, Import / export

Read-only code inventory for parity comparison against GamePlanPro. Source: `/home/user/plenum` (frontend) and `/home/user/plenum-api` (API). Labels are as written in UI code. "Classic" = the GamePlanPro-style layout toggled by `LayoutSwitch` (`useLayout`); generic Classic search/card behaviour (filters, Search/Clear, 200-row paging, "Show 200 more", CSV of visible columns, row click) is described in `plenum-inventory-customers-equipment-contracts.md` › Conventions and is only referenced here.

Abbreviations: `inv` = src/app/invoices/page.tsx · `print` = src/app/print/page.tsx · `pur` = src/app/purchasing/page.tsx · `pb` = src/app/pricebook/page.tsx · `rep` = src/app/reports/page.tsx · `prj` = src/app/projects/page.tsx · `iss` = src/app/issues/page.tsx · `imp` = src/app/import/page.tsx · `exp` = src/app/exports/page.tsx · `server.ts` / `rules.ts` = plenum-api/src.

## Cross-cutting

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| All | Sync of invoice edits | rule | Invoice store changes pushed as PUT per invoice (version-checked) | src/lib/api.ts; PUT `/api/invoices/:id` |
| All | Sync of material (purchasing) edits | rule | Material line changes are WO edits → PUT work order | src/lib/store.ts `updateMaterials`; PUT `/api/work-orders/:id` |
| All | Sync of projects / issues | rule | PUT `/api/simple/projects/:id`, `/api/simple/issues/:id`; removal → DELETE same | src/lib/api.ts; server.ts `PUT/DELETE /api/simple/:kind/:id` |
| All | Sync of price book | rule | PUT `/api/price/:id`; removal → DELETE `/api/price/:id` | src/lib/api.ts; server.ts |
| All | Nav visibility | permission | Purchasing and Exports nav items require `office.records`; Invoices, Projects, Issues, Price book, Reports have no nav perm | src/components/shell.tsx `NAV` |
| All | Nav badge › Invoices | rule | Count of invoices in "Review Reqd" | src/components/shell.tsx `useCounts` |
| All | Nav badge › Purchasing | rule | Count of material lines "to order" or ETA late | src/components/shell.tsx `useCounts` |
| All | CSV helper | output | RFC 4180, UTF-8 BOM, CRLF; quotes values with `",\n\r`; filename gets `-YYYY-MM-DD` unless `dated=false` | src/lib/csv.ts `toCSV`/`downloadCSV` |
| All | Closed accounting period | rule | `booksClosedThrough` setting: invoices dated ≤ lock can't be created/changed, except Sent→Paid with no other change; msg "Books are closed through {lock}: invoices dated on or before it can't change (record payment only, or issue a credit note dated later)" | src/lib/logic.ts `lockedInvoiceChange`; server.ts PUT `/api/invoices/:id` |
| All | Lock mark | output | Lock icon next to invoice date when in closed period | src/components/period-lock.tsx `LockMark` |
| All | Settings › Closed accounting period › Close books | action | Date "Close through" (max today); confirm "Close the books through {d}? …"; Reopen with confirm; `settings.edit` | src/components/period-lock.tsx; PUT `/api/settings` |
| All | GST / margin threshold | rule | GST default 0.05, PST 0.07, margin threshold 0.20; overridden from Settings | src/lib/logic.ts `DEFAULT_SETTINGS`, `applySettings` |

## Invoices — modern list (/invoices)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Invoicing | Invoices › screen access | permission | No screen-level perm check; actions gated individually | inv |
| Invoicing | Invoices › header | output | Title "Invoices", sub "Every invoice is reviewed by the Coordination Manager before it is emailed to the customer; contentious ones go to the CEO." | inv |
| Invoicing | Invoices › Layout switch | action | Modern/Classic toggle (floats right) | inv `Switcher` |
| Invoicing | Invoices › filter chips | filter | "Review queue", Draft, Review Reqd, Changes Reqd, Approved, Sent, Paid, "All"; each with count; default Review queue | inv `FILTERS` |
| Invoicing | Invoices › Review queue | rule | = status Draft, Review Reqd, Changes Reqd, PO Requested | inv `inQueue` |
| Invoicing | Invoices › no chip for PO Requested / Cancelled | rule | Only reachable via Review queue / All | inv |
| Invoicing | Invoices › `?open=ID` | rule | Opens that invoice and switches filter to All | inv |
| Invoicing | Invoices › list sort | rule | Invoice id descending; no user sort | inv |
| Invoicing | Invoices › list paging | rule | None (all rows) | inv |
| Invoicing | Invoices › list row › id | column | Invoice number | inv |
| Invoicing | Invoices › list row › status badge | column | InvoiceStatusBadge | inv |
| Invoicing | Invoices › list row › "progress" tag | column | Shown if progress invoice | inv |
| Invoicing | Invoices › list row › "credit" tag | column | Shown if credit note | inv |
| Invoicing | Invoices › list row › building · WO | column | "{building} · WO {woId}" | inv |
| Invoicing | Invoices › list row › subtotal | column | Sum of lines before GST | inv; logic `invoiceSubtotal` |
| Invoicing | Invoices › list row › date + lock | column | Invoice date with LockMark | inv |
| Invoicing | Invoices › empty | output | "Nothing here." / "Select an invoice." | inv |
| Invoicing | Invoices › CSV | output | File `invoices-DATE`; cols Invoice, Status, Date, WO, Building, Organization, PO, Progress, Subtotal, GST, Total; rows = current filter | inv |
| Invoicing | Invoices › "Lines with GL codes (sent & paid)" | output | File `invoice-lines-gl`; cols Invoice, Date, Status, Customer account, Customer, Line kind, GL account, Description, Amount, GST; Sent+Paid invoices only, all (ignores filter); GL from settings.glCodes per line kind | inv |
| Invoicing | Invoices › QuickBooks Online panel | permission | Rendered only with `invoices.approve` | src/components/qbo.tsx `QboExport` |
| Invoicing | QBO panel › From / To | filter | Date inputs on invoice date (optional) | qbo.tsx |
| Invoicing | QBO panel › scope | rule | Status Approved/Sent/Paid, not credit notes ("Credit notes are not included.") | qbo.tsx |
| Invoicing | QBO panel › Customers | output | `qbo-customers`; Name, Company, Email, Phone, Billing Address, Account No; orgs of in-scope invoices; disabled if none | qbo.tsx |
| Invoicing | QBO panel › Invoices ({n}) | output | `qbo-invoices[-from][-to]`; *InvoiceNo, *Customer, *InvoiceDate, *DueDate, Terms, Location, Memo, Item(Product/Service), ItemDescription, ItemQuantity, ItemRate, *ItemAmount, *ItemTaxCode, ItemTaxAmount, Service Date; one row per line; due = date + termsDays (30); Memo "WO #id · PO x"; item name from settings.qbo.items or line kind | qbo.tsx |
| Invoicing | QBO date format | rule | dd/MM/yyyy (default), MM/dd/yyyy or yyyy-MM-dd per settings | qbo.tsx `fmtQboDate` |
| Invoicing | Settings › QuickBooks Online export | field | Date format in QuickBooks; Tax code for GST lines (required); Payment terms (days); Product/Service per invoice line type (10 kinds); Bill terms (days); Tax code (GST + PST) default "GST/PST BC"; Tax code (PST-exempt lines) default "GST"; Expense account per material type (blank = "Job Materials"); Save; `settings.edit` | qbo.tsx `QboSettings`; PUT `/api/settings` |

## Invoices — review panel (modern; also Classic "Lines & Review" tab)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Invoicing | Review › header | output | "Invoice"/"Credit note" + id + status badge; "against {creditFor}" link for credits; WO link, building, org | inv `Review` |
| Invoicing | Review › total | output | Total incl. GST; "{sub} + GST {gst}" | inv |
| Invoicing | Review › PDF | action | Link to `/print?doc=invoice&id=` | inv |
| Invoicing | Review › Work performed (goes to customer) | field | Read-only from WO; "Not filled in by tech" if empty | inv |
| Invoicing | Review › lines editable | rule | Editable only when status Draft, Review Reqd or Changes Reqd | inv `editable` |
| Invoicing | Review › Line (kind) | field | Select: Labour, Parts, Per Agreement, Retainer, Truck Charge, Work Noted Above, Progress, Holdback, Less previous billing, Holdback release | inv; types.ts `InvoiceLine` |
| Invoicing | Review › Description | field | Text, no validation | inv |
| Invoicing | Review › Amount | field | Number, no client validation (negatives allowed) | inv |
| Invoicing | Review › remove line | action | Trash icon, no confirm | inv |
| Invoicing | Review › "Line" | action | Adds {Labour, "", 0} | inv |
| Invoicing | Review › line edit permission | permission | Client: none; server requires `invoices.edit` | rules.ts `checkInvoice` |
| Invoicing | Review › stats | output | Hours worked, Labour cost, Materials +PST, Quoted sell | inv; logic `economics` |
| Invoicing | Review › Pre-send checks (invoice) | rule | PO present if contract poRequired; Work performed written; all material costs entered; non-zero amount; GP on this invoice ≥ threshold | inv `checks` |
| Invoicing | Review › Pre-send checks (credit) | rule | Credit total ≤ 0; linked to an invoice | inv |
| Invoicing | Review › checks enforcement | rule | Advisory only; failing count shown on approve button | inv |
| Invoicing | Review › Margin on this invoice | output | MarginMeter of (sub − actual cost incl PST)/sub | inv |
| Invoicing | Review › review note | output | "Note: {reviewNote}" banner | inv |
| Invoicing | Review › Submit for review | action | Draft → Review Reqd; no confirm | inv; PUT `/api/invoices/:id` |
| Invoicing | Review › "Note for tech / CEO (optional)" | field | Textarea, used as reviewNote by next action | inv |
| Invoicing | Review › Approve & email customer | action | Review Reqd/Changes Reqd → **Sent** (skips Approved), note saved; label adds "({n} checks failing)"; no email sent by this button (email is from WO › EmailButton) | inv; PUT `/api/invoices/:id` |
| Invoicing | Review › Approve permission | permission | `invoices.approve`; else text "Only the Coordination Manager or CEO can approve and send." | inv; rules.ts |
| Invoicing | Review › Changes | action | → Changes Reqd, note or "Changes requested" | inv |
| Invoicing | Review › Ask CEO | action | → Review Reqd, note "Escalated to CEO[: note]" | inv |
| Invoicing | Review › Request PO from customer | action | Shown if contract poRequired and WO has no PO; → PO Requested, note "PO requested from customer" | inv |
| Invoicing | Review › PO received → back to review | action | PO Requested → Review Reqd | inv |
| Invoicing | Review › Mark paid / Mark applied | action | Sent → Paid ("Mark applied" for credits); needs `invoices.approve` server-side; allowed in closed period | inv; rules.ts; logic `lockedInvoiceChange` |
| Invoicing | Review › Raise credit note | action | Shown for non-credit Sent/Paid with `invoices.credit`; creates Draft credit (all lines negated, "Credit: " prefix, today), WO history "Credit note {id} drafted against invoice {x}", navigates to it | inv; store `createCredit` |
| Invoicing | Review › linked credits | output | "Credit note {id} · {status}" list | inv |
| Invoicing | Status flow | rule | Draft → Review Reqd → (Changes Reqd ⇄ Review Reqd) / PO Requested → Review Reqd → Sent → Paid; Approved and Cancelled exist in type but no UI button sets them | types.ts `InvoiceStatus`; inv |
| Invoicing | Server › edit right | permission | Any invoice create/edit requires `invoices.edit` | rules.ts `checkInvoice` |
| Invoicing | Server › final statuses | permission | Change to Approved/Sent/Paid/Cancelled requires `invoices.approve` | rules.ts |
| Invoicing | Server › credit rules | rule | Credit total must be ≤ 0; creating one requires `invoices.credit` | rules.ts |
| Invoicing | Server › sent lines frozen | rule | Lines of Sent/Paid invoice can't change: "issue a credit instead" | rules.ts |

## Invoices — Classic layout

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Invoicing | Classic search › Invoice ID | filter | Text | inv `ClassicInvoiceSearch` |
| Invoicing | Classic search › Invoice/Credit | filter | Select Invoice / Credit | inv |
| Invoicing | Classic search › Business Unit | filter | Select (contract business unit) | inv |
| Invoicing | Classic search › Contract Type | filter | Select Service / Maintenance / Installation | inv |
| Invoicing | Classic search › Client | filter | Text (org name) | inv |
| Invoicing | Classic search › WO ID | filter | Text | inv |
| Invoicing | Classic search › PO # | filter | Text | inv |
| Invoicing | Classic search › Status | filter | Select Draft, Review Reqd, Changes Reqd, PO Requested, Approved, Sent, Paid, Cancelled | inv |
| Invoicing | Classic search › QBO panel | output | QboExport shown below filters (same perm) | inv |
| Invoicing | Classic search › columns | column | Invoice #, Business Unit, Client, Accnt Code, Contract Type, WO, Building/Location, PO #, Date, Sub Amount, GST, Incl GST, Status | inv |
| Invoicing | Classic search › sort / paging / CSV | rule | id desc; 200/page + "Show 200 more"; CSV `plenum-invoices` | inv; classic.tsx |
| Invoicing | Classic card › title | output | "{Invoice/Credit} ● {org} - {id}", sub "[address city building]"; badges status, "progress billing", lock | inv `ClassicInvoiceCard` |
| Invoicing | Classic card › PDF | action | Link to print | inv |
| Invoicing | Classic card › Main tab | field | Read-only: Invoice/Credit, Status, Work Order (link), Contract (link), Customer (link), Customer Acct Code, Business Unit, Caller, PO #, Invoice Date, Customer Request, Buildings, Sub Amount, GST @ {rate}, Amount Due | inv |
| Invoicing | Classic card › Lines & Review tab | rule | Same Review panel as modern, with line count | inv |
| Invoicing | Classic card › not found | output | "Invoice not found." + link | inv |

## Billing on work order (Invoices tab of WO view)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Billing | WO › Create invoice | action | Shown when not quote, not closed, `invoices.edit`; Draft with line {Work Noted Above, "Per work performed", 0}; WO history "Invoice {id} created" | src/app/work-orders/view/page.tsx; store `createInvoice` |
| Billing | WO Billing › Contract value | output | estimate: max(quoted, T&M) or firm price | work-orders/view `Billing`; logic `billing` |
| Billing | WO Billing › Billed to date / Remaining / Holdback held | output | Gross billed, % and progress count; remaining; outstanding holdback, released | work-orders/view |
| Billing | WO Billing › Progress % | field | Number 1–100, default 25 | work-orders/view |
| Billing | WO Billing › Holdback % | field | Number 0–20; default 10 for Installation else 0 | work-orders/view |
| Billing | WO Billing › Progress invoice ({amt}) | action | Disabled if remaining ≤ 0 or pct ≤ 0; Draft progress invoice: line Progress "Progress billing #n: p% of value" (capped at remaining) + Holdback negative line; opens invoice | store `createProgressInvoice` |
| Billing | WO Billing › Final invoice | action | Lines: Work Noted Above "Total contract value", Less previous billing (−gross), Holdback release (+outstanding holdback) | store `createFinalInvoice` |
| Billing | WO Billing › Blank invoice | action | Same as Create invoice, opens it | store `createInvoice` |
| Billing | WO Billing › permission | permission | Shown when persona ≠ tech and WO kind; no perm name on client (server needs `invoices.edit`) | work-orders/view; rules.ts |
| Billing | WO Billing › invoice list | column | Invoice, Date, Type (Progress billing/Final), Subtotal, Status; row opens invoice | work-orders/view |
| Billing | WO Billing › lien note | output | "BC Builders Lien Act: 10% holdback is typical…" for Installation | work-orders/view |
| Billing | PM invoice-only automation | rule | Generating PM WOs from invoice-only profiles auto-creates Draft invoice, line Per Agreement "{profile} ({ym})" at profile price | store (generate profiles) |
| Billing | Invoice-only WO | rule | Server rejects added time/materials on invoiceOnly WO | rules.ts `checkWorkOrder` |
| Billing | Close / reopen WO | permission | Requires `invoices.approve` | rules.ts |
| Billing | Email invoice | action | EmailButton on WO: kind invoice, picks non-draft/non-cancelled invoice, default to "Invoice Contact"; 1–10 recipients; daily limit; `office.records` | src/components/email.tsx; POST `/api/mail/send` |

## Print outputs (/print)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Print | Print › access | permission | No perm check on page | print |
| Print | Print › Back / Print / Save as PDF | action | history.back(); window.print(); forced light theme | print |
| Print | Print › header | output | Logo, company name, address · phone · email; doc title; "#no · date" | print `Header` |
| Print | Print › Parties | output | Customer (name, "Account {code}"); Site (name, address, city, "PO x") | print `Parties` |
| Print | Print › Totals | output | Subtotal; "GST {rate}%"; "Total CAD" | print `Totals` |
| Print | Invoice › title | output | "Invoice" / "Progress invoice" / "Credit note"; "Issued against invoice #x" for credits | print |
| Print | Invoice › detail toggle | action | Link "Include/Hide labour & material detail" (`&detail=1/0`); default from contract `invoiceDetail`; hidden for invoiceOnly WO; "Detail is on for this contract." | print |
| Print | Invoice › body | output | Template intro; Work order "#id {typeCode}"; Work performed; lines table Item / Description / Amount; totals | print; doc-templates |
| Print | Invoice › Detail · labour | output | Date, Technician, Type, Hours, Rate, Amount | print |
| Print | Invoice › Detail · materials | output | Item, Type, Qty, Amount (sell); note "Detail is for reference…" | print |
| Print | Invoice › footer | output | Template Terms + closing; paymentTerms, GST no., footer | print |
| Print | Statement (`doc=statement&org=`) | output | Account (org + child orgs); rows = Sent invoices; Date, Invoice ("Credit " prefix), Site · work order, PO, Days, Amount incl. GST; "No outstanding invoices. Thank you." | print; opened from Orgs › Statement |
| Print | Statement › aging | output | Current (0–30), 31–60, 61–90, Over 90, Balance due; "Please remit within 30 days…" | print |
| Print | Quote (`doc=quote`) | output | Title Quote, date quoteSentAt/createdAt; intro; Your request; Work recommended; Scope of work; Equipment; lines "Labour — h" + quoted materials (sell); subtotal = quotedSellOverride or sum; estimate/firm text; "Valid 30 days…" if no terms; Exclusions, Terms, closing; "Accepted by (name, signature)" / Date | print |
| Print | Field report (default doc) | output | No prices; Request; Work performed; Technicians; Equipment serviced; Time on site; Materials used; closing; customer signature image + name/date; Technician line | print |

## Purchasing (/purchasing)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Purchasing | Purchasing › access | permission | `office.records`; else "Purchasing is for the office." | pur |
| Purchasing | Purchasing › header | output | Title "Purchasing" + explanation | pur |
| Purchasing | Purchasing › scope | rule | Material lines of WOs (kind WO) only | pur |
| Purchasing | Tab › To order | filter | Stage to-order (Tech to Order / Office to Order) | pur `TABS`; logic `materialStage` |
| Purchasing | Tab › On order | filter | Stage ordered; extra "{n} late" pill (ETA < today) | pur; logic `etaLate` |
| Purchasing | Tab › For pickup | filter | Status Tech to Pickup or Office Received | pur |
| Purchasing | Tab › Needs supplier invoice | filter | needsBill (received, not truck/stock, not card) and not reconciled | pur; logic `needsBill` |
| Purchasing | Tab › Ready for QuickBooks | filter | Reconciled, has supplier inv., not exported, not paid by card | pur |
| Purchasing | Tab › Exported | filter | billExportedAt set | pur |
| Purchasing | Tabs › counts | output | Count per tab; switching tab clears selection | pur |
| Purchasing | Grid › sort | rule | On order: ETA asc (no ETA last); others: WO id desc | pur |
| Purchasing | Grid › paging | rule | None | pur |
| Purchasing | Grid › Select all / row checkbox | action | Multi-select for bulk actions | pur |
| Purchasing | Grid › WO | column | Link to WO | pur |
| Purchasing | Grid › Site | column | Building name | pur |
| Purchasing | Grid › Material | column | Item; sub: type · "order {ref}" | pur |
| Purchasing | Grid › Qty | column | | pur |
| Purchasing | Grid › Status | column | Material status or Received/— | pur |
| Purchasing | Grid › Supplier | column | vendor | pur |
| Purchasing | Grid › ETA | column | To order / On order tabs; red + icon when late | pur |
| Purchasing | Grid › Supplier inv. | column | Invoice / QB / Exported tabs; # + date | pur |
| Purchasing | Grid › Unit cost | column | "missing" (warn) if null | pur |
| Purchasing | Grid › Ext. | column | unit cost × qty | pur |
| Purchasing | Grid › Tech | column | Person initials | pur |
| Purchasing | Bulk (To order) › Supplier | field | Text, placeholder "e.g. Emco Burnaby", optional | pur |
| Purchasing | Bulk (To order) › Order / PO # | field | Text, optional | pur |
| Purchasing | Bulk (To order) › ETA | field | Date, optional | pur |
| Purchasing | Bulk (To order) › Mark ordered | action | Status Ordered-Tech (if Tech to Order) else Ordered-Office; sets vendor/orderRef/eta if filled; stamps orderedAt first time; msg "Marked as ordered." | pur; logic `withStatus`; PUT `/api/work-orders/:id` |
| Purchasing | Bulk (On order) › New ETA + Set ETA | action | Disabled without date; "ETA updated." | pur |
| Purchasing | Bulk (On order) › Received at office | action | → Office Received (stamps received); "Received at the office — techs see them under For pickup." | pur |
| Purchasing | Bulk (On order) › Delivered to tech / site | action | → Tech Received | pur |
| Purchasing | Bulk (For pickup) › Picked up | action | → Tech Received | pur |
| Purchasing | Bulk (Needs supplier invoice) › Supplier invoice # | field | Text, required for Reconcile | pur |
| Purchasing | Bulk (Needs supplier invoice) › Invoice date | field | Date, default today | pur |
| Purchasing | Bulk › Reconcile | action | Disabled if no inv # or any selected line lacks unit cost ("Enter the cost on those lines first"); sets vendorInvoice, date, reconciledAt, reconciledBy | pur; store `updateMaterials` |
| Purchasing | Bulk › missing-cost warning | rule | "{n} lines without cost" | pur |
| Purchasing | Bulk › Paid by card | action | paidByCard=true; "no bill needed"; no confirm | pur |
| Purchasing | Bulk (Ready for QuickBooks) › Export bills (QuickBooks CSV) | output | `qbo-bills-DATE`; BillNo, Supplier, BillDate, DueDate, Terms, Location, Memo, Account, LineDescription, LineAmount, LineTaxCode; one line per material with supplier inv + cost; marks billExportedAt | pur; logic `billRows`, `BILL_HEADERS` |
| Purchasing | Bulk (Exported) › Export again | output | Same CSV, no re-marking | pur |
| Purchasing | Bill rules | rule | Due = bill date + billTermsDays (30); Terms "Net n"; Location = business unit; Memo "WO #id · site"; Account per material type else "Job Materials"; tax code exempt vs GST/PST | logic `billRows` |
| Purchasing | Status messages | output | Transient green status line (3 s) | pur |
| Purchasing | Confirmations | rule | None on any bulk action | pur |
| Purchasing | Classic layout | rule | No Classic variant | pur |

## Price book (/pricebook)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Price book | Price book › access | permission | View: anyone; edit/add/delete: `pricebook.edit` (server enforces) | pb; server.ts PUT/DELETE `/api/price/:id` |
| Price book | Price book › header | output | "Price book", sub about auto-filling material cost by matching name | pb |
| Price book | Search | filter | "Search SKU, name, vendor" (also size, filter type), substring | pb |
| Price book | Catalog tabs | filter | All, Parts & materials, Filters, Belts (with counts) | pb |
| Price book | Count | output | "{n} of {total}" | pb |
| Price book | Grid sort / paging | rule | Name asc; no paging | pb |
| Price book | Grid › SKU / Item / Type / Size / code / Vendor | column | Type shows Filter/Belt for catalog items | pb |
| Price book | Grid › Unit cost | field | Inline number (step 0.01, min 0), saves on blur if changed; read-only money otherwise | pb; PUT `/api/price/:id` |
| Price book | Grid › Updated | column | Date; warn colour + tooltip "Older than 6 months: check with supplier" if > 180 days | pb |
| Price book | Grid › Delete | action | Confirm "Remove {name}?" | pb; DELETE `/api/price/:id` |
| Price book | Add › SKU | field | Text optional | pb |
| Price book | Add › Item | field | Required | pb |
| Price book | Add › Catalog | field | Part / material, Filter, Belt; Filter sets Type "Filters from Stock", Belt sets "Parts" | pb |
| Price book | Add › Size (e.g. 20x25x2) / Belt code (e.g. A42) | field | Shown for filter/belt; required then | pb |
| Price book | Add › Filter type | field | Filter only; datalist of existing; placeholder "MERV 8" | pb |
| Price book | Add › Type | field | Select 13 material types; default Parts | pb `TYPES` |
| Price book | Add › Vendor | field | Optional | pb |
| Price book | Add › Unit cost | field | Required number | pb |
| Price book | Add › Add | action | Disabled until name+cost (+size for catalog); upsert, clears form | pb |
| Price book | Server validation | rule | Name required, unitCost number 0–1e6; updatedAt stamped | server.ts PUT `/api/price/:id` |
| Price book | Classic › filters | filter | SKU, Item, Catalog (Parts & materials/Filters/Belts), Type, Size / Code, Vendor | pb |
| Price book | Classic › columns | column | SKU, Item, Type, Size / Code, Vendor, Unit Cost (inline edit), Updated, Delete (if edit) | pb |
| Price book | Classic › Add item | action | Same add form in "Add item" card | pb |
| Price book | Materials used (both layouts) | filter | Search "item, vendor or site across all work orders"; ≤100 lines newest first; cols WO, Date, Site, Item, Vendor, Qty, Unit cost | src/components/wave6.tsx `MaterialSearch` |

## Reports (/reports)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Reports | Reports › access | permission | No client perm; API refuses role tech ("Reports are for the office") | rep; server.ts GET `/api/reports` |
| Reports | Report tabs | filter | Overview, Maintenance, Sales, KPI history (`?tab=`) | rep `TABS` |
| Reports | Classic layout | rule | No Classic variant | rep |
| Reports | Overview › period | filter | 30 days, 90 days (default), 12 months, Custom (From/To dates, from ≤ to) | rep |
| Reports | Overview › data source | rule | API: server computes over all history incl. archive (note "…({n} work orders scanned)"); demo: in browser | rep `useReport`; GET `/api/reports?from&to` |
| Reports | Overview › period validation | rule | Server: YYYY-MM-DD, from ≤ to, ≤ 10 years | server.ts `reportPeriod` |
| Reports | Overview › basis | rule | WOs created in period; revenue = invoiced (finished) or T&M forecast (in progress) | rep sub-title |
| Reports | Overview › Export CSV | output | `plenum-report-{from}-to-{to}`; Section, Name, Work orders, Revenue, GP%, Hours, Jobs done, $/billable h; sections Summary, Contract type, Customer, Technician, Month | rep |
| Reports | Tile › Billable revenue | output | + "{n} work orders"; drills to Advanced search | rep |
| Reports | Tile › Gross margin | output | "Target ≥ x%" | rep |
| Reports | Tile › Open work orders | output | drill | rep |
| Reports | Tile › Request → scheduled | output | Median h (d if ≥ 48 h), "median of n" | rep |
| Reports | Tile › Callbacks | output | count + % of WOs | rep |
| Reports | Tile › Quote win rate | output | approved ÷ decided | rep |
| Reports | Analysis of this period (ReportAssistant) | action | "Analyze with AI"/"Analyze again"; shown only if AI configured+enabled; text hidden when period changes; disclaimer | src/components/assistant.tsx; POST `/api/ai/report` |
| Reports | ReportAssistant › server rules | rule | Not tech; aiGate (daily limit); 422 "No work in this period to analyze"; audit 'ai-report' | server.ts |
| Reports | KpiCompare | output | "Compared with the previous {days} days": Work orders, Billable revenue, Gross margin, Quote win rate, Callbacks (down = good); % delta | src/components/wave9.tsx |
| Reports | Trend › Invoiced revenue, 12 months | output | Bar chart; Sent+Paid by invoice date, credits netted, before GST | src/components/trend.tsx `Trend` |
| Reports | Trend › Gross margin by month | output | Line, dashed threshold; points below threshold warn | trend.tsx |
| Reports | Billable hours by month | output | Table Month, Service, Maintenance, Install, Total, mix bar; footer "12 months" totals; hidden if no data | trend.tsx `HoursMix` |
| Reports | Gross margin by contract type | output | Bars with threshold line; warn below | rep |
| Reports | Quote pipeline | output | Drafted, Priced & sent, Approved, Declined | rep |
| Reports | Customers | column | Customer (link), Work orders, Revenue, GP% (warn < threshold); top 25 by revenue | rep; src/lib/reports.ts |
| Reports | Technician load — this week | column | Technician, Scheduled (bar vs 40 h, warn > 40), Logged; staff not Office | rep |
| Reports | Jobs below margin threshold | column | WO, Building, Revenue, GP%; worst first, 10 shown (server keeps 20) | rep; reports.ts |
| Reports | Work order backlog | column | Active Service, Active Maintenance, Active Install, Incomplete Service, Completed, not invoiced; Work orders, Value to date; links to search | src/components/wave8.tsx `WorkBacklog` |
| Reports | Billing pipeline | output | Ready to invoice (completed billable, no non-cancelled invoice, T&M value), Draft, In review (Review/Changes/PO Requested), Approved, Sent (unpaid), Paid; count + $ before tax | wave8.tsx `BillingPipeline` |
| Reports | Maintenance health | column | Last 6 months: Visits due, Generated, Completed, Done % (≥90 ok, ≥60 warn) | wave8.tsx `PmHealth` |
| Reports | Hours structure | output | Time type / Billing / Contract type, hours + % | wave9.tsx `HoursStructure` |
| Reports | Technician performance | column | Tech, Jobs done, Hours, Billable %, Revenue, $ / billable h, Callbacks after | wave9.tsx `TechPerformance` |
| Reports | By contract | column | Contract, WOs, Open, Hours, Revenue, GM, Invoiced, Outstanding; sorted by revenue | wave6.tsx `ContractReport` |
| Reports | By contract › CSV | output | `contracts-{from}-{to}`; + Cost incl PST | wave6.tsx |
| Reports | Hours by employee | filter | Today, This week, This month, Report period (30-day range → last 14 days) | wave6.tsx `PayrollExport`; rep |
| Reports | Hours by employee › grid | column | Employee, Regular, OT 1.5, OT 2.0, Call Out 1.5, Call Out 2.0, Total | wave6.tsx |
| Reports | Hours by employee › Payroll CSV | output | `payroll-{from}-{to}`; Employee, Group, Date, Work order, Site, Type, Hours, Note | wave6.tsx |
| Reports | Callbacks | column | WO, Building, Request, Techs; only if any | rep |
| Reports | Maintenance › view chips | filter | Maintenance premiums, Hours / profiles, Hours / techs, Maintenance tracking | src/components/maint-reports.tsx |
| Reports | Maintenance premiums | column | Contract, Annual fee, Jan–Dec; total row; "{n} without price" warning; CSV `maintenance-premiums` | maint-reports.tsx |
| Reports | Hours / profiles | column | Profile, Months, Hours / visit, Visits / yr, Hours / yr, Price / visit, $ / hour, Techs; total | maint-reports.tsx |
| Reports | Hours / techs | column | Technician, Jan–Dec, Total (hours split equally among profile techs) | maint-reports.tsx |
| Reports | Maintenance tracking | filter | Month picker; loads archive for older months | maint-reports.tsx |
| Reports | Maintenance tracking › grid | column | Profile, Building, Techs, WO, Status (Not generated / Generated (archived)), Est h, Actual h (warn > est), Price; footer visits/generated/done | maint-reports.tsx |
| Reports | Sales › As of | filter | Date, default today | src/components/sales-kpi.tsx `SalesReport`; GET `/api/reports/sales?asOf` |
| Reports | Sales › grid | column | Salesperson, Customers, WO service, WO maint., WO install, Open quotes (+value), YTD, YTD prior, vs prior, Last 12 mo; Total footer | sales-kpi.tsx |
| Reports | Sales › rule | rule | Credited via contract sales rep; revenue = sent/paid, credits netted, pre-tax | sales-kpi.tsx |
| Reports | Sales › CSV | output | `sales-{asOf}` | sales-kpi.tsx |
| Reports | KPI history › tiles | output | 11 KPIs: 30-day gross margin, 30-day service quote accuracy, 30-day maintenance quote accuracy, 30-day quote closing ratio, 30-day quote follow-up ratio, 90-day callbacks, Complete service WOs not invoiced, Incomplete service WOs, Unassigned work orders, Open quotes, Active maintenance contract buildings; sparkline + delta vs 30 d | sales-kpi.tsx `KpiHistory`; src/lib/reports.ts `KPIS` |
| Reports | KPI history › detail | output | Click tile → large chart + help | sales-kpi.tsx |
| Reports | KPI history › automation | rule | Daily snapshots in kpi_logs; first request of the day snapshots tenant; 120 days (7–730) | server.ts GET `/api/kpis` |
| Reports | Weekly summary email | rule | Auto-mail includes "Invoiced in the last 7 days" and open counts | plenum-api/src/automail.ts |

## Projects (/projects)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Projects | Projects › view access | permission | Anyone; edit actions need `office.records` | prj |
| Projects | List › status chips | filter | Open (not Done/Cancelled, default), Planning, Active, On hold, Done, Cancelled (counts), All | prj |
| Projects | List › sort / paging | rule | Due asc (none last); no paging | prj |
| Projects | List › Project | column | Name link + org | prj |
| Projects | List › Status / Owner | column | Badge; owner name | prj |
| Projects | List › Due | column | + "overdue" if past and not Done/Cancelled | prj; logic `projectRollup` |
| Projects | List › Work orders | column | done/total (closed or Complete) | prj |
| Projects | List › Milestones | column | done/total + "{n} late" | prj |
| Projects | List › Cost / Budget used | column | Actual cost incl PST; cost ÷ budget | prj |
| Projects | New project | action | `office.records` | prj |
| Projects | Edit › Name | field | Required (Save disabled); server ≤ 200 | prj; rules.ts `projectError` |
| Projects | Edit › Status | field | Planning (default), Active, On hold, Done, Cancelled | prj |
| Projects | Edit › Customer | field | Org select optional | prj |
| Projects | Edit › Owner | field | Staff select optional | prj |
| Projects | Edit › Budget ($, cost) | field | Number ≥ 0 optional | prj |
| Projects | Edit › Start / Due | field | Dates; Due min = Start | prj |
| Projects | Edit › Save / Cancel | action | Save → PUT simple/projects; stamps updatedAt/By | prj; PUT `/api/simple/projects/:id` |
| Projects | View › header | output | Name, badge, customer, owner, start → due, overdue, "Updated … by …" | prj |
| Projects | View › status select | action | Inline status change (edit perm) | prj |
| Projects | View › Edit / Delete | action | Delete confirm "Delete project "{name}"? Its work orders stay." | prj; DELETE `/api/simple/projects/:id` |
| Projects | View › stats | output | Work orders done, Hours (actual / quoted), Cost to date, Contract value, Invoiced, Budget used (red > 100%) | prj |
| Projects | Work orders › list | column | #id, building · request, status; unlink X (edit) | prj |
| Projects | Work orders › Link | action | Select "Link a work order or quote…" (same org first, 300 max) + Link | prj |
| Projects | Milestones › list | column | Checkbox done (edit), text, due (late warn); remove X; sorted by due | prj |
| Projects | Milestones › New milestone + date + Add | action | Text required | prj |
| Projects | Wiki › Edit page / Save page / Cancel | action | Textarea, truncated to 50,000 chars | prj |
| Projects | Server validation | rule | Status enum; dates YYYY-MM-DD; budget 0–1e9; ≤ 500 woIds; ≤ 100 milestones (text ≤ 300); wiki ≤ 50k | rules.ts `projectError` |
| Projects | Server permission | permission | `office.records` for PUT/DELETE | server.ts `/api/simple/:kind/:id` |
| Projects | Classic search › filters | filter | Project ID, Project Name, Organization, Project Wiki, Assign To, Status | prj |
| Projects | Classic search › columns | column | ID, Project, Organization, Assigned, Due Date, WOs, Status; id desc | prj |
| Projects | Classic search › New project | action | `office.records` | prj |
| Projects | Classic card › Main | field | Organization, Project Name, Assigned To, Start Date, Date Due, Status (editable select), Work Orders Done, Hours (actual / quoted), Cost to Date, Contract Value, Invoiced, Budget, Updated | prj |
| Projects | Classic card › tabs | rule | Main, Work Orders (count), Milestones (count), Wiki; Edit/Delete actions | prj |

## Issues (/issues)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Issues | Issues › access | permission | Anyone can view and report; office = `office.records` | iss |
| Issues | List › chips | filter | Open (count, default), Mine (open, owner or reporter = me), Resolved (closed), All | iss |
| Issues | List › Building | filter | "All buildings" select; `?building=` prefill | iss |
| Issues | List › safety banner | output | "{n} open safety issue(s)" | iss |
| Issues | List › sort | rule | Open first, then severity (Safety, High, Medium, Low), then oldest | logic `issueOrder` |
| Issues | List › row | column | Severity badge, title, kind · building · WO · reported date by; owner/"Unassigned"; due/"overdue"; status | iss |
| Issues | Report issue | action | `/issues?new=1`; `&wo=` prefills building, WO, first 3 equipment | iss |
| Issues | Form › What's wrong | field | Required (title); server ≤ 200 | iss; rules.ts `issueError` |
| Issues | Form › Details | field | Textarea; ≤ 5,000 | iss |
| Issues | Form › Type | field | Deficiency (default), Customer complaint, Warranty, Internal | iss |
| Issues | Form › Severity | field | Safety, High, Medium (default), Low | iss |
| Issues | Form › Building | field | Select; change clears equipment | iss |
| Issues | Form › Work order | field | Numeric optional | iss |
| Issues | Form › Equipment | field | Toggle chips of building's equipment | iss |
| Issues | Form › Owner / Due / Status | field | Office only; Status only on existing (Open, In progress, Resolved, Won't fix) | iss |
| Issues | Form › Resolution | field | Office; shown when Resolved/Won't fix or resolving; ≤ 2,000 | iss |
| Issues | Form › editability | permission | Office or original reporter; else "Only the office or the person who reported it can change this issue." | iss; server.ts (ownIssue) |
| Issues | Save / Report issue | action | Stamps reportedAt/By; closing stamps resolvedAt/By, reopening clears | iss; store `saveIssue`; PUT `/api/simple/issues/:id` |
| Issues | Resolve… | action | Office, open issue; sets status Resolved and shows Resolution | iss |
| Issues | Create quote | action | Office, open, no quote, has building; opens /quotes/new with building, request, issue, equip | iss |
| Issues | Quote # / WO # links | action | Navigate | iss |
| Issues | Notifications | rule | New Safety/High → office push; owner assigned → owner push | plenum-api/src/notify.ts `notifyIssue` |
| Issues | Delete | permission | No UI delete; server DELETE needs `office.records` | server.ts |
| Issues | Classic search › filters | filter | ID(s), Title / Detail, Type, Severity, Status, Open (default Yes), Building, Owner, Reported By, WO ID | iss |
| Issues | Classic search › columns | column | ID, Severity, Issue, Type, Building, WO, Owner, Due (red overdue), Status, Reported | iss |
| Issues | Classic card | rule | None: Classic opens same modern form | iss |

## Import (/import)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Import | Import › access | permission | `settings.edit`; else "Only the Coordination Manager or CEO can import data." | imp; server.ts POST `/api/import` |
| Import | Import › header | output | "Import from GamePlanPro" | imp |
| Import | Migration order | action | 1 Organizations, 2 Buildings, 3 Contacts, 4 Contracts, 5 Equipment, 6 Price book, 7 Open work orders; "{n} on file"; GPP export hint each | imp `ORDER`, `KINDS` |
| Import | Kind chips | filter | Organizations, Buildings, Equipment, Contacts, Contracts, Open work orders, Price book; remaps columns | imp |
| Import | Template CSV | output | `plenum-import-{kind}-template.csv` | imp; importer `templateCSV` |
| Import | Choose CSV | field | .csv/.tsv/.txt; shows file name + row count | imp; importer `parseCSV` |
| Import | Column mapping | field | Per field select ("— not mapped —"), auto-mapped by aliases; required marked * and red border | imp; importer `FIELDS`, `autoMap` |
| Import | Fields › Organizations | field | ID*, Name*, Account code, Category | importer.ts |
| Import | Fields › Buildings | field | ID*, Name*, Unit, Street #, Street, City, Organization*, Access notes | importer.ts |
| Import | Fields › Equipment | field | ID*, Tag, Type*, Mfg/Model/Serial, Location, Building* | importer.ts |
| Import | Fields › Contacts | field | ID*, Name*, Email, Phone, Title | importer.ts |
| Import | Fields › Contracts | field | ID*, Contract name* (e.g. Service-HVAC), Customer*, Building(s), Start, End, Status | importer.ts |
| Import | Fields › Open work orders | field | WO #*, Building*, Contract (empty → building's active), Customer request*, Urgency, Created, PO, Assigned tech, Scheduled | importer.ts |
| Import | Fields › Price book | field | ID*, Item*, SKU, Unit cost*, Vendor, Type | importer.ts |
| Import | Row validation | rule | Bad ID; "{field} is empty"; Organization/Building/Customer/Contract/Technician not found; unreadable type/date; Bad unit cost → row skipped | importer.ts `build` |
| Import | Preview | output | "{n} ready ({new} new, {upd} update)", "{n} row(s) skipped"; first 8 rows × 8 cols | imp |
| Import | Skipped rows › Download skipped rows | output | `import-{kind}-skipped`; Row, Problem, original cols | imp |
| Import | Import {n} | action | No confirm; upserts by ID; API then re-pull; "Imported n record(s)." | imp; POST `/api/import` |
| Import | Server rules | rule | 1–20,000 items, ids, required fields; contacts forced to kind contact; WOs forced open; one transaction; audit "import n" | server.ts POST `/api/import` |

## Exports (/exports)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Export | Exports › access | permission | `office.records`; else "Exports are for the office." | exp |
| Export | Export tabs | filter | Inventory purchase, Inventory receipt, Materials (closed jobs) | exp; src/lib/exports.ts `EXPORTS` |
| Export | From / To | filter | Default previous calendar month; To min From | exp |
| Export | Status | filter | Any + material statuses ("Taken from Truck" only on Materials) | exp |
| Export | Paid by card / Reconciled | filter | Any / Yes / No | exp |
| Export | Business unit | filter | All + units (shown if units configured) | exp |
| Export | Archive load | rule | Loads jobs up to 1 year before From when before archive cutoff; "Too many older jobs…" warning | exp; GET `/api/archive` |
| Export | Summary | output | "{n} lines · {total label} {total}" | exp |
| Export | Preview grid | output | First 50 rows; WO links; "Showing 50 of n" | exp |
| Export | Download CSV | output | `{file}-{from}-to-{to}`; disabled if 0 | exp |
| Export | Inventory purchase | output | By orderedAt, excl. truck: Part ID, Order date, Description, Vendor, Contract ID, Currency, Order qty, Unit cost, Ext cost, Owner, Work order, Business unit, Supplier order #, Supplier invoice #, Status, Paid by card, Reconciled; total Ext cost | exports.ts `inventoryPurchase` |
| Export | Inventory receipt | output | By received: Part ID, Received, Description, Vendor, Qty, Unit cost, Ext cost, Ext cost + PST, Received by, Work order, Contract ID, Business unit, Supplier order #, Supplier invoice # | exports.ts `inventoryReceipt` |
| Export | Materials (closed jobs) | output | WOs closed in range: Part ID, Work order, Contract ID, Date closed, Qty, Cost + PST, PST exempt, Sell, Sell overridden, GL account (Parts), Description, Business unit, WO created, Type; total Cost + PST | exports.ts `materialsClosed` |
| Export | Date closed rule | rule | Status note "→ Closed", else latest history, else last time entry | exports.ts `closedOn` |
| Export | Other exports | output | Links: Payroll (Reports), QuickBooks invoices & customers (Settings → QuickBooks Online — UI actually on Invoices), QuickBooks bills (Purchasing), Invoices and GL lines, Work orders, Contracts, Advanced search → CSV | exp `OTHER` |
