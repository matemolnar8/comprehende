import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import {
  DRAFT_GROUP_STUB,
  DRAFT_PREGROUP_WHY,
  DRAFT_SUMMARY,
  DRAFT_TITLE,
  DRAFT_WHY_PREFIX,
  draftStubErrors,
  draftUpdateWhy,
} from "./draft.ts";

describe("draftStubErrors", () => {
  it("accepts a filled review including legitimate Mechanical or Update group titles", () => {
    const errors = draftStubErrors({
      title: "Tighten validation diagnostics",
      summary: "Reports parse positions, live hunk candidates, and unfilled drafts.",
      groups: [
        {
          id: "mechanical",
          summary: "Renames helper modules with no behavior change; safe to skim.",
        },
        {
          id: "update",
          why: "Follow-up commit fixes the missed lockfile case.",
          summary: "Skips lockfiles when validating coverage.",
        },
      ],
    });
    assert.deepEqual(errors, []);
  });

  it("rejects exact draft sentinels, Draft: why prefixes, and empty or blank group summaries", () => {
    const errors = draftStubErrors({
      title: DRAFT_TITLE,
      summary: DRAFT_SUMMARY,
      groups: [
        {
          id: "ungrouped",
          why: DRAFT_GROUP_STUB,
          summary: "",
        },
        {
          id: "change",
          why: DRAFT_PREGROUP_WHY.change,
          summary: DRAFT_GROUP_STUB,
        },
        {
          id: "mirrors-1",
          why: DRAFT_PREGROUP_WHY.mirror("src/a.ts"),
          summary: "   ",
        },
        {
          id: "mechanical",
          why: DRAFT_PREGROUP_WHY.mechanical,
          summary: "Renamed files only.",
        },
        {
          id: "update",
          why: draftUpdateWhy("abc1234"),
          summary: DRAFT_GROUP_STUB,
        },
      ],
    });
    assert.equal(errors.length, 1);
    const text = errors[0] ?? "";
    assert.match(text, /^draft: 11 unfilled draft field\(s\)/);
    assert.match(text, /title still has draft placeholder "Untitled"/);
    assert.match(text, /summary still has draft placeholder "Fill this review\."/);
    assert.match(text, /group "ungrouped" summary is empty/);
    assert.match(text, /group "ungrouped" why still has draft placeholder "Fill this group\."/);
    assert.match(text, /group "change" summary still has draft placeholder "Fill this group\."/);
    assert.match(text, new RegExp(`group "change" why still has "${DRAFT_WHY_PREFIX}" draft stub`));
    assert.match(text, /group "mirrors-1" summary is empty/);
    assert.match(text, /group "mirrors-1" why still has "Draft:" draft stub/);
    assert.match(text, /group "mechanical" why still has "Draft:" draft stub/);
    assert.match(text, /group "update" summary still has draft placeholder "Fill this group\."/);
    assert.match(text, /group "update" why still has "Draft:" draft stub/);
  });

  it("accepts a group why that starts with Draft: when it is not a CLI draft template", () => {
    const errors = draftStubErrors({
      title: "Support SSO login",
      summary: "Adds OIDC login callback.",
      groups: [
        {
          id: "sso",
          why: "Draft: Support SSO login",
          summary: "Handles the OIDC callback.",
        },
      ],
    });
    assert.deepEqual(errors, []);
  });

  it("ignores undefined fields on partial validate targets", () => {
    const errors = draftStubErrors({
      groups: [{ id: "g1" }],
    });
    assert.deepEqual(errors, []);
  });
});
