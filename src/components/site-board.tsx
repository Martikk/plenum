"use client";
import { SiteLog } from "./site-log";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLookups, useStore } from "@/lib/store";
import { sourceTrades, tradeBalance } from "@/lib/trades";
import { received, safeURL } from "@/lib/project-desk";
import { apiEnabled, projectEvidence, type Evidence } from "@/lib/api";
import { siteMaterialGroup } from "@/lib/purchasing";
import type { Project, WorkOrder } from "@/lib/types";
import { HardHat, UsersRound } from "lucide-react";

const todayBC = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Vancouver" }).format(
    new Date(),
  );
export function DeskLinks({ id }: { id?: number }) {
  return (
    <nav className="flex gap-2 flex-wrap" aria-label="Project workspaces">
      <Link
        className="btn"
        href={
          id
            ? "/projects?id=" + id + "&view=Subtrades"
            : "/projects?desk=Subtrades"
        }
      >
        <UsersRound size={16} />
        Subtrades
      </Link>
      <Link
        className="btn"
        href={"/projects?desk=Foreman" + (id ? "&site=" + id : "")}
      >
        <HardHat size={16} />
        Foreman
      </Link>
    </nav>
  );
}
export function SiteBoard({ field }: { field: boolean }) {
  const s = useStore(),
    params = useSearchParams(),
    date = todayBC();
  const [search, set] = useState(""),
    [scope, filter] = useState(
      params.get("filter") || (field ? "Active" : "All"),
    );
  const site = s.projects.find((p) => p.id === Number(params.get("site")));
  const byId = new Map(s.workOrders.map((w) => [w.id, w]));
  const jobs = (p: Project) => p.woIds.flatMap((id) => byId.get(id) ?? []);
  const title = field ? "Foreman" : "Subtrades";
  const cards = s.projects
    .map((p) => {
      const work = jobs(p),
        source = sourceTrades(work.filter((w) => !w.voided)),
        trades = p.trades || [],
        actual = source.filter((x) => !x.quote),
        missing = actual.filter((x) => x.m.qty !== 0 && !x.m.unitCost);
      const active = !["Cancelled", "Done"].includes(p.status);
      const passed =
        (scope === "All" || scope === "Active" || p.status !== "Cancelled") &&
        (scope === "All" ||
          (scope === "Active" && active) ||
          (scope === "Unpriced" && missing.length) ||
          (scope === "Linked" && source.length) ||
          trades.some((t) => {
            const b = tradeBalance(t);
            return (
              (scope === "Due" && t.due <= date) ||
              (scope === "Alerts" && !!b.warning) ||
              (scope === "Held" && b.held > 0) ||
              (scope === "Payable" && b.payable > 0)
            );
          }));
      const match = [
        p.name,
        p.id,
        ...p.woIds,
        ...trades.flatMap((t) => [
          t.vendor,
          t.scope,
          ...(!field ? t.docs.map((d) => d.ref) : []),
        ]),
        ...source.flatMap(({ m }) => [
          m.vendor,
          m.item,
          ...(!field ? [m.orderRef, m.vendorInvoice] : []),
        ]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase());
      return {
        p,
        active,
        source,
        actual,
        missing,
        trades,
        work,
        show: passed && match,
      };
    })
    .filter((x) => x.show)
    .sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        b.missing.length - a.missing.length ||
        a.p.name.localeCompare(b.p.name),
    );
  return (
    <div className="space-y-4 site-board">
      <nav className="flex flex-wrap items-center gap-3">
        <Link className="text-primary" href="/projects">
          ← Projects
        </Link>
        {site && (
          <Link className="text-primary" href={"/projects?desk=" + title}>
            All {title} projects
          </Link>
        )}
        <Link
          className="btn btn-sm ml-auto"
          href={
            field
              ? site
                ? "/projects?id=" + site.id + "&view=Subtrades"
                : "/projects?desk=Subtrades"
              : "/projects?desk=Foreman"
          }
        >
          {field ? "Subtrades" : "Foreman"}
        </Link>
      </nav>
      {site && field ? (
        <FieldSite key={site.id} project={site} jobs={jobs(site)} />
      ) : (
        <>
          <header>
            <h1 className="text-2xl font-semibold">{title}</h1>
            <p className="text-ink-2">
              {field
                ? "Choose a site to check crew, deliveries, drawings and blockers."
                : "Packages track agreements. Linked estimate and work order lines are shown separately."}
            </p>
          </header>
          <div className="flex gap-2 flex-wrap items-center">
            <input
              type="search"
              aria-label="Search projects and subcontractors"
              className="field flex-1 min-w-48"
              value={search}
              onChange={(e) => set(e.target.value)}
              placeholder={
                field
                  ? "Project, contractor or WO"
                  : "Project, company, scope, WO, PO or bill"
              }
            />
            <select
              className="field !w-auto"
              aria-label="Project list filter"
              value={scope}
              onChange={(e) => filter(e.target.value)}
            >
              {(field
                ? ["Active", "All"]
                : [
                    "All",
                    "Active",
                    "Linked",
                    "Unpriced",
                    "Due",
                    "Alerts",
                    "Held",
                    "Payable",
                  ]
              ).map((k) => (
                <option value={k} key={k}>
                  {k === "Unpriced"
                    ? "Unpriced actuals"
                    : k === "Linked"
                      ? "With source lines"
                      : k}
                </option>
              ))}
            </select>
            <span>{cards.length} projects</span>
          </div>
          {!cards.length && <p>No matches. Try All or clear your search.</p>}
          <div className="card divide-y divide-line">
            {cards.map(({ p, work, source, actual, missing, trades }) => {
              const open = work.filter(
                (w) => w.kind === "WO" && !w.closed && !w.voided,
              );
              return (
                <Link
                  key={p.id}
                  href={
                    field
                      ? "/projects?desk=Foreman&site=" + p.id
                      : "/projects?id=" + p.id + "&view=Subtrades"
                  }
                  className="site-row hover:bg-primary-soft"
                >
                  <div>
                    <strong className="text-primary">{p.name} →</strong>
                    <small>
                      {p.status} · {trades.length} packages · {source.length}{" "}
                      linked lines
                    </small>
                  </div>
                  <div>
                    {field
                      ? open.length +
                        " open jobs · " +
                        open.filter((w) => w.onHold).length +
                        " on hold"
                      : actual.length +
                        " actual · " +
                        (source.length - actual.length) +
                        " estimate"}
                    <small>
                      {[
                        ...new Set(
                          [
                            ...trades.map((t) => t.vendor),
                            ...source.map((x) => x.m.vendor),
                          ].filter(Boolean),
                        ),
                      ]
                        .slice(0, 3)
                        .join(" · ") || "No contractor identified"}
                    </small>
                  </div>
                  <div>
                    {field
                      ? s.tasks.filter(
                          (t) => !t.done && t.woId && p.woIds.includes(t.woId),
                        ).length + " open tasks"
                      : missing.length + " actuals to price"}
                    <small>
                      {work.length !== p.woIds.length
                        ? "Linked records incomplete"
                        : trades.filter((t) => t.due <= date).length +
                          " package actions due"}
                    </small>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
function FieldSite({
  project: p,
  jobs,
}: {
  project: Project;
  jobs: WorkOrder[];
}) {
  const s = useStore(),
    l = useLookups(),
    day = todayBC(),
    [section, pick] = useState("Site"),
    [notice, note] = useState("");
  const work = jobs.filter((w) => w.kind === "WO" && !w.voided),
    open = work.filter((w) => !w.closed);
  const pickSection = (x: string) => {
    pick(x);
    const url = new URL(location.href);
    url.searchParams.set("section", x);
    url.searchParams.delete("panel");
    history.pushState(null, "", url);
  };
  const params = useSearchParams();
  useEffect(() => {
    const x = params.get("section");
    pick(
      x &&
        [
          "Site",
          "Field log",
          "Subtrades",
          "Deliveries",
          "Drawings",
          "Tasks",
        ].includes(x)
        ? x
        : "Site",
    );
  }, [params]);
  const docs = (p.desk || []).filter(
    (x) => x.kind === "Link" && !["Contract", "Tender"].includes(x.state),
  );
  const equipment = (p.desk || []).filter(
    (x) => x.kind === "Equipment" && !received(x),
  );
  const parts = open.flatMap((w) =>
    w.materials.flatMap((m) => {
      const group = siteMaterialGroup(m);
      return group ? [{ w, m, group }] : [];
    }),
  );
  const tasks = s.tasks.filter(
    (t) => t.woId && p.woIds.includes(t.woId) && !t.done,
  );
  const lines = sourceTrades(work).filter((x) => !x.quote);
  const holds = open.filter((w) => w.onHold);
  return (
    <>
      <header>
        <small>Foreman · {day} · Vancouver</small>
        <h1 className="text-2xl font-semibold">{p.name}</h1>
        <p>
          Project lead · {l.person(p.ownerId)?.name || "Unassigned"} ·{" "}
          {open.length} open {open.length===1?"job":"jobs"} · {holds.length} on hold
        </p>
      </header>
      {jobs.length !== p.woIds.length && (
        <p role="alert" className="review-note">
          Some linked jobs are unavailable. Check the full project before
          dispatch.
        </p>
      )}
      <nav className="flex flex-wrap gap-2">
        {[
          "Site",
          "Field log",
          "Subtrades",
          "Deliveries",
          "Drawings",
          "Tasks",
        ].map((x) => (
          <button
            key={x}
            className={"btn " + (section === x ? "btn-primary" : "")}
            aria-pressed={section === x}
            onClick={() => pickSection(x)}
          >
            {x}
          </button>
        ))}
      </nav>
      {section === "Field log" && <SiteLog id={p.id} field preview />}
      {section === "Site" && (
        <>
          <div className="card p-4 space-y-2">
            <h2>Today on site</h2>
            {open.slice(0, 2).map((w) => (
              <p key={w.id}>
                <strong>
                  #{w.id} · {l.building(w.buildingId)?.address}
                </strong>
                <br />
                {w.customerRequest?.replaceAll("**", "").slice(0, 200)}
              </p>
            ))}
            <div className="flex flex-wrap gap-2">
              <button
                className="btn btn-primary"
                onClick={() => pickSection("Field log")}
              >
                Open field log
              </button>
              <button className="btn" onClick={() => pickSection("Drawings")}>
                Check IFC
              </button>
            </div>
            {holds.map((w) => (
              <Link
                key={w.id}
                href={"/work-orders/view?id=" + w.id}
                className="block text-primary"
              >
                On hold · #{w.id} {w.name} →
              </Link>
            ))}
            {p.milestones
              .filter((m) => !m.done)
              .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"))
              .slice(0, 4)
              .map((m) => (
                <p key={m.id}>
                  {m.due || "Date needed"} · {m.text} ·{" "}
                  {l.person(m.ownerId)?.name || "Unassigned"}
                </p>
              ))}
            <button className="btn" onClick={() => pickSection("Tasks")}>
              {tasks.length} open tasks · Report blocker
            </button>
            <button className="btn" onClick={() => pickSection("Deliveries")}>
              {equipment.length
                ? equipment.length + " tracked"
                : "Equipment unconfirmed"}{" "}
              · {parts.filter((x) => x.group === "To order").length} to order
            </button>
            <Link
              className="btn"
              href={"/dispatch?project=" + p.id + "&date=" + day}
            >
              Crew schedule →
            </Link>
          </div>
          {!open.length && <p>No open work orders.</p>}
          {open.map((w) => (
            <article className="card p-4 space-y-2" key={w.id}>
              <h2>
                #{w.id} · {w.name}
              </h2>
              <p>{l.building(w.buildingId)?.address}</p>
              <p>{w.customerRequest?.replaceAll("**", "")}</p>
              {w.internalInstructions && (
                <p className="review-note">{w.internalInstructions}</p>
              )}
              {w.roles
                .filter(
                  (r) =>
                    !r.quoteOnly &&
                    !["Complete", "Declined"].includes(r.status),
                )
                .map((r) => (
                  <p key={r.id}>
                    {l.person(r.personId)?.name || "Unassigned"} · {r.type} ·{" "}
                    {r.start
                      ? new Date(r.start).toLocaleString("en-CA", {
                          timeZone: "America/Vancouver",
                        })
                      : "Unscheduled"}{" "}
                    · {r.status} {r.instruction}
                  </p>
                ))}
              <div className="flex gap-2 flex-wrap">
                {Object.entries({
                  overview: "Open job",
                  roles: "Crew",
                  materials: "Materials",
                  time: "Time",
                  files: "Photos & files",
                }).map(([k, label]) => (
                  <Link
                    key={k}
                    className="btn"
                    href={"/work-orders/view?id=" + w.id + "&tab=" + k}
                  >
                    {label}
                  </Link>
                ))}
              </div>
            </article>
          ))}
        </>
      )}
      {section === "Subtrades" && (
        <article className="card p-4 space-y-3">
          <h2>Contractor actions</h2>
          {!p.trades?.length && (
            <p>
              No formal packages. Verify attendance with the project manager.
            </p>
          )}
          {p.trades?.map((t) => (
            <div key={t.id}>
              <strong>
                {t.vendor} · {t.scope}
              </strong>
              <p>
                {t.next} · {t.due} · {l.person(t.owner)?.name || "Unassigned"}
              </p>
            </div>
          ))}
          <h2>Work order references · {lines.length}</h2>
          <p>These lines do not confirm attendance.</p>
          {lines.map(({ wo, m }) => (
            <Link
              className="block text-primary"
              href={
                "/work-orders/view?id=" +
                wo +
                "&tab=materials&grid=1&material=" +
                m.id
              }
              key={wo + "-" + m.id}
            >
              #{wo} · {m.vendor || "Unknown company"} · {m.item} →
            </Link>
          ))}
        </article>
      )}
      {section === "Deliveries" && (
        <article className="card p-4 space-y-3">
          <h2>Equipment and materials</h2>
          {!parts.length && !equipment.length && (
            <p>No pending deliveries recorded.</p>
          )}
          {equipment.map((x) => (
            <p key={x.id}>
              <strong>{x.title}</strong> · Needed {x.required || "unknown"} ·
              ETA {x.eta || "request from supplier"} · {x.party}
            </p>
          ))}
          {(
            [
              "On order",
              "Pickup",
              "To order",
              "Verify before ordering",
              "Check quantity",
              "Returns",
            ] as const
          ).map((group) => {
            const entries = parts.filter((x) => x.group === group);
            if (!entries.length) return null;
            return (
              <section key={group} className="border-t border-line pt-3">
                <h3 className="font-semibold">
                  {group} · {entries.length}
                </h3>
                {entries.map(({ w, m }) => (
                  <Link
                    key={w.id + "-" + m.id}
                    className="block text-primary py-2"
                    href={
                      "/work-orders/view?id=" +
                      w.id +
                      "&tab=materials&grid=1&material=" +
                      m.id
                    }
                  >
                    #{w.id} · {m.qty !== 0 ? Math.abs(m.qty) + " × " : ""}
                    {m.item} {m.vendor && " · " + m.vendor}{" "}
                    {group === "On order" && " · ETA " + (m.eta || "unknown")}
                  </Link>
                ))}
              </section>
            );
          })}
        </article>
      )}
      {section === "Drawings" && (
        <article className="card p-4 space-y-3">
          <h2>IFC and site links</h2>
          {apiEnabled && <DrawingSources project={p.id} />}
          {!docs.some((x) => x.state === "IFC") && (
            <p>
              No IFC revision pinned. Confirm the current revision with the PM.
            </p>
          )}
          {docs.map((x) => (
            <div key={x.id}>
              {x.state} · {x.title} · Rev {x.rev || "unknown"}{" "}
              {x.url && safeURL(x.url) && (
                <a
                  className="text-primary"
                  href={x.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open ↗
                </a>
              )}
            </div>
          ))}
          <Link
            className="btn"
            href={"/projects?id=" + p.id + "&view=Documents"}
          >
            Project documents →
          </Link>
        </article>
      )}
      {section === "Tasks" && (
        <article className="card p-4 space-y-3">
          <h2>Open tasks · {tasks.length}</h2>
          {tasks.map((t) => (
            <label className="block" key={t.id}>
              <input
                type="checkbox"
                checked={t.done}
                onChange={() => s.saveTask({ ...t, done: true })}
              />{" "}
              {t.text} · {l.person(t.assigneeId)?.name || "Unassigned"} ·{" "}
              {t.due || "No date"} · #{t.woId}
            </label>
          ))}
          {!!open.length && (
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const text = String(f.get("text")).trim();
                if (!text) return;
                s.saveTask({
                  text: "Site blocker · " + text,
                  woId: Number(f.get("job")),
                  assigneeId: Number(f.get("owner")),
                  due: String(f.get("due")),
                  done: false,
                });
                note("Added to project tasks. Check sync status.");
                e.currentTarget.reset();
              }}
            >
              <h2>Report a blocker</h2>
              <input
                className="field"
                name="text"
                placeholder="What is holding up the crew?"
                required
                maxLength={200}
                aria-label="Blocker"
              />
              <select
                required
                className="field"
                name="job"
                aria-label="Work order"
              >
                {open.map((w) => (
                  <option key={w.id} value={w.id}>
                    #{w.id} · {w.name}
                  </option>
                ))}
              </select>
              <select
                required
                defaultValue={p.ownerId || ""}
                name="owner"
                className="field"
                aria-label="Assign to"
              >
                <option value="">Choose owner</option>
                {s.people
                  .filter((x) => x.kind === "staff")
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
              </select>
              <input
                className="field"
                type="date"
                defaultValue={day}
                required
                name="due"
                aria-label="Due date"
              />
              <button className="btn btn-primary">Add task</button>
              <p role="status">{notice}</p>
            </form>
          )}
        </article>
      )}
    </>
  );
}

function DrawingSources({ project }: { project: number }) {
  const [links, show] = useState<Evidence[] | null>(null),
    [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    projectEvidence()
      .then((rows) => {
        if (active)
          show(
            rows.filter(
              (x) =>
                x.project === project &&
                x.source === "Dropbox" &&
                x.url &&
                safeURL(x.url) &&
                /\b(IFC|drawing[s]?|issued for construction|plans)\b/i.test(
                  [x.title, ...(x.files || [])].join(" "),
                ),
            ),
          );
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [project]);
  if (error)
    return (
      <p>Drawing references unavailable. Open Project documents to verify.</p>
    );
  if (!links) return <p>Checking project folders…</p>;
  if (!links.length) return null;
  return (
    <section className="space-y-2">
      <h3 className="font-semibold">
        Drawing folders · verify revision before use
      </h3>
      {links.map((x) => (
        <a
          className="block text-primary"
          key={x.id}
          href={x.url}
          target="_blank"
          rel="noreferrer"
        >
          {x.title} · Dropbox ↗
        </a>
      ))}
    </section>
  );
}
