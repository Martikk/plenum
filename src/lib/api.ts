"use client";
import {restoreCollections} from "./bootstrap-delta";
import {queueStorage} from "./idbstore";
import {conflicts,resolve,type Clash} from "./offline-review";
import { ID_FLOOR } from "./idfloor";
import { DEFAULT_SETTINGS, rebaseWorkOrder } from "./logic";
import { create } from "zustand";
import { PERSONAS, useStore, type Persona } from "./store";
import type { Invoice, MaintProfile, WorkOrder } from "./types";

/** When unset, the app runs in local demo mode (localStorage only). */
export const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "";
export const apiEnabled = !!API_URL;

const TOKEN_KEY = "plenum-token";
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
const setToken = (t: string | null) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch {} };
/** "Keep me signed in on this device": a refresh token that gets a new session when the 12-hour one ends (T-20). */
const REFRESH_KEY = "plenum-refresh";
const getRefresh = () => { try { return localStorage.getItem(REFRESH_KEY); } catch { return null; } };
const setRefresh = (t: string | null) => { try { if (t) localStorage.setItem(REFRESH_KEY, t); else localStorage.removeItem(REFRESH_KEY); } catch {} };
let refreshing: Promise<boolean> | null = null;
/** Swap the device's refresh token for a fresh session (one request at a time); false when the device was signed out. */
export function refreshSession(): Promise<boolean> {
  const rt = getRefresh(); if (!apiEnabled || !rt) return Promise.resolve(false);
  refreshing ??= fetch(API_URL + "/api/auth/refresh", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ refreshToken: rt }) })
    .then(async (r) => {
      if (r.status === 401) { setRefresh(null); return false; }
      if (!r.ok) return false;
      const b = await r.json(); setToken(b.token); setRefresh(b.refreshToken); try { localStorage.setItem("plenum-user", JSON.stringify(b.user)); } catch {}
      return true;
    }).catch(() => false).finally(() => { refreshing = null; });
  return refreshing;
}

export type Role = Persona | "customer";
export const storedUser = (): { email: string; role: Role } | null => { try { return JSON.parse(localStorage.getItem("plenum-user") ?? "null"); } catch { return null; } };

interface SyncState {
  fieldSites?:{id:number;name:string}[];
  previewAt?:string;
  qboMode?:"off"|"read"|"create";
  ready: boolean; pending: number; error: string | null; user: { email: string; role: Role; mustChange?: boolean } | null;
  /** No connection right now; changes are kept on this device. */
  review?:{id:number;items:Clash[];office:WorkOrder & {_v:number};mine:WorkOrder};offline: boolean; queued: number; notice: string | null;
  /** Work orders older than activeDays (and closed) are not loaded at sign-in. */
  archive: { activeDays: number; loaded: number; total: number } | null;
  /** The signed-in company. */
  tenant: TenantInfo | null; platformAdmin: boolean;
  /** Company policy requires two-factor sign-in for this user and it isn't set up yet. */
  must2fa: boolean;
  /** Saves the server failed on (5xx, timeout): the edit stays on screen until Retry (or the 30-second retry) gets it through. */
  failed: FailedSave[];
  set: (p: Partial<SyncState>) => void;
}
export const useSync = create<SyncState>()((set) => ({ ready: !apiEnabled, pending: 0, error: null, user: null, offline: false, queued: 0, notice: null, archive: null, tenant: null, platformAdmin: false, must2fa: false, failed: [], set: (p) => set(p) }));
export interface FailedSave { key: string; kind: PushKind; id?: number; message: string; at: string }

class ApiError extends Error { constructor(public status: number, msg: string) { super(msg); } }

async function call<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      ...init,
      headers: { "content-type": "application/json", ...(getToken() ? { authorization: `Bearer ${getToken()}` } : {}), ...init.headers },
    });
  } catch {
    throw new ApiError(0, "No connection — your changes are kept on this device and will sync when you're back online");
  }
  const body = await res.json().catch(() => {
    if(path.startsWith("/api/bootstrap") && res.ok) throw new ApiError(0,"Workspace download interrupted. Retry when the connection recovers.");
    return {};
  });
  if (res.status === 401 && !retried && !path.startsWith("/api/auth/") && getRefresh() && (await refreshSession())) return call<T>(path, init, true);
  if (!res.ok) throw new ApiError(res.status, body.error ?? `HTTP ${res.status}`);
  return body as T;
}

type SessionUser = { email: string; role: Role; mustChange?: boolean };
function clearField(){localStorage.removeItem("dv-field-scope");localStorage.removeItem("dv-field-session")}
function startSession(r: { token: string; user: SessionUser; refreshToken?: string }) {
  clearField();const previous=storedUser()
  if(previous?.email!==r.user.email){
    localStorage.removeItem("plenum-demo-v1")
    localStorage.removeItem("plenum-device-owner")
    // An unscoped legacy queue must never be attributed to the next account.
    const legacy=localStorage.getItem("plenum-outbox")
    if(legacy){localStorage.setItem("plenum-legacy:"+(previous?.email??"unknown"),legacy);localStorage.removeItem("plenum-outbox")}
  }
  setToken(r.token); setRefresh(r.refreshToken ?? null);
  try { localStorage.setItem("plenum-user", JSON.stringify(r.user)); } catch {}
  useSync.getState().set({ user: r.user });
  return r.user;
}
/** Password step. Returns the user, or { twoFactor, ticket } when a code from the authenticator app is needed next. */
export async function login(email: string, password: string, remember = false): Promise<SessionUser | { twoFactor: true; ticket: string }> {
  const r = await call<{ token: string; user: SessionUser } | { twoFactor: true; ticket: string }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password, remember }) });
  return "twoFactor" in r ? r : startSession(r);
}
export async function login2fa(ticket: string, code: string) {
  return startSession(await call<{ token: string; user: SessionUser }>("/api/auth/2fa", { method: "POST", body: JSON.stringify({ ticket, code }) }));
}
/** After a security change the server signs other sessions out and hands this one a fresh token. */
const refreshed = <T extends { token?: string }>(r: T) => { if (r.token) setToken(r.token); return r; };
export interface ErrorGroup { id: number; source: "client" | "server"; message: string; stack: string | null; url: string | null; release: string | null; count: number; users: number; last_agent?: string | null; first_seen: string; last_seen: string; resolved_at: string | null; company?: string | null; tenant_id?: number | null }
export const monitoring = {
  list: (status: "open" | "resolved" = "open") => call<ErrorGroup[]>(`/api/errors?status=${status}`),
  resolve: (id: number, resolved = true) => call<{ ok: boolean }>(`/api/errors/${id}`, { method: "PUT", body: JSON.stringify({ resolved }) }),
  platform: () => call<ErrorGroup[]>("/api/platform/errors"),
};
export const reports = {
  get: (from: string, to: string) => call<import("./reports").ReportData & { workOrdersScanned: number }>(`/api/reports?from=${from}&to=${to}`),
  sales: (asOf: string) => call<{ asOf: string; rows: import("./reports").SalesRow[] }>(`/api/reports/sales?asOf=${asOf}`),
  kpis: (days = 120) => call<{ day: string; kpi: string; value: number | null }[]>(`/api/kpis?days=${days}`),
};
export const device = {
  pushKey: () => call<{ publicKey: string }>("/api/push/key"),
  subscribe: (sub: PushSubscriptionJSON) => call<{ ok: true }>("/api/me/push", { method: "POST", body: JSON.stringify(sub) }),
  unsubscribe: (endpoint: string) => call<{ ok: true }>("/api/me/push", { method: "DELETE", body: JSON.stringify({ endpoint }) }),
  testPush: () => call<{ ok: true }>("/api/me/push/test", { method: "POST" }),
  calendar: () => call<{ url: string }>("/api/me/calendar"),
  newCalendar: () => call<{ url: string }>("/api/me/calendar", { method: "POST" }),
};
export const twoFactor = {
  status: () => call<{ enabled: boolean; recoveryCodesLeft: number; required: boolean }>("/api/me/2fa"),
  setup: () => call<{ secret: string; url: string }>("/api/me/2fa/setup", { method: "POST" }),
  enable: (code: string) => call<{ recoveryCodes: string[]; token: string }>("/api/me/2fa/enable", { method: "POST", body: JSON.stringify({ code }) }).then(refreshed),
  disable: (password: string) => call<{ ok: true; token: string }>("/api/me/2fa/disable", { method: "POST", body: JSON.stringify({ password }) }).then(refreshed),
};

/** Forgot password: always the same answer, whether or not the email has an account. */
export const passwordReset = {
  request: (email: string) => call<{ ok: true; message: string }>("/api/auth/forgot", { method: "POST", body: JSON.stringify({ email }) }),
  confirm: (token: string, password: string) => call<{ ok: true }>("/api/auth/reset", { method: "POST", body: JSON.stringify({ token, password }) }),
};
/** Confirm a visit from the reminder email's link (M-139); public, the token is the credential. */
export interface VisitLinkData { company: { name: string; phone: string }; gone?: string;
  visit?: { woId: number; building: string; address: string; start: string; request: string; answered: "confirmed" | "change" | null; started: boolean } }
