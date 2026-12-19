"use client";
import { validPlan } from "@/lib/pm-terms";
import { handoverRows } from "./planning";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { deferredStorage } from "./idbstore";
import { useEffect, useState } from "react";
import * as seed from "./seed";
import type {
  Building, Contract, Equipment, HistoryItem, Invoice, InvoiceStatus, MaterialEntry, Org, Person,
  QuoteStatus, DeclineReason, Role, RoleStatus, RoleType, TimeEntry, WorkOrder,
} from "./types";
import { nextMaterialNumber } from "./po-number";
import { ID_FLOOR, nextIdAbove } from "./idfloor";
import { actualsInvoiceLines, canRelink, pmDueDate, applySettings, rolesFromContract, lockedInvoiceChange, lockedTimeChange, bcStatHolidays, billing, deriveStatus, retainProgress, DEFAULT_SETTINGS, backfillMilestones, nextRevision, stampMilestones, newUnitCheck, splitHours, timeOffBlocks, withStatus, outOfRange, procedureForType, specText, ymd, type CalcSettings } from "./logic";
import { planMerge, type MergeKind } from "./merge";
/** Append a rate-log entry when rates or markups changed. */
function logRates(prev: Contract, next: Contract, by: string, note: string): Contract {
  const k = (c: Contract) => JSON.stringify([c.rates, c.materialMarkup, c.subtradeMarkup, c.installationMarkup, c.quoteMarkup]);
  if (k(prev) === k(next)) return next;
  const entry = { at: new Date().toISOString(), by, note, before: { journeyman: prev.rates.journeyman, apprentice: prev.rates.apprentice, travel: prev.rates.travel, materialMarkup: prev.materialMarkup } };
  return { ...next, rateLog: [entry, ...(prev.rateLog ?? [])].slice(0, 50) };
}
import { TECH_ROLES } from "./types";
import type { Project, Issue, DocTemplate, SavedSearch, Article, Checklist, DayDone, MaintProfile, Notice, PriceItem, Procedure, Task, TimeOff } from "./types";

/** What a new work order or quote copies from its contract: billed-c/o organization and the pre-authorized amount. */
const fromContract = (c?: Contract): Partial<WorkOrder> => ({ ...(c?.coOrgId ? { coOrgId: c.coOrgId } : {}), ...(c?.preAuth ? { preAuth: c.preAuth } : {}) });

export type Persona = "dispatcher" | "coordinator" | "tech" | "manager" | "ceo";
export const PERSONAS: Record<Persona, { label: string; personId: number; blurb: string }> = {
  dispatcher: { label: "Dispatch", personId: 21, blurb: "Schedules most work orders" },
  coordinator: { label: "Service Coordinator", personId: 20, blurb: "Prices quotes, sources parts" },
  tech: { label: "Senior Tech", personId: 1, blurb: "Self-schedules, creates and sends quotes" },
  manager: { label: "Coordination Manager", personId: 22, blurb: "Reviews every invoice before it goes out" },
  ceo: { label: "CEO", personId: 23, blurb: "Advises on contentious invoices" },
};

interface Data {
  orgs: Org[]; buildings: Building[]; equipment: Equipment[]; people: Person[]; contracts: Contract[];
  workOrders: WorkOrder[]; voidedWorkOrders: WorkOrder[]; invoices: Invoice[]; profiles: MaintProfile[]; settings: CalcSettings; priceBook: PriceItem[]; notices: Notice[]; timeOff: TimeOff[]; tasks: Task[]; procedures: Procedure[]; dayDone: DayDone[]; articles: Article[]; projects: Project[]; issues: Issue[]; docTemplates: DocTemplate[]; savedSearches: SavedSearch[];
  /** Effective permissions from the server (API mode). */
  perms?: string[];
}

