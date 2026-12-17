import { createContext, createElement, useContext, useMemo, type ReactNode } from "react";
import { agentClipboardPrompt } from "../../api/agent-md.ts";
import type { ApiReview } from "../../api/types.ts";
import { resourceHref } from "../api.ts";
import { persistedStore } from "./storage.ts";

type Repo = Pick<ApiReview["repo"], "origin" | "root">;

/** encodeURIComponent, not URLSearchParams: some handlers read `+` as a plus sign. */
function deepLink(base: string, params: Record<string, string | null>): string {
  const query = Object.entries(params)
    .flatMap(([key, value]) => (value === null ? [] : [`${key}=${encodeURIComponent(value)}`]))
    .join("&");
  return query === "" ? base : `${base}?${query}`;
}

export const AGENT_TARGETS = {
  copy: { label: "Copy prompt", link: null },
  claude: {
    label: "Claude Code",
    link: (prompt: string, repo: Repo) =>
      deepLink("claude://code/new", { q: prompt, folder: repo.root }),
  },
  codex: {
    label: "Codex",
    link: (prompt: string, repo: Repo) =>
      deepLink("codex://threads/new", { prompt, path: repo.root }),
  },
  cursor: {
    label: "Cursor",
    link: (prompt: string) =>
      deepLink("cursor://anysphere.cursor-deeplink/prompt", { text: prompt }),
  },
  t3code: {
    label: "T3 Code",
    link: (prompt: string, repo: Repo) =>
      deepLink("t3code://new", { prompt, repo: repoSlug(repo.origin) }),
  },
} satisfies Record<
  string,
  { label: string; link: ((prompt: string, repo: Repo) => string) | null }
>;

export type AgentTargetId = keyof typeof AGENT_TARGETS;
export const AGENT_TARGET_IDS = Object.keys(AGENT_TARGETS) as AgentTargetId[];

const agentTargetStore = persistedStore<AgentTargetId>("comprehende.agent-target", (raw) =>
  raw !== null && Object.hasOwn(AGENT_TARGETS, raw) ? (raw as AgentTargetId) : "copy",
);

export function agentLink(target: AgentTargetId, prompt: string, repo: Repo): string | null {
  return AGENT_TARGETS[target].link?.(prompt, repo) ?? null;
}

/** `owner/name` from the last two path segments of a remote URL. Apps match it to a local clone. */
export function repoSlug(origin: string | null): string | null {
  const match =
    origin === null ? null : /[/:]([^/:]+)\/([^/]+?)(?:\.git)?\/?$/i.exec(origin.trim());
  return match === null ? null : `${match[1]}/${match[2]}`;
}

export function askAgentPrompt(target: "overview" | { group: string }, question?: string): string {
  const resource =
    target === "overview"
      ? ({ kind: "agent-md", target: "overview" } as const)
      : ({ kind: "agent-md", target: "group", group: target.group } as const);
  return agentClipboardPrompt(resourceHref(resource), question);
}

type AgentTargetContextValue = {
  target: AgentTargetId;
  setTarget: (target: AgentTargetId) => void;
  repo: ApiReview["repo"];
};

const AgentTargetContext = createContext<AgentTargetContextValue | null>(null);

export function AgentTargetProvider(props: { repo: ApiReview["repo"]; children: ReactNode }) {
  const target = agentTargetStore.use();
  const value = useMemo(
    () => ({ target, setTarget: agentTargetStore.set, repo: props.repo }),
    [target, props.repo],
  );
  return createElement(AgentTargetContext.Provider, { value }, props.children);
}

export function useAgentTarget(): AgentTargetContextValue {
  const value = useContext(AgentTargetContext);
  if (value === null) throw new Error("useAgentTarget must be used within AgentTargetProvider");
  return value;
}
