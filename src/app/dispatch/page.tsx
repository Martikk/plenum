"use client";
import {checkPriority} from "@/lib/contact-actions";
import {MatchTech} from "@/components/advice";
import { AccountIssueBanner } from "@/components/contract-parties";
import { useCan } from "@/lib/perms";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ChevronDown, ChevronLeft, ChevronRight, RefreshCw, GripVertical, Lock, AlertTriangle, Info, Palmtree, CheckCircle2, Map as MapIcon } from "lucide-react";
import { downloadCSV } from "@/lib/csv";
import { PERSONAS, useLookups, useStore } from "@/lib/store";
import { missingSkills, roleSkills } from "@/lib/logic";
import { customerVisit, offDuring, offHours, offOn, offPartial, offWindow, timeOffBlocks, ymd } from "@/lib/logic";
import { TimeOffPanel } from "@/components/timeoff";
import { Avatar, RoleStatusBadge, UrgencyTag, PageHeader } from "@/components/ui";
import type { Person, Role, WorkOrder } from "@/lib/types";
import { blockTone, ColorLegend, COLOR_OPTIONS, useBalance, type ColorKeys, type ColorMode } from "@/components/wave9";
import { LayoutSwitch, useLayout } from "@/components/classic";

// Full day so evening and night call-outs fit; the board opens scrolled to DEFAULT_H.
const START_H = 0, END_H = 24, SPAN = END_H - START_H, DEFAULT_H = 6;
const ROW_H = 56;

type Drag = { woId: number; roleId: number; durMin: number };

function sameDay(a: Date, b: Date) { return a.toDateString() === b.toDateString(); }

