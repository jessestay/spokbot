# Install-WorfApp.ps1 - install the Worf native desktop app (US-DS-30).
#
# The companion installer for the app, in the US-DS-29 installer's own
# pattern: per-user, no administrator, idempotent (running it again is
# the upgrade path), and it ends with a metadata-only receipt. It lays
# the app down alongside the steward service, under Worf's existing
# Add/Remove Programs entry - the app is part of the same program:
#
#   1. The app source lands in <Root>\app.
#   2. The launcher (src\worf-app-open.ps1) lands in <Root>\bin.
#   3. The app is BUILT from that source with the in-box C# compiler
#      (app\build-worf-app.ps1) into <Root>\bin\WorfApp.exe - no
#      binary is ever shipped or committed.
#   4. Desktop and Start Menu shortcuts point at the launcher.
#
# The root must already be a Worf install (bin\worf-server.ps1
# present): the app installs alongside the service, never instead of
# it, and this script refuses any other root before changing anything.
# It never touches the vault, Worf's state, the scheduled tasks, or
# the Add/Remove Programs entry.
#
# Source layout resolution for -SourceRoot:
#   - explicit -SourceRoot wins (its src\ and app\ are the source);
#   - run from a repo checkout (script sits in steward\src), the
#     steward folder is the source tree;
#   - run from an installed bin folder, the install root itself is
#     the source (app source already at <Root>\app; files refresh in
#     place, the build and shortcuts still re-run).
#
# Usage:
#   powershell -File Install-WorfApp.ps1 [-Root <dir>]
#     [-SourceRoot <dir>] [-ShortcutName <name>] [-DisplayName <name>]

param(
  [string]$Root         = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$SourceRoot,
  [string]$ShortcutName = 'Worf',
  [string]$DisplayName  = 'Worf'
)

$ErrorActionPreference = 'Stop'

function Copy-TreeBestEffort {
  # Same helper as Install-Worf.ps1: copy file by file, skip what is
  # locked, report the skips - a locked documentation file must not
  # block an upgrade.
  param([string]$FromDir, [string]$ToDir)
  $skipped = @()
  if (-not (Test-Path $FromDir)) { return $skipped }
  New-Item -ItemType Directory -Force -Path $ToDir | Out-Null
  foreach ($f in (Get-ChildItem $FromDir -File -ErrorAction SilentlyContinue)) {
    try { Copy-Item $f.FullName (Join-Path $ToDir $f.Name) -Force -ErrorAction Stop }
    catch { $skipped += $f.Name }
  }
  return $skipped
}

function Resolve-AppSource {
  param([string]$Explicit, [string]$ScriptDir, [string]$InstallRoot)
  if ($Explicit) {
    return @{ SrcDir = (Join-Path $Explicit 'src'); AppDir = (Join-Path $Explicit 'app') }
  }
  $parent = Split-Path $ScriptDir -Parent
  if (Test-Path (Join-Path $parent 'app\WorfApp.cs')) {
    # repo layout: the script sits in steward\src, the app in steward\app
    return @{ SrcDir = (Join-Path $parent 'src'); AppDir = (Join-Path $parent 'app') }
  }
  # installed layout: the script sits in <Root>\bin
  return @{ SrcDir = $ScriptDir; AppDir = (Join-Path $InstallRoot 'app') }
}

function Invoke-ChildScript([string]$Path, [string[]]$ChildArgs) {
  # The GUI's child-process pattern: an explicitly built argument
  # string (Start-Process mangles argument lists on this machine),
  # async stream reads, and a hard timeout.
  $argText = '-NoProfile -ExecutionPolicy Bypass -File "' + $Path + '"'
  foreach ($a in $ChildArgs) {
    if ($a -match '\s' -and -not $a.StartsWith('-')) { $argText += ' "' + $a + '"' }
    else { $argText += ' ' + $a }
  }
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = 'powershell.exe'
  $psi.Arguments = $argText
  $psi.UseShellExecute = $false
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.CreateNoWindow = $true
  $p = [System.Diagnostics.Process]::Start($psi)
  $so = $p.StandardOutput.ReadToEndAsync()
  $se = $p.StandardError.ReadToEndAsync()
  if (-not $p.WaitForExit(300000)) {
    try { $p.Kill() } catch { }
    $p.WaitForExit()
    return @{ Output = 'child process timed out'; ExitCode = 124 }
  }
  return @{ Output = ([string]$so.Result + [string]$se.Result); ExitCode = $p.ExitCode }
}

