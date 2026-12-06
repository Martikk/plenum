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

## Buildings (`/buildings`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Buildings | Buildings (modern) | rule | Card grid, not a table; no add-building or edit name/address/access form in modern view (unclear where buildings are created besides import) | src/app/buildings/page.tsx |
| Buildings | Buildings › search | filter | Placeholder "Name, address, city, customer, access notes"; substring | src/app/buildings/page.tsx |
| Buildings | Buildings › Customer | filter | Select "All customers" + orgs that own buildings | src/app/buildings/page.tsx |
| Buildings | Buildings › Zone | filter | Select "All zones" + settings zones + "No zone" | src/app/buildings/page.tsx |
| Buildings | Buildings › count | output | "{n} of {total}" | src/app/buildings/page.tsx |
| Buildings | Buildings › deep link | rule | `?id=` or `#b{id}` scrolls to and highlights the card | src/app/buildings/page.tsx |
| Buildings | Buildings › Locate N without a position | action | `office.records`, API mode; geocodes up to 10 buildings lacking lat/lng from address (OpenStreetMap); message "Placed X of Y…" | src/components/building-ui.tsx `LocateAll`; POST `/api/geo/buildings` |
| Buildings | Buildings › Map | action | Link to map screen | `/map` |
| Buildings | Building card › name/address/city/org | output | Name, "address, city", org link | src/app/buildings/page.tsx |
| Buildings | Building card › Zone / position | field | Shows zone chip / "No zone", "on map" Google Maps link or "no map position"; "Zone / position" editor for `office.records` | src/components/building-ui.tsx `SiteZone` |
| Buildings | Zone / position › Zone | field | Select "— none —" + settings zones (+ current) | building-ui.tsx |
| Buildings | Zone / position › Map position | field | Text "latitude, longitude" or Google Maps link; invalid → "Can't read a position from that…" and Save disabled; server requires both lat+lng, |lat|≤90, |lng|≤180, zone ≤80 chars | building-ui.tsx; PUT `/api/records/building/:id` |
| Buildings | Zone / position › Look up from address | action | Geocode this building (API mode); "Found: {label}" | POST `/api/geo/buildings` |
| Buildings | Zone / position › Save / Cancel | action | Saves zone, lat, lng on building | PUT `/api/records/building/:id` |
| Buildings | Access codes (SiteCodes) | field | API mode only; hidden if no codes and not `office.records`; "none on file" | src/components/site-codes.tsx |
| Buildings | Access codes › Reveal / Hide | action | Fetches decrypted codes, shown 60 s countdown then hidden; each reveal audited "reveal-codes" | GET `/api/secure/building/:id` |
| Buildings | Access codes › Add / Edit | action | `office.records`; textarea "Codes" (placeholder lockbox/alarm); "Save codes" or "Remove codes" when empty; Cancel; ≤2000 chars; stored encrypted; sets building.hasCodes | PUT `/api/secure/building/:id` |
| Buildings | Building card › access note | output | `access` text shown with key icon | src/app/buildings/page.tsx |
| Buildings | Building card › Equipment (n) | output | Chips: tag, type, "insp. {date}" with mfr/model/location tooltip; "None on file" | src/app/buildings/page.tsx |
| Buildings | Building card › QR labels | output | Link when building has equipment | `/labels?building={id}` |
| Buildings | Building card › Merge duplicate | action | MergeInto kind=building (same org only), `records.merge` | admin-tools.tsx; POST `/api/merge` |
| Buildings | Building card › recent WOs | output | Last 3 WOs: #id, request, status badge | src/app/buildings/page.tsx |
| Buildings | Building search (Classic) › filters | filter | ID(s), Building Name, Street, City (select from data), Org, Zone (select = settings zones), Bldg Access | src/app/buildings/classic.tsx |
| Buildings | Building search (Classic) › columns | column | ID, Bldg Name, Street, City, Zone, Org (Customer), Equip (count), Open WOs (count); sort newest id first | src/app/buildings/classic.tsx |
| Buildings | Building search (Classic) › Map | action | Link to `/map` | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › header | output | Name, "[address city]", org link badge; "QR labels" action when equipment exists | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Main › Name | field | Text; editable with `office.records`; Save requires non-blank | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Main › Organization | field | Select of all orgs (no blank); link to org | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Main › Street | field | Text; Save requires non-blank | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Main › City | field | Text | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Main › Bldg Access | field | Textarea | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Main › Keys Required | field | Checkbox; disabled without `office.records` | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Main › Access Codes | field | SiteCodes component (as above) | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Main › Zone / GPS | field | SiteZone component (as above) | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Main › Outstanding Quotes | output | Count of quotes not Approved/Declined | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Main › Save / Undo / Merge | action | Save when dirty; Undo; Merge duplicate | PUT `/api/records/building/:id` |
| Buildings | Building card (Classic) › People tab | column | PeopleGrid; contacts of owning org + contacts on WOs at building | src/app/buildings/classic.tsx |
| Buildings | Building card (Classic) › Equip tab | column | EquipGrid: ID, Tag, Type, Location, Mfg/Model/Serial, Status | classic-records.tsx |
| Buildings | Building card (Classic) › Contracts tab | column | ContractGrid (contracts listing this building) | classic-records.tsx |
| Buildings | Building card (Classic) › Quotes / Work Orders tabs | column | WoGrid: ID, WO/QO, Building, Request, Urgency | classic-records.tsx |
| Buildings | Building card (Classic) › Invoices tab | column | InvGrid: Invoice #, WO, Building, Date, Sub Amount, Status | classic-records.tsx |
| Buildings | Buildings › Classic vs modern | rule | Only Classic can edit name/org/street/city/access/keys; modern edits only zone/position/codes | buildings/page.tsx vs classic.tsx |

