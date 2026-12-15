# worf-app-open.ps1 - launch the Worf native desktop app (US-DS-30).
#
# The worf-gui-open.ps1 pattern, for the native app: ensures the
# steward service and the management backend are running, decrypts
# Worf's owner token from the existing token store in memory (the age
# key never leaves this machine and the token is never printed), and
# starts WorfApp.exe with the token in the child process's environment
# only. The app holds it in memory; nothing is written to disk.
#
# No browser is opened at any point - that is the point of the app.
#
# Usage: powershell -File worf-app-open.ps1

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key')
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'worf-common.ps1')

function Test-StewardUp {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:23911/health' -TimeoutSec 3
    return ($r.StatusCode -eq 200)
  } catch { return $false }
}

function Test-BackendUp {
  # Any HTTP answer at all - including the 401 an unauthenticated probe
  # earns - proves the management backend is listening.
  try {
    $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:23912/api/status' -TimeoutSec 3
    return ($null -ne $r)
  } catch {
    return ($null -ne $_.Exception.Response)
  }
}

if (-not (Test-StewardUp)) {
  Start-ScheduledTask -TaskName 'Worf-DataSteward' -ErrorAction SilentlyContinue
  for ($i = 0; $i -lt 15 -and -not (Test-StewardUp); $i++) { Start-Sleep -Seconds 2 }
}
if (-not (Test-StewardUp)) { Write-Host 'Worf steward service did not start - tell Jarvis Jr.' -ForegroundColor Red; exit 1 }

if (-not (Test-BackendUp)) {
  Start-ScheduledTask -TaskName 'Worf-Gui' -ErrorAction SilentlyContinue
  for ($i = 0; $i -lt 15 -and -not (Test-BackendUp); $i++) { Start-Sleep -Seconds 2 }
}
if (-not (Test-BackendUp)) { Write-Host 'Worf management backend did not start - tell Jarvis Jr.' -ForegroundColor Red; exit 1 }

$exe = Join-Path $Root 'bin\WorfApp.exe'
if (-not (Test-Path $exe)) {
  Write-Host 'WorfApp.exe is not installed - run Install-Worf.ps1 to build and install the app.' -ForegroundColor Red
  exit 1
}

$paths  = Get-WorfPaths -Root $Root
$tokens = Read-AgeEnvFile -Path $paths.TokensAge -KeyFile $AgeKeyFile
if ($null -eq $tokens -or -not $tokens.ContainsKey('WORF_OWNER_TOKEN')) {
  Write-Host 'Worf owner token unavailable - tell Jarvis Jr.' -ForegroundColor Red
  exit 1
}

$env:WORF_OWNER_TOKEN = [string]$tokens['WORF_OWNER_TOKEN']
$env:WORF_ROOT = $Root
try {
  Start-Process -FilePath $exe -WorkingDirectory (Join-Path $Root 'bin')
} finally {
  $env:WORF_OWNER_TOKEN = $null
  $tokens = $null
}
Write-Host 'Worf app opened.' -ForegroundColor Green
