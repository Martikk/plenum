"use client";
import { useState } from "react";
import Link from "next/link";
import { useStore, useLookups } from "@/lib/store";
import { ymd, money2 } from "@/lib/logic";
import {
  complete,
  controls,
  coverage,
  deliveryChecks,
  pending,
  phases,
  safeSource,
  sections,
  type FollowUp,
} from "@/lib/follow-ups";
import { orderQueue } from "@/lib/purchasing";
import type { Project, WorkOrder } from "@/lib/types";
import { tradeTotals, sourceTrades } from "@/lib/trades";
import { Manual } from "./project-pdf";

type Props = { project: Project; jobs: WorkOrder[] };
export function Brief({
  project: p,
  jobs,
  open,
}: Props & { open: (s: string) => void }) {
  const today = ymd(new Date()),
    todo = pending(p, today),
    checks = jobs
      .filter((w) => w.kind === "WO")
      .flatMap((w) => w.materials)
      .filter((m) => orderQueue(m) === "verify").length;
  const L = useLookups(),
    linked = sourceTrades(jobs),
    t = tradeTotals(p.trades || []);
  const r = (p.register || [])
    .filter((x) => ["Open", "Submitted"].includes(x.state))
    .sort((a, b) => (a.due || "z").localeCompare(b.due || "z"));
  const next = [
    ...todo.map(({ x, missed }) => ({
      text: x.subject,
      owner: x.owner,
      due: missed ? x.promise : x.due,
      view: x.om ? "O&M" : "Follow-ups",
    })),
    ...(p.trades || []).map((t) => ({
      text: t.vendor + " · " + t.next,
      owner: t.owner,
      due: t.due,
      view: "Subtrades",
    })),
    ...r.map((x) => ({
      text: x.text,
      owner: x.ownerId,
      due: x.due,
      view: "Register",
    })),
  ]
    .sort((a, b) => (a.due || "z").localeCompare(b.due || "z"))
    .at(0);
  return (
    <div className="rounded-lg border border-line p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Project briefing</strong>
        <span className="text-ink-2">
          Lead · {L.person(p.ownerId)?.name || "Unassigned"}
        </span>
      </div>
      {next && (
        <button
          className="text-left break-words max-w-full"
          onClick={() => open(next.view)}
        >
          <span className="text-primary">Next review → </span>
          {next.text} · {L.person(next.owner)?.name || "Unassigned"} ·{" "}
          {next.due || "No date"}
        </button>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {[
          [
            "Follow-ups",
            todo.length + " open",
            todo.filter((x) => x.late || x.missed).length +
              " late · " +
              r.length +
              " register items",
          ],
          [
            "Subtrades",
            p.trades?.length
              ? money2(t.committed) + " awarded"
              : linked.length + " linked lines",
            p.trades?.length
              ? money2(t.billed) + " billed · " + t.flags + " alerts"
              : linked.filter((x) => !x.m.unitCost).length + " without price",
          ],
          [
            "O&M",
            coverage(p.followUps || []) + " / " + sections.length + " reviewed",
            "Closeout package",
          ],
          ["Procurement", checks + " to verify", "Check before reorder"],
        ].map(([view, n, d]) => (
          <button
            key={view}
            className="rounded-md bg-sunken text-left p-3 hover:text-primary break-words"
            onClick={() => open(view)}
          >
            <span className="text-primary text-sm">{view} →</span>
            <strong className="block my-1">{n}</strong>
            <span className="text-xs text-ink-2">{d}</span>
          </button>
        ))}
      </div>
      {!!checks && (
        <Link
          className="text-primary block"
          href={"/purchasing?tab=verify&project=" + p.id}
        >
          Review possible repeat purchases →
        </Link>
      )}
    </div>
  );
}
export function FollowUps({ project: p, jobs, om }: Props & { om: boolean }) {
  const s = useStore(),
    L = useLookups(),
    today = ymd(new Date());
  const all = p.followUps || [],
    rows = all.filter((x) => x.om === om);
  const [draft, edit] = useState<Partial<FollowUp> | null>(null),
    [error, fail] = useState(""),
    [query, find] = useState(""),
    [mode, set] = useState("All");
  const active = pending(p, today).filter((a) => a.x.om === om);
  const options = om ? sections : controls;
  const checks = deliveryChecks(jobs, today);
  const shown = [...active.map((a) => a.x), ...rows.filter(complete)].filter(
    (x) =>
      (mode === "All" ||
        (mode === "Open"
          ? !complete(x)
          : mode === "Late"
            ? active.some((a) => a.x === x && (a.late || a.missed))
            : complete(x))) &&
      [
        x.subject,
        x.category,
        x.party,
        x.ref,
        x.wo,
        L.person(x.owner)?.name,
        x.history.at(-1)?.note,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  function start(x: Partial<FollowUp>) {
    edit(x);
    fail("");
  }
  return (
    <div className="space-y-3">
      <div className="flex gap-3 justify-between flex-wrap">
        <div>
          <h2 className="font-semibold">
            {om ? "Operations & maintenance" : "Follow-ups"}
          </h2>
          <p className="text-ink-2">
            {om
              ? coverage(rows) +
                " of " +
                sections.length +
                " sections accepted or waived"
              : "Track decisions here. Only the financial register changes contract value."}
          </p>
        </div>
        {!draft && (
          <button className="btn btn-primary" onClick={() => start({})}>
            + {om ? "Add document" : "New follow-up"}
          </button>
        )}
      </div>
      {!draft && om && (
        <>
          <div className="grid sm:grid-cols-2 gap-1">
            {sections.map((c) => {
              const items = rows.filter((x) => x.category === c);
              return (
                <button
                  key={c}
                  className="p-2 rounded text-left bg-sunken"
                  onClick={() => {
                    if (items.length) {
                      find(c);
                      set("All");
                    } else start({ category: c, subject: c });
                  }}
                >
                  {!items.length ? "+ " : items.every(complete) ? "✓ " : "○ "}
                  {c}{" "}
                  <span className="text-ink-2">
                    {items.length ? items.length + " tracked" : "Missing"}
                  </span>
                </button>
              );
            })}
          </div>
          <Manual project={p} />
        </>
      )}
      {!draft && !om && (
        <>
          {checks.length > 0 && (
            <details>
              <summary className="cursor-pointer">
                Delivery checks · {checks.length}
              </summary>
              {checks.map((c, i) => (
                <button
                  key={i}
                  className="block text-left py-2 text-primary"
                  onClick={() =>
                    start({
                      ...c,
                      category: "Order & delivery",
                      subject: c.reason + " · " + c.item,
                      promise: c.eta,
                    })
                  }
                >
                  {c.reason} · #{c.wo} · {c.item} →
                </button>
              ))}
            </details>
          )}
          <details>
            <summary className="cursor-pointer">
              Open register items ·{" "}
              {
                (p.register || []).filter((x) =>
                  ["Open", "Submitted"].includes(x.state),
                ).length
              }
            </summary>
            {(p.register || [])
              .filter((x) => ["Open", "Submitted"].includes(x.state))
              .map((x) => (
                <div className="py-2 border-b border-line" key={x.id}>
                  <Link
                    className="text-primary"
                    href={
                      "/projects?id=" + p.id + "&view=Register&entry=" + x.id
                    }
                  >
                    {x.kind} #{x.id} →{" "}
                  </Link>
                  {x.text} · {x.due || "No date"} ·{" "}
                  {L.person(x.ownerId)?.name || "Unassigned"}
                </div>
              ))}
          </details>
        </>
      )}
      {draft && (
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 bg-sunken rounded-lg p-3"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget),
              v = (k: string) => String(data.get(k) || "").trim();
            if (!v("subject") || !v("note"))
              return fail("Enter the action and a dated update or decision.");
            if (v("source") && !safeSource(v("source")))
              return fail("Use a direct Gmail or Outlook HTTPS link.");
            if (v("confirmed") && !v("promise"))
              return fail("Enter the confirmed date.");
            if (v("status") === "Accepted" && !v("ref"))
              return fail(
                "Add the signed reference, document revision or confirmation ID.",
              );
            const item: FollowUp = {
              id: draft.id || crypto.randomUUID(),
              om,
              category: v("category"),
              subject: v("subject"),
              ref: v("ref"),
              owner: Number(v("owner")) || undefined,
              wo: Number(v("wo")) || undefined,
              party: v("party"),
              source: v("source"),
              promise: v("promise"),
              confirmed: !!v("confirmed"),
              due: v("due"),
              status: v("status"),
              history: [
                ...(draft.history || []),
                {
                  date: today,
                  note: v("note"),
                  status: v("status"),
                  ref: v("ref"),
                },
              ],
            };
            if (!complete(item) && !item.due)
              return fail("Set the next review date.");
            s.saveProject({
              ...p,
              followUps: [...all.filter((x) => x.id !== item.id), item],
            });
            edit(null);
            find("");
            set("All");
          }}
        >
          <label>
            Category
            <select
              name="category"
              defaultValue={draft.category}
              className="field"
            >
              {options.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-2">
            {om ? "Document / equipment" : "Next action"}
            <input
              className="field"
              name="subject"
              maxLength={300}
              defaultValue={draft.subject}
              required
            />
          </label>
          <label>
            Owner
            <select
              name="owner"
              className="field"
              defaultValue={draft.owner || p.ownerId || ""}
              required
            >
              <option value="">Choose staff</option>
              {s.people
                .filter((x) => x.kind === "staff")
                .map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Waiting on
            <input
              name="party"
              className="field"
              defaultValue={draft.party}
              maxLength={120}
            />
          </label>
          <label>
            Work order
            <select name="wo" className="field" defaultValue={draft.wo || ""}>
              <option value="">Project</option>
              {jobs
                .filter((x) => x.kind === "WO")
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    #{w.id}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Next review
            <input
              name="due"
              type="date"
              className="field"
              defaultValue={draft.due || today}
            />
          </label>
          <label>
            Promised date
            <input
              type="date"
              className="field"
              name="promise"
              defaultValue={draft.promise}
            />
          </label>
          <label className="self-center">
            <input
              type="checkbox"
              name="confirmed"
              defaultChecked={draft.confirmed}
            />{" "}
            Date confirmed in writing
          </label>
          <label>
            Status
            <select className="field" name="status" defaultValue={draft.status}>
              {phases.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Reference / revision
            <input
              name="ref"
              className="field"
              maxLength={120}
              defaultValue={draft.ref}
            />
          </label>
          <label>
            Email link (optional)
            <input
              type="url"
              name="source"
              className="field"
              defaultValue={draft.source}
              placeholder="Outlook or Gmail"
            />
          </label>
          <label className="col-span-full">
            Evidence / latest decision
            <textarea className="field" name="note" required maxLength={800} />
          </label>
          {error && (
            <p className="col-span-full" role="alert">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button className="btn btn-primary">Save update</button>
            <button type="button" className="btn" onClick={() => edit(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="flex gap-2">
        <input
          type="search"
          className="field min-w-0"
          aria-label="Search actions"
          placeholder="Search by company, owner, WO or reference"
          value={query}
          onChange={(e) => find(e.target.value)}
        />
        <select
          aria-label="Review status"
          className="field !w-32"
          value={mode}
          onChange={(e) => set(e.target.value)}
        >
          {["All", "Open", "Late", "Closed"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      {!shown.length && (
        <p className="text-ink-2">
          {rows.length ? "No matches." : "No entries yet."}
        </p>
      )}
      {shown.map((x) => (
        <div className="border-t border-line pt-3 break-words" key={x.id}>
          <div className="flex gap-2 justify-between">
            <strong>{x.subject}</strong>
            {!draft && (
              <button className="btn btn-sm" onClick={() => start(x)}>
                Update
              </button>
            )}
          </div>
          <p>
            {x.category} · {x.status} ·{" "}
            {L.person(x.owner)?.name || "Unassigned"}{" "}
            {x.party && "→ " + x.party} {x.ref}{" "}
            {x.wo && (
              <Link
                className="text-primary"
                href={"/work-orders/view?id=" + x.wo}
              >
                #{x.wo}
              </Link>
            )}
          </p>
          {!complete(x) && (
            <p className="text-primary">
              {x.due < today ? "Overdue" : "Review"} {x.due}{" "}
              {x.promise &&
                " · " +
                  (x.confirmed
                    ? x.promise < today
                      ? "Missed date"
                      : "Confirmed"
                    : "Tentative") +
                  " " +
                  x.promise}
            </p>
          )}
          <p>{x.history.at(-1)?.note}</p>
          {x.source && safeSource(x.source) && (
            <a
              className="text-primary"
              href={x.source}
              target="_blank"
              rel="noreferrer"
            >
              Open email ↗
            </a>
          )}
          <details>
            <summary className="cursor-pointer text-ink-2">
              History · {x.history.length}
            </summary>
            {x.history.map((h, i) => (
              <p key={i}>
                {h.date} · {h.status} · {h.ref} · {h.note}
              </p>
            ))}
          </details>
        </div>
      ))}
    </div>
  );
}

export function PortfolioActions() {
  const projects = useStore((s) => s.projects),
    L = useLookups(),
    today = ymd(new Date());
  const [q, find] = useState("");
  const rows = projects
    .filter((p) => p.status !== "Cancelled")
    .flatMap((p) => [
      ...pending(p, today).map(({ x, missed }) => ({
        p,
        action: x.subject,
        owner: x.owner,
        party: x.party,
        due: missed ? x.promise : x.due,
        view: x.om ? "O&M" : "Follow-ups",
      })),
      ...(p.trades || []).map((t) => ({
        p,
        action: t.next,
        party: t.vendor,
        owner: t.owner,
        due: t.due,
        view: "Subtrades",
      })),
      ...(p.register || [])
        .filter((x) => ["Open", "Submitted"].includes(x.state))
        .map((x) => ({
          p,
          action: x.text,
          party: x.kind,
          owner: x.ownerId,
          due: x.due || "",
          view: "Register",
          entry: x.id,
        })),
    ])
    .sort((a, b) => (a.due || "z").localeCompare(b.due || "z"));
  const match = rows.filter((r) =>
    [
      r.p.name,
      r.action,
      r.party,
      L.person(r.owner)?.name || "Unassigned",
      r.view,
    ]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <details className="card p-4">
      <summary className="cursor-pointer">
        <strong>Project actions</strong> ·{" "}
        {rows.filter((r) => r.due && r.due < today).length} late ·{" "}
        {rows.filter((r) => !r.owner).length} unassigned ·{" "}
        {rows.filter((r) => !r.due).length} without a date
      </summary>
      <input
        className="field my-3"
        type="search"
        placeholder="Project, owner, subtrade or action"
        aria-label="Find project actions"
        value={q}
        onChange={(e) => find(e.target.value)}
      />
      <div className="max-h-96 overflow-auto divide-y divide-line">
        {match.map((r, i) => (
          <Link
            key={i}
            className="block py-2 break-words"
            href={
              "/projects?id=" +
              r.p.id +
              "&view=" +
              encodeURIComponent(r.view) +
              ("entry" in r ? "&entry=" + r.entry : "")
            }
          >
            <span className="text-primary">
              {r.p.name} → {r.view}
            </span>{" "}
            · {L.person(r.owner)?.name || "Unassigned"} · {r.due || "No date"}
            <p>
              {r.party} · {r.action}
            </p>
          </Link>
        ))}
      </div>
    </details>
  );
}
