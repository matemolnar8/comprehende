import { isSourceSide } from "../schema/types.ts";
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

export function apiHref(resource: ApiResource): string {
  return apiRel(resource, true);
}

/** Decoded relative path under the site root. Static hosts map encoded request URLs onto this. */
export function apiFsRel(resource: ApiResource): string {
  return apiRel(resource, false);
}

/** Relative link from overview.md to a group file. Overview lives in api/agent, groups live in api/agent/groups. */
export function agentMdGroupHref(group: string): string {
  return `groups/${encodeURIComponent(group)}.md`;
}

function apiRel(resource: ApiResource, encoded: boolean): string {
  const filePath = (path: string): string => (encoded ? encodeFilePath(path) : path);
  const group = (id: string): string => (encoded ? encodeURIComponent(id) : groupFileName(id));
  switch (resource.kind) {
    case "review":
      return "api/review.json";
    case "agent-md":
      return resource.target === "overview"
        ? "api/agent/overview.md"
        : `api/agent/groups/${group(resource.group)}.md`;
    case "hunks":
      return `api/hunks/${group(resource.group)}.json`;
    case "file":
      return `api/files/${resource.side}/${filePath(resource.path)}.json`;
    case "blame":
      return `api/blame/${resource.side}/${filePath(resource.path)}.json`;
    case "image":
      return `api/images/${resource.side}/${filePath(resource.path)}`;
    case "patch":
      return `api/patches/${filePath(resource.path)}.json`;
  }
}

export function parseApiPath(pathname: string): ApiResource | undefined {
  const parts = pathname
    .split("/")
    .filter((part) => part !== "")
    .map(decodeSegment);
  if (parts[0] !== "api" || parts[1] === undefined) {
    return undefined;
  }
  if (parts[1] === "review.json" && parts.length === 2) {
    return { kind: "review" };
  }
  if (parts[1] === "agent") {
    if (parts.length === 3 && parts[2] === "overview.md") {
      return { kind: "agent-md", target: "overview" };
    }
    if (parts.length === 4 && parts[2] === "groups" && parts[3] !== undefined) {
      const group = mdStem(parts[3]);
      if (group === undefined) {
        return undefined;
      }
      return { kind: "agent-md", target: "group", group };
    }
    return undefined;
  }
  if (parts[1] === "hunks" && parts.length === 3 && parts[2] !== undefined) {
    const group = jsonStem(parts[2]);
    if (group === undefined) {
      return undefined;
    }
    return { kind: "hunks", group };
  }
  if (parts[1] === "images" && parts.length >= 4 && parts[2] !== undefined) {
    const side = parts[2];
    if (!isSourceSide(side)) {
      return undefined;
    }
    const path = parts.slice(3).join("/");
    if (!isSafePath(path)) {
      return undefined;
    }
    return { kind: "image", path, side };
  }
  if (parts[1] === "patches" && parts.length >= 3) {
    const rest = parts.slice(2);
    const last = rest.at(-1);
    const stem = last === undefined ? undefined : jsonStem(last);
    if (stem === undefined) {
      return undefined;
    }
    rest[rest.length - 1] = stem;
    const path = rest.join("/");
    if (!isSafePath(path)) {
      return undefined;
    }
    return { kind: "patch", path };
  }
  if (
    (parts[1] === "files" || parts[1] === "blame") &&
    parts.length >= 4 &&
    parts[2] !== undefined
  ) {
    const side = parts[2];
    if (!isSourceSide(side)) {
      return undefined;
    }
    const rest = parts.slice(3);
    const last = rest.at(-1);
    const stem = last === undefined ? undefined : jsonStem(last);
    if (stem === undefined) {
      return undefined;
    }
    rest[rest.length - 1] = stem;
    const path = rest.join("/");
    if (!isSafePath(path)) {
      return undefined;
    }
    return { kind: parts[1] === "files" ? "file" : "blame", path, side };
  }
  return undefined;
}

/**
 * A group id as one file name on any OS. Escaping `/` and `\` keeps an id such as `../x` inside
 * the export folder, and escaping a `%` that looks like an escape keeps `a/b` and `a%2Fb` apart.
 * A static host decodes the request, so a group whose id has an escaped character does not load.
 */
function groupFileName(id: string): string {
  // oxlint-disable-next-line no-control-regex -- control characters are not valid in file names
  return id.replace(/%(?=[0-9a-f]{2})|[/\\:*?"<>|\u0000-\u001f]/gi, percentEncode);
}

/** `encodeURIComponent` leaves `*` as it is, so every matched ASCII character is encoded here. */
function percentEncode(char: string): string {
  return `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`;
}

function encodeFilePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function jsonStem(file: string): string | undefined {
  return stem(file, ".json");
}

function mdStem(file: string): string | undefined {
  return stem(file, ".md");
}

function stem(file: string, ext: string): string | undefined {
  if (!file.endsWith(ext)) {
    return undefined;
  }
  const bare = file.slice(0, -ext.length);
  return bare === "" ? undefined : bare;
}

export function isSafePath(path: string): boolean {
  return (
    path.trim() !== "" &&
    !path.startsWith("/") &&
    !path.includes("\0") &&
    !path.split("/").includes("..")
  );
}

export function assertSafePath(path: string): void {
  if (!isSafePath(path)) {
    throw new Error(`invalid path: ${path}`);
  }
}
