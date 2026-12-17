"use client";
import { useMemo } from "react";
import { useStore } from "@/lib/store";

/** M-656: suggestions for city fields, so the City filters aren't split by spelling variants. Lower Mainland and other
 *  common BC municipalities, plus every city already on a building or customer. Rendered once by the shell. */
const BC = ["Abbotsford", "Anmore", "Belcarra", "Bowen Island", "Burnaby", "Chilliwack", "Coquitlam", "Delta", "Kamloops", "Kelowna", "Langley",
  "Lions Bay", "Maple Ridge", "Mission", "Nanaimo", "New Westminster", "North Vancouver", "Pitt Meadows", "Port Coquitlam", "Port Moody",
  "Prince George", "Richmond", "Squamish", "Surrey", "Tsawwassen", "Vancouver", "Vernon", "Victoria", "West Vancouver", "Whistler", "White Rock"];
export const CITY_LIST_ID = "plenum-cities";
export function CityList() {
  const buildings = useStore((s) => s.buildings); const orgs = useStore((s) => s.orgs);
  const all = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of [...BC, ...buildings.map((b) => b.city), ...orgs.map((o) => o.mail?.city)]) { const t = (c ?? "").trim(); if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t); }
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }, [buildings, orgs]);
  return <datalist id={CITY_LIST_ID}>{all.map((c) => <option key={c} value={c} />)}</datalist>;
}
