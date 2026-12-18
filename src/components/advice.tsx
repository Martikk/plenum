"use client";
import { apiEnabled, archiveEstimate } from "@/lib/api";
import { hasPerm } from "@/lib/perms";
import { useMemo, useState, useEffect } from "react";
import Link from "next/link";
import type { Role, WorkOrder, Person } from "@/lib/types";
import { useStore } from "@/lib/store";
import { money2 } from "@/lib/logic";
import { candidates, estimate } from "@/lib/advice";

export function MatchTech({
  staff,
  role,
  date,
  hours,
  pick,
}: {
  staff: Person[];
  role: Role;
  date: string;
  hours: number;
  pick: (pid: string, date: string, time: string) => void;
}) {
  const s = useStore();
  const [travel, buffer] = useState(0);
  const top = candidates(
    role,
    staff,
    s.workOrders,
    s.timeOff,
    s.projects,
    date,
    hours,
    new Date(),
    travel,
  );
  return (
    <div className="col-span-2 space-y-1">
      <strong>Suggested technicians</strong>
      <p className="label">
        Skills and earliest day first. Past assignments can break ties. Choose
        to fill the form.
      </p>
      <label className="text-xs">
        Travel buffer between visits{" "}
        <select
          className="field !w-auto"
          value={travel}
          onChange={(e) => buffer(+e.target.value)}
        >
          {[0, 15, 30, 45, 60, 90].map((n) => (
            <option key={n} value={n}>
              {n} min
            </option>
          ))}
        </select>
      </label>
      {top.map(
        ({ p, day, time, matched, missing, load, experience, familiar }, i) => (
          <button
            key={p.id}
            type="button"
            className="text-left w-full p-2 rounded-md bg-sunken hover:bg-primary-soft"
            onClick={() => pick(String(p.id), day, time)}
          >
            <span className="font-semibold">
              {i + 1}. {p.name}
            </span>{" "}
            · {day.slice(5)} {time}
            <span className="block text-ink-2">
              {familiar > 0 && (
                <span className="block">
                  {familiar} previous jobs on this equipment
                </span>
              )}
              {experience > 0 && (
                <span className="block text-primary">
                  Historical match · trained on {experience} completed
                  assignments
                </span>
              )}
              {matched.join(", ") || "Availability"} · {load.toFixed(1)}h booked
              {missing.length ? " · Missing " + missing.join(", ") : ""}
            </span>
          </button>
        ),
      )}
      {!top.length && (
        <p>
          No eligible opening in the next seven days, weekdays 08:00–16:00.
          Review manually.
        </p>
      )}
    </div>
  );
}
export function QuoteHint({
  w,
  onChoosePrice,
}: {
  w: WorkOrder;
  onChoosePrice?: (price: number) => void;
}) {
  const s = useStore();
  const [archive, received] = useState<{
    key: string;
    result: ReturnType<typeof estimate>;
  }>();
  const key = JSON.stringify([
    w.id,
    w.customerRequest,
    w.workRecommended,
    w.equipmentIds,
  ]);
  const enabled = apiEnabled && hasPerm(s, "office.records");
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    const timer = setTimeout(
      () =>
        archiveEstimate(w.id)
          .then((result) => {
            if (current) received({ key, result });
          })
          .catch(() => {
            if (current) received(undefined);
          }),
      700,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [w.id, enabled, key]);
  const full = enabled && archive?.key === key ? archive.result : undefined;
  const { matches, price, hours, priceModel, hoursModel } = useMemo(
    () => full ?? estimate(w, s),
    [full, w, s],
  );
  const amounts = matches.map((x) => x.price);
  return (
    <div className="w-full rounded-lg bg-sunken p-3 text-ink-2 text-sm space-y-2">
      <div className="flex flex-wrap gap-2 items-center">
        <strong>Historical estimate</strong>
        <span className="text-xs">
          {full ? "Includes archive · saved scope" : "Loaded records only"}
        </span>
        {price != null && (
          <>
            <span className="num text-lg">{money2(price)}</span>
            {hours != null && <span>{hours.toFixed(1)} h</span>}
            {onChoosePrice && (
              <button
                type="button"
                className="btn btn-sm ml-auto"
                onClick={() => onChoosePrice(price)}
              >
                Fill price for review
              </button>
            )}
          </>
        )}
      </div>
      <p>
        {price == null
          ? "Need at least 3 comparable records. Try adding equipment and work details."
          : money2(Math.min(...amounts)) +
            " – " +
            money2(Math.max(...amounts)) +
            " before tax · " +
            (priceModel ? "Closest examples · " : "Median of ") +
            matches.length +
            " similar records. Check scope and current rates."}
      </p>
      {(priceModel || hoursModel) && (
        <div className="border-t border-line pt-2 text-xs">
          {[
            ["Price", priceModel],
            ["Hours", hoursModel],
          ].map(([label, m]) =>
            m && typeof m === "object" && m.baseline > 0 ? (
              <p key={String(label)} className="font-medium">
                {String(label)} ·{" "}
                {Math.abs(100 * (1 - m.error / m.baseline)).toFixed(1)}%{" "}
                {m.error <= m.baseline ? "lower" : "higher"} test error than the
                median.{" "}
                {m.heldOut < 10 ? "Small test sample. Verify manually." : ""}
              </p>
            ) : null,
          )}
          {priceModel?.low != null && (
            <p>
              Price range {money2(priceModel.low)} – {money2(priceModel.high)} ·
              based on the 80th percentile of past absolute errors
            </p>
          )}
          {hoursModel?.low != null && (
            <p>
              Hours range {hoursModel.low.toFixed(1)} –{" "}
              {hoursModel.high.toFixed(1)}
            </p>
          )}
          {priceModel && (
            <p>
              Price model · {priceModel.count} records · Average error on{" "}
              {priceModel.heldOut} newer examples {money2(priceModel.error)} vs{" "}
              {money2(priceModel.baseline)} using the training median.
            </p>
          )}
          {hoursModel && (
            <p>
              Hours model · {hoursModel.count} records · Average error on{" "}
              {hoursModel.heldOut} newer examples {hoursModel.error.toFixed(1)}{" "}
              h vs {hoursModel.baseline.toFixed(1)} h using the training median.
            </p>
          )}
        </div>
      )}
      {!!matches.length && (
        <details>
          <summary className="cursor-pointer">
            Compare source records ({matches.length})
          </summary>
          {matches.map((m) => (
            <Link
              key={m.id}
              className="block py-1 hover:underline"
              href={"/work-orders/view?id=" + m.id}
            >
              #{m.id} · {m.completed ? "Invoiced work" : "Approved quote"} ·{" "}
              {money2(m.price)} · {m.common.slice(0, 4).join(", ")}
            </Link>
          ))}
        </details>
      )}
    </div>
  );
}