## Equipment (`/equipment`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Equipment | Equipment list (modern) › search | filter | Placeholder "Tag, model, serial, refrigerant, filter size, address"; across tag/type/mfr/model/serial/location/area/refrigerant/filters/belts/building name+address | src/components/equipment-ui.tsx `EquipmentList` |
| Equipment | Equipment list › Equipment type | filter | Select "All types" + types in data | equipment-ui.tsx |
| Equipment | Equipment list › Refrigerant | filter | Select "Any refrigerant" + refrigerants in data | equipment-ui.tsx |
| Equipment | Equipment list › Duplicate serials | filter | Chip with count, shown if any serial (trimmed, upper-case) appears on >1 unit | equipment-ui.tsx |
| Equipment | Equipment list › sort / count | rule | Sort by building name then tag; "{n} of {total}"; no paging | equipment-ui.tsx |
| Equipment | Equipment list › columns | column | Tag (link), Type, Make / model, Serial (warn icon if duplicate), Building · location, Refrigerant (with charge lb), Filters | equipment-ui.tsx |
| Equipment | Equipment list › CSV | output | File "equipment": ID, Building, Tag, Type, Manufacturer, Model, Serial, Installed, Location, Area served, Refrigerant, Charge lb, Filters, Belts, Last inspected | equipment-ui.tsx |
| Equipment | Equipment list › Add unit | action | Non-tech persona; toggles add form | equipment-ui.tsx |
| Equipment | Add unit › Building | field | Select; default first building | equipment-ui.tsx |
| Equipment | Add unit › Type * | field | Text with datalist (settings equipmentTypes + types in data); required | equipment-ui.tsx |
| Equipment | Add unit › Tag * | field | Text (mono); required | equipment-ui.tsx |
| Equipment | Add unit › Location / Manufacturer / Model / Serial # | field | Optional text; Manufacturer datalist (settings manufacturers + data) | equipment-ui.tsx |
| Equipment | Add unit › Save unit | action | Creates unit, opens unit page | PUT `/api/records/equipment/:id` |
| Equipment | Unit page (modern) › header | output | "{tag} · #{id}", type, make/model or "Make/model not recorded", location, building, city; back link to building | src/app/equipment/page.tsx |
| Equipment | Unit page › Work order for this unit | action | Non-tech; new WO prefilled with unit | `/work-orders/new?equipment={id}` |
| Equipment | Unit page › Quote | action | Link to new quote (not prefilled with unit) | `/quotes/new` |
| Equipment | Unit page › Copy unit | action | `office.records`; new unit same building, tag "{tag}-copy", status Active; drops serial, lastInspected, filtersChangedAt, pendingWork, customerRef, installedYear; no confirm; opens copy | src/components/copy-record.tsx; PUT `/api/records/equipment/:id` |
| Equipment | Unit page › Last inspected | output | Date or "—" | src/app/equipment/page.tsx |
| Equipment | Unit page › Last service | output | Latest WO with status Complete/Closed: "#id · date" | src/app/equipment/page.tsx |
| Equipment | Unit page › Next PM | output | Next month among active profiles including unit: "{Mon} · {profile name}" or "No PM profile" | src/app/equipment/page.tsx |
| Equipment | Unit page › High-urgency calls | output | Count of billable WOs with urgency High on this unit | src/app/equipment/page.tsx |
| Equipment | Unit page › Merge duplicate | action | MergeInto kind=equipment (same building), `records.merge` | admin-tools.tsx |
| Equipment | Specifications › Edit | action | Any non-customer persona (techs may edit field data); server allows equipment PUT without `office.records` | equipment-ui.tsx `EquipmentSpecs`; PUT `/api/records/equipment/:id` |
| Equipment | Specifications › Tag | field | Text (mono); required (Save disabled) | equipment-ui.tsx |
| Equipment | Specifications › Type | field | Text; required | equipment-ui.tsx |
| Equipment | Specifications › Manufacturer / Model | field | Text | equipment-ui.tsx |
| Equipment | Specifications › Serial # | field | Text (mono) | equipment-ui.tsx |
| Equipment | Specifications › Installed (year) | field | Number | equipment-ui.tsx |
| Equipment | Specifications › Location / Area served | field | Text | equipment-ui.tsx |
| Equipment | Specifications › Refrigerant | field | Select —, R-410A, R-32, R-454B, R-22, R-134a, R-407C, R-404A, R-290 | equipment-ui.tsx |
| Equipment | Specifications › Charge (lb) | field | Number (shown with " lb") | equipment-ui.tsx |
| Equipment | Specifications › Tonnage | field | Number (shown with " t") | equipment-ui.tsx |
| Equipment | Specifications › Quantity | field | Number | equipment-ui.tsx |
| Equipment | Specifications › Customer ref # | field | Text | equipment-ui.tsx |
| Equipment | Specifications › Status | field | Select Active / Inactive (default Active); Inactive badge shown | equipment-ui.tsx |
| Equipment | Specifications › Filters changed | field | Text (date string) editable in form | equipment-ui.tsx |
| Equipment | Specifications › Filters | field | Repeating rows: qty (min 1), size (datalist from price book filter sizes, e.g. 20x25x2), type (datalist, e.g. MERV 8); "Add filter size"; remove; view shows unit cost from price book or "not in catalog"; saved also as text `filters` | equipment-ui.tsx |
| Equipment | Specifications › Belts | field | Repeating rows: qty, code (datalist from price book belts, e.g. A42); "Add belt"; view shows price or "not in catalog" | equipment-ui.tsx |
| Equipment | Specifications › QR label | output | Link to single-unit label | `/labels?ids={id}` |
| Equipment | Specifications › Filters changed (button) | action | Shown if unit has filters; records filters replaced today; no confirm | equipment-ui.tsx; store `markFiltersChanged` → PUT `/api/records/equipment/:id` |
| Equipment | Summarize service history | action | AI summary of last 20 WOs on unit (only if assistant enabled); "from N work orders"; audited; daily limit | src/components/assistant.tsx; POST `/api/ai/equipment/:id` |
| Equipment | Next visit (pending work) | field | Text input placeholder "e.g. Replace belt A42 at next PM" + "Add"/Enter; shows on every WO including unit; adds by/at | src/components/wave6.tsx `PendingWorkOnUnit` |
| Equipment | Next visit › done checkbox | action | Marks item done (doneAt/doneBy); last 5 done shown struck-through with WO link | wave6.tsx |
| Equipment | Readings | column | Date, Reading, Value (red + warn icon if out of spec), Spec, By, WO; from WO unit checks; newest first, max 60 rows | src/components/unit-tasks.tsx `UnitReadings` |
| Equipment | Service history (n) | output | All WOs/quotes on unit newest first: date, #id, status badge, request, "Done:" work performed; archive loads older | src/app/equipment/page.tsx; GET `/api/archive` |
| Equipment | Maintenance profiles | output | Profiles incl. unit: name link, months, hours, "inactive" | src/app/equipment/page.tsx |
| Equipment | Equipment search (Classic) › filters | filter | ID(s), Tag, Location (location+area served), Manufacturer (select), Model, Serial #, Equip Type (select), Refrigerant (select), Building (name+address), Status (Active/Inactive) | src/app/equipment/classic.tsx |
| Equipment | Equipment search (Classic) › columns | column | ID, Tag, Equipment, Location, Area Served, Mfg/Model/Serial, Building, Organization, Filters, Belts; newest id first | src/app/equipment/classic.tsx |
| Equipment | Equipment search (Classic) › QR labels | action | Non-tech; link to `/labels` (no ids → empty sheet; unclear intent) | src/app/equipment/classic.tsx |
| Equipment | Equipment card (Classic) › header | output | "{type} ● Tag: {tag}", "● building [address city]", Inactive badge; back to building | src/app/equipment/classic.tsx |
| Equipment | Equipment card (Classic) › Work order / Quote | action | Non-tech; WO prefilled with unit; Quote link | src/app/equipment/classic.tsx |
| Equipment | Equipment card (Classic) › Main tab | field | Same Specifications fields as label rows; plus Summarize service history, Copy unit, Merge duplicate | src/app/equipment/classic.tsx |
| Equipment | Equipment card (Classic) › Pending Work tab | field | PendingWorkOnUnit; count = open items | src/app/equipment/classic.tsx |
| Equipment | Equipment card (Classic) › Readings tab | column | UnitReadings; empty text "No readings recorded on this unit yet. Techs enter them in the unit tasks on a work order." | src/app/equipment/classic.tsx |
| Equipment | Equipment card (Classic) › Profiles tab | column | ID (link), Profile, Months, Hours, Status | src/app/equipment/classic.tsx |
| Equipment | Equipment card (Classic) › Quotes / Work Orders tabs | column | WoGrid | src/app/equipment/classic.tsx |
| Equipment | Equipment › Classic vs modern | rule | Modern has KPI strip (Last inspected, Last service, Next PM, High-urgency calls) and combined service history; Classic splits Quotes/WOs and has search filters by mfr/refrigerant/status; no Add unit in Classic | equipment/page.tsx vs classic.tsx |

