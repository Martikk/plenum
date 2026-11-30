/**
 * What's new in Plenum — shown to users in the header ("What's new"). Newest first.
 * Add an entry with every release that changes what people see or do. Plain language, no internals;
 * `for` limits an entry to roles it matters to (omit = everyone).
 */
export type Audience = "office" | "tech" | "management";
export interface Release { date: string; title: string; items: string[]; for?: Audience[] }

export const CHANGELOG: Release[] = [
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
