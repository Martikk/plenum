"use client";
import { useSearchParams } from "next/navigation";
import { Sources } from "./command-center";
import { Manuals, CompareDrawings } from "./project-tools";
import { materialStage } from "@/lib/logic";
import { chain, forecastDelay } from "@/lib/command";
import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  ExternalLink,
  PackageOpen,
  Link2,
  ArrowRight,
  Plus,
  X,
  Printer,
  TriangleAlert,
  Clock3,
} from "lucide-react";
import { useLookups, useStore, PERSONAS } from "@/lib/store";
import { projectAssistant } from "@/lib/api";
import {
  blank,
  deskError,
  extract,
  groups,
  nextAction,
  received,
  safeURL,
  shift,
  validDay,
  type Entry,
  type Kind,
} from "@/lib/project-desk";
import type { Project, WorkOrder } from "@/lib/types";
import { pending, sections, coverage, complete } from "@/lib/follow-ups";
import css from "./delivery-desk.module.css";
type Props = { project: Project; jobs: WorkOrder[]; open: (s: string) => void };
const types = Object.keys(groups) as Kind[];
const label = (k: Kind) =>
  (
    ({
      Link: "Project links",
      Equipment: "Equipment tracker",
      Package: "Procurement packages",
      Submittal: "Submittals",
      Warranty: "Warranties",
      Inspection: "Inspections",
      Rigging: "Crane & rigging",
      Shutdown: "Shutdowns",
      "Follow-up": "Message follow-ups",
      "Daily report": "Daily reports",
    }) as Partial<Record<Kind, string>>
  )[k] || k;
const order = (a?: string, b?: string) => (a || "z").localeCompare(b || "z");
const day = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Vancouver" }).format(
    new Date(),
  );
