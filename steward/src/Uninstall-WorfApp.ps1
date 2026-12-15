# Uninstall-WorfApp.ps1 - remove the Worf native desktop app (US-DS-30).
#
# The companion uninstaller for Install-WorfApp.ps1. It removes ONLY
# the app: the Desktop and Start Menu shortcuts, bin\WorfApp.exe, and
# the app source folder (<Root>\app).
#
# It NEVER touches the vault, Worf's state, the steward service, the
# scheduled tasks, or the Add/Remove Programs entry - in any mode.
# There is deliberately no -Purge: the app holds no data of its own,
# so the app half of removal is preserve-only by construction. (The
# whole-program uninstaller, Uninstall-Worf.ps1, owns removing Worf
# itself, with its own vault-preserving default.)
#
# The root must be a Worf install (bin\worf-server.ps1 present);
# pointed anywhere else it refuses before changing anything.
#
# Usage:
#   powershell -File Uninstall-WorfApp.ps1 [-Root <dir>]
#     [-ShortcutName <name>] [-DisplayName <name>] [-Quiet]

param(
  [string]$Root         = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$ShortcutName = 'Worf',
  [string]$DisplayName  = 'Worf',
  [switch]$Quiet
)

$ErrorActionPreference = 'Stop'

try {
  if (-not (Test-Path (Join-Path $Root 'bin\worf-server.ps1'))) {
    Write-Output (@{ receipt = 'blocked'; reason = 'not_a_worf_install'; root = $Root } | ConvertTo-Json -Compress)
    exit 2
  }

  $removed = @()

  # a running app holds its exe open - close it first, but only when
  # the process is provably the app from this install's bin folder
  $exePath = Join-Path $Root 'bin\WorfApp.exe'
  foreach ($p in @(Get-Process -Name 'WorfApp' -ErrorAction SilentlyContinue)) {
    try {
      if ($p.Path -and ([System.IO.Path]::GetFullPath($p.Path) -eq [System.IO.Path]::GetFullPath($exePath))) {
        Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
        $removed += "process:$($p.Id)"
      }
    } catch { }
  }

  foreach ($lnkPath in @((Join-Path ([Environment]::GetFolderPath('Desktop')) "$DisplayName.lnk"),
                         (Join-Path ([Environment]::GetFolderPath('Programs')) "$ShortcutName App.lnk"))) {
    if (Test-Path $lnkPath) { Remove-Item $lnkPath -Force; $removed += "shortcut:$([System.IO.Path]::GetFileName($lnkPath))" }
  }

  if (Test-Path $exePath) { Remove-Item $exePath -Force; $removed += 'exe' }

  $appDir = Join-Path $Root 'app'
  if (Test-Path $appDir) { Remove-Item $appDir -Recurse -Force; $removed += 'app' }

  if (-not $Quiet) {
    Write-Output 'Worf app removed. The vault, Worf state, and the steward service were not touched.'
  }
  Write-Output (@{ receipt = 'done'; root = $Root; removed = $removed } | ConvertTo-Json -Compress)
  exit 0
} catch {
  Write-Output (@{ receipt = 'blocked'; reason = 'app_uninstall_failed'; detail = $_.Exception.Message } | ConvertTo-Json -Compress)
  exit 1
}
