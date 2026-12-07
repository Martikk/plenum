import { ymd } from "./logic";
/** CSV export (RFC 4180, UTF-8 BOM so Excel opens accents correctly). */
export function toCSV(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [headers, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
}

/** `dated`: append today's date to the file name (off when the name already carries a period). */
export function downloadCSV(name: string, headers: string[], rows: (string | number | null | undefined)[][], dated = true) {
  const blob = new Blob([toCSV(headers, rows)], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = dated ? `${name}-${ymd(new Date())}.csv` : `${name}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
