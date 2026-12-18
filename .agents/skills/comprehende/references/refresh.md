# Refresh

Update a review for new commits or a rebase, keeping prose for unchanged hunks verbatim (`<cli>` from SKILL.md; PowerShell: `references/powershell.md`). Copy the previous `review.json` (or `document` from a user-named `<site-url>/api/review.json`) to a fresh dir:

```sh
REVIEW_DIR=$(mktemp -d) && echo "$REVIEW_DIR" && node -e 'fetch(process.argv[1]).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => require("fs").writeFileSync(process.argv[2], JSON.stringify(j.document, null, 2)))' "<site-url>/api/review.json" "$REVIEW_DIR/review.json"
```

1. **Fetch, refresh, and print in one call.** Refs default to the doc's `baseRef`/`headRef`; pass `--base`/`--head` if changed (e.g. merged stack base).

   ```sh
   git fetch --quiet <remote> && {
     <cli> refresh --data "$REVIEW_DIR/review.json"
     cat "$REVIEW_DIR/review.json"
   }
   ```

   `refresh` re-points `same` hunks, marks in-place edits `changed`/`reformat`, drops gone refs, puts uncovered and new dir-ref hunks in draft `update`, carries anchors on `same` hunks and drops them on edited/gone hunks, and prints commits, deltas, and inline patches (`read: inline` to `# End of delta`) or a `show` command. On "nothing to refresh", fetch the right remote or pass `--head`.

2. **Fetch sources** as in Workflow step 2, appended to step 1. Re-read request body (for `lookFor`) and new comments; keep existing `sources` by `url` and refresh pins per SKILL.md.

3. **Read `new` and `changed` hunks.** Skip `show` if there is no `read:` line or `read: inline` reached `# End of delta` (if cut, read saved output or re-fetch cut hunks). Else run the `read:` `<cli> show` command (fewer hunks per call or redirect to `$REVIEW_DIR/show.txt` if cut). Fetch a `same`/`reformat` hunk only if a named group's `attention` rests on it.

4. **Edit `review.json` in place**, keeping untouched groups verbatim. Move every `update` ref to its concern (or a new group) and delete `update`. In named groups: update `summary` if meaning changed, drop gone `attention`, re-check changed `attention` and counted `questions` (moving answered ones to `why`), and rewrite dropped `focus`/`notes`/`fileNotes` if needed. Convert `lookFor to convert to attention` groups to `attention` and drop their `lookFor`. Keep `reformat`-only prose; delete `now empty` groups and their `dependsOn`. Update doc `lookFor`, `size`, and source-driven `title`/`why`.

5. **Validate and hand over.** Run `<cli> validate --data "$REVIEW_DIR/review.json"`, fix errors, follow Workflow step 7 (same target), and give the user the URL ending in `#changes`.