interface State extends Data {
  deviceSync?: {tenant:number;email:string;at:string;scope?:string;revision?:string;archive?:{activeDays:number;loaded:number;total:number;maxIds?:{wo:number;invoice:number}}};
  persona: Persona;
  setPersona: (p: Persona) => void;
  reset: () => void;
  setRoleStatus: (woId: number, roleId: number, s: RoleStatus) => void;
  completeAllRoles: (woId: number) => void;
  scheduleRole: (woId: number, roleId: number, personId: number, start: string, end: string) => void;
  addRole: (woId: number, type: RoleType, personId?: number, instruction?: string) => void;
  /** Edit what a role is told to do (T-30). */
  setRoleInstruction: (woId: number, roleId: number, instruction: string) => void;
  removeRole: (woId: number, roleId: number) => void;
  /** Take the person off a role (M-136): the role stays, back to Posted, ready to dispatch again. */
  clearAssignee: (woId: number, roleId: number) => void;
  addTime: (woId: number, e: Omit<TimeEntry, "id">, quoted: boolean) => void;
  /** Hours worked on a date, split into Regular / OT / Call Out by what's already logged that day, weekends and company holidays. */
  addTimeAuto: (woId: number, personId: number, date: string, hours: number, note?: string) => { type: string; hours: number }[];
  addTakeoff: (woId:number, lines:Omit<MaterialEntry,"id">[])=>void;
  addMaterial: (woId: number, e: Omit<MaterialEntry, "id">, quoted: boolean, reserved?:number) => void;
  setMaterialCost: (woId: number, matId: number, cost: number, quoted: boolean) => void;
  /** Purchasing fields on actual material lines (status stamps order/receipt dates; reconciledAt stamps who). */
  updateMaterials: (refs: { woId: number; matId: number }[], patch: Partial<MaterialEntry>) => void;
  removeEntry: (woId: number, id: number, list: "time" | "quotedTime" | "materials" | "quotedMaterials") => void;
  /** Patch one time or material line (T-29). */
  updateEntry: (woId: number, list: "time" | "quotedTime" | "materials" | "quotedMaterials", id: number, patch: Record<string, unknown>) => void;
  /** Put back a removed role or line at its old place (Undo, T-30). */
  restoreItem: (woId: number, list: "roles" | "time" | "quotedTime" | "materials" | "quotedMaterials", item: { id: number }, index: number) => void;
  /** Void a work order with a reason: it leaves every list and stays in the audit trail (T-28). */
  voidWO: (woId: number, reason: string) => void;
  unvoidWO: (woId: number) => void;
  /** Move a work order to another building/contract while it has no invoice; rates follow the new contract (T-28). */
  relinkWO: (woId: number, buildingId: number, contractId: number) => void;
  /** A new quote prefilled from a work order and linked to it (T-28). */
  quoteFromWO: (woId: number) => number;
  updateWO: (woId: number, patch: Partial<WorkOrder>) => void;
  setQuoteStatus: (woId: number, s: QuoteStatus, decline?: { reason: DeclineReason; note?: string }) => void;
  convertQuote: (woId: number) => number;
  createQuote: (wo: Omit<WorkOrder, "id" | "name" | "history" | "createdAt">) => number;
  createWorkOrder: (wo: Omit<WorkOrder, "id" | "name" | "history" | "createdAt">) => number;
  addNote: (woId: number, text: string, flag?: import("./types").NoteFlag, notify?: number[]) => void;
  logFollowUp: (woId: number, how: string) => void;
  resolveNote: (woId: number, noteId: number) => void;
  saveContract: (c: Contract) => void;
  toggleWatch: (woId: number) => void;
  /** Move roles to another person (sick day, reassignment). Keeps schedule; asks for a fresh confirmation. */
  handoffRoles: (items: { woId: number; roleId: number }[], toPersonId: number, note?: string) => number;
  /** Tech takes an unassigned Posted role from the pool. */
  claimRole: (woId: number, roleId: number) => void;
  addPendingWork: (equipmentId: number, text: string) => void;
  donePendingWork: (equipmentId: number, itemId: number, woId?: number) => void;
  /** Copy template rates/markups to every unlocked contract of the same type and service. Returns ids changed. */
  applyRatesTemplate: (templateId: number) => number[];
  /** Raise fixed PM prices by pct (e.g. 0.04) on active invoice-only profiles of unlocked contracts. Returns profile ids. */
  raisePmFees: (pct: number) => number[];
  /** Approved PM proposal → maintenance profile. Returns profile id. */
  proposalToProfile: (woId: number) => number;
  createInvoice: (woId: number, lines?: Invoice["lines"]) => number;
  /** Progress invoice for pct% of the contract value, optionally withholding holdbackPct%. */
  createProgressInvoice: (woId: number, pct: number, holdbackPct: number) => number;
  /** Final invoice: full value less previous billing, plus release of held holdback. */
  createFinalInvoice: (woId: number) => number;
  /** M-506: invoice built from the job's time and materials. */
  createActualsInvoice: (woId: number) => number;
  /** Local demo only (the server stamps these when the API is on). */
  markQboExported: (ids: number[]) => void;
  setInvoiceStatus: (id: number, s: InvoiceStatus, note?: string) => void;
  updateInvoice: (id: number, patch: Partial<Invoice>) => void;
  toggleHold: (woId: number) => void;
  closeWO: (woId: number) => void;
  logEmail: (woId: number, text: string) => void;
  reopenWO: (woId: number) => void;
  updateProfile: (id: number, patch: Partial<MaintProfile>) => void;
  addProfile: (p: Omit<MaintProfile, "id" | "generated">) => void;
  /** Create PM work orders for every active profile due in `ym` ("YYYY-MM"). Returns created WO ids. */
  generatePM: (ym: string, unit?: string) => number[];
  /** M-452: void a run's untouched work orders (no time, parts, invoices or field progress) and let it be generated again. */
  undoPmRun: (ym: string, unit?: string) => { voided: number[]; kept: number[] };
  setSettings: (s: CalcSettings) => void;
  /** Upsert a reference record (org, building, equipment, contact). */
  saveRecord: (kind: "org" | "building" | "equipment" | "contact", rec: { id?: number } & Record<string, unknown>) => number;
  saveNotice: (n: Omit<Notice, "id" | "by" | "createdAt"> & { id?: number }) => void;
  removeNotice: (id: number) => void;
  /** Local (demo) merge; in API mode the server merges and the client re-pulls. */
  mergeLocal: (kind: MergeKind, keepId: number, dropId: number) => string | number;
  saveTimeOff: (t: Omit<TimeOff, "id"> & { id?: number }) => void;
  removeTimeOff: (id: number) => void;
  requestTimeOff: (t: { personId: number; kind: TimeOff["kind"]; start: string; end: string; note?: string; startTime?: string; endTime?: string }) => void;
  decideTimeOff: (id: number, status: "Approved" | "Rejected" | "Withdrawn", note?: string, skipEmail?: boolean) => void;
  /** Adds BC statutory holidays for a year as company holidays (skips dates already there); returns how many were added. */
  addStatHolidays: (year: number) => number;
  /** Draft credit note reversing an invoice (negated lines). */
  createCredit: (invoiceId: number) => number;
  /** New Draft invoice on the same work order with the lines and note copied (GPP Action › Copy To New). */
  copyInvoice: (invoiceId: number) => number;
  saveTask: (t: Omit<Task, "id" | "createdBy" | "createdAt"> & { id?: number }) => void;
  removeTask: (id: number) => void;
  /** Copy a work order or quote: same site, scope and estimate; no actuals, techs unassigned. */
  copyWO: (woId: number) => number;
  requestConfirm: (woId: number, roleId: number) => void;
  saveProcedure: (p: Omit<Procedure, "id"> & { id?: number }) => number;
  saveArticle: (a: Omit<Article, "id" | "updatedAt" | "updatedBy"> & { id?: number }) => number;
  removeArticle: (id: number) => void;
  saveProject: (p: Omit<Project, "id" | "updatedAt" | "updatedBy"> & { id?: number }) => number;
  removeProject: (id: number) => void;
  saveIssue: (i: Omit<Issue, "id" | "reportedAt" | "reportedBy" | "reportedById"> & Partial<Pick<Issue, "id" | "reportedAt" | "reportedBy" | "reportedById">>) => number;
  removeIssue: (id: number) => void;
  saveDocTemplate: (t: Omit<DocTemplate, "id" | "updatedAt" | "updatedBy"> & { id?: number }) => number;
  removeDocTemplate: (id: number) => void;
  saveSearch: (x: Omit<SavedSearch, "id" | "ownerId"> & { id?: number }) => number;
  removeSearch: (id: number) => void;
  removeProcedure: (id: number) => void;
  attachProcedure: (woId: number, procedureId: number) => void;
  tickItem: (woId: number, listIdx: number, itemIdx: number, done: boolean, note?: string) => void;
  /** One task or reading on one piece of equipment in a work order. A reading outside the spec adds an Alert note. */
  unitTask: (woId: number, equipmentId: number, itemIdx: number, patch: { done?: boolean; value?: number | null }) => void;
  markFiltersChanged: (equipmentId: number) => void;
  closeDay: (d: Omit<DayDone, "id" | "at" | "date">) => void;
  confirmDate: (woId: number, roleId: number) => void;
  upsertPrice: (p: Omit<PriceItem, "id" | "updatedAt"> & { id?: number }) => void;
  removePrice: (id: number) => void;
  importItems: (kind: "org" | "building" | "equipment" | "contact" | "contract" | "wo" | "price" | "project", items: { id: number }[]) => void;
}

const fresh = (): Data => structuredClone({
  orgs: seed.orgs, buildings: seed.buildings, equipment: seed.equipment, people: seed.people,
  contracts: seed.contracts, workOrders: seed.workOrders.map(backfillMilestones), voidedWorkOrders: [] as WorkOrder[], invoices: seed.invoices,
  profiles: seed.profiles, settings: DEFAULT_SETTINGS, priceBook: seed.priceBook, notices: seed.notices, timeOff: seed.timeOff, tasks: seed.tasks, procedures: seed.procedures, dayDone: seed.dayDone, articles: seed.articles, projects: seed.projects, issues: seed.issues, docTemplates: seed.docTemplates, savedSearches: [],
});

let seq = Date.now() % 100000;
const nid = () => ++seq;

