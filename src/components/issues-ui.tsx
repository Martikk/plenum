"use client";
import Link from "next/link";
import { AlertTriangle, Plus } from "lucide-react";
import { useStore } from "@/lib/store";
import { fmtDate, ISSUE_OPEN, issueOrder } from "@/lib/logic";
import type { WorkOrder } from "@/lib/types";

/** Open issues at this work order's site (and those raised on it), with a quick "report issue". */
export function SiteIssues({ w }: { w: WorkOrder }) {
  const s = useStore();
  const list = s.issues.filter((i) => ISSUE_OPEN(i) && (i.buildingId === w.buildingId || i.woId === w.id)).sort(issueOrder);
  return (
    <section className="card p-3" aria-label="Open issues at this site">
      <div className="flex items-center gap-2 mb-1">
        <AlertTriangle size={14} className="text-ink-3" /><span className="font-semibold text-[14px] flex-1">Open issues at this site{list.length ? ` (${list.length})` : ""}</span>
        <Link href={`/issues?new=1&wo=${w.id}`} className="btn btn-sm"><Plus size={13} />Report issue</Link>
      </div>
      {list.length === 0 ? <p className="text-[13px] text-ink-3">None.</p> : (
        <ul className="text-[13px] space-y-1">{list.map((i) => (
          <li key={i.id} className="flex items-center gap-2">
            <span className="text-[11px] px-1 rounded font-medium" style={i.severity === "Safety" ? { background: "var(--danger)", color: "var(--primary-fg)" } : i.severity === "High" ? { background: "var(--danger-bg)", color: "var(--danger)" } : { background: "var(--sunken)" }}>{i.severity}</span>
            <Link href={`/issues?id=${i.id}`} className="text-primary flex-1 truncate">{i.title}</Link>
            <span className="text-ink-3 text-[12px]">{i.status} · {fmtDate(i.reportedAt)}</span>
          </li>))}</ul>)}
    </section>
  );
}
