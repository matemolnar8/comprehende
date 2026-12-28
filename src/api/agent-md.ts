import { SOURCE_HREF_PREFIX, sourceUrl } from "../schema/source.ts";
import { padIndex, sizeLabel, type Attention, type Source } from "../schema/types.ts";
import { agentMdGroupHref, type ApiResource } from "./paths.ts";
import type { ApiReview } from "./types.ts";

export const AGENT_MD_MEDIA_TYPE = "text/markdown; charset=utf-8";
type AgentMdResource = Extract<ApiResource, { kind: "agent-md" }>;

export function agentClipboardPrompt(url: string, question?: string): string {
  const suffix = question === undefined ? "" : `: ${question}`;
  return `Answer the following questions by using ${url}${suffix}`;
}

export function agentMd(review: ApiReview, resource: AgentMdResource): string | null {
  const text =
    resource.target === "overview" ? overviewAgentMd(review) : groupAgentMd(review, resource.group);
  return text === null ? null : resolveCitations(text, review.document.sources ?? []);
}

const CITATION = new RegExp(
  `\\[([^\\]]*)\\]\\(\\s*${SOURCE_HREF_PREFIX}([^)\\s]+)(?:\\s+"[^"]*")?\\s*\\)`,
  "g",
);

/** A `[text](source:id)` link works only in this UI. The agent gets the source URL, or the text alone. */
export function resolveCitations(text: string, sources: readonly Source[]): string {
  return text.replaceAll(CITATION, (match, label: string, id: string) => {
    const found = sources.find((source) => source.id === id);
    if (found === undefined) return match;
    const url = sourceUrl(found);
    return url === undefined ? label : `[${label}](${url})`;
  });
}

function listBlock(heading: string, items: readonly string[]): string | null {
  if (items.length === 0) return null;
  return [heading, ...items.map((item) => `- ${item}`)].join("\n");
}

function attentionBlock(attention: Attention | undefined): string | null {
  if (!attention) return null;
  return `Attention (${attention.kind}):\n${attention.note}`;
}

function dependsOnBlock(review: ApiReview, dependsOn: readonly string[]): string | null {
  const lines = dependsOn.map((dependencyId) => {
    const groupIndex = review.groups.findIndex((group) => group.id === dependencyId);
    const group = review.groups[groupIndex];
    if (!group) throw new Error(`unknown dependsOn group "${dependencyId}"`);
    return `${padIndex(groupIndex + 1)} ${group.title} (\`${dependencyId}\`)`;
  });
  return listBlock("Depends on:", lines);
}

function formatSourceLine(source: Source): string {
  const url = sourceUrl(source);
  const gistPart = source.gist ? ` ${source.gist}` : "";
  const urlPart = url ? `\n  ${url}` : "";
  return `${source.kind} ${source.label}${gistPart}${urlPart}`;
}

function coverageWarningBlock(review: ApiReview): string | null {
  const warnings: string[] = [];
  if (review.coverage.unassignedCount > 0) {
    warnings.push(
      `Unassigned live hunks: ${review.coverage.unassignedCount}. They are in git and in no group.`,
    );
  }
  if (review.coverage.staleCount > 0) {
    warnings.push(
      `Stale hunk refs: ${review.coverage.staleCount}. Live git wins. The pointer is flagged, not replaced.`,
    );
  }
  return warnings.length > 0 ? warnings.join("\n") : null;
}

function stepsBlock(review: ApiReview, kind: "overview" | "group"): string {
  const { mergeBaseSha, headSha } = review.resolved;
  const isOverview = kind === "overview";

  const step2 = isOverview
    ? [
        "2. Choose the relevant review concerns.",
        "   Read Review concerns. Fetch a concern file only when that concern is relevant to the question.",
        "   Done when every concern the question touches has its markdown loaded.",
      ]
    : [
        "2. Load the hunks.",
        "   A hunk ref is a pointer into the live git diff at the pinned SHAs.",
        "   `<path>` and `<dir>/` name every change there. `<path>@<old>+<new>` names the hunk that starts at those base and head lines.",
        `   At the root of the repository, run \`git diff --find-renames --find-copies ${mergeBaseSha} ${headSha} -- <paths>\` once, with the path of every hunk ref and the old path of every renamed or copied file.`,
        "   Done when every hunk ref has a matching live hunk.",
      ];

  const subject = isOverview ? "change" : "review concern";
  const step3Lead = isOverview ? "Follow those files." : "Read those hunks.";

  return [
    "## Steps",
    "",
    `When no question follows this paste, explain this ${subject}.`,
    "",
    "1. Resolve the pinned SHAs.",
    `   Run \`git cat-file -t ${mergeBaseSha}\` and \`git cat-file -t ${headSha}\` in this repository.`,
    "   Done when both print `commit`.",
    "",
    ...step2,
    "",
    "3. Answer from live git.",
    `   ${step3Lead} Use the why and the what as interpretation. Live git wins when they disagree.`,
    "   When you show code, quote the live git lines.",
    "   Done when the answer quotes the live code.",
  ].join("\n");
}

