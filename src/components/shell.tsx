"use client";
import { FieldHome } from "./site-log";
import {ConflictReview} from "./field-sync";
import {PhotoSync} from "./offline-files";
import { useCan } from "@/lib/perms";
import Link from "next/link";
import { CityList } from "@/components/city-list";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ViewTracker } from "@/components/activity";
import clsx from "clsx";
import {
  MessageSquare, LayoutDashboard, CalendarRange, ClipboardList, FileText, Receipt, ScrollText, Building2, Search,
  ShoppingCart, Sun, Moon, Monitor, RotateCcw, ChevronDown, Smartphone, CalendarClock, Settings as SettingsIcon, Globe, BarChart3, Tags, Wrench, Landmark, Users, ClipboardCheck, BookOpen, ShieldCheck,
} from "lucide-react";
import { PERSONAS, useHydrated, useStore, type Persona } from "@/lib/store";
import { orderQueue } from "@/lib/purchasing";
import { deriveStatus } from "@/lib/logic";
import { Avatar } from "./ui";
import { Hotkeys } from "@/components/wave8";
import { Force2FA, ForcePassword } from "@/components/account";
import { usePushKeepAlive } from "@/components/device";
import { installErrorReporting } from "@/lib/monitor";
import { WhatsNewButton } from "@/components/whats-new";
import { TenantBanner } from "@/components/tenancy";
import { Notifications } from "./notifications";
import { apiEnabled, logout, outboxSize, resetRemote, retryFailed, startSync, useSync } from "@/lib/api";
import { LogOut, CloudOff, Cloud, X, Map as MapIcon, FolderKanban, FileDown, TriangleAlert, Download, LifeBuoy } from "lucide-react";
import { downloadMyData } from "./privacy";
import { UndoToast } from "./undo";
import { NewMenu } from "./new-menu";
import { TechBottomBar } from "./tech-shell";

import { Logo } from "./logo";

/** What a technician sees in the menu. */
const TECH_NAV = ["/my", "/map", "/dispatch", "/knowledge", "/help"];
const NAV = [
  { href: "/", label: "Today", icon: LayoutDashboard },
  { href: "/my", label: "My jobs", icon: Smartphone },
  {href:"/operations",label:"Operations desk",icon:ClipboardCheck,perm:"office.records" as const},
  {href:"/inbox",label:"Inbox",icon:MessageSquare,perm:"office.records" as const},
  {href:"/documents",label:"Documents",icon:FolderKanban,perm:"office.records" as const},
  { href: "/dispatch", label: "Dispatch", icon: CalendarRange },
  { href: "/map", label: "Assignments map", icon: MapIcon },
  { href: "/work-orders", label: "Work orders", icon: ClipboardList },
  { href: "/quotes", label: "Quotes", icon: FileText },
  { href: "/invoices", label: "Invoices", icon: Receipt },
  { href: "/purchasing", label: "Purchasing", icon: ShoppingCart, perm: "office.records" as const },
  { href: "/reconcile", label: "Reconciliation", icon: Receipt, perm: "office.records" as const },
  { href: "/exports", label: "Exports", icon: FileDown, perm: "office.records" as const },
  { href: "/contracts", label: "Contracts", icon: ScrollText },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/issues", label: "Issues", icon: TriangleAlert },
  { href: "/orgs", label: "Organizations", icon: Landmark },
  { href: "/people", label: "People", icon: Users },
  { href: "/buildings", label: "Buildings", icon: Building2 },
  { href: "/equipment", label: "Equipment", icon: Wrench },
  { href: "/maintenance", label: "Maintenance", icon: CalendarClock },
  { href: "/procedures", label: "Procedures", icon: ClipboardCheck },
  { href: "/pricebook", label: "Price book", icon: Tags },
  { href: "/search", label: "Advanced search", icon: Search },
  { href: "/knowledge", label: "Knowledge base", icon: BookOpen },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
  { href: "/admin", label: "Admin", icon: ShieldCheck, perm: "users.manage" as const },
  { href: "/platform", label: "Platform", icon: Globe, platform: true },
  { href: "/portal", label: "Customer portal", icon: Globe },
  { href: "/help", label: "Help", icon: LifeBuoy },
];

