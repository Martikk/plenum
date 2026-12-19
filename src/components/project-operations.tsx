"use client";
import {ProjectChecks} from "./project-checks";
import { Workspace, Workbook, Cash, Reviews } from "./workspace";
import { Decisions } from "./project-decisions";
import { SiteLog } from "./site-log";
import { useSearchParams } from "next/navigation";
import { DeliveryDesk } from "./delivery-desk";
import { Brief, FollowUps } from "./project-follow-ups";
import { Trades } from "./project-trades";
import { ProgressReport } from "./progress-report";
import { ProjectPDF } from "./project-pdf";
import { Resources } from "./resources";
import { ProjectInsights } from "./project-insights";
import { Financials } from "./financials";
import { SharedOffice } from "./shared-office";
import { Handover } from "./handover";
import { ProjectFeed } from "./project-feed";
import { ProjectRegister, ProjectTimeline } from "./project-controls";
import Link from "next/link";
import { useState } from "react";
import { useLookups, useStore } from "@/lib/store";
import { etaLate, fmtDateTime, materialStage, ymd } from "@/lib/logic";
import { orderQueue } from "@/lib/purchasing";
import type { Project, WorkOrder } from "@/lib/types";

export function ProjectOperations({
  project,
  jobs,
  edit,
}: {
  project: Project;
  jobs: WorkOrder[];
  edit: boolean;
}) {
  const s = useStore();
  const L = useLookups();
  const [draft, setDraft] = useState<{ text: string; id?: number }>({
    text: "",
  });
  const param = useSearchParams().get("view");
  const groups: Record<string, string[]> = edit
    ? {
        Overview: [
          "Overview",
          "Lookahead",
          "Workbook",
          "Checks",
          "Delivery",
          "Performance",
          "Follow-ups",
          "Reports",
          "Activity",
        ],
        Work: [
          "Schedule",
          "Timeline",
          "Resources",
          "Tasks",
          "Register",
          "O&M",
          "Handover",
        ],
        Site: ["Site"],
        Subtrades: ["Subtrades"],
        Purchasing: ["Procurement"],
        Finance: ["Financials","Cash flow"],
        Files: ["Documents", "Discussion","Reviews"],
      }
    : {
        Work: ["Schedule", "Timeline", "Resources", "Tasks", "Register"],
        Purchasing: ["Procurement"],
      };
  const initial =
    param && Object.values(groups).flat().includes(param)
      ? param
      : edit
        ? "Overview"
        : "Schedule";
  const view = initial;
  function setView(name: string) {
    const url = new URL(location.href);
    url.searchParams.set("view", name);
    for (const key of ["ticket", "entry", "panel", "source", "focus", "record", "vendor", "area"])
      url.searchParams.delete(key);
    history.pushState(null, "", url);
  }
  const activeGroup =
    Object.keys(groups).find((k) => groups[k].includes(view)) ||
    Object.keys(groups)[0];
  const profiles = s.profiles.filter((x) =>
    x.handoverKey?.startsWith(project.id + "-"),
  );
  const visitsPM = s.workOrders.filter((w) =>
    profiles.some((x) => x.id === w.profileId),
  );
  const site =
    jobs[0]?.buildingId ??
    s.buildings.find((b) => b.orgId === project.orgId && !b.inactive)?.id;
  const bills = s.invoices.filter(
    (i) => project.woIds.includes(i.woId) && i.status !== "Cancelled",
  );
  const [offset, setOffset] = useState(0);
  const visits = jobs
    .flatMap((w) =>
      w.kind === "WO"
        ? w.roles.flatMap((r) =>
            !r.quoteOnly && r.status !== "Declined" && r.start && Number.isFinite(Date.parse(r.start))
              ? [{ w, r, start: new Date(r.start), end: r.end && Date.parse(r.end)>Date.parse(r.start) ? new Date(r.end) : null }]
              : [],
          )
        : [],
    )
    .sort((a, b) => +a.start - +b.start);
  const parts = jobs.flatMap((w) =>
    w.kind === "WO"
      ? w.materials
          .filter(
            (m) =>
              orderQueue(m) === "order" ||
              materialStage(m) === "ordered" ||
              m.status === "Tech to Pickup",
          )
          .map((m) => ({ w, m }))
      : [],
  );
  const tasks = s.tasks.filter((t) => t.woId && project.woIds.includes(t.woId));
  const first = new Date();
  first.setDate(first.getDate() + offset);
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(first);
    day.setDate(first.getDate() + i);
    return ymd(day);
  });
  const href = (id: number) => `/work-orders/view?id=${id}`;
  return (
    <section className="card p-4 space-y-3" aria-label="Project operations">
      <div className="project-tabs">
        {Object.entries(groups).map(([name, children]) => (
          <button
            key={name}
            className="px-3 py-2"
            aria-pressed={activeGroup === name}
            onClick={() => setView(children[0])}
          >
            {name}
          </button>
        ))}
        <Link
          className="ml-auto text-primary"
          href={`/dispatch?project=${project.id}&date=${days[0]}`}
        >
          Open dispatch →
        </Link>
      </div>
      {(groups[activeGroup].length > 1 || activeGroup === "Purchasing") && (
        <nav className="project-subnav" aria-label={activeGroup + " sections"}>
          {groups[activeGroup].map((name) => (
            <button
              key={name}
              aria-pressed={view === name}
              onClick={() => setView(name)}
            >
              {name === "Overview" ? "Summary" : name}
            </button>
          ))}
        </nav>
      )}
      {edit&&view==="Lookahead"&&<Workspace p={project} jobs={jobs} open={setView}/>}
      {edit&&view==="Checks"&&<ProjectChecks key={project.id} p={project} jobs={jobs}/>}
      {edit&&view==="Workbook"&&<Workbook p={project} jobs={jobs} open={setView}/>}
      {edit&&view==="Cash flow"&&<Cash p={project} jobs={jobs} open={setView}/>}
      {edit&&view==="Reviews"&&<Reviews p={project}/>}
      {view !== "Tasks" &&
        tasks.some((t) => !t.done && t.text.startsWith("Site blocker · ")) && (
          <button
            className="review-note block w-full text-left"
            onClick={() => setView("Tasks")}
          >
            Review open site blockers (
            {
              tasks.filter(
                (t) => !t.done && t.text.startsWith("Site blocker · "),
              ).length
            }
            ) →
          </button>
        )}
      {edit && view === "Overview" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <h2 className="font-semibold mr-auto">Project overview</h2>
            <button className="btn btn-sm" onClick={()=>setView("Lookahead")}>Next 3 weeks</button>
            {!["Done", "Cancelled"].includes(project.status) && (
              <Link
                className="btn btn-primary btn-sm"
                href={
                  "/work-orders/new?project=" +
                  project.id +
                  (site ? "&building=" + site : "")
                }
              >
                + New work order
              </Link>
            )}
          </div>
          <Decisions key={project.id} p={project} jobs={jobs} />
          <details>
            <summary className="cursor-pointer text-primary py-2">
              Project briefing and linked records
            </summary>
            <Brief project={project} jobs={jobs} open={setView} />
            <div className="divide-y divide-line">
              {[
                [
                  "Schedule",
                  visits.length + " scheduled visits",
                  "Plan visits",
                ],
                [
                  "Procurement",
                  parts.length + " open purchase lines",
                  "Review parts",
                ],
                [
                  "Tasks",
                  tasks.filter((t) => !t.done).length + " open tasks",
                  "Assign work",
                ],
                ["Financials", bills.length + " invoices", "Review finances"],
                [
                  "Handover",
                  profiles.length
                    ? profiles.length +
                      " profiles · " +
                      visitsPM.length +
                      " visits"
                    : project.handover
                      ? "Ready for handover"
                      : "No maintenance plan",
                  "Manage maintenance",
                ],
              ].map(([key, detail, action]) => (
                <button
                  key={key}
                  className="flow-row"
                  onClick={() => setView(key)}
                >
                  <span>{detail}</span>
                  <span className="text-primary">{action} →</span>
                </button>
              ))}
            </div>
            {jobs
              .filter((w) => w.kind === "QO")
              .map((w) => (
                <Link
                  className="block text-primary"
                  key={w.id}
                  href={href(w.id)}
                >
                  Quote #{w.id} · {w.quoteStatus}
                </Link>
              ))}
            {bills.map((i) => (
              <Link
                key={i.id}
                className="block text-primary"
                href={"/invoices?open=" + i.id}
              >
                Invoice #{i.id} · {i.status} · WO #{i.woId}
              </Link>
            ))}
            {visitsPM.map((w) => (
              <Link key={w.id} className="block text-primary" href={href(w.id)}>
                Maintenance #{w.id} · {w.pmPeriod}
              </Link>
            ))}
          </details>
        </div>
      )}
      {edit && view === "Delivery" && (
        <DeliveryDesk project={project} jobs={jobs} open={setView} />
      )}
      {edit && view === "Performance" && (
        <ProjectInsights project={project} open={setView} />
      )}
      {jobs.length < project.woIds.length && (
        <p role="status">
          Some linked records are outside the loaded work history. Totals may be
          incomplete.
        </p>
      )}
      {edit && view === "Documents" && (
        <SharedOffice docs scope={"Project " + project.id} />
      )}
      {edit && (view === "Activity" || view === "Documents") && (
        <ProjectFeed
          key={project.id}
          project={project}
          jobs={jobs}
          documents={view === "Documents"}
          followUp={(text, id) => {
            setDraft({ text: text.slice(0, 200), id });
            setView("Tasks");
          }}
        />
      )}
      {view === "Resources" && <Resources project={project} edit={edit} />}
      {edit && view === "Financials" && <Financials project={project} />}
      {edit && view === "Handover" && (
        <Handover project={project} jobs={jobs} />
      )}
      {edit && view === "Discussion" && (
        <SharedOffice scope={"Project " + project.id} />
      )}
      {edit && view === "Reports" && <ProgressReport project={project} />}
      {edit && view === "Site" && (
        <SiteLog
          key={project.id}
          id={project.id}
          project={project}
          jobs={jobs}
        />
      )}
      {edit && view === "Subtrades" && <Trades project={project} jobs={jobs} />}
      {edit && (view === "Follow-ups" || view === "O&M") && (
        <FollowUps
          key={view}
          project={project}
          jobs={jobs}
          om={view === "O&M"}
        />
      )}
      {edit && (view === "Timeline" || view === "Schedule") && (
        <ProjectPDF project={project} visits={visits} />
      )}
      {view === "Timeline" && <ProjectTimeline project={project} edit={edit} />}
      {view === "Register" && <ProjectRegister project={project} edit={edit} />}
      {view === "Schedule" && (
        <>
          <div className="flex flex-wrap gap-2 items-center">
            <button
              className="btn btn-sm"
              onClick={() => setOffset(offset - 7)}
            >
              Previous week
            </button>
            <button className="btn btn-sm" onClick={() => setOffset(0)}>
              Today
            </button>
            <button
              className="btn btn-sm"
              onClick={() => setOffset(offset + 7)}
            >
              Next week
            </button>
            <span className="label">
              {days[0]} – {days[6]}
            </span>
          </div>
          <div className="overflow-auto">
            <div className="grid grid-cols-7 min-w-[770px] gap-1">
              {days.map((day) => (
                <div key={day} className="bg-sunken rounded p-1.5 space-y-1">
                  <Link
                    className="block font-medium text-primary"
                    href={`/dispatch?date=${day}&project=${project.id}`}
                  >
                    {new Date(day + "T12:00").toLocaleDateString("en-CA", {
                      weekday: "short",
                      day: "numeric",
                    })}
                  </Link>
                  {project.milestones
                    .filter((m) => m.due === day)
                    .map((m) => (
                      <div key={m.id} className="text-xs break-words">
                        {m.done ? "✓" : "◇"} {m.text}
                      </div>
                    ))}
                  {visits
                    .filter(
                      (v) =>
                        v.end ? ymd(v.start) <= day && ymd(new Date(+v.end - 1)) >= day : ymd(v.start) === day,
                    )
                    .map(({ w, r, start, end }, index) => (
                      <Link
                        className="block p-1 rounded bg-primary-soft text-primary text-xs"
                        key={w.id + "-" + (r.id ?? index)}
                        href={href(w.id)}
                      >
                        #{w.id} ·{" "}
                        {ymd(start) === day
                          ? start.toLocaleTimeString("en-GB", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "Continues"}
                        <br />
                        {L.person(r.personId)?.name || "Unassigned"}{!end && " · End unconfirmed"}
                        {parts.some((p) => p.w.id === w.id) &&
                          r.status !== "Complete" && (
                            <span
                              className="block"
                              style={{ color: "var(--warn)" }}
                            >
                              Check parts
                            </span>
                          )}
                      </Link>
                    ))}
                </div>
              ))}
            </div>
          </div>
          {visits.length === 0 && (
            <p className="text-ink-3">
              No visits scheduled on linked work orders.
            </p>
          )}
          {visits.length > 0 && (
            <details>
              <summary className="cursor-pointer">
                All scheduled visits ({visits.length})
              </summary>
              {visits.map(({ w, r, start, end }, index) => (
                <button
                  className="block text-primary py-1"
                  key={w.id + "-" + (r.id ?? index)}
                  onClick={() =>
                    setOffset(
                      (Date.parse(ymd(start)) - Date.parse(ymd(new Date()))) /
                        86400000,
                    )
                  }
                >
                  #{w.id} · {fmtDateTime(start.toISOString())} ·{" "}
                  {L.person(r.personId)?.name || "Unassigned"}{!end && " · End unconfirmed"}
                </button>
              ))}
            </details>
          )}
        </>
      )}
      {view === "Procurement" && (
        <>
          {edit && (
            <Link
              className="block text-primary"
              href={`/purchasing?project=${project.id}`}
            >
              Open project purchases →
            </Link>
          )}
          {!parts.length && <p>No outstanding parts on linked work orders.</p>}
          {parts.map(({ w, m }) => (
            <Link
              key={w.id + "-" + m.id}
              href={href(w.id)}
              className="block border-t border-line py-2"
            >
              <span className="text-primary">#{w.id}</span> · {m.qty} × {m.item}{" "}
              · {m.vendor || "Supplier pending"} · {m.status}
              {m.eta && (
                <span
                  style={{ color: etaLate(m) ? "var(--danger)" : undefined }}
                >
                  {" "}
                  · {etaLate(m) ? "Overdue" : "ETA"} {m.eta}
                </span>
              )}
            </Link>
          ))}
        </>
      )}
      {view === "Tasks" && (
        <>
          {edit && jobs.length > 0 && (
            <form
              className="flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const text = String(form.get("task")).trim();
                if (!text) return;
                s.saveTask({
                  text,
                  woId: Number(form.get("job")),
                  assigneeId: Number(form.get("owner")),
                  due: String(form.get("due")) || undefined,
                  done: false,
                });
                setDraft({ text: "" });
                e.currentTarget.reset();
              }}
            >
              <input
                name="task"
                value={draft.text}
                onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                className="field !w-56"
                aria-label="Task description"
                placeholder="New task"
                required
                maxLength={200}
              />
              <select
                name="job"
                value={draft.id ?? jobs[0]?.id}
                onChange={(e) =>
                  setDraft({ ...draft, id: Number(e.target.value) })
                }
                className="field !w-32"
                aria-label="Task work order"
              >
                {jobs.map((w) => (
                  <option key={w.id} value={w.id}>
                    #{w.id}
                  </option>
                ))}
              </select>
              <select
                name="owner"
                className="field !w-44"
                aria-label="Task owner"
                required
              >
                <option value="">Assign to…</option>
                {s.people
                  .filter((p) => p.kind === "staff")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
              <input
                type="date"
                name="due"
                className="field !w-40"
                aria-label="Task due date"
              />
              <button className="btn">Add task</button>
            </form>
          )}
          {!tasks.length && <p>No tasks on linked records.</p>}
          {tasks.map((t) => (
            <label key={t.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={t.done}
                disabled={!edit}
                onChange={() => s.saveTask({ ...t, done: !t.done })}
              />
              <span className={t.done ? "line-through" : ""}>{t.text}</span>
              <span className="label">
                #{t.woId} · {L.person(t.assigneeId)?.name} {t.due}
              </span>
            </label>
          ))}
        </>
      )}
    </section>
  );
}
