# Shush - dev server for THIS computer only (http://localhost:<Port>/)
#
#   pwsh dev/serve-local.ps1
#   pwsh dev/serve-local.ps1 -Port 8788
#
# http://localhost is a secure context, so Service Worker, offline cache,
# install prompt, Wake Lock and persistence all work here.
# Needs Node.js 18+ on PATH.

param(
  [int]$Port = 8787
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js (18+) was not found on PATH. Download: https://nodejs.org/' -ForegroundColor Red
  exit 1
}

$serve = Join-Path $PSScriptRoot 'serve.mjs'
& node $serve --port $Port
exit $LASTEXITCODE