function useCounts() {
  const { workOrders, invoices } = useStore();
  return useMemo(() => ({
    "/dispatch": workOrders.filter((w) => w.kind === "WO" && !w.onHold && deriveStatus(w) === "Unassigned").length,
    "/quotes": workOrders.filter((w) => w.kind === "QO" && w.quoteStatus === "Pricing").length,
    "/invoices": invoices.filter((i) => i.status === "Review Reqd").length,
    "/purchasing": workOrders.filter(w => w.kind === "WO").flatMap(w => w.materials).filter(m => orderQueue(m) === "order").length,
  } as Record<string, number>), [workOrders, invoices]);
}

function ThemeToggle() {
  const [mode, setMode] = useState<"system" | "light" | "dark">("system");
  useEffect(() => {
    try { const m = localStorage.getItem("plenum-theme") as typeof mode | null; if (m) setMode(m); } catch {}
  }, []);
  useEffect(() => {
    const el = document.documentElement;
    if (mode === "system") el.removeAttribute("data-theme"); else el.setAttribute("data-theme", mode);
    try { localStorage.setItem("plenum-theme", mode); } catch {}
  }, [mode]);
  const next = { system: "light", light: "dark", dark: "system" } as const;
  const Icon = mode === "light" ? Sun : mode === "dark" ? Moon : Monitor;
  return (
    <button className="btn btn-ghost !px-2" title={`Theme: ${mode}`} onClick={() => setMode(next[mode])}>
      <Icon size={16} />
    </button>
  );
}

