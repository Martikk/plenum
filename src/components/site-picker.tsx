"use client";
import { useState, useMemo, useId, useRef } from "react";
import { Search } from "lucide-react";
import { useStore } from "@/lib/store";
import { matchBuilding } from "@/lib/logic";
import { NewBuildingButton } from "./building-ui";
import type { Equipment } from "@/lib/types";

export function SitePicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (id: number) => void;
}) {
  const buildings = useStore((s) => s.buildings),
    orgs = useStore((s) => s.orgs);
  const names = useMemo(() => new Map(orgs.map((o) => [o.id, o.name])), [orgs]);
  const [q, query] = useState(""),
    [open, show] = useState(false),
    [idx, highlight] = useState(-1);
  const input = useRef<HTMLInputElement>(null),
    id = useId();
  const selected = buildings.find((b) => b.id === value && !b.inactive);
  const results = useMemo(
    () =>
      open
        ? buildings.filter(
            (b) =>
              !b.inactive &&
              matchBuilding(q, {
                ...b,
                name: [
                  b.name,
                  names.get(b.orgId),
                  b.id,
                  b.postal,
                  b.extraAddress,
                  ...(b.moreAddresses || []),
                ].join(" "),
              }),
          )
        : [],
    [open, q, names, buildings],
  );
  const rows = results.slice(0, 40);
  function pick(n: number) {
    onChange(n);
    query("");
    show(false);
    highlight(-1);
  }
  const address = (b: (typeof buildings)[number]) =>
    [b.address, b.city, b.postal].filter(Boolean).join(", ");
  return (
    <div className="min-w-0">
      <label htmlFor={selected ? undefined : id} className="label block mb-1">
        Customer or building
      </label>
      {selected ? (
        <div className="flex items-start gap-2 rounded-lg border border-line bg-sunken/50 p-3">
          <div className="min-w-0 flex-1 break-words">
            <strong>{selected.name}</strong>
            <p>{address(selected)}</p>
            <p className="text-sm text-ink-2">
              {names.get(selected.orgId)} · #{selected.id}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              pick(0);
              requestAnimationFrame(() => input.current?.focus());
            }}
          >
            Change
          </button>
        </div>
      ) : (
        <div className="flex gap-2 items-start">
          <div className="relative flex-1 min-w-0">
            <Search
              size={16}
              className="absolute left-3 top-2.5 text-ink-3 pointer-events-none"
            />
            <input
              ref={input}
              id={id}
              className="field !pl-9"
              autoComplete="off"
              role="combobox"
              aria-label="Find building"
              aria-expanded={open}
              aria-controls={open ? id + "-list" : undefined}
              aria-autocomplete="list"
              aria-activedescendant={open && rows[idx] ? id + idx : undefined}
              placeholder="Name, street, postal code or ID"
              value={q}
              onChange={(e) => {
                query(e.target.value);
                show(true);
                highlight(-1);
              }}
              onFocus={() => show(true)}
              onClick={() => show(true)}
              onBlur={() => {
                show(false);
                highlight(-1);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  show(false);
                  highlight(-1);
                }
                if (
                  e.key === "Enter" &&
                  open &&
                  (rows[idx] || rows.length === 1)
                ) {
                  e.preventDefault();
                  pick((rows[idx] || rows[0]).id);
                }
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  show(true);
                  const next =
                    e.key === "ArrowDown"
                      ? Math.min(idx + 1, rows.length - 1)
                      : Math.max(0, idx - 1);
                  highlight(next);
                  document
                    .getElementById(id + next)
                    ?.scrollIntoView({ block: "nearest" });
                }
              }}
            />
            {open && (
              <div className="absolute z-30 left-0 w-full sm:min-w-[20rem] mt-1 card shadow-pop max-h-72 overflow-y-auto">
                <p role="status" className="px-3 py-2 text-xs text-ink-2">
                  {results.length
                    ? results.length > 40
                      ? "First 40 of " +
                        results.length +
                        " · Type more to narrow results"
                      : results.length + " matching sites"
                    : "No match. Try a street name or customer."}
                </p>
                <ul
                  id={id + "-list"}
                  role="listbox"
                  aria-label="Matching buildings"
                >
                  {rows.map((b, i) => (
                    <li
                      key={b.id}
                      id={id + i}
                      role="option"
                      aria-selected={idx === i}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pick(b.id)}
                      className="border-t border-line cursor-pointer px-3 py-2 hover:bg-sunken aria-selected:bg-primary-soft break-words"
                    >
                      <strong>{b.name}</strong>{" "}
                      <span className="text-xs text-ink-3">#{b.id}</span>
                      <div className="text-sm">{address(b)}</div>
                      <div className="text-xs text-ink-2">
                        {names.get(b.orgId)}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <NewBuildingButton small onCreated={pick} />
        </div>
      )}
    </div>
  );
}
export function EquipmentPicker({
  items,
  value,
  onChange,
}: {
  items: Equipment[];
  value: number[];
  onChange: (v: number[]) => void;
}) {
  const [q, search] = useState("");
  const missing = value.filter((v) => !items.some((e) => e.id === v));
  const filtered = items.filter((e) =>
    q
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((w) =>
        [
          e.id,
          e.tag,
          e.type,
          e.location,
          e.model,
          e.serial,
          e.manufacturer,
          e.areaServed,
        ]
          .join(" ")
          .toLowerCase()
          .includes(w),
      ),
  );
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="label">
        Equipment · {value.length} selected of {items.length}
      </legend>
      {!!missing.length && (
        <button
          className="btn btn-sm"
          type="button"
          onClick={() => onChange(value.filter((v) => !missing.includes(v)))}
        >
          Remove unavailable equipment ({missing.length})
        </button>
      )}
      {!items.length ? (
        <p className="text-sm text-ink-2">
          No equipment on file for this building.
        </p>
      ) : (
        <>
          {items.length > 4 && (
            <input
              type="search"
              aria-label="Search equipment"
              className="field"
              placeholder="Tag, type, location, model or serial"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          )}
          {q && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => search("")}
            >
              Show all equipment
            </button>
          )}
          <div className="grid sm:grid-cols-2 gap-1 max-h-56 overflow-auto">
            {!filtered.length && (
              <p className="text-sm">No matching equipment.</p>
            )}
            {filtered.map((e) => {
              const tag = /^no\s*tag\b/i.test(e.tag) ? "" : e.tag;
              const details = [e.location, e.model, e.serial]
                .filter(Boolean)
                .join(" · ");
              return (
                <label
                  key={e.id}
                  className="flex gap-3 items-center border border-line rounded-md px-3 py-2 min-h-11 cursor-pointer has-[:checked]:bg-primary-soft has-[:checked]:border-primary"
                >
                  <input
                    type="checkbox"
                    checked={value.includes(e.id)}
                    onChange={(ev) =>
                      onChange(
                        ev.target.checked
                          ? [...value, e.id]
                          : value.filter((v) => v !== e.id),
                      )
                    }
                  />
                  <span className="min-w-0 break-words">
                    {tag && tag !== e.type && <strong>{tag} · </strong>}
                    {e.type} <span className="text-xs text-ink-2">#{e.id}</span>
                    {details && (
                      <span className="block text-xs text-ink-2">
                        {details}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </>
      )}
    </fieldset>
  );
}