## QR labels (`/labels`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Equipment | QR labels › selection | filter | `?building={id}` = all units in building; `?ids=1,2` = listed units | src/app/labels/page.tsx |
| Equipment | QR labels › label content | output | QR (SVG, ECC M) to `{origin}/equipment?id={id}`; tag, type, mfr+model, "S/N {serial}", building · location, "Scan for service history · Plenum #{id}" | src/app/labels/page.tsx |
| Equipment | QR labels › layout | output | 2-column grid of 2 in high labels on 8.5 in page, forced light theme; header "{n} labels · print on letter paper or 2×4 in label stock" | src/app/labels/page.tsx |
| Equipment | QR labels › Print | action | `window.print()` | src/app/labels/page.tsx |
| Equipment | QR labels › permission | permission | No perm check in page | src/app/labels/page.tsx |

## Procedures (`/procedures`)

| Area | Plenum screen › element | Kind (field/column/filter/action/rule/output/permission) | Behaviour | File / API route |
|---|---|---|---|---|
| Equipment | Procedures › permission | permission | Edit/add/delete UI gated on `persona !== "tech"`; server PUT/DELETE `/api/simple/procedures` requires `office.records` | src/app/procedures/page.tsx; server.ts |
| Equipment | Procedures (modern) › cards | output | Sorted by equipment type (untyped last): name, "Tasks for {type} (also aliases) · N units" or "Checklist for whole work orders", step count, "used by N PM profiles"; numbered steps with reading spec icon | src/app/procedures/page.tsx |
| Equipment | Procedures › Add standard PM tasks (N types) | action | Adds library procedures (PM_LIBRARY) for equipment types not yet covered (incl. aliases); message "Added standard PM tasks for N equipment types." | src/app/procedures/page.tsx; PUT `/api/simple/procedures/:id` |
| Equipment | Procedures › New procedure | action | Opens blank form | src/app/procedures/page.tsx |
| Equipment | Procedures › `?type=` | rule | Opens prefilled form "{type} PM" if no procedure for that type | src/app/procedures/page.tsx |
| Equipment | Procedure form › Name * | field | Text, required | src/app/procedures/page.tsx |
| Equipment | Procedure form › For equipment type | field | Text + datalist (settings types + data); hint "Leave empty for a checklist you attach to whole work orders." | src/app/procedures/page.tsx |
| Equipment | Procedure form › Also applies to (other names for this type, comma-separated) | field | Text, placeholder "e.g. PRV, Heating Boiler"; saved as aliases | src/app/procedures/page.tsx |
| Equipment | Procedure form › Steps (one per line) * | field | Textarea; required; reading syntax "[unit min–max]", "[A ≤ 8.5]", "[% ≥ 80]"; out-of-range reading flagged and posted as WO alert | src/app/procedures/page.tsx; src/lib/logic.ts `parseStep` |
| Equipment | Procedure form › Save / Cancel | action | Save trims, splits lines; server requires name and string steps ("Procedure needs a name and steps") | PUT `/api/simple/procedures/:id` |
| Equipment | Procedure › Edit (pencil) | action | Loads into form | src/app/procedures/page.tsx |
| Equipment | Procedure › Delete (trash) | action | confirm "Delete {name}?" → removes | DELETE `/api/simple/procedures/:id` |
| Equipment | Procedure Setups (Classic) › filters | filter | ID, Name, Equipment Type (select incl. "(whole work order)"), Step Text | src/app/procedures/page.tsx |
| Equipment | Procedure Setups (Classic) › columns | column | ID, Procedure Setups, Equipment Type (+ aliases), Steps, Readings, Units, Profiles, Edit (pencil/trash, non-tech) | src/app/procedures/page.tsx |
| Equipment | Procedure Setups (Classic) › actions | action | Add standard PM tasks; New procedure | src/app/procedures/page.tsx |
