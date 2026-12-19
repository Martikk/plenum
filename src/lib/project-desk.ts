export const groups = {
  Link: [
    "IFC",
    "Dropbox folder",
    "Tender",
    "Specifications",
    "Shop drawing",
    "Mechanical",
    "Electrical",
    "Architectural",
    "Structural",
    "Contract",
    "Schedule",
    "As-built",
    "O&M",
    "Site photos",
    "Other",
  ],
  Equipment: [
    "Planned",
    "Submitted",
    "Approved",
    "PO issued",
    "Order confirmed",
    "Production",
    "Shipped",
    "Delivered",
    "Installed",
    "Commissioned",
    "Maintenance",
  ],
  Package: ["Quoting", "Review", "Awarded", "Ordered", "Received", "Closed"],
  Submittal: ["Draft", "Submitted", "Revise", "Approved", "Released"],
  "Site readiness": ["Open", "Ready", "Blocked"],
  Shutdown: ["Proposed", "Approved", "Complete"],
  Rigging: ["Proposed", "Booked", "Complete"],
  Inspection: ["Requested", "Booked", "Failed", "Passed"],
  Commissioning: ["Planned", "Failed", "Passed"],
  Warranty: ["Active", "Claim", "Closed"],
  "Follow-up": ["Waiting", "Answered", "Closed"],
  "Daily report": ["Draft", "Filed"],
} as const;
export type Kind = keyof typeof groups;
export const fields = [
  "title",
  "state",
  "url",
  "rev",
  "date",
  "owner",
  "party",
  "ref",
  "notes",
  "wo",
  "material",
  "milestone",
  "parent",
  "model",
  "serial",
  "ship",
  "eta",
  "required",
  "arrived",
  "follow",
  "push",
  "budget",
  "offers",
  "confirmed",
  "startup",
  "proof",
  "tracking",
  "location",
  "lead",
  "impact",
  "contact",
  "review",
  "snooze",
  "checked",
  "issued",
  "ack",
  "submittal",
  "qty",
  "window",
  "cost",
  "log",
  "evidence",
  "po",
  "carrier",
  "approval",
  "interval",
  "selected",
] as const;
export type Entry = {
  id: string;
  kind: Kind;
  title: string;
  state: string;
  history: {
    at: string;
    by: string;
    event: string;
    url?: string;
    rev?: string;
  }[];
} & Partial<Record<(typeof fields)[number], string>>;
export const blank = (kind: Kind): Entry => ({
  kind,
  id: "",
  title: "",
  state: groups[kind][0],
  history: [],
});
export function safeURL(s: string) {
  try {
    const u = new URL(s);
    return (
      /^https:\/\//i.test(s) &&
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !!u.hostname &&
      !/[\s\\]/.test(s)
    );
  } catch {
    return false;
  }
}
export function validDay(s: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function deskError(rows: unknown) {
  if (!Array.isArray(rows) || rows.length > 1200)
    return "Invalid project register";
  const ids = new Set<string>();
  for (const x of rows) {
    if (
      !x ||
      typeof x !== "object" ||
      !Object.hasOwn(groups, x.kind) ||
      !groups[x.kind as Kind].some((v) => v === x.state) ||
      typeof x.id !== "string" ||
      !/^[-a-zA-Z0-9_]{1,78}$/.test(x.id) ||
      ids.has(x.id)
    )
      return "Invalid project entry";
    ids.add(x.id);
    for (const [k, v] of Object.entries(x)) {
      if (["id", "kind", "history"].includes(k)) continue;
      if (
        !fields.some((f) => f === k) ||
        typeof v !== "string" ||
        v.length >
          (["notes", "offers", "impact", "review"].includes(k)
            ? 4000
            : k === "url"
              ? 2048
              : 240)
      )
        return "Invalid or long field: " + k;
      if (
        v &&
        [
          "date",
          "eta",
          "ship",
          "arrived",
          "required",
          "follow",
          "startup",
          "snooze",
          "checked",
          "issued",
        ].includes(k) &&
        !validDay(v)
      )
        return "Check date: " + k;
      if (
        v &&
        ["budget", "cost", "lead", "interval", "qty"].includes(k) &&
        (!/^\d+(\.\d{1,2})?$/.test(v) || !Number.isFinite(+v) || +v > 1e10)
      )
        return "Check amount: " + k;
    }
    if (!x.title?.trim() || !x.owner || !/^\d+$/.test(x.owner))
      return "Enter a name and choose an owner";
    if ((x.url && !safeURL(x.url)) || (x.kind === "Link" && !x.url))
      return "Use a full HTTPS link without credentials";
    if (x.kind === "Link" && x.state === "IFC" && !x.rev?.trim())
      return "Enter the IFC revision";
    if (x.confirmed && !x.eta)
      return "Enter a confirmed ETA or remove confirmation";
    if (
      !Array.isArray(x.history) ||
      x.history.length > 500 ||
      x.history.some(
        (h: Entry["history"][number]) =>
          !h ||
          typeof h.at !== "string" ||
          !Number.isFinite(Date.parse(h.at)) ||
          typeof h.by !== "string" ||
          typeof h.event !== "string" ||
          h.event.length > 3500 ||
          (h.url !== undefined &&
            (typeof h.url !== "string" ||
              h.url.length > 2048 ||
              !safeURL(h.url))) ||
          (h.rev !== undefined && typeof h.rev !== "string"),
      )
    )
      return "Invalid revision history";
  }
  return null;
}
export function shift(day: string, n: number, work = false) {
  const d = new Date(day + "T12:00:00Z");
  for (let i = 0; i < Math.abs(n);) {
    d.setUTCDate(d.getUTCDate() + Math.sign(n));
    if (!work || ![0, 6].includes(d.getUTCDay())) i++;
  }
  return d.toISOString().slice(0, 10);
}
export function received(x: Entry) {
  return (
    !!x.arrived ||
    ["Delivered", "Installed", "Commissioned", "Maintenance"].includes(x.state)
  );
}
export function nextAction(x: Entry, today: string) {
  const a: { date: string; task: string }[] = [];
  const add = (date: string | undefined, task: string) => {
    if (date && validDay(date)) a.push({ date, task });
  };
  const start = x.issued || x.date || x.history[0]?.at.slice(0, 10) || today;
  if (x.kind === "Equipment") {
    if (!received(x)) {
      if (!x.po && !x.ref && x.required && x.lead)
        add(
          shift(x.required, -Math.min(3650, Math.ceil(+x.lead))),
          "Release order",
        );
      if (x.state === "PO issued") add(shift(start, 2, true), "Confirm order");
      if (!x.eta) add(shift(start, 2, true), "Request ETA");
      else {
        if (x.eta < today) add(x.eta, "Check missing delivery");
        else {
          const checkpoints = [2, 7, 14, 30].map((n, i) => ({
            d: shift(x.eta!, -n),
            t: [
              "Confirm delivery",
              "Verify site access",
              "Confirm ETA",
              "Check production",
            ][i],
          }));
          const point = checkpoints.find((v) => v.d <= today) || checkpoints[3];
          if (!x.checked || x.checked < point.d) add(point.d, point.t);
          else {
            const future = checkpoints.filter((v) => v.d > today).pop();
            add(future?.d || x.eta, future?.t || "Confirm receipt");
          }
          if (!x.confirmed) add(shift(start, 2, true), "Confirm ETA");
        }
      }
    } else if (x.state === "Installed")
      add(x.startup || x.arrived || start, "Confirm startup");
    else if (x.state === "Commissioned")
      add(x.startup || x.arrived || start, "Collect O&M and warranty");
    else if (x.state !== "Maintenance" && !x.proof)
      add(x.arrived || start, "Collect packing slip");
  } else if (x.kind === "Warranty" && x.state !== "Closed" && x.date)
    add(shift(x.date, -30), "Review warranty expiry");
  else if (x.kind === "Package" && x.state === "Quoting")
    add(shift(start, 3, true), "Follow up on quote");
  else if (x.kind === "Submittal" && x.state === "Submitted")
    add(shift(start, 5, true), "Request consultant decision");
  else if (
    !["Link", "Daily report", "Follow-up"].includes(x.kind) &&
    ![
      "Passed",
      "Complete",
      "Closed",
      "Ready",
      "Released",
      "Received",
      "Approved",
    ].includes(x.state)
  )
    add(x.date, "Check " + x.kind.toLowerCase());
  if (x.kind === "Follow-up" && x.state !== "Waiting") return;
  add(x.follow, "Follow up");
  const n = a.sort((b, c) => b.date.localeCompare(c.date))[0];
  if (!n) return;
  return { ...n, date: x.snooze && x.snooze > n.date ? x.snooze : n.date };
}
export function extract(text: string) {
  const eta = text.match(
    /(?:eta|arriv\w*|deliver\w*|on site)[^\n\d]{0,32}(\d{4}-\d\d-\d\d)/i,
  )?.[1];
  const po = text.match(
    /\bP\.?O\.?\s*(?:number|no\.?)?[:#\s-]*([\w-]*\d[\w-]*)/i,
  )?.[1];
  return { eta: eta && validDay(eta) ? eta : "", po: po || "" };
}
