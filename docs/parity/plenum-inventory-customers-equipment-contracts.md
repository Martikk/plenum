# Plenum inventory — Customers, Buildings & Equipment, Contracts & Maintenance

Read-only code inventory for parity comparison against GamePlanPro. Source: `/home/user/plenum` (frontend) and `/home/user/plenum-api` (API). Labels are as written in UI code. "Classic" = the GamePlanPro-style layout toggled by `LayoutSwitch` (`useLayout`).

## Conventions and cross-cutting behaviour

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| All | Save sync | rule | Store changes are diffed and pushed automatically (PUT per changed record, queued per record, offline outbox, 409 on version conflict for versioned kinds) | src/lib/api.ts `startSync`/`push` |
| All | Org / building / equipment / contact save | rule | `saveRecord` → PUT `/api/records/{org\|building\|equipment\|contact}/:id`; new id = max+1 client-side | src/lib/store.ts; server.ts `PUT /api/records/:kind/:id` |
| All | Records API permission | permission | `office.records` required, except `equipment` which any signed-in staff may update ("You can only update equipment details") | server.ts `PUT /api/records/:kind/:id` |
| All | Required fields (server) | rule | org: name; building: name, orgId; equipment: buildingId, type; contact: name; contract: type, serviceType, orgId | server.ts `REQUIRED` |
| All | Staff person save | rule | Staff people pushed to PUT `/api/records/staff/:id` (separate route) | src/lib/api.ts; server.ts `PUT /api/records/staff/:id` |
| All | Permission list | permission | Perms: invoices.edit, invoices.approve, invoices.credit, quotes.send, schedule.others, schedule.self, office.records, pricebook.edit, contracts.edit, maintenance.fees, records.merge, audit.view, users.manage, settings.edit, notes.private | src/lib/logic.ts `PERMS` |
| All | Role defaults | permission | dispatcher = invoices.edit, quotes.send, schedule.others, schedule.self, office.records, pricebook.edit; coordinator = same + invoices.credit; manager/ceo = all; tech/customer = none. Access groups override role defaults | src/lib/logic.ts `ROLE_PERMS`, `effectivePerms` |
| All | Client permission check | permission | `useCan()` uses server-sent perms when API enabled, else persona defaults | src/lib/perms.ts |
| All | Persona gate (non-perm) | permission | Several screens gate on `persona !== "tech"` instead of a perm name (noted per row) | various |
| All | Classic search screen | filter | Labelled filter rows (text = all words contained, case-insensitive; select = exact match; select options derived from data unless given) | src/components/classic.tsx `ClassicSearch` |
| All | Classic search › Search | action | Scrolls to results (filtering is live) | src/components/classic.tsx |
| All | Classic search › Clear | action | Shown when any filter set; clears all filters | src/components/classic.tsx |
| All | Classic search › count | column | Title shows "Search {title} ({total})"; status "{n} found · showing {shown}" | src/components/classic.tsx |
| All | Classic search › paging | filter | First 200 rows; "Show 200 more" button | src/components/classic.tsx |
| All | Classic search › CSV | output | CSV of visible columns for all hits, file `plenum-{title}` | src/components/classic.tsx |
| All | Classic search › row click | action | Opens record card (ignores clicks on links/buttons/inputs) | src/components/classic.tsx |
| All | Classic card | rule | Header with icon, ID pill, title, sub, badges, actions; tab strip with counts; back link | src/components/classic.tsx `ClassicCard` |
| All | Layout switch | action | Toggle Modern/Classic layout (per-user preference) | src/components/classic.tsx `LayoutSwitch` |
| All | Merge duplicate (MergeInto) | action | Button "Merge duplicate" → select "Duplicate {noun} to fold into this one" (Choose…) → "Merge"; confirm "Merge "X" into this record? Everything that points to it moves here and "X" is deleted. This cannot be undone."; "Close" | src/components/admin-tools.tsx; POST `/api/merge` |
| All | Merge duplicate › candidate list | rule | org: any other org; building: same org only; person: same kind, contacts same org, not anonymized; equipment: same building; contract: same org | src/components/admin-tools.tsx |
| All | Merge duplicate › permission | permission | Hidden unless `records.merge`; server 403 without it | admin-tools.tsx; server.ts `POST /api/merge` |
| All | Merge rule (server) | rule | One transaction: `planMerge` rewrites every reference (orgs, buildings, equipment, people, contracts, WOs, profiles, time off, tasks, day-done, projects, issues), moves users.org_id/person_id, deletes dropId, audits each change; refuses person merge when both have sign-in accounts | server.ts `POST /api/merge`; src/lib/merge.ts |
| All | Merge result | output | "Merged. {n} record(s) moved." or error text | admin-tools.tsx |

