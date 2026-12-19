"use client";
import { useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { money2, materialCost } from "@/lib/logic";
import type { MaterialEntry, WorkOrder } from "@/lib/types";
import { PurchaseHistory } from "./purchase-history";
import { apiEnabled } from "@/lib/api";
import { PurchaseDialog } from "./po-draft";
import Link from "next/link";
type Row = { w: WorkOrder; m: MaterialEntry };
export function PurchaseRegister({
  rows,
  project,
}: {
  rows: Row[];
  project: string;
}) {
  const s = useStore(),
    [q, find] = useState(""),
    [wo, choose] = useState(""),
    [error, fail] = useState("");
  const context = s.projects.find((p) => p.id === Number(project));
  const [scope, restrict] = useState("");
  const defaultWO = context?.woIds.length === 1 ? String(context.woIds[0]) : "";
  useEffect(() => {
    const id =
      new URLSearchParams(window.location.search).get("wo") || defaultWO;
    if (id && /^\d+$/.test(id)) {
      choose(id);
      restrict(id);
    }
  }, [defaultWO]);
  const groups = new Map<string, Row[]>();
  for (const row of rows) {
    if (scope && String(row.w.id) !== scope) continue;
    const ref = row.m.orderRef?.trim();
    if (!ref) continue;
    const key = JSON.stringify([ref, row.m.vendor || "", row.w.id]);
    const g = groups.get(key) || [];
    g.push(row);
    groups.set(key, g);
  }
  const list = [...groups.values()].filter((g) =>
    g.some(({ w, m }) =>
      [w.id, m.orderRef, m.vendor, m.vendorInvoice, m.item]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
    ),
  );
  const order = s.workOrders.find(
    (w) =>
      w.kind === "WO" &&
      !w.closed &&
      w.id === Number(wo) &&
      (!project || context?.woIds.includes(w.id)),
  );
  return (
    <section className="card p-3 space-y-2">
      <div className="flex flex-wrap gap-2 items-center">
        {project && (
          <strong className="w-full">
            {context?.name || "Project unavailable"} · Project purchases
          </strong>
        )}
        <strong>Create supplier PO</strong>
        <input
          aria-label="Work order number"
          placeholder="WO number"
          className="field !w-36"
          inputMode="numeric"
          value={wo}
          onChange={(e) => {
            choose(e.target.value);
            restrict("");
          }}
        />
        {scope && (
          <button className="btn" onClick={() => restrict("")}>
            WO #{scope} · Clear WO filter
          </button>
        )}
        {order ? (
          <>
            <PurchaseDialog w={order} />
            <Link
              className="text-primary"
              href={
                "/work-orders/view?id=" + order.id + "&tab=materials&grid=1"
              }
            >
              Group existing lines →
            </Link>
          </>
        ) : (
          <button className="btn btn-primary" disabled>
            Create PO
          </button>
        )}
        {wo && !order && <span>Enter an open work order number.</span>}
      </div>
      <p className="text-ink-2">
        Enter an open work order to create a PO or group existing materials.
        Customer POs stay separate.
      </p>
      {apiEnabled && (
        <PurchaseHistory
          key={scope + ":" + project}
          scope={scope}
          project={project}
        />
      )}
      <details open={!!scope && groups.size > 0}>
        <summary className="text-primary cursor-pointer">
          Grouped and custom PO PDFs · {groups.size} in loaded jobs
        </summary>
        <input
          className="field my-2"
          placeholder="PO, supplier, invoice, item or WO"
          value={q}
          onChange={(e) => find(e.target.value)}
        />
        {error && <p role="alert">{error}</p>}
        {!list.length && <p>No linked PO numbers in the loaded work orders.</p>}
        <div className="max-h-96 overflow-auto">
          {list.map((g, i) => {
            const { m, w } = g[0],
              total = g.reduce(
                (n, x) => n + Math.round(materialCost(x.m, false) * 100),
                0,
              );
            return (
              <div key={i} className="py-2 border-t border-line">
                <strong>
                  {m.orderRef} · {m.vendor || "No supplier"} ·{" "}
                  {money2(total / 100)} pretax
                </strong>{" "}
                ·{" "}
                <Link
                  className="text-primary"
                  href={
                    "/work-orders/view?id=" + w.id + "&tab=materials&grid=1"
                  }
                >
                  WO #{w.id}
                </Link>{" "}
                · {g.filter((x) => x.m.received).length}/{g.length} received ·{" "}
                {g.filter((x) => x.m.vendorInvoice).length} billed
                <button
                  className="btn btn-sm ml-2"
                  onClick={async () => {
                    try {
                      const { supplierPdf } = await import("@/lib/report-pdf");
                      await supplierPdf(
                        m.vendor || "Supplier",
                        m.orderRef!,
                        w.id,
                        g.map((x) => x.m),
                      );
                      fail("");
                    } catch (e) {
                      fail((e as Error).message);
                    }
                  }}
                >
                  PO PDF
                </button>
                <p className="text-ink-2">
                  {g
                    .map((x) =>
                      [x.m.item, x.m.vendorInvoice].filter(Boolean).join(" · "),
                    )
                    .join(", ")}
                </p>
              </div>
            );
          })}
        </div>
      </details>
    </section>
  );
}
