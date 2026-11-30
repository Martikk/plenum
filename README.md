<div align="center">

# Plenum

**Field-service management for HVAC and plumbing contractors.**
Dispatch, quotes, work orders, invoicing and a customer portal in one app.

[![Live app](https://img.shields.io/badge/live-plenum--fsm.netlify.app-2F6FEB?style=for-the-badge)](https://plenum-fsm.netlify.app/)

![Next.js](https://img.shields.io/badge/Next.js_15-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-443E38)
![Netlify](https://img.shields.io/badge/Netlify-00C7B7?logo=netlify&logoColor=white)

**[plenum-fsm.netlify.app →](https://plenum-fsm.netlify.app/)**

<img src="docs/screenshots/1-today.png" alt="Plenum Today dashboard" width="100%" />

</div>

> All data in the live app and screenshots is fictional.

---

## Overview

Mechanical contractors run on a chain of hand-offs: a request comes in, someone prices it, dispatch books a tech, the tech logs time and materials, and the office turns it into an invoice. When those steps live in spreadsheets and email, jobs get lost and margin leaks.

Plenum puts the whole chain in one place and gives each role its own view. It was designed from the workflow of a working BC mechanical contractor, with a hybrid dispatch model: dispatch books most work, while senior techs can book themselves.

## Highlights

- **Role-based workspaces.** Dispatch, Service Coordinator, Senior Tech and Coordination Manager each get their own Today queue, KPIs and alerts.
- **Drag-and-drop dispatch.** Resource timeline with day and week views. Required skills block a booking, overlaps are flagged, time off and stat holidays block scheduling.
- **Margin protection.** Every work order shows estimate vs. actual and GP%. Quotes can't be sent while any cost is missing; low-margin jobs raise alerts.
- **Quote → work order → invoice.** Tech drafts, coordinator prices, customer approves in the portal, one click converts to a work order. Invoices go through automatic pre-send checks.
- **Progress billing.** Contract value, billed to date, holdback (10% default per the BC Builders Lien Act) and final invoices that release holdback.
- **Customer portal.** Customers approve quotes, see service reports and invoices, and submit service requests. Costs and internal notes never leave the server.
- **Mobile tech view.** One-tap status, notes, time entry, materials and on-device-resized photos.
- **Data migration.** CSV import with auto-mapped columns, reference resolution and a preview of skipped rows.

## Screenshots

<table>
  <tr>
    <td><img src="docs/screenshots/2-dispatch.png" alt="Dispatch timeline" /><br/><sub><b>Dispatch</b> — drag jobs from the backlog onto a technician's row</sub></td>
    <td><img src="docs/screenshots/3-work-order.png" alt="Work order" /><br/><sub><b>Work order</b> — estimate vs. actual economics and GP%</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/4-quote.png" alt="Quote" /><br/><sub><b>Quote</b> — tech draft to coordinator pricing to customer approval</sub></td>
    <td><img src="docs/screenshots/5-invoice-review.png" alt="Invoice review" /><br/><sub><b>Invoice review</b> — automatic pre-send checks</sub></td>
  </tr>
  <tr>
    <td colspan="2"><img src="docs/screenshots/6-today-dark.png" alt="Dark mode" /><br/><sub><b>Dark mode</b></sub></td>
  </tr>
</table>

## Feature map

| Area | What it does |
|---|---|
| **Today** | Role-specific queue, KPI tiles, margin alerts, company notices, today's schedule |
| **Dispatch** | Day/week resource timeline, backlog with least-loaded tech suggestion, weekly load bars, colour by status / urgency / contract type / business unit, skill rules, conflict detection |
| **Work orders** | New work order form (prefilled from equipment / QR), PO rules and card-on-file warnings, recent work at the site to catch duplicates; filter chips, derived status, GP% meter; tabs for roles, materials, time, invoices, history |
| **Quotes** | Follow-up reminders (no decision after N days, expiring, expired, stuck drafts); draft → price → send → approve → convert to WO, or to a maintenance profile when the quote is a PM proposal |
| **Invoices** | Review queue, approve and send, request changes, credit notes |
| **Contracts / Buildings** | Editable rates and markups (management), rates templates with "set all rates", new contract from template; sites, access notes, equipment; merge duplicate buildings |
| **Equipment** | Register with serials, refrigerant charge, filters and belts; service history; duplicate-serial check |
| **Maintenance** | Recurring PM profiles that generate the month's work orders into the backlog; annual fee increase on fixed-price profiles |
| **Price book** | Material costs by SKU/vendor, auto-fill on match, stale prices flagged; search every material line ever used |
| **Reports** | KPIs vs previous period, hours structure, technician performance, billing pipeline in dollars, maintenance health (PM done on time); revenue, GP%, request-to-scheduled time, quote win rate, tech load, jobs below margin; per-contract report and payroll hours CSV |
| **Organizations / People** | Parent/child hierarchy with roll-up, contact cards, printable statements with aging, merge duplicates |
| **Documents** | Printable PDF quotes, field reports and invoices (optional labour & material detail), statements |
| **Search** | ⌘K quick search; advanced search over every field with a shareable URL and CSV |
| **Follow-up** | Watch a record to be notified of changes; pending work on a unit shows on its next work order; note templates; quick date entry (t, +3, fri) |
| **Notes** | Public (shown on the customer portal), Pending (office queue on Today), Alert (banner on the work order); "updates since you last opened" |
| **Settings** | Taxes, GP% threshold, labour cost, company letterhead and payment terms, business units, GL codes, equipment pick-lists, note templates, user admin, activity log, 30-day usage metrics |
| **Knowledge base** | Safety procedures, site notes and project pages; office writes, techs read; articles tagged with a building name appear on its work orders |
| **Today (office)** | Technicians now (on site / next job / hours / open work, safety check-in alert), activity feed, pending notes |
| **Admin** | Staff records, logins with one-time temporary passwords (forced change at first sign-in), disable / reset / delete, last sign-in; one-way "go live" that removes demo data and demo logins |
| **Private notes** | Management-only notes the server never sends to anyone else, kept intact when others save the work order |
| **Multi-company (SaaS)** | Self-service sign-up with a 14-day trial; every company in its own workspace isolated by Postgres row-level security (enforced by the database for every query, verified by integration tests on a non-superuser role); plans with seat limits, read-only after trial/cancellation; platform-owner console (`PLATFORM_ADMINS`) to change plans and trials until online billing is connected |
| **Legal (drafts)** | Privacy policy and terms at /legal/privacy and /legal/terms — placeholders in [brackets], to be completed and reviewed by a lawyer |
| **Large history** | Sign-in loads only active work: open work orders, anything touched in the last 120 days (`ACTIVE_DAYS` on the API), unpaid invoices and reference data. Older work orders load on demand — by number, in equipment/customer/site history, in search and in long-range reports — and are kept in memory only. 6,000 archived work orders: 35 KB at sign-in instead of ~6 MB |
| **Offline field work** | Service worker caches the app; with no connection techs keep working (time, materials, notes, statuses, checklists, day close). Changes wait in an on-device outbox and sync on reconnect; if the office edited the same work order meanwhile, the device's edits are rebased onto it item by item instead of being lost |
| **Safe concurrent editing** | Work orders, invoices and contracts carry a version; a stale save is refused with who saved first, instead of silently overwriting |
| **Access** | Custom access groups on top of the six roles (14 permissions, enforced by the API); management can't lock itself out |
| **QuickBooks Online** | Invoice and customer import files in QBO's CSV format, with your date format, GST tax code and product/service names |
| **Team** | Hand off one role or all of a person's open work; techs take posted jobs from the pool; saved versions of every work order with restore |

Full list with exact counts: [docs/feature-catalog.md](docs/feature-catalog.md).

## Testing

`plenum-api`: `npm test` (business rules, portal, merge, permissions, private notes). Browser end-to-end scripts for every production wave: [e2e/README.md](e2e/README.md).

## Architecture

```
Next.js 15 (App Router, static export) ──► Netlify
        │
        ├─ Zustand store (persisted) ── local demo mode
        └─ NEXT_PUBLIC_API_URL set ──► plenum-api (REST)
                                       ├─ auth and roles
                                       ├─ optimistic updates with rollback
                                       └─ server-side filtering for the customer portal
```

Without `NEXT_PUBLIC_API_URL` the app runs entirely in the browser with fictional data (reset from the user menu). With it, the app requires sign-in, loads from the API, pushes every change back and rolls back if the server rejects it.

## Getting started

```bash
npm install
npm run dev     # http://localhost:3000 (local demo mode)
npm run build
```

## Design notes

- [docs/design-research.md](docs/design-research.md) — naming, colour and density decisions with sources
- [docs/spec-notes.md](docs/spec-notes.md) — workflow observations and open questions

## Roadmap

Accounting sync (QuickBooks / Sage) is the next integration; it is not built yet.

---

<div align="center">

Designed and built by [@Martikk](https://github.com/Martikk) · Live at **[plenum-fsm.netlify.app](https://plenum-fsm.netlify.app/)**

</div>
