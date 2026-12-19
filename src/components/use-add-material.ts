"use client";
import { nextMaterialNumber } from "@/lib/po-number";
import { useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { reserveMaterialNumber } from "@/lib/api";

import type { MaterialEntry } from "@/lib/types";

export function useAddMaterial(wo: number) {

  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  async function add(line: Omit<MaterialEntry, "id">, quoted = false, issuePO = false) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    fail("");
    try {
      const id = !quoted && line.status!=="Taken from Truck" ? await reserveMaterialNumber(wo) : undefined;
      const state = useStore.getState();
      const job = state.workOrders.find((j) => j.id === wo);
      if (!job || job.closed || job.voided || (!quoted && job.kind !== "WO"))
        throw new Error();
      if (
        id &&
        state.workOrders.some((w) =>
          w.materials.some(
            (m) => m.id === id || m.orderRef?.trim() === String(id),
          ),
        )
      )
        throw new Error();
      if(issuePO && !quoted){
        const number=id??nextMaterialNumber(new Set(state.workOrders.flatMap(j=>j.materials.flatMap(m=>[m.id,Number(m.orderRef)]))));
        state.addMaterial(wo,{...line,orderRef:String(number)},false,number);
      }else state.addMaterial(wo, line, quoted, id);
      const key = quoted ? "quotedMaterials" : "materials";
      if (
        useStore.getState().workOrders.find((w) => w.id === wo)?.[key]
          .length !==
        job[key].length + 1
      )
        throw new Error();
      return true;
    } catch {
      fail(
        "Could not add the material. Check the work order and connection, then retry.",
      );
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { add, busy, error };
}
