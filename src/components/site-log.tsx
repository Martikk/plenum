"use client";
import { useState, useEffect, useCallback } from "react";
import { siteLog, recordSite, logout, type SiteRecord } from "@/lib/api";
import { ymd } from "@/lib/logic";
import type { Project, WorkOrder } from "@/lib/types";
import {
  fieldScope,
  cacheSite,
  savePDF,
  readCache,
  pending,
  enqueue,
  transmit,
} from "@/lib/site-queue";
import { PurchaseDialog } from "./po-draft";
import { CompareDrawings } from "./project-tools";
import { TicketSign } from "./field-ticket";
import { SitePDF } from "./site-pdf";
import { CrewEntry } from "./crew-entry";
import { SiteOffice } from "./site-office";

const advance: Record<string, string> = {
  Submitted: "Reviewed",
  Requested: "Approved",
  Approved: "Ready for PO",
  "Ready for PO": "Ordered",
  Ordered: "Delivered",
  Issued: "Acknowledged",
  Acknowledged: "Completed",
  Completed: "Verified",
  Open: "Resolved",
  Resolved: "Verified",
  Planned: "Ordered",
  "In production": "Shipped",
  Shipped: "Delivered",
  Delivered: "Installed",
  Installed: "Started",
  Started: "Commissioned",
  Scheduled: "On site",
  "On site": "Complete",
};
const labels: Record<string, string> = {
  Daily: "Daily report",
  Extra: "T&M ticket",
  Request: "Material request",
  Deficiency: "Deficiency",
  Instruction: "Site instruction",
  Plan: "Work plan",
  Drawing: "Drawing",
  Equipment: "Equipment",
  Subtrade: "Subtrade",
  Warranty: "Warranty",
  Code: "Labour plan",
  Source: "Office source",
  Reference: "Site reference",
};
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Vancouver" }).format(
    new Date(),
  );