export const visitLink = {
  get: (t: string) => call<VisitLinkData>(`/api/visit/${encodeURIComponent(t)}`),
  answer: (t: string, answer: "confirm" | "change", note?: string) => call<{ ok: true }>(`/api/visit/${encodeURIComponent(t)}`, { method: "POST", body: JSON.stringify({ answer, ...(note?.trim() ? { note: note.trim() } : {}) }) }),
};
/** Access groups are saved with users.manage (not settings.edit), then reloaded. */
export async function saveAccessGroups(accessGroups: import("./logic").AccessGroup[]) {
  await call<{ ok: true }>("/api/access-groups", { method: "PUT", body: JSON.stringify({ accessGroups }) });
  await pull();
}
export interface DeviceRow { id: number; label: string; createdAt: string; lastUsed: string; current?: boolean }
/** M-650: which bell notifications this login has read, kept on the server so every device agrees. */
export interface PortalApproval { id: number; wo_id: number; name: string; at: string }
export const seenNotes = {
  get: () => call<{ seen: string[]; approvals?: PortalApproval[] }>("/api/me/seen"),
  add: (ids: string[]) => call<{ seen: string[] }>("/api/me/seen", { method: "POST", body: JSON.stringify({ ids }) }),
};

export const devices = {
  mine: () => call<DeviceRow[]>("/api/me/devices"),
  signOut: (id: number) => call<{ ok: true }>(`/api/me/devices/${id}`, { method: "DELETE" }),
  ofUser: (userId: number) => call<DeviceRow[]>(`/api/users/${userId}/devices`),
  signOutUser: (userId: number) => call<{ ok: true; count: number }>(`/api/users/${userId}/devices`, { method: "DELETE" }),
};

export function logout() {
  clearField();
  // Signing out forgets this device on the server too (best effort: works offline as a local sign-out).
  const rt = getRefresh(); const did = rt ? Number(rt.split(".")[0]) : 0;
  if (did && getToken()) fetch(`${API_URL}/api/me/devices/${did}`, { method: "DELETE", headers: { authorization: `Bearer ${getToken()}` }, keepalive: true }).catch(() => {});
  setRefresh(null);
  setToken(null);
  try { localStorage.removeItem("plenum-user"); } catch {}
  useSync.getState().set({ user: null, ready: false });
  window.location.href = "/login";
}

let applying = false;
let addingArchive = false;
/** Apply a change the server already holds (e.g. the watcher list from /api/watch) without pushing the whole record back. */
export function applyFromServer(fn: () => void) { const was = applying; applying = true; try { fn(); } finally { applying = was; } }

/** Bumped on every local save; a pull that raced a save is thrown away and done again, so it can't undo the edit. */
let saveSeq = 0;
let runningPulls=0;
export async function pull(background = false, startup = false): Promise<void> {
  if(background && (runningPulls || !useSync.getState().ready)) return;
  runningPulls++;
  try {await pullOnce(background,startup)} finally {runningPulls--}
}
async function pullOnce(background:boolean,startup:boolean){
  let data: Record<string, unknown>;
  const seq = saveSeq;
  try {
    const cached=useStore.getState().deviceSync
    const sameDevice=(startup||background)&&cached?.scope&&cached.archive&&cached.email===storedUser()?.email&&cached.tenant===deviceTenant()?.id&&!outboxSize()
    const reuse=sameDevice&&cached?.revision;
    const timeout=typeof AbortSignal.timeout==="function"?AbortSignal.timeout(180000):undefined
    const preview = startup && sameDevice && cached?.scope ? (reuse?"":"&revision=refresh")+"&preview="+encodeURIComponent(cached.scope) : "";
    data = await call<Record<string, unknown>>("/api/bootstrap?delta=1"+(reuse?"&revision="+encodeURIComponent(cached!.revision!):"")+preview,{signal:timeout});
    if(data.foreman){
      if(data.fieldScope&&!data.must2fa){localStorage.setItem("dv-field-scope",String(data.fieldScope));localStorage.setItem("dv-field-session",JSON.stringify({email:storedUser()?.email,sites:data.sites,expires:Date.now()+12*3600000}))}else clearField()
      useSync.getState().set({fieldSites:data.sites as SyncState["fieldSites"],user:useSync.getState().user??storedUser(),ready:true,must2fa:!!data.must2fa,offline:false});return}
    if(data.patch){
      const state=useStore.getState();
      if(!reuse||cached!==state.deviceSync||seq!==saveSeq||cached.email!==storedUser()?.email||
         cached.tenant!==(data.tenant as TenantInfo)?.id || !restoreCollections(data,state as unknown as Record<string,unknown>,cached.revision!)){
        if(background && (seq!==saveSeq||cached!==state.deviceSync))return;
        return pull()
      }
    }
    if (!data.me || !data.tenant || (!data.unchanged && !data.preview && !Array.isArray(data.workOrders)))
      throw new ApiError(0,"Incomplete workspace response. Retry to load your records.");
    if(data.preview && (!preview || data.scope!==cached?.scope || (data.tenant as TenantInfo).id!==cached?.tenant))return pull();
    if(data.unchanged||data.preview){
      if(!cached||cached!==useStore.getState().deviceSync||cached.email!==storedUser()?.email||seq!==saveSeq){
        if(background)return
        return pull()
      }
      const me=data.me as {role:keyof typeof PERSONAS;personId:number;platformAdmin:boolean;must2fa:boolean;qboMode:SyncState["qboMode"]}
      if(PERSONAS[me.role])PERSONAS[me.role]={...PERSONAS[me.role],personId:me.personId}
      ID_FLOOR.wo=cached.archive?.maxIds?.wo??0
      ID_FLOOR.invoice=cached.archive?.maxIds?.invoice??0
      if(startup)rememberServerCopies(useStore.getState() as unknown as Record<string,unknown>)
      useSync.getState().set({previewAt:data.preview?cached.at:undefined,offline:false,ready:true,user:storedUser(),tenant:data.tenant as TenantInfo,archive:cached.archive??null,platformAdmin:me.platformAdmin,must2fa:me.must2fa,qboMode:me.qboMode})
      if(data.preview){
        try { await pullOnce(true,false) }
        finally {useSync.getState().set({previewAt:undefined})}
      }
      return
    }
    // The 30-second refresh skips a response that raced a local save (the next one picks the change up).
    // Explicit pulls (after a merge, a conflict, sign-in) always apply.
    if (background && (seq !== saveSeq || useSync.getState().pending > 0 || useSync.getState().failed.length > 0)) return;
  }
  catch (e) {
    if((e as ApiError).status===0&&getToken()&&localStorage.getItem("dv-field-scope")){
      const snapshot=JSON.parse(localStorage.getItem("dv-field-session")||"null")
      if(snapshot&&snapshot.email===storedUser()?.email&&Date.now()<snapshot.expires){useSync.getState().set({fieldSites:snapshot.sites,user:storedUser(),ready:true,offline:true});return}
      throw e
    }
    // Offline at start: work from what this device already has.
    if ((e as ApiError).status === 0 && deviceTenant() && useStore.getState().deviceSync?.tenant===deviceTenant()?.id && useStore.getState().deviceSync?.email===storedUser()?.email) {
      // The device copy is the last state synced from the server (edits already queued keep their own base).
      const {me}=JSON.parse(localStorage.getItem("plenum-device-owner")!) as {me?:{role:keyof typeof PERSONAS;personId:number;must2fa:boolean}}
      if(me?.role&&PERSONAS[me.role])PERSONAS[me.role]={...PERSONAS[me.role],personId:me.personId}
      useSync.getState().set({must2fa:!!me?.must2fa})
      const ob = readOutbox();
      applying=true
      useStore.setState(st=>({workOrders:st.workOrders.map(w=>(ob["work-orders:"+w.id]?.snapshot as WorkOrder|undefined)??w)}))
      applying=false
      const st=useStore.getState();
      for (const [kind, coll] of Object.entries(VERSIONED)) for (const x of st[coll!] as { id: number }[]) if (!ob[`${kind}:${x.id}`]) serverCopies.set(`${kind}:${x.id}`, x);
      useSync.getState().set({ ready: true, tenant:deviceTenant(),offline: true, user: useSync.getState().user ?? storedUser(), queued: Object.keys(ob).length }); return;
    }
    throw e;
  }
  useSync.getState().set({ offline: false, archive: (data.archive as SyncState["archive"]) ?? null });
  { const m = (data.archive as { maxIds?: { wo?: number; invoice?: number } } | undefined)?.maxIds; if (m) { ID_FLOOR.wo = m.wo ?? 0; ID_FLOOR.invoice = m.invoice ?? 0; } }
  const archive=data.archive as NonNullable<ReturnType<typeof useStore.getState>["deviceSync"]>["archive"]
  const revision=data.revision as string|undefined
  const scope=data.scope as string|undefined
  delete data.scope
  delete data.revision
  delete data.archive;
  // Keep older records already loaded on demand (the sign-in set only has active ones).
  for (const coll of ["workOrders", "invoices"] as const) {
    const fresh = data[coll] as { id: number }[] | undefined; if (!fresh) continue;
    const ids = new Set(fresh.map((x) => x.id));
    const kept = (useStore.getState()[coll] as { id: number; _archived?: boolean }[]).filter((x) => x._archived && !ids.has(x.id));
    data[coll] = [...fresh, ...kept];
  }
  const tenant=data.tenant as TenantInfo, owner=storedUser()?.email;
  const current=useSync.getState().user
  if(current&&owner!==current.email)throw Error("Account changed. Reload Drevark.")
  if(tenant&&owner){
    useSync.getState().set({tenant});
    if(!localStorage.getItem("plenum-device-owner")&&localStorage.getItem("plenum-outbox")&&!localStorage.getItem(outboxKey())){
      localStorage.setItem(outboxKey(),localStorage.getItem("plenum-outbox")!);localStorage.removeItem("plenum-outbox")
    }
    localStorage.setItem("plenum-device-owner",JSON.stringify({tenant,email:owner,me:data.me}))
  }
  await hydrateQueue();
  if(background&&seq!==saveSeq)return;
  rememberServerCopies(data);
  // Changes still waiting in the outbox win over the server copy until they are sent.
  const ob = readOutbox();
  for (const [key, entry] of Object.entries(ob)) {
    const coll = VERSIONED[entry.kind]; if (!coll || !Array.isArray(data[coll])) continue;
    const local = entry.snapshot ?? (useStore.getState()[coll] as { id: number }[]).find((x) => x.id === entry.id);

    if (local) data[coll] = (data[coll] as { id: number }[]).map((x) => (x.id === entry.id ? { ...local, _v: entry.baseV ?? (local as { _v?: number })._v } : x));
    void key;
  }
  // "Me" is the person linked to this login (not the demo persona's sample person).
  const meInfo = data.me as { qboMode?:SyncState["qboMode"]; personId: number; role: keyof typeof PERSONAS; platformAdmin?: boolean; must2fa?: boolean } | undefined;
  useSync.getState().set({ qboMode:meInfo?.qboMode??"off", tenant: (data.tenant as TenantInfo) ?? null, platformAdmin: !!meInfo?.platformAdmin, must2fa: !!meInfo?.must2fa });
  delete data.tenant;
  if (meInfo && PERSONAS[meInfo.role]) PERSONAS[meInfo.role] = { ...PERSONAS[meInfo.role], personId: meInfo.personId };
  delete data.me;
  const user = useSync.getState().user ?? storedUser();
  applying = true;
  archiveDone.clear();
  useStore.setState({ deviceSync: tenant&&owner?{tenant:tenant.id,email:owner,at:new Date().toISOString(),archive,scope,revision:Object.keys(ob).length?undefined:revision}:undefined, voidedWorkOrders: [], priceBook: [], profiles: [], notices: [], timeOff: [], tasks: [], procedures: [], dayDone: [], articles: [], projects: [], issues: [], docTemplates: [], savedSearches: [], ...(data as object), settings: { ...DEFAULT_SETTINGS, ...(data.settings as object) }, ...(user && user.role !== "customer" ? { persona: user.role } : {}) });
  applying = false;
  useSync.getState().set({ ready: true, user,queued:outboxSize() });
}

