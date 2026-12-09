# Files the one-storyboard work replaced. Run from anywhere; paths are absolute.
$files = @(
  'O:\GitHub\seven\src\renderer\src\components\worlds\storyboardEditor\boardKindMeta.tsx',
  'O:\GitHub\seven\src\shared\game\storyboards\catalog\contexts.ts',
  'O:\GitHub\seven\src\engine\worlds\runStoryboard.ts'
)
foreach ($f in $files) {
  if (Test-Path -LiteralPath $f) {
    Remove-Item -LiteralPath $f -Force
    Write-Host "deleted $f"
  } else {
    Write-Host "already gone: $f"
  }
}