function modalTitle(x: Entry) {
  return (x.id ? "Update " : "Add ") + x.kind.toLowerCase();
}
function External({ x }: { x: Pick<Entry, "url" | "title" | "rev"> }) {
  return x.url && safeURL(x.url) ? (
    <a
      href={x.url}
      className="text-primary inline-flex items-center gap-1 break-all"
      target="_blank"
      rel="noreferrer"
    >
      {x.title} {x.rev && "· " + x.rev}
      <ExternalLink size={13} />
    </a>
  ) : (
    <>{x.title}</>
  );
}
function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      className={css.dialog}
    >
      <header>
        <strong>{title}</strong>
        <button
          type="button"
          aria-label="Close panel"
          onClick={close}
          className="btn btn-sm"
        >
          <X size={16} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function risks(p: Project, rows: Entry[], today: string) {
  const result: { item: Entry; text: string }[] = [];
  for (const x of rows) {
    const add = (text: string) => result.push({ item: x, text });
    if (x.kind === "Equipment" && !received(x)) {
      const m = p.milestones.find((t) => String(t.id) === x.milestone);
      if (!x.eta) add("No site ETA");
      else {
        if (x.eta < today) add("Delivery overdue");
        if (x.required && x.eta > x.required)
          add("ETA after site need · " + x.required);
        if (m && !m.done && (m.start || m.due) && x.eta > (m.start || m.due)!) {
          const after = new Set([m.id]);
          for (let i = 0; i < p.milestones.length; i++) {
            const before = after.size;
            for (const t of p.milestones)
              if (t.afterId && after.has(t.afterId) && !t.done) after.add(t.id);
            if (before === after.size) break;
          }
          add(
            "Schedule conflict · " +
              p.milestones
                .filter((t) => after.has(t.id))
                .map((t) => t.text)
                .join(" → "),
          );
        }
      }
      if (
        x.po &&
        !x.approval &&
        !rows.some(
          (t) =>
            t.parent === x.id &&
            t.kind === "Submittal" &&
            ["Approved", "Released"].includes(t.state),
        )
      )
        add("Verify approval before release");
    }
    if (x.kind === "Package" && x.budget && x.cost && +x.cost > +x.budget)
      add("Over package budget");
    if (["Blocked", "Failed", "Revise"].includes(x.state))
      add(x.state + " · " + x.kind);
  }
  return result;
}
const dates: Partial<Record<Kind, string>> = {
  Link: "Received",
  Equipment: "Order date",
  Package: "RFQ date",
  Submittal: "Submitted",
  Warranty: "Warranty expires",
  "Follow-up": "Message date",
  "Daily report": "Report date",
  Shutdown: "Shutdown date",
  Rigging: "Crane booking",
  Inspection: "Inspection date",
  Commissioning: "Startup date",
  "Site readiness": "Required by",
};
function Editor({
  project: p,
  jobs,
  initial,
  close,
  commit,
}: {
  project: Project;
  jobs: WorkOrder[];
  initial: Entry;
  close: () => void;
  commit: (x: Entry, message: string) => void;
}) {
  const s = useStore();
  const [x, set] = useState(initial),
    [err, error] = useState(""),
    [note, reason] = useState(""),
    [email, paste] = useState(""),
    [busy, wait] = useState(false),
    [suggest, suggested] = useState<Record<string, string>>({});
  const link = x.kind === "Link",
    unit = x.kind === "Equipment",
    pkg = x.kind === "Package";
  const rows = p.desk || [];
  const changed =
    link && initial.id && (initial.rev !== x.rev || initial.url !== x.url);
  const patch = (v: Partial<Entry>) => set((a) => ({ ...a, ...v }));
  function field(
    key: Exclude<keyof Entry, "history">,
    name: string,
    type = "text",
    req = false,
  ) {
    const props = {
      className: "field",
      value: x[key] || "",
      required: req,
      maxLength: type === "area" ? 4000 : key === "url" ? 2048 : 240,
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => patch({ [key]: e.target.value }),
    };
    return (
      <label
        key={key}
        className={type === "area" || key === "url" ? css.full : ""}
      >
        {name}
        {type === "area" ? (
          <textarea rows={3} {...props} />
        ) : (
          <input
            {...props}
            type={type}
            min={type === "number" ? 0 : undefined}
            step={type === "number" ? "0.01" : undefined}
          />
        )}
      </label>
    );
  }
  function check(key: "confirmed" | "push", title: string) {
    return (
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={!!x[key]}
          onChange={(e) => patch({ [key]: e.target.checked ? "yes" : "" })}
        />
        {title}
      </label>
    );
  }
  const choices = jobs
    .filter((w) => w.kind === "WO")
    .flatMap((w) => w.materials.map((m) => ({ w, m })));
  const offers = (x.offers || "")
    .split("\n")
    .map((l) => l.split("|").map((a) => a.trim()))
    .filter((a) => a[0]);
  async function analyze() {
    wait(true);
    error("");
    try {
      const a = await projectAssistant(p.id, "email", email);
      const v = JSON.parse(a.text.replace(/^```(?:json)?|```$/g, "").trim());
      suggested({
        eta: typeof v.eta === "string" && validDay(v.eta) ? v.eta : "",
        po: typeof v.po === "string" ? v.po : "",
        party: typeof v.party === "string" ? v.party : "",
        evidence:
          typeof v.evidence === "string" && email.includes(v.evidence)
            ? v.evidence
            : "",
      });
    } catch {
      error(
        "AI unavailable or reply invalid. Check the local suggestion or enter details manually.",
      );
    } finally {
      wait(false);
    }
  }
  const approval = rows.find(
    (a) =>
      a.kind === "Submittal" &&
      a.parent === x.id &&
      ["Approved", "Released"].includes(a.state),
  );
  return (
    <Dialog title={modalTitle(x)} close={close}>
      <form
        className="p-4 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const draft = { ...x, id: x.id || crypto.randomUUID() };
          if (x.kind === "Follow-up" && x.state === "Waiting" && !x.follow)
            return error("Set the next follow-up date.");
          if (changed) {
            draft.ack = "";
            if (!note.trim())
              return error("Describe the revision or link change.");
          }
          if (
            unit &&
            draft.po &&
            !approval &&
            !draft.approval &&
            draft.state !== "Planned" &&
            (!initial.id ||
              initial.po !== draft.po ||
              initial.state === "Planned")
          )
            return error(
              "Enter approval or exception reference before recording this PO.",
            );
          if (
            x.state !== initial.state ||
            x.eta !== initial.eta ||
            x.follow !== initial.follow
          ) {
            draft.checked = "";
            draft.snooze = "";
          }
          if (
            ["Submitted", "PO issued", "Quoting"].includes(x.state) &&
            (!initial.id || x.state !== initial.state)
          )
            draft.issued = x.date || day();
          const msg = deskError([draft]);
          if (msg) return error(msg);
          commit(draft, note.trim() || (!initial.id ? "Added" : "Updated"));
        }}
      >
        <div className={css.grid}>
          {field(
            "title",
            unit ? "Equipment tag / name" : link ? "Link name" : "Subject",
            "text",
            true,
          )}
          <label>
            {link ? "Category" : "Stage"}
            <select
              className="field"
              value={x.state}
              onChange={(e) => patch({ state: e.target.value })}
            >
              {groups[x.kind].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Responsible
            <select
              required
              className="field"
              value={x.owner || ""}
              onChange={(e) => patch({ owner: e.target.value })}
            >
              <option value="">Choose staff</option>
              {s.people
                .filter((a) => a.kind === "staff")
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
          {field("date", dates[x.kind] || "Date", "date")}
          {field(
            "url",
            link ? "Dropbox or document URL" : "Supporting document URL",
            "url",
            link,
          )}
          {link && (
            <>
              {field("rev", "Revision", "text", x.state === "IFC")}
              {field("review", "Reviewed by")}
              {initial.id && !changed && (
                <button
                  className="btn btn-sm"
                  type="button"
                  onClick={() =>
                    patch({
                      ack:
                        (s.people.find(
                          (a) => a.id === PERSONAS[s.persona].personId,
                        )?.name || "Office") +
                        " · " +
                        day() +
                        " · " +
                        (x.rev || "current"),
                    })
                  }
                >
                  Acknowledge this revision as me
                </button>
              )}
              <CompareDrawings />
              {!changed && field("ack", "Foreman acknowledgment reference")}
              {field("impact", "Cost and schedule impact", "area")}
            </>
          )}
          {field(
            "party",
            link ? "Provided by" : unit ? "Supplier" : "Waiting on / company",
          )}
          {!link && field("contact", "Contact")}
          {!link && !unit && (
            <label>
              Related equipment
              <select
                className="field"
                value={x.parent || ""}
                onChange={(e) => patch({ parent: e.target.value })}
              >
                <option value="">Project wide</option>
                {rows
                  .filter((a) => a.kind === "Equipment")
                  .map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.title}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {!link && (
            <label>
              Work order
              <select
                className="field"
                value={x.wo || ""}
                onChange={(e) => patch({ wo: e.target.value, material: "" })}
              >
                <option value="">Project wide</option>
                {jobs
                  .filter((w) => w.kind === "WO")
                  .map((w) => (
                    <option value={w.id} key={w.id}>
                      #{w.id}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {(unit || pkg) && (
            <>
              <label className={css.full}>
                Link existing material
                <select
                  className="field"
                  value={x.material ? x.wo + "-" + x.material : ""}
                  onChange={(e) => {
                    const t = choices.find(
                      ({ w, m }) => w.id + "-" + m.id === e.target.value,
                    );
                    if (!t) return patch({ material: "" });
                    const { w, m } = t;
                    patch({
                      wo: String(w.id),
                      material: String(m.id),
                      title: x.title || m.item,
                      party: m.vendor || x.party || "",
                      eta: m.eta || x.eta || "",
                      po: m.orderRef || x.po || "",
                      qty: String(m.qty),
                    });
                  }}
                >
                  <option value="">Select a line to prefill details</option>
                  {choices
                    .filter(({ w }) => !x.wo || String(w.id) === x.wo)
                    .map(({ w, m }) => (
                      <option key={w.id + "-" + m.id} value={w.id + "-" + m.id}>
                        #{w.id} · {m.item} · {m.orderRef || "Material " + m.id}
                      </option>
                    ))}
                </select>
              </label>
              {field("po", "PO reference")}
              {field("approval", "Approval / exception reference")}
              {unit && x.po && !approval && !x.approval && (
                <p className={css.full}>
                  No approved submittal linked. Confirm approval or record the
                  exception before releasing equipment.
                </p>
              )}
            </>
          )}
          {unit && (
            <>
              {field("model", "Manufacturer / model")}
              {field("serial", "Serial number")}
              {field("qty", "Quantity", "number")}
              {field("location", "Site / storage location")}
              {field("lead", "Lead time (days)", "number")}
              {field("required", "Required on site", "date")}
              {field("ship", "Estimated ship date", "date")}
              {field("eta", "Site ETA", "date")}
              {check("confirmed", "Supplier confirmed ETA")}
              {field("arrived", "Actual delivery", "date")}
              {field("tracking", "Carrier / tracking")}
              {field("proof", "Packing slip / photo reference")}
              {field("startup", "Startup", "date")}
              <label className={css.full}>
                Installation milestone
                <select
                  className="field"
                  value={x.milestone || ""}
                  onChange={(e) => patch({ milestone: e.target.value })}
                >
                  <option value="">No dependency</option>
                  {p.milestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.text} · {m.start || m.due}
                    </option>
                  ))}
                </select>
              </label>
              {field("evidence", "Supplier confirmation excerpt")}
            </>
          )}
          {pkg && (
            <>
              {field("budget", "Budget CAD", "number")}
              {field("cost", "Selected quote CAD", "number")}
              {field(
                "offers",
                "Supplier | CAD | lead time | exclusions — one bid per line",
                "area",
              )}
              {offers.map(([vendor, cost, lead, ex], i) => (
                <button
                  key={i}
                  type="button"
                  className={"btn " + css.full}
                  disabled={!cost || !/^\d+(\.\d{1,2})?$/.test(cost)}
                  onClick={() =>
                    patch({ party: vendor, cost, selected: vendor })
                  }
                >
                  {vendor} · {cost} CAD · {lead} · {ex}{" "}
                  {x.selected === vendor ? "✓" : "Select"}
                </button>
              ))}
              <small className={css.full}>
                Comparison only. Actual costs stay on the linked work order.
              </small>
            </>
          )}
          {x.kind === "Warranty" && field("startup", "Warranty starts", "date")}
          {[
            "Shutdown",
            "Rigging",
            "Inspection",
            "Commissioning",
            "Site readiness",
          ].includes(x.kind) && field("window", "Time window / access")}
          {pkg && <p className={css.full}>{chain(x, jobs)}</p>}
          {unit &&
            forecastDelay(p, x).map((d, i) => (
              <p key={i} className={css.full}>
                {d.name} · {d.before} → {d.after} (+{d.days} days, preview only)
              </p>
            ))}
          {!link && field("ref", "Reference / permit")}
          {field(
            "notes",
            x.kind === "Daily report"
              ? "Crew, hours, progress, blockers and next shift"
              : x.kind === "Site readiness"
                ? "Access, electrical, controls, storage and safety checks"
                : "Scope / details",
            "area",
          )}
          {field("follow", "Next follow-up", "date")}
          {check("push", "Push to owner when due")}
        </div>
        <small>
          Push requires company operations reminders and a subscribed device.
        </small>
        {unit && (
          <details>
            <summary className="cursor-pointer text-primary">
              Extract delivery details from email
            </summary>
            <textarea
              className="field mt-2"
              rows={4}
              maxLength={12000}
              aria-label="Supplier email"
              value={email}
              placeholder="Paste email · PO #123, ETA 2027-04-20"
              onChange={(e) => {
                paste(e.target.value);
                suggested(extract(e.target.value));
              }}
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={!email || busy}
              onClick={analyze}
            >
              Analyze with company AI
            </button>
            <p className="text-xs">
              Local detection uses explicit ISO dates. AI sends the pasted text
              to the configured provider only when clicked.
            </p>
            {Object.entries(suggest)
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <button
                  type="button"
                  key={k}
                  className="btn btn-sm"
                  onClick={() =>
                    patch({ [k]: v, ...(k === "eta" ? { confirmed: "" } : {}) })
                  }
                >
                  Use {k} · {v}
                </button>
              ))}
          </details>
        )}
        {initial.id && (
          <label>
            Update note
            <input
              className="field"
              maxLength={500}
              value={note}
              onChange={(e) => reason(e.target.value)}
              placeholder="Reason, supplier response or revision changes"
            />
          </label>
        )}
        {!!x.history.length && (
          <details>
            <summary>History · {x.history.length}</summary>
            {[...x.history].reverse().map((v, i) => (
              <p key={i} className="py-1 text-sm">
                {v.at.slice(0, 10)} · {v.by} · {v.event}{" "}
                {v.url && (
                  <External
                    x={{
                      title: i ? "Previous version" : "Saved version",
                      ...v,
                    }}
                  />
                )}
              </p>
            ))}
          </details>
        )}
        {err && (
          <p role="alert" className="text-red-500">
            {err}
          </p>
        )}
        <div className={css.actions}>
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn btn-primary">
            Save {x.kind.toLowerCase()}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function DeliveryDesk({ project: p, jobs, open }: Props) {
  const s = useStore(),
    L = useLookups(),
    today = day(),
    me = PERSONAS[s.persona].personId;
  const [tab, show] = useState("Today"),
    [edit, set] = useState<Entry>(),
    [err, error] = useState(""),
    [ai, answer] = useState("");
  const rows = p.desk || [],
    links = rows.filter((x) => x.kind === "Link"),
    units = rows.filter((x) => x.kind === "Equipment");
  const waiting = pending(p, today),
    alerts = risks(p, rows, today);
  const actions = rows
    .flatMap((x) => {
      const a = nextAction(x, today);
      return a ? [{ x, ...a }] : [];
    })
    .sort((a, b) => order(a.date, b.date));
  const incoming = units
    .filter((x) => !received(x))
    .sort((a, b) => order(a.eta, b.eta));
  const candidates = jobs
    .filter((w) => w.kind === "WO")
    .flatMap((w) =>
      w.materials
        .filter(
          (m) =>
            String(m.type) === "Equipment" &&
            !units.some(
              (x) => x.material === String(m.id) && x.wo === String(w.id),
            ),
        )
        .map((m) => ({ w, m })),
    );
  const source = Number(useSearchParams().get("source"));
  const preparedSource = useRef("");
  useEffect(() => {
    if (!source || preparedSource.current === p.id + "-" + source) return;
    let active = true;
    import("@/lib/api")
      .then((a) => a.siteLog(p.id))
      .then(({ events }) => {
        if (!active) return;
        const e = events.find(
          (x) => x.root === source && x.kind === "Reference",
        );
        if (!e) return;
        const w = jobs.find((w) => w.id === e.wo),
          m = w?.materials.find((m) => e.ref === "WO" + e.wo + "-" + m.id);
        preparedSource.current = p.id + "-" + source;
        set({
          ...blank("Equipment"),
          title: e.subject,
          wo: String(e.wo),
          material: m ? String(m.id) : "",
          party: m?.vendor || "",
          po: m?.orderRef || "",
          eta: m?.eta || "",
          notes: e.details,
          owner: String(p.ownerId || me),
        });
      })
      .catch(() => {
        if (active) error("Could not load the source record.");
      });
    return () => {
      active = false;
    };
  }, [source, p.id, jobs, me, p.ownerId]);
  const focus = useSearchParams().get("focus");
  const used = useRef("");
  useEffect(() => {
    if (!focus || used.current === focus) return;
    used.current = focus;
    if (focus === "equipment") show(label("Equipment"));
    const entry = p.desk?.find((v) => v.id === focus);
    if (entry) set(entry);
  }, [focus, p.desk]);
  const owner = (x: Entry) => L.person(Number(x.owner))?.name || "Check owner";
  const start = (kind: Kind, fields: Partial<Entry> = {}) =>
    set({ ...blank(kind), owner: String(p.ownerId || me), ...fields });
  function commit(x: Entry, message: string) {
    const old = rows.find((t) => t.id === x.id);
    if (old && old.history.length !== x.history.length)
      return error("This item changed. Reopen it before saving.");
    const event = [
      message,
      x.state,
      x.rev,
      x.eta && "ETA " + x.eta,
      x.po,
      owner(x),
      x.follow && "Next " + x.follow,
      x.snooze && "Deferred to " + x.snooze,
    ]
      .filter(Boolean)
      .join(" · ");
    const saved = {
      ...x,
      history: [
        ...x.history,
        {
          at: new Date().toISOString(),
          by: L.person(me)?.name || "Office",
          event,
          ...(x.url ? { url: x.url } : {}),
          ...(x.rev ? { rev: x.rev } : {}),
        },
      ],
    };
    const desk = old
      ? rows.map((t) => (t.id === x.id ? saved : t))
      : [...rows, saved];
    const problem = deskError(desk);
    if (problem) return error(problem);
    s.saveProject({ ...p, desk });
    set(undefined);
    error("");
    answer("");
    if (!old) show(label(x.kind));
  }
  const calendar = rows
    .flatMap((x) =>
      [
        ...(x.kind !== "Link" ? [[dates[x.kind], x.date]] : []),
        ["Ship", x.ship],
        ["Site ETA", x.eta],
        ["Needed", x.required],
        ["Received", x.arrived],
        [x.kind === "Warranty" ? "Warranty starts" : "Startup", x.startup],
      ].flatMap(([name, date]) => (date ? [{ x, name, date }] : [])),
    )
    .concat(
      actions
        .filter(({ x }) => x.kind === "Equipment")
        .map(({ x, date, task }) => ({ x, date, name: task })),
    )
    .sort((a, b) => order(a.date, b.date));
  async function review() {
    answer("Reviewing dates…");
    try {
      answer(
        (
          await projectAssistant(
            p.id,
            "risk",
            JSON.stringify({
              today,
              deadline: p.due,
              milestones: p.milestones.map(
                ({ id, start, due, afterId, done }) => ({
                  id,
                  start,
                  due,
                  afterId,
                  done,
                }),
              ),
              register: rows.map(
                (
                  { kind, state, eta, required, milestone, date, arrived },
                  i,
                ) => ({
                  row: i + 1,
                  kind,
                  state,
                  eta,
                  required,
                  milestone,
                  date,
                  arrived,
                }),
              ),
            }),
          )
        ).text,
      );
    } catch {
      answer("AI unavailable. Local checks remain active.");
    }
  }
  function report(om: boolean) {
    const win = window.open("", "_blank");
    if (!win) return error("Allow pop-ups to print the report.");
    const doc = win.document;
    doc.title = p.name + (om ? " · O&M" : " · Brief");
    const line = (text: string, tag = "p") => {
      const el = doc.createElement(tag);
      el.textContent = text;
      doc.body.append(el);
    };
    line(doc.title, "h1");
    line(
      [today, p.status, L.person(p.ownerId)?.name, p.due]
        .filter(Boolean)
        .join(" · "),
    );
    if (om) {
      for (const category of sections) {
        const list = (p.followUps || []).filter(
          (a) => a.om && a.category === category,
        );
        line(
          category +
            " — " +
            (!list.length
              ? "Missing"
              : list.every(complete)
                ? "Complete"
                : "Pending"),
          "h2",
        );
        for (const v of list)
          line(
            [v.subject, v.status, v.ref, v.source].filter(Boolean).join(" · "),
          );
      }
    } else {
      line(p.wiki || p.description || "");
      for (const t of p.milestones)
        line(
          [t.done ? "Done" : "Planned", t.text, t.start, t.due]
            .filter(Boolean)
            .join(" · "),
        );
      for (const v of p.register || [])
        line([v.kind, v.text, v.state, v.due].filter(Boolean).join(" · "));
      for (const { item, text } of alerts) line(item.title + " · " + text);
      for (const { x, date, task } of actions)
        line([date, task, x.title, owner(x)].join(" · "));
      for (const { x } of waiting)
        line([x.due, x.party, x.subject].join(" · "));
    }
    for (const x of rows.filter(
      (x) =>
        !om ||
        [
          "Link",
          "Equipment",
          "Commissioning",
          "Inspection",
          "Warranty",
        ].includes(x.kind),
    ))
      line(
        [
          x.kind,
          x.title,
          x.state,
          x.rev,
          x.model,
          x.serial,
          x.party,
          x.date,
          x.eta && "ETA " + x.eta,
          x.arrived,
          x.startup,
          x.ref,
          x.url,
        ]
          .filter(Boolean)
          .join(" · "),
      );
    doc.body.style.cssText =
      "font:14px/1.45 system-ui;overflow-wrap:anywhere;white-space:pre-wrap;margin:5%";
    win.print();
  }
  const kind = types.find((k) => label(k) === tab);
  const list = rows
    .filter((x) => x.kind === kind)
    .sort((a, b) => order(a.eta || a.date, b.eta || b.date));
  function row(x: Entry, detail: string, key: string, task = false) {
    return (
      <div key={key} className={css.row}>
        <div>
          <button
            type="button"
            className="text-primary font-semibold text-left"
            onClick={() => set(x)}
          >
            {x.title}
          </button>{" "}
          · {x.state}
          <div>
            {[
              x.party,
              owner(x),
              x.wo && "WO #" + x.wo,
              x.po && "PO " + x.po,
              rows.find((v) => v.id === x.parent)?.title,
            ]
              .filter(Boolean)
              .join(" · ")}
          </div>
        </div>
        <div>
          {detail} {x.url && <External x={{ ...x, title: "Open" }} />}
        </div>
        <div className="flex gap-1 flex-wrap">
          {task && (
            <>
              <button
                className="btn btn-sm"
                onClick={() =>
                  commit({ ...x, snooze: shift(today, 3) }, "Snoozed")
                }
              >
                +3 days
              </button>
              <button
                className="btn btn-sm"
                onClick={() =>
                  commit(
                    {
                      ...x,
                      checked: today,
                      follow: x.follow && x.follow <= today ? "" : x.follow,
                      snooze: shift(today, 1),
                    },
                    "Checked",
                  )
                }
              >
                Checked
              </button>
            </>
          )}
          <button className="btn btn-sm" onClick={() => set(x)}>
            Edit
          </button>
        </div>
      </div>
    );
  }
  const missingDates = !p.start || !p.due || incoming.some(x=>!x.eta || !x.required);
  const metrics = [
    ["Waiting on", actions.length + waiting.length, Clock3],
    ["Equipment tracker", incoming.length, PackageOpen],
    ["Calendar", calendar.filter((t) => t.date >= today).length, CalendarDays],
    ["Schedule risks", missingDates ? alerts.length ? alerts.length + " · partial" : "Unknown" : alerts.length, TriangleAlert],
  ] as const;
  return (
    <section className={css.desk}>
      <header>
        <div>
          <strong>Project dashboard</strong>
          <div className="text-xs">Vancouver · {today}</div>
        </div>
        <button className="btn btn-sm" onClick={() => start("Link")}>
          <Link2 size={15} /> Add link
        </button>
        <button
          className="btn btn-primary btn-sm"
          onClick={() => start("Equipment")}
        >
          <Plus size={15} /> Equipment
        </button>
      </header>
      <Sources p={p} start={start} />
      <Manuals p={p} />
      {!!links.length && (
        <div className={css.links}>
          {links.map((x) => (
            <span key={x.id}>
              {x.state} · <External x={x} />
            </span>
          ))}
        </div>
      )}
      <div className={css.stats}>
        {metrics.map(([name, count, Icon]) => (
          <button
            key={name}
            aria-pressed={tab === name}
            onClick={() => show(name)}
          >
            <Icon size={16} />
            {name}
            <b>{count}</b>
          </button>
        ))}
      </div>
      <nav>
        <button className="btn btn-sm" onClick={() => show("Today")}>
          Today
        </button>
        <select
          aria-label="Project register"
          className="field"
          value={kind ? tab : ""}
          onChange={(e) => show(e.target.value || "Today")}
        >
          <option value="">Browse registers</option>
          {types.map((k) => (
            <option value={label(k)} key={k}>
              {label(k)} ({rows.filter((x) => x.kind === k).length})
            </option>
          ))}
        </select>
        <button className="btn btn-sm" onClick={() => open("Register")}>
          RFIs & changes <ArrowRight size={13} />
        </button>
        <button className="btn btn-sm" onClick={() => report(false)}>
          <Printer size={14} /> Brief
        </button>
        <button className="btn btn-sm" onClick={() => report(true)}>
          O&M index · {coverage(p.followUps || [])}/{sections.length}
        </button>
      </nav>
      <div className={css.body}>
        <header>
          <strong>{tab}</strong>
          {kind && (
            <button className="btn btn-sm" onClick={() => start(kind)}>
              Add {kind.toLowerCase()}
            </button>
          )}
        </header>
        {err && <p role="alert">{err}</p>}
        {tab === "Today" && (
          <>
            {!links.length && (
              <button className="text-primary" onClick={() => start("Link")}>
                Attach IFC drawings or a Dropbox folder →
              </button>
            )}
            {incoming.length > 0 && (
              <details className="rounded-lg border border-line p-3">
                <summary className="cursor-pointer">
                  Equipment tracker · {incoming.length} open ·{" "}
                  {incoming.filter((x) => !x.eta).length} missing ETA ·{" "}
                  {
                    incoming.filter(
                      (x) => x.eta && x.required && x.eta > x.required,
                    ).length
                  }{" "}
                  after site date
                </summary>
                {incoming.map((x) => {
                  const next = nextAction(x, today);
                  const release =
                    x.required && Number(x.lead) > 0
                      ? shift(
                          x.required,
                          -Math.min(3650, Math.ceil(Number(x.lead))),
                        )
                      : null;
                  return (
                    <button
                      key={x.id}
                      onClick={() => set(x)}
                      className="block w-full border-t border-line py-3 text-left"
                    >
                      <strong className="text-primary">{x.title}</strong> ·{" "}
                      {owner(x) || "Unassigned"}
                      <span className="block">
                        Needed {x.required || "—"} · Order by {release || "—"} ·{" "}
                        {x.confirmed ? "Confirmed" : "Estimated"} ETA{" "}
                        {x.eta || "unknown"}
                      </span>
                      {next && (
                        <span
                          className="block"
                          style={{
                            color:
                              next.date < today ? "var(--danger)" : undefined,
                          }}
                        >
                          {next.task} · {next.date}
                        </span>
                      )}
                    </button>
                  );
                })}
              </details>
            )}
            {candidates.length > 0 && (
              <button
                className="text-primary"
                onClick={() => show(label("Equipment"))}
              >
                Review {candidates.length} equipment lines from work orders →
              </button>
            )}
            {alerts.slice(0, 2).map(({ item, text }, i) => (
              <button key={i} className="text-left" onClick={() => set(item)}>
                ⚠ {item.title} · {text}
              </button>
            ))}
            {!actions.length && !waiting.length && (
              <p>
                No pending follow-ups. Add equipment to track supplier
                confirmations and delivery dates.
              </p>
            )}
          </>
        )}
        {(tab === "Today" || tab === "Waiting on") && (
          <>
            {actions
              .slice(0, tab === "Today" ? 3 : undefined)
              .map(({ x, date, task }) =>
                row(
                  x,
                  (date < today ? "Overdue · " : "") + date + " · " + task,
                  x.id,
                  true,
                ),
              )}
            {waiting.slice(0, tab === "Today" ? 2 : undefined).map(({ x }) => (
              <button
                key={x.id}
                className="text-primary text-left"
                onClick={() => open(x.om ? "O&M" : "Follow-ups")}
              >
                {x.due} · {x.subject} · {x.party} →
              </button>
            ))}
            {tab !== "Today" && (
              <button
                className="text-primary"
                onClick={() => open("Follow-ups")}
              >
                Manage manual follow-ups →
              </button>
            )}
          </>
        )}
        {tab === "Calendar" &&
          (calendar.length ? (
            calendar.map(({ x, name, date }, i) =>
              row(x, date + " · " + name, String(i)),
            )
          ) : (
            <p>No delivery or site dates recorded.</p>
          ))}
        {tab === "Schedule risks" && (
          <>
            {missingDates && <p>Check project start and finish dates, equipment ETAs and required dates before relying on the risk count.</p>}
            {alerts.length ? (
              alerts.map(({ item, text }, i) => row(item, text, String(i)))
            ) : (
              !missingDates && <p>No conflicts detected in tracked records.</p>
            )}
            <nav>
              <button className="btn btn-sm" onClick={() => open("Timeline")}>
                View timeline
              </button>
              <button className="btn btn-sm" onClick={review}>
                Review dates with company AI
              </button>
            </nav>
            {ai && <p className="whitespace-pre-line">{ai}</p>}
          </>
        )}
        {kind &&
          list.map((x) =>
            row(
              x,
              [
                x.rev,
                x.model,
                x.date,
                x.eta && "ETA " + x.eta,
                x.confirmed && "Confirmed",
                x.arrived && "Received " + x.arrived,
                x.cost && "CAD " + x.cost,
                x.window,
                nextAction(x, today)?.task,
              ]
                .filter(Boolean)
                .join(" · "),
              x.id,
            ),
          )}
        {kind && !list.length && (
          <p>No {tab.toLowerCase()} records added here.</p>
        )}
        {kind === "Equipment" &&
          candidates.map(({ w, m }) => (
            <button
              key={w.id + "-" + m.id}
              className="text-left text-primary"
              onClick={() =>
                start("Equipment", {
                  title: m.item,
                  wo: String(w.id),
                  material: String(m.id),
                  party: m.vendor || L.org(m.vendorOrgId)?.name || "",
                  po: m.orderRef || "",
                  qty: String(m.qty),
                  eta: m.eta || "",
                  date: m.orderedAt?.slice(0, 10) || "",
                  arrived: m.received?.slice(0, 10) || "",
                  state:
                    materialStage(m) === "received" ? "Delivered" : "Planned",
                })
              }
            >
              Track · #{w.id} · {m.item} · {m.eta || "No ETA"} →
            </button>
          ))}
      </div>
      {edit && (
        <Editor
          project={p}
          jobs={jobs}
          initial={edit}
          close={() => {
            set(undefined);
            error("");
          }}
          commit={commit}
        />
      )}
    </section>
  );
}
