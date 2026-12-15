# Install-Worf.ps1 - the Worf installer / upgrader (US-DS-29).
#
# Lays Worf down like ordinary software:
#   1. Copies the current program files from the repo source tree into
#      <Root>\bin (stories and tests land beside them).
#   2. Seeds state ONLY where a file is missing - an upgrade never
#      overwrites the owner's policy, tokens, registry, or inventories.
#   3. Registers (or refreshes) the steward scheduled task and restarts
#      the service onto the new files, waiting until /health answers.
#   4. Creates a Start Menu shortcut for the management GUI when its
#      entry point (worf-gui-open.ps1, US-DS-21) is installed.
#   5. Registers the Add/Remove Programs entry (per-user, HKCU - no
#      administrator needed) with DisplayVersion read from the live
#      service's own /health response.
#
# Idempotent: running it again IS the upgrade path.
#
# -RunGuidedExport is the switch the GUI install checkbox passes
# (US-DS-23): after a successful install it launches
# bin\worf-guided-export.ps1, whose flow stops at the owner's Windows
# authentication prompt exactly as US-DS-23 specifies.
#
# Source layout resolution for -SourceRoot:
#   - explicit -SourceRoot wins;
#   - run from a repo checkout (script sits in steward\src), the
#     steward folder is the source tree;
#   - run from an installed bin folder, the install root itself is the
#     source (files refresh in place; task / shortcut / ARP are still
#     re-registered).
#
# Usage:
#   powershell -File Install-Worf.ps1 [-Root <dir>] [-SourceRoot <dir>]
#     [-TaskName <name>] [-ArpKeyName <name>] [-DisplayName <name>]
#     [-ShortcutName <name>] [-Port <n>] [-VaultRoot <dir>]
#     [-RunGuidedExport]
#   . .\Install-Worf.ps1 -LibraryOnly   (functions only, for tests)

param(
  [string]$Root         = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$SourceRoot,
  [string]$TaskName     = 'Worf-DataSteward',
  [string]$ArpKeyName   = 'Worf',
  [string]$DisplayName  = 'Worf',
  [string]$ShortcutName = 'Worf',
  [int]   $Port         = 23911,
  [string]$VaultRoot    = (Join-Path $env:USERPROFILE 'agent-vault'),
  [switch]$RunGuidedExport,
  [switch]$LibraryOnly
)

$ErrorActionPreference = 'Stop'

function Get-WorfHealth {
  param([int]$HealthPort, [int]$Seconds = 45)
  for ($i = 0; $i -lt $Seconds * 2; $i++) {
    try {
      $r = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$HealthPort/health" -TimeoutSec 3
      if ($r.StatusCode -eq 200) { return ($r.Content | ConvertFrom-Json) }
    } catch { }
    Start-Sleep -Milliseconds 500
  }
  return $null
}

function Stop-WorfServiceProcess {
  # Stop the process listening on the Worf port, but only when its
  # command line proves it is the Worf server.
  param([int]$ListenPort)
  try {
    $conns = Get-NetTCPConnection -State Listen -LocalPort $ListenPort -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
      $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $($c.OwningProcess)" -ErrorAction SilentlyContinue
      if ($proc -and $proc.CommandLine -match 'worf-server\.ps1') {
        Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
      }
    }
  } catch { }
  for ($i = 0; $i -lt 30; $i++) {
    $still = Get-NetTCPConnection -State Listen -LocalPort $ListenPort -ErrorAction SilentlyContinue
    if (-not $still) { return }
    Start-Sleep -Milliseconds 500
  }
}

function Copy-TreeBestEffort {
  # Stories/tests are documentation and suites, not the running
  # program: a file locked by a concurrent process (e.g. another
  # agent's live findings file) must not block an upgrade. Copy file
  # by file, skip what is locked, and report the skips.
  param([string]$FromDir, [string]$ToDir)
  $skipped = @()
  if (-not (Test-Path $FromDir)) { return $skipped }
  foreach ($f in (Get-ChildItem $FromDir -File -ErrorAction SilentlyContinue)) {
    try { Copy-Item $f.FullName (Join-Path $ToDir $f.Name) -Force -ErrorAction Stop }
    catch { $skipped += $f.Name }
  }
  return $skipped
}

function Resolve-WorfSource {
  param([string]$Explicit, [string]$ScriptDir, [string]$InstallRoot)
  if ($Explicit) {
    return @{ SrcDir = (Join-Path $Explicit 'src'); ConfigDir = (Join-Path $Explicit 'config')
              StoriesDir = (Join-Path $Explicit 'stories'); TestsDir = (Join-Path $Explicit 'tests') }
  }
  $parent = Split-Path $ScriptDir -Parent
  if (Test-Path (Join-Path $parent 'src\worf-server.ps1')) {
    # repo layout: the script sits in steward\src
    return @{ SrcDir = (Join-Path $parent 'src'); ConfigDir = (Join-Path $parent 'config')
              StoriesDir = (Join-Path $parent 'stories'); TestsDir = (Join-Path $parent 'tests') }
  }
  # installed layout: the script sits in <Root>\bin
  return @{ SrcDir = $ScriptDir; ConfigDir = $null
            StoriesDir = (Join-Path $InstallRoot 'stories'); TestsDir = (Join-Path $InstallRoot 'tests') }
}

