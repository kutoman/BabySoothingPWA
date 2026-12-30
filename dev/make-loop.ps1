# Shush - cut a short, seamlessly looping MP3 out of a long audio file.
#
#   pwsh dev/make-loop.ps1 "C:\path\to\long.mp3"
#   pwsh dev/make-loop.ps1 "C:\path\to\long.wav" -Length 45 -Start 1:30 -Out assets\tracks\regen.mp3
#   pwsh dev/make-loop.ps1 "C:\path\to\long.flac" -Min 30 -Max 60 -Stereo -Bitrate 128
#
# Without -InputFile the script lists the audio files in dev/input/ and asks
# which one to process (interactive; this is what the T3 action
# "Loop schneiden" uses). Put long originals into dev/input/ - that folder is
# git-ignored, only the cut MP3s belong into assets/tracks/.
#
# All options are passed through to dev/make-loop.mjs; run
#   pwsh dev/make-loop.ps1 -Help
# for the full option list. Needs Node.js 18+ and ffmpeg/ffprobe on PATH.

param(
  [Parameter(Position = 0)][string]$InputFile = '',
  [string]$Out = '',
  [string]$Length = '',
  [string]$Min = '',
  [string]$Max = '',
  [string]$Start = '',
  [string]$Crossfade = '',
  [ValidateSet('', 'auto', 'equal', 'linear')][string]$Curve = '',
  [switch]$Stereo,
  [int]$Bitrate = 0,
  [string]$Lufs = '',
  [int]$Rate = 0,
  [string]$Title = '',
  [string]$Id = '',
  [switch]$DryRun,
  [switch]$Help
)

$ErrorActionPreference = 'Stop'

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js (18+) was not found on PATH. Download: https://nodejs.org/' -ForegroundColor Red
  exit 1
}

$script = Join-Path $PSScriptRoot 'make-loop.mjs'

if ($Help) {
  & node $script --help
  exit $LASTEXITCODE
}

if (-not $InputFile) {
  if ([Console]::IsInputRedirected) {
    Write-Host 'No input file. Usage: pwsh dev/make-loop.ps1 <audio-file> [options]' -ForegroundColor Yellow
    Write-Host 'Full options: pwsh dev/make-loop.ps1 -Help'
    exit 1
  }

  $inputDir = Join-Path $PSScriptRoot 'input'
  $files = @()
  if (Test-Path $inputDir) {
    $files = @(
      Get-ChildItem -Path $inputDir -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Extension -match '^\.(mp3|wav|flac|m4a|aac|ogg|opus|aif|aiff|wma)$' } |
        Sort-Object Name
    )
  }

  if ($files.Count -gt 0) {
    Write-Host ''
    Write-Host 'Audio files in dev/input:' -ForegroundColor Cyan
    for ($i = 0; $i -lt $files.Count; $i++) {
      Write-Host ('  [{0}] {1}  ({2:N1} MB)' -f ($i + 1), $files[$i].Name, ($files[$i].Length / 1MB))
    }
    $default = '1'
  } else {
    Write-Host ''
    Write-Host 'No audio files in dev/input/ yet (mp3, wav, flac, m4a, ogg, ...).' -ForegroundColor DarkGray
    $default = 'path'
  }

  $answer = Read-Host ("Select file number or enter a path [{0}]" -f $default)
  $answer = "$answer".Trim().Trim('"')
  if (-not $answer) {
    if ($files.Count -gt 0) {
      $answer = '1'
    } else {
      Write-Host 'Cancelled.'
      exit 1
    }
  }

  if ($answer -match '^\d+$' -and $files.Count -gt 0) {
    $index = [int]$answer - 1
    if ($index -lt 0 -or $index -ge $files.Count) {
      Write-Host 'Invalid selection.' -ForegroundColor Red
      exit 1
    }
    $InputFile = $files[$index].FullName
  } else {
    $InputFile = $answer
  }
}

$nodeArgs = @($script, $InputFile)
if ($Out) { $nodeArgs += @('--out', $Out) }
if ($Length) { $nodeArgs += @('--length', $Length) }
if ($Min) { $nodeArgs += @('--min', $Min) }
if ($Max) { $nodeArgs += @('--max', $Max) }
if ($Start) { $nodeArgs += @('--start', $Start) }
if ($Crossfade) { $nodeArgs += @('--crossfade', $Crossfade) }
if ($Curve) { $nodeArgs += @('--curve', $Curve) }
if ($Stereo) { $nodeArgs += '--stereo' }
if ($Bitrate -gt 0) { $nodeArgs += @('--bitrate', "$Bitrate") }
if ($Lufs) { $nodeArgs += @('--lufs', $Lufs) }
if ($Rate -gt 0) { $nodeArgs += @('--rate', "$Rate") }
if ($Title) { $nodeArgs += @('--title', $Title) }
if ($Id) { $nodeArgs += @('--id', $Id) }
if ($DryRun) { $nodeArgs += '--dry-run' }

& node @nodeArgs
exit $LASTEXITCODE
