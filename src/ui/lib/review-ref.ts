const SHA_LIKE = /^[0-9a-f]{7,40}$/i;

export function looksLikeSha(value: string): boolean {
  return SHA_LIKE.test(value);
}

export type ReviewRef = {
  copy: string;
  tooltip: string;
};

export function reviewRef(ref: string, sha: string): ReviewRef {
  const named = !looksLikeSha(ref) && ref !== sha;
  return {
    copy: sha,
    tooltip: named ? `${ref} · ${sha}` : sha,
  };
}