## Organizations (`/orgs`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Customers | Org list (modern) | permission | Screen visible to anyone signed in; Add/Edit gated on `persona !== "tech"` (not a perm) | src/app/orgs/page.tsx |
| Customers | Org list › search box | filter | Placeholder "Name, account code, category"; substring match on name + account code + category | src/app/orgs/page.tsx |
| Customers | Org list › sort | rule | Alphabetical by name; no paging | src/app/orgs/page.tsx |
| Customers | Org list › Organization | column | Name link + "under {parent}" sub-line | src/app/orgs/page.tsx |
| Customers | Org list › Category | column | Org category | src/app/orgs/page.tsx |
| Customers | Org list › Account | column | Account code (mono) or "—" | src/app/orgs/page.tsx |
| Customers | Org list › Buildings | column | Count of buildings with this orgId (direct only) | src/app/orgs/page.tsx |
| Customers | Org list › Contracts | column | Count of active contracts | src/app/orgs/page.tsx |
| Customers | Org list › Open WOs | column | Count of open WOs (kind WO, not closed) | src/app/orgs/page.tsx |
| Customers | Org list › row click | action | Opens org card | src/app/orgs/page.tsx |
| Customers | Org list › CSV | output | File "organizations": ID, Name, Category, Account code, Parent, Phone, Email, Buildings, Active contracts (filtered list) | src/app/orgs/page.tsx |
| Customers | Org list › Add | action | Toggles inline add form (non-tech) | src/app/orgs/page.tsx |
| Customers | Org add › Name * | field | Text, required (Save disabled while blank, trimmed) | src/app/orgs/page.tsx |
| Customers | Org add › Category | field | Select; default "Customer"; options Customer, Property Management Company, Strata Unit, Owner, Educational Institution, Corporation, Contractor, Subtrade, Supplier, Business Unit, Other | src/app/orgs/page.tsx |
| Customers | Org add › Account code | field | Text, optional | src/app/orgs/page.tsx |
| Customers | Org add › Save | action | Creates org, navigates to its card after save | PUT `/api/records/org/:id` |
| Customers | Org card (modern) › header | output | Category · account · "under {parent}" link; name; phone, email, address | src/app/orgs/page.tsx |
| Customers | Org card › Statement | output | Link to printable customer statement | `/print?doc=statement&org={id}` |
| Customers | Org card › Edit | action | Opens inline edit form (non-tech) | src/app/orgs/page.tsx |
| Customers | Org edit › Name | field | Text; Save disabled if blank | src/app/orgs/page.tsx |
| Customers | Org edit › Category | field | Select (categories + current value if custom) | src/app/orgs/page.tsx |
| Customers | Org edit › Parent organization | field | Select "— none —" + orgs excluding self and descendants (no cycles); server rejects self/unknown parent "Invalid parent organization" | src/app/orgs/page.tsx; server.ts |
| Customers | Org edit › Account code | field | Text (mono), optional | src/app/orgs/page.tsx |
| Customers | Org edit › Phone | field | Text, optional | src/app/orgs/page.tsx |
| Customers | Org edit › Email | field | type=email, optional | src/app/orgs/page.tsx |
| Customers | Org edit › Mailing address | field | Single-line text, optional | src/app/orgs/page.tsx |
| Customers | Org edit › Cancel / Save | action | Cancel discards; Save writes record | PUT `/api/records/org/:id` |
| Customers | Org card › Revenue (billable WOs) | output | Sum of actual sell (economics) of billable WOs for org + descendants | src/app/orgs/page.tsx |
| Customers | Org card › Outstanding invoices | output | Sum of subtotals of invoices with status Sent, roll-up incl. sub-orgs | src/app/orgs/page.tsx |
| Customers | Org card › Buildings / Active contracts | output | Counts incl. sub-orgs | src/app/orgs/page.tsx |
| Customers | Org card › roll-up note | rule | "Totals include N sub-organization(s): …" (descendants recursively included) | src/app/orgs/page.tsx |
| Customers | Org card › Merge duplicate | action | MergeInto kind=org (`records.merge`) | admin-tools.tsx; POST `/api/merge` |
| Customers | Org card › People (n) | output | Direct contacts with avatar, name, title; "No contacts linked." | src/app/orgs/page.tsx |
| Customers | Org card › Add contact | action | Opens new contact form with org preset (non-tech) | `/people?new=1&org={id}` |
| Customers | Org card › Buildings (n) | output | List name link + address, city (incl. sub-orgs) | src/app/orgs/page.tsx |
| Customers | Org card › Contracts (n) | output | "{type}-{serviceType}" link, "#id · since {start}", "· inactive" | src/app/orgs/page.tsx |
| Customers | Org card › Open work orders | output | Latest 10 open WOs: id, request, status badge | src/app/orgs/page.tsx |
| Customers | Org card › Invoices | output | Invoice, Date, WO, Subtotal, Status; newest first; shown only if any | src/app/orgs/page.tsx |
| Customers | Org card › archive | rule | `useArchive({orgId})` loads archived records for this org | src/app/orgs/page.tsx; GET `/api/archive` |
| Customers | Org search (Classic) | permission | "New organization" gated on `office.records` | src/app/orgs/classic.tsx |
| Customers | Org search (Classic) › filters | filter | Org ID, Org Name, Accounting Code, Parent Org (text), Type (select of categories), Phone / Email | src/app/orgs/classic.tsx |
| Customers | Org search (Classic) › sort | rule | Newest id first | src/app/orgs/classic.tsx |
| Customers | Org search (Classic) › columns | column | ID, Organization, Type, Account Code, Parent, Address, Buildings, Open WOs | src/app/orgs/classic.tsx |
| Customers | Org search (Classic) › New organization | action | Inline: Org Name (required), Category (default Customer) → Save → opens card | PUT `/api/records/org/:id` |
| Customers | Org card (Classic) › badges | output | "Outstanding {money}" when > 0 (roll-up) | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Statement / Add contact | action | Statement print link; Add contact (`office.records`) | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Main › Org Name | field | Text; editable with `office.records`, else read-only | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Main › Parent Org | field | Select (excl. self/descendants), link to parent | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Main › Category | field | Select | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Main › Accounting Code | field | Text (mono) | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Main › Phone | field | Text | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Main › General Email | field | Email | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Main › Mailing Address | field | Text (wide) | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Main › Save / Undo | action | Save enabled when dirty and name set; Undo reverts | PUT `/api/records/org/:id` |
| Customers | Org card (Classic) › Main › Merge duplicate | action | MergeInto (needs `office.records` to show block and `records.merge`) | admin-tools.tsx |
| Customers | Org card (Classic) › People tab | column | PeopleGrid: ID, Person, Title, Organization, Email, Phone (direct contacts) | src/components/classic-records.tsx |
| Customers | Org card (Classic) › Sub-Orgs tab | column | ID, Organization, Type, Account Code | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Contracts tab | column | ContractGrid: ID, Contract, Customer, Building(s), Start, End (roll-up) | classic-records.tsx |
| Customers | Org card (Classic) › Buildings tab | column | ID, Bldg Name, Street, City, Zone (roll-up) | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Work Orders tab | column | WoGrid: ID, WO/QO, Building, Request, Urgency (WOs + quotes, roll-up) | classic-records.tsx |
| Customers | Org card (Classic) › Projects tab | column | ID, Project, Due Date, Status | src/app/orgs/classic.tsx |
| Customers | Org card (Classic) › Invoices tab | column | InvGrid: Invoice #, WO, Building, Date, Sub Amount, Status | classic-records.tsx |
| Customers | Org card › Classic vs modern | rule | Classic has Projects tab, Sub-Orgs grid, all WOs/quotes; no Revenue KPI. Modern shows Revenue KPI and only 10 open WOs | orgs/page.tsx vs classic.tsx |