export async function resetRemote() {
  await call("/api/admin/reset", { method: "POST" });
  await pull();
}

export interface UserRow { id: number; email: string; role: Role; person_id: number; org_id: number | null; group_id?: string | null; must_change?: boolean; disabled?: boolean; last_login?: string | null; totp_enabled?: boolean }
export type Review={key:string,type:string,message:string,due:string,reply?:string}
export const reviews={
 list:(id:number)=>call<(Review&{org:number;withdrawn?:string})[]>("/api/project-reviews/"+id),
 publish:(id:number,data:{org:number,type:string,message:string,due:string}|{key:string})=>call("/api/project-reviews/"+id,{method:"POST",body:JSON.stringify(data)}),
 answer:(key:string,reply:string)=>call("/api/portal/review",{method:"POST",body:JSON.stringify({key,reply})})
}
export interface PortalData {
 reviews?:Review[];
  plans?:{unit:string;building:string;year:string;amount:number;proposal:string}[];
  org: { id: number; name: string }; gst: number; company?: { name: string; phone: string };
  quotes: { id: number; status: "Sent" | "Approved" | "Declined"; sentAt?: string; building: string; address: string; request: string; recommended?: string; equipment: string[]; estimate: boolean; validUntil?: string; expired?: boolean; lines: { description: string; amount: number }[]; subtotal: number }[];
  requests: { id: number; building: string; at: string; request: string; status: string; scheduled?: string; notes?: { at: string; text: string }[] }[];
  buildings: { id: number; name: string; address: string; inactive?: boolean; agreements?: {id:number; type:string; serviceType:string}[] }[];
  equipment?: { id: number; buildingId: number; building: string; tag: string; type: string; manufacturer?: string; model?: string; serial?: string; location?: string; lastService?: string }[];
  visits?: { woId: number; roleId: number; building: string; start: string; request: string; tech?: string; confirmedAt?: string; changeAsked?: string }[];
  reports: { id: number; building: string; address: string; completedAt: string; request: string; workPerformed: string; techs: string[]; equipment: string[]; hours: number; signature?: { name: string; at: string; image: string }; notes?: { at: string; text: string }[]; files?: { id: number; name: string; mime: string; approved?:boolean }[] }[];
  invoices: { id: number; woId: number; date: string; status: "Sent" | "Paid"; building: string; po?: string; progress: boolean; lines: { kind: string; description: string; amount: number; qty?: number; rate?: number; noGst?: boolean }[]; subtotal: number; gstAmount?: number; note?: string; request?: string }[];
}
export const portal = {
  approveFile:(id:number)=>call("/api/portal/files/"+id+"/approve",{method:"POST",body:"{}"}),
  get: (org?: number) => call<PortalData>(`/api/portal${org ? `?org=${org}` : ""}`),
  request: (r: { buildingId: number; contractId: number; description: string; urgency: string; preferred: string; name: string; phone: string }) =>
    call<{ id: number }>("/api/portal/requests", { method: "POST", body: JSON.stringify(r) }),
  decide: (id: number, decision: "approve" | "decline", name: string, comment: string, reason?: string) =>
    call(`/api/portal/quotes/${id}/decision`, { method: "POST", body: JSON.stringify({ decision, name, comment, ...(reason ? { reason } : {}) }) }),
  /** Confirm a scheduled visit or ask for another time (T-40). */
  visit: (woId: number, roleId: number, answer: "confirm" | "change", note?: string) =>
    call(`/api/portal/visits/${woId}/${roleId}`, { method: "POST", body: JSON.stringify({ answer, ...(note ? { note } : {}) }) }),
};

export const users = {
  list: () => call<UserRow[]>("/api/users"),
  create: (u: { email: string; password: string; personId: number; role: Role; orgId?: number }) => call<UserRow>("/api/users", { method: "POST", body: JSON.stringify(u) }),
  update: (id: number, patch: { role?: Role; password?: string; groupId?: string | null; disabled?: boolean; reset2fa?: boolean }) => call<UserRow>(`/api/users/${id}`, { method: "PUT", body: JSON.stringify(patch) }),
  remove: (id: number) => call(`/api/users/${id}`, { method: "DELETE" }),
  changeMine: (current: string, next: string) => call<{ ok: true; token?: string }>("/api/me/password", { method: "POST", body: JSON.stringify({ current, next }) }).then(refreshed),
};

type PushKind = "work-orders" | "invoices" | "profiles" | "settings" | "price" | "contracts" | `records/${"org" | "building" | "equipment" | "contact" | "staff"}` | "simple/notices" | "simple/timeoff" | "simple/tasks" | "simple/procedures" | "simple/daydone" | "simple/articles" | "simple/projects" | "simple/issues" | "simple/doctemplates" | "saved-searches";
const VERSIONED: Partial<Record<PushKind, "workOrders" | "invoices" | "contracts">> = { "work-orders": "workOrders", invoices: "invoices", contracts: "contracts" };
const COLL_OF: Partial<Record<PushKind, keyof Data>> = { ...VERSIONED, profiles: "profiles", price: "priceBook", "records/org": "orgs", "records/building": "buildings", "records/equipment": "equipment", "records/contact": "people", "records/staff": "people", "simple/notices": "notices", "simple/timeoff": "timeOff", "simple/tasks": "tasks", "simple/procedures": "procedures", "simple/daydone": "dayDone", "simple/articles": "articles", "simple/projects": "projects", "simple/issues": "issues", "simple/doctemplates": "docTemplates", "saved-searches": "savedSearches" };
type Data = Omit<ReturnType<typeof useStore.getState>, never>;
const queues = new Map<string, Promise<void>>();
const lastSent = new Map<string, string>();

