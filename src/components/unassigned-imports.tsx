"use client";
import { useState, useEffect } from "react";
import {
  apiEnabled,
  unassignedImports,
  type PendingEquipment,
} from "@/lib/api";
import { useCan } from "@/lib/perms";
import Link from "next/link";
export function UnassignedImports({ id }: { id?: number }) {
  const allowed = useCan()("office.records") && apiEnabled;
  const [rows, load] = useState<PendingEquipment[] | null>(null);
  const [error, fail] = useState("");
  useEffect(() => {
    if (!allowed) return;
    let live = true;
    unassignedImports()
      .then((r) => {
        if (live) load(r);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [allowed]);
  if (!allowed) return id ? <p>Equipment not found.</p> : null;
  if (error)
    return <p role="alert">Could not check unassigned equipment. {error}</p>;
  if (!rows) return id ? <p>Checking imported equipment…</p> : null;
  const items = id ? rows.filter((r) => r.id === id) : rows;
  if (!items.length)
    return id ? (
      <p>
        Equipment not found. <Link href="/equipment">All equipment</Link>
      </p>
    ) : null;
  return (
    <details className="card p-3 mb-3" open={!!id}>
      <summary className="cursor-pointer font-medium">
        Unassigned equipment · {items.length} awaiting site confirmation
      </summary>
      {items.map((r) => (
        <div className="mt-2 border-t border-line pt-2" key={r.id}>
          <Link
            className="text-primary font-semibold"
            href={"/equipment?id=" + r.id}
          >
            #{r.id} · {r.type}
          </Link>{" "}
          ·{" "}
          {[r.maker, r.model, r.ref && "Ref " + r.ref, r.location, r.area]
            .filter(Boolean)
            .join(" · ")}
          <p className="text-ink-2">
            {r.reason}. Retained for review and excluded from scheduling until a
            building is verified.
          </p>
        </div>
      ))}
    </details>
  );
}
