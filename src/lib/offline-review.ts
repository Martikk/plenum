type Row = Record<string, unknown>;
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export type Clash = {
  field: string;
  id?: number;
  mine: unknown;
  office: unknown;
};
export function conflicts(base: object, mine: object, office: object) {
  const keys = new Set([
    ...Object.keys(base),
    ...Object.keys(mine),
    ...Object.keys(office),
  ]);
  const result: Clash[] = [];
  const check = (
    field: string,
    b: unknown,
    m: unknown,
    o: unknown,
    id?: number,
  ) => {
    if (!same(m, b) && !same(o, b) && !same(m, o))
      result.push({ field, id, mine: m, office: o });
  };
  for (const field of keys) {
    if (
      ["_v", "_archived", "history", "updatedAt", "updatedBy"].includes(field)
    )
      continue;
    const [b, m, o] = [base, mine, office].map((x) => (x as Row)[field]);
    if (
      ["time", "materials", "quotedTime", "quotedMaterials", "roles"].includes(
        field,
      )
    ) {
      const [before, local, remote] = [b, m, o].map(
        (x) =>
          new Map<number, Row>(
            (Array.isArray(x) ? x : []).map((r) => [r.id, r]),
          ),
      );
      for (const id of new Set([
        ...before.keys(),
        ...local.keys(),
        ...remote.keys(),
      ]))
        check(field, before.get(id), local.get(id), remote.get(id), id);
    } else check(field, b, m, o);
  }
  return result;
}
export function resolve<T extends object>(
  merged: T,
  items: Clash[],
  useOffice: boolean,
) {
  const out: Row = structuredClone(merged) as Row;
  for (const c of items) {
    const chosen = useOffice ? c.office : c.mine;
    if (c.id === undefined) {
      out[c.field] = chosen;
      continue;
    }
    const rows = (out[c.field] ?? []) as { id: number }[];
    out[c.field] = [
      ...rows.filter((x) => x.id !== c.id),
      ...(chosen ? [chosen] : []),
    ];
  }
  return out as T;
}
