"use client";
import { useEffect, useState } from "react";
import { RiskBrief } from "./project-lifecycle";
import Link from "next/link";
import {
  ArrowUpRight,
  ChevronRight,
  ClipboardList,
  CalendarDays,
  TriangleAlert,
} from "lucide-react";
import { siteLog, type SiteRecord } from "@/lib/api";
import { orderQueue, siteMaterialGroup } from "@/lib/purchasing";
import { nextAction, received } from "@/lib/project-desk";
import type { Project, WorkOrder } from "@/lib/types";
export function Decisions({ p, jobs }: { p: Project; jobs: WorkOrder[] }) {
  const [events, set] = useState<SiteRecord[]>(),
    [failed, fail] = useState(false),
    [selected, select] = useState(0);
  useEffect(() => {
    let live = true;
    const read = () =>
      siteLog(p.id)
        .then((x) => {
          if (live) {
            set(x.events);
            fail(false);
          }
        })
        .catch(() => {
          if (live) fail(true);
        });
    if (p.woIds.length) {
      void read();
      window.addEventListener("focus", read);
    } else set([]);
    return () => {
      live = false;
      window.removeEventListener("focus", read);
    };
  }, [p.id, p.woIds.length]);
  const day = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Vancouver",
  }).format(new Date());
  const link = (view: string) => "/projects?id=" + p.id + "&view=" + view;
  const list = Array.from(
    new Map((events || []).map((x) => [x.root, x])).values(),
  );
  const work = jobs.filter((w) => w.kind === "WO" && !w.voided),
    materials = work.flatMap((w) => w.materials),
    desk = p.desk || [];
  const parts = materials.filter((m) => m.qty !== 0 && !m.unitCost),
    hours = work.reduce(
      (a, w) => a + (p.importedCosts?.[w.id]?.zeroHours || 0),
      0,
    );
  const trades = new Set(
    materials
      .filter((m) => m.type === "Subtrade" && m.vendor)
      .map((m) => m.vendor!.trim().toLowerCase()),
  );
  const candidates = [...trades].filter(
    (v) => !p.trades?.some((t) => t.vendor.trim().toLowerCase() === v),
  );
  const equipment = desk.filter((x) => x.kind === "Equipment");
  const pending = equipment.filter(x => !received(x));
  const arrival = pending.filter(x=>x.eta).sort((a,b)=>a.eta!.localeCompare(b.eta!))[0];
  const undated = pending.filter(x=>!x.eta).length;
  const hints = list.filter(
    (x) =>
      x.kind === "Reference" &&
      /pump|equipment|fan coil|boiler|chiller|compressor|air handler/i.test(
        x.subject,
      ) &&
      !equipment.some(
        (e) => e.title.toLowerCase() === x.subject.toLowerCase(),
      ) &&
      !list.some((e) => e.kind === "Equipment" && e.subject === x.subject),
  );
  const queue: {
    title: string;
    detail: string;
    label: string;
    url: string;
    urgent: boolean;
  }[] = [];
  function add(
    title: string,
    detail: string,
    label: string,
    url: string,
    urgent = false,
  ) {
    queue.push({ title, detail, label, url, urgent });
  }
  if (jobs.length < p.woIds.length)
    add(
      "Partial work history",
      "Load the remaining orders before relying on these counts.",
      "Review work orders",
      link("Schedule"),
      true,
    );
  if (parts.length || hours)
    add(
      "Check direct costs",
      [
        parts.length && parts.length + " material lines without price",
        hours && hours + " imported hours at zero cost",
      ]
        .filter(Boolean)
        .join(" · ") +
        ". Profit is provisional until these entries are verified.",
      "Review cost lines",
      link("Site&panel=Controls"),
      true,
    );
  for (const r of list.filter((x) =>
    ["Blocked", "Requested", "Submitted", "Open", "Ready for PO", "Resolved"].includes(
      x.stage,
    ),
  ))
    add(
      r.subject,
      [r.stage, r.owner || "Owner missing", r.due || "No due date"].filter(Boolean).join(" · "),
      "Open site record",
      link("Site&panel=Log&record=" + r.root),
      r.stage === "Blocked" || (!!r.due && r.due < day),
    );
  for (const x of hints)
    add(
      "Verify " + x.subject,
      x.details + " · " + x.ref,
      "Prepare tracker entry",
      link("Delivery&source=" + x.root),
    );
  const missingIFC =
    !desk.some((x) => x.kind === "Link" && x.state === "IFC" && x.rev) &&
    !list.some(
      (x) =>
        x.kind === "Drawing" &&
        x.stage === "Issued" &&
        /\bIFC\b/i.test(x.subject) &&
        !list.some(
          (y) =>
            y.kind === "Drawing" &&
            x.wo === y.wo &&
            x.subject.toLowerCase() === y.subject.toLowerCase() &&
            y.root > x.root,
        ),
    );
  if(events && !failed && missingIFC)
    add(
      "Confirm the IFC revision",
      "A folder alone does not establish which revision the crew can use. Check the source, then issue the approved sheet.",
      "Review drawings",
      link("Site&panel=Drawings"),
    );
  if (candidates.length)
    add(
      candidates.length + " subcontractors to review",
      "Supplier names from actual lines. Confirm scope and ownership before creating packages.",
      "Review companies",
      link("Subtrades"),
    );
  if (!p.start || !p.due || !p.ownerId)
    add(
      "Complete project setup",
      [
        !p.ownerId && "Owner missing",
        !p.start && "Start missing",
        !p.due && "Finish missing",
      ]
        .filter(Boolean)
        .join(" · ") +
        ". Use Edit in the project header. Schedule risk is unknown.",
      "Review timeline",
      link("Timeline"),
    );
  const reminders = desk
    .flatMap((x) => {
      const a = nextAction(x, day);
      return a ? [{ ...a, x }] : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const { x, task, date } of reminders.filter((a) => a.date <= day))
    add(
      task,
      x.title + " · " + date,
      "Review record",
      link("Delivery&focus=" + encodeURIComponent(x.id)),
      date < day,
    );
  queue.sort((a, b) => Number(b.urgent) - Number(a.urgent));
  const current = queue[selected] || queue[0],
    pick = queue.indexOf(current);
  return (
    <div className="dv-decide">
      <div className="flex items-center gap-2 mb-2">
        <ClipboardList size={18} />
        <h2 className="font-semibold text-base">Needs attention</h2>
        <span className="text-ink-2 text-sm">{queue.length} checks</span>
        <Link
          className="ml-auto text-primary text-sm"
          href={link("Lookahead")}
        >
          3-week plan →
        </Link>
      </div>
      {failed ? (
        <p role="alert">Site records unavailable. Counts are incomplete.</p>
      ) : !events ? (
        <p role="status">Checking field records…</p>
      ) : null}
      <div className="dv-pair">
        <div className="dv-stack">
          {queue.map((q, i) => (
            <button key={i} aria-pressed={pick === i} onClick={() => select(i)}>
              {q.urgent ? (
                <TriangleAlert
                  aria-label="Review required"
                  size={16}
                  className="text-amber-600"
                />
              ) : (
                <span aria-hidden>·</span>
              )}
              <span>{q.title}</span>
              <ChevronRight size={15} />
            </button>
          ))}
          {!current && (
            <p>Check the schedule and latest site entries before closeout.</p>
          )}
        </div>
        {current && (
          <aside>
            <small>
              REVIEW · {pick + 1} / {queue.length}
            </small>
            <h3>{current.title}</h3>
            <p>{current.detail}</p>
            <Link className="btn btn-primary" href={current.url}>
              {current.label}
              <ArrowUpRight size={15} />
            </Link>
          </aside>
        )}
      </div>
      <div className="dv-rail">
        <Link href={"/purchasing?project=" + p.id}>
          <b>Purchasing</b>
          {materials.filter((m) => orderQueue(m) === "order").length} office
          lines ·{" "}
          {materials.filter((m) => siteMaterialGroup(m) === "To order").length}{" "}
          site materials
        </Link>
        <Link href={link("Delivery&focus=equipment")}>
          <b>Equipment</b>
          {arrival ? <>{arrival.title} · {arrival.eta! < day ? "Overdue" : arrival.confirmed ? "Confirmed ETA" : "Estimated"} {arrival.eta}</> : pending.length ? "Awaiting ETA" : equipment.length ? "No pending deliveries" : "Nothing tracked"}
          {undated > 0 && <> · {undated} without ETA</>}
          {hints.length > 0 && <> · {hints.length} to verify</>}
        </Link>
        <Link href={link("Site&panel=Drawings")}>
          <b>IFC drawings</b>
          {failed ? "Log unavailable" : !events ? "Checking…" : missingIFC ? "Confirm revision" : "Review recorded revision"}
        </Link>
        <Link href={link("Handover")}>
          <b>Maintenance</b>
          {p.handover ? "Handover configured" : "Plan not set"}
        </Link>
      </div>
      {reminders.length > 0 && (
        <div className="flex gap-2 items-center">
          <CalendarDays size={16} />
          Next follow-up · {reminders[0].date} · {reminders[0].task} ·{" "}
          {reminders[0].x.title}
        </div>
      )}
      <RiskBrief
        id={p.id}
        items={queue.map((x) => x.title + " · " + x.detail)}
      />
    </div>
  );
}