export const useStore = create<State>()(
  persist(
    (set, get) => {
      const me = () => get().people.find((p) => p.id === PERSONAS[get().persona].personId)!.name;
      const materialId = () => nextMaterialNumber(new Set(get().workOrders.flatMap(w=>[...w.materials,...w.quotedMaterials].map(m=>m.id))));
      const hist = (kind: HistoryItem["kind"], text: string): HistoryItem => ({ id: nid(), at: new Date().toISOString(), by: me(), kind, text });
      // Closed accounting period: refuse locally (the server refuses too) and say why.
      const refuse = (msg: string) => { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("plenum-error", { detail: msg })); };
      const patchWO = (woId: number, fn: (w: WorkOrder) => WorkOrder) =>
        set((s) => {
          const w = s.workOrders.find((x) => x.id === woId); if (!w) return {};
          const changed = retainProgress(w, fn(w)); const err = lockedTimeChange(w, changed, s.settings.booksClosedThrough);
          if (err) { refuse(err); return {}; }
          // Milestones are stamped here for the screen; the server stamps them again on save (T-27).
          const next = stampMilestones(w, changed, new Date().toISOString(), me());
          return { workOrders: s.workOrders.map((x) => (x.id === woId ? next : x)) };
        });
      const patchInvoice = (id: number, fn: (i: Invoice) => Invoice) =>
        set((s) => {
          const i = s.invoices.find((x) => x.id === id); if (!i) return {};
          const next = fn(i); const err = lockedInvoiceChange(i, next, s.settings.booksClosedThrough);
          if (err) { refuse(err); return {}; }
          return { invoices: s.invoices.map((x) => (x.id === id ? next : x)) };
        });
      const withStatusLog = (before: WorkOrder, after: WorkOrder): WorkOrder => {
        const a = deriveStatus(before), b = deriveStatus(after);
        return a === b ? after : { ...after, history: [hist("Status", `WO status ${a} → ${b}`), ...after.history] };
      };
      return {
        ...fresh(),
        persona: "dispatcher",
        setPersona: (persona) => set({ persona }),
        reset: () => set({ ...fresh() }),

        setRoleStatus: (woId, roleId, st) => patchWO(woId, (w) => {
          const r = w.roles.find((r) => r.id === roleId)!;
          const next = { ...w, roles: w.roles.map((r) => (r.id === roleId ? { ...r, status: st } : r)),
            history: [hist("Change", `${r.type} → ${st}`), ...w.history] };
          return withStatusLog(w, next);
        }),
        completeAllRoles: (woId) => patchWO(woId, (w) => withStatusLog(w, {
          ...w, roles: w.roles.map((r) => (r.personId && r.status !== "Declined" ? { ...r, status: "Complete" } : r)),
          history: [hist("Change", "All assignments set to Complete"), ...w.history],
        })),
        scheduleRole: (woId, roleId, personId, start, end) => patchWO(woId, (w) => {
          const p = get().people.find((p) => p.id === personId)!;
          return withStatusLog(w, {
            ...w,
            roles: w.roles.map((r) => (r.id === roleId ? { ...r, personId, start, end, status: r.status === "Responding" ? r.status : "Assigned", confirmedAt: r.start === start && r.personId === personId ? r.confirmedAt : undefined } : r)),
            history: [hist("Change", `Scheduled ${p.name} ${new Date(start).toLocaleString("en-CA", { weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false })}`), ...w.history],
          });
        }),
        addRole: (woId, type, personId, instruction) => patchWO(woId, (w) => ({
          ...w, roles: [...w.roles, { id: nid(), type, personId, status: personId ? "Assigned" : "Holding", ...(instruction?.trim() ? { instruction: instruction.trim() } : {}) } as Role],
          history: [hist("Change", `Added role ${type}`), ...w.history],
        })),
        setRoleInstruction: (woId, roleId, instruction) => patchWO(woId, (w) => ({ ...w, roles: w.roles.map((r) => (r.id === roleId ? { ...r, instruction: instruction.trim() || undefined } : r)),
          history: [hist("Change", `${w.roles.find((r) => r.id === roleId)?.type ?? "Role"} instruction ${instruction.trim() ? "updated" : "cleared"}`), ...w.history] })),
        removeRole: (woId, roleId) => patchWO(woId, (w) => withStatusLog(w, { ...w, roles: w.roles.filter((r) => r.id !== roleId) })),
        clearAssignee: (woId, roleId) => patchWO(woId, (w) => {
          const r = w.roles.find((x) => x.id === roleId); const who = get().people.find((p) => p.id === r?.personId)?.name;
          return withStatusLog(w, { ...w, roles: w.roles.map((x) => (x.id === roleId ? { ...x, personId: undefined, status: "Posted" as RoleStatus, confirmRequestedAt: undefined, confirmedAt: undefined } : x)),
            history: [hist("Change", `${r?.type ?? "Role"}: ${who ?? "assignee"} taken off, back to Posted`), ...w.history] });
        }),
        addTimeAuto: (woId, personId, date, hours, note) => {
          const already = get().workOrders.flatMap((w) => w.time).filter((t) => t.personId === personId && t.date === date).reduce((a, t) => a + t.hours, 0);
          const hol = new Set(get().timeOff.filter((t) => t.personId === 0 && t.kind === "Stat holiday" && timeOffBlocks(t)).flatMap((t) => { const d: string[] = []; for (let x = Date.parse(t.start + "T12:00:00Z"); x <= Date.parse(t.end + "T12:00:00Z"); x += 864e5) d.push(new Date(x).toISOString().slice(0, 10)); return d; }));
          const parts = splitHours(date, already, hours, hol);
          patchWO(woId, (w) => ({ ...w, time: [...w.time, ...parts.map((p) => ({ id: nid(), personId, date, hours: p.hours, type: p.type, ...(note ? { note } : {}) }))] }));
          return parts;
        },
        addTime: (woId, e, quoted) => patchWO(woId, (w) => quoted
          ? { ...w, quotedTime: [...w.quotedTime, { ...e, id: nid() }] }
          : { ...w, time: [...w.time, { ...e, id: nid() }] }),
        addTakeoff: (woId, lines) => patchWO(woId,w=>w.kind==="QO" && w.quoteStatus==="Draft" && !w.closed
          ? {...w,quotedMaterials:[...w.quotedMaterials,...lines.map(line=>({...line,id:nid(),createdAt:new Date().toISOString()}))]} : w),
        addMaterial: (woId, e, quoted, reserved) => patchWO(woId, (w) => quoted
          ? { ...w, quotedMaterials: [...w.quotedMaterials, { ...e, id: nid(), createdAt: new Date().toISOString() }] }
          : { ...w, materials: [...w.materials, { ...e, id: reserved ?? materialId(), createdAt: new Date().toISOString() }] }),
        setMaterialCost: (woId, matId, cost, quoted) => patchWO(woId, (w) => {
          const k = quoted ? "quotedMaterials" : "materials";
          return { ...w, [k]: w[k].map((m) => (m.id === matId ? { ...m, unitCost: cost } : m)) };
        }),
        updateMaterials: (refs, patch) => {
          const byWo = new Map<number, Set<number>>();
          for (const r of refs) byWo.set(r.woId, (byWo.get(r.woId) ?? new Set()).add(r.matId));
          for (const [woId, ids] of byWo) patchWO(woId, (w) => ({ ...w, materials: w.materials.map((m) => {
            if (!ids.has(m.id)) return m;
            let n: MaterialEntry = { ...m, ...patch };
            if (patch.status) n = withStatus({ ...m, ...patch }, patch.status);
            if (patch.reconciledAt) n.reconciledBy = me();
            return n;
          }) }));
        },
        removeEntry: (woId, id, list) => patchWO(woId, (w) => ({ ...w, [list]: (w[list] as { id: number }[]).filter((x) => x.id !== id) })),
        updateEntry: (woId, list, id, patch) => patchWO(woId, (w) => ({ ...w, [list]: (w[list] as { id: number }[]).map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
        restoreItem: (woId, list, item, index) => patchWO(woId, (w) => {
          const arr = (w[list] as { id: number }[]).filter((x) => x.id !== item.id); arr.splice(Math.min(index, arr.length), 0, item);
          const next = { ...w, [list]: arr } as WorkOrder;
          return list === "roles" ? withStatusLog(w, next) : next;
        }),
        voidWO: (woId, reason) => {
          const at = new Date().toISOString();
          patchWO(woId, (w) => ({ ...w, voided: { at, by: me(), reason }, history: [hist("Change", `Work order voided: ${reason}`), ...w.history] }));
          // Second step: out of the working lists (the change above is already on its way to the server).
          set((s) => { const w = s.workOrders.find((x) => x.id === woId); return w?.voided ? { workOrders: s.workOrders.filter((x) => x.id !== woId), voidedWorkOrders: [w, ...s.voidedWorkOrders.filter((x) => x.id !== woId)] } : {}; });
        },
        unvoidWO: (woId) => {
          const w = get().voidedWorkOrders.find((x) => x.id === woId); if (!w) return;
          set((s) => ({ voidedWorkOrders: s.voidedWorkOrders.filter((x) => x.id !== woId), workOrders: [w, ...s.workOrders.filter((x) => x.id !== woId)] }));
          patchWO(woId, (x) => { const { voided, ...rest } = x; void voided; return { ...rest, history: [hist("Change", "Work order restored"), ...x.history] }; });
        },
        relinkWO: (woId, buildingId, contractId) => {
          const c = get().contracts.find((x) => x.id === contractId); const b = get().buildings.find((x) => x.id === buildingId); if (!c || !b) return;
          patchWO(woId, (w) => {
            if (!canRelink(w.id, get().invoices)) { refuse("This work order has an invoice — cancel it before changing the building or contract."); return w; }
            const was = `${get().buildings.find((x) => x.id === w.buildingId)?.name ?? w.buildingId} / contract ${w.contractId}`;
            return { ...w, buildingId, contractId, orgId: c.orgId, coOrgId: c.coOrgId, preAuth: c.preAuth, equipmentIds: w.buildingId === buildingId ? w.equipmentIds : [],
              history: [hist("Change", `Moved from ${was} to ${b.name} / contract ${c.id}; rates follow the new contract`), ...w.history] };
          });
        },
        quoteFromWO: (woId) => {
          const w = get().workOrders.find((x) => x.id === woId)!;
          const id = get().createQuote({ kind: "QO", contractId: w.contractId, buildingId: w.buildingId, orgId: w.orgId, equipmentIds: w.equipmentIds, urgency: w.urgency, billType: "Billable", estimate: "Firm Price",
            pricePending: false, customerRequest: w.customerRequest, workRecommended: w.workRecommended ?? w.workPerformed, quoteStatus: "Draft", roles: [], quotedTime: [], quotedMaterials: [], time: [], materials: [], previousWoId: w.id,
            ...(w.rateOverride ? { rateOverride: w.rateOverride } : {}), ...(w.po ? { po: w.po } : {}) });
          const parents=get().projects.filter(p=>p.woIds.includes(woId)&&!["Done","Cancelled"].includes(p.status)&&(!p.orgId||p.orgId===w.orgId));
          if(parents.length===1&&parents[0].woIds.length<500)get().saveProject({...parents[0],woIds:[...parents[0].woIds,id]});
          patchWO(woId, (x) => ({ ...x, quoteId: id, history: [hist("Change", `Quote ${id} created from this work order`), ...x.history] }));
          return id;
        },
        updateWO: (woId, patch) => patchWO(woId, (w) => ({ ...w, ...patch })),
        setQuoteStatus: (woId, st, decline) => patchWO(woId, (w) => ({
          ...w, quoteStatus: st, pricePending: st === "Draft" || st === "Pricing",
          // Sending a quote that was sent before is a new revision (B, C …).
          ...(st === "Sent" && w.quoteSentAt ? { quoteRevision: nextRevision(w.quoteRevision) } : {}),
          ...(st === "Declined" && decline ? { declineReason: decline.reason, ...(decline.note?.trim() ? { declineNote: decline.note.trim() } : {}) } : {}),
          quoteSentAt: st === "Sent" ? new Date().toISOString() : w.quoteSentAt,
          validUntil: st === "Sent" ? (w.validUntil && w.validUntil >= ymd(new Date()) ? w.validUntil : ymd(new Date(Date.now() + (get().settings.quoteValidDays ?? 30) * 864e5))) : w.validUntil,
          history: [hist("Status", st === "Sent" ? `Quote sent${w.quoteSentAt ? ` (revision ${nextRevision(w.quoteRevision)})` : ""} – posted to Customer Portal` : `Quote → ${st}`), ...(st === "Declined" && decline ? [hist("Change", `Decline reason: ${decline.reason}${decline.note?.trim() ? ` — ${decline.note.trim()}` : ""}`)] : []), ...w.history],
        })),
        convertQuote: (woId) => {
          patchWO(woId, (w) => ({
            ...w, kind: "WO", name: w.name.replace(/-QO$/, "-WO"),
            roles: [...w.roles.filter((r) => r.type !== "Service Coordinator").map((r) => (r.type === "Primary Tech" ? { ...r, status: "Holding" as RoleStatus, start: undefined, end: undefined } : TECH_ROLES.includes(r.type) && r.status === "Complete" ? { ...r, quoteOnly: true } : r))],
            history: [hist("Change", "Approved quote converted to work order"), ...w.history],
          }));
          return woId;
        },
        createQuote: (input) => {
          const id = nextIdAbove([...get().workOrders.map((w) => w.id), ...get().voidedWorkOrders.map((w) => w.id)], ID_FLOOR.wo);
          const b = get().buildings.find((b) => b.id === input.buildingId)!;
          const c = get().contracts.find((x) => x.id === input.contractId);
          set((s) => ({ workOrders: [{ ...fromContract(c), ...input, id, name: `${b.name}-${id}-QO`, createdAt: new Date().toISOString(), history: [hist("Change", "Quote created")] }, ...s.workOrders] }));
          return id;
        },
        createWorkOrder: (input) => {
          const id = nextIdAbove([...get().workOrders.map((w) => w.id), ...get().voidedWorkOrders.map((w) => w.id)], ID_FLOOR.wo);
          const b = get().buildings.find((b) => b.id === input.buildingId)!;
          const c = get().contracts.find((x) => x.id === input.contractId);
          set((s) => ({ workOrders: [{ ...fromContract(c), ...input, id, name: `${b.name}-${id}-WO`, createdAt: new Date().toISOString(), history: [hist("Change", "Work order created")] }, ...s.workOrders] }));
          return id;
        },
        logFollowUp: (woId, how) => { const at = new Date().toISOString(); const h = how.trim().slice(0, 200) || "Followed up";
          patchWO(woId, (w) => ({ ...w, followUps: [...(w.followUps ?? []), { at, by: me(), how: h }], history: [hist("Note", `Quote follow-up: ${h}`), ...w.history] })); },
        addNote: (woId, text, flag, notify) => patchWO(woId, (w) => ({ ...w, history: [{ ...hist("Note", text), ...(flag ? { flag } : {}), ...(notify?.length ? { notify } : {}) }, ...w.history] })),
        resolveNote: (woId, noteId) => patchWO(woId, (w) => ({ ...w, history: w.history.map((h) => (h.id === noteId ? { ...h, resolvedAt: new Date().toISOString(), resolvedBy: me() } : h)) })),
        saveContract: (c) => set((s) => {
          const prev = s.contracts.find((x) => x.id === c.id);
          const next = prev ? logRates(prev, c, me(), "Edited") : c;
          return { contracts: prev ? s.contracts.map((x) => (x.id === c.id ? next : x)) : [...s.contracts, c] };
        }),
        handoffRoles: (items, toPersonId, note) => {
          const to = get().people.find((p) => p.id === toPersonId)!;
          for (const it of items) patchWO(it.woId, (w) => {
            const r = w.roles.find((x) => x.id === it.roleId); if (!r) return w;
            const from = get().people.find((p) => p.id === r.personId)?.name ?? "unassigned";
            return { ...w, roles: w.roles.map((x) => (x.id === it.roleId ? { ...x, personId: toPersonId, status: x.start ? "Assigned" as RoleStatus : x.status === "Posted" ? "Holding" as RoleStatus : x.status, confirmedAt: undefined, confirmRequestedAt: undefined } : x)),
              history: [hist("Change", `${r.type} handed off from ${from} to ${to.name}${note ? ` – ${note}` : ""}`), ...w.history] };
          });
          return items.length;
        },
        claimRole: (woId, roleId) => { const me = PERSONAS[get().persona].personId; const name = get().people.find((p) => p.id === me)?.name;
          patchWO(woId, (w) => ({ ...w, roles: w.roles.map((r) => (r.id === roleId && !r.personId ? { ...r, personId: me, status: "Holding" as RoleStatus } : r)), history: [hist("Change", `${name} took the posted role from the pool`), ...w.history] })); },
        toggleWatch: (woId) => { const pid = PERSONAS[get().persona].personId; patchWO(woId, (w) => ({ ...w, watchers: (w.watchers ?? []).includes(pid) ? (w.watchers ?? []).filter((x) => x !== pid) : [...(w.watchers ?? []), pid] })); },
        addPendingWork: (equipmentId, text) => set((s) => ({ equipment: s.equipment.map((e) => (e.id === equipmentId ? { ...e, pendingWork: [...(e.pendingWork ?? []), { id: Date.now(), text, by: me(), at: new Date().toISOString() }] } : e)) })),
        donePendingWork: (equipmentId, itemId, woId) => set((s) => ({ equipment: s.equipment.map((e) => (e.id === equipmentId ? { ...e, pendingWork: (e.pendingWork ?? []).map((p) => (p.id === itemId ? { ...p, doneAt: new Date().toISOString(), doneBy: me(), doneWO: woId } : p)) } : e)) })),
        applyRatesTemplate: (templateId) => {
          const t = get().contracts.find((c) => c.id === templateId)!;
          const targets = get().contracts.filter((c) => c.id !== t.id && c.type === t.type && c.serviceType === t.serviceType && !c.lockRates);
          set((s) => ({ contracts: s.contracts.map((c) => (targets.some((x) => x.id === c.id) ? logRates(c, { ...c, rates: { ...t.rates }, materialMarkup: t.materialMarkup, subtradeMarkup: t.subtradeMarkup, installationMarkup: t.installationMarkup, quoteMarkup: t.quoteMarkup }, me(), `Set from template #${t.id}`) : c)) }));
          return targets.map((c) => c.id);
        },
        raisePmFees: (pct) => {
          const st = get();
          const ids = st.profiles.filter((p) => p.active && p.invoiceOnly && p.price && !st.contracts.find((c) => c.id === p.contractId)?.lockRates).map((p) => p.id);
          set((s) => ({ profiles: s.profiles.map((p) => (ids.includes(p.id) ? { ...p, price: Math.round((p.price ?? 0) * (1 + pct) * 100) / 100 } : p)) }));
          return ids;
        },
        proposalToProfile: (woId) => {
          const st = get(); const w = st.workOrders.find((x) => x.id === woId)!; if (!w || w.kind !== "QO" || w.closed || w.voided || w.quoteStatus !== "Approved" || !validPlan(w.pmProposal)) return 0;
          const pp = w.pmProposal!;
          const id = Math.max(700, ...st.profiles.map((p) => p.id)) + 1;
          const b = st.buildings.find((x) => x.id === w.buildingId)!;
          const techId = w.roles.find((r) => r.type === "Primary Tech")?.personId;
          set((s) => ({ profiles: [...s.profiles, { id, name: `PM – ${b.name}`, contractId: w.contractId, buildingId: w.buildingId, months: pp.months, hours: pp.hours, techIds: techId ? [techId] : [],
            equipmentIds: w.equipmentIds, description: w.workRecommended || w.customerRequest, active: true, generated: [], invoiceOnly: true, price: pp.pricePerVisit, procedureId: pp.procedureId }] }));
          patchWO(woId, (x) => ({ ...x, closed: true, history: [hist("Change", `Maintenance profile #${id} created from approved PM proposal`), ...x.history] }));
          return id;
        },
        createInvoice: (woId, lines) => {
          const id = nextIdAbove(get().invoices.map((i) => i.id), ID_FLOOR.invoice);
          set((s) => ({ invoices: [{ id, woId, date: ymd(new Date()), status: "Draft", progress: !!lines, lines: lines ?? [{ kind: "Work Noted Above", description: "Per work performed", amount: 0 }] }, ...s.invoices] }));
          patchWO(woId, (w) => ({ ...w, history: [hist("Change", `Invoice ${id} created`), ...w.history] }));
          return id;
        },
        createProgressInvoice: (woId, pct, holdbackPct) => {
          const st = get(); const w = st.workOrders.find((x) => x.id === woId)!; const c = st.contracts.find((x) => x.id === w.contractId)!;
          const b = billing(w, c, st.people, st.invoices);
          const amount = Math.min(b.remaining, Math.round(b.value * pct) / 100);
          const id = nextIdAbove(st.invoices.map((i) => i.id), ID_FLOOR.invoice);
          const lines: Invoice["lines"] = [{ kind: "Progress", description: `Progress billing #${b.count + 1}: ${pct}% of ${b.value.toLocaleString("en-CA", { style: "currency", currency: "CAD" })}`, amount }];
          if (holdbackPct > 0) lines.push({ kind: "Holdback", description: `Holdback ${holdbackPct}% (Builders Lien Act)`, amount: -Math.round(amount * holdbackPct) / 100 });
          set((s) => ({ invoices: [{ id, woId, date: ymd(new Date()), status: "Draft", progress: true, lines }, ...s.invoices] }));
          patchWO(woId, (x) => ({ ...x, history: [hist("Change", `Progress invoice ${id} created (${pct}%)`), ...x.history] }));
          return id;
        },
        markQboExported: (ids) => { const at = new Date().toISOString(); set((s) => ({ invoices: s.invoices.map((i) => (ids.includes(i.id) ? { ...i, qboExportedAt: at, qboExportedBy: me(), qboReexport: undefined } : i)) })); },
        createFinalInvoice: (woId) => {
          const st = get(); const w = st.workOrders.find((x) => x.id === woId)!; const c = st.contracts.find((x) => x.id === w.contractId)!;
          const b = billing(w, c, st.people, st.invoices);
          const id = nextIdAbove(st.invoices.map((i) => i.id), ID_FLOOR.invoice);
          const lines: Invoice["lines"] = [{ kind: "Work Noted Above", description: "Total contract value", amount: Math.round(b.value * 100) / 100 }];
          if (b.gross > 0) lines.push({ kind: "Less previous billing", description: "Less progress billings to date", amount: -Math.round(b.gross * 100) / 100 });
          if (b.outstandingHoldback > 0) lines.push({ kind: "Holdback release", description: "Release of holdback (due after lien period)", amount: Math.round(b.outstandingHoldback * 100) / 100 });
          set((s) => ({ invoices: [{ id, woId, date: ymd(new Date()), status: "Draft", progress: false, lines }, ...s.invoices] }));
          patchWO(woId, (x) => ({ ...x, history: [hist("Change", `Final invoice ${id} created`), ...x.history] }));
          return id;
        },
        createActualsInvoice: (woId) => {
          const st = get(); const w = st.workOrders.find((x) => x.id === woId)!; const c = st.contracts.find((x) => x.id === w.contractId)!;
          const id = nextIdAbove(st.invoices.map((i) => i.id), ID_FLOOR.invoice);
          const lines = actualsInvoiceLines(w, c, st.people, st.invoices);
          set((s) => ({ invoices: [{ id, woId, date: ymd(new Date()), status: "Draft", progress: false, lines }, ...s.invoices] }));
          patchWO(woId, (x) => ({ ...x, history: [hist("Change", `Invoice ${id} created from actuals`), ...x.history] }));
          return id;
        },
        setInvoiceStatus: (id, st, note) => {
          patchInvoice(id, (i) => ({ ...i, status: st, reviewNote: note ?? i.reviewNote }));
          // Not mirrored into WO history: the invoice change may be rejected by the server; the API keeps an audit log.
        },
        updateInvoice: (id, patch) => patchInvoice(id, (i) => ({ ...i, ...patch })),
        toggleHold: (woId) => patchWO(woId, (w) => ({ ...w, onHold: !w.onHold, history: [hist("Change", w.onHold ? "Released from hold" : "Put on hold"), ...w.history] })),
        closeWO: (woId) => patchWO(woId, (w) => withStatusLog(w, { ...w, closed: true })),
        logEmail: (woId, text) => patchWO(woId, (w) => ({ ...w, history: [hist("Email Sent", text), ...w.history] })),
        reopenWO: (woId) => patchWO(woId, (w) => withStatusLog(w, { ...w, closed: false })),
        updateProfile: (id, patch) => set((s) => ({ profiles: s.profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),
        addProfile: (p) => set((s) => ({ profiles: [...s.profiles, { ...p, id: Math.max(700, ...s.profiles.map((x) => x.id)) + 1, generated: [] }] })),
        undoPmRun: (ym, unit) => {
          const st = get();
          const run = st.workOrders.filter((w) => w.pmPeriod === ym && w.profileId != null && (!unit || st.contracts.find((c) => c.id === w.contractId)?.businessUnit === unit));
          const started = (w: WorkOrder) => w.time.length > 0 || w.materials.length > 0 || st.invoices.some((i) => i.woId === w.id)
            || w.roles.some((r) => r.status === "Responding" || r.status === "Incomplete" || r.status === "Complete") || !!w.closed;
          const voided = run.filter((w) => !started(w)).map((w) => w.id); const kept = run.filter(started).map((w) => w.id);
          for (const id of voided) get().voidWO(id, `Maintenance run ${ym}${unit ? ` (${unit})` : ""} undone`);
          const back = new Set(run.filter((w) => voided.includes(w.id)).map((w) => w.profileId!));
          for (const w of run) if (kept.includes(w.id)) back.delete(w.profileId!);
          if (back.size) set((s) => ({ profiles: s.profiles.map((p) => (back.has(p.id) ? { ...p, generated: p.generated.filter((x) => x !== ym) } : p)) }));
          return { voided, kept };
        },
        generatePM: (ym, unit) => {
          const month = Number(ym.slice(5, 7));
          const st = get();
          const due = st.profiles.filter((p) => p.active && p.months.includes(month) && !p.generated.includes(ym)
            && (!unit || st.contracts.find((c) => c.id === p.contractId)?.businessUnit === unit));
          let id = nextIdAbove([...st.workOrders.map((w) => w.id), ...st.voidedWorkOrders.map((w) => w.id)], ID_FLOOR.wo) - 1;
          const created: WorkOrder[] = due.map((p) => {
            const c = st.contracts.find((c) => c.id === p.contractId)!;
            const b = st.buildings.find((b) => b.id === p.buildingId)!;
            id += 1;
            const dueDate = pmDueDate(ym, p.dueDay);
            return {
              id, kind: "WO", name: `${b.name}-${id}-WO`, contractId: c.id, buildingId: b.id, orgId: c.orgId,
              equipmentIds: p.equipmentIds, createdAt: new Date().toISOString(), due: dueDate, urgency: "Low",
              billType: c.allInclusive ? "Non-Billable All-Inclusive" : "Billable", estimate: "Firm Price", pricePending: false,
              customerRequest: `PM: ${p.name}. ${p.description}`,
              internalInstructions: [`Generated from maintenance profile #${p.id} for ${ym}`, p.filterInstructions ? `Filters: ${p.filterInstructions}` : ""].filter(Boolean).join("\n"),
              ...((p.po || c.poDefault) ? { po: p.po || c.poDefault } : {}),
              ...fromContract(c),
              roles: [
                { id: nid(), type: "Primary Tech", personId: p.techIds[0], status: p.techIds[0] ? "Assigned" : "Holding" },
                ...p.techIds.slice(1).map((pid) => ({ id: nid(), type: "Secondary Tech" as RoleType, personId: pid, status: "Assigned" as RoleStatus })),
                ...rolesFromContract(c, "pm", nid),
              ],
              quotedTime: p.techIds.map((pid, i) => ({ id: nid(), personId: pid, hours: p.techHours?.[i] ?? (i === 0 ? p.hours : 0), type: "Regular" as const })).filter((q) => q.hours > 0),
              time: [], quotedMaterials: [], materials: [],
              history: [hist("Change", `PM work order generated from profile "${p.name}" (${ym})`)],
              profileId: p.id, pmPeriod: ym, invoiceOnly: !!p.invoiceOnly,
              checklists: (() => { const pr = st.procedures.find((x) => x.id === p.procedureId); return pr ? [{ procedureId: pr.id, name: pr.name, items: pr.steps.map((t) => ({ text: t, done: false })) }] : []; })(),
            };
          });
          // Invoice-only profiles: draft invoice at the agreed price, ready for review.
          let invId = nextIdAbove(st.invoices.map((i) => i.id), ID_FLOOR.invoice) - 1;
          const newInvoices = created.filter((w) => w.invoiceOnly).map((w) => {
            const p = due.find((x) => x.id === w.profileId)!;
            return { id: ++invId, woId: w.id, date: ymd(new Date()), status: "Draft" as const, progress: false,
              lines: [{ kind: "Per Agreement" as const, description: `${p.name} (${ym})`, amount: p.price ?? 0 }] };
          });
          set((s) => ({
            invoices: [...newInvoices, ...s.invoices],
            workOrders: [...created, ...s.workOrders],
            profiles: s.profiles.map((p) => (due.some((d) => d.id === p.id) ? { ...p, generated: [...p.generated, ym] } : p)),
          }));
          return created.map((w) => w.id);
        },
        setSettings: (settings) => { applySettings(settings); set({ settings }); },
        saveRecord: (kind, rec) => {
          const key = ({ org: "orgs", building: "buildings", equipment: "equipment", contact: "people" } as const)[kind];
          const list = get()[key] as { id: number }[];
          const id = rec.id ?? Math.max(0, ...list.map((x) => x.id)) + 1;
          const item = { ...(list.find((x) => x.id === id) ?? {}), ...rec, id, ...(kind === "contact" ? { kind: "contact" } : {}) };
          set({ [key]: list.some((x) => x.id === id) ? list.map((x) => (x.id === id ? item : x)) : [...list, item] } as Partial<State>);
          return id;
        },
        saveNotice: (n) => set((s) => {
          const id = n.id ?? Math.max(0, ...s.notices.map((x) => x.id)) + 1;
          const prev = s.notices.find((x) => x.id === id);
          const item: Notice = { ...n, id, by: prev?.by ?? me(), createdAt: prev?.createdAt ?? new Date().toISOString() } as Notice;
          return { notices: prev ? s.notices.map((x) => (x.id === id ? item : x)) : [item, ...s.notices] };
        }),
        removeNotice: (id) => set((s) => ({ notices: s.notices.filter((x) => x.id !== id) })),
        mergeLocal: (kind, keepId, dropId) => {
          const st = get();
          const plan = planMerge(st, kind, keepId, dropId);
          if (typeof plan === "string") return plan;
          const by = (k: string) => new Map(plan.changed.filter((c) => c.kind === k).map((c) => [c.data.id, c.data]));
          const upd = <T extends { id: number }>(arr: T[], k: string) => { const m = by(k); return arr.map((x) => (m.get(x.id) as T | undefined) ?? x); };
          set((s) => ({
            orgs: upd(s.orgs, "org").filter((x) => !(kind === "org" && x.id === dropId)),
            buildings: upd(s.buildings, "building").filter((x) => !(kind === "building" && x.id === dropId)),
            equipment: upd(s.equipment, "equipment").filter((x) => !(kind === "equipment" && x.id === dropId)),
            people: upd(s.people, "person").filter((x) => !(kind === "person" && x.id === dropId)),
            contracts: upd(s.contracts, "contract").filter((x) => !(kind === "contract" && x.id === dropId)),
            workOrders: upd(s.workOrders, "wo"), profiles: upd(s.profiles, "profile"),
            timeOff: upd(s.timeOff, "timeoff"), tasks: upd(s.tasks, "task"), dayDone: upd(s.dayDone, "daydone"), projects: upd(s.projects, "project"), issues: upd(s.issues, "issue"),
          }));
          return plan.changed.length;
        },
        saveTimeOff: (t) => set((s) => {
          const id = t.id ?? Math.max(0, ...s.timeOff.map((x) => x.id)) + 1;
          const item = { ...t, id } as TimeOff;
          return { timeOff: s.timeOff.some((x) => x.id === id) ? s.timeOff.map((x) => (x.id === id ? item : x)) : [...s.timeOff, item] };
        }),
        removeTimeOff: (id) => set((s) => ({ timeOff: s.timeOff.filter((x) => x.id !== id) })),
        requestTimeOff: (t) => set((s) => ({ timeOff: [...s.timeOff, { ...t, id: Math.max(0, ...s.timeOff.map((x) => x.id)) + 1, status: "Requested", requestedAt: new Date().toISOString(), requestedBy: me() }] })),
        decideTimeOff: (id, status, note, skipEmail) => set((s) => ({ timeOff: s.timeOff.map((x) => (x.id === id ? { ...x, status, decidedAt: new Date().toISOString(), decidedBy: me(), skipEmail: skipEmail || undefined, ...(note ? { decisionNote: note } : {}) } : x)) })),
        addStatHolidays: (year) => {
          const have = new Set(get().timeOff.filter((t) => t.personId === 0).map((t) => t.start));
          const add = bcStatHolidays(year).filter((h) => !have.has(h.date));
          let id = Math.max(0, ...get().timeOff.map((x) => x.id));
          set((s) => ({ timeOff: [...s.timeOff, ...add.map((h) => ({ id: ++id, personId: 0, kind: "Stat holiday" as const, start: h.date, end: h.date, note: h.name }))] }));
          return add.length;
        },
        saveTask: (t) => set((s) => {
          const id = t.id ?? Math.max(0, ...s.tasks.map((x) => x.id)) + 1;
          const prev = s.tasks.find((x) => x.id === id);
          const item: Task = { ...prev, ...t, id, createdBy: prev?.createdBy ?? me(), createdById: prev ? prev.createdById : PERSONAS[get().persona].personId, createdAt: prev?.createdAt ?? new Date().toISOString() } as Task;
          return { tasks: prev ? s.tasks.map((x) => (x.id === id ? item : x)) : [...s.tasks, item] };
        }),
        removeTask: (id) => set((s) => ({ tasks: s.tasks.filter((x) => x.id !== id) })),
        copyWO: (woId) => {
          const st = get(); const src = st.workOrders.find((w) => w.id === woId)!;
          const id = nextIdAbove([...st.workOrders.map((w) => w.id), ...st.voidedWorkOrders.map((w) => w.id)], ID_FLOOR.wo);
          const b = st.buildings.find((x) => x.id === src.buildingId)!;
          const techTypes = ["Primary Tech", "Secondary Tech", "Team Leader"];
          const copy: WorkOrder = {
            ...structuredClone(src), id, name: `${b.name}-${id}-${src.kind}`, createdAt: new Date().toISOString(), copiedFrom: src.id,
            closed: false, onHold: false, callback: false, requestedOnline: undefined, workPerformed: undefined,
            quoteStatus: src.kind === "QO" ? "Draft" : undefined, quoteSentAt: undefined, pricingAlertAt: undefined, pricePending: src.kind === "QO",
            roles: src.roles.filter((r) => r.type !== "Service Coordinator").map((r) => techTypes.includes(r.type) ? { id: nid(), type: r.type, status: "Holding" as RoleStatus, skill: r.skill, skills: r.skills, skillRequired: r.skillRequired, instruction: r.instruction } : { ...r, id: nid() }),
            time: [], materials: [],
            history: [hist("Change", `Copied from #${src.id}`)],
          };
          set((s) => ({ workOrders: [copy, ...s.workOrders] }));
          patchWO(src.id, (w) => ({ ...w, history: [hist("Change", `Copied to #${id}`), ...w.history] }));
          return id;
        },
        saveProcedure: (p) => {
          const id = p.id ?? Math.max(0, ...get().procedures.map((x) => x.id)) + 1;
          const item = { ...p, id } as Procedure;
          set((s) => ({ procedures: s.procedures.some((x) => x.id === id) ? s.procedures.map((x) => (x.id === id ? item : x)) : [...s.procedures, item] }));
          return id;
        },
        saveArticle: (a) => {
          const id = a.id ?? Math.max(0, ...get().articles.map((x) => x.id)) + 1;
          const item: Article = { ...a, id, updatedAt: new Date().toISOString(), updatedBy: me() };
          set((s) => ({ articles: s.articles.some((x) => x.id === id) ? s.articles.map((x) => (x.id === id ? item : x)) : [...s.articles, item] }));
          return id;
        },
        removeArticle: (id) => set((s) => ({ articles: s.articles.filter((x) => x.id !== id) })),
        saveProject: (p) => {
          const id = p.id ?? Math.max(0, ...get().projects.map((x) => x.id)) + 1;
          const now = new Date().toISOString(); const prev = get().projects.find((x) => x.id === id);
          const item: Project = { ...p, id, createdAt: prev?.createdAt ?? p.createdAt ?? now, updatedAt: now, updatedBy: me() };
          const st=get(), h=item.handover;
          const jobs=st.workOrders.filter(w=>item.woIds.includes(w.id));
          const contract=st.contracts.find(c=>c.active&&c.id===h?.contract&&(!item.orgId||c.orgId===item.orgId));
          const create=item.status==="Done"&&h&&contract&&jobs.length===item.woIds.length&&
            (prev?.status!=="Done"||prev.handover!==h);
          let last=Math.max(700,...st.profiles.map(x=>x.id));
          const newProfiles=create&&!process.env.NEXT_PUBLIC_API_URL?handoverRows(item,jobs).filter(row=>contract.buildingIds.includes(row.buildingId)&&jobs.some(w=>w.buildingId===row.buildingId)&&!st.profiles.some(x=>x.handoverKey===row.handoverKey)).map(row=>({...row,id:++last,generated:[]})):[];
          set((s) => ({ profiles:newProfiles.length?[...s.profiles,...newProfiles]:s.profiles, projects: s.projects.some((x) => x.id === id) ? s.projects.map((x) => (x.id === id ? item : x)) : [...s.projects, item] }));
          return id;
        },
        // Sub-projects of a deleted project move up to the top level.
        removeProject: (id) => set((s) => ({ projects: s.projects.filter((x) => x.id !== id).map((x) => (x.parentId === id ? { ...x, parentId: undefined, updatedAt: new Date().toISOString(), updatedBy: me() } : x)) })),
        saveIssue: (i) => {
          const st = get(); const id = i.id ?? Math.max(0, ...st.issues.map((x) => x.id)) + 1;
          const prev = st.issues.find((x) => x.id === id);
          const closing = (i.status === "Resolved" || i.status === "Won't fix") && !(prev && (prev.status === "Resolved" || prev.status === "Won't fix"));
          const reopening = (i.status === "Open" || i.status === "In progress") && !!prev?.resolvedAt;
          const item: Issue = { ...i, id, reportedAt: i.reportedAt ?? prev?.reportedAt ?? new Date().toISOString(), reportedBy: i.reportedBy ?? prev?.reportedBy ?? me(),
            reportedById: i.reportedById ?? prev?.reportedById ?? PERSONAS[st.persona].personId,
            ...(closing ? { resolvedAt: new Date().toISOString(), resolvedBy: me() } : {}), ...(reopening ? { resolvedAt: undefined, resolvedBy: undefined } : {}) };
          set((s) => ({ issues: prev ? s.issues.map((x) => (x.id === id ? item : x)) : [...s.issues, item] }));
          return id;
        },
        removeIssue: (id) => set((s) => ({ issues: s.issues.filter((x) => x.id !== id) })),
        saveDocTemplate: (t) => {
          const id = t.id ?? Math.max(0, ...get().docTemplates.map((x) => x.id)) + 1;
          const item: DocTemplate = { ...t, id, updatedAt: new Date().toISOString(), updatedBy: me() };
          set((s) => ({ docTemplates: s.docTemplates.some((x) => x.id === id) ? s.docTemplates.map((x) => (x.id === id ? item : x)) : [...s.docTemplates, item] }));
          return id;
        },
        removeDocTemplate: (id) => set((s) => ({ docTemplates: s.docTemplates.filter((x) => x.id !== id) })),
        // Ids are random: other people's private searches aren't visible here, so "max + 1" could collide.
        saveSearch: (x) => {
          const st = get(); const id = x.id ?? 1 + Math.floor(Math.random() * 2_000_000_000);
          const item: SavedSearch = { ...x, id, ownerId: st.savedSearches.find((y) => y.id === id)?.ownerId ?? PERSONAS[st.persona].personId };
          set((s) => ({ savedSearches: s.savedSearches.some((y) => y.id === id) ? s.savedSearches.map((y) => (y.id === id ? item : y)) : [...s.savedSearches, item] }));
          return id;
        },
        removeSearch: (id) => set((s) => ({ savedSearches: s.savedSearches.filter((x) => x.id !== id) })),
        removeProcedure: (id) => set((s) => ({ procedures: s.procedures.filter((x) => x.id !== id) })),
        attachProcedure: (woId, procedureId) => {
          const pr = get().procedures.find((x) => x.id === procedureId); if (!pr) return;
          const list: Checklist = { procedureId, name: pr.name, items: pr.steps.map((t) => ({ text: t, done: false })) };
          patchWO(woId, (w) => ({ ...w, checklists: [...(w.checklists ?? []), list], history: [hist("Change", `Procedure "${pr.name}" attached`), ...w.history] }));
        },
        tickItem: (woId, li, ii, done, note) => patchWO(woId, (w) => ({
          ...w, checklists: (w.checklists ?? []).map((l, i) => i !== li ? l : { ...l, items: l.items.map((it, j) => j !== ii ? it : { ...it, done, note: note ?? it.note, by: done ? me() : undefined, at: done ? new Date().toISOString() : undefined }) }),
        })),
        unitTask: (woId, eqId, ii, patch) => patchWO(woId, (w) => {
          const eq = get().equipment.find((e) => e.id === eqId);
          const cur = w.unitChecks?.[eqId] ?? (() => { const p = procedureForType(get().procedures, eq?.type); return p ? newUnitCheck(p) : undefined; })();
          if (!cur || !cur.items[ii]) return w;
          const it = cur.items[ii]; const now = new Date().toISOString();
          const value = patch.value !== undefined ? patch.value : it.value;
          const out = it.unit !== undefined || it.min != null || it.max != null ? outOfRange(value, it.min, it.max) : false;
          const done = patch.value !== undefined ? value != null : patch.done ?? it.done;
          const next = { ...it, ...(patch.value !== undefined ? { value } : {}), out: out || undefined, done, by: done ? me() : undefined, at: done ? now : undefined };
          const alert = out && !it.out ? [{ ...hist("Note", `${eq?.tag ?? "Unit"} ${eq?.type ?? ""}: ${it.text} ${value}${it.unit ? " " + it.unit : ""} — outside ${specText(it.min, it.max, it.unit)}`), flag: "Alert" as const }] : [];
          return { ...w, unitChecks: { ...(w.unitChecks ?? {}), [eqId]: { ...cur, items: cur.items.map((x, j) => (j === ii ? next : x)) } }, history: [...alert, ...w.history] };
        }),
        markFiltersChanged: (equipmentId) => set((s) => ({ equipment: s.equipment.map((e) => (e.id === equipmentId ? { ...e, filtersChangedAt: ymd(new Date()) } : e)) })),
        closeDay: (d) => set((s) => {
          const date = ymd(new Date());
          const id = Math.max(0, ...s.dayDone.map((x) => x.id)) + 1;
          return { dayDone: [...s.dayDone.filter((x) => !(x.personId === d.personId && x.date === date)), { ...d, id, date, at: new Date().toISOString() }] };
        }),
        requestConfirm: (woId, roleId) => patchWO(woId, (w) => ({ ...w, roles: w.roles.map((r) => (r.id === roleId ? { ...r, confirmRequestedAt: new Date().toISOString(), confirmedAt: undefined } : r)),
          history: [hist("Change", "Date confirmation requested"), ...w.history] })),
        confirmDate: (woId, roleId) => patchWO(woId, (w) => ({ ...w, roles: w.roles.map((r) => (r.id === roleId ? { ...r, confirmedAt: new Date().toISOString() } : r)),
          history: [hist("Status", "Visit date confirmed"), ...w.history] })),
        createCredit: (invoiceId) => {
          const st = get(); const src = st.invoices.find((i) => i.id === invoiceId)!;
          const id = nextIdAbove(st.invoices.map((i) => i.id), ID_FLOOR.invoice);
          set((s) => ({ invoices: [{ id, woId: src.woId, date: ymd(new Date()), status: "Draft", progress: false, credit: true, creditFor: invoiceId,
            lines: src.lines.map((l) => ({ ...l, description: `Credit: ${l.description}`, amount: -Math.abs(l.amount) })) }, ...s.invoices] }));
          patchWO(src.woId, (w) => ({ ...w, history: [hist("Change", `Credit note ${id} drafted against invoice ${invoiceId}`), ...w.history] }));
          return id;
        },
        copyInvoice: (invoiceId) => {
          const st = get(); const src = st.invoices.find((i) => i.id === invoiceId)!;
          const id = nextIdAbove(st.invoices.map((i) => i.id), ID_FLOOR.invoice);
          set((s) => ({ invoices: [{ id, woId: src.woId, date: ymd(new Date()), status: "Draft", progress: src.progress, note: src.note, ...(src.credit ? { credit: true, creditFor: src.creditFor } : {}),
            lines: src.lines.map((l) => ({ ...l })) }, ...s.invoices] }));
          patchWO(src.woId, (w) => ({ ...w, history: [hist("Change", `${src.credit ? "Credit note" : "Invoice"} ${id} copied from ${invoiceId}`), ...w.history] }));
          return id;
        },
        upsertPrice: (p) => set((s) => {
          const id = p.id ?? Math.max(0, ...s.priceBook.map((x) => x.id)) + 1;
          const item: PriceItem = { ...p, id, updatedAt: new Date().toISOString() } as PriceItem;
          return { priceBook: s.priceBook.some((x) => x.id === id) ? s.priceBook.map((x) => (x.id === id ? item : x)) : [...s.priceBook, item] };
        }),
        removePrice: (id) => set((s) => ({ priceBook: s.priceBook.filter((x) => x.id !== id) })),
        importItems: (kind, items) => set((s) => {
          const key = ({ org: "orgs", building: "buildings", equipment: "equipment", contact: "people", contract: "contracts", wo: "workOrders", price: "priceBook", project: "projects" } as const)[kind];
          const ids = new Set(items.map((i) => i.id));
          // A contract row updates what the file carries and keeps the rest (parties, billing settings), like the server.
          const prev = new Map((s[key] as { id: number }[]).map((x) => [x.id, x]));
          // A project row (M-578) keeps its work orders, milestones and wiki page.
          const merged = kind === "contract" ? items.map((i) => ({ ...(prev.get(i.id) ?? {}), ...i }))
            : kind === "project" ? items.map((i) => { const o = prev.get(i.id) as Project | undefined; return o ? { ...o, ...i, woIds: o.woIds, milestones: o.milestones, wiki: o.wiki, ownerId: o.ownerId } : i; }) : items;
          return { [key]: [...(s[key] as { id: number }[]).filter((x) => !ids.has(x.id)), ...merged] } as Partial<State>;
        }),
      };
    },
    {
      name: "plenum-demo-v1",
      storage: deferredStorage<State>(),
      // Older records loaded on demand stay in memory only, so the device copy stays small.
      partialize: (st) => ({ ...st, workOrders: st.workOrders.filter((w) => !(w as { _archived?: boolean })._archived), invoices: st.invoices.filter((i) => !(i as { _archived?: boolean })._archived) }) as typeof st,
      // Older saved states lack newer collections — fill them from seed.
      merge: (persisted, current) => ({ ...current, ...(persisted as object), ...(!(persisted as State)?.profiles ? { profiles: current.profiles } : {}), ...(!(persisted as State)?.settings ? { settings: current.settings } : {}), ...(!(persisted as State)?.priceBook ? { priceBook: current.priceBook } : {}), ...(!(persisted as State)?.notices ? { notices: current.notices } : {}), ...(!(persisted as State)?.timeOff ? { timeOff: current.timeOff } : {}), ...(!(persisted as State)?.tasks ? { tasks: current.tasks } : {}), ...(!(persisted as State)?.procedures ? { procedures: current.procedures, dayDone: current.dayDone } : {}), ...(!(persisted as State)?.articles ? { articles: current.articles } : {}), ...(!(persisted as State)?.projects ? { projects: current.projects } : {}), ...(!(persisted as State)?.issues ? { issues: current.issues } : {}), ...(!(persisted as State)?.docTemplates ? { docTemplates: current.docTemplates } : {}), ...(!(persisted as State)?.savedSearches ? { savedSearches: current.savedSearches } : {}) }),
      onRehydrateStorage: () => (st) => applySettings(st?.settings),
    },
  ),
);

/** Avoid SSR/localStorage mismatch: render data views only after hydration. */
export function useHydrated() {
  const [h, setH] = useState(false);
  // A large company's device copy is in IndexedDB and loads asynchronously: wait for it, so a fresh server pull is
  // never overwritten by the older device copy arriving late.
  useEffect(() => { if (useStore.persist.hasHydrated()) setH(true); return useStore.persist.onFinishHydration(() => setH(true)); }, []);
  return h;
}

const lookupCache=new WeakMap<object,Map<number,unknown>>()
function indexed<T extends {id:number}>(rows:T[],id?:number):T|undefined{
 if(id==null||!rows)return undefined
 let byId=lookupCache.get(rows)
 if(!byId){byId=new Map();for(const x of rows)if(!byId.has(x.id))byId.set(x.id,x);lookupCache.set(rows,byId)}
 return byId.get(id) as T|undefined
}
export function useLookups() {
  const s = useStore();
  return {
    person: (id?: number) => indexed(s.people,id),
    org: (id?: number) => indexed(s.orgs,id),
    building: (id?: number) => indexed(s.buildings,id),
    contract: (id?: number) => indexed(s.contracts,id),
    equip: (id?: number) => indexed(s.equipment,id),
    wo: (id?: number) => indexed(s.workOrders,id) ?? indexed(s.voidedWorkOrders,id),
  };
}

// Keep calculation settings in sync whenever state is replaced (e.g. API pull).
useStore.subscribe((s, prev) => { if (s.settings !== prev.settings) applySettings(s.settings); });
