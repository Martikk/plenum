"use client";
import { useEffect } from "react";

/** M-239: gives every cell of a `.tbl-stack` table a data-label with its column name, so on a phone (globals.css)
 *  the rows can show as stacked cards. Keeps up with re-renders (tab switches, new rows). */
export function StackLabels() {
  useEffect(() => {
    const label = () => {
      for (const t of Array.from(document.querySelectorAll<HTMLTableElement>("table.tbl-stack"))) {
        const head = t.tHead?.rows[t.tHead.rows.length - 1]; if (!head) continue;
        const names: string[] = [];
        for (const th of Array.from(head.cells)) for (let i = 0; i < th.colSpan; i++) names.push((th.textContent ?? "").replace(/\s+/g, " ").trim());
        for (const body of [...Array.from(t.tBodies), ...(t.tFoot ? [t.tFoot] : [])]) for (const tr of Array.from(body.rows)) {
          let col = 0;
          for (const td of Array.from(tr.cells)) { const n = td.colSpan > 1 ? "" : names[col] ?? ""; if (td.getAttribute("data-label") !== n) td.setAttribute("data-label", n); col += td.colSpan; }
        }
      }
    };
    label();
    let queued = false;
    const mo = new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; label(); }); });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  return null;
}