try {
  # Guard: the root must already be a Worf install.
  $serverPath = Join-Path $Root 'bin\worf-server.ps1'
  if (-not (Test-Path $serverPath)) {
    Write-Output (@{ receipt = 'blocked'; reason = 'not_a_worf_install'; root = $Root } | ConvertTo-Json -Compress)
    exit 2
  }

  $src = Resolve-AppSource -Explicit $SourceRoot -ScriptDir $PSScriptRoot -InstallRoot $Root
  if (-not (Test-Path (Join-Path $src.AppDir 'WorfApp.cs'))) {
    Write-Output (@{ receipt = 'blocked'; reason = 'app_source_not_found'; source = $src.AppDir } | ConvertTo-Json -Compress)
    exit 2
  }

  # 1. app source -> <Root>\app (program files; state is never a target)
  $appTarget = Join-Path $Root 'app'
  $skippedFiles = @()
  if ($src.AppDir -ne $appTarget) { $skippedFiles += Copy-TreeBestEffort -FromDir $src.AppDir -ToDir $appTarget }

  # 2. launcher -> <Root>\bin
  $launcherSrc = Join-Path $src.SrcDir 'worf-app-open.ps1'
  $launcherDst = Join-Path $Root 'bin\worf-app-open.ps1'
  if ((Test-Path $launcherSrc) -and ($launcherSrc -ne $launcherDst)) {
    Copy-Item $launcherSrc $launcherDst -Force
  }
  if (-not (Test-Path $launcherDst)) {
    Write-Output (@{ receipt = 'blocked'; reason = 'launcher_not_found'; source = $launcherSrc } | ConvertTo-Json -Compress)
    exit 2
  }

  # 3. build from the installed source, on this machine
  $exePath = Join-Path $Root 'bin\WorfApp.exe'
  $build = Invoke-ChildScript (Join-Path $appTarget 'build-worf-app.ps1') @('-OutFile', $exePath)
  $buildJson = $null
  foreach ($line in ($build.Output -split "`n")) {
    try { $j = $line | ConvertFrom-Json; if ($j.receipt) { $buildJson = $j } } catch { }
  }
  if ($build.ExitCode -ne 0 -or $null -eq $buildJson -or $buildJson.receipt -ne 'done' -or -not (Test-Path $exePath)) {
    Write-Output (@{ receipt = 'blocked'; reason = 'app_build_failed'; detail = $build.Output.Trim() } | ConvertTo-Json -Compress)
    exit 1
  }
  $version = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($exePath).FileVersion

  # 4. shortcuts (Desktop + Start Menu), both at the launcher
  $shell = New-Object -ComObject WScript.Shell
  foreach ($lnkPath in @((Join-Path ([Environment]::GetFolderPath('Desktop')) "$DisplayName.lnk"),
                         (Join-Path ([Environment]::GetFolderPath('Programs')) "$ShortcutName App.lnk"))) {
    $lnk = $shell.CreateShortcut($lnkPath)
    $lnk.TargetPath = 'powershell.exe'
    $lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$launcherDst`" -Root `"$Root`""
    $lnk.WorkingDirectory = $Root
    $lnk.Description = 'Worf desktop app'
    $lnk.Save()
  }

  Write-Output ("Worf app $version installed at $Root (exe in bin, Desktop + Start Menu shortcuts created).")
  Write-Output (@{ receipt = 'done'; root = $Root; app = 'installed'; exe = 'WorfApp.exe'
                   version = $version; shortcuts = 'created'; skipped_files = $skippedFiles } | ConvertTo-Json -Compress)
  exit 0
} catch {
  Write-Output (@{ receipt = 'blocked'; reason = 'app_install_failed'; detail = $_.Exception.Message } | ConvertTo-Json -Compress)
  exit 1
}
