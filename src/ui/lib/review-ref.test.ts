import assert from "node:assert/strict";
import { describe, it } from "vite-plus/test";
import { looksLikeSha, reviewRef } from "./review-ref.ts";

const sha = "4657d0f3dcab95c1ac79d1a93c13397c6e646758";

describe("looksLikeSha", () => {
  it("accepts abbreviated and full hex", () => {
    assert.equal(looksLikeSha("4657d0f"), true);
    assert.equal(looksLikeSha(sha), true);
  });

  it("rejects git names", () => {
    assert.equal(looksLikeSha("HEAD"), false);
    assert.equal(looksLikeSha("main"), false);
    assert.equal(looksLikeSha("origin/main"), false);
  });
});

describe("reviewRef", () => {
  it("copies the full sha for a sha ref", () => {
    assert.deepEqual(reviewRef(sha, sha), {
      copy: sha,
      tooltip: sha,
    });
  });

  it("resolves an abbreviated sha to the full sha", () => {
    assert.deepEqual(reviewRef("4657d0f3", sha), {
      copy: sha,
      tooltip: sha,
    });
  });

  it("puts a named ref and its sha in the tooltip", () => {
    assert.deepEqual(reviewRef("main", sha), {
      copy: sha,
      tooltip: `main · ${sha}`,
    });
  });
});
