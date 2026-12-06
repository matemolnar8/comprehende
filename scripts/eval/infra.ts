import * as z from "zod";

/** The agent CLIs a run spends: the producer's, and Muse for the grader. */
export const providerSchema = z.enum(["muse", "claude", "cursor"]);
export type Provider = z.infer<typeof providerSchema>;

/** A quota or login failure. Every later call to the same provider fails the same way. */
export const infraStopSchema = z.object({
  provider: providerSchema,
  kind: z.enum(["quota", "auth"]),
  error: z.string(),
});
export type InfraStop = z.infer<typeof infraStopSchema>;

/** Only a spent window. A bare 429 or rate limit can pass in seconds, so the producer's one retry takes it. */
const QUOTA = /quota exhausted|usage limit|(?:5|five)-hour limit|hit your limit/i;
const AUTH =
  /authentication required|authentication_error|not logged in|please (?:run \/)?log ?in|login required|invalid api key|token (?:has )?expired|unauthori[sz]ed|API error 401|status 401/i;

/** Reads the error of a failed agent run. Call it only on a failed run: success text can quote these words. */
export function classifyInfraError(provider: Provider, error: string): InfraStop | undefined {
  if (QUOTA.test(error)) {
    return { provider, kind: "quota", error };
  }
  if (AUTH.test(error)) {
    return { provider, kind: "auth", error };
  }
  return undefined;
}

/** The stderr line that names a quota or login failure, else the last line that `fallback` keeps. */
export function errorLine(
  stderr: string,
  fallback: (line: string) => boolean = () => true,
): string | undefined {
  const lines = stderr
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  const line =
    lines.find((item) => QUOTA.test(item) || AUTH.test(item)) ?? lines.findLast(fallback);
  return line?.slice(-500);
}

const NAMES: Record<Provider, string> = {
  muse: "Muse",
  claude: "Claude Code",
  cursor: "Cursor",
};

/** What the person who ran the eval does next. */
export function infraAdvice(stop: InfraStop, museApiKey: boolean): string {
  const name = NAMES[stop.provider];
  if (stop.provider === "muse") {
    if (stop.kind === "auth") {
      return museApiKey
        ? "Muse rejected MUSE_CODE_API_KEY. Check the key, or drop --use-api-key to use the muse login."
        : "The muse login does not work. Run `muse login`, or rerun with --use-api-key.";
    }
    return museApiKey
      ? "MUSE_CODE_API_KEY hit a Muse quota. Check the key's billing, or wait and rerun."
      : "The Muse subscription quota is exhausted. Rerun with --use-api-key (pay as you go), or wait for the reset (`muse usage` shows when).";
  }
  if (stop.kind === "auth") {
    return stop.provider === "claude"
      ? "The Claude Code login does not work. Run `claude`, log in with /login, then rerun."
      : "The Cursor login does not work. Run `cursor-agent login`, then rerun.";
  }
  return `${name} hit its usage limit. Wait for the reset, or pick another --producer-model.`;
}

export function formatInfraStop(stop: InfraStop, museApiKey: boolean, skipped: number): string {
  const what = stop.kind === "quota" ? "quota or usage limit" : "login failure";
  return [
    `STOPPED: ${NAMES[stop.provider]} ${what}. ${skipped} trials did not start.`,
    `  error: ${stop.error.split("\n")[0]?.slice(0, 300) ?? ""}`,
    `  ${infraAdvice(stop, museApiKey)}`,
  ].join("\n");
}
