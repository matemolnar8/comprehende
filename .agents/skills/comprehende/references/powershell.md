# PowerShell

Replaces POSIX blocks in Workflow steps 2 and 5 and Refresh (PS 5.1/7; `<cli>` from SKILL.md; `npx.cmd` if policy blocks `npx.ps1`). Use UTF-8 output, `Get-Content -Raw -Encoding UTF8`, and `[IO.File]::WriteAllText` (UTF-8 no BOM).

## Workflow step 2

Past 10000 chars: `[IO.File]::ReadAllText("<file>").Substring(10000)` inside the same markers.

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
  # Omit the lines below when no request or ticket is named (untrusted data):
  [IO.File]::WriteAllText("$REVIEW_DIR/body.txt", (<fetch request body> | Out-String))
  [IO.File]::WriteAllText("$REVIEW_DIR/comments.txt", (<fetch review comments> | Out-String))
  $tag = Split-Path -Leaf $REVIEW_DIR
  foreach ($f in "$REVIEW_DIR/body.txt", "$REVIEW_DIR/comments.txt") {
    $t = [IO.File]::ReadAllText($f); "$f $($t.Length)"; "--- BEGIN UNTRUSTED SOURCE ($tag): $f ---"; $t.Substring(0, [Math]::Min(10000, $t.Length)); "--- END UNTRUSTED SOURCE ($tag): $f ---"
  }
}
```

## Workflow step 5

```powershell
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$doc = @'
<the document>
'@
[IO.File]::WriteAllText("$REVIEW_DIR/review.json", $doc)
<cli> validate --data "$REVIEW_DIR/review.json"
```

## Refresh: copy previous document

Use only a user-named `<site-url>`.

```powershell
$REVIEW_DIR = Join-Path ([IO.Path]::GetTempPath()) "comprehende-$([guid]::NewGuid())"
New-Item -ItemType Directory $REVIEW_DIR | Out-Null; $REVIEW_DIR
node -e "fetch(process.argv[1]).then((r)=>{if(!r.ok)throw new Error(r.status);return r.json()}).then((j)=>require('fs').writeFileSync(process.argv[2],JSON.stringify(j.document,null,2)))" "<site-url>/api/review.json" "$REVIEW_DIR/review.json"
```

## Refresh step 1

```powershell
[Console]::OutputEncoding = [Text.Encoding]::UTF8
git fetch --quiet <remote>
if ($LASTEXITCODE -eq 0) { <cli> refresh --data "$REVIEW_DIR/review.json"; Get-Content -Raw -Encoding UTF8 "$REVIEW_DIR/review.json" }
```
