# Shush - dev server reachable from your Wi-Fi / LAN (http://<LAN-IP>:<Port>/)
#
#   pwsh dev/serve-lan.ps1
#   pwsh dev/serve-lan.ps1 -Port 8788
#   pwsh dev/serve-lan.ps1 -OpenFirewall    (from an elevated PowerShell)
#
# Open the printed http://<LAN-IP>:<Port>/ URL on a phone in the same network.
#
# IMPORTANT: A plain http://<LAN-IP> URL is NOT a secure context. Cards,
# audio, timer, loop and volume work, but Service Worker, offline cache,
# "Alle offline laden", install prompt, Wake Lock and persistence do NOT.
# For a full PWA test from a phone use dev/tunnel.ps1 (HTTPS tunnel).
# Needs Node.js 18+ on PATH.

param(
  [int]$Port = 8787,
  [switch]$OpenFirewall
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js (18+) was not found on PATH. Download: https://nodejs.org/' -ForegroundColor Red
  exit 1
}

$ruleName = "Shush dev server (TCP $Port)"

function Test-Admin {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal($identity)
  return $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

$rule = $null
if (Get-Command Get-NetFirewallRule -ErrorAction SilentlyContinue) {
  $rule = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
}

if ($rule) {
  Write-Host "Firewall rule present: $ruleName" -ForegroundColor DarkGray
} elseif ($OpenFirewall) {
  if (Test-Admin) {
    New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow -Profile Private | Out-Null
    Write-Host "Firewall rule added: $ruleName (private networks only)." -ForegroundColor Green
  } else {
    Write-Host 'Opening the firewall needs an elevated PowerShell. Run this there:' -ForegroundColor Yellow
    Write-Host ('  New-NetFirewallRule -DisplayName "{0}" -Direction Inbound -Protocol TCP -LocalPort {1} -Action Allow -Profile Private' -f $ruleName, $Port)
  }
} else {
  Write-Host "No firewall rule '$ruleName' found yet." -ForegroundColor Yellow
  Write-Host "Windows may ask to allow Node.js - choose 'Private networks'. If the phone cannot connect, run once in an elevated PowerShell:"
  Write-Host ('  New-NetFirewallRule -DisplayName "{0}" -Direction Inbound -Protocol TCP -LocalPort {1} -Action Allow -Profile Private' -f $ruleName, $Port)
  Write-Host ''
}

$serve = Join-Path $PSScriptRoot 'serve.mjs'
Write-Host 'Starting Shush dev server on all interfaces...' -ForegroundColor Cyan
Write-Host 'Reminder: plain LAN HTTP = UI/audio test only (no Service Worker / install / offline).' -ForegroundColor DarkGray
Write-Host ''
& node $serve --port $Port --lan
exit $LASTEXITCODE
