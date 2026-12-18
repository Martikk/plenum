// A WO number in a note is evidence of a link, not evidence of a posting.
export function projectLinks(projects: { id: number; woIds: number[] }[]) {
  const owners = new Map<number, Set<number>>();
  for (const p of projects)
    for (const id of p.woIds) {
      const ids = owners.get(id) ?? new Set<number>();
      ids.add(p.id);
      owners.set(id, ids);
    }
  return (job: number, reference: number) => {
    const source = owners.get(job),
      target = owners.get(reference);
    if (!source || !target || source.size !== 1 || target.size !== 1)
      return "Unresolved link";
    return source.has([...target][0]) ? "Same project" : "Transfer";
  };
}
