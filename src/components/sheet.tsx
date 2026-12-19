"use client";
import { useState } from "react";
type Data = { id: string; label: string; cells: string[] };
export function Sheet({
  columns,
  rows,
  save,
  validate,
  name = "Spreadsheet",
  allowAdd = false,
}: {
  columns: string[];
  rows: Data[];
  save: (updates: Data[]) => void;
  validate: (cells: string[]) => string;
  name?: string;
  allowAdd?: boolean;
}) {
  const [base, setBase] = useState<Data[] | null>(null),
    [draft, setDraft] = useState<Data[]>([]),
    [undo, setUndo] = useState<Data[][]>([]),
    [err, setErr] = useState(""),
    [offset, setOffset] = useState(0);
  const [filter, query] = useState(""),
    [sort, order] = useState(0);
  const visible = draft
    .map((row, r) => ({ row, r, key: base?.[r] ?? row }))
    .filter(({ key }) =>
      [key.label, ...key.cells]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()),
    );
  if (sort)
    visible.sort(
      (a, b) =>
        Math.sign(sort) *
        a.key.cells[Math.abs(sort) - 1].localeCompare(
          b.key.cells[Math.abs(sort) - 1],
          undefined,
          { numeric: true },
        ),
    );
  function change(next: Data[]) {
    setUndo((prev) => [...prev.slice(-29), draft]);
    setDraft(next);
    setErr("");
  }
  function patch(r: number, c: number, values: string[][]) {
    const pos = visible.findIndex((x) => x.r === r);
    if(allowAdd && !filter && !sort && pos>=0 && values.length+pos>draft.length && values.length+pos<=1000 && values.every(v=>v.length+c<=columns.length)){
      const next=draft.slice();
      values.forEach((v,i)=>{
        const index=pos+i,row=next[index]||{id:"new"+index,label:String(index+1),cells:columns.map(()=>"")};
        const cells=row.cells.slice();cells.splice(c,v.length,...v);next[index]={...row,cells};
      });
      change(next);return;
    }
    if (
      values.some(
        (v, i) => i + pos >= visible.length || v.length + c > columns.length,
      )
    ) {
      setErr(
        "Paste exceeds the sheet. Add rows or select a different starting cell.",
      );
      return;
    }
    const next = draft.slice();
    values.forEach((v, i) => {
      const row = next[visible[pos + i].r],
        cells = row.cells.slice();
      cells.splice(c, v.length, ...v);
      next[visible[pos + i].r] = { ...row, cells };
    });
    change(next);
  }
  const changed = draft.filter(
    (row, i) => JSON.stringify(row.cells) !== JSON.stringify(base?.[i]?.cells),
  );
  if (!base)
    return (
      <button
        className="btn btn-sm"
        disabled={!rows.length && !allowAdd}
        onClick={() => {
          setBase(rows);
          setDraft(rows);
          setUndo([]);
          setOffset(0);
          query("");
          order(0);
          setErr("");
        }}
      >
        {name}
      </button>
    );
  return (
    <section className="card p-3 space-y-2 my-2" aria-label={name}>
      <div className="flex items-center gap-2 flex-wrap">
        <strong>{name}</strong>
        <span className="label">
          Tab or ↑ ↓ to move · Paste a block of cells · Esc resets a cell
        </span>
        <button
          className="btn btn-sm ml-auto"
          disabled={!undo.length}
          onClick={() => {
            setDraft(undo[undo.length - 1]);
            setUndo(undo.slice(0, -1));
            setOffset(0);
          }}
        >
          Undo
        </button>
        {allowAdd && (
          <button
            className="btn btn-sm"
            onClick={() => {
              query("");
              order(0);
              setOffset(Math.floor(draft.length / 100) * 100);
              change([
                ...draft,
                {
                  id: "new" + draft.length,
                  label: String(draft.length + 1),
                  cells: columns.map(() => ""),
                },
              ]);
            }}
          >
            Add row
          </button>
        )}
        <button className="btn btn-sm" onClick={() => setBase(null)}>
          Cancel
        </button>
        <button
          className="btn btn-sm btn-primary"
          disabled={!changed.length}
          onClick={() => {
            const current = new Map(rows.map((row) => [row.id, row]));
            for (const [i, row] of draft.entries()) {
              if (!changed.includes(row)) continue;
              if (
                base[i] &&
                JSON.stringify(current.get(row.id)?.cells) !==
                  JSON.stringify(base[i].cells)
              ) {
                setErr(
                  "Record changed. Reopen the sheet to review current values.",
                );
                return;
              }
              const issue = validate(row.cells);
              if (issue) {
                setErr(row.label + " · " + issue);
                return;
              }
            }
            save(changed);
            setBase(null);
          }}
        >
          Apply {changed.length} rows
        </button>
      </div>
      <div className="flex flex-wrap gap-2 items-center my-2">
        <input
          className="field max-w-xs"
          placeholder="Filter original rows"
          aria-label="Filter original rows"
          value={filter}
          onChange={(e) => {
            query(e.target.value);
            setOffset(0);
          }}
        />
        <button
          type="button"
          className="btn btn-sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                visible
                  .map(({ row }) =>
                    row.cells
                      .map((x) => x.replace(/[\t\r\n]/g, " "))
                      .join("\t"),
                  )
                  .join("\n"),
              );
            } catch {
              setErr("Clipboard unavailable");
            }
          }}
        >
          Copy {visible.length} rows
        </button>
        <span className="label">
          Ctrl+D copies the cell above · Apply includes hidden changes
        </span>
      </div>
      {err && (
        <p role="alert" style={{ color: "var(--danger)" }}>
          {err}
        </p>
      )}
      <div className="overflow-auto max-h-96">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-surface z-10">
            <tr>
              <th className="p-2">Record</th>
              {columns.map((c, i) => (
                <th className="p-2" key={c}>
                  <button
                    type="button"
                    onClick={() => {
                      order(
                        sort === i + 1 ? -sort : sort === -i - 1 ? 0 : i + 1,
                      );
                      setOffset(0);
                    }}
                  >
                    {c} {sort === i + 1 ? "↑" : sort === -i - 1 ? "↓" : "↕"}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.slice(offset, offset + 100).map(({ row, r }, j) => {
              return (
                <tr key={row.id}>
                  <th
                    className="sticky left-0 bg-surface px-2 truncate max-w-52"
                    title={row.label}
                  >
                    {row.label}
                  </th>
                  {row.cells.map((value, c) => (
                    <td className="border border-line" key={c}>
                      <input
                        className="min-w-32 w-full p-2 focus:outline-2 focus:outline-primary"
                        style={{
                          background:
                            base[r]?.cells[c] === value
                              ? "transparent"
                              : "var(--primary-soft)",
                        }}
                        aria-label={row.label + " " + columns[c]}
                        value={value}
                        onChange={(e) => patch(r, c, [[e.target.value]])}
                        onKeyDown={(e) => {
                          if (
                            (e.ctrlKey || e.metaKey) &&
                            e.key.toLowerCase() === "z" &&
                            undo.length
                          ) {
                            e.preventDefault();
                            setDraft(undo[undo.length - 1]);
                            setUndo(undo.slice(0, -1));
                            setErr("");
                            return;
                          }
                          if (
                            (e.ctrlKey || e.metaKey) &&
                            e.key.toLowerCase() === "d"
                          ) {
                            e.preventDefault();
                            if (offset + j)
                              patch(r, c, [
                                [visible[offset + j - 1].row.cells[c]],
                              ]);
                            return;
                          }
                          if (e.key === "Escape")
                            patch(r, c, [[base[r]?.cells[c] || ""]]);
                          if (
                            ["ArrowUp", "ArrowDown", "Enter"].includes(e.key)
                          ) {
                            e.preventDefault();
                            const table = e.currentTarget.closest("tbody");
                            const input =
                              table?.rows[
                                j + (e.key === "ArrowUp" || e.shiftKey ? -1 : 1)
                              ]?.querySelectorAll("input")[c];
                            input?.focus();
                            input?.select();
                          }
                        }}
                        onPaste={(e) => {
                          const text = e.clipboardData.getData("text/plain");
                          if (/[\t\n]/.test(text)) {
                            e.preventDefault();
                            patch(
                              r,
                              c,
                              text
                                .replace(/\r/g, "")
                                .replace(/\n$/, "")
                                .split("\n")
                                .map((x) => x.split("\t")),
                            );
                          }
                        }}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {visible.length > 100 && (
        <div className="flex gap-2 items-center">
          <button
            className="btn"
            disabled={!offset}
            onClick={() => setOffset(offset - 100)}
          >
            Previous 100
          </button>
          {offset + 1}–{Math.min(offset + 100, visible.length)} of{" "}
          {visible.length}
          <button
            className="btn"
            disabled={offset + 100 >= visible.length}
            onClick={() => setOffset(offset + 100)}
          >
            Next 100
          </button>
        </div>
      )}
    </section>
  );
}
export const validMoney = (v: string) => /^\d{1,9}(\.\d{1,2})?$/.test(v);
export const validDay = (v: string) =>
  !v ||
  (/^\d{4}-\d{2}-\d{2}$/.test(v) &&
    Number.isFinite(Date.parse(v)) &&
    new Date(v).toISOString().startsWith(v));
