"use client";
import { useState } from "react";
export function RecordPicker({
  records,
  value,
  onChange,
  label,
  name,
}: {
  records: Map<string, string>;
  value: string;
  onChange: (v: string) => void;
  label: string;
  name?: string;
}) {
  const [q, search] = useState("");
  const needle = q.trim().toLowerCase();
  const options = new Map<string, string>();
  if (records.has(value)) options.set(value, records.get(value)!);
  for (const [id, text] of records) {
    if ((id + " " + text).toLowerCase().includes(needle)) options.set(id, text);
    if (options.size >= 50) break;
  }
  return (
    <div className="w-full min-w-0 space-y-1">
      {records.size > 50 && (
        <input
          type="search"
          className="field block"
          aria-label={"Search " + label}
          placeholder="Search records by name or number"
          value={q}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.preventDefault();
          }}
        />
      )}
      <select
        required
        name={name}
        className="field block"
        aria-label={label}
        value={records.has(value) ? value : ""}
        onChange={(e) => {
          onChange(e.target.value);
          search("");
        }}
      >
        {!records.has(value) && <option value="">Choose a record</option>}
        {Array.from(options, ([id, text]) => (
          <option key={id} value={id}>
            {text === id ? text : id + " · " + text.slice(0, 100)}
          </option>
        ))}
      </select>
      {records.size > 50 && (
        <p className="label">
          {options.size === 50
            ? "Showing up to 50 records. Refine your search to see more."
            : options.size === 1 && options.has(value) && needle
              ? "No other matches. Current selection retained."
              : ""}
        </p>
      )}
    </div>
  );
}