function offset(days: number) {
  const d = new Date(today() + "T12:00:00");
  d.setDate(d.getDate() + days);
  return ymd(d);
}
function next(x: SiteRecord) {
  if (x.kind === "Extra" && x.stage === "Reviewed") return "Linked to change";
  if (x.kind === "Drawing") return x.stage === "Issued" ? "Withdrawn" : "";
  if (x.kind === "Plan") return x.stage === "Scheduled" ? "Complete" : "";
  if (x.kind === "Request" && x.stage === "Delivered") return "";
  if (x.kind === "Equipment" && x.stage === "Ordered") return "In production";
  return advance[x.stage] || "";
}
export function FieldHome({
  sites,
}: {
  sites: { id: number; name: string }[];
}) {
  const [selected, set] = useState(sites[0]?.id);
  const [preparing, lock] = useState(false),
    [progress, report] = useState("");
  async function prepare() {
    const scope = fieldScope();
    if (!scope || preparing) return;
    lock(true);
    let ready = 0,
      files = 0,
      missed = 0;
    const failed: string[] = [];
    try {
      for (const site of sites) {
        if (fieldScope() !== scope) return;
        report("Saving " + site.name);
        try {
          const log = await siteLog(site.id);
          if (fieldScope() !== scope) return;
          await cacheSite(scope, site.id, log);
          if ((await readCache(scope, site.id))?.version !== log.version)
            throw Error();
          ready++;
          for (const pdf of log.pdfs || []) {
            try {
              await savePDF(scope, site.id, pdf.id, pdf.hash);
              files++;
            } catch {
              missed++;
            }
          }
        } catch {
          failed.push(site.name);
        }
      }
      window.dispatchEvent(new Event("dv-pdfs-ready"));
      report(
        ready +
          " of " +
          sites.length +
          " site logs saved on this device. " +
          files +
          (files===1?" issued PDF saved · ":" issued PDFs saved · ") +
          missed +
          " failed." +
          (failed.length
            ? " Retry · " + failed.join(", ")
            : " External links still need a connection."),
      );
    } finally {
      lock(false);
    }
  }
  const id = sites.some((x) => x.id === selected) ? selected : sites[0]?.id;
  return (
    <main className="dv-field h-dvh overflow-auto bg-surface p-4">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="flex items-center justify-between">
          <strong>Drevark · Foreman</strong>
          <button className="btn" onClick={logout}>
            Sign out
          </button>
        </div>
        {sites.length ? (
          <>
            <select
              className="field"
              aria-label="Assigned site"
              value={id}
              onChange={(e) => set(Number(e.target.value))}
            >
              {sites.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <button className="btn" disabled={preparing} onClick={prepare}>
              Save all assigned site logs offline
            </button>
            {progress && <p role="status">{progress}</p>}
            <SiteLog field key={id} id={id} />
          </>
        ) : (
          <p>
            No active site assignments. Ask dispatch to assign a work order.
          </p>
        )}
      </div>
    </main>
  );
}
type Log = Awaited<ReturnType<typeof siteLog>>;
export function SiteLog({
  id,
  project,
  jobs = [],
  field = false,
  preview = false,
}: {
  id: number;
  project?: Project;
  jobs?: WorkOrder[];
  field?: boolean;
  preview?: boolean;
}) {
  const actual = field && !preview;
  const [count, queued] = useState(0),
    [offline, disconnected] = useState(false);
  const [data, set] = useState<Log>(),
    [err, error] = useState(""),
    [busy, lock] = useState(false),
    [tab, setTab] = useState("Overview"),
    [kind, choose] = useState(""),
    [filter, search] = useState(""),
    [pin, mark] = useState("");
  const [focus, focusOn] = useState(0);
  function show(tab: string) {
    setTab(tab);
    focusOn(0);
    const url = new URL(location.href);
    url.searchParams.set("panel", tab);
    url.searchParams.delete("record");
    history.pushState(null, "", url);
  }
  useEffect(() => {
    const read = () => {
      const params = new URL(location.href).searchParams;
      const t = params.get("panel") || "";
      setTab(
        [
          "Overview",
          "3 weeks",
          "Drawings",
          "Log",
          ...(field ? [] : ["Controls"]),
        ].includes(t)
          ? t
          : "Overview",
      );
      focusOn(Number(params.get("record") || 0));
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [field, id]);
  const refresh = useCallback(async () => {
    error("");
    try {
      const scope = fieldScope();
      if (actual && scope) {
        const update = async () => queued((await pending(scope)).length);
        await update();
        if (navigator.onLine)
          try {
            await transmit(scope);
            await update();
          } catch (e) {
            await update();
            error("Pending on device · " + (e as Error).message);
          }
      }
      const result = await siteLog(id, preview);
      set(result);
      disconnected(false);
      if (actual && scope)
        await cacheSite(scope, id, result).catch(() =>
          error("Could not cache this site offline."),
        );
    } catch (e) {
      if (actual && (e as { status?: number }).status === 0) {
        const cache = await readCache(fieldScope(), id).catch(() => undefined);
        if (cache) {
          set(cache);
          disconnected(true);
          return;
        }
      }
      set(undefined);
      error(
        navigator.onLine
          ? (e as Error).message
          : "Offline. Site log needs a connection. Keep this page open and retry.",
      );
    }
  }, [id, preview, actual]);
  useEffect(() => {
    if (!actual) return;
    const down = () => disconnected(true);
    const retry = window.setInterval(() => {
      if (navigator.onLine && count > 0 && !busy) void refresh();
    }, 30000);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", down);
    return () => {
      clearInterval(retry);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", down);
    };
  }, [refresh, actual, count, busy]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const events = data?.events || [],
    latest = Array.from(
      new Map(events.map((x) => [x.root, x])).values(),
    ).reverse();
  const records = latest.filter(
    (x) =>
      x.kind !== "Drawing" ||
      !latest.some(
        (y) =>
          y.kind === "Drawing" &&
          y.root > x.root &&
          y.wo === x.wo &&
          y.subject.toLowerCase() === x.subject.toLowerCase(),
      ),
  );
  const active = records
    .filter((x) => next(x) && x.kind !== "Drawing")
    .sort((a, b) => (a.due || "z").localeCompare(b.due || "z"));
  const soon = active.filter((x) => x.due && x.due <= offset(6));
  const schedule = [
    ...(data?.visits || []).map((v) => ({
      date: v.start?.slice(0, 10) || "",
      text: "#" + v.wo + " · " + v.address + " · " + v.status,
    })),
    ...active
      .filter((x) => !["Daily", "Extra"].includes(x.kind))
      .map((x) => ({
        date: x.due || x.date,
        text: x.subject + " · " + x.stage,
      })),
    ...(project?.milestones || [])
      .filter((m) => !m.done)
      .map((m) => ({ date: m.due || "", text: m.text })),
    ...jobs.flatMap((w) =>
      w.roles
        .filter(
          (r) =>
            !r.quoteOnly &&
            r.start &&
            !["Declined", "Complete"].includes(r.status),
        )
        .map((r) => ({
          date: r.start!.slice(0, 10),
          text: "#" + w.id + " · " + r.type,
        })),
    ),
  ];
  async function save(body: object) {
    if (busy || !data || preview) return;
    lock(true);
    error("");
    try {
      if (actual && "root" in body && offline) {
        error(
          "Reconnect to change an existing record. New reports can still be saved offline.",
        );
        return;
      }
      if (actual && !("root" in body)) {
        await enqueue(fieldScope(), id, body);
        localStorage.removeItem(
          "dv-form:" + fieldScope() + ":" + id + ":" + kind,
        );
        queued((await pending(fieldScope())).length);
      } else await recordSite(id, { ...body, version: data.version });
      choose("");
      if (!("kind" in body && body.kind === "Allocation")) show("Log");
      search("");
      await refresh();
    } catch (e) {
      error(
        navigator.onLine
          ? (e as Error).message
          : "Offline. Site log needs a connection. Keep this page open and retry.",
      );
    } finally {
      lock(false);
    }
  }
  function inputDraft(form: HTMLFormElement, restore = false) {
    if (!actual || !kind) return;
    const key = "dv-form:" + fieldScope() + ":" + id + ":" + kind;
    try {
      const draft = JSON.parse(localStorage.getItem(key) || "{}");
      if (restore) {
        for (const input of Array.from(form.elements)) {
          if (
            (input instanceof HTMLInputElement ||
              input instanceof HTMLTextAreaElement ||
              input instanceof HTMLSelectElement) &&
            input.name &&
            typeof draft[input.name] === "string" &&
            input.type !== "file" &&
            input.type !== "hidden"
          )
            input.value = draft[input.name];
        }
      } else {
        const entries = Array.from(new FormData(form).entries()).filter(
          ([k, v]) => typeof v === "string" && !["witness", "sign"].includes(k),
        );
        localStorage.setItem(key, JSON.stringify(Object.fromEntries(entries)));
      }
    } catch {
      error("Draft storage unavailable. Keep this page open until submitted.");
    }
  }
  async function submit(form: HTMLFormElement) {
    const f = new FormData(form),
      file = f.get("photo");
    const url = String(f.get("url") || "").trim();
    if (url && !/^https:\/\//i.test(url))
      return error("Use an HTTPS document link.");
    for (const k of ["subject", "owner", "ref", "qty"]) {
      const input = form.elements.namedItem(k) as HTMLInputElement | null;
      if (
        input &&
        ((input.required && !input.value.trim()) || input.value.length > 200)
      )
        return error("Check " + k + " · use up to 200 characters.");
    }
    let photo = "";
    if (file instanceof File && file.size) {
      try {
        const bitmap = await createImageBitmap(file),
          c = document.createElement("canvas"),
          scale = Math.min(1, 1100 / Math.max(bitmap.width, bitmap.height));
        c.width = bitmap.width * scale;
        c.height = bitmap.height * scale;
        c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
        bitmap.close();
        photo = c.toDataURL("image/jpeg", 0.68);
        if (photo.length > 550000) throw Error();
      } catch {
        return error("Use a smaller JPEG or PNG photo.");
      }
    }
    await save({
      ...Object.fromEntries(f),
      wo: Number(f.get("wo")),
      kind,
      photo,
    });
  }
  function row(x: SiteRecord) {
    const stage = next(x),
      history = events.filter((y) => y.root === x.root),
      original = history[0];
    const can =
      stage &&
      !preview &&
      (!field ||
        [
          "Acknowledged",
          "Completed",
          "Resolved",
          "Delivered",
          "Installed",
          "Started",
          "On site",
          "Complete",
        ].includes(stage));
    return (
      <article
        key={x.root}
        className="border-t border-line py-3 space-y-1 break-words"
      >
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
          {labels[x.kind]} · #{x.wo} · {x.date}
          <span className="ml-auto font-medium">{x.stage}</span>
        </div>
        <strong>{x.subject}</strong> {x.ref && <span> · {x.ref}</span>}
        <div className="text-sm">
          {[x.owner, x.qty, x.hours && x.hours + " h"]
            .filter(Boolean)
            .join(" · ")}{" "}
          {x.due && (
            <span
              className={
                stage && x.due < today() ? "text-red-500 font-semibold" : ""
              }
            >
              {stage && x.due < today() ? "Overdue" : "Due"} {x.due}
            </span>
          )}
        </div>
        {x.details && <p className="whitespace-pre-line">{x.details}</p>}
        {x.url && (
          <a
            className="underline"
            target="_blank"
            rel="noreferrer"
            href={x.url}
          >
            Open {x.kind === "Drawing" ? "drawing" : "document"} ↗
          </a>
        )}
        {!preview &&
          x.kind === "Drawing" &&
          x.stage === "Issued" &&
          records.some((r) => r.id === x.id) && (
            <SitePDF
              key={x.id + "-" + data?.pdfs?.find((v) => v.id === x.id)?.hash}
              field={field}
              site={id}
              event={x.id}
              hash={data?.pdfs?.find((v) => v.id === x.id)?.hash}
              refresh={refresh}
            />
          )}
        {!field &&
          x.kind === "Request" &&
          x.stage === "Ready for PO" &&
          jobs
            .filter((w) => w.id === x.wo)
            .map((w) => {
              const m = x.qty.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
              return (
                <PurchaseDialog
                  key={x.root}
                  w={w}
                  initial={[
                    {
                      item: x.subject + (m?.[2] ? " · " + m[2] : ""),
                      quantity: m?.[1] || "",
                      price: "",
                    },
                  ]}
                />
              );
            })}
        {original.sign && (
          <div>
            <p>Site witness · {original.witness}</p>
            <img
              width={280}
              height={75}
              className="bg-white"
              alt="Witness signature"
              src={original.sign}
            />
          </div>
        )}
        {x.kind === "Extra" && !field && x.stage === "Reviewed" && (
          <a
            className="btn"
            href={"/projects?id=" + id + "&view=Register&ticket=" + x.root}
          >
            Review change order →
          </a>
        )}
        {original.photo && (
          <img
            loading="lazy"
            width={640}
            height={480}
            className="max-h-60 rounded-lg"
            alt={x.subject}
            src={original.photo}
          />
        )}
        {can && (
          <form
            className="flex gap-2 flex-wrap"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void save({
                root: x.root,
                stage:
                  (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "value",
                  ) || stage,
                ...Object.fromEntries(f),
              });
            }}
          >
            {stage === "Ordered" && (
              <select
                required
                className="field"
                name="ref"
                aria-label="Existing PO"
              >
                <option value="">Choose linked supplier reference</option>
                {Array.from(
                  new Set(
                    jobs
                      .find((w) => w.id === x.wo)
                      ?.materials.map((m) => m.orderRef)
                      .filter(Boolean),
                  ),
                ).map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            )}
            <input
              className="field flex-1 min-w-36"
              aria-label="Update note"
              placeholder="Update or reason"
              name="note"
              maxLength={800}
            />
            <button disabled={busy} value={stage} className="btn">
              {stage === "Approved" ? "Approve request" : "Mark " + stage}
            </button>
            {stage === "Approved" && (
              <button className="btn" disabled={busy} value="Rejected">
                Reject with reason
              </button>
            )}
            {stage === "Ordered" && (
              <a
                className="btn"
                href={"/projects?id=" + id + "&view=Procurement"}
              >
                Open purchasing
              </a>
            )}
          </form>
        )}
        <details className="text-sm text-ink-2">
          <summary>History · {history.length}</summary>
          {history.map((y) => (
            <p key={y.id}>
              {new Date(y.at).toLocaleString()} · {y.stage}{" "}
              {y.by ? "· User " + y.by : ""} {y.note}
            </p>
          ))}
        </details>
      </article>
    );
  }
  const types = Object.keys(labels).filter(
    (x) =>
      x !== "Source" &&
      x !== "Reference" &&
      x !== "Allocation" &&
      (!field || ["Daily", "Request", "Deficiency", "Extra"].includes(x)),
  );
  return (
    <section className="space-y-4 min-w-0">
      <header className="flex flex-wrap gap-2 items-center">
        <h2 className="font-semibold text-lg mr-auto">Site log</h2>
        {actual && (
          <span role="status">
            {offline ? "Offline · device copy" : "Connected"} · {count} pending
          </span>
        )}
        {preview && <span>Foreman preview · read only</span>}
        <button className="btn" onClick={refresh}>
          Refresh
        </button>
      </header>
      {err && <p role="alert">{err}</p>}
      {!data && !err && <p>Loading site records…</p>}
      {data && (
        <>
          {actual && !!data.visits?.length && (
            <div className="space-y-2">
              {data.visits.map((v, i) => (
                <div className="border-l-4 border-primary pl-3" key={i}>
                  <strong>
                    #{v.wo} · {v.address || "Address not assigned"}
                  </strong>
                  <p>
                    {v.start
                      ? v.start.slice(0, 16).replace("T", " ")
                      : "Time not confirmed"}{" "}
                    · {v.status}
                  </p>
                </div>
              ))}
            </div>
          )}
          {!preview && (
            <div className="flex gap-2 flex-wrap">
              {types.slice(0, 4).map((x) => (
                <button
                  className={"btn " + (x === "Daily" ? "btn-primary" : "")}
                  key={x}
                  onClick={() => choose(x)}
                >
                  + {labels[x]}
                </button>
              ))}
              {!field && (
                <select
                  aria-label="More site records"
                  className="field !w-auto"
                  value=""
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">More actions…</option>
                  {types.slice(4).map((x) => (
                    <option value={x} key={x}>
                      {labels[x]}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          {kind && (
            <form
              key={kind}
              ref={(form) => {
                if (form && !form.dataset.loaded) {
                  form.dataset.loaded = "yes";
                  inputDraft(form, true);
                }
              }}
              onChange={(e) => inputDraft(e.currentTarget)}
              onSubmit={(e) => {
                e.preventDefault();
                void submit(e.currentTarget);
              }}
              className="grid gap-3 sm:grid-cols-2 border border-line rounded-xl p-4"
            >
              <strong className="sm:col-span-2">
                {actual && (
                  <small className="block font-normal">
                    Text draft saved on this device. Add photos and signatures
                    before submitting.
                  </small>
                )}
                {labels[kind]} ·{" "}
                {kind === "Code" ? "Office only" : "Shared with assigned crew"}
              </strong>
              <label>
                Work order
                <select className="field" name="wo" required>
                  {data.jobs.map((n) => (
                    <option key={n} value={n}>
                      #{n}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Date
                <input
                  className="field"
                  type="date"
                  name="date"
                  required
                  defaultValue={today()}
                />
              </label>
              <label>
                {kind === "Drawing"
                  ? "IFC or shop drawing number"
                  : kind === "Code"
                    ? "Time category or cost code"
                    : kind === "Subtrade"
                      ? "Subcontractor"
                      : "Subject"}
                <input
                  required
                  className="field"
                  defaultValue={kind === "Deficiency" ? pin : ""}
                  name="subject"
                  maxLength={200}
                />
              </label>
              {kind === "Daily" && <CrewEntry persist={inputDraft} />}
              <label>
                {kind === "Daily"
                  ? "Crew names"
                  : "Responsible person / contact"}
                <input
                  required={["Daily", "Deficiency", "Extra"].includes(kind)}
                  name="owner"
                  className="field"
                />
              </label>
              {!["Daily", "Drawing", "Code"].includes(kind) && (
                <label>
                  {kind === "Equipment"
                    ? "Expected delivery"
                    : kind === "Subtrade"
                      ? "On site"
                      : "Due date"}
                  <input
                    className="field"
                    type="date"
                    name="due"
                    required={[
                      "Request",
                      "Deficiency",
                      "Plan",
                      "Instruction",
                      "Subtrade",
                    ].includes(kind)}
                  />
                </label>
              )}
              {["Daily", "Code", "Extra"].includes(kind) && (
                <label>
                  {kind === "Code" ? "Planned hours" : "Crew hours"}
                  <input
                    className="field"
                    name="hours"
                    required
                    type="number"
                    step=".01"
                    min={0}
                  />
                </label>
              )}
              {kind === "Code" && (
                <label>
                  <input type="checkbox" name="ref" value="whole-wo" /> Assign
                  all work order hours and costs to this code. Replaces its
                  prior assignment.
                </label>
              )}
              {kind === "Request" && (
                <label>
                  Quantity and unit
                  <input required className="field" name="qty" />
                </label>
              )}
              {["Drawing", "Equipment", "Warranty", "Subtrade"].includes(
                kind,
              ) && (
                <label>
                  {kind === "Drawing" ? "Revision" : "Tag or reference"}
                  <input
                    name="ref"
                    required={kind === "Drawing"}
                    className="field"
                  />
                </label>
              )}
              <label className="sm:col-span-2">
                {kind === "Daily"
                  ? "Work completed, delays and blockers"
                  : kind === "Subtrade"
                    ? "Scope, access and coordination"
                    : kind === "Extra"
                      ? "Work instruction, labour, parts and equipment"
                      : "Details"}
                <textarea
                  name="details"
                  maxLength={3000}
                  required={kind === "Daily" || kind === "Extra"}
                  className="field"
                />
              </label>
              {kind === "Extra" && <TicketSign />}
              <label>
                HTTPS document link
                <input
                  name="url"
                  type="url"
                  required={kind === "Drawing"}
                  className="field"
                />
              </label>
              <label>
                Photo
                <input
                  type="file"
                  accept="image/*"
                  className="block max-w-full"
                  name="photo"
                />
              </label>
              <div className="flex gap-2">
                <button className="btn btn-primary" disabled={busy}>
                  {kind === "Drawing" ? "Issue to crew" : "Save record"}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => choose("")}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          <nav className="flex flex-wrap gap-2">
            {[
              "Overview",
              "3 weeks",
              "Drawings",
              "Log",
              ...(field ? [] : ["Controls"]),
            ].map((x) => (
              <button
                className={"btn " + (x === tab ? "btn-primary" : "")}
                aria-pressed={x === tab}
                key={x}
                onClick={() => show(x)}
              >
                {x}
              </button>
            ))}
          </nav>
          {tab === "Overview" && (
            <>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ["Open", active.length],
                  ["Due or late", soon.length],
                  [
                    "Requests",
                    active.filter((x) => x.kind === "Request").length,
                  ],
                ].map(([label, n]) => (
                  <div
                    key={label}
                    className="p-3 bg-surface border border-line rounded-xl text-sm"
                  >
                    {label}
                    <strong className="block text-xl">{n}</strong>
                  </div>
                ))}
              </div>
              <h3 className="font-semibold">Next actions</h3>
              {active.length ? (
                active.map(row)
              ) : (
                <p>
                  No assigned actions in this log. Check unverified references
                  below.
                </p>
              )}
              <h3 className="font-semibold">Latest records</h3>
              {records
                .filter((x) => !active.includes(x))
                .slice(0, 5)
                .map(row)}
            </>
          )}
          {tab === "3 weeks" && (
            <div className="grid lg:grid-cols-3 gap-3">
              {[0, 7, 14].map((n) => {
                const list = schedule
                  .filter((x) => x.date >= offset(n) && x.date <= offset(n + 6))
                  .sort((a, b) => a.date.localeCompare(b.date));
                return (
                  <div
                    key={n}
                    className="rounded-xl border border-line p-3 space-y-2"
                  >
                    <b>
                      {offset(n)} – {offset(n + 6)}
                    </b>
                    {list.length ? (
                      list.map((x, i) => (
                        <p key={i}>
                          {x.date} · {x.text}
                        </p>
                      ))
                    ) : (
                      <p>No scheduled work</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {tab === "Drawings" && (
            <>
              {!field && (
                <>
                  <CompareDrawings
                    onPin={(v) => {
                      mark(v);
                      choose("Deficiency");
                      requestAnimationFrame(() =>
                        document
                          .querySelector<HTMLInputElement>(
                            'input[name="subject"]',
                          )
                          ?.focus(),
                      );
                    }}
                  />
                  {records
                    .filter(
                      (x) =>
                        x.kind === "Source" &&
                        x.url &&
                        /IFC|Drawing/i.test(x.subject),
                    )
                    .map((x) => (
                      <a
                        className="btn"
                        target="_blank"
                        rel="noreferrer"
                        key={x.root}
                        href={x.url}
                      >
                        {x.subject} ↗
                      </a>
                    ))}
                  <button className="btn" onClick={() => choose("Drawing")}>
                    Issue revision
                  </button>
                </>
              )}
              <p>
                Latest issued revision per work order and drawing number.
                Earlier issues stay in the log.
              </p>
              {records
                .filter((x) => x.kind === "Drawing" && x.stage === "Issued")
                .map(row)}
              {!records.some(
                (x) => x.kind === "Drawing" && x.stage === "Issued",
              ) && <p>No drawings issued.</p>}
            </>
          )}
          {tab === "Log" && (
            <>
              <input
                className="field"
                type="search"
                aria-label="Search site log"
                placeholder="Search type, work order, owner or reference…"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              {focus > 0 && (
                <button className="btn" onClick={() => show("Log")}>
                  Show all records
                </button>
              )}
              {latest
                .filter((x) => !focus || x.root === focus)
                .filter((x) =>
                  [
                    labels[x.kind],
                    x.wo,
                    x.subject,
                    x.owner,
                    x.ref,
                    x.stage,
                    x.details,
                  ]
                    .join(" ")
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
                )
                .map((x) =>
                  records.includes(x) ? (
                    row(x)
                  ) : (
                    <p key={x.root}>
                      Superseded · {x.subject} · {x.ref}
                    </p>
                  ),
                )}
            </>
          )}
          {tab === "Controls" && project && (
            <SiteOffice
              project={project}
              jobs={jobs}
              records={records}
              save={save}
            />
          )}
        </>
      )}
    </section>
  );
}