/* ---------- Offline outbox ----------
 * A save that fails for lack of connection is recorded here (survives closing the app) together with the
 * server copy it was based on. On reconnect the latest local copy is sent; if the office changed the same
 * work order meanwhile, the device's edits are rebased onto the server copy instead of being lost. */
interface OutboxEntry {
  snapshot?: object;
  kind: PushKind;
  id?: number;
  base?: object;
  baseV?: number;
  at: string;
}
const deviceTenant = (): TenantInfo | null => {
  try {
    const cache = JSON.parse(
      localStorage.getItem("plenum-device-owner") || "null",
    );
    return cache && cache.email === storedUser()?.email ? cache.tenant : null;
  } catch {
    return null;
  }
};
const outboxKey = () => {
  const tenant = useSync.getState().tenant ?? deviceTenant(),
    user = useSync.getState().user ?? storedUser();
  return tenant && user
    ? "plenum-outbox:" + JSON.stringify([tenant.id, user.email])
    : "plenum-outbox";
};

const serverCopies = new Map<string, object>();
let durableKey = "",
  mirror: Record<string, OutboxEntry> = {};
async function hydrateQueue() {
  const key = outboxKey();
  if (durableKey === key) return;
  const local = localStorage.getItem(key);
  const raw =
    local ??
    (typeof indexedDB === "undefined" ? null : await queueStorage.load(key).catch(()=>{useSync.getState().set({error:"Cannot read the offline queue. Keep Drevark online and check device storage."});return null}));
  mirror = JSON.parse(raw ?? "{}");
  durableKey = key;
}
function readOutbox(): Record<string, OutboxEntry> {
  const key = outboxKey();
  if (durableKey === key) return { ...mirror };
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}");
  } catch {
    return {};
  }
}
let writes = Promise.resolve();
function writeOutbox(o: Record<string, OutboxEntry>) {
  const key = outboxKey(),
    value = JSON.stringify(o);
  durableKey = key;
  mirror = o;
  const failure = () =>
    useSync
      .getState()
      .set({
        error:
          "Device storage unavailable. Keep this page open and reconnect before leaving.",
      });
  // Synchronous checkpoint covers navigation while the IndexedDB transaction is in flight.
  try {
    localStorage.setItem(key, value);
  } catch {
    if (typeof indexedDB === "undefined") failure();
  }
  if (typeof indexedDB !== "undefined")
    writes = writes
      .then(async () => {
        await queueStorage.save(key, value);
        if (localStorage.getItem(key) === value) localStorage.removeItem(key);
      })
      .catch(failure);
  useSync.getState().set({ queued: Object.keys(o).length });
}
export function resolveOffline(useOffice: boolean) {
  const { review } = useSync.getState();
  if (!review) return;
  const key = "work-orders:" + review.id,
    ob = readOutbox(),
    entry = ob[key];
  const current = useStore
    .getState()
    .workOrders.find((w) => w.id === review.id);
  useSync.getState().set({ review: undefined });
  if (
    !entry?.base ||
    !current ||
    JSON.stringify(current) !== JSON.stringify(review.mine)
  ) {
    void flushOutbox();
    return;
  }
  const merged = resolve(
    rebaseWorkOrder(entry.base as WorkOrder, current, review.office),
    review.items,
    useOffice,
  );
  ob[key] = {
    ...entry,
    snapshot: merged,
    base: review.office,
    baseV: review.office._v,
  };
  writeOutbox(ob);
  applyFromServer(() =>
    useStore.setState((st) => ({
      workOrders: st.workOrders.map((w) => (w.id === review.id ? merged : w)),
    })),
  );
  void flushOutbox();
}
function rememberServerCopies(data: Record<string, unknown>) {
  for (const [kind, coll] of Object.entries(VERSIONED)) for (const x of (data[coll!] as { id: number }[] | undefined) ?? []) serverCopies.set(`${kind}:${x.id}`, x);
}
export const waitingChanges=()=>Object.values(readOutbox()).map(({kind,id,at})=>({kind,id,at}))
export const outboxSize = () => Object.keys(readOutbox()).length;

/** Saves are queued per record so they reach the server in order; each one sends the latest local copy
 *  with the version it was based on. The server answers 409 if someone else saved in between. */
function push(kind: PushKind, item: WorkOrder | Invoice | MaintProfile | object, id?: number) {
  saveSeq++;
  const key = `${kind}:${id ?? ""}`;
  const coll = VERSIONED[kind];
  const s = useSync.getState();
  if(kind==="work-orders"&&s.offline&&s.user?.email===storedUser()?.email){
    const ob=readOutbox(),base=serverCopies.get(key);
    ob[key]={...(ob[key]??{kind,id,base,baseV:(base as {_v?:number}|undefined)?._v,at:new Date().toISOString()}),snapshot:item};
    writeOutbox(ob)
  }
  s.set({ pending: s.pending + 1 });
  const latestOf = () => {
    const c = COLL_OF[kind];
    return c ? (useStore.getState()[c] as { id: number }[]).find((x) => x.id === id) ?? item : kind === "settings" ? useStore.getState().settings : item;
  };
  const send = async (obj: object) => {
    const { _v, _archived, ...content } = obj as { _v?: number; _archived?: boolean } & Record<string, unknown>;
    void _archived;
    const sig = JSON.stringify(content);
    if (lastSent.get(key) === sig && !readOutbox()[key]) return;
    const res = await call<{ _v?: number } & Record<string, unknown>>(kind === "settings" ? "/api/settings" : `/api/${kind}/${id}`, { method: "PUT", body: JSON.stringify(coll ? { ...content, _v } : content) });
    if(kind==="simple/projects"&&Array.isArray(res?.profiles)){
      const synced=res.profiles as MaintProfile[];
      applyFromServer(()=>useStore.setState(st=>({profiles:[...st.profiles.filter(x=>!synced.some(y=>x.id===y.id)),...synced]})));
    }
    lastSent.set(key, sig);
    if (coll && typeof res?._v === "number") {
      serverCopies.set(key, { ...content, _v: res._v });
      applying = true;
      useStore.setState((st) => ({ [coll]: (st[coll] as { id: number }[]).map((x) => (x.id === id ? { ...x, _v: res._v } : x)), ...(coll === "workOrders" ? { voidedWorkOrders: st.voidedWorkOrders.map((x) => (x.id === id ? { ...x, _v: res._v } : x)) } : {}) }) as never);
      applying = false;
    }
    const ob = readOutbox();
    if (ob[key]) {
      const newest=latestOf() as {_v?:number;_archived?:boolean};
      const {_v:version,_archived:archived,...changed}=newest;
      void archived;
      if(kind==="work-orders"&&JSON.stringify(changed)!==sig){
        ob[key]={...ob[key],base:serverCopies.get(key),baseV:version,snapshot:newest};
      } else delete ob[key];
      writeOutbox(ob);
    }
    const f = useSync.getState().failed; if (f.some((x) => x.key === key)) useSync.getState().set({ failed: f.filter((x) => x.key !== key) });
  };
  const run = async () => {
    try {
      if(s.user?.email!==storedUser()?.email){s.set({error:"Account changed. Reload Drevark."});return}
      const waiting=readOutbox()
      if(waiting[key]){waiting[key]={...waiting[key],snapshot:latestOf()};writeOutbox(waiting)}
      if(kind==="work-orders" && id!=null && useSync.getState().review?.id===id)return
      await send(latestOf());
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 0) {
        // Offline: keep the change on this device.
        const ob = readOutbox();
        const base=serverCopies.get(key);
        ob[key]={...(ob[key]??{kind,id,base,baseV:(base as {_v?:number}|undefined)?._v,at:new Date().toISOString()}),snapshot:latestOf()};writeOutbox(ob);
        useSync.getState().set({ offline: true });
        return;
      }
      if (err.status >= 500 || err.status === 408 || err.status === 429) {
        if(kind==="work-orders"){
          const ob=readOutbox(),base=serverCopies.get(key)
          ob[key]={...(ob[key]??{kind,id,base,baseV:(base as {_v?:number}|undefined)?._v,at:new Date().toISOString()}),snapshot:latestOf()}
          writeOutbox(ob)
        }
        // The server failed, not the rules: keep the edit here (no rollback) and offer Retry.
        lastSent.delete(key);
        const f = useSync.getState().failed.filter((x) => x.key !== key);
        useSync.getState().set({ failed: [...f, { key, kind, id, message: err.message, at: new Date().toISOString() }] });
        return;
      }
      const entry = readOutbox()[key];
      if (err.status === 409 && kind === "work-orders" && entry?.base) {
        // The office saved this work order while we were offline: rebase our edits onto their copy.
        try {
          const theirs = await call<WorkOrder & { _v: number }>(`/api/work-orders/${id}`);
          const mine=latestOf() as WorkOrder,items=conflicts(entry.base,mine,theirs)
          if(items.length){
            if(!useSync.getState().review)useSync.getState().set({review:{id:mine.id,items,mine,office:theirs}})
            return
          }
          const merged = rebaseWorkOrder(entry.base as WorkOrder, mine, theirs);
          (merged as { _v?: number })._v = theirs._v;
          applying = true;
          useStore.setState((st) => ({ workOrders: st.workOrders.map((x) => (x.id === id ? merged : x)) }));
          applying = false;
          const ob = readOutbox(); if (ob[key]) { ob[key] = { ...ob[key], base: theirs, baseV: theirs._v,snapshot:merged }; writeOutbox(ob); }
          await send(merged);
          useSync.getState().set({ notice: `Work order #${id} was also changed in the office while you were offline — both sets of changes were kept.` });
          return;
        } catch (e2) { e = e2; }
      }
      if(entry&&(e as ApiError).status===401)return logout();
      if(entry){useSync.getState().set({error:"Offline change retained · "+key+" · "+(e as ApiError).message});return}
      lastSent.delete(key);
      const err2 = e as ApiError;
      if (err2.status === 401) return logout();
      await pull().catch(() => {}); // server is the source of truth — roll back the optimistic change
      useSync.getState().set({ error: entry ? `A change made offline could not be saved: ${err2.message}` : err2.message });
    } finally {
      const n = useSync.getState().pending;
      useSync.getState().set({ pending: Math.max(0, n - 1) });
    }
  };
  const next = (queues.get(key) ?? Promise.resolve()).then(run);
  queues.set(key, next);
  return next;
}

