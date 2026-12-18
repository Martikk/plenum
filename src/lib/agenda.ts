import type { Project } from "./types";
export function agenda(projects: Project[]) {
  return projects
    .filter((p) => !["Done", "Cancelled"].includes(p.status))
    .flatMap((p) =>
      p.milestones
        .filter((m) => !m.done && (m.due || m.status === "On hold"))
        .map((m) => {
          const dependency = p.milestones.find((a) => a.id === m.afterId);
          return {
            p,
            m,
            blocked:
              p.status === "On hold" ||
              m.status === "On hold" ||
              (!!m.afterId && !dependency?.done),
            reason:
              dependency && !dependency.done ? dependency.text : undefined,
          };
        }),
    )
    .sort((a, b) =>
      (a.m.start || a.m.due || "z").localeCompare(b.m.start || b.m.due || "z"),
    );
}
function fold(line: string) {
  let out = "",
    n = 0;
  const encoder = new TextEncoder();
  for (const c of line) {
    const k = encoder.encode(c).length;
    if (n + k > 75) {
      out += "\r\n ";
      n = 1;
    }
    out += c;
    n += k;
  }
  return out;
}
export function calendar(rows: ReturnType<typeof agenda>, scope: string) {
  const clean = (s: string) =>
    s.replace(/([\\,;])/g, "\\$1").replace(/\r\n?|\n/g, "\\n");
  const stamp =
    new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const entries = rows.flatMap(({ p, m, blocked }) => {
    if (blocked || !m.due) return [];
    const day = m.start || m.due;
    const end = new Date(m.due + "T00:00:00Z");
    if (!Number.isFinite(+end) || day > m.due || !/^\d{4}-\d\d-\d\d$/.test(day))
      return [];
    end.setUTCDate(end.getUTCDate() + 1);
    return [
      "BEGIN:VEVENT",
      "UID:" + encodeURIComponent(scope) + "-" + p.id + "-" + m.id + "@plenum",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + day.replaceAll("-", ""),
      "DTEND;VALUE=DATE:" + end.toISOString().slice(0, 10).replaceAll("-", ""),
      "SUMMARY:" + clean(p.name + " · " + m.text),
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ];
  });
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Drevark//Project dates//EN",
    ...entries,
    "END:VCALENDAR",
    "",
  ]
    .map(fold)
    .join("\r\n");
}