if (-not $LibraryOnly) {
  try {
    $src = Resolve-WorfSource -Explicit $SourceRoot -ScriptDir $PSScriptRoot -InstallRoot $Root
    if (-not (Test-Path (Join-Path $src.SrcDir 'worf-server.ps1'))) {
      Write-Output (@{ receipt = 'blocked'; reason = 'source_tree_not_found'; source = $src.SrcDir } | ConvertTo-Json -Compress)
      exit 2
    }

    foreach ($d in 'bin', 'state', 'logs', 'stories', 'tests') {
      New-Item -ItemType Directory -Force -Path (Join-Path $Root $d) | Out-Null
    }

    # 1. program files (state is never a copy target)
    Copy-Item (Join-Path $src.SrcDir '*.ps1') (Join-Path $Root 'bin') -Force
    $skippedFiles = @()
    if ($src.StoriesDir -and ($src.StoriesDir -ne (Join-Path $Root 'stories'))) {
      $skippedFiles += Copy-TreeBestEffort -FromDir $src.StoriesDir -ToDir (Join-Path $Root 'stories')
    }
    if ($src.TestsDir -and ($src.TestsDir -ne (Join-Path $Root 'tests'))) {
      $skippedFiles += Copy-TreeBestEffort -FromDir $src.TestsDir -ToDir (Join-Path $Root 'tests')
    }

    # 2. seed state only where missing
    $seededPolicy = $false
    $policyTarget = Join-Path $Root 'state\policy.json'
    if (-not (Test-Path $policyTarget) -and $src.ConfigDir -and (Test-Path (Join-Path $src.ConfigDir 'policy.example.json'))) {
      Copy-Item (Join-Path $src.ConfigDir 'policy.example.json') $policyTarget
      $seededPolicy = $true
    }

    # 3. scheduled task + service restart onto the new files
    $serverPath = Join-Path $Root 'bin\worf-server.ps1'
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' `
      -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$serverPath`" -Root `"$Root`" -Port $Port"
    $trigger   = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    $principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
    $settings  = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
                   -ExecutionTimeLimit (New-TimeSpan -Days 0) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger `
      -Principal $principal -Settings $settings -Force | Out-Null
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Stop-WorfServiceProcess -ListenPort $Port
    Start-ScheduledTask -TaskName $TaskName
    $health = Get-WorfHealth -HealthPort $Port -Seconds 45
    if ($null -eq $health) {
      Write-Output (@{ receipt = 'blocked'; reason = 'service_health_unreachable'; root = $Root; port = $Port } | ConvertTo-Json -Compress)
      exit 1
    }
    $version = [string]$health.version
    if (-not $version) {
      $m = Select-String -Path $serverPath -Pattern "version\s*=\s*'([0-9][^']*)'" | Select-Object -First 1
      $version = if ($m) { $m.Matches[0].Groups[1].Value } else { '0.0.0' }
    }

    # 4. Start Menu shortcut for the GUI (only when its entry point exists)
    $shortcutState = 'skipped-no-gui'
    $guiOpen = Join-Path $Root 'bin\worf-gui-open.ps1'
    if (Test-Path $guiOpen) {
      $lnkPath = Join-Path ([Environment]::GetFolderPath('Programs')) "$ShortcutName.lnk"
      $shell = New-Object -ComObject WScript.Shell
      $lnk = $shell.CreateShortcut($lnkPath)
      $lnk.TargetPath = 'powershell.exe'
      $lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$guiOpen`""
      $lnk.WorkingDirectory = $Root
      $lnk.Description = 'Worf management GUI'
      $lnk.Save()
      $shortcutState = 'created'
    }

    # 5. Add/Remove Programs (per-user)
    $uninstallerPath = Join-Path $Root 'bin\Uninstall-Worf.ps1'
    $unArgs = "-Root `"$Root`" -TaskName `"$TaskName`" -ArpKeyName `"$ArpKeyName`" -ShortcutName `"$ShortcutName`" -Port $Port -VaultRoot `"$VaultRoot`" -FromArp"
    $uninstallString = "powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$uninstallerPath`" $unArgs"
    $arpPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$ArpKeyName"
    New-Item -Path $arpPath -Force | Out-Null
    New-ItemProperty -Path $arpPath -Name 'DisplayName'        -Value $DisplayName -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $arpPath -Name 'DisplayVersion'     -Value $version -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $arpPath -Name 'Publisher'          -Value 'Stay N Alive' -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $arpPath -Name 'InstallLocation'    -Value $Root -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $arpPath -Name 'InstallDate'        -Value (Get-Date -Format 'yyyyMMdd') -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $arpPath -Name 'UninstallString'    -Value $uninstallString -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $arpPath -Name 'QuietUninstallString' -Value "$uninstallString -Quiet" -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $arpPath -Name 'NoModify'           -Value 1 -PropertyType DWord -Force | Out-Null
    New-ItemProperty -Path $arpPath -Name 'NoRepair'           -Value 1 -PropertyType DWord -Force | Out-Null

    # 6. optional guided export (the GUI install checkbox's switch)
    $guidedState = 'not_requested'
    if ($RunGuidedExport) {
      $guidedPath = Join-Path $Root 'bin\worf-guided-export.ps1'
      if (Test-Path $guidedPath) {
        Start-Process -FilePath 'powershell.exe' `
          -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$guidedPath`"" `
          -WorkingDirectory $Root | Out-Null
        $guidedState = 'launched'
      } else { $guidedState = 'unavailable' }
    }

    Write-Output ("Worf $version installed at $Root (task $TaskName, port $Port, shortcut $shortcutState, guided export $guidedState).")
    Write-Output (@{ receipt = 'done'; root = $Root; version = $version; task = $TaskName; port = $Port
                     arp = $ArpKeyName; shortcut = $shortcutState; seeded_policy = $seededPolicy
                     skipped_files = $skippedFiles; guided_export = $guidedState } | ConvertTo-Json -Compress)
    exit 0
  } catch {
    Write-Output (@{ receipt = 'blocked'; reason = 'install_failed'; detail = $_.Exception.Message } | ConvertTo-Json -Compress)
    exit 1
  }
}