/** Send the saves the server failed on again, with the latest local copy of each record. */
export async function retryFailed() {
  const f = useSync.getState().failed;
  await Promise.all(f.map((e) => { const c = COLL_OF[e.kind]; const item = c ? (useStore.getState()[c] as { id: number }[]).find((x) => x.id === e.id) : e.kind === "settings" ? useStore.getState().settings : undefined;
    if (!item) { useSync.getState().set({ failed: useSync.getState().failed.filter((x) => x.key !== e.key) }); return Promise.resolve(); }
    return push(e.kind, item, e.id); }));
}

/** Send everything waiting in the outbox (on reconnect), then refresh from the server. */
export async function flushOutbox() {
  const ob = readOutbox();
  if(useSync.getState().pending)return;
  const keys = Object.keys(ob).filter(k=>k!=="work-orders:"+useSync.getState().review?.id);
  if (!keys.length) return;
  if(navigator.onLine)useSync.getState().set({offline:false});
  await Promise.all(keys.map((k) => { const e = ob[k]; const c = COLL_OF[e.kind]; const item = c ? (useStore.getState()[c] as { id: number }[]).find((x) => x.id === e.id) ?? e.snapshot : e.kind === "settings" ? useStore.getState().settings : undefined; return item ? push(e.kind, item, e.id) : Promise.resolve(); }));
  const left = outboxSize();
  if (!left) { await writes;useSync.getState().set({ notice: useSync.getState().notice ?? `Changes made offline to ${keys.length} record${keys.length === 1 ? "" : "s"} are saved.` }); await pull().catch(() => {}); }
}

let started = false;
/** Start syncing the local store with the API: initial pull, push on change, poll every 30 s. */
export function startSync(onAuthRequired: () => void) {
  if (!apiEnabled || started) return;
  if (!getToken()) { if (getRefresh()) { refreshSession().then((ok) => (ok ? startSync(onAuthRequired) : onAuthRequired())); return; } onAuthRequired(); return; }
  if (storedUser()?.role === "customer") { useSync.getState().set({ ready: true, user: storedUser() }); return; }
  started = true;
  hydrateQueue().then(()=>pull(false,true)).then(() => (outboxSize() && navigator.onLine ? flushOutbox() : undefined)).catch((e: ApiError) => { started = false; if (e.status === 401) logout(); else useSync.getState().set({ error: e.message }); });

  useStore.subscribe((next, prev) => {
    if(next.deviceSync?.revision && next.deviceSync===prev.deviceSync && !addingArchive){
      // Any optimistic or partial change invalidates the persisted full snapshot.
      applyFromServer(()=>useStore.setState({deviceSync:{...next.deviceSync!,revision:undefined}}))
    }
    if (applying || !useSync.getState().ready) return;
    const diff = <T extends { id: number }>(a: T[], b: T[]) => { const m = new Map(b.map((x) => [x.id, x])); return a.filter((x) => m.get(x.id) !== x); };
    for (const w of diff(next.workOrders, prev.workOrders)) push("work-orders", w, w.id);
    for (const i of diff(next.invoices, prev.invoices)) push("invoices", i, i.id);
    for (const p of diff(next.profiles, prev.profiles)) push("profiles", p, p.id);
    if (next.settings !== prev.settings) push("settings", next.settings);
    for (const p of diff(next.priceBook, prev.priceBook)) push("price", p, p.id);
    for (const o of diff(next.orgs, prev.orgs)) push("records/org", o, o.id);
    for (const b of diff(next.buildings, prev.buildings)) push("records/building", b, b.id);
    for (const e of diff(next.equipment, prev.equipment)) push("records/equipment", e, e.id);
    for (const p of diff(next.people, prev.people)) push(p.kind === "contact" ? "records/contact" : "records/staff", p, p.id);
    for (const n of diff(next.notices, prev.notices)) push("simple/notices", n, n.id);
    for (const n of prev.notices) if (!next.notices.some((x) => x.id === n.id)) call(`/api/simple/notices/${n.id}`, { method: "DELETE" }).catch((e) => useSync.getState().set({ error: e.message }));
    for (const t of diff(next.timeOff, prev.timeOff)) push("simple/timeoff", t, t.id);
    for (const t of diff(next.tasks, prev.tasks)) push("simple/tasks", t, t.id);
    for (const p of diff(next.procedures, prev.procedures)) push("simple/procedures", p, p.id);
    for (const a of diff(next.articles, prev.articles)) push("simple/articles", a, a.id);
    for (const a of prev.articles) if (!next.articles.some((x) => x.id === a.id)) call(`/api/simple/articles/${a.id}`, { method: "DELETE" }).catch((e) => useSync.getState().set({ error: e.message }));
    for (const p of diff(next.projects, prev.projects)) push("simple/projects", p, p.id);
    for (const p of prev.projects) if (!next.projects.some((x) => x.id === p.id)) call(`/api/simple/projects/${p.id}`, { method: "DELETE" }).catch((e) => useSync.getState().set({ error: e.message }));
    for (const x of diff(next.issues, prev.issues)) push("simple/issues", x, x.id);
    for (const x of prev.issues) if (!next.issues.some((y) => y.id === x.id)) call(`/api/simple/issues/${x.id}`, { method: "DELETE" }).catch((e) => useSync.getState().set({ error: e.message }));
    for (const x of diff(next.docTemplates, prev.docTemplates)) push("simple/doctemplates", x, x.id);
    for (const x of diff(next.savedSearches, prev.savedSearches)) push("saved-searches", x, x.id);
    for (const x of prev.savedSearches) if (!next.savedSearches.some((y) => y.id === x.id)) call(`/api/saved-searches/${x.id}`, { method: "DELETE" }).catch((e) => useSync.getState().set({ error: e.message }));
    for (const x of prev.docTemplates) if (!next.docTemplates.some((y) => y.id === x.id)) call(`/api/simple/doctemplates/${x.id}`, { method: "DELETE" }).catch((e) => useSync.getState().set({ error: e.message }));
    for (const c of diff(next.contracts, prev.contracts)) push("contracts", c, c.id);
    for (const p of prev.procedures) if (!next.procedures.some((x) => x.id === p.id)) call(`/api/simple/procedures/${p.id}`, { method: "DELETE" }).catch((e) => useSync.getState().set({ error: e.message }));
    for (const d of diff(next.dayDone, prev.dayDone)) push("simple/daydone", d, d.id);
    for (const t of prev.tasks) if (!next.tasks.some((x) => x.id === t.id)) call(`/api/simple/tasks/${t.id}`, { method: "DELETE" }).catch((e) => useSync.getState().set({ error: e.message }));
    for (const t of prev.timeOff) if (!next.timeOff.some((x) => x.id === t.id)) call(`/api/simple/timeoff/${t.id}`, { method: "DELETE" }).catch((e) => useSync.getState().set({ error: e.message }));
    for (const p of prev.priceBook) if (!next.priceBook.some((x) => x.id === p.id)) call(`/api/price/${p.id}`, { method: "DELETE" }).catch((e) => useSync.getState().set({ error: e.message }));
  });

  useSync.getState().set({ queued: outboxSize() });
  const recover=()=>{
    const state=useSync.getState()
    if(!state.ready||state.pending||!navigator.onLine||document.visibilityState==="hidden")return
    if(outboxSize())void flushOutbox().catch(()=>{})
    else if(state.offline)void pull(true).catch(()=>{})
  }
  window.addEventListener("online", recover)
  document.addEventListener("visibilitychange",recover)
  window.addEventListener("focus",recover)
  window.addEventListener("offline", () => useSync.getState().set({ offline: true }));
  window.addEventListener("beforeunload", (e) => { if (useSync.getState().failed.length||useSync.getState().pending) e.preventDefault(); });
  setInterval(() => {
    if (document.visibilityState !== "visible" || useSync.getState().pending !== 0) return;
    if (outboxSize()) flushOutbox().catch(() => {}); else if (useSync.getState().failed.length) retryFailed().catch(() => {}); else pull(true).catch(() => {});
  }, 30000);
}

