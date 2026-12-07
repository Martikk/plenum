/**
 * Payroll export (T-17): one row per time entry in the layout the payroll import expects — employee number, earning
 * code and rate multiplier per time type (from Settings), business unit and the time entry ID. Pure, so the browser and
 * the tests build the same file.
 */
import type { Person, TimeEntry, TimeType, WorkOrder } from "./types";

export interface PayrollCfg { codes?: Partial<Record<TimeType, string>>; periodDays?: number; periodAnchor?: string }
export const TIME_TYPES: TimeType[] = ["Regular", "OT 1.5", "OT 2.0", "Call Out 1.5", "Call Out 2.0"];
export const DEFAULT_PAY_CODES: Record<TimeType, string> = { Regular: "REG", "OT 1.5": "OT15", "OT 2.0": "OT20", "Call Out 1.5": "CO15", "Call Out 2.0": "CO20" };
export const PAY_RATE: Record<TimeType, number> = { Regular: 1, "OT 1.5": 1.5, "OT 2.0": 2, "Call Out 1.5": 1.5, "Call Out 2.0": 2 };
/** Default pay period: every second Friday from this one. */
export const DEFAULT_PERIOD = { days: 14, anchor: "2026-01-02" };

const addDays = (iso: string, n: number) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dayNo = (iso: string) => Math.round(Date.parse(iso + "T12:00:00Z") / 864e5);

/** The pay period holding `date` (offset -1 = the one before), as [first day, last day]. */
export function payPeriod(date: string, cfg: PayrollCfg = {}, offset = 0): [string, string] {
  const days = cfg.periodDays && cfg.periodDays > 0 ? cfg.periodDays : DEFAULT_PERIOD.days;
  const anchor = cfg.periodAnchor || DEFAULT_PERIOD.anchor;
  const k = Math.floor((dayNo(date) - dayNo(anchor)) / days) + offset;
  const from = addDays(anchor, k * days);
  return [from, addDays(from, days - 1)];
}

/** GPP "Export - Payroll" column order. Rate = pay multiplier of the time type; Earning = the payroll earning code. */
export const PAYROLL_HEADERS = ["Time ID", "Person ID", "Emp #", "Person", "Work Date", "WO", "Contract", "Hours", "Rate", "Earning", "Type", "Note", "Bus Unit", "Site"];
export interface PayrollFilter { from: string; to: string; personId?: number; businessUnit?: string }
export interface PayrollLookups { person: (id?: number) => Person | undefined; bu: (w: WorkOrder) => string | undefined; site: (w: WorkOrder) => string | undefined }
export type PayrollLine = { w: WorkOrder; t: TimeEntry & { date: string } };

export function payrollLines(wos: WorkOrder[], f: PayrollFilter, L: PayrollLookups): PayrollLine[] {
  return wos.flatMap((w) => (f.businessUnit && (L.bu(w) ?? "") !== f.businessUnit ? [] : w.time
    .filter((t): t is TimeEntry & { date: string } => !!t.date && t.date >= f.from && t.date <= f.to && (!f.personId || t.personId === f.personId))
    .map((t) => ({ w, t }))))
    .sort((a, b) => (L.person(a.t.personId)?.name ?? "").localeCompare(L.person(b.t.personId)?.name ?? "") || a.t.date.localeCompare(b.t.date) || a.t.id - b.t.id);
}

export function payrollRows(lines: PayrollLine[], L: PayrollLookups, cfg: PayrollCfg = {}): (string | number)[][] {
  const codes = { ...DEFAULT_PAY_CODES, ...Object.fromEntries(Object.entries(cfg.codes ?? {}).filter(([, v]) => v && v.trim())) } as Record<TimeType, string>;
  return lines.map(({ w, t }) => { const p = L.person(t.personId);
    return [t.id, t.personId, p?.employeeNo ?? "", p?.name ?? `#${t.personId}`, t.date, w.id, w.contractId ?? "", Number(t.hours.toFixed(2)), PAY_RATE[t.type].toFixed(2), codes[t.type], t.type, t.note ?? "", L.bu(w) ?? "", L.site(w) ?? ""]; });
}

/** Staff with hours in the export but no employee number: the payroll import would reject their rows. */
export const missingEmpNo = (lines: PayrollLine[], person: PayrollLookups["person"]) =>
  [...new Set(lines.map((l) => l.t.personId))].map((id) => person(id)).filter((p): p is Person => !!p && !p.employeeNo);
