"use client";
import { useState } from "react";
export function CrewEntry({
  persist,
}: {
  persist: (form: HTMLFormElement) => void;
}) {
  const [raw, set] = useState(""),
    [message, note] = useState("");
  const lines = raw
    .split(/\r?\n/)
    .filter((v) => v.trim())
    .map((v) => v.trim().match(/^(.+?)\s+(\d{1,2}(?:\.\d{1,2})?)$/));
  const names = lines.map((m) => m?.[1].trim() || "");
  const valid =
    !!lines.length &&
    lines.every((m) => m && +m[2] > 0 && +m[2] <= 24) &&
    new Set(names.map((x) => x.toLowerCase())).size === lines.length &&
    names.join(", ").length <= 200;
  const total =
    lines.reduce((n, m) => n + Math.round(Number(m?.[2]) * 100), 0) / 100;
  return (
    <details className="sm:col-span-2 p-3 rounded-lg bg-sunken">
      <summary className="cursor-pointer">Enter hours by crew member</summary>
      <p>
        One name and hours per line. Use a space or paste two columns. Apply to
        include in the report draft. No payroll entry is created.
      </p>
      <textarea
        aria-label="Crew breakdown"
        className="field my-2"
        rows={4}
        placeholder="Name   Hours"
        value={raw}
        onChange={(e) => {
          note("");
          set(e.target.value);
        }}
      />
      {raw && !valid && (
        <p role="alert">
          Use unique names and up to 24 hours per person. Keep the names under
          200 characters total.
        </p>
      )}
      <button
        className="btn"
        type="button"
        disabled={!valid}
        onClick={(e) => {
          const form = e.currentTarget.form!,
            get = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
          const details = get("details"),
            owner = get("owner"),
            hours = get("hours");
          const summary =
            "Crew hours · " +
            lines.map((m) => m![1] + " (" + m![2] + ")").join(", ");
          const out = [details.value, summary].filter(Boolean).join("\n");
          if (out.length > 3000) return note("Shorten the report first.");
          if (
            (owner.value || hours.value) &&
            !confirm(
              "Replace the crew and hours? Existing notes will be retained.",
            )
          )
            return;
          owner.value = names.join(", ");
          hours.value = String(total);
          details.value = out;
          persist(form);
          set("");
          note("Crew hours included. Add work completed before saving.");
        }}
      >
        {valid ? "Apply " + total + " hours" : "Apply crew hours"}
      </button>
      <p role="status">{message}</p>
    </details>
  );
}
