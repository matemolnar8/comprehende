import assert from "node:assert/strict";
import fc from "fast-check";
import { describe, it } from "vite-plus/test";
import { apiHref, isSafePath, parseApiPath, type ApiResource } from "./paths.ts";

const groupIdArb = fc
  .array(
    fc.string({ unit: fc.constantFrom("a", "b", "c", "1", "2"), minLength: 1, maxLength: 6 }),
    { minLength: 1, maxLength: 3 },
  )
  .map((parts) => parts.join("-"))
  .filter((id) => !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(id));

const safeSegmentArb = fc
  .string({
    unit: fc.constantFrom("a", "b", "0", "-", "_", ".", " ", "#", "%", "é"),
    minLength: 1,
    maxLength: 10,
  })
  .filter((s) => s.trim() !== "" && s !== ".." && !s.includes("/") && !s.includes("\0"));

const safePathArb = fc
  .array(safeSegmentArb, { minLength: 1, maxLength: 4 })
  .map((parts) => parts.join("/"));

const sideArb = fc.constantFrom<"old" | "new">("old", "new");

const resourceArb: fc.Arbitrary<ApiResource> = fc.oneof(
  fc.constant<ApiResource>({ kind: "review" }),
  fc.constant<ApiResource>({ kind: "agent-md", target: "overview" }),
  groupIdArb.map<ApiResource>((group) => ({ kind: "agent-md", target: "group", group })),
  groupIdArb.map<ApiResource>((group) => ({ kind: "hunks", group })),
  fc.record({ kind: fc.constant<"file">("file"), path: safePathArb, side: sideArb }),
  fc.record({ kind: fc.constant<"blame">("blame"), path: safePathArb, side: sideArb }),
  fc.record({ kind: fc.constant<"image">("image"), path: safePathArb, side: sideArb }),
  fc.record({ kind: fc.constant<"patch">("patch"), path: safePathArb }),
);

describe("API path round-trip and safety properties", () => {
  it("parseApiPath inverts apiHref for every ApiResource kind and safe path", () => {
    fc.assert(
      fc.property(resourceArb, (resource) => {
        const href = apiHref(resource);
        assert.deepEqual(parseApiPath(`/${href}`), { ...resource });
      }),
      { numRuns: 250 },
    );
  });

  it("isSafePath rejects leading slashes, NUL bytes, and .. traversal segments", () => {
    fc.assert(
      fc.property(safePathArb, (base) => {
        assert.equal(isSafePath(`/${base}`), false);
        assert.equal(isSafePath(`${base}\0x`), false);
        assert.equal(isSafePath(`../${base}`), false);
        assert.equal(isSafePath(`${base}/..`), false);
        assert.equal(isSafePath(`${base}/../other`), false);
      }),
      { numRuns: 150 },
    );
  });
});
