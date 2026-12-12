# PowerShell

These blocks replace the POSIX blocks of Workflow steps 2 and 5 and of Refresh. Every other block in SKILL.md runs in PowerShell as written: `"$REVIEW_DIR/review.json"` expands the same way in both shells. `<cli>` is the CLI command SKILL.md uses: the pinned `npx` command, or the local executable the user named. The blocks run in Windows PowerShell 5.1 and in PowerShell 7.

- Each block starts with `[Console]::OutputEncoding = [Text.Encoding]::UTF8`, so paths and commit subjects print as git wrote them.
- Read files with `Get-Content -Raw -Encoding UTF8`. Write files with `[IO.File]::WriteAllText`; it writes UTF-8 with no BOM.
- When the execution policy blocks `npx.ps1`, call `npx.cmd`.

## Workflow step 2

The `if ($LASTEXITCODE -eq 0)` checks stop the block before `pregroup` when a ref does not resolve. The block prints the size of each source file. A file past 10000 characters prints cut: read the rest with `[IO.File]::ReadAllText("<file>").Substring(10000)`, and keep reading when that output is cut too.

```powershell
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$REVIEW_DIR = Join-Path ([IO.Path]::GetTempPath()) "comprehende-$([guid]::NewGuid())"
New-Item -ItemType Directory $REVIEW_DIR | Out-Null
git rev-parse --verify --end-of-options "<base>^{commit}"
if ($LASTEXITCODE -eq 0) { git rev-parse --verify --end-of-options "<head>^{commit}" }
if ($LASTEXITCODE -eq 0) {
  npm view comprehende version
  <cli> pregroup --base <base> --head <head> --data "$REVIEW_DIR/review.json" --digest
  Get-Content -Raw -Encoding UTF8 "$REVIEW_DIR/review.json"
  git log --format=%s --end-of-options <base>..<head>
  [IO.File]::WriteAllText("$REVIEW_DIR/body.txt", (<fetch the request body> | Out-String))
  [IO.File]::WriteAllText("$REVIEW_DIR/comments.txt", (<fetch the review comments> | Out-String))
  foreach ($file in "$REVIEW_DIR/body.txt", "$REVIEW_DIR/comments.txt") {
    $text = [IO.File]::ReadAllText($file)
    "$file $($text.Length)"
    $text.Substring(0, [Math]::Min(10000, $text.Length))
  }
}
```

## Workflow step 5

A single-quoted here-string keeps `$` and backticks as text. The closing `'@` starts its line.

```powershell
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$document = @'
<the document>
'@
[IO.File]::WriteAllText("$REVIEW_DIR/review.json", $document)
<cli> validate --data "$REVIEW_DIR/review.json"
```

## Refresh step 1

For a local `review.json`, replace the `node -e` line with `Copy-Item "<path>" "$REVIEW_DIR/review.json"` (or drop the copy lines when this session already wrote `"$REVIEW_DIR/review.json"`).

```powershell
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$REVIEW_DIR = Join-Path ([IO.Path]::GetTempPath()) "comprehende-$([guid]::NewGuid())"
New-Item -ItemType Directory $REVIEW_DIR | Out-Null
$REVIEW_DIR
node -e "const u = new URL(process.argv[1]); u.hash = ''; u.search = ''; let p = u.pathname; while (p.endsWith('/')) p = p.slice(0, -1); for (const s of ['/index.html', '/api/review.json']) if (p.endsWith(s)) p = p.slice(0, -s.length); u.pathname = p + '/api/review.json'; fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((j) => require('fs').writeFileSync(process.argv[2], JSON.stringify(j.document, null, 2)))" "<site-url>" "$REVIEW_DIR/review.json"
if ($LASTEXITCODE -eq 0) { git fetch --quiet <remote> }
if ($LASTEXITCODE -eq 0) {
  <cli> refresh --data "$REVIEW_DIR/review.json"
  Get-Content -Raw -Encoding UTF8 "$REVIEW_DIR/review.json"
}
```
