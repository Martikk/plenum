"use client";
import { useState } from "react";

export function usePaging<T extends { id: number }>(
  items: T[],
  target = 0,
  size = 100,
) {
  const key =
    target + ":" + items.length + ":" + items[0]?.id + ":" + items.at(-1)?.id;
  const [position, move] = useState({ key: "", index: 0 });
  const pages = Math.ceil(items.length / size);
  const index =
    position.key === key
      ? position.index
      : Math.max(0, Math.floor(items.findIndex((x) => x.id === target) / size));
  const start = index * size;
  const controls =
    pages > 1 ? (
      <nav
        aria-label="Result pages"
        className="flex flex-wrap items-center gap-2 px-2 py-3"
      >
        <span className="label mr-auto num">
          {start + 1}–{Math.min(items.length, start + size)} of {items.length}
        </span>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!index}
          onClick={() => move({ key, index: index - 1 })}
        >
          Previous
        </button>
        <select
          className="field !w-auto"
          aria-label="Result page"
          value={index}
          onChange={(e) => move({ key, index: +e.target.value })}
        >
          {Array.from({ length: pages }, (_, i) => (
            <option key={i} value={i}>
              Page {i + 1}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn btn-sm"
          disabled={index + 1 >= pages}
          onClick={() => move({ key, index: index + 1 })}
        >
          Next
        </button>
      </nav>
    ) : null;
  return { visible: items.slice(start, start + size), controls };
}
