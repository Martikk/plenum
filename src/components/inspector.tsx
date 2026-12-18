"use client";
import { useRef, useEffect, useState } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { hasPerm } from "@/lib/perms";
export function Inspector({
  record,
  close,
}: {
  record: { href: string; title: string; sub: string };
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    s = useStore();
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const [path, params] = record.href.split("?"),
    id = Number(new URLSearchParams(params?.split("#")[0]).get("id"));
  const w =
    path === "/work-orders/view" && s.workOrders.find((x) => x.id === id);
  const p = path === "/projects" && s.projects.find((x) => x.id === id);
  const e = path === "/equipment" && s.equipment.find((x) => x.id === id);
  const b = path === "/buildings" && s.buildings.find((x) => x.id === id);
  const field =
    w && !w.closed && !w.voided
      ? {
          label: "Purchase order",
          value: w.po || "",
          save: (po: string) => s.updateWO(id, { po }),
        }
      : p
        ? {
            label: "Project name",
            value: p.name,
            save: (name: string) => s.saveProject({ ...p, name }),
          }
        : e
          ? {
              label: "Location",
              value: e.location || "",
              save: (location: string) =>
                s.saveRecord("equipment", { id, location }),
            }
          : b
            ? {
                label: "Building name",
                value: b.name,
                save: (name: string) => s.saveRecord("building", { id, name }),
              }
            : null;
  const [before] = useState(field?.value),
    [value, set] = useState(before || "");
  return (
    <dialog
      ref={dialog}
      onCancel={close}
      aria-label="Record preview"
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-md bg-surface text-ink backdrop:bg-black/40 p-6 space-y-5"
    >
      <div className="flex justify-between items-center">
        <span className="label">Record preview</span>
        <button onClick={close} className="btn">
          Close
        </button>
      </div>
      <h2 className="text-xl font-semibold">{record.title}</h2>
      <p className="text-ink-2">{record.sub}</p>
      {p && (
        <p>
          {p.woIds.length} linked orders · {p.milestones.length} milestones
        </p>
      )}
      {w && (
        <p>
          {w.roles.length} roles · {w.equipmentIds.length} units
        </p>
      )}
      {field && hasPerm(s, "office.records") && (
        <form
          className="space-y-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (before === field.value && value.trim()) {
              field.save(value.trim());
              close();
            }
          }}
        >
          <label>
            {field.label}
            <input
              className="field mt-2"
              maxLength={150}
              value={value}
              onChange={(ev) => set(ev.target.value)}
            />
          </label>
          {field.value !== before && (
            <p role="alert">Record changed. Reopen to review.</p>
          )}
          <button
            className="btn btn-primary"
            disabled={
              !value.trim() || value.trim() === before || field.value !== before
            }
          >
            Save changes
          </button>
        </form>
      )}
      <Link href={record.href} onClick={close} className="btn">
        Open full record →
      </Link>
    </dialog>
  );
}
