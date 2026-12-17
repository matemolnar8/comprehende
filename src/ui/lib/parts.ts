export const PART_PALETTE_SIZE = 6;

export type PartGroup = {
  id: string;
  part?: string;
  suggestedOrder?: number;
  dependsOn?: readonly string[];
};

export type Part = {
  colorIndex: number;
  title?: string;
  groupIds: string[];
};

export function partSummary(
  listed: readonly { name: string; summary: string }[] | undefined,
  name: string | undefined,
): string | undefined {
  return name === undefined ? undefined : listed?.find((part) => part.name === name)?.summary;
}

export function groupParts(groups: readonly PartGroup[]): Part[] {
  const byId = new Map(groups.map((group, index) => [group.id, { group, index }] as const));
  const orderOf = (id: string) => {
    const entry = byId.get(id);
    return entry?.group.suggestedOrder ?? entry?.index ?? 0;
  };
  const sortIds = (ids: string[]) => {
    const idSet = new Set(ids);
    const remaining = new Set(ids);
    const indegree = new Map(
      ids.map((id) => [
        id,
        (byId.get(id)?.group.dependsOn ?? []).filter((dep) => idSet.has(dep)).length,
      ]),
    );
    const byOrder = (a: string, b: string) => orderOf(a) - orderOf(b) || a.localeCompare(b);
    const out: string[] = [];
    while (remaining.size > 0) {
      const pick = [...remaining].filter((id) => (indegree.get(id) ?? 0) === 0).sort(byOrder)[0];
      if (pick === undefined) {
        out.push(...[...remaining].sort(byOrder));
        break;
      }
      out.push(pick);
      remaining.delete(pick);
      for (const id of remaining) {
        if ((byId.get(id)?.group.dependsOn ?? []).includes(pick)) {
          indegree.set(id, Math.max(0, (indegree.get(id) ?? 1) - 1));
        }
      }
    }
    return out;
  };
  if (!groups.some((group) => group.part !== undefined)) {
    return [{ colorIndex: 0, groupIds: sortIds(groups.map((group) => group.id)) }];
  }
  const buckets = new Map<string, string[]>();
  for (const group of groups) {
    const key = group.part ?? `\0${group.id}`;
    const list = buckets.get(key) ?? [];
    list.push(group.id);
    buckets.set(key, list);
  }
  const parts = [...buckets.entries()]
    .map(([key, groupIds]) => {
      const ids = sortIds(groupIds);
      return {
        title: key.startsWith("\0") ? undefined : key,
        groupIds: ids,
        minOrder: Math.min(...groupIds.map(orderOf)),
        sortKey: ids[0] ?? "",
      };
    })
    .sort(
      (a, b) =>
        a.minOrder - b.minOrder || (a.title ?? a.sortKey).localeCompare(b.title ?? b.sortKey),
    );
  return parts.map((part, index) => ({
    colorIndex: index % PART_PALETTE_SIZE,
    groupIds: part.groupIds,
    ...(part.title !== undefined ? { title: part.title } : {}),
  }));
}

export function groupOrderIndex(parts: readonly Part[], id: string): number {
  const index = parts.flatMap((part) => part.groupIds).indexOf(id);
  return index === -1 ? 0 : index + 1;
}

export function colorIndexByGroupId(parts: readonly Part[]): Map<string, number> {
  return new Map(
    parts.flatMap((part) => part.groupIds.map((id) => [id, part.colorIndex] as const)),
  );
}

export function partColor(colorIndex: number): string {
  return `var(--strand-${colorIndex % PART_PALETTE_SIZE})`;
}

export function isMixedReview(parts: readonly Part[]): boolean {
  return parts.length > 1;
}

export type StoryGroup = { id: string; title: string; dependsOn?: readonly string[] };
export type StoryHop = { id: string; title: string };
export type StoryNav = { dependsOn: StoryHop[]; dependents: StoryHop[] };

export function storyNav(groups: readonly StoryGroup[], groupId: string): StoryNav {
  const byId = new Map(groups.map((group) => [group.id, group]));
  const group = byId.get(groupId);
  if (group === undefined) return { dependsOn: [], dependents: [] };
  const hop = (id: string) => {
    const found = byId.get(id);
    return found === undefined ? [] : [{ id, title: found.title }];
  };
  return {
    dependsOn: (group.dependsOn ?? []).flatMap(hop),
    dependents: groups.flatMap((candidate) =>
      (candidate.dependsOn ?? []).includes(groupId) ? hop(candidate.id) : [],
    ),
  };
}
