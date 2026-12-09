# Uninstall-Worf.ps1 - the Worf uninstaller (US-DS-29).
#
# Removes the program: the steward scheduled task, the Start Menu
# shortcut, the program files, and the Add/Remove Programs entry.
#
# DEFAULT MODE PRESERVES THE VAULT AND STATE. The age-encrypted vault
# (<VaultRoot>) and everything under <Root>\state (policy, tokens,
# registry, inventories) survive a default uninstall, so reinstalling
# is never a data loss. -Purge is the deliberate exception: it removes
# the install root and the vault root entirely. Either way, the mode
# that ran is printed plainly.
#
# LIVE-ROOT GUARD: pointed at the live install root
# (%USERPROFILE%\data-steward), this script refuses before changing
# anything unless the run carries -ForceLive, or arrives through the
# Add/Remove Programs entry itself (-FromArp, which only the
# registered UninstallString carries - clicking Uninstall in Windows
# Settings is the owner's own deliberate act). A test or a script can
# therefore never remove the real Worf by accident.
#
# Self-removal: the deployed uninstaller lives inside the program
# files it deletes, so when it is run from inside the install root it
# first copies itself to %TEMP% and resumes from there.
#
# Usage:
#   powershell -File Uninstall-Worf.ps1 [-Root <dir>] [-TaskName <name>]
#     [-ArpKeyName <name>] [-ShortcutName <name>] [-Port <n>]
#     [-VaultRoot <dir>] [-Purge] [-Quiet] [-ForceLive]

param(
  [string]$Root         = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$TaskName     = 'Worf-DataSteward',
  [string]$ArpKeyName   = 'Worf',
  [string]$ShortcutName = 'Worf',
  [int]   $Port         = 23911,
  [string]$VaultRoot    = (Join-Path $env:USERPROFILE 'agent-vault'),
  [switch]$Purge,
  [switch]$Quiet,
  [switch]$ForceLive,
  [switch]$FromArp,
  [switch]$Resumed
)

$ErrorActionPreference = 'Stop'

# ---- live-root guard (before anything is touched)
$fullRoot = [System.IO.Path]::GetFullPath($Root)
$liveRoot = [System.IO.Path]::GetFullPath((Join-Path $env:USERPROFILE 'data-steward'))
if ($fullRoot -eq $liveRoot -and -not ($ForceLive -or $FromArp)) {
  Write-Output (@{ receipt = 'blocked'; reason = 'live_root_requires_force'; root = $fullRoot } | ConvertTo-Json -Compress)
  exit 2
}

# ---- resume from %TEMP% when running from inside the install root
if (-not $Resumed -and $PSScriptRoot -and $fullRoot -and $PSScriptRoot.StartsWith($fullRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
  $tmpSelf = Join-Path $env:TEMP ('Uninstall-Worf-' + [guid]::NewGuid().ToString('N') + '.ps1')
  Copy-Item $PSCommandPath $tmpSelf -Force
  $resumeArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $tmpSelf,
    '-Root', $Root, '-TaskName', $TaskName, '-ArpKeyName', $ArpKeyName,
    '-ShortcutName', $ShortcutName, '-Port', "$Port", '-VaultRoot', $VaultRoot, '-Resumed')
  if ($Purge)     { $resumeArgs += '-Purge' }
  if ($Quiet)     { $resumeArgs += '-Quiet' }
  if ($ForceLive) { $resumeArgs += '-ForceLive' }
  if ($FromArp)   { $resumeArgs += '-FromArp' }
  & powershell.exe @resumeArgs
  exit $LASTEXITCODE
}

try {
  $mode = if ($Purge) { 'purge' } else { 'preserve-data' }
  if ($Purge) {
    Write-Output 'Uninstall mode: PURGE - the program, the vault, and all state will be removed.'
  } else {
    Write-Output 'Uninstall mode: PRESERVE-DATA - the program will be removed; the vault and state are preserved.'
  }

  $removed = @()

  # scheduled tasks (the GUI task goes too, but only for the real
  # install's task name - a test install must never touch it)
  Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false -ErrorAction SilentlyContinue
  $removed += "task:$TaskName"
  if ($TaskName -eq 'Worf-DataSteward') {
    Stop-ScheduledTask -TaskName 'Worf-Gui' -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName 'Worf-Gui' -Confirm:$false -ErrorAction SilentlyContinue
    $removed += 'task:Worf-Gui'
  }

  # service process on the port (only when it is provably the Worf server)
  try {
    $conns = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
      $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $($c.OwningProcess)" -ErrorAction SilentlyContinue
      if ($proc -and $proc.CommandLine -match 'worf-server\.ps1') {
        Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
        $removed += "process:$($c.OwningProcess)"
      }
    }
  } catch { }

  # Start Menu shortcut
  $lnkPath = Join-Path ([Environment]::GetFolderPath('Programs')) "$ShortcutName.lnk"
  if (Test-Path $lnkPath) { Remove-Item $lnkPath -Force; $removed += 'shortcut' }

  # Add/Remove Programs entry
  $arpPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$ArpKeyName"
  if (Test-Path $arpPath) { Remove-Item $arpPath -Recurse -Force; $removed += 'arp' }

  # files
  if ($Purge) {
    if (Test-Path $Root)      { Remove-Item $Root -Recurse -Force;      $removed += 'root' }
    if (Test-Path $VaultRoot) { Remove-Item $VaultRoot -Recurse -Force; $removed += 'vault' }
  } else {
    foreach ($d in 'bin', 'stories', 'tests') {
      $p = Join-Path $Root $d
      if (Test-Path $p) { Remove-Item $p -Recurse -Force; $removed += $d }
    }
  }

  Write-Output (@{ receipt = 'done'; mode = $mode; root = $fullRoot; removed = $removed } | ConvertTo-Json -Compress)
  exit 0
} catch {
  Write-Output (@{ receipt = 'blocked'; reason = 'uninstall_failed'; detail = $_.Exception.Message } | ConvertTo-Json -Compress)
  exit 1
}