// ---- Files (photos / PDFs)
export interface FileRow { approved_at?: string | null; id: number; wo_id: number; name: string; mime: string; size: number; public: boolean; created_at: string; uploaded_by: string | null }

/** Downscale photos on the device so uploads stay fast on mobile data (max 1600 px, JPEG 0.82). */
async function prepare(file: File): Promise<{ name: string; mime: string; data: string }> {
  const toB64 = (b: Blob) => new Promise<string>((ok, bad) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = bad; r.readAsDataURL(b); });
  if (!file.type.startsWith("image/") || file.type === "image/heic") return { name: file.name, mime: file.type || "application/octet-stream", data: await toB64(file) };
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob: Blob = await new Promise((ok) => c.toBlob((b) => ok(b!), "image/jpeg", 0.82));
  return { name: file.name.replace(/\.[^.]+$/, "") + ".jpg", mime: "image/jpeg", data: await toB64(blob) };
}

const blobCache = new Map<string, string>();
export const files = {
  downloadBlob: async (id:number)=>{
    const res=await fetch(API_URL+"/api/files/"+id,{cache:"no-store",headers:{authorization:"Bearer "+getToken()}})
    if(!res.ok)throw Error("Download failed · "+res.status)
    return res.blob()
  },
  archived: (woId: number) => call<{name:string; url:string}[]>(`/api/work-orders/${woId}/archived-files`),
  list: (woId: number) => call<FileRow[]>(`/api/work-orders/${woId}/files`),
  upload: async (woId: number, f: File, isPublic: boolean, draft?:{tenant:number;email:string;id:string}) => {
    const body = await prepare(f);
    const result=await call<{ id:number;deviceUpload?:string }>(`/api/work-orders/${woId}/files`, { method:"POST",body:JSON.stringify({...body,public:isPublic,draft}) });
    if(draft&&result.deviceUpload!==draft.id)throw Error("Upload confirmation missing");
    return result;
  },
  /** A company file for a notice (T-32). */
  uploadNotice: async (f: File) => call<{ id: number; name: string; mime: string }>("/api/notice-files", { method: "POST", body: JSON.stringify(await prepare(f)) }),
  /** M-181: copy the files of the linked quote / work order onto this one. */
  copyFrom: (woId: number, fromId: number) => call<{ copied: number }>(`/api/work-orders/${woId}/files/copy`, { method: "POST", body: JSON.stringify({ from: fromId }) }),
  setPublic: (id: number, pub: boolean) => call(`/api/files/${id}`, { method: "PATCH", body: JSON.stringify({ public: pub }) }),
  remove: (id: number) => call(`/api/files/${id}`, { method: "DELETE" }),
  /** Object URL for an authenticated download (img src can't send headers). */
  url: async (id: number, portalScope = false) => {
    const key = `${portalScope ? "p" : "s"}${id}`;
    if (blobCache.has(key)) return blobCache.get(key)!;
    const res = await fetch(`${API_URL}/api/${portalScope ? "portal/files" : "files"}/${id}`, { headers: { authorization: `Bearer ${getToken()}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const u = URL.createObjectURL(await res.blob());
    blobCache.set(key, u);
    return u;
  },
};

/** Files and notes on customers, buildings, units, contracts, projects, invoices, people and maintenance profiles (T-36, M-292, M-438). */
export type RecordKind = "org" | "building" | "equipment" | "contract" | "project" | "invoice" | "person" | "profile";
export interface RecordNote { id: number; text: string; at: string; by: string | null;
  /** M-633: alert (on top, shown on the site's work orders) or pending (to follow up) until resolved. */
  flag?: "alert" | "pending" | null; resolvedAt?: string | null; resolvedBy?: string | null }
export interface RecordAlert { id: number; kind: RecordKind; entityId: number; text: string; at: string; by: string | null }
const VKIND: Record<RecordKind, string> = { org: "org", building: "building", equipment: "equipment", contract: "contracts", project: "project", invoice: "invoices", person: "person", profile: "profiles" };
/** M-692: record notes and files (incl. work-order files) for the History & notes search. */
export interface HistoryNote { id: number; kind: RecordKind; entityId: number; text: string; at: string; by: string | null; flag?: "alert" | "pending" | null; resolvedAt?: string | null }
export interface HistoryFile { id: number; ownerKind: RecordKind | null; ownerId: number | null; woId: number; name: string; mime: string; public: boolean; at: string; by: string | null }
export interface RecordHistory { notes: HistoryNote[]; files: HistoryFile[] }
export const historySearch = (p: { project?: number; q?: string; file?: string; from?: string; to?: string; limit?: number } = {}) => {
  const u = new URLSearchParams(); for (const [k, v] of Object.entries(p)) if (v != null && v !== "") u.set(k, String(v));
  return call<RecordHistory>(`/api/history-search${u.toString() ? `?${u}` : ""}`);
};
/** M-499: render a document on the server and keep it in the record's files. */
export const storePdf = (doc: "invoice" | "quote" | "report", id: number) => call<{ id: number; name: string }>(`/api/pdf/${doc}/${id}/store`, { method: "POST", body: "{}" });
export const recordFiles = {
  list: (kind: RecordKind, id: number) => call<{ files: FileRow[]; notes: RecordNote[] }>(`/api/record/${kind}/${id}/attachments`),
  upload: async (kind: RecordKind, id: number, f: File) => call<{ id: number }>(`/api/record/${kind}/${id}/files`, { method: "POST", body: JSON.stringify(await prepare(f)) }),
  note: (kind: RecordKind, id: number, text: string, notify: number[] = [], flag?: "alert" | "pending") => call<RecordNote>(`/api/record/${kind}/${id}/notes`, { method: "POST", body: JSON.stringify({ text, ...(notify.length ? { notify } : {}), ...(flag ? { flag } : {}) }) }),
  resolve: (id: number, reopen = false) => call(`/api/record-notes/${id}/resolve`, { method: "POST", body: JSON.stringify({ reopen }) }),
  alerts: (q: { building?: number[]; org?: number[]; equipment?: number[] }) => {
    const u = new URLSearchParams(); for (const [k, v] of Object.entries(q)) if (v?.length) u.set(k, v.join(","));
    return call<RecordAlert[]>(`/api/record-alerts?${u}`);
  },
  removeNote: (id: number) => call(`/api/record-notes/${id}`, { method: "DELETE" }),
  versions: (kind: RecordKind, id: number) => call<{ version: number; at: string; email: string | null; data?: Record<string, unknown> }[]>(`/api/versions/${VKIND[kind]}/${id}`),
};

/** QuickBooks export bookkeeping: stamp the invoices that went into a file; prepare one for re-export. */
export async function qboStamp(ids: number[]) { const r = await call<{ stamped: Invoice[] }>("/api/qbo/exported", { method: "POST", body: JSON.stringify({ ids }) }); await pull(); return r.stamped.length; }
export async function qboPrepareReexport(id: number) { await call(`/api/invoices/${id}/qbo-reexport`, { method: "POST" }); await pull(); }

export const importItems = (kind: string, items: { id: number }[]) =>
  call<{ count: number }>("/api/import", { method: "POST", body: JSON.stringify({ kind, items }) });

export interface AuditRow { id: number; at: string; user_id: number | null; kind: string; entity_id: number; action: string; email: string | null }
export const auditLog = () => call<AuditRow[]>("/api/audit");

/** User activity search (GPP "Find > User Activity"). */
export interface ActivityRow { id: number; at: string; kind: string; entity_id: number; action: string; email: string | null; role: string | null; user_name: string | null; activity: string; entity_name: string | null }
export const activityLog = (q: Record<string, string>) =>
  call<{ rows: ActivityRow[]; total: number; limit: number }>(`/api/activity?${new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString()}`);
export const activityStats = (q: Record<string, string>) =>
  call<{ who: string; kind: string; n: number }[]>(`/api/activity/stats?${new URLSearchParams(Object.entries(q).filter(([, v]) => v)).toString()}`);
/** Opening a record card leaves a "Viewed" entry (the server keeps one per person per record every 10 minutes). */
export const recordView = (kind: string, id: number) => call<{ ok: true }>("/api/activity/view", { method: "POST", body: JSON.stringify({ kind, id }) }).catch(() => undefined);

export const mergeRecords = (kind: import("./merge").MergeKind, keepId: number, dropId: number) =>
  call<{ ok: true; moved: number }>("/api/merge", { method: "POST", body: JSON.stringify({ kind, keepId, dropId }) });
export interface Metrics { byUser: { email: string; n: number }[]; byKind: { kind: string; n: number }[]; byDay: { day: string; n: number }[]; logins: { email: string; last: string | null }[] }
/** M-631: follow or stop following a building, organization or contract (any office user; only the caller's own id changes). */
export const watchEntity = (kind: "building" | "org" | "contract", id: number, on: boolean) => call<{ watchers: number[] }>(`/api/watch/${kind}/${id}`, { method: "POST", body: JSON.stringify({ on }) });
export const metrics = () => call<Metrics>("/api/metrics");
export interface Version { version: number; at: string; email: string | null; data: unknown }
export const versions = (kind: "work-orders" | "contracts" | "invoices", id: number) => call<Version[]>(`/api/versions/${kind}/${id}`);

export interface AdminStatus { production: boolean; demoUsers: number; counts: { kind: string; n: number }[]; actingAsDemo: boolean }
export const admin = {
  freeze: (on: boolean, note?: string) => call<{ freeze: { at: string; by: string; note?: string } | null }>("/api/admin/freeze", { method: "POST", body: JSON.stringify({ on, note }) }),
  status: () => call<AdminStatus>("/api/admin/status"),
  goLive: (confirm: string) => call<{ ok: true }>("/api/admin/go-live", { method: "POST", body: JSON.stringify({ confirm }) }),
  testCopy: () => call<{ copy: TestCopyInfo | null; inCopy: boolean }>("/api/admin/test-copy"),
  makeTestCopy: () => call<{ ok: true; email: string; records: number; copy: TestCopyInfo }>("/api/admin/test-copy", { method: "POST" }),
  deleteTestCopy: () => call<{ ok: true; removed: boolean }>("/api/admin/test-copy", { method: "DELETE" }),
};
export interface TestCopyInfo { name: string; createdAt: string; email: string | null }
/** Clear the "must change password" flag on the stored user after a successful change. */
export function passwordChanged() {
  const u = useSync.getState().user; if (!u) return;
  const nu = { ...u, mustChange: false };
  try { localStorage.setItem("plenum-user", JSON.stringify(nu)); } catch {}
  useSync.getState().set({ user: nu });
}

/* ---------- Older records on demand ---------- */
export interface ArchiveQuery { invoiceId?:number; ids?:string; id?: number; from?: string; to?: string; buildingId?: number; equipmentId?: number; orgId?: number; q?: string; limit?: number }
const archiveDone = new Map<string, Promise<{ added: number; truncated: boolean }>>();
/** Load older work orders matching the query into memory (once per query per session). */
export function ensureArchive(q: ArchiveQuery): Promise<{ added: number; truncated: boolean }> {
  if (!apiEnabled || !getToken()) return Promise.resolve({ added: 0, truncated: false });
  const params = new URLSearchParams(Object.entries(q).filter(([, v]) => v !== undefined && v !== "").map(([k, v]) => [k, String(v)]));
  const key = params.toString();
  if (archiveDone.has(key)) return archiveDone.get(key)!;
  const p = call<{ workOrders: WorkOrder[]; invoices: Invoice[]; truncated: boolean }>(`/api/archive?${key}`).then((r) => {
    const st = useStore.getState();
    const haveW = new Set(st.workOrders.map((w) => w.id)); const haveI = new Set(st.invoices.map((i) => i.id));
    const addW = r.workOrders.filter((w) => !haveW.has(w.id)).map((w) => ({ ...w, _archived: true }));
    const addI = r.invoices.filter((i) => !haveI.has(i.id)).map((i) => ({ ...i, _archived: true }));
    if (addW.length || addI.length) {
      for (const w of addW) serverCopies.set(`work-orders:${w.id}`, w);
      // Appended archive rows are excluded from the persisted snapshot.
      addingArchive = true;
      try {applyFromServer(()=>useStore.setState((s2) => ({ workOrders: [...s2.workOrders, ...addW], invoices: [...s2.invoices, ...addI] })))} finally {addingArchive=false}
    }
    return { added: addW.length, truncated: r.truncated };
  }).catch((e) => { archiveDone.delete(key); throw e; });
  archiveDone.set(key, p);
  return p;
}

/* ---------- Companies (multi-tenant) ---------- */
export interface TenantInfo { id: number; name: string; slug: string; plan: string; status: string; trialEnds: string | null; seats: number | null; readOnly: boolean; testCopy?: boolean }
export async function signup(f: { company: string; name: string; email: string; password: string }) {
  const r = await call<{ token: string; user: { email: string; role: Role; mustChange?: boolean } }>("/api/signup", { method: "POST", body: JSON.stringify(f) });
  setToken(r.token);
  try { localStorage.setItem("plenum-user", JSON.stringify(r.user)); localStorage.removeItem("plenum-demo-v1"); } catch {}
  useSync.getState().set({ user: r.user });
  return r.user;
}
export const tenantBySlug = (slug: string) => call<{ name: string }>(`/api/tenant/${encodeURIComponent(slug)}`);
export interface Billing { tenant: TenantInfo; seatsUsed: number; plans: Record<string, { label: string; seats: number | null; blurb: string }>; paymentProvider: string | null }
export const billing = () => call<Billing>("/api/billing");
export interface PlatformTenant { id: number; name: string; slug: string; plan: string; status: string; trial_ends: string | null; seats: number | null; production: boolean; created_at: string; staff: number; work_orders: number; last_activity: string | null }
export const platform = {
  tenants: () => call<PlatformTenant[]>("/api/platform/tenants"),
  update: (id: number, patch: { plan?: string; status?: string; trialEnds?: string | null; seats?: number | null }) => call<PlatformTenant>(`/api/platform/tenants/${id}`, { method: "PUT", body: JSON.stringify(patch) }),
};

/** Run cb once every pending save has reached the server (or the offline outbox). Use before a full-page navigation. */
export function whenSaved(cb: () => void) {
  const tick = () => (useSync.getState().pending === 0 ? cb() : setTimeout(tick, 50));
  setTimeout(tick, 0);
}

/* ---- Personal information (PIPEDA) */
export const privacyExport = (personId: number) => call<Record<string, unknown>>(`/api/privacy/person/${personId}`);
export const privacyAnonymize = (personId: number) => call<{ ok: true; accountsClosed: number; mentionsToReview: { woId: number; where: string; excerpt: string }[] }>(`/api/privacy/person/${personId}/anonymize`, { method: "POST" });
export const whoAmI = () => call<{ person: { id: number; name: string } }>("/api/me");
export const addEncryptedNote = (woId: number, text: string) => call<{ ok: true; item: import("./types").HistoryItem }>(`/api/secure/wo/${woId}/notes`, { method: "POST", body: JSON.stringify({ text }) });
export const readEncryptedNote = (woId: number, noteId: number) => call<{ text: string }>(`/api/secure/wo/${woId}/notes/${noteId}`);
export const secureCodes = (buildingId: number) => call<{ text: string; updatedAt?: string; updatedBy?: string | null }>(`/api/secure/building/${buildingId}`);
export const saveSecureCodes = (buildingId: number, text: string) => call<{ ok: true; hasCodes: boolean; keySource: "env" | "db" }>(`/api/secure/building/${buildingId}`, { method: "PUT", body: JSON.stringify({ text }) });

/* ---- Email */
export interface MailStatus { provider: "postmark" | "resend" | "none"; from: string; sentToday: number; limit: number }
export interface MailLogRow { id: number; at: string; kind: string; entity_id: number | null; recipients: string[]; bcc?: string[] | null; attachments?: { name: string; size: number }[] | null; subject: string; status: "sent" | "not-sent" | "failed"; provider: string; error: string | null; by: string | null }
export const mailStatus = () => call<MailStatus>("/api/mail/status");
export const mailLog = (wo?: number) => call<MailLogRow[]>(`/api/mail/log${wo ? `?wo=${wo}` : ""}`);
/** A customer document as the server makes it for email (T-24): downloaded as a PDF file. */
export async function downloadPdf(doc: "invoice" | "quote" | "report" | "statement" | "building", id: number, q: Record<string, string> = {}) {
  const qs = new URLSearchParams(q).toString();
  const res = await fetch(`${API_URL}/api/pdf/${doc}/${id}${qs ? `?${qs}` : ""}`, { headers: { authorization: `Bearer ${getToken() ?? ""}` } });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `PDF failed (${res.status})`);
  const blob = await res.blob(); const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? `${doc}-${id}.pdf`;
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export type MailAttachment = { fileId: number } | { name: string; mime: string; data: string };
export const MAIL_ATTACH_LIMIT = 8 * 1024 * 1024;
export const sendEmail = (m: { kind: string; purchaseRef?: string; vendor?: string; purchaseLines?: unknown[][]; expectedProvider?: MailStatus["provider"]; woId?: number; invoiceId?: number; about?: { type: "org" | "person" | "building"; id: number }; to: string[]; cc?: string[]; bcc?: string[]; attachments?: MailAttachment[]; pdf?: boolean; subject: string; body: string }) =>
  call<{ status: "sent" | "not-sent" | "failed"; provider: string; error?: string; fileId?: number }>("/api/mail/send", { method: "POST", body: JSON.stringify(m) });

/* ---- Assistant */
export interface AiStatus { configured: boolean; enabled: boolean; used: number; limit: number; model: string }
export const aiStatus = () => call<AiStatus>("/api/ai/status");
export const aiWorkOrder = (id: number, task: "summary" | "draft-work" | "draft-scope") => call<{ text: string }>(`/api/ai/wo/${id}`, { method: "POST", body: JSON.stringify({ task }) });
export const aiReport = (from: string, to: string) => call<{ text: string; from: string; to: string }>("/api/ai/report", { method: "POST", body: JSON.stringify({ from, to }) });
export const aiBuilding = (id: number, mode: "work" | "quotes") => call<{ text: string; workOrders: number }>(`/api/ai/building/${id}`, { method: "POST", body: JSON.stringify({ mode }) });
export const aiEquipment = (id: number) => call<{ text: string; workOrders: number }>(`/api/ai/equipment/${id}`, { method: "POST", body: "{}" });
export const geocodeBuildings = (ids: number[]) => call<{ id: number; found: boolean; lat?: number; lng?: number; label?: string; error?: string }[]>("/api/geo/buildings", { method: "POST", body: JSON.stringify({ ids }) });
export const safetyPreview = () => call<{ provider: string; alerts: { kind: string; woId?: number; to: string[]; subject: string; body: string }[] }>("/api/safety/preview");
export const autoMailPreview = () => call<{ provider: string; messages: { kind: string; woId?: number; to: string[]; subject: string; body: string }[] }>("/api/mail/auto/preview");

export interface SharedEntry {
 id:string;root:string;scope:string;category:"post"|"file";title:string;body:string;
 created:string;author:string;revision?:number;data?:string;
}
export const collaboration={
 list:()=>call<SharedEntry[]>("/api/collaboration"),
 add:(entry:SharedEntry)=>call<SharedEntry>("/api/collaboration",{method:"POST",body:JSON.stringify(entry)}),
 content:(id:string)=>call<{data:string}>("/api/collaboration/"+id)
};
export type IncomingMail={uid:number;from:string;subject:string;date:string;body:string};
export const incomingMail=()=>call<{connected:boolean;messages:IncomingMail[]}>("/api/mail/inbox");

export const scanBill=(png:string)=>call<{text:string}>("/api/purchasing/scan",{method:"POST",body:JSON.stringify({png})});
export const importPayments=()=>call<{rows:string[];checked:number}>("/api/qbo/payments");

export async function qboSend(i:Invoice,customer:number,total:number){
 const result=await call<{remote:string}>("/api/qbo/invoices/"+i.id,{method:"POST",body:JSON.stringify({version:(i as Invoice & {_v?:number})._v,customer,total})});
 await pull();return result.remote
}

export const archiveEstimate=(id:number)=>call<ReturnType<typeof import("./advice").estimate>>("/api/estimate/"+id);

import type { Entry, Section, Fields } from './operations';
export const operations = {
 books:(params:Record<string,string>)=>call<{id:string;date:string;doc:string;currency:string;amount:number|null;lines:{side:string;account:string;amount:number}[]}[]>("/api/qbo/ledger?"+new URLSearchParams(params)),
 payrollJobs:(from:string,to:string)=>call<number[]>('/api/payroll/jobs?'+new URLSearchParams({from,to})),
 load:(area:Section)=>call<Entry[]>('/api/operations/'+area),
 save:(area:Section,version:number,action:string,fields:Fields)=>call<Entry>('/api/operations/'+area,{method:'POST',body:JSON.stringify({action,version,fields})})
};

export const authorizeQbo=(data:{start:true}|{code:string;state:string;realmId:string})=>call<{url?:string;ok?:boolean}>("/api/qbo/connect",{method:"POST",body:JSON.stringify(data)});

export type PurchaseHistoryRow = {
 wo:number; job:string; closed:string; day:string; material:string|null; ref:string|null;
 vendor:string|null; item:string|null; invoice:string|null; invoiced:string|null; status:string|null;
 qty:string|null; cost:string|null; note:string|null; customer:string|null
}
export function purchaseHistory(params:URLSearchParams, signal:AbortSignal){
 return call<{total:number;rows:PurchaseHistoryRow[]}>("/api/purchase-history?"+params.toString(),{signal})
}
export type PendingEquipment = { id:number;reason:string;type:string;ref:string;location:string;area:string;maker:string;model:string }
export const unassignedImports = () => call<PendingEquipment[]>("/api/equipment/unassigned-imports");

// Offline and field users can still record work using a separate local ID range.
export async function reserveMaterialNumber(wo?:number) {
  if (!apiEnabled || !navigator.onLine || useSync.getState().offline) return;
  const {id}=await call<{id:number}>("/api/material-number",{method:"POST",body:JSON.stringify({wo}),signal:AbortSignal.timeout(10000)});
  if(!Number.isSafeInteger(id)||id<1000000) throw new Error("No PO number returned");
  return id;
}


export type SourceNotes = { date: string; scope: string | null; instructions: string | null };
export const getSourceNotes = (id: number) =>
  call<{ notes: SourceNotes | null }>(`/api/work-orders/${id}/source-notes`);

export const projectAssistant=(id:number,mode:"email"|"risk"|"commitment",input:string)=>call<{text:string}>("/api/ai/projects/"+id,{method:"POST",body:JSON.stringify({mode,input})})
export type Evidence={id:string;project:number;source:"UCora"|"Dropbox"|"Email";title:string;detail:string;files?:string[];url?:string;date?:string;ref?:string;wo?:number;material?:number}
export const projectEvidence=()=>call<Evidence[]>("/api/projects/evidence")
export type SchedulePlan={enabled:boolean;interval:number;title:string;next:string;labels:Record<string,string>}
export type ReportArchive={version:number;plan?:SchedulePlan;issues:{due:string;created:string}[]}
export type RateEvidence={wo:number;time:number;date:string;hours:number;type:string;cost:number|null;source?:string;employee?:number;sourceDate?:string;earlier?:string;later?:string;basis?:string}
export const progressApi={
 plans:()=>call<Record<number,string>>("/api/progress-plans"),
 archive:(id:number)=>call<ReportArchive>("/api/projects/"+id+"/reports"),
 save:(id:number,plan:(SchedulePlan|{enabled:false})&{version:number})=>call("/api/projects/"+id+"/reports",{method:"PUT",body:JSON.stringify(plan)}),
 file:(id:number,day:string)=>call<{pdf:string}>("/api/projects/"+id+"/reports?day="+encodeURIComponent(day)),
 rates:(id:number)=>call<RateEvidence[]>("/api/projects/"+id+"/cost-review")
}

export type SiteRecord={witness?:string;sign?:string;id:number;root:number;wo:number;kind:string;stage:string;subject:string;date:string;due:string;details:string;owner:string;ref:string;url:string;hours:string;qty:string;photo:string;at:string;by?:number;note:string}
export const siteLog=(id:number,preview=false)=>call<{jobs:number[];pdfs?:{id:number;hash:string}[];visits?:{wo:number;address:string;start?:string;end?:string;status:string}[];events:SiteRecord[];version:number}>("/api/siteworks/"+id+(preview?"?field=1":""))
export const recordSite=(id:number,b:object)=>call<{id:number}>("/api/siteworks/"+id,{method:"POST",body:JSON.stringify(b)})

export const issuePDF=async(id:number,event:number,file:File)=>call<{hash:string}>("/api/siteworks/"+id+"?pdf="+event,{method:"POST",body:JSON.stringify({data:(await prepare(file)).data})})
export const fetchPDF=(id:number,event:number)=>call<{data:string;hash:string}>("/api/siteworks/"+id+"?pdf="+event)
export const connections=(id:number)=>call<{mail:boolean;mailScheduled?:boolean;booksScheduled?:boolean;progress?:{at:string;checked:number;skipped:number;more:boolean};matches:{uid:number;date:string;jobs:number[];orders:string[];bills:string[];dates:string[];conflict:boolean;skipped:boolean}[];books:string;checkedAt?:string;payments:string[]}>("/api/projects/"+id+"/connections")
export type FitReport={value:number;low:number;high:number;count:number;heldOut:number;error:number;baseline:number}
export const jobModel=(id:number,wo:number)=>call<{job:number;available:number;withHours:number;checks?:Partial<Record<"hours"|"days",import("./learn").ModelCheck>>;hours:FitReport|null;days:FitReport|null}>("/api/projects/"+id+"/labour-model?wo="+wo)
