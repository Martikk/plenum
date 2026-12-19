export const topics = [
  "Meeting action",
  "Constraint",
  "RFQ",
  "Delivery",
  "Return",
  "Drawing review",
  "Inspection",
  "Commissioning",
  "Warranty",
  "Client review",
  "Trade review",
  "Cash in",
  "Cash out",
  "Safety",
] as const;
export type Action = {
  id: string;
  kind: (typeof topics)[number];
  title: string;
  party: string;
  due: string;
  state: string;
  ref: string;
  value: string;
  note: string;
};
export const columns = [
  "Type",
  "Action",
  "Owner / vendor",
  "Due",
  "State",
  "Reference",
  "CAD or units",
  "Notes",
];
export const states = ["Open", "Waiting", "Blocked", "Done", "Cancelled"];
export const cells = (a: Action) => [
  a.kind,
  a.title,
  a.party,
  a.due,
  a.state,
  a.ref,
  a.value,
  a.note,
];
export function asAction(
  id: string,
  [kind, title, party, due, state, ref, value, note]: string[],
): Action {
  return {
    id,
    kind: kind as Action["kind"],
    title,
    party,
    due,
    state: state || "Open",
    ref,
    value,
    note,
  };
}
export function validAction(a: Action) {
  if (!a || !topics.includes(a.kind) || !states.includes(a.state))
    return "Choose a listed type and state.";
  if (
    typeof a.id !== "string" ||
    !/^[a-z0-9-]{1,64}$/i.test(a.id) ||
    cells(a).some((x) => typeof x !== "string" || x.length > 1500) ||
    !a.title.trim()
  )
    return "Enter an action. Limit each field to 1,500 characters.";
  if (
    a.due &&
    (!/^\d{4}-\d\d-\d\d$/.test(a.due) ||
      isNaN(Date.parse(a.due)) ||
      new Date(a.due).toISOString().slice(0, 10) !== a.due)
  )
    return "Enter a valid date as YYYY-MM-DD.";
  if (a.value && !/^\d{1,9}(\.\d{1,2})?$/.test(a.value))
    return "Use a positive number with up to two decimals.";
  if (
    ["Cash in", "Cash out", "RFQ", "Delivery", "Return"].includes(a.kind) &&
    (!a.ref.trim() || !a.value || !a.due || !a.party.trim() || +a.value <= 0)
  )
    return "Enter a party, date, reference and positive amount or quantity.";
  return "";
}
export function planError(plan: unknown) {
  if (!Array.isArray(plan) || plan.length > 1000)
    return "Up to 1,000 actions per project.";
  const seen = new Set();
  for (const a of plan) {
    const error = validAction(a);
    if (error) return error;
    if (seen.has(a.id)) return "Repeated action ID.";
    seen.add(a.id);
  }
  return "";
}
export function plusDays(date: string, n: number) {
  return new Date(Date.parse(date) + 86400000 * n).toISOString().slice(0, 10);
}
export const active = (a: Action) => !["Done", "Cancelled"].includes(a.state);
export function outlook(rows: Action[], day: string, n: number) {
  const group = rows.filter(
    (a) => active(a) && a.due >= day && a.due < plusDays(day, n),
  );
  const sum = (kind: string) =>
    group
      .filter((a) => a.kind === kind)
      .reduce((v, a) => v + Math.round(Number(a.value) * 100), 0) / 100;
  return {
    incoming: sum("Cash in"),
    outgoing: sum("Cash out"),
    count: group.filter((a) => a.kind.startsWith("Cash ")).length,
  };
}
