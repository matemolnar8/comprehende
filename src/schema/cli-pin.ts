export const cliPin = (version: string) => `npx comprehende@${version}`;

/** Sentence in SKILL.md that `scripts/install-local-skill.ts` rewrites for local dev installs. */
export const SKILL_UPDATE_HINT =
  "Show `npx skills update` as an option they can run. Do not run that command. Wait for them to continue with this pin, or to update and start this skill again.";

const PIN = /npx comprehende@([^\s`]+)/g;

export const listedCliPins = (markdown: string) =>
  [...markdown.matchAll(PIN)].map((match) => match[1] ?? "");

export const applyCliPin = (markdown: string, version: string) =>
  markdown.replace(PIN, cliPin(version));

/** Rewrite every `npx comprehende@…` invocation to `command`. */
export const replaceCliPin = (markdown: string, command: string) => markdown.replace(PIN, command);

export function cliPinErrors(markdown: string, version: string): string[] {
  const pins = listedCliPins(markdown);
  if (pins.length === 0) return [`SKILL.md must pin ${cliPin(version)}`];

  const mismatched = [...new Set(pins.filter((pin) => pin !== version))];
  return mismatched.map(
    (pin) => `SKILL.md pins npx comprehende@${pin}, package.json version is ${version}`,
  );
}
