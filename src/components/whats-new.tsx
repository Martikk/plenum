"use client";
/** Header button: product updates since this person last looked (per device). */
import { useEffect, useRef, useState } from "react";
import { Sparkles, X } from "lucide-react";
import { CHANGELOG, type Audience } from "@/lib/changelog";
import { useStore } from "@/lib/store";
import { fmtDate } from "@/lib/logic";

const KEY = "plenum-changelog-seen";
const audienceOf = (persona: string): Audience => (persona === "tech" ? "tech" : persona === "manager" || persona === "ceo" ? "management" : "office");

export function WhatsNewButton() {
  const persona = useStore((s) => s.persona);
  const [seen, setSeen] = useState<string | null>("9999");
  const [isOpen, setOpen] = useState(false);   // content is rendered only while open (keeps it out of page search and the DOM)
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { try { setSeen(localStorage.getItem(KEY) ?? ""); } catch { setSeen(""); } }, []);
  const mine = CHANGELOG.filter((r) => !r.for || r.for.includes(audienceOf(persona)));
  const latest = mine[0]?.date ?? "";
  const unread = seen !== null && latest > seen ? mine.filter((r) => r.date > seen).length : 0;
  const open = () => { setOpen(true); ref.current?.showModal(); };
  const close = () => { setOpen(false); ref.current?.close(); try { localStorage.setItem(KEY, latest); } catch {} setSeen(latest); };
  return (
    <>
      <button className="btn btn-ghost !px-2 relative" onClick={open} aria-label={unread ? `What's new: ${unread} update${unread === 1 ? "" : "s"}` : "What's new"} title="What's new">
        <Sparkles size={17} />
        {unread > 0 && <span className="absolute top-1 right-1 w-2 h-2 rounded-full" style={{ background: "var(--primary)" }} aria-hidden />}
      </button>
      <dialog ref={ref} onClose={close} onClick={(e) => { if (e.target === ref.current) close(); }} aria-labelledby="whatsnew-h"
        className="card p-0 w-[min(560px,calc(100vw-32px))] max-h-[80vh] backdrop:bg-black/30 text-ink m-auto">
        <div className="flex items-center px-5 h-12 border-b border-line sticky top-0 bg-surface"><Sparkles size={16} className="mr-2" aria-hidden /><h2 id="whatsnew-h" className="font-semibold flex-1">What&apos;s new in Drevark</h2>
          <button className="btn btn-ghost btn-sm" onClick={close} aria-label="Close"><X size={14} /></button></div>
        <div className="px-5 py-3 space-y-5 overflow-y-auto">
          {isOpen && mine.map((r) => (
            <section key={r.date + r.title}>
              <div className="flex items-baseline gap-2">
                <h3 className="font-medium text-[14.5px]">{r.title}</h3>
                {seen !== null && r.date > seen && <span className="text-[11px] font-semibold uppercase tracking-wide px-1.5 rounded" style={{ background: "var(--primary-soft)", color: "var(--primary)" }}>New</span>}
              </div>
              <div className="text-[12px] text-ink-3 mb-1">{fmtDate(r.date + "T12:00:00")}</div>
              <ul className="list-disc pl-5 text-[13.5px] text-ink-2 space-y-1">{r.items.map((x) => <li key={x}>{x}</li>)}</ul>
            </section>
          ))}
        </div>
      </dialog>
    </>
  );
}
