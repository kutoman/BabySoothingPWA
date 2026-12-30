# Shush - full PWA test from a phone via temporary HTTPS tunnel
#
#   pwsh dev/tunnel.ps1
#   pwsh dev/tunnel.ps1 -Port 8788
#
# Starts the local dev server on 127.0.0.1:<Port> (or reuses one that is
# already listening there) and opens a Cloudflare Quick Tunnel with
# "npx -y cloudflared tunnel --url http://127.0.0.1:<Port>".
#
# The script prints the public https://<random>.trycloudflare.com URL.
# Open that URL on your phone: real HTTPS origin, so Service Worker,
# offline cache, install prompt and persistence behave like GitHub Pages.
#
# Notes:
#   * The first run downloads cloudflared via npx (needs internet).
#   * The URL is temporary and public while the tunnel runs - fine for a
#     short test, stop it with Ctrl+C afterwards (also stops the dev server).
#   * Needs Node.js 18+ (node and npx) on PATH.

param(
  [int]$Port = 8787
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js (18+) was not found on PATH. Download: https://nodejs.org/' -ForegroundColor Red
  exit 1
}
if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
  Write-Host 'npx was not found on PATH. It ships with Node.js (18+).' -ForegroundColor Red
  exit 1
}

function Test-Listening {
  param([int]$Port)
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $async = $client.BeginConnect('127.0.0.1', $Port, $null, $null)
    if ($async.AsyncWaitHandle.WaitOne(300)) {
      $client.EndConnect($async)
      return $true
    }
    return $false
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

$server = $null
if (Test-Listening -Port $Port) {
  Write-Host "Using the server that is already listening on port $Port." -ForegroundColor Cyan
} else {
  Write-Host "Starting local dev server on http://127.0.0.1:$Port ..." -ForegroundColor Cyan
  $serve = Join-Path $PSScriptRoot 'serve.mjs'
  $server = Start-Process -FilePath 'node' -ArgumentList @($serve, '--port', "$Port") -PassThru -WindowStyle Hidden

  $ready = $false
  for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 250
    if (Test-Listening -Port $Port) {
      $ready = $true
      break
    }
    if ($server.HasExited) { break }
  }
  if (-not $ready) {
    Write-Host 'The local dev server did not start. Is the port blocked?' -ForegroundColor Red
    Write-Host "Try another port:  pwsh dev/tunnel.ps1 -Port 8788" -ForegroundColor Yellow
    if ($server -and -not $server.HasExited) {
      Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
    }
    exit 1
  }
}

$shown = $false
try {
  Write-Host ''
  Write-Host 'Starting Cloudflare Quick Tunnel (npx -y cloudflared) ...' -ForegroundColor Cyan
  Write-Host 'First run downloads cloudflared. Watch for the https://<name>.trycloudflare.com URL.' -ForegroundColor DarkGray
  Write-Host ''

  # cmd /c merges cloudflared's stderr into stdout, so PowerShell never
  # treats log lines as errors (works in Windows PowerShell 5.1 and pwsh 7).
  & cmd /c "npx -y cloudflared tunnel --url http://127.0.0.1:$Port 2>&1" | ForEach-Object {
    $line = "$_"
    if (-not $shown -and $line -match 'https://[a-z0-9-]+\.trycloudflare\.com') {
      $shown = $true
      $url = $Matches[0]
      Write-Host ''
      Write-Host ('=' * 72) -ForegroundColor Green
      Write-Host ("  Open on your phone:  {0}" -f $url) -ForegroundColor Green
      Write-Host '  There: "Alle offline laden" -> airplane mode -> reopen/reload.' -ForegroundColor Green
      Write-Host ('=' * 72) -ForegroundColor Green
      Write-Host ''
    }
    Write-Host $line
  }

  if (-not $shown) {
    Write-Host ''
    Write-Host 'No trycloudflare.com URL was printed - the tunnel did not start.' -ForegroundColor Yellow
    Write-Host 'Check your internet connection / proxy, or test manually:' -ForegroundColor Yellow
    Write-Host "  npx -y cloudflared tunnel --url http://127.0.0.1:$Port" -ForegroundColor Yellow
    Write-Host 'Alternatives for secure-context tests: push to GitHub Pages, or USB' -ForegroundColor DarkGray
    Write-Host 'port forwarding via chrome://inspect on desktop Chrome.' -ForegroundColor DarkGray
  }
} finally {
  if ($server -and -not $server.HasExited) {
    Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
    Write-Host ''
    Write-Host 'Local dev server stopped.' -ForegroundColor DarkGray
  }
}
