# worf-gui-open.ps1 - open the Worf management GUI (US-DS-21).
#
# Ensures the Worf-Gui task is running, decrypts the GUI launch key in
# memory (the age key never leaves this machine and the launch key is
# never printed), and opens the GUI in the default browser with the key
# in the URL fragment - the fragment is read by the page's own script
# and never sent to any server.
#
# Usage: powershell -File worf-gui-open.ps1

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [int]   $Port       = 23912,
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key')
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'worf-common.ps1')

function Test-GuiUp {
  try {
    $r = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/" -TimeoutSec 3
    return ($r.StatusCode -eq 200)
  } catch { return $false }
}

if (-not (Test-GuiUp)) {
  Start-ScheduledTask -TaskName 'Worf-Gui' -ErrorAction SilentlyContinue
  for ($i = 0; $i -lt 10 -and -not (Test-GuiUp); $i++) { Start-Sleep -Seconds 2 }
}
if (-not (Test-GuiUp)) { Write-Host 'Worf GUI did not start - tell Jarvis Jr.' -ForegroundColor Red; exit 1 }

$keyPath = Join-Path $Root 'state\gui-key.age'
$map = Read-AgeEnvFile -Path $keyPath -KeyFile $AgeKeyFile
if ($null -eq $map -or -not $map.ContainsKey('WORF_GUI_KEY')) {
  Write-Host 'Worf GUI launch key unavailable - tell Jarvis Jr.' -ForegroundColor Red
  exit 1
}
$key = [string]$map['WORF_GUI_KEY']
$map = $null
Start-Process "http://127.0.0.1:$Port/#k=$key"
$key = $null
Write-Host 'Worf GUI opened in your browser.' -ForegroundColor Green
