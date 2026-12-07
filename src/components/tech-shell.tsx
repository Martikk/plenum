"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import clsx from "clsx";
import { BookOpen, CalendarRange, Clock, LifeBuoy, Map as MapIcon, MoreHorizontal, Smartphone, X } from "lucide-react";

/** Phone bottom bar for technicians (T-51): My jobs, Map, Time, More. */
export function TechBottomBar({ path }: { path: string }) {
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  const item = "flex-1 flex flex-col items-center justify-center gap-0.5 h-14 text-[11.5px] font-medium";
  const on = (href: string) => path.startsWith(href);
  return (
    <>
      <nav aria-label="Technician" className="md:hidden fixed bottom-0 inset-x-0 z-40 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <Link href="/my" aria-current={on("/my") ? "page" : undefined} className={clsx(item, on("/my") ? "text-primary" : "text-ink-2")}><Smartphone size={20} />My jobs</Link>
        <Link href="/map" aria-current={on("/map") ? "page" : undefined} className={clsx(item, on("/map") ? "text-primary" : "text-ink-2")}><MapIcon size={20} />Map</Link>
        <Link href="/my#my-hours" className={clsx(item, "text-ink-2")}><Clock size={20} />Time</Link>
        <button aria-expanded={more} aria-controls="tech-more" onClick={() => setMore(!more)} className={clsx(item, more ? "text-primary" : "text-ink-2")}><MoreHorizontal size={20} />More</button>
      </nav>
      {more && (
        <div id="tech-more" role="dialog" aria-label="More" className="md:hidden fixed inset-x-0 bottom-14 z-40 card rounded-b-none shadow-pop p-2 pb-3">
          <div className="flex items-center justify-between px-2 pb-1"><span className="font-semibold">More</span><button aria-label="Close" onClick={() => setMore(false)}><X size={16} /></button></div>
          {[["/dispatch", "Schedule", CalendarRange], ["/knowledge", "Knowledge base", BookOpen], ["/help", "Help", LifeBuoy]].map(([href, label, Icon]) => {
            const I = Icon as typeof BookOpen;
            return <Link key={href as string} href={href as string} className="flex items-center gap-3 px-3 h-11 rounded-md hover:bg-sunken"><I size={17} />{label as string}</Link>;
          })}
        </div>
      )}
    </>
  );
}
