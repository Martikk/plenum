/**
 * Personal information (PIPEDA): everything the company holds about one person, and how a contact is anonymized.
 * Pure functions over the data; the API adds account, device and activity-log details.
 */
import type { Contract, DayDone, Issue, Person, Project, Task, TimeOff, WorkOrder } from "./types";

export interface PrivacyData { workOrders: WorkOrder[]; contracts: Contract[]; timeOff: TimeOff[]; tasks: Task[]; dayDone: DayDone[]; issues: Issue[]; projects: Project[] }

const excerpt = (text: string, needle: string) => {
  const i = text.toLowerCase().indexOf(needle.toLowerCase()); if (i < 0) return text.slice(0, 120);
  return (i > 40 ? "…" : "") + text.slice(Math.max(0, i - 40), i + needle.length + 60) + (i + needle.length + 60 < text.length ? "…" : "");
};

/** Where a person appears: assignments, time, notes they wrote, free-text mentions (name, email, phone), and other records. */
export function personFootprint(p: Person, d: PrivacyData) {
  const needles = [p.name, p.email, p.phone].filter((x): x is string => !!x && x.length >= 4);
  const mention = (t?: string) => !!t && needles.some((n) => t.toLowerCase().includes(n.toLowerCase()));
  const roles: { woId: number; type: string; status: string; start?: string }[] = [];
  const time: { woId: number; date?: string; hours: number; type: string }[] = [];
  const authored: { woId: number; at: string; kind: string; text: string }[] = [];
  const mentions: { woId: number; at?: string; where: string; excerpt: string }[] = [];
  for (const w of d.workOrders) {
    for (const r of w.roles) if (r.personId === p.id) roles.push({ woId: w.id, type: r.type, status: r.status, start: r.start });
    for (const t of w.time) if (t.personId === p.id) time.push({ woId: w.id, date: t.date, hours: t.hours, type: t.type });
    for (const h of w.history) {
      if (h.by === p.name) authored.push({ woId: w.id, at: h.at, kind: h.kind, text: h.text });
      else if (mention(h.text)) mentions.push({ woId: w.id, at: h.at, where: `${h.kind.toLowerCase()}`, excerpt: excerpt(h.text, needles.find((n) => h.text.toLowerCase().includes(n.toLowerCase()))!) });
    }
    for (const f of ["customerRequest", "workPerformed", "workRecommended"] as const) { const t = w[f]; if (mention(t)) mentions.push({ woId: w.id, where: f, excerpt: excerpt(t!, needles.find((n) => t!.toLowerCase().includes(n.toLowerCase()))!) }); }
  }
  return {
    person: p,
    roles, time, authored, mentions,
    contracts: d.contracts.filter((c) => c.salesRepId === p.id || (c.defaultRolePersonIds ?? []).includes(p.id) || (c.defaultRoles ?? []).some((r) => r.personId === p.id)).map((c) => ({ id: c.id, as: c.salesRepId === p.id ? "sales rep" : "default contact" })),
    timeOff: d.timeOff.filter((t) => t.personId === p.id),
    tasks: d.tasks.filter((t) => t.assigneeId === p.id || t.createdBy === p.name),
    daysClosed: d.dayDone.filter((x) => x.personId === p.id),
    issues: d.issues.filter((i) => i.reportedById === p.id || i.ownerId === p.id || i.reportedBy === p.name).map((i) => ({ id: i.id, title: i.title, as: i.reportedById === p.id || i.reportedBy === p.name ? "reported" : "owner" })),
    projects: d.projects.filter((x) => x.ownerId === p.id).map((x) => ({ id: x.id, name: x.name })),
  };
}

/** A contact's record with personal details removed. Staff records aren't anonymized here (employment records are kept). */
export function anonymizedContact(p: Person, now = new Date().toISOString()): Person {
  return { id: p.id, kind: p.kind, orgId: p.orgId, name: `Former contact #${p.id}`, initials: "FC", anonymizedAt: now };
}
