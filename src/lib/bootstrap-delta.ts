// Rebuild in authoritative server order. Never carry forward deleted or archived rows.
export function restoreCollections(
  payload: Record<string, unknown>,
  local: Record<string, unknown>,
  revision: string,
) {
  const keys = [
    "workOrders",
    "invoices",
    "equipment",
    "orgs",
    "buildings",
    "contracts",
    "people",
    "profiles",
    "projects",
  ];
  if (
    payload.baseRevision !== revision ||
    !payload.patch ||
    typeof payload.patch !== "object"
  )
    return false;
  const rebuilt: Record<string, unknown> = {};
  for (const [name, part] of Object.entries(payload.patch)) {
    const previous = local[name],
      fresh = payload[name];
    if (
      !keys.includes(name) ||
      !Array.isArray(previous) ||
      !Array.isArray(fresh) ||
      !Array.isArray(part?.order) ||
      !Array.isArray(part.reuse)
    )
      return false;
    const buckets = new Set(part.reuse);
    const byId = new Map(
      previous
        .filter((r) => !r._archived && buckets.has(r.id % 64))
        .map((r) => [r.id, r]),
    );
    for (const row of fresh) byId.set(row.id, row);
    const rows = part.order.map((id: number) => byId.get(id));
    if (
      rows.some((x: unknown) => !x) ||
      new Set(part.order).size !== rows.length
    )
      return false;
    rebuilt[name] = rows;
  }
  Object.assign(payload, rebuilt);
  delete payload.patch;
  delete payload.baseRevision;
  return true;
}