## People (`/people`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Customers | People list (modern) › search | filter | Placeholder "Name, title, email, phone, organization"; substring | src/app/people/page.tsx |
| Customers | People list › kind chips | filter | "All" / "Staff" / "Customer contacts" with counts | src/app/people/page.tsx |
| Customers | People list › sort | rule | Alphabetical by name; no paging | src/app/people/page.tsx |
| Customers | People list › columns | column | Name (avatar + link), Title, Organization ("Staff · {group}" or org link or "—"), Email, Phone | src/app/people/page.tsx |
| Customers | People list › CSV | output | File "people": ID, Name, Kind, Title, Organization, Email, Phone, Skills | src/app/people/page.tsx |
| Customers | People list › Add contact | action | Non-tech persona; opens new contact form | `/people?new=1` |
| Customers | Person card (modern) › header | output | Avatar, name, title · group/org link, tel:/mailto: links, skills chips, notes box | src/app/people/page.tsx |
| Customers | Person card › Edit | action | Only for contacts (staff not editable here), non-tech | src/app/people/page.tsx |
| Customers | Contact form › Full name * | field | Text, required, min 2 chars (Save disabled) | src/app/people/page.tsx |
| Customers | Contact form › Title | field | Text, placeholder "e.g. Strata Manager" | src/app/people/page.tsx |
| Customers | Contact form › Organization | field | Select "— none —" + all orgs; preset from `?org=` | src/app/people/page.tsx |
| Customers | Contact form › Email | field | type=email, optional | src/app/people/page.tsx |
| Customers | Contact form › Phone | field | Text, optional | src/app/people/page.tsx |
| Customers | Contact form › Notes | field | Textarea, placeholder "Access, preferred contact hours…" | src/app/people/page.tsx |
| Customers | Contact form › Initials | rule | Auto-derived from first letters of first two words; kind forced "contact" | src/app/people/page.tsx; server sets kind=contact |
| Customers | Contact form › Save / Cancel | action | Save writes; new → navigates to card; Cancel (edit only) | PUT `/api/records/contact/:id` |
| Customers | Person card › Hand off open work | action | Staff only, non-tech: To (staff tech), Only from date, Reason (placeholder "e.g. sick") → "Move {n}" confirm "Move N assignment(s)?"; moved roles need fresh date confirmation | src/components/wave7.tsx `BulkHandoff` (WO PUTs) |
| Customers | Person card › Merge duplicate | action | MergeInto kind=person, hidden if anonymized; `records.merge` | admin-tools.tsx |
| Customers | Person card › Personal information panel | permission | Visible only with `users.manage` | src/components/privacy.tsx |
| Customers | Personal information › footprint | output | "On file: N assignment(s), N time entries, N note(s) written, N mention(s)…, N issue(s)" | privacy.tsx |
| Customers | Personal information › Download their data | output | JSON export; logged to audit | GET `/api/privacy/person/:id` |
| Customers | Personal information › Remove personal details | action | Contacts only; confirm text; anonymizes name/email/phone/title/notes, closes portal logins; returns mentions to review | POST `/api/privacy/person/:id/anonymize` (`users.manage`) |
| Customers | Person card › Active assignments (n) | column | WO, Building, Role, Scheduled, Status (open WOs, role not Complete/Declined) | src/app/people/page.tsx |
| Customers | People search (Classic) › filters | filter | Person ID, Person Name, Category (select: Customer / Employee - Office / Employee - Technician), Organization, Email, Phone | src/app/people/classic.tsx |
| Customers | People search (Classic) › columns | column | ID, Person, Title, Email, Phone, Organization(s), WOs, Quotes (counts of roles) | src/app/people/classic.tsx |
| Customers | People search (Classic) › New contact | action | Non-tech; opens modern new-contact form (Classic has no new form) | src/app/people/classic.tsx |
| Customers | Person card (Classic) › Main › Name / Title / Phone / Email | field | Editable only for non-anonymized contacts and non-tech; else read-only with mailto/tel | src/app/people/classic.tsx |
| Customers | Person card (Classic) › Main › Initials / Category | field | Read-only | src/app/people/classic.tsx |
| Customers | Person card (Classic) › Main › Organization | field | Select; staff shows "Staff" | src/app/people/classic.tsx |
| Customers | Person card (Classic) › Main › Skills | field | Read-only, staff only | src/app/people/classic.tsx |
| Customers | Person card (Classic) › Main › Notes | field | Textarea | src/app/people/classic.tsx |
| Customers | Person card (Classic) › Main › Save / Undo | action | Save when dirty and name ≥2 chars; recomputes initials | PUT `/api/records/contact/:id` |
| Customers | Person card (Classic) › Active Assignments tab | column | WO, Building, Role, Scheduled, Status; plus Hand off (staff) and Merge duplicate | src/app/people/classic.tsx |
| Customers | Person card (Classic) › Past Assignments tab | column | Same columns, closed/complete/declined roles | src/app/people/classic.tsx |
| Customers | Person card (Classic) › Personal Information tab | output | PrivacyPanel (`users.manage`) | src/app/people/classic.tsx |
| Customers | People › Classic vs modern | rule | Classic adds Past Assignments, WOs/Quotes counts, Category filter; modern has kind chips | people/page.tsx vs classic.tsx |
