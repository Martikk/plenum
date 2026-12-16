"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import type { RoleStatus } from "@/lib/types";
import { PageHeader, RoleStatusBadge } from "@/components/ui";

type Step = string | [string, string]; // text, or [link text, href] at the start of the step
interface Task { title: string; steps: Step[][] }
interface Guide { key: string; label: string; intro: string; tasks: Task[] }

const L = (text: string, href: string): [string, string] => [text, href];
const GUIDES: Guide[] = [
  { key: "tech", label: "Technician", intro: "Everything you need on the phone: today's jobs, time, parts, readings and the customer's signature. Works offline — changes send when you're back in coverage.",
    tasks: [
      { title: "Start the day", steps: [[L("My jobs", "/my"), " lists today's visits in order. Tap a job for the address, access notes and what the customer asked for."], ["Confirm a visit the office asked you to confirm; set yourself Responding when you leave for site."], ["Lockbox or alarm codes: press Reveal on the job — they show for a minute and each look is logged."]] },
      { title: "On site", steps: [["Work through the unit tasks and readings; out-of-range readings are flagged."], ["Add parts: pick from the truck, or mark Tech to Order / Office to Order so purchasing sees it."], ["Take photos and add a note for anything the next tech should know."]] },
      { title: "Log time", steps: [["Use the quick hours on ", L("My jobs", "/my"), ". Overtime and call-out are split automatically by day and hours."]] },
      { title: "Found a problem?", steps: [["On the work order, ", L("Report issue", "/issues?new=1"), ": what's wrong, severity, the unit. Safety issues reach the office right away."]] },
      { title: "Finish", steps: [["Write what you did, set your role Complete, get the signature on the field report."], ["Close your day on ", L("My jobs", "/my"), " (hours and the safety check)."]] },
      { title: "Time off", steps: [["Request it under My time off on ", L("My jobs", "/my"), "; you'll get a notification when it's decided."]] },
    ] },
  { key: "dispatcher", label: "Dispatcher", intro: "Keep every job assigned, on time and with the right person.",
    tasks: [
      { title: "Schedule the backlog", steps: [[L("Dispatch", "/dispatch"), ": drag a job onto a tech's row, or press Schedule… on the card to pick tech, date, time and hours with the keyboard."], ["Filter the backlog by zone; the suggestion shows who has the lightest week with the right skill."]] },
      { title: "See the day on a map", steps: [[L("Assignments map", "/map"), " shows each tech's stops in order; Open route in Google Maps sends the whole day to the phone."]] },
      { title: "Time off and holidays", steps: [["Time off on Dispatch: approve or reject requests (you'll see clashes with booked work), add BC statutory holidays for the year."]] },
      { title: "Watch for problems", steps: [["Today shows unassigned and late work; ", L("Issues", "/issues"), " lists open deficiencies and complaints, safety first."]] },
    ] },
  { key: "coordinator", label: "Service coordinator", intro: "Quotes, parts and invoices — from the customer's request to the money in.",
    tasks: [
      { title: "Screens like in GamePlanPro", steps: [["Top right of Home, Schedule, Advanced search (the GPP Find screens, incl. Time Off, Procedures, User Activity, Equipment Types, Filters and Belts), Price book, Procedures, Issues and any list or record (work orders, quotes, buildings, organizations, people, contracts, equipment, invoices, projects, maintenance): Classic (GPP). Searches, tabs and field order as in GamePlanPro, for the whole app; the choice is remembered on this device."]] },
      { title: "Quote", steps: [[L("New quote", "/quotes/new"), ": site, request, hours and parts. Missing prices go to pricing; Send posts the quote to the customer portal."], ["Pick document text (scope, exclusions, terms) on the quote under Document text; defaults come from ", L("Settings", "/settings"), "."]] },
      { title: "Parts", steps: [[L("Purchasing", "/purchasing"), ": order what techs need, set the ETA, mark received; match supplier invoices and export bills for QuickBooks."]] },
      { title: "Invoice", steps: [["On the work order, Create invoice; progress billing and holdback are supported. Approved invoices export to QuickBooks."], ["When everything's billed, a manager closes the job with Close job (it lists anything still open)."]] },
      { title: "Projects", steps: [[L("Projects", "/projects"), " group related work orders with milestones, budget and a wiki page."]] },
      { title: "Site access codes", steps: [["On ", L("Buildings", "/buildings"), ", Access codes → Add: lockbox, alarm, gate codes. They're stored encrypted and never shown until someone presses Reveal."]] },
      { title: "Saved searches", steps: [["Save a search or a work-order view and choose whether to share it with the team; saved searches follow you to every device."]] },
    ] },
  { key: "manager", label: "Management", intro: "Margins, people and the rules of the system.",
    tasks: [
      { title: "Numbers", steps: [[L("Reports", "/reports"), ": margin, maintenance, sales and KPI history; ", L("Exports", "/exports"), " for accounting and inventory."]] },
      { title: "Close the month", steps: [["After the month is exported to accounting, ", L("Settings", "/settings"), " → Closed accounting period: close the books through the last day. Time and invoices in it are then locked; sent invoices can still be marked paid."]] },
      { title: "People and access", steps: [[L("Admin", "/admin"), ": user accounts, access groups, two-factor policy."]] },
      { title: "Company settings", steps: [[L("Settings", "/settings"), ": letterhead, business units, dispatch zones, GL codes, document templates."]] },
      { title: "Personal information requests", steps: [["Open the person on ", L("People", "/people"), " → Personal information: download their data, or remove a customer contact's details. See Privacy below."]] },
    ] },
  { key: "customer", label: "Customer (portal)", intro: "For strata managers and building contacts.",
    tasks: [
      { title: "Request service", steps: [["In the ", L("portal", "/portal"), ", New request: building, what's wrong, how urgent."]] },
      { title: "Quotes and reports", steps: [["Approve or decline quotes; download field reports and invoices."]] },
      { title: "Your data", steps: [["My data (top right) downloads what the company holds about you."]] },
    ] },
];

