import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { describe, it } from "vite-plus/test";
import { createExampleRepo } from "../test/example-repo.ts";
import { git } from "./exec.ts";
import {
  defaultBaseRef,
  nameFromRemoteUrl,
  readRepoIdentity,
  stripRemoteCredentials,
} from "./repo.ts";
import { tempRoots } from "../test/temp-roots.ts";

const roots = tempRoots();

describe("nameFromRemoteUrl", () => {
  it("reads the last path segment from https, ssh, and scp urls", () => {
    assert.equal(
      nameFromRemoteUrl("https://github.com/matemolnar8/comprehende.git"),
      "comprehende",
    );
    assert.equal(nameFromRemoteUrl("git@github.com:matemolnar8/comprehende.git"), "comprehende");
    assert.equal(
      nameFromRemoteUrl("ssh://git@github.com/matemolnar8/comprehende.git"),
      "comprehende",
    );
    assert.equal(nameFromRemoteUrl("/tmp/widgets.git"), "widgets");
  });

  it("rejects empty input", () => {
    assert.equal(nameFromRemoteUrl("  "), null);
  });
});

describe("stripRemoteCredentials", () => {
  it("removes userinfo from https remotes and leaves ssh urls alone", () => {
    assert.equal(
      stripRemoteCredentials("https://x-access-token:secret@github.com/acme/widgets.git"),
      "https://github.com/acme/widgets.git",
    );
    assert.equal(
      stripRemoteCredentials("git@github.com:acme/widgets.git"),
      "git@github.com:acme/widgets.git",
    );
    assert.equal(
      stripRemoteCredentials("ssh://git@git.acme.dev:7999/web/widgets.git"),
      "ssh://git@git.acme.dev:7999/web/widgets.git",
    );
  });
});

describe("readRepoIdentity", () => {
  it("names the repo from origin when the remote exists", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-identity-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    await git(repo.root, ["remote", "add", "origin", "git@github.com:acme/widgets.git"]);
    const identity = await readRepoIdentity(repo.root);
    assert.equal(identity.name, "widgets");
    assert.match(identity.origin ?? "", /github\.com[:/]acme\/widgets(?:\.git)?$/);
  });

  it("falls back to the repository directory name when origin is missing", async () => {
    const root = await mkdtemp(join(tmpdir(), "local-project-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    const identity = await readRepoIdentity(repo.root);
    assert.equal(identity.origin, null);
    assert.equal(identity.name, basename(repo.root));
  });
});

describe("defaultBaseRef", () => {
  it("uses origin/HEAD when configured", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-base-origin-head-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    const sha = (await git(repo.root, ["rev-parse", "HEAD"])).trim();
    await git(repo.root, ["update-ref", "refs/remotes/origin/trunk", sha]);
    await git(repo.root, ["symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk"]);
    assert.equal(await defaultBaseRef(repo.root), "origin/trunk");
  });

  it("falls back to local main, then origin/main, origin/master, origin/trunk when origin/HEAD is absent", async () => {
    const root = await mkdtemp(join(tmpdir(), "comprehende-base-fallback-"));
    roots.push(root);
    const repo = await createExampleRepo(root);
    assert.equal(await defaultBaseRef(repo.root), "main");

    const sha = (await git(repo.root, ["rev-parse", "HEAD"])).trim();
    await git(repo.root, ["branch", "-m", "main", "feature"]);
    await assert.rejects(() => defaultBaseRef(repo.root), /could not detect a default base branch/);

    await git(repo.root, ["update-ref", "refs/remotes/origin/trunk", sha]);
    assert.equal(await defaultBaseRef(repo.root), "origin/trunk");

    await git(repo.root, ["update-ref", "refs/remotes/origin/master", sha]);
    assert.equal(await defaultBaseRef(repo.root), "origin/master");

    await git(repo.root, ["update-ref", "refs/remotes/origin/main", sha]);
    assert.equal(await defaultBaseRef(repo.root), "origin/main");
  });
});