function PersonaSwitch() {
  const can = useCan();
  const { persona, setPersona, people } = useStore();
  const [open, setOpen] = useState(false);
  const accountReady = useSync((state) => state.ready);
  const p = accountReady ? people.find((x) => x.id === PERSONAS[persona]?.personId) : undefined;
  if (apiEnabled && !accountReady) return <span className="text-sm text-ink-3">Loading account…</span>;
  return (
    <div className="relative">
      <button className="btn btn-ghost !h-9 !pl-1.5" onClick={() => setOpen(!open)}>
        {p && <Avatar initials={p.initials} size={26} />}
        <span className="text-left leading-tight hidden sm:block">
          <span className="block text-[13px] font-semibold">{p?.name}</span>
          <span className="block text-[11.5px] text-ink-3">{PERSONAS[persona]?.label}</span>
        </span>
        <ChevronDown size={14} className="text-ink-3" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-1 w-72 card shadow-pop z-50 p-1">
            <div className="px-3 py-2 label">View as (demo)</div>
            {apiEnabled ? (
              <div className="px-3 pb-2 text-[13px] text-ink-2">Signed in as {useSync.getState().user?.email ?? "—"}</div>
            ) : (Object.keys(PERSONAS) as Persona[]).map((k) => (
              <button key={k} onClick={() => { setPersona(k); setOpen(false); }}
                className={clsx("w-full text-left px-3 py-2 rounded-md hover:bg-sunken", persona === k && "bg-primary-soft")}>
                <div className="font-medium">{PERSONAS[k].label}</div>
                <div className="text-[12px] text-ink-3">{PERSONAS[k].blurb}</div>
              </button>
            ))}
            {p && <Link href={`/people?id=${p.id}`} onClick={() => setOpen(false)} className="block px-3 py-2 rounded-md hover:bg-sunken text-[13.5px] text-primary">My person record</Link>}
            <div className="border-t border-line mt-1 pt-1">
              {(!apiEnabled || can("settings.edit")) && (
                <button className="w-full text-left px-3 py-2 rounded-md hover:bg-sunken text-ink-2 inline-flex items-center gap-2"
                  onClick={() => { if (apiEnabled) { if (confirm("Reset shared demo data for everyone?")) resetRemote(); } else useStore.getState().reset(); setOpen(false); }}>
                  <RotateCcw size={14} /> Reset demo data
                </button>
              )}
              <button className="w-full text-left px-3 py-2 rounded-md hover:bg-sunken text-ink-2 inline-flex items-center gap-2" onClick={() => { void downloadMyData().catch((e) => alert((e as Error).message)); setOpen(false); }}>
                <Download size={14} /> Download my data
              </button>
              {apiEnabled && (
                <button className="w-full text-left px-3 py-2 rounded-md hover:bg-sunken text-ink-2 inline-flex items-center gap-2" onClick={() => { const n = outboxSize(); if (n && !confirm(`${n} record${n === 1 ? " has" : "s have"} changes made offline that haven't reached the server yet. Signing out now may lose them — stay signed in until you have a connection. Sign out anyway?`)) return; logout(); }}>
                  <LogOut size={14} /> Sign out
                </button>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

import {Inspector} from "./inspector";
function CommandSearch({nav}:{nav:typeof NAV}) {
  const [preview,show]=useState<{title:string;sub:string;href:string}|null>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { workOrders, buildings, contracts, orgs, people, equipment, projects, invoices,issues, persona } = useStore();
  const office=useCan()("office.records");
  const meId = PERSONAS[persona]?.personId;

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(true); }
      if (e.key === "/" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); setOpen(true); }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  useEffect(() => { if (open) { setQ(""); setIdx(0); setTimeout(() => inputRef.current?.focus(), 10); } }, [open]);

  // Groups: work orders, buildings, contracts, customers, people, equipment (T-33). "my" = my open work orders.
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if(!open)return [];
    if(!s||s.startsWith(">")) {
      const actions=office?[["New work order","/work-orders/new"],["New quote","/quotes/new"],["New project","/projects?new=1"],["New issue","/issues?new=1"]].filter(([label])=>label.toLowerCase().includes(s.slice(1).trim())).map(([title,href])=>({title,href,kind:"Create",sub:"Start a draft"})):[];
      return [...actions,...nav.filter(x=>x.label.toLowerCase().includes(s.slice(1).trim())).map(x=>({href:x.href,title:x.label,sub:"Open workspace",kind:"Go to"}))];}
    const out: { href: string; title: string; sub: string; kind: string }[] = [];
    const index=new Map(buildings.map(b=>[b.id,b])); const bOf=(id:number)=>index.get(id);
    if (s === "my" || s === "mine") {
      for (const w of workOrders) if (!w.closed && w.roles.some((r) => r.personId === meId && r.status !== "Complete" && r.status !== "Declined"))
        out.push({ href: `/work-orders/view?id=${w.id}`, title: `${w.id} · ${bOf(w.buildingId)?.name}`, sub: w.customerRequest, kind: "Mine" });
      return out.slice(0, 20);
    }
    // M-002: "Customer*-*" (or "customer -*") = each matching customer's latest work order.
    if (s.endsWith("-*")) {
      const name = s.slice(0, -2).replace(/\*+$/, "").trim();
      if (!name) return [];
      for (const o of orgs) if (o.name.toLowerCase().includes(name)) {
        const w = workOrders.filter((x) => x.kind === "WO" && x.orgId === o.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)[0];
        if (w) out.push({ href: `/work-orders/view?id=${w.id}`, title: `${w.id} · ${bOf(w.buildingId)?.name}`, sub: `${o.name} — latest work order: ${w.customerRequest}`, kind: "Latest WO" });
      }
      return out.slice(0, 20);
    }
    const per: Record<string, number> = {};
    const push = (r: (typeof out)[number], cap = 6) => { per[r.kind] = (per[r.kind] ?? 0) + 1; if (per[r.kind] <= cap) out.push(r); };
    const exactJob = /^#?\d+$/.test(s) ? workOrders.find(w => String(w.id) === s.replace(/^#/, "")) : undefined;
    if (exactJob) push({href: `/work-orders/view?id=${exactJob.id}`, title: `${exactJob.id} · ${bOf(exactJob.buildingId)?.name}`, sub: exactJob.customerRequest, kind: exactJob.kind === "QO" ? "Quote" : "WO"});
    if(office && /^(?:p\.?o\.?(?:[\s#\d-]|$)|#?\d{4,})/i.test(s))push({title:"Search PO history · "+q.trim(),href:"/purchasing?po="+encodeURIComponent(q.trim().slice(0,100)),kind:"Purchasing",sub:"Material IDs, supplier invoices and closed work orders"});
    if(nav.some(x=>x.href==="/issues"))for(const issue of issues)if((issue.id+" "+issue.title).toLowerCase().includes(s))push({title:issue.title,href:"/issues?id="+issue.id,kind:"Issue",sub:issue.status+" · "+issue.severity});
    if(office)for(const i of invoices)if(("invoice "+i.id+" "+i.woId).includes(s))push({title:"Invoice #"+i.id,href:"/invoices?open="+i.id,kind:"Invoice",sub:i.status+" · WO #"+i.woId});
    if(office&&s.length>=2) for(const p of projects){
      for(const a of p.workplan||[])if([a.title,a.ref,a.party,a.note].join(" ").toLowerCase().includes(s))push({href:"/projects?id="+p.id+"&view=Workbook",title:a.title,kind:"Action",sub:p.name+" · "+a.state})
      for(const x of p.desk||[])if([x.title,x.party,x.serial,x.model,x.ref,x.po].join(" ").toLowerCase().includes(s))push({href:"/projects?id="+p.id+"&view=Delivery",title:x.title,kind:"Register",sub:p.name+" · "+x.kind})
    }
    if(nav.some(x=>x.href==="/projects"))for(const p of projects)if((p.id+" "+p.name).toLowerCase().includes(s)) push({href:"/projects?id="+p.id,title:p.name,sub:p.status+" · "+(p.due||"No deadline"),kind:"Project"});
    for (const w of workOrders) {
      const b = bOf(w.buildingId);
      const hay = `${w.id} ${w.name} ${w.customerRequest} ${b?.address} ${b?.name} ${w.po ?? ""}`.toLowerCase();
      if (w !== exactJob && hay.includes(s)) push({ href: `/work-orders/view?id=${w.id}`, title: `${w.id} · ${b?.name}`, sub: w.customerRequest, kind: w.kind === "QO" ? "Quote" : "WO" }, 8);
    }
    for (const b of buildings) if (`${b.name} ${b.address} ${b.city}`.toLowerCase().includes(s)) push({ href: `/buildings?id=${b.id}#b${b.id}`, title: b.name, sub: `${b.address}, ${b.city}`, kind: "Building" });
    for (const c of contracts) {
      const o = orgs.find((o) => o.id === c.orgId);
      if (`${c.id} ${c.type} ${c.serviceType} ${o?.name}`.toLowerCase().includes(s)) push({ href: `/contracts/view?id=${c.id}`, title: `${c.type}-${c.serviceType} | ${o?.name}`, sub: `Contract ${c.id}`, kind: "Contract" }, 4);
    }
    for (const o of orgs) if (`${o.id} ${o.name}`.toLowerCase().includes(s)) push({ href: `/orgs?id=${o.id}`, title: o.name, sub: `Customer ${o.id}`, kind: "Customer" }, 4);
    for (const p of people) if (`${p.name} ${p.email ?? ""} ${p.phone ?? ""} ${p.title ?? ""}`.toLowerCase().includes(s)) push({ href: `/people?id=${p.id}`, title: p.name, sub: [p.kind === "staff" ? "Staff" : "Contact", p.title, p.phone].filter(Boolean).join(" · "), kind: "Person" }, 4);
    for (const e of equipment) if (`${e.tag} ${e.serial ?? ""} ${e.model ?? ""}`.toLowerCase().includes(s)) push({ href: `/equipment?id=${e.id}`, title: `${e.tag} · ${e.type}`, sub: [bOf(e.buildingId)?.name, e.manufacturer, e.model].filter(Boolean).join(" · "), kind: "Equipment" }, 4);
    return out.slice(0, 24);
  }, [open,nav,office,issues,invoices,projects,q, workOrders, buildings, contracts, orgs, people, equipment, meId]);

  const go = (href: string) => { setOpen(false); router.push(href); };

  return (
    <>
      {preview&&<Inspector record={preview} close={()=>show(null)} />}
      <button onClick={() => setOpen(true)}
        aria-label="Search" className="flex items-center gap-2 h-9 w-full min-w-0 max-w-md px-3 max-[399px]:w-auto max-[399px]:px-2.5 rounded-lg border border-line bg-raised text-ink-3 hover:border-line-strong">
        <Search size={15} />
        <span className="flex-1 text-left truncate whitespace-nowrap max-[399px]:hidden"><span className="sm:hidden">Search</span><span className="hidden sm:inline">Search records or type &gt; for commands</span></span>
        <span className="kbd hidden sm:inline">⌘K</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/30 flex items-start justify-center pt-[12vh] px-4" onClick={() => setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Search" className="card shadow-pop w-full max-w-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-4 border-b border-line">
              <Search size={16} className="text-ink-3" />
              <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.max(0,Math.min(i + 1, results.length - 1))); }
                  if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); }
                  if (e.key === "Enter" && results[idx]) go(results[idx].href);
                }}
                aria-label="Search everything" placeholder="WO #, building, customer, person, unit tag, PO… or “my”" className="flex-1 h-12 bg-transparent outline-none focus-visible:outline-none text-[15px]" />
              <span className="kbd">esc</span>
            </div>
            <div className="max-h-[50vh] overflow-auto p-1">
              {q && results.length === 0 && <div className="p-6 text-center text-ink-3">No matches</div>}
              {!q && <div className="p-4 text-ink-3 text-[13px]">Type &gt; to jump to a page. Type <button className="kbd" onClick={() => setQ("my")}>my</button> for your open work orders, or a customer name then <span className="kbd">-*</span> for their latest work order.</div>}
              {results.map((r, i) => (
                <div key={r.href+i} className="flex items-center"><button onMouseEnter={() => setIdx(i)} onClick={() => go(r.href)}
                  className={clsx("min-w-0 flex-1 text-left px-3 py-2 rounded-md flex gap-3 items-start", i === idx && "bg-primary-soft")}>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-ink-3 w-20 shrink-0 pt-0.5">{r.kind}</span>
                  <span className="min-w-0">
                    <span className="block font-medium truncate">{r.title}</span>
                    <span className="block text-[12.5px] text-ink-3 truncate">{r.sub}</span>
                  </span>
                </button>{r.kind!=="Go to"&&r.kind!=="Create"&&<button className="btn btn-sm" onClick={()=>{setOpen(false);show(r)}}>Preview</button>}</div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function WorkspaceLoading({hydrated,error}:{hydrated:boolean;error:string|null}){
 const [slow,setSlow]=useState(false)
 useEffect(()=>{const t=setTimeout(()=>setSlow(true),9000);return()=>clearTimeout(t)},[])
 return <div className="p-5 max-w-lg mx-auto card space-y-3" role="status">
 <div className="font-medium">{error?"Unable to open the workspace":hydrated?"Checking your account and syncing records…":"Opening saved records…"}</div>
 {error&&<p className="text-ink-2">{error}</p>}
 {(slow||error)&&<><p className="text-ink-2">Check your connection. Retrying keeps the local queue on this device.</p>
 <button className="btn btn-primary" onClick={()=>window.location.reload()}>Retry opening workspace</button></>}
 </div>
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const hydrated = useHydrated();
  const counts = useCounts();
  const [woId, setWoId] = useState<string | null>(null);
  // Runs after every render on purpose: the id lives in the query string, which changes without a path change. Same value → no re-render.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setWoId(path === "/work-orders/view" ? new URLSearchParams(window.location.search).get("id") : null); });
  const isQuotePath = !!woId && useStore.getState().workOrders.find((w) => w.id === Number(woId))?.kind === "QO";
  const router = useRouter();
  const sync = useSync();
  // Local refusals (e.g. a closed accounting period) use the same error toast as server errors.
  useEffect(() => { const on = (e: Event) => useSync.getState().set({ error: String((e as CustomEvent).detail) }); window.addEventListener("plenum-error", on); return () => window.removeEventListener("plenum-error", on); }, []);
  const canNav = useCan();
  // Technicians get a phone-first shell: their own short menu, and on a phone a bottom bar instead of the office menu (T-51).
  const persona = useStore((st) => st.persona);
  const isTech = (sync.user?.role ?? persona) === "tech";
  const nav = NAV.filter((n) => (!("perm" in n) || !n.perm || canNav(n.perm)) && (!("platform" in n) || sync.platformAdmin) && (!isTech || TECH_NAV.includes(n.href)));
  const isLogin = path === "/login";
  const isPublic = path === "/signup" || path === "/reset" || path === "/visit" || path.startsWith("/legal");
  // Offline support: cache the app shell (production builds talking to the API only).
  useEffect(() => { if (apiEnabled && process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {}); }, []);
  usePushKeepAlive();
  useEffect(() => { installErrorReporting(); }, []);
  useEffect(() => { if (hydrated && !isLogin && !isPublic) startSync(() => router.replace(window.location.pathname === "/" && !window.location.search ? "/login" : `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)); }, [hydrated, isLogin, isPublic, router]);
  const ready = hydrated && (isLogin || isPublic || sync.ready);
  const isCustomer = sync.user?.role === "customer";
  useEffect(() => { if (isCustomer && path !== "/portal" && path !== "/login" && !isPublic) router.replace("/portal"); }, [isCustomer, path, router, isPublic]);
  if (isPublic) return <>{children}</>;
  // Sign-in is a full page of its own: no app menu before you are signed in.
  if (isLogin) return <>{children}</>;
  if (sync.user?.mustChange && !isLogin) return <ForcePassword />;
  if (sync.must2fa && !isLogin) return <Force2FA />;
  if(sync.fieldSites && ready)return <FieldHome sites={sync.fieldSites}/>;
  if(sync.previewAt && ready && !["/","/projects","/work-orders","/work-orders/view","/dispatch","/equipment","/purchasing"].includes(path))return <WorkspaceLoading hydrated={hydrated} error={sync.error}/>;
  if(sync.previewAt && ready)return <div className="h-screen overflow-auto">
    <div role="status" className="sticky top-0 z-50 bg-surface border-b border-line p-4 text-center">Read-only copy from {new Date(sync.previewAt).toLocaleString()} · Updating records…</div>
    <div className="p-4" inert>{children}</div>
  </div>;
  if (path === "/print" || path === "/labels" || path === "/portal" || isCustomer) return ready ? <>{children}</> : <WorkspaceLoading hydrated={hydrated} error={sync.error}/>;
  return (
    <div className="min-h-screen flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 btn btn-primary">Skip to content</a>
      <Suspense><ViewTracker /></Suspense>
      <aside className="hidden md:flex w-[220px] shrink-0 flex-col border-r border-line bg-surface sticky top-0 h-screen">
        <Link href="/" className="flex items-center gap-2.5 px-4 h-14 border-b border-line">
          <Logo />
          <span className="min-w-0"><span className="block text-[17px] font-semibold tracking-tight leading-tight">Drevark</span>{sync.tenant && sync.tenant.plan !== "demo" && <span className="block text-[11.5px] text-ink-3 truncate leading-tight">{sync.tenant.name}</span>}</span>
        </Link>
        <nav className="p-2 flex-1 space-y-0.5 overflow-y-auto">
          {[
            ["Home", ["/", "/inbox", "/my", "/search"]],
            ["Operations", ["/dispatch", "/map", "/work-orders", "/maintenance", "/issues"]],
            ["Projects", ["/projects", "/documents"]],
            ["Directory", ["/orgs", "/people", "/buildings", "/equipment", "/portal"]],
            ["Commercial", ["/quotes", "/contracts", "/purchasing", "/pricebook"]],
            ["Finance & office", ["/operations", "/invoices", "/reconcile", "/exports", "/reports"]],
            ["Company", [ "/knowledge", "/procedures", "/settings", "/admin", "/platform", "/help"]]
          ].map(([title, paths]) => {
            const items = nav.filter(item => paths.includes(item.href));
            if (!items.length) return null;
            return <details key={String(title)} open={title==="Home"||title==="Projects"||title==="Operations"||items.some(x=>x.href!=="/"&&path.startsWith(x.href))}>
              <summary className="cursor-pointer px-3 py-1.5 label">{title}</summary>
              {items.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? path === "/" : path.startsWith(href) || (href === "/quotes" && isQuotePath) || false;
            const suppress = href === "/work-orders" && isQuotePath;
            const c = hydrated ? counts[href] : undefined;
            return (
              <Link key={href} href={href}
                className={clsx("flex items-center gap-2.5 h-9 px-3 rounded-md font-medium",
                  active && !suppress ? "bg-primary-soft text-primary" : "text-ink-2 hover:bg-sunken hover:text-ink")}>
                <Icon size={17} strokeWidth={active && !suppress ? 2.2 : 1.8} />
                <span className="flex-1">{label}</span>
                {!!c && <span className="num text-[11.5px] font-semibold rounded-full px-1.5 min-w-5 text-center"
                  style={{ background: "var(--s-responding-bg)", color: "var(--s-responding)" }}>{c}</span>}
              </Link>
            );
              })}
            </details>;
          })}
        </nav>
        <div className="p-3 text-[11.5px] text-ink-3 border-t border-line inline-flex items-center gap-1.5">
          {apiEnabled ? (sync.failed.length ? <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: "var(--danger)" }}><CloudOff size={13} />Not saved · {sync.failed.length}</span> : sync.offline || sync.queued ? <><CloudOff size={13} />{sync.offline ? "Offline" : "Syncing"}{sync.queued ? ` · ${sync.queued} waiting` : ""}</> : <><Cloud size={13} />{!ready?"Connecting…":sync.previewAt?"Updating…":sync.pending ? "Saving…" : "Synced"}</>) : <><CloudOff size={13} />Local demo · fictional data</>}
        </div>
      </aside>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 sticky top-0 z-30 bg-surface/90 backdrop-blur border-b border-line flex items-center gap-2 sm:gap-3 px-2 sm:px-4">
          <Link href="/" className="md:hidden" aria-label="Drevark home"><Logo /></Link>
          <CommandSearch nav={nav}/>
          <div className="flex-1" />
          {hydrated && <NewMenu />}
          {hydrated && <Notifications />}
          {hydrated && <WhatsNewButton />}
          <Hotkeys /><CityList />
          <div className="max-[399px]:hidden"><ThemeToggle /></div>
          {hydrated && <PersonaSwitch />}
        </header>
        {isTech && <TechBottomBar path={path} />}
        <nav className={clsx("md:hidden flex gap-1 overflow-x-auto px-2 py-1.5 border-b border-line bg-surface", isTech && "hidden")}>
          {nav.map(({ href, label }) => (
            <Link key={href} href={href} className={clsx("px-3 h-8 inline-flex items-center rounded-md whitespace-nowrap text-[13px] font-medium",
              (href === "/" ? path === "/" : path.startsWith(href)) ? "bg-primary-soft text-primary" : "text-ink-2")}>{label}</Link>
          ))}
        </nav>
        <TenantBanner />
        {apiEnabled && <><PhotoSync/><ConflictReview/></>}
        {apiEnabled && (sync.offline || sync.queued > 0) && (
          <div role="status" className="px-4 py-1.5 text-[13px] font-medium flex items-center gap-2 border-b" style={{ background: "var(--warn-bg)", color: "var(--warn)", borderColor: "var(--warn)" }}>
            <CloudOff size={14} />{sync.offline ? "No connection." : sync.review ? "Review the conflict above." : sync.error ? "Sync needs attention." : "Back online — sending changes…"}{sync.queued > 0 ? ` Changes to ${sync.queued} record${sync.queued === 1 ? "" : "s"} saved on this device${sync.offline ? " — they'll sync automatically when you're back online." : "."}` : " You can keep working; changes will sync when you're back online."}
          </div>
        )}
        {sync.tenant?.testCopy && <div role="note" className="px-4 py-1.5 text-[13px] font-medium text-center" style={{ background: "var(--s-posted-bg)", color: "var(--s-posted)" }}>Test copy of {sync.tenant.name.replace(/ \(test copy\)$/, "")} — changes here don&apos;t touch live work. Emails and phone notifications are switched off.</div>}
        <main id="main" tabIndex={-1} className={clsx("flex-1 p-4 md:p-6 max-w-[1600px] w-full mx-auto focus:outline-none", isTech && "max-md:pb-24")}>{ready ? children : <WorkspaceLoading hydrated={hydrated} error={sync.error}/>}</main>
        {sync.notice && !sync.error && (
          <div className="fixed bottom-5 right-5 z-50 card shadow-pop px-4 py-3 flex items-start gap-2 max-w-md" role="status" style={{ background: "var(--ok-bg)", color: "var(--ok)", borderColor: "var(--ok)" }}>
            <span className="font-medium flex-1">{sync.notice}</span>
            <button aria-label="Dismiss" onClick={() => sync.set({ notice: null })}><X size={15} /></button>
          </div>
        )}
        {sync.failed.length > 0 && <SaveFailed />}
        <UndoToast />
        {sync.error && (
          <div className="fixed bottom-5 right-5 z-50 card shadow-pop px-4 py-3 flex items-start gap-2 max-w-md" style={{ background: "var(--danger-bg)", color: "var(--danger)", borderColor: "var(--danger)" }}>
            <span className="font-medium flex-1">{sync.error}</span>
            <button aria-label="Dismiss" onClick={() => sync.set({ error: null })}><X size={15} /></button>
          </div>
        )}
      </div>
    </div>
  );
}

/** A save the server failed on (T-48): the edit stays on screen, and Retry sends it again. */
function SaveFailed() {
  const sync = useSync(); const [busy, setBusy] = useState(false);
  const n = sync.failed.length;
  return (
    <div role="alert" className="fixed bottom-5 left-5 right-5 sm:left-auto z-50 card shadow-pop px-4 py-3 flex flex-wrap items-center gap-2 sm:max-w-md" style={{ background: "var(--danger-bg)", color: "var(--danger)", borderColor: "var(--danger)" }}>
      <span className="font-medium flex-1 min-w-48">{n === 1 ? "A change wasn't saved" : `${n} changes weren't saved`} — the server had a problem ({sync.failed[0].message}). Your edits are still here.</span>
      <button className="btn btn-sm" disabled={busy || sync.pending > 0} onClick={async () => { setBusy(true); try { await retryFailed(); } finally { setBusy(false); } }}>{busy ? "Retrying…" : "Retry"}</button>
    </div>
  );
}
