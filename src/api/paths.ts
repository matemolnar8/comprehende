import { isSafeGroupId, isSourceSide } from "../schema/types.ts";
import type { FileSide } from "./types.ts";

export type ApiResource =
  | { kind: "review" }
  | { kind: "agent-md"; target: "overview" }
  | { kind: "agent-md"; target: "group"; group: string }
  | { kind: "hunks"; group: string }
  | { kind: "file"; path: string; side: FileSide }
  | { kind: "blame"; path: string; side: FileSide }
  | { kind: "image"; path: string; side: FileSide }
  | { kind: "patch"; path: string };

const SIDE_RESOURCE_KINDS = {
  images: "image",
  files: "file",
  blame: "blame",
} as const;

type SideSection = keyof typeof SIDE_RESOURCE_KINDS;

export const apiHref = (resource: ApiResource) => formatApiPath(resource, true);
/** Decoded relative path under the site root. Static hosts map encoded request URLs onto this. */
export const apiFsRel = (resource: ApiResource) => formatApiPath(resource, false);
/** Relative link from overview.md to a group file. Overview lives in api/agent, groups live in api/agent/groups. */
export const agentMdGroupHref = (group: string) => `groups/${encodeURIComponent(group)}.md`;

function formatApiPath(resource: ApiResource, encodeForUrl: boolean): string {
  const formatPath = (path: string) => {
    if (encodeForUrl) return path.split("/").map(encodeURIComponent).join("/");
    assertSafePath(path);
    return path;
  };

  const formatGroup = (groupId: string) => {
    if (encodeForUrl) return encodeURIComponent(groupId);
    // Valid group ids are lowercase ASCII slugs; still guard direct callers of `apiFsRel`.
    if (!isSafeGroupId(groupId)) throw new Error(`invalid group id: ${groupId}`);
    return groupId;
  };

  switch (resource.kind) {
    case "review":
      return "api/review.json";
    case "agent-md":
      if (resource.target === "overview") return "api/agent/overview.md";
      return `api/agent/groups/${formatGroup(resource.group)}.md`;
    case "hunks":
      return `api/hunks/${formatGroup(resource.group)}.json`;
    case "file":
      return `api/files/${resource.side}/${formatPath(resource.path)}.json`;
    case "blame":
      return `api/blame/${resource.side}/${formatPath(resource.path)}.json`;
    case "image":
      return `api/images/${resource.side}/${formatPath(resource.path)}`;
    case "patch":
      return `api/patches/${formatPath(resource.path)}.json`;
  }
}

function stripExtension(fileName: string, extension: string): string | undefined {
  if (!fileName.endsWith(extension) || fileName.length <= extension.length) return undefined;
  return fileName.slice(0, -extension.length);
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function joinSafeJsonPath(segments: string[]): string | undefined {
  const lastSegment = segments.at(-1);
  if (lastSegment === undefined) return undefined;

  const stem = stripExtension(lastSegment, ".json");
  if (stem === undefined) return undefined;

  const path = [...segments.slice(0, -1), stem].join("/");
  return isSafePath(path) ? path : undefined;
}

function isSideSection(section: string): section is SideSection {
  return section === "images" || section === "files" || section === "blame";
}

export function parseApiPath(pathname: string): ApiResource | undefined {
  const parts = pathname.split("/").filter(Boolean).map(decodeSegment);
  const [prefix, section, third, fourth] = parts;
  if (prefix !== "api" || section === undefined) return undefined;

  if (section === "review.json" && parts.length === 2) {
    return { kind: "review" };
  }

  if (section === "agent") {
    if (parts.length === 3 && third === "overview.md") {
      return { kind: "agent-md", target: "overview" };
    }
    if (parts.length === 4 && third === "groups" && fourth !== undefined) {
      const group = stripExtension(fourth, ".md");
      return group ? { kind: "agent-md", target: "group", group } : undefined;
    }
    return undefined;
  }

  if (section === "hunks" && parts.length === 3 && third !== undefined) {
    const group = stripExtension(third, ".json");
    return group ? { kind: "hunks", group } : undefined;
  }

  if (section === "patches" && parts.length >= 3) {
    const path = joinSafeJsonPath(parts.slice(2));
    return path ? { kind: "patch", path } : undefined;
  }

  if (isSideSection(section) && parts.length >= 4 && isSourceSide(third)) {
    const rest = parts.slice(3);
    const path = section === "images" ? rest.join("/") : joinSafeJsonPath(rest);
    if (!path || !isSafePath(path)) return undefined;

    return {
      kind: SIDE_RESOURCE_KINDS[section],
      path,
      side: third,
    };
  }

  return undefined;
}

export const isSafePath = (path: string) =>
  path.trim() !== "" &&
  !path.startsWith("/") &&
  !path.includes("\0") &&
  !path.split("/").includes("..");

export function assertSafePath(path: string): void {
  if (!isSafePath(path)) throw new Error(`invalid path: ${path}`);
}
