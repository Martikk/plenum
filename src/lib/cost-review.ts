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

/** Match explicit record references only. A note prompts review, never a posting. */
export function relatedDecisions(
  projects: {
    id: number;
    woIds: number[];
    register?: { id: number; state: string; text: string }[];
  }[],
  job: number,
  evidence: string,
) {
  const refs = new Set([
    String(job),
    ...Array.from(
      evidence.matchAll(/#(\d+)|\/\s*(\d+)\b/g),
      (m) => m[1] || m[2],
    ),
  ]);
  return projects
    .filter((p) => p.woIds.includes(job))
    .flatMap((p) =>
      (p.register ?? [])
        .filter((record) =>
          Array.from(record.text.matchAll(/#(\d+)\b/g)).some((m) =>
            refs.has(m[1]),
          ),
        )
        .map((record) => ({ ...record, projectId: p.id })),
    );
}