function Help() {
  const s = useStore(); const sp = useSearchParams();
  const fromPersona = s.persona === "tech" ? "tech" : s.persona === "dispatcher" ? "dispatcher" : s.persona === "coordinator" ? "coordinator" : "manager";
  const [k, setK] = useState(sp.get("role") ?? fromPersona);
  const g = GUIDES.find((x) => x.key === k) ?? GUIDES[0];
  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader title="Help" sub="Short guides for each role, plus accessibility and privacy." />
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Guide for">
        {GUIDES.map((x) => <button key={x.key} role="tab" aria-selected={x.key === g.key} aria-controls="guide" className={`btn ${x.key === g.key ? "btn-primary" : ""}`} onClick={() => setK(x.key)}>{x.label}</button>)}
      </div>
      <section id="guide" role="tabpanel" aria-label={`${g.label} guide`} className="card p-5 space-y-4">
        <p className="text-ink-2">{g.intro}</p>
        {g.tasks.map((t) => (
          <div key={t.title}>
            <h2 className="font-semibold mb-1">{t.title}</h2>
            {(() => { const step = (st: Step[], i: number) => st.map((part, j) => typeof part === "string" ? <span key={`${i}-${j}`}>{part}</span> : <Link key={`${i}-${j}`} className="text-primary" href={part[1]}>{part[0]}</Link>);
              return t.steps.length === 1 ? <p className="text-[14px]">{step(t.steps[0], 0)}</p> : <ol className="list-decimal pl-5 space-y-1 text-[14px]">{t.steps.map((st, i) => <li key={i}>{step(st, i)}</li>)}</ol>; })()}
          </div>))}
      </section>
      <section className="card p-5 space-y-2" aria-labelledby="train-h">
        <h2 id="train-h" className="font-semibold">Practice without touching real data</h2>
        <p className="text-[14px] text-ink-2">The demo company is a separate sandbox: sign in with a demo account (for example dispatch@plenum.demo) to try anything — scheduling, invoicing, closing jobs, email. Your company&apos;s data is kept apart by the database itself, and the demo can be reset to its starting state from the account menu at any time.</p>
      </section>
      <section className="card p-5 space-y-2" aria-labelledby="a11y-h">
        <h2 id="a11y-h" className="font-semibold">Accessibility</h2>
        <p className="text-[14px] text-ink-2">Plenum aims at WCAG 2.1 level AA. Every page is checked automatically (axe-core) in light and dark themes, and pages reflow to a 320-pixel-wide screen without sideways scrolling.</p>
        <ul className="list-disc pl-5 text-[14px] space-y-1">
          <li>Everything works from the keyboard. Scheduling, which uses drag and drop, also has a Schedule… form on each backlog card.</li>
          <li>Ctrl/⌘ K opens search; ? lists shortcuts.</li>
          <li>Light and dark themes follow your device, or choose one in the header.</li>
          <li>Status is never shown by colour alone: badges carry text, and links are underlined.</li>
        </ul>
        <p className="text-[13px] text-ink-3">Something hard to use? Tell your office administrator so it can be fixed.</p>
      </section>
      <section className="card p-5 space-y-2" aria-labelledby="roles-h">
        <h2 id="roles-h" className="font-semibold">Role statuses</h2>
        <p className="text-[14px] text-ink-2">Each person on a work order has a role (Primary Tech, Secondary Tech, Team Leader, contacts) with its own status. The work order&apos;s status follows its tech roles.</p>
        <dl className="grid sm:grid-cols-[10rem_1fr] gap-x-4 gap-y-2 text-[14px]">
          {ROLE_HELP.map(([st, what]) => <div key={st} className="contents"><dt><RoleStatusBadge s={st} size="sm" /></dt><dd className="text-ink-2">{what}</dd></div>)}
        </dl>
      </section>
      <section className="card p-5 space-y-2" aria-labelledby="privacy-h2">
        <h2 id="privacy-h2" className="font-semibold">Privacy (PIPEDA)</h2>
        <p className="text-[14px] text-ink-2">The company holds personal information about staff and customer contacts to do the work: names, contact details, assignments, time, notes and the activity log.</p>
        <ul className="list-disc pl-5 text-[14px] space-y-1">
          <li><b>Access:</b> anyone can download their own data from the account menu (customers: My data in the portal). Management can download anyone&apos;s from their People page.</li>
          <li><b>Correction:</b> ask the office; contact details are edited on the person&apos;s page.</li>
          <li><b>Removal:</b> management can remove a customer contact&apos;s personal details. Work history stays under “Former contact #”, and any remaining mentions in notes are listed for the office to edit. Staff records are kept as employment records.</li>
          <li>Every download and removal is recorded in the activity log. Passwords and two-factor secrets are never exported.</li>
        </ul>
      </section>
      <p className="text-[12px] text-ink-3 px-1">Plenum build {process.env.NEXT_PUBLIC_BUILD ?? "dev"}</p>
    </div>
  );
}

/** M-041: what each role status means (GPP Help › Role Statuses). */
const ROLE_HELP: [RoleStatus, string][] = [
  ["Holding", "Not given to anyone yet; waiting in the dispatch backlog."],
  ["Posted", "Offered to the techs' pool; any qualified tech can take it from My jobs."],
  ["Assigned", "Booked to a person and time. They can confirm the date with the customer."],
  ["Declined", "The person turned it down (with a reason); it goes back to the backlog."],
  ["Responding", "The tech is on the way or on site."],
  ["Incomplete", "The visit happened but the work isn't finished (parts, return visit)."],
  ["Complete", "The person's part is done. When every tech role is complete the work order is Complete and can be invoiced."],
];

export default function Page() { return <Suspense><Help /></Suspense>; }