export default function Dispatch() {
  const s = useStore();
  const L = useLookups();
  const [day, setDay] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hover, setHover] = useState<{ pid: number; min: number } | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: "warn" | "ok" } | null>(null);
  const [view, setView] = useState<"day" | "7days" | "week" | "month" | "list">("day");
  const [layout, setLayout] = useLayout(); const classic = layout === "classic";
  // Compact blocks: shorter rows, one line per visit, more technicians on screen (T-50).
  const [compact, setCompactState] = useState(false);
  useEffect(() => { try { setCompactState(localStorage.getItem("plenum-dispatch-compact") === "1"); } catch {} }, []);
  const setCompact = (v: boolean) => { setCompactState(v); try { localStorage.setItem("plenum-dispatch-compact", v ? "1" : "0"); } catch {} };
  const rowH = compact ? 34 : ROW_H;
  const [folded, setFolded] = useState<string[]>([]);
  const [resize, setResize] = useState<{ woId: number; roleId: number; pid: number; startMs: number; endMs: number; laneLeft: number; laneW: number } | null>(null);
  const [showOff, setShowOff] = useState(false);
  const [zone, setZone] = useState("");
  const [kb, setKb] = useState<{ woId:number; roleId: number; pid: string; date: string; time: string; hours: number } | null>(null);
  const pendingOff = s.timeOff.filter((t) => t.status === "Requested" && t.end >= ymd(new Date())).length;
  const [colorMode, setColorMode] = useState<ColorMode>("status");
  useEffect(() => { try { const v = localStorage.getItem("plenum-dispatch-color") as ColorMode | null; if (v) setColorMode(v); } catch {} }, []);
  const units = s.settings.businessUnits ?? [];
  const colorKeys: ColorKeys = useMemo(() => ({
    cities: [...new Set(s.buildings.map((b) => b.city).filter(Boolean))].sort(),
    techs: s.people.filter((p) => p.kind === "staff" && p.group !== "Office" && !p.anonymizedAt).map((p) => ({ id: p.id, name: p.name })),
  }), [s.buildings, s.people]);
  const keysFor = (w: WorkOrder, personId?: number): ColorKeys => ({ ...colorKeys, city: s.buildings.find((b) => b.id === w.buildingId)?.city, personId });
  const bal = useBalance();
  const [collapsed, setCollapsed] = useState(false);
  const [zoom, setZoom] = useState(1900);
  const [fullscreen, setFullscreen] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const changed = () => setFullscreen(document.fullscreenElement === page.current);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  const workspace = useRef<HTMLDivElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const timeline = view === "day" || view === "week" || view === "7days";
  useEffect(() => {
    const grid = workspace.current;
    const control = slider.current;
    const board = grid?.querySelector<HTMLElement>("section[data-timeline]");
    if (!grid || !control || !board) return;

    // Measure after wrapping toolbars, banners and the time-off panel.
    const positionKey = "plenum:dispatch:position:" + view;
    const sync = () => { control.value = String(board.scrollLeft); };
    const remember = () => {
      try { sessionStorage.setItem(positionKey, JSON.stringify([board.scrollLeft, board.scrollTop])); } catch {}
    };
    try {
      const saved = JSON.parse(sessionStorage.getItem(positionKey) || "null");
      if (Array.isArray(saved) && saved.length === 2 && saved.every(Number.isFinite)) board.scrollTo(saved[0], saved[1]);
    } catch {}
    window.addEventListener("pagehide", remember);
    const measure = () => {
      const top = grid.getBoundingClientRect().top + (fullscreen ? page.current?.scrollTop ?? 0 : window.scrollY);
      grid.style.setProperty("--board-height", Math.max(260, window.innerHeight - top - 16) + "px");
      const max = board.scrollWidth - board.clientWidth;
      control.hidden = max <= 0;
      control.max = String(max);
      sync();
    };
    const observer = new ResizeObserver(measure);
    observer.observe(board);
    if (board.firstElementChild) observer.observe(board.firstElementChild);
    // Use a non-passive listener so a single Shift-wheel does not scroll twice.
    const wheel = (event: WheelEvent) => {
      if (!event.shiftKey || event.deltaX || !event.deltaY || board.scrollWidth <= board.clientWidth) return;
      event.preventDefault();
      board.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? board.clientWidth : 1);
    };
    board.addEventListener("wheel", wheel, { passive: false });
    observer.observe(grid.parentElement!);
    observer.observe(document.body);
    measure();
    window.addEventListener("resize", measure);
    board.addEventListener("scroll", sync);
    return () => {
      remember();
      window.removeEventListener("pagehide", remember);
      observer.disconnect();
      board.removeEventListener("wheel", wheel);
      window.removeEventListener("resize", measure);
      board.removeEventListener("scroll", sync);
    };
  }, [view, fullscreen, collapsed, zoom]);

  const timer = useRef<number | undefined>(undefined);

  const me = s.people.find((p) => p.id === PERSONAS[s.persona].personId)!;
  const can = useCan();
  const selfOnly = !can("schedule.others");
  const readOnly = selfOnly && !(me.canSelfSchedule || can("schedule.self"));

  const techs = s.people.filter((p) => p.kind === "staff" && (p.group === "Journeyman" || p.group === "Apprentice"));
  const groups: [string, Person[]][] = [["Journeyman", techs.filter((p) => p.group === "Journeyman")], ["Apprentice", techs.filter((p) => p.group === "Apprentice")]];

  const blocks = useMemo(() => s.workOrders.filter((w) => w.kind === "WO" && !w.voided && !w.closed).flatMap((w) =>
    w.roles.filter((r) => r.personId && r.start && r.end && sameDay(new Date(r.start), day)).map((r) => ({ w, r }))), [s.workOrders, day]);

  const backlog = useMemo(() => s.workOrders.filter((w) => w.kind === "WO" && !w.voided && !w.closed && !w.onHold).flatMap((w) =>
    w.roles.filter((r) => !r.quoteOnly && ["Primary Tech", "Secondary Tech", "Team Leader"].includes(r.type) && r.status !== "Complete" && (!r.personId || !r.start || r.status === "Declined" || r.status === "Holding" || r.status === "Posted"))
      .map((r) => ({ w, r })))
    .sort((a, b) => ({ High: 0, Medium: 1, Low: 2 }[a.w.urgency] - { High: 0, Medium: 1, Low: 2 }[b.w.urgency])), [s.workOrders]);

  const [project, setProject] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const date = params.get("date");
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date))) setDay(new Date(date + "T00:00"));
    setProject(params.get("project") || "");
    const job=Number(params.get("job")),role=Number(params.get("role"))
    if(job>0){setSearch("#"+job);setCollapsed(false);setZone("")}
    if(job>0&&role>0&&!selfOnly) setKb({woId:job,roleId:role,pid:"",date:ymd(new Date()),time:"08:00",hours:2})
  }, [selfOnly]);
  const projectJobs = useMemo(() => project ? new Set(s.projects.find(p => p.id === Number(project))?.woIds ?? []) : null, [project, s.projects]);
  const [search, setSearch] = useState("");
  const projectsByJob = useMemo(() => {
    const index = new Map<number, string[]>();
    for (const project of s.projects) for (const id of project.woIds)
      index.set(id, [...(index.get(id) ?? []), project.name]);
    return index;
  }, [s.projects]);
  const query = search.trim().toLowerCase();
  const zoned = backlog.filter(({ w }) => {
    const building = L.building(w.buildingId);
    return (!projectJobs || projectJobs.has(w.id)) && (!zone || building?.zone === zone) && (!query || (/^#\d+$/.test(query) ? query==="#"+w.id :
      [w.id, building?.name, w.customerRequest, ...(projectsByJob.get(w.id) ?? [])].join(" ").toLowerCase().includes(query)));
  });
  const flash = (text: string, tone: "warn" | "ok" = "ok") => {
    setToast({ text, tone }); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(null), 3800);
  };

  const conflicts = useMemo(() => {
    const set = new Set<string>();
    for (const a of blocks) for (const b of blocks) {
      if (a === b || a.r.personId !== b.r.personId) continue;
      if (new Date(a.r.start!) < new Date(b.r.end!) && new Date(b.r.start!) < new Date(a.r.end!)) { set.add(`${a.w.id}:${a.r.id}`); set.add(`${b.w.id}:${b.r.id}`); }
    }
    return set;
  }, [blocks]);

  const canDropOn = (p: Person) => !readOnly && (!selfOnly || p.id === me.id);

  const minFromEvent = (e: React.DragEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    return Math.round((frac * SPAN * 60) / 30) * 30;
  };

  const drop = (p: Person, min: number, onDate: Date = day) => { if (drag) place(drag, p, min, onDate); };
  /** Shared by drag-and-drop and the keyboard "Schedule…" form. */
  const place = (drag: Drag, p: Person, min: number, onDate: Date) => {
    const w = L.wo(drag.woId); const r = w?.roles.find((x) => x.id === drag.roleId);
    if(!w||!r||w.voided||w.closed||w.onHold||r.quoteOnly||r.status==="Complete"){flash("This assignment is no longer open. Refresh the schedule.","warn");return;}
    if (!canDropOn(p)) { flash(selfOnly ? "Senior techs can schedule only themselves" : "Read-only for this persona", "warn"); return; }
    if (r.skillRequired && missingSkills(r, p).length) { flash(`${p.name} lacks required skill: ${missingSkills(r, p).join(", ")}`, "warn"); return; }
    const start = new Date(onDate); start.setHours(START_H, 0, 0, 0); start.setMinutes(start.getMinutes() + Math.min(min, SPAN * 60 - 30));
    const end = new Date(start.getTime() + drag.durMin * 60000);
    // M-221: a partial day off blocks only its hours; the rest of the day can be booked.
    const sMin = start.getHours() * 60 + start.getMinutes(); const eMin = sameDay(start, end) ? end.getHours() * 60 + end.getMinutes() : 1440;
    // M-203: a company stat holiday doesn't block an on-call tech; the dispatcher confirms the call-out. Personal time off still blocks.
    const stat = offDuring(s.timeOff.filter((t) => t.personId === 0), p.id, ymd(onDate), sMin, eMin);
    const off = offDuring(s.timeOff.filter((t) => t.personId !== 0), p.id, ymd(onDate), sMin, eMin);
    if (stat && !off) {
      if (!window.confirm(`${stat.note ?? "Stat holiday"}: schedule ${p.name} as a stat-day call-out?`)) return;
    } else if (off) { flash(`${p.name} is off ${onDate.toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" })}${offPartial(off, ymd(onDate)) ? ` ${offHours(off, ymd(onDate))}` : ""}: ${off.kind}${off.note ? ` (${off.note})` : ""}`, "warn"); return; }
    // M-205: GPP refuses an overlapping booking; Plenum asks, since a short call-out can sit inside a long job.
    const clash = s.workOrders.filter((x) => x.kind === "WO" && !x.voided && !x.closed).flatMap((x) => x.roles.filter((y) => y.personId === p.id && y.start && y.end && !(x.id === w.id && y.id === r.id)).map((y) => ({ x, y })))
      .find(({ y }) => new Date(y.start!) < end && start < new Date(y.end!));
    const hm = (iso: string) => new Date(iso).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false });
    if (clash && !window.confirm(`${p.name} is already booked on #${clash.x.id} ${hm(clash.y.start!)}–${hm(clash.y.end!)}. Double-book anyway?`)) return;
    s.scheduleRole(w.id, r.id, p.id, start.toISOString(), end.toISOString());
    const skillNote = r.skill && !p.skills?.includes(r.skill) ? ` · note: preferred skill ${r.skill}` : "";
    flash(`#${w.id} → ${p.name}, ${ymd(start)} ${start.toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false })}${skillNote}`, skillNote ? "warn" : "ok");
    return true;
  };

  const pct = (iso: string) => {
    const d = new Date(iso); const m = (d.getHours() - START_H) * 60 + d.getMinutes();
    return Math.min(Math.max(m / (SPAN * 60), 0), 1) * 100;
  };
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const ticker = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(ticker);
  }, []);
  const nowMin = (now.getHours() - START_H) * 60 + now.getMinutes();
  const nowPct = sameDay(now, day) && nowMin >= 0 && nowMin <= SPAN * 60 ? (nowMin / (SPAN * 60)) * 100 : null;

  const shift = (n: number) => setDay((d) => { const x = new Date(d); if (view === "month") x.setMonth(x.getMonth() + n); else x.setDate(x.getDate() + n * (view === "week" || view === "7days" ? 7 : view === "list" ? 14 : 1)); return x; });
  /** Resize: drag a block's right edge; snaps to 30 minutes, minimum 30. */
  const onResizeMove = (e: React.PointerEvent) => {
    if (!resize) return;
    const frac = Math.min(Math.max((e.clientX - resize.laneLeft) / resize.laneW, 0), 1);
    const d0 = new Date(resize.startMs); d0.setHours(START_H, 0, 0, 0);
    const endMs = d0.getTime() + Math.round((frac * SPAN * 60) / 30) * 30 * 60000;
    setResize({ ...resize, endMs: Math.max(resize.startMs + 30 * 60000, endMs) });
  };
  const onResizeEnd = () => {
    if (!resize) return;
    s.scheduleRole(resize.woId, resize.roleId, resize.pid, new Date(resize.startMs).toISOString(), new Date(resize.endMs).toISOString());
    flash(`#${resize.woId} now ${((resize.endMs - resize.startMs) / 36e5).toFixed(1)} h`);
    setResize(null);
  };
  const weekStart = (() => { const d = new Date(day); if (view !== "7days") d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; })();
  const weekDays = Array.from({ length: 7 }, (_, i) => { const d = new Date(weekStart); d.setDate(d.getDate() + i); return d; });
  const holiday = offOn(s.timeOff.filter((t) => t.personId === 0), 0, ymd(day));
  /** Week-view drop: keep the dragged role's time of day (or 08:00), on the target date. */
  const dropOnDay = (p: Person, d: Date) => {
    if (!drag) return;
    const r = L.wo(drag.woId)?.roles.find((x) => x.id === drag.roleId);
    const t = r?.start ? new Date(r.start) : null;
    const min = t ? (t.getHours() - START_H) * 60 + t.getMinutes() : (8 - START_H) * 60;
    drop(p, Math.max(0, min), d);
  };

  const card = (w: WorkOrder, r: Role) => {
    const b = L.building(w.buildingId);
    const dur = r.start && r.end ? (new Date(r.end).getTime() - new Date(r.start).getTime()) / 60000 : 120;
    return (
      <div key={r.id} draggable={!readOnly && (kb?.roleId !== r.id || kb.woId !== w.id)}
        onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDrag({ woId: w.id, roleId: r.id, durMin: dur }); }}
        onDragEnd={() => { setDrag(null); setHover(null); }}
        className={clsx("card !shadow-none p-2.5 flex gap-2 bg-raised", !readOnly && "cursor-grab active:cursor-grabbing hover:border-line-strong")}>
        {!readOnly && <GripVertical size={14} className="text-ink-3 mt-0.5 shrink-0" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Link href={`/work-orders/view?id=${w.id}`} className="num font-semibold text-primary">#{w.id}</Link>
            <UrgencyTag u={w.urgency} />{checkPriority(w)&&<strong className="text-xs" style={{color:"var(--danger)"}}> Check priority</strong>}
            <span className="ml-auto"><RoleStatusBadge s={r.status} size="sm" /></span>
          </div>
          {projectsByJob.has(w.id) && <div className="text-xs text-primary truncate">{projectsByJob.get(w.id)?.join(", ")}</div>}
          <div className="font-medium truncate mt-0.5">{b?.name}{b?.zone && <span className="ml-1.5 text-[11px] font-normal px-1 rounded bg-sunken text-ink-3">{b.zone}</span>}</div>
          <div className="text-[12.5px] text-ink-2 line-clamp-2">{w.customerRequest}</div>
          <AccountIssueBanner c={L.contract(w.contractId)} compact />
          <div className="text-[11.5px] text-ink-3 mt-1">{r.type}{roleSkills(r).length ? ` · ${roleSkills(r).join(", ")}${r.skillRequired ? " (req.)" : ""}` : ""}{r.status === "Declined" && r.personId ? ` · declined by ${L.person(r.personId)?.initials}` : ""}</div>
          {!readOnly && (kb?.roleId !== r.id || kb.woId !== w.id) && <button className="btn btn-sm mt-1.5" onClick={() => setKb({ woId:w.id, roleId: r.id, pid: selfOnly ? String(me.id) : "", date: ymd(day), time: "08:00", hours: Math.max(0.5, dur / 60) })}>Schedule…</button>}
          {!readOnly && kb?.roleId === r.id && kb.woId===w.id && (
            <form className="mt-2 grid grid-cols-2 gap-1.5 text-[12.5px]" aria-label={`Schedule #${w.id} ${r.type}`} onSubmit={(e) => {
              e.preventDefault(); const p = techs.find((x) => String(x.id) === kb.pid); if (!p) return;
              const [hh, mm] = kb.time.split(":").map(Number); const min = (hh - START_H) * 60 + mm;
              if (min < 0 || min > SPAN * 60 - 30) { flash(`Pick a start between ${START_H}:00 and ${END_H - 1}:30`, "warn"); return; }
              if(place({ woId: w.id, roleId: r.id, durMin: Math.round(kb.hours * 60) }, p, min, new Date(kb.date + "T00:00"))) setKb(null);
            }}>
              {!selfOnly&&<MatchTech role={r} staff={techs} date={kb.date} hours={kb.hours} pick={(pid,date,time)=>setKb({...kb,pid,date,time})}/>}
              <label className="col-span-2"><span className="label">Technician</span><select className="field !h-8" value={kb.pid} disabled={selfOnly} onChange={(e) => setKb({...kb,pid:e.target.value})} required><option value="">Choose…</option>{techs.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
              <label><span className="label">Date</span><input type="date" className="field !h-8" value={kb.date} onChange={(e) => setKb({ ...kb, date: e.target.value })} required /></label>
              <label><span className="label">Start</span><input type="time" step={1800} className="field !h-8" value={kb.time} onChange={(e) => setKb({ ...kb, time: e.target.value })} required /></label>
              <label><span className="label">Hours</span><input type="number" min={0.5} max={12} step={0.5} className="field !h-8 num" value={kb.hours} onChange={(e) => setKb({ ...kb, hours: Number(e.target.value) || 0.5 })} /></label>
              <div className="flex items-end gap-1"><button className="btn btn-primary btn-sm">Schedule</button><button type="button" className="btn btn-sm" onClick={() => setKb(null)}>Cancel</button></div>
            </form>)}
        </div>
      </div>
    );
  };

  const title = view === "month" ? day.toLocaleDateString("en-CA", { month: "long", year: "numeric" })
    : view === "day" ? `${day.toLocaleDateString("en-CA", { weekday: "short" })} ${ymd(day)}`
    : `${ymd(view === "list" ? day : weekStart)} – ${ymd((() => { const d = new Date(view === "list" ? day : weekStart); d.setDate(d.getDate() + (view === "list" ? 13 : 6)); return d; })())}`;
  /** GPP Schedule toolbar: today ‹ › Refresh · date title · day | 7 days | week | month | list · Colour By. */
  const ClassicBar = () => (
    <div className="classic-schedule-bar mb-3">
      <div className="flex items-center gap-3 mb-2 flex-wrap"><h1 className="text-[22px] font-semibold">Schedule</h1>
        <span className="text-ink-3 text-[13px]">{selfOnly ? (me.canSelfSchedule ? "Self-scheduling: drag a job onto your own row." : "Your account can't self-schedule.") : readOnly ? "Read-only view." : "Drag unassigned jobs onto a resource row."}</span>
        <LayoutSwitch layout="classic" setLayout={setLayout} className="ml-auto" /></div>
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button className="btn" onClick={() => { const d = new Date(); d.setHours(0, 0, 0, 0); setDay(d); }}>today</button>
          <span className="inline-flex"><button className="btn !px-2 !rounded-r-none" onClick={() => shift(-1)} aria-label="Previous"><ChevronLeft size={16} /></button><button className="btn !px-2 !rounded-l-none -ml-px" onClick={() => shift(1)} aria-label="Next"><ChevronRight size={16} /></button></span>
          <button className="btn" onClick={() => window.location.reload()}><RefreshCw size={14} />Refresh</button>
          <Link href="/map" className="btn"><MapIcon size={15} />Map</Link>
          {can("timeoff.approve") && <button className={clsx("btn", showOff && "!bg-primary-soft")} aria-expanded={showOff} onClick={() => setShowOff(!showOff)}><Palmtree size={15} />Time off{pendingOff > 0 ? ` (${pendingOff})` : ""}</button>}
        </div>
        <h2 className="text-[20px] font-semibold text-center num" aria-live="polite">{title}</h2>
        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          <div className="inline-flex rounded-md border border-line-strong overflow-hidden" role="group" aria-label="Schedule view">
            {([["day", "day"], ["7days", "7 days"], ["week", "week"], ["month", "month"], ["list", "list"]] as const).map(([v, t]) => <button key={v} aria-pressed={view === v} className={clsx("px-3 h-8 text-[13px] border-r border-line last:border-0", view === v ? "bg-ink text-surface font-medium" : "bg-raised text-ink-2")} onClick={() => setView(v)}>{t}</button>)}
          </div>
          <label className="inline-flex items-center gap-1.5 text-[13px]">Colour By
            <select className="field !w-auto !h-8 !py-0 !text-[13px]" value={colorMode} onChange={(e) => { const v = e.target.value as ColorMode; setColorMode(v); try { localStorage.setItem("plenum-dispatch-color", v); } catch {} }}>
              {COLOR_OPTIONS.filter(([v]) => v !== "unit" || units.length > 0).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
          <button className={clsx("btn btn-sm", compact && "!bg-primary-soft")} aria-pressed={compact} onClick={() => setCompact(!compact)}>Compact</button>
        </div>
      </div>
    </div>);

  return (
    <div ref={page} className={fullscreen ? "bg-surface overflow-auto p-3" : undefined}>
      {classic ? ClassicBar() : <PageHeader title="Dispatch"
        sub={selfOnly ? (me.canSelfSchedule ? "Self-scheduling: drag a job onto your own row." : "Your account can't self-schedule.") : readOnly ? "Read-only view for this persona." : "Drag jobs from the backlog onto a technician's row. Drag blocks to move them."}
        actions={<div className="flex flex-wrap items-center gap-1">
          <button className="btn !px-2" onClick={() => shift(-1)} aria-label="Previous day"><ChevronLeft size={16} /></button>
          <button className="btn" onClick={() => { const d = new Date(); d.setHours(0, 0, 0, 0); setDay(d); }}>Today</button>
          <button className="btn !px-2" onClick={() => shift(1)} aria-label="Next day"><ChevronRight size={16} /></button>
          <span className="ml-2 font-semibold min-w-44 text-right">{view === "month" ? day.toLocaleDateString("en-CA", { month: "long", year: "numeric" }) : view === "list" ? `${day.toLocaleDateString("en-CA", { month: "short", day: "numeric" })} + 14 days` : view === "week" ? `Week of ${weekStart.toLocaleDateString("en-CA", { month: "short", day: "numeric" })}` : day.toLocaleDateString("en-CA", { weekday: "short", month: "short", day: "numeric" })}</span>
          <div className="ml-3 inline-flex rounded-md border border-line-strong overflow-hidden">
            {(["day", "week", "month", "list"] as const).map((v) => <button key={v} className={clsx("px-3 h-8 text-[13px] font-medium capitalize", view === v ? "bg-primary-soft text-primary" : "bg-raised text-ink-2")} onClick={() => setView(v)}>{v}</button>)}
          </div>
          <select className="field !w-auto ml-2 !h-8 !py-0 !text-[13px]" aria-label="Colour blocks by" value={colorMode} onChange={(e) => { const v = e.target.value as ColorMode; setColorMode(v); try { localStorage.setItem("plenum-dispatch-color", v); } catch {} }}>
            {COLOR_OPTIONS.filter(([v]) => v !== "unit" || units.length > 0).map(([v, t]) => <option key={v} value={v}>Colour: {t.toLowerCase()}</option>)}</select>
          <button className={clsx("btn ml-2", compact && "!bg-primary-soft")} aria-pressed={compact} title="Shorter rows, one line per visit" onClick={() => setCompact(!compact)}>Compact</button>
          <Link href="/map" className="btn ml-2"><MapIcon size={15} />Map</Link><LayoutSwitch layout="modern" setLayout={setLayout} className="ml-2" />
          {can("timeoff.approve") && <button className={clsx("btn ml-2", showOff && "!bg-primary-soft")} aria-expanded={showOff} onClick={() => setShowOff(!showOff)}><Palmtree size={15} />Time off{pendingOff > 0 && <span className="num text-[11.5px] rounded-full px-1.5" style={{ background: "var(--warn-bg)", color: "var(--warn)" }}>{pendingOff} to approve</span>}</button>}
        </div>} />}
      {holiday && view === "day" && <div className="card px-4 py-2 mb-3 text-[13.5px]" style={{ background: "var(--s-posted-bg)", color: "var(--s-posted)" }}>Stat holiday: {holiday.note ?? "company closed"}. Scheduling asks to confirm a stat-day call-out.</div>}
      {showOff && <TimeOffPanel />}
      {timeline && <div className="mb-2 flex flex-wrap gap-2 items-center">
        <div className="mr-auto"><ColorLegend mode={colorMode} units={units} keys={colorKeys} /></div>
        <button className="btn btn-sm" aria-expanded={!collapsed} onClick={() => setCollapsed(!collapsed)}>{collapsed ? "Show backlog" : "Hide backlog"}</button>
        {view === "day" && <select className="field !h-8 !w-auto !py-0" aria-label="Timeline zoom" value={zoom} onChange={e=>setZoom(Number(e.target.value))}>
          <option value={1350}>Zoom 70%</option><option value={1900}>Zoom 100%</option><option value={2760}>Zoom 150%</option>
        </select>}
        {typeof document !== "undefined" && document.fullscreenEnabled && <button className="btn btn-sm" onClick={async () => {
          try { if (fullscreen) await document.exitFullscreen(); else await page.current?.requestFullscreen(); }
          catch { flash("Full screen is unavailable in this browser.", "warn"); }
        }}>{fullscreen ? "Exit full screen" : "Full screen"}</button>}
      </div>}

      <div ref={workspace} className={clsx("grid grid-cols-1 gap-4 items-start", !(timeline && collapsed) && "xl:grid-cols-[320px_minmax(0,1fr)]", timeline && "xl:h-[var(--board-height,70dvh)] xl:grid-rows-[minmax(0,1fr)]")}>
        <aside className={clsx("card overflow-hidden", timeline ? collapsed ? "hidden" : "flex flex-col xl:h-full" : "xl:sticky xl:top-20")}>
          <div className="px-3 shrink-0 h-11 flex items-center justify-between border-b border-line">
            <span className="font-semibold">{classic ? "Unassigned" : "Backlog"}</span>
            {(s.settings.zones ?? []).length > 0 && <select className="field !w-auto !h-7 !py-0 !text-[12.5px] ml-auto mr-2" aria-label="Backlog zone" value={zone} onChange={(e) => setZone(e.target.value)}><option value="">All zones</option>{(s.settings.zones ?? []).map((z) => <option key={z}>{z}</option>)}</select>}
            <span className="num text-[12px] text-ink-3">{zoned.length} {zoned.length===1?"role":"roles"}</span>
          </div>
          {s.projects.length > 0 && <div className="px-2 pb-2"><select className="field" aria-label="Backlog project" value={project} onChange={e=>setProject(e.target.value)}>
            <option value="">All projects and service</option>{s.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
          </select></div>}
          {/^#\d+$/.test(query)&&<div className="flex items-center justify-between px-2 pb-2"><Link className="text-primary" href={"/work-orders/view?id="+Number(query.slice(1))}>Open job {query}</Link><button className="btn btn-sm" onClick={()=>{setSearch("");setKb(null)}}>All jobs</button></div>}
          <div className="px-2 pb-2"><input className="field" type="search" aria-label="Search backlog" placeholder="Job, site, project or request" value={search} onChange={e => setSearch(e.target.value)} /></div>
          <div className={clsx("p-2 space-y-2 overflow-auto bg-sunken/40", timeline ? "max-h-[30dvh] xl:max-h-none" : "max-h-[70vh]")}>
            {zoned.length === 0 ? <p className="p-3 text-ink-3">Nothing waiting{zone ? ` in ${zone}` : ""}.</p> : zoned.map(({ w, r }) => card(w, r))}
          </div>
        </aside>

        {view === "month" ? <MonthView day={day} onPick={(d) => { setDay(d); setView("day"); }} /> : view === "list" ? <ListView from={day} /> : (
        <div className="flex flex-col min-w-0 h-[70dvh] xl:h-full" onDragOverCapture={e => {
          if (!drag) return;
          const board = e.currentTarget.querySelector<HTMLElement>("section[data-timeline]");
          if (!board) return;
          const rect = board.getBoundingClientRect();
          const edge = rect.left + (board.querySelector(".sticky.left-0")?.clientWidth ?? 0);
          if (e.clientX > rect.right - 48) board.scrollLeft += 28;
          else if (e.clientX < edge + 36) board.scrollLeft -= 28;
          if (e.clientY > rect.bottom - 44) board.scrollTop += 24;
          else if (e.clientY < rect.top + 64) board.scrollTop -= 24;
        }}>
        {view === "week" || view === "7days" ? (
          <section data-timeline className="card flex-1 min-h-0 overflow-auto" aria-label="Weekly schedule" tabIndex={0}>
            <table className="w-full min-w-[900px] border-collapse">
              <thead className="sticky top-0 z-10 bg-surface"><tr><th className="sticky left-0 z-10 bg-surface w-52 text-left label px-3 h-10 border-b border-line">{classic ? "Resource" : "Technician"}</th>
                {weekDays.map((d) => { const hol = offOn(s.timeOff.filter((t) => t.personId === 0), 0, ymd(d)); return (
                  <th key={d.toISOString()} className="text-left px-2 border-b border-l border-line text-[12px] font-semibold" style={sameDay(d, new Date()) ? { color: "var(--primary)" } : undefined}>
                    <button className="hover:underline" onClick={() => { setDay(d); setView("day"); }}>{d.toLocaleDateString("en-CA", { weekday: "short", day: "numeric" })}</button>
                    {hol && <div className="font-normal text-[11px]" style={{ color: "var(--s-posted)" }}>{hol.note ?? "Holiday"}</div>}
                  </th>); })}
              </tr></thead>
              <tbody>{techs.map((p) => {
                const allowed = canDropOn(p);
                return (
                  <tr key={p.id}>
                    <td className="sticky left-0 z-[2] bg-surface px-3 py-2 border-b border-line"><span className="inline-flex items-center gap-2"><Avatar initials={p.initials} size={24} /><span className="font-medium">{p.name}</span></span>
                      {(() => { const h = bal.load.get(p.id) ?? 0; const f = h / bal.capacity; return <div className="mt-1" title={`${h.toFixed(1)} of ${bal.capacity} h this week`}><div className="h-1.5 rounded-full bg-sunken overflow-hidden"><div className="h-full rounded-full" style={{ width: `${Math.min(100, f * 100)}%`, background: f > 1 ? "var(--danger)" : f > 0.9 ? "var(--warn)" : f < 0.5 ? "var(--s-posted)" : "var(--primary)" }} /></div><div className="text-[11px] text-ink-3 num">{h.toFixed(0)} / {bal.capacity} h{f < 0.5 ? " · has room" : f > 1 ? " · overbooked" : ""}</div></div>; })()}</td>
                    {weekDays.map((d) => {
                      const off = offOn(s.timeOff, p.id, ymd(d));
                      const items = s.workOrders.filter((w) => w.kind === "WO" && !w.voided && !w.closed).flatMap((w) => w.roles.filter((r) => r.personId === p.id && r.start && sameDay(new Date(r.start), d)).map((r) => ({ w, r })))
                        .sort((a, b) => a.r.start!.localeCompare(b.r.start!));
                      const hrs = items.reduce((a, { r }) => a + (r.end ? (new Date(r.end).getTime() - new Date(r.start!).getTime()) / 36e5 : 0), 0);
                      return (
                        <td key={d.toISOString()} className={clsx("align-top p-1.5 border-b border-l border-line h-20", drag && allowed && (!off || offPartial(off, ymd(d))) && "bg-primary-soft/40")}
                          style={off && !offPartial(off, ymd(d)) ? { background: "repeating-linear-gradient(135deg, var(--sunken) 0 6px, transparent 6px 12px)" } : undefined}
                          onDragOver={(e) => { if (drag) e.preventDefault(); }}
                          onDrop={(e) => { e.preventDefault(); dropOnDay(p, d); setDrag(null); }}>
                          {off && <div className="text-[11px] font-medium mb-1 flex items-center gap-1" style={{ color: items.length ? "var(--danger)" : "var(--text-2)" }}>{items.length > 0 && <AlertTriangle size={11} />}{off.kind}{offPartial(off, ymd(d)) ? ` ${offHours(off, ymd(d))}` : ""}{items.length > 0 ? " · booked while off" : ""}</div>}
                          {items.map(({ w, r }) => {
                            const st = blockTone(colorMode, w, r.status, L.contract(w.contractId), units, keysFor(w, r.personId));
                            return (
                              <Link key={r.id} href={`/work-orders/view?id=${w.id}`} draggable={!readOnly && (!selfOnly || p.id === me.id)}
                                onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDrag({ woId: w.id, roleId: r.id, durMin: r.end ? (new Date(r.end).getTime() - new Date(r.start!).getTime()) / 60000 : 120 }); }}
                                onDragEnd={() => setDrag(null)}
                                title={`${L.building(w.buildingId)?.name} — ${w.customerRequest}`}
                                className="block rounded px-1.5 py-0.5 mb-1 text-[11.5px] border-l-[3px] truncate"
                                style={{ background: `var(--s-${st}-bg)`, borderColor: `var(--s-${st})` }}>
                                <span className="num">{new Date(r.start!).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false })}</span> {checkPriority(w)&&"⚠ Emergency · "}#{w.id}
                              </Link>);
                          })}
                          {hrs > 0 && <div className="text-[10.5px] text-ink-3 num">{hrs.toFixed(1)} h</div>}
                        </td>);
                    })}
                  </tr>);
              })}</tbody>
            </table>
          </section>
        ) : (
        <section key="day" data-timeline className="card flex-1 min-h-0 overflow-auto" aria-label="Schedule board, 24 hours" tabIndex={0}
          ref={(el) => { if (el && !el.dataset.scrolled) { el.scrollLeft = ((el.scrollWidth - (el.querySelector(".sticky.left-0")?.clientWidth ?? 182)) * (DEFAULT_H - START_H)) / SPAN; el.dataset.scrolled = "1"; } }}>
          <div style={{ minWidth: zoom }}>
            <div className="flex border-b border-line sticky top-0 bg-surface z-[25]">
              <div className="w-52 shrink-0 px-3 h-10 flex items-center label sticky left-0 z-20 bg-surface">{classic ? "Resource" : "Technician"}</div>
              <div className="flex-1 relative h-10">
                {Array.from({ length: SPAN }).map((_, i) => (
                  <span key={i} className="absolute top-0 h-full border-l border-line pl-1.5 pt-2.5 text-[11.5px] text-ink-3 num" style={{ left: `${(i / SPAN) * 100}%` }}>
                    {String(START_H + i).padStart(2, "0")}:00
                  </span>
                ))}
              </div>
            </div>
            {groups.map(([g, list], gi) => (
              <div key={g}>
                {classic
                  ? <button className="w-full px-3 h-7 flex items-center gap-1.5 text-[12.5px] font-semibold bg-sunken border-b border-line text-left" aria-expanded={!folded.includes(g)} onClick={() => setFolded(folded.includes(g) ? folded.filter((x) => x !== g) : [...folded, g])}>
                      {folded.includes(g) ? <ChevronRight size={13} /> : <ChevronDown size={13} />}{gi + 1}) {g} <span className="num font-normal text-ink-3">({list.length})</span></button>
                  : <div className="px-3 h-7 flex items-center text-[11.5px] font-semibold uppercase tracking-wide text-ink-3 bg-sunken/60 border-b border-line">{g}</div>}
                {!(classic && folded.includes(g)) && list.map((p) => {
                  const mine = blocks.filter((b) => b.r.personId === p.id);
                  const reserved=s.projects.filter(x=>x.status!=="Done"&&x.status!=="Cancelled").flatMap(x=>(x.allocations||[]).filter(a=>a.resource==="staff:"+p.id&&a.start<=ymd(day)&&a.end>=ymd(day)).map(a=>({hours:a.hours,name:x.name})));
                  const held=reserved.reduce((sum,a)=>sum+a.hours,0);
                  const hours = mine.reduce((a, b) => a + (new Date(b.r.end!).getTime() - new Date(b.r.start!).getTime()) / 36e5, 0);
                  const allowed = canDropOn(p);
                  const off = offOn(s.timeOff, p.id, ymd(day));
                  return (
                    <div key={p.id} className="flex border-b border-line last:border-0" style={{ height: rowH }}>
                      <div className="w-52 shrink-0 px-3 flex items-center gap-2 border-r border-line sticky left-0 z-20 bg-surface">
                        <Avatar initials={p.initials} size={26} />
                        <div className="min-w-0">
                          <div className="font-medium truncate flex items-center gap-1">{p.name}{!allowed && drag && <Lock size={11} className="text-ink-3" />}</div>
                          <div className="text-[11.5px] text-ink-3 num">{hours.toFixed(1)}h booked{held>0&&<span className="text-primary" title={reserved.map(x=>x.name).join(", ")}> +{held}h held</span>}{p.canSelfSchedule ? " · self" : ""}</div>
                        </div>
                      </div>
                      <div data-lane={p.name}
                        className={clsx("flex-1 relative", drag && allowed && "bg-primary-soft/40", drag && !allowed && "bg-sunken/70")}
                        onDragOver={(e) => { if (!drag) return; e.preventDefault(); setHover({ pid: p.id, min: minFromEvent(e) }); }}
                        onDragLeave={() => setHover(null)}
                        onDrop={(e) => { e.preventDefault(); drop(p, minFromEvent(e)); setDrag(null); setHover(null); }}
                        onPointerMove={onResizeMove} onPointerUp={onResizeEnd}
                      >
                        {Array.from({ length: SPAN }).map((_, i) => (
                          <span key={i} className="absolute inset-y-0 border-l border-line/70" style={{ left: `${(i / SPAN) * 100}%` }} />
                        ))}
                        {off && (() => { const ow = offWindow(off, ymd(day)) ?? [0, 1440]; const l = Math.max(0, (ow[0] - START_H * 60) / (SPAN * 60)) * 100; const r = Math.min(1, (ow[1] - START_H * 60) / (SPAN * 60)) * 100;
                          return <span className="absolute inset-y-0 z-0 flex items-end pb-0.5 pl-3 text-[11px] font-medium text-ink-2" style={{ left: `${l}%`, width: `${r - l}%`, background: "repeating-linear-gradient(135deg, var(--sunken) 0 6px, transparent 6px 12px)" }}>Off · {off.kind}{offPartial(off, ymd(day)) ? ` ${offHours(off, ymd(day))}` : ""}{off.note ? ` · ${off.note}` : ""}</span>; })()}
                        {nowPct != null && <span className="absolute inset-y-0 w-0.5 z-[2]" style={{ left: `${nowPct}%`, background: "var(--danger)" }} />}
                        {hover && hover.pid === p.id && drag && (
                          <span className="absolute top-1.5 bottom-1.5 rounded-md border-2 border-dashed z-[3]"
                            style={{ left: `${(hover.min / (SPAN * 60)) * 100}%`, width: `${(drag.durMin / (SPAN * 60)) * 100}%`, borderColor: allowed ? "var(--primary)" : "var(--danger)" }} />
                        )}
                        {mine.map(({ w, r }) => {
                          const st = blockTone(colorMode, w, r.status, L.contract(w.contractId), units, keysFor(w, r.personId));
                          const live = resize && resize.roleId === r.id ? new Date(resize.endMs).toISOString() : r.end!;
                          const l = pct(r.start!), wd = pct(live) - l;
                          const b = L.building(w.buildingId);
                          const conflict = conflicts.has(`${w.id}:${r.id}`);
                          return (
                            <Link key={r.id} href={`/work-orders/view?id=${w.id}`} draggable={!readOnly && (!selfOnly || p.id === me.id)}
                              onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDrag({ woId: w.id, roleId: r.id, durMin: (new Date(r.end!).getTime() - new Date(r.start!).getTime()) / 60000 }); }}
                              onDragEnd={() => { setDrag(null); setHover(null); }}
                              title={`#${w.id} ${b?.name} — ${w.customerRequest}`}
                              className={clsx("absolute rounded-md px-2 overflow-hidden", compact ? "top-1 bottom-1 py-0.5" : "top-1.5 bottom-1.5 py-1", " z-[1] border-l-[3px] hover:brightness-[.97]", conflict && "ring-2 ring-[var(--danger)]")}
                              style={{ left: `${l}%`, width: `${Math.max(wd, 2)}%`, background: `var(--s-${st}-bg)`, borderColor: `var(--s-${st})` }}>
                              {classic ? <div className="text-[12px] font-semibold truncate flex items-center gap-1" style={{ color: `var(--s-${st})` }}>
                                {checkPriority(w)&&<strong>⚠ Emergency · </strong>}{conflict && <AlertTriangle size={11} />}{w.id} {w.name} - {b?.address} - {w.customerRequest}
                              </div> : <div className="text-[12px] font-semibold truncate flex items-center gap-1" style={{ color: `var(--s-${st})` }}>
                                {checkPriority(w)&&<strong>⚠ Emergency · </strong>}{conflict && <AlertTriangle size={11} />}#{w.id} · {compact ? b?.name : r.status}
                              </div>}
                              {!compact && <div className="text-[12px] truncate text-ink flex items-center gap-1">{r.confirmedAt && <CheckCircle2 size={11} style={{ color: "var(--ok)" }} />}{customerVisit(r)?.kind === "change" && <span className="font-semibold" style={{ color: "var(--danger)" }} title="Customer asked for another time">↻</span>}{b?.name}</div>}
                              {!readOnly && (!selfOnly || p.id === me.id) && (
                                <span title="Drag to change duration" className="absolute right-0 inset-y-0 w-2 cursor-ew-resize hover:bg-[var(--primary)]/30"
                                  onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
                                  onPointerDown={(e) => {
                                    e.preventDefault(); e.stopPropagation();
                                    const lane = (e.currentTarget.parentElement!.parentElement as HTMLElement).getBoundingClientRect();
                                    (e.currentTarget.parentElement!.parentElement as HTMLElement).setPointerCapture(e.pointerId);
                                    setResize({ woId: w.id, roleId: r.id, pid: p.id, startMs: new Date(r.start!).getTime(), endMs: new Date(r.end!).getTime(), laneLeft: lane.left, laneW: lane.width });
                                  }} />
                              )}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
        )}
        <input ref={slider} type="range" min="0" defaultValue="0" aria-label="Scroll schedule horizontally"
          className="h-7 w-full shrink-0 cursor-ew-resize accent-primary"
          onInput={(e) => {
            const board = workspace.current?.querySelector<HTMLElement>("section[data-timeline]");
            if (board) board.scrollLeft = e.currentTarget.valueAsNumber;
          }} />
        </div>
        )}
      </div>

      <p className="mt-3 text-[12.5px] text-ink-3 inline-flex items-center gap-1.5"><Info size={13} />
        Dispatch schedules most work orders; senior techs with self-scheduling rights can book only themselves. Required skills block the drop; preferred skills only warn.</p>

      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 card shadow-pop px-4 py-2.5 flex items-center gap-2"
          style={toast.tone === "warn" ? { background: "var(--warn-bg)", borderColor: "var(--warn-border)", color: "var(--warn)" } : undefined}>
          {toast.tone === "warn" && <AlertTriangle size={15} />} <span className="font-medium">{toast.text}</span>
        </div>
      )}
    </div>
  );
}

function scheduled(workOrders: WorkOrder[]) {
  return workOrders.filter((w) => w.kind === "WO" && !w.voided && !w.closed).flatMap((w) => w.roles.filter((r) => r.personId && r.start).map((r) => ({ w, r })));
}

function MonthView({ day, onPick }: { day: Date; onPick: (d: Date) => void }) {
  const s = useStore(); const L = useLookups();
  const first = new Date(day.getFullYear(), day.getMonth(), 1);
  const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const all = scheduled(s.workOrders);
  const techCount = s.people.filter((p) => p.kind === "staff" && p.group !== "Office").length;
  return (
    <section className="card overflow-x-auto">
      <div className="grid grid-cols-7 min-w-[760px]">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="label px-2 py-2 border-b border-line">{d}</div>)}
        {cells.map((d) => {
          const k = ymd(d); const items = all.filter(({ r }) => ymd(new Date(r.start!)) === k);
          const hrs = items.reduce((a, { r }) => a + (r.end ? (new Date(r.end).getTime() - new Date(r.start!).getTime()) / 36e5 : 0), 0);
          const hol = offOn(s.timeOff.filter((t) => t.personId === 0), 0, k);
          const offCount = s.timeOff.filter((t) => timeOffBlocks(t) && t.personId !== 0 && t.start <= k && k <= t.end).length;
          const inMonth = d.getMonth() === day.getMonth();
          const load = Math.min(1, hrs / (Math.max(1, techCount - offCount) * 8));
          return (
            <button key={k} onClick={() => onPick(d)} className={clsx("text-left h-24 p-1.5 border-b border-l border-line hover:bg-primary-soft/40 align-top", !inMonth && "opacity-45")}
              style={hol ? { background: "repeating-linear-gradient(135deg, var(--sunken) 0 6px, transparent 6px 12px)" } : undefined}>
              <div className="flex items-center justify-between">
                <span className={clsx("num text-[12.5px] font-semibold", ymd(new Date()) === k && "text-primary")}>{d.getDate()}</span>
                {items.length > 0 && <span className="num text-[11px] text-ink-3">{items.length} · {hrs.toFixed(0)} h</span>}
              </div>
              {hol && <div className="text-[11px]" style={{ color: "var(--s-posted)" }}>{hol.note ?? "Holiday"}</div>}
              {offCount > 0 && <div className="text-[11px] text-ink-3">{offCount} off</div>}
              {items.length > 0 && <div className="mt-1 h-1.5 rounded-full bg-sunken overflow-hidden" title={`${Math.round(load * 100)}% of available tech hours`}>
                <div className="h-full rounded-full" style={{ width: `${load * 100}%`, background: load > 0.9 ? "var(--warn)" : "var(--primary)" }} /></div>}
              <div className="mt-1 space-y-0.5">{items.slice(0, 2).map(({ w, r }) => <div key={r.id} className="text-[11px] truncate text-ink-2"><span className="num">{new Date(r.start!).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false })}</span> {L.person(r.personId)?.initials} #{w.id}</div>)}
                {items.length > 2 && <div className="text-[11px] text-ink-3">+{items.length - 2} more</div>}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function ListView({ from }: { from: Date }) {
  const s = useStore(); const L = useLookups();
  const end = new Date(from); end.setDate(end.getDate() + 14);
  const items = scheduled(s.workOrders).filter(({ r }) => new Date(r.start!) >= from && new Date(r.start!) < end).sort((a, b) => a.r.start!.localeCompare(b.r.start!));
  const byDay = new Map<string, typeof items>();
  for (const it of items) { const k = ymd(new Date(it.r.start!)); byDay.set(k, [...(byDay.get(k) ?? []), it]); }
  return (
    <section className="card overflow-hidden">
      <div className="px-4 h-11 flex items-center justify-between border-b border-line">
        <span className="font-semibold">{items.length} visits</span>
        <button className="btn btn-sm" onClick={() => downloadCSV("schedule", ["Date", "Start", "End", "Technician", "Role", "WO", "Building", "Address", "Request", "Status", "Confirmed"],
          items.map(({ w, r }) => { const b = L.building(w.buildingId); return [ymd(new Date(r.start!)), new Date(r.start!).toTimeString().slice(0, 5), r.end ? new Date(r.end).toTimeString().slice(0, 5) : "", L.person(r.personId)?.name, r.type, w.id, b?.name, `${b?.address}, ${b?.city}`, w.customerRequest, r.status, r.confirmedAt ? "yes" : ""]; }))}>CSV</button>
      </div>
      {items.length === 0 ? <p className="p-4 text-ink-3">Nothing scheduled in these 14 days.</p> : [...byDay.entries()].map(([k, list]) => (
        <div key={k}>
          <div className="px-4 py-1.5 bg-sunken/60 border-b border-line text-[12px] font-semibold uppercase tracking-wide text-ink-3">{new Date(k + "T12:00").toLocaleDateString("en-CA", { weekday: "long", month: "short", day: "numeric" })}</div>
          {list.map(({ w, r }) => { const b = L.building(w.buildingId); const p = L.person(r.personId); return (
            <Link key={r.id} href={`/work-orders/view?id=${w.id}`} className="flex items-center gap-3 px-4 py-2 border-b border-line last:border-0 hover:bg-primary-soft/40">
              <span className="num text-ink-2 w-24 shrink-0">{new Date(r.start!).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false })}{r.end ? `–${new Date(r.end).toLocaleTimeString("en-CA", { hour: "2-digit", minute: "2-digit", hour12: false })}` : ""}</span>
              {p && <Avatar initials={p.initials} size={24} title={p.name} />}
              <span className="min-w-0 flex-1"><span className="font-medium">{b?.name}</span> <span className="text-ink-3">· #{w.id} · {r.type}</span><span className="block text-[12.5px] text-ink-2 truncate">{w.customerRequest}</span></span>
              {r.confirmedAt && <span title="Date confirmed" style={{ color: "var(--ok)" }}><CheckCircle2 size={14} /></span>}
              {(() => { const cv = customerVisit(r); return cv && <span className="text-[12px] font-medium" style={{ color: cv.kind === "confirmed" ? "var(--ok)" : "var(--danger)" }}>{cv.kind === "confirmed" ? "Customer ✓" : "Customer: move"}</span>; })()}
              <RoleStatusBadge s={r.status} size="sm" />
            </Link>); })}
        </div>
      ))}
    </section>
  );
}
