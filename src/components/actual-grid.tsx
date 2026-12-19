"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useStore, PERSONAS } from "@/lib/store";
import { useCan } from "@/lib/perms";
import {
  materialCost,
  materialSell,
  money2,
  ymd,
  withStatus,
} from "@/lib/logic";
import {
  MATERIAL_STATUSES,
  type WorkOrder,
  type MaterialEntry as M,
  type MaterialType,
} from "@/lib/types";
import { orderQueue } from "@/lib/purchasing";
import { MaterialRecord } from "./material-record";
import {useAddMaterial} from "./use-add-material";
import {PoNumber} from "./po-number";
import {PurchaseDialog} from "./po-draft";
import {poNumber} from "@/lib/po-number";
import Link from "next/link";

export function MaterialGrid({
  w,
  types,
}: {
  w: WorkOrder;
  types: MaterialType[];
}) {
  const s = useStore(),
    can = useCan(),
    office = can("office.records");
  const createLine=useAddMaterial(w.id);
  const mid = useSearchParams().get("material");
  const target = mid
    ? (w.materials.find((m) => String(m.id) === mid) ?? null)
    : null;
  const [q, find] = useState(mid && /^\d+$/.test(mid) ? "#" + mid : ""),
    [draft, edit] = useState<M | null>(target),
    [before, base] = useState<M | null>(target),
    [err, fail] = useState(""),
    [picked, pick] = useState<number[]>([]),
    [mode, filter] = useState("All");
  const staff = s.people.filter((p) => p.kind === "staff"),
    c = s.contracts.find((x) => x.id === w.contractId)!;
  const rows = w.materials.filter(
    (m) =>
      (mode === "All" ||
        mode === m.status ||
        (mode === "Unpriced" && !m.unitCost) ||
        (mode === "Unreconciled" && !m.reconciledAt)) &&
      (/^#\d+$/.test(q.trim())
        ? q.trim() === "#" + m.id || q.trim() === "#" + poNumber(m)
        : [m.id, m.vendor, m.item, m.note, m.orderRef, m.vendorInvoice]
            .join(" ")
            .toLowerCase()
            .includes(q.toLowerCase().trim().replace(/^po\s*#?\s*(?=\d+$)/,""))),
  );
  const today = ymd(new Date()),
    me = PERSONAS[s.persona].personId;
  function start(m?: M, copy = false) {
    base(copy ? null : m || null);
    fail("");
    edit(
      !m
        ? {
            id: 0,
            item: "",
            qty: 1,
            unitCost: null,
            type: "Parts",
            personId: me,
            status: "Tech to Order",
          }
        : copy
          ? {
              id: 0,
              item: m.item,
              type: m.type,
              qty: m.qty,
              unitCost: m.unitCost,
              pstExempt: m.pstExempt,
              sellPrice: m.sellPrice,
              personId: me,
              status: "Tech to Order",
              vendor: m.vendor,
              vendorOrgId: m.vendorOrgId,
              note: m.note,
            }
          : m,
    );
  }
  function patch(p: Partial<M>) {
    edit((x) => x && { ...x, ...p });
  }
  async function save() {
    if (!draft || w.closed) return;
    if (
      before &&
      JSON.stringify(before) !==
        JSON.stringify(w.materials.find((m) => m.id === before.id))
    )
      return fail("This row changed. Reopen it before saving.");
    if (
      !draft.item.trim() ||
      !Number.isFinite(draft.qty) ||
      (draft.qty===0 && !!(draft.received || draft.reconciledAt)) ||
      [draft.unitCost, draft.sellPrice].some(
        (x) => x != null && (!Number.isFinite(x) || x < 0 || x > 1e6),
      )
    )
      return fail("Check the item and prices. Received or reconciled lines need a quantity.");
    let m = { ...draft, item: draft.item.trim() };
    if (m.status && m.status !== before?.status) m = withStatus(m, m.status);
    if (before) {
      const fields = Object.keys({ ...before, ...m }).filter(
        (k) => before[k as keyof M] !== m[k as keyof M],
      );
      if (fields.length) {
        s.updateEntry(w.id, "materials", before.id, m);
        s.addNote(
          w.id,
          "[Material #" + before.id + "] Updated " + fields.join(", "),
        );
      }
    } else {
      const line: Omit<M, "id"> = { ...m };
      Reflect.deleteProperty(line, "id");
      if(!await createLine.add(line))return;
    }
    find("");
    filter("All");
    edit(null);
    fail("");
  }
  const heads = [
    "ID",
    "Rec’d",
    "Worker",
    "Qty",
    "Part",
    "Type",
    "Vendor",
    "Internal note",
    "Pretax unit",
    "Cost + PST",
    "PST exempt",
    "Override / unit",
    "Part sell",
    "Vendor invoice",
    "Invoice date",
    "Status",
    "ETA",
    "PO #",
    "Reconciled",
    "Created",
  ];
  const people = new Map(staff.map((x) => [x.id, x.name]));
  const selected = w.materials.filter((m) => picked.includes(m.id));
  return (
    <div className="p-3 space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <input
          className="field !w-64"
          aria-label="Find actual materials"
          placeholder="Part, ID, vendor, invoice, PO…"
          value={q}
          onChange={(e) => find(e.target.value)}
        />
        <select
          aria-label="Material status filter"
          className="field !w-44"
          value={mode}
          onChange={(e) => filter(e.target.value)}
        >
          {["All", "Unpriced", "Unreconciled", ...MATERIAL_STATUSES].map(
            (x) => (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
        {!w.closed && (
          <button
            className="btn btn-primary btn-sm"
            disabled={!!draft}
            onClick={() => start()}
          >
            + New material
          </button>
        )}
        <span>
          {rows.length} lines · Cost with PST{" "}
          {money2(rows.reduce((a, m) => a + materialCost(m, true), 0))} · Sell{" "}
          {money2(rows.reduce((a, m) => a + materialSell(m, c), 0))}
        </span>
      </div>
      {before && draft && before.status !== "Taken from Truck" && <div className="flex flex-wrap items-center gap-3 px-3 pt-2">
        <PoNumber m={before}/>
        <span className="text-xs text-ink-2">{before.orderRef?.trim() ? "Saved supplier reference" : "No supplier PO linked"} · {before.status || "Order status untracked"}</span>
      </div>}
      {draft && (
        <form
          className="bg-sunken p-3 rounded-lg space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <strong>
            {before ? "Edit #" + before.id : "New actual material"}
          </strong>
          <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-5">
            <label>
              Part
              <input
                required
                className="field"
                value={draft.item}
                onChange={(e) => patch({ item: e.target.value })}
              />
            </label>
            <label>
              Qty
              <input
                type="number"
                required
                step="any"
                className="field"
                value={draft.qty ?? ""}
                onChange={(e) => patch({ qty: Number(e.target.value) })}
              />
            </label>
            <label>
              Type
              <select
                className="field"
                value={draft.type}
                onChange={(e) =>
                  patch({ type: e.target.value as MaterialType })
                }
              >
                {types.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Worker
              <select
                className="field"
                value={draft.personId || ""}
                onChange={(e) =>
                  patch({ personId: Number(e.target.value) || undefined })
                }
              >
                <option value="">Unassigned</option>
                {staff.map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Vendor
              <input
                list="grid-vendors"
                className="field"
                value={draft.vendor || ""}
                onChange={(e) =>
                  patch({
                    vendor: e.target.value,
                    vendorOrgId: s.orgs.find(
                      (o) =>
                        o.category === "Supplier" && o.name === e.target.value,
                    )?.id,
                  })
                }
              />
            </label>
            <datalist id="grid-vendors">
              {s.orgs
                .filter((o) => o.category === "Supplier")
                .map((o) => (
                  <option key={o.id}>{o.name}</option>
                ))}
            </datalist>
            <label>
              Pretax unit cost
              <input
                type="number"
                min="0"
                step="any"
                className="field"
                value={draft.unitCost ?? ""}
                onChange={(e) =>
                  patch({
                    unitCost:
                      e.target.value === "" ? null : Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Override price / unit
              <input
                type="number"
                min="0"
                step="any"
                className="field"
                placeholder="Contract markup"
                value={draft.sellPrice ?? ""}
                onChange={(e) =>
                  patch({
                    sellPrice:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  })
                }
              />
            </label>
            <label>
              Status
              <select
                className="field"
                value={draft.status || ""}
                onChange={(e) =>
                  patch({
                    status: (e.target.value as M["status"]) || undefined,
                  })
                }
              >
                <option value="">Untracked</option>
                {MATERIAL_STATUSES.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            {(
              [
                ["orderRef", "Supplier PO #"],
                ["eta", "ETA"],
                ["received", "Received"],
                ["vendorInvoice", "Vendor invoice"],
                ["vendorInvoiceDate", "Invoice date"],
                ["note", "Internal note"],
              ] as const
            ).map(([k, l]) => (
              <label key={k}>
                {l}
                <input
                  type={
                    ["eta", "received", "vendorInvoiceDate"].includes(k)
                      ? "date"
                      : "text"
                  }
                  maxLength={4096}
                  className="field"
                  placeholder={k === "orderRef" ? "Verified supplier reference" : undefined}
                  value={draft[k] || ""}
                  onChange={(e) => patch({ [k]: e.target.value || undefined })}
                />
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                checked={!!draft.pstExempt}
                onChange={(e) => patch({ pstExempt: e.target.checked })}
              />{" "}
              PST exempt
            </label>
            {office && (
              <label>
                <input
                  type="checkbox"
                  checked={!!draft.reconciledAt}
                  onChange={(e) =>
                    patch({
                      reconciledAt: e.target.checked
                        ? new Date().toISOString()
                        : undefined,
                      reconciledBy: e.target.checked
                        ? people.get(me)
                        : undefined,
                    })
                  }
                />{" "}
                Reconciled
              </label>
            )}
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <button disabled={w.closed||createLine.busy} className="btn btn-primary">
              Save material
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                edit(null);
                fail("");
              }}
            >
              Cancel
            </button>
            Cost + PST {money2(materialCost(draft, true))} · Sell{" "}
            {money2(materialSell(draft, c))}
          </div>
          {before && <MaterialRecord key={before.id} w={w} m={before} />}
        </form>
      )}
      {(err||createLine.error) && <p role="alert">{err||createLine.error}</p>}
      {office && (
        <PurchaseOrder
          key={picked.join("-")}
          w={w}
          selected={selected}
          clear={() => pick([])}
        />
      )}
      <div
        className="overflow-auto max-h-[52vh] border border-line rounded"
        tabIndex={0}
        aria-label="Actual materials grid"
      >
        <table className="tbl whitespace-nowrap">
          <thead className="sticky top-0 z-10 bg-sunken">
            <tr>
              {heads.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td className="sticky left-0 bg-sunken">
                  {office && !w.closed && (
                    <input
                      aria-label={"Select material " + m.id}
                      type="checkbox"
                      checked={picked.includes(m.id)}
                      onChange={(e) =>
                        pick(
                          e.target.checked
                            ? [...picked, m.id]
                            : picked.filter((id) => id !== m.id),
                        )
                      }
                    />
                  )}{" "}
                  <button
                    disabled={!!draft}
                    className="text-primary"
                    onClick={() => start(m)}
                  >
                    #{m.id}
                  </button>{" "}
                  <a
                    className="text-primary"
                    href={`/work-orders/view?id=${w.id}&tab=materials&grid=1&material=${m.id}`}
                    target="_blank"
                    rel="noopener"
                    aria-label={"Open material " + m.id + " in new tab"}
                  >
                    ↗
                  </a>{" "}
                  {m.status!=="Taken from Truck" && <div className="text-xs"><PoNumber m={m}/>{!draft && <PurchaseDialog w={w} line={m}/>}</div>}
                  {!w.closed && (
                    <button disabled={!!draft || m.status === "On hold"} onClick={() => start(m, true)}>
                      Copy
                    </button>
                  )}
                </td>
                {[
                  m.received || "—",
                  people.get(m.personId || 0),
                  m.qty,
                  m.item,
                  m.type,
                  m.vendor,
                  m.note,
                  m.unitCost == null ? "Missing" : money2(m.unitCost),
                  money2(materialCost(m, true)),
                  m.pstExempt ? "Yes" : "No",
                  m.sellPrice == null ? "Auto" : money2(m.sellPrice),
                  money2(materialSell(m, c)),
                  m.vendorInvoice,
                  m.vendorInvoiceDate,
                  m.status,
                  m.eta,
                  poNumber(m),
                  m.reconciledAt?.slice(0, 10),
                  m.createdAt?.slice(0, 10),
                ].map((v, i) => (
                  <td
                    className="max-w-72 !whitespace-normal break-words"
                    key={i}
                  >
                    {v ?? "—"}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-2">
        Select a row by ID to edit. Copy starts a new purchase without prior
        invoice or receipt information. {today}
      </p>
    </div>
  );
}
function PurchaseOrder({
  w,
  selected,
  clear,
}: {
  w: WorkOrder;
  selected: M[];
  clear: () => void;
}) {
  const s = useStore(),
    [vendor, setVendor] = useState(selected[0]?.vendor || ""),
    [ref, setRef] = useState(""),
    [eta, date] = useState(""),
    [msg, fail] = useState("");
  const [ordered,markOrdered]=useState(false);
  if (!selected.length)
    return (
      <p className="text-ink-2">
        Select eligible lines to create a supplier PO. A material ID alone does not confirm an order.{" "}
        <Link className="text-primary" href={"/purchasing?wo=" + w.id}>
          Purchase orders →
        </Link>
      </p>
    );
  const blocked = selected.some(
    (m) =>
      m.qty <= 0 ||
      m.orderRef ||
      m.vendorInvoice ||
      m.paidByCard ||
      m.received ||
      m.reconciledAt ||
      (m.status && orderQueue(m) !== "order") ||
      (m.vendor &&
        m.vendor.trim().toLowerCase() !== vendor.trim().toLowerCase()),
  );
  return (
    <div className="space-y-2 border border-line rounded p-3">
      <strong>
        New supplier PO · {selected.length} lines ·{" "}
        {money2(selected.reduce((a, m) => a + materialCost(m, false), 0))}{" "}
        before tax
      </strong>
      <p>{selected.map((m) => m.item).join(" · ")}</p>
      <div className="flex flex-wrap gap-2 items-end">
        <label>
          Supplier
          <input
            className="field"
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
          />
        </label>
        <label>
          PO number
          <input
            className="field"
            value={ref}
            placeholder="Enter or generate a PO"
            onChange={(e) => setRef(e.target.value)}
          />
        </label>
        <button
          className="btn"
          onClick={() =>
            setRef(
              "PO-" +
                w.id +
                "-" +
                crypto.randomUUID().slice(0, 8).toUpperCase(),
            )
          }
        >
          Generate #
        </button>
        <label>
          ETA
          <input
            type="date"
            className="field"
            value={eta}
            onChange={(e) => date(e.target.value)}
          />
        </label>
        <button
          className="btn btn-primary"
          disabled={!vendor.trim() || !ref.trim() || blocked}
          onClick={() => {
            const number=ref.trim(); if(!number)return;
            if (
              s.workOrders.some((a) =>
                a.materials.some(
                  (m) =>
                    !selected.includes(m) && poNumber(m).toLowerCase() === number.toLowerCase(),
                ),
              )
            )
              return fail("PO number already in use. Choose another.");
            s.updateWO(w.id, {
              materials: w.materials.map((m) =>
                selected.includes(m)
                  ? withStatus(
                      {
                        ...m,
                        vendor: vendor.trim(),
                        orderRef: number,
                        eta: eta || m.eta,
                      },
                      !ordered ? "Office to Order" : m.status === "Tech to Order"
                        ? "Ordered-Tech"
                        : "Ordered-Office",
                    )
                  : m,
              ),
            });
            markOrdered(false);clear();
          }}
        >
          {ordered?"Create PO & mark ordered":"Save supplier PO"}
        </button>
        <label><input type="checkbox" checked={ordered} onChange={e=>markOrdered(e.target.checked)}/> Already ordered</label>
        <button className="btn" onClick={()=>{markOrdered(false);clear()}}>
          Clear
        </button>
      </div>
      <p>
        {blocked
          ? "Select positive, unpurchased lines for one supplier only. Check any existing order or bill."
          : msg || "Save first, then select Review PO to copy, download or send. No email is sent here."}
      </p>
    </div>
  );
}
