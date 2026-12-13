import assert from "node:assert/strict";
import fc from "fast-check";
import { describe, it } from "vite-plus/test";
import {
  formatStoredHunkRef,
  groupsHoldingPath,
  parseStoredHunkRef,
  type ReviewHunkRef,
} from "./identity.ts";

const segmentArb = fc
  .string({
    unit: fc.constantFrom("a", "b", "c", "1", "-", "_", ".", " ", "é"),
    minLength: 1,
    maxLength: 8,
  })
  .filter((s) => s.trim() !== "" && !s.startsWith(" ") && !s.endsWith(" "));

const filePathArb = fc
  .array(segmentArb, { minLength: 1, maxLength: 4 })
  .map((parts) => parts.join("/"))
  .filter((p) => !p.endsWith("/") && !/@\d+\+\d+$/.test(p) && !p.includes(" -> "));

const dirPathArb = fc
  .array(segmentArb, { minLength: 1, maxLength: 3 })
  .map((parts) => `${parts.join("/")}/`);

const refArb: fc.Arbitrary<ReviewHunkRef> = fc.oneof(
  filePathArb.map((path) => ({ path })),
  dirPathArb.map((dir) => ({ dir })),
  fc.record({
    path: filePathArb,
    oldStart: fc.integer({ min: 0, max: 10_000 }),
    newStart: fc.integer({ min: 0, max: 10_000 }),
  }),
  fc
    .record({
      oldPath: filePathArb,
      path: filePathArb,
      oldStart: fc.integer({ min: 0, max: 10_000 }),
      newStart: fc.integer({ min: 0, max: 10_000 }),
    })
    .filter((r) => r.oldPath !== r.path),
);

describe("hunk ref identity properties", () => {
  it("parseStoredHunkRef inverts formatStoredHunkRef for file, dir, hunk, and rename refs", () => {
    fc.assert(
      fc.property(refArb, (ref) => {
        const formatted = formatStoredHunkRef(ref);
        assert.deepEqual(parseStoredHunkRef(formatted), { ...ref });
      }),
      { numRuns: 250 },
    );
  });

  it("groupsHoldingPath respects specificity: explicit ref beats directory ref, deepest directory wins", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom("a", "b", "c"), { minLength: 2, maxLength: 4 }),
        fc.boolean(),
        (segments, includeExplicit) => {
          const path = `${segments.join("/")}/file.ts`;
          const shallowDir = `${segments[0]}/`;
          const deepDir = `${segments.slice(0, 2).join("/")}/`;
          const groups: { id: string; hunkRefs: ReviewHunkRef[] }[] = [
            { id: "shallow", hunkRefs: [{ dir: shallowDir }] },
            { id: "deep", hunkRefs: [{ dir: deepDir }] },
            { id: "other", hunkRefs: [{ dir: "zzz/" }] },
          ];
          if (includeExplicit) {
            groups.push({ id: "explicit", hunkRefs: [{ path }] });
          }
          const owners = groupsHoldingPath(groups, path).map((g) => g.id);
          assert.deepEqual(owners, includeExplicit ? ["explicit"] : ["deep"]);
        },
      ),
      { numRuns: 120 },
    );
  });
});
