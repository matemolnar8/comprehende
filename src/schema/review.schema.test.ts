import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "vite-plus/test";
import { findPackageRoot } from "../package-root.ts";
import { reviewJsonSchema, reviewJsonSchemaText } from "./review.ts";
import { skillPaths } from "./skill-paths.ts";

describe("review JSON Schema", () => {
  it("matches the committed file", async () => {
    const committed = await readFile(skillPaths(findPackageRoot()).canonicalSchema, "utf8");
    assert.equal(committed, reviewJsonSchemaText());
  });

  it("has parts and no tickets property", () => {
    const schema = reviewJsonSchema();
    assert.ok(isRecord(schema.properties));
    assert.ok("parts" in schema.properties);
    assert.equal("tickets" in schema.properties, false);
  });
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
