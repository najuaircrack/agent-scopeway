$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '..'))
Write-Host "Running Agent Scopeway Live Codex A/B Benchmark (original default profile)..." -ForegroundColor Cyan
node bench/live-ab.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Host ""
Write-Host "Saved report to .work/bench-ab/report.md and .work/bench-ab/results.json" -ForegroundColor Green