function overviewAgentMd(review: ApiReview): string {
  const sources = (review.document.sources ?? []).map(formatSourceLine);

  const concerns = review.groups.map((group, index) => {
    const href = agentMdGroupHref(group.id);
    return joinBlocks([
      `### ${padIndex(index + 1)} ${group.title} (\`${group.id}\`)`,
      group.summary,
      attentionBlock(group.attention),
      listBlock("Questions:", group.questions),
      dependsOnBlock(review, group.dependsOn),
      `[${href}](${href})`,
    ]);
  });

  return joinBlocks([
    "Answer questions about this git change.",
    stepsBlock(review, "overview"),
    pinBlock(review, { commits: true }),
    listBlock("Sources:", sources),
    coverageWarningBlock(review),
    `The title:\n\n${review.document.title}`,
    review.document.why !== undefined ? `The why:\n\n${review.document.why}` : null,
    `The what (${sizeLabel(review.document.size)}):\n\n${review.document.summary}`,
    listBlock("Things to check:", review.document.lookFor ?? []),
    ["## Review concerns", ...concerns].join("\n\n"),
  ]);
}

function groupAgentMd(review: ApiReview, groupId: string): string | null {
  const groupIndex = review.groups.findIndex((group) => group.id === groupId);
  const group = review.groups[groupIndex];
  const docGroup = review.document.groups.find((entry) => entry.id === groupId);
  if (group === undefined || docGroup === undefined) return null;

  const hunkRefsBlock =
    docGroup.hunkRefs.length === 0
      ? "Hunk refs for this concern:\n(none)"
      : listBlock("Hunk refs for this concern:", docGroup.hunkRefs);

  const renames = review.files.flatMap(({ oldPath, path }) =>
    oldPath !== undefined && group.files.includes(path) ? [`${oldPath} -> ${path}`] : [],
  );

  const staleWarning =
    group.staleCount > 0
      ? `Stale hunk refs in this concern: ${group.staleCount}. Live git wins. The pointer is flagged, not replaced.`
      : null;

  return joinBlocks([
    "Answer questions about this review concern.",
    stepsBlock(review, "group"),
    pinBlock(review, { commits: false }),
    `Review concern ${padIndex(groupIndex + 1)} of ${padIndex(review.groups.length)}: ${group.title} (\`${group.id}\`)`,
    group.part !== undefined ? `Part: ${group.part}` : null,
    group.why !== undefined ? `The why:\n\n${group.why}` : null,
    "The what:",
    group.summary,
    attentionBlock(group.attention),
    listBlock("Questions:", group.questions),
    dependsOnBlock(review, group.dependsOn),
    hunkRefsBlock,
    listBlock("Renamed or copied files:", renames),
    staleWarning,
  ]);
}

/** The repository and the pinned SHAs, so an agent reads the same live git the user read. */
export function pinBlock(
  review: Pick<ApiReview, "repo" | "resolved" | "commits">,
  options: { commits: boolean },
): string {
  const { mergeBaseSha, headSha, baseRef, headRef } = review.resolved;
  const originLine = review.repo.origin !== null ? `\nOrigin: ${review.repo.origin}` : "";
  const commitsBlock = options.commits
    ? listBlock(
        "Commits:",
        review.commits.map((commit) => `${commit.shortSha} ${commit.subject}`),
      )
    : null;

  return joinBlocks([
    "## Pin",
    `Repository: ${review.repo.name}${originLine}`,
    `base (merge-base)  ${mergeBaseSha}`,
    `head               ${headSha}`,
    `Named refs at pin: ${baseRef} ... ${headRef}`,
    "The whole diff:",
    `git diff --find-renames --find-copies ${mergeBaseSha} ${headSha}`,
    commitsBlock,
  ]);
}

export function joinBlocks(parts: Array<string | null | undefined>): string {
  return parts.filter((part): part is string => Boolean(part)).join("\n\n");
}
