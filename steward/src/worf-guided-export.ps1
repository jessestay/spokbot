# worf-guided-export.ps1 - Worf runs Brave's own password export for the
# owner (US-DS-23). Worf drives every step EXCEPT the one that must stay
# the owner's: the Windows authentication itself.
#
# Flow (stories/data-steward-stories-2026-12-08-guided-export.md):
#   1. Open Brave at the Password Manager settings page
#      (chrome://password-manager/settings) over the desktop's existing
#      CDP route, bring it to the front, and confirm the
#      "Export passwords / Download file" button is present.
#   2. Report the waiting_for_authentication state, then click the
#      Download file button. That click raises Brave's own Windows
#      authentication prompt. THE PROMPT IS A HARD STOP: this script
#      never types, stores, requests, or bypasses the owner's Windows
#      password or PIN, and contains no code path that reads it. If a
#      Save dialog follows the prompt, clicking Save is also the
#      owner's (the file lands in the watched folder either way).
#   3. Watch Brave's download folder for a NEW CSV whose header matches
#      the US-DS-19 import's own format detection. A CSV that matches
#      nothing is left exactly as it was and reported.
#   4. Hand the file to the US-DS-19 import: dry-run first (counts are
#      reported), then the real import, which registers the logins and
#      destroys the plaintext file on success.
#
# Apple Passwords has no export on Windows, so there is no Apple guided
# export; Apple-sourced logins arrive via US-DS-20 or a US-DS-19 file.
#
# Non-interactive contract (the Worf GUI / installer entry point):
#   powershell -File worf-guided-export.ps1        (no required args)
# Every state transition is ONE JSON line on stdout:
#   started / at_export_page / waiting_for_authentication / watching /
#   csv_ignored / file_detected / dry_run / <final receipt JSON>
# Exit codes: 0 = done, 2 = blocked before import, 3 = import blocked.
#
# Usage:
#   powershell -File worf-guided-export.ps1 [-TimeoutMinutes 10]
#   powershell -File worf-guided-export.ps1 -LaunchOnly     (page only)
#   powershell -File worf-guided-export.ps1 -SkipLaunch -WatchFolder <dir>
#   . .\worf-guided-export.ps1 -LibraryOnly   (functions only, for tests)

param(
  [string]$Root          = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$WatchFolder,
  [int]$TimeoutMinutes   = 10,
  [int]$TimeoutSeconds   = 0,
  [int]$PollSeconds      = 3,
  [int]$CdpPort          = 9222,
  [string]$BravePath,
  [switch]$SkipLaunch,
  [switch]$LaunchOnly,
  [switch]$LibraryOnly
)

$script:GuidedBinDir = $PSScriptRoot
if (-not $script:GuidedBinDir) { $script:GuidedBinDir = Join-Path $env:USERPROFILE 'data-steward\bin' }

# The header check IS the US-DS-19 import's own detection - reuse it,
# never a second implementation. The import script is dot-sourced for
# its helpers, and dot-sourcing SHARES this scope: the import's own
# parameter defaults would overwrite same-named variables here (its
# $Root, and above all the -LibraryOnly switch this script passes it,
# which would otherwise make this script believe IT was invoked with
# -LibraryOnly and exit before doing anything). Snapshot this script's
# parameters first and restore them after the dot-source.
$guidedParamSnapshot = @{
  Root = $Root; WatchFolder = $WatchFolder; TimeoutMinutes = $TimeoutMinutes
  TimeoutSeconds = $TimeoutSeconds; PollSeconds = $PollSeconds; CdpPort = $CdpPort
  BravePath = $BravePath; SkipLaunch = [bool]$SkipLaunch; LaunchOnly = [bool]$LaunchOnly
  LibraryOnly = [bool]$LibraryOnly
}
$script:ImportFile = Join-Path $script:GuidedBinDir 'worf-import-export.ps1'
if (Test-Path $script:ImportFile) { . $script:ImportFile -LibraryOnly }
$Root          = $guidedParamSnapshot.Root
$WatchFolder   = $guidedParamSnapshot.WatchFolder
$TimeoutMinutes = $guidedParamSnapshot.TimeoutMinutes
$TimeoutSeconds = $guidedParamSnapshot.TimeoutSeconds
$PollSeconds   = $guidedParamSnapshot.PollSeconds
$CdpPort       = $guidedParamSnapshot.CdpPort
$BravePath     = $guidedParamSnapshot.BravePath
$SkipLaunch    = [System.Management.Automation.SwitchParameter]$guidedParamSnapshot.SkipLaunch
$LaunchOnly    = [System.Management.Automation.SwitchParameter]$guidedParamSnapshot.LaunchOnly
$LibraryOnly   = [System.Management.Automation.SwitchParameter]$guidedParamSnapshot.LibraryOnly

# ------------------------------------------------------------ pure helpers

function Get-WorfBraveExe {
  $candidates = @(
    (Join-Path $env:ProgramFiles 'BraveSoftware\Brave-Browser\Application\brave.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'BraveSoftware\Brave-Browser\Application\brave.exe'),
    (Join-Path $env:LOCALAPPDATA 'BraveSoftware\Brave-Browser\Application\brave.exe')
  )
  foreach ($c in $candidates) { if ($c -and (Test-Path $c)) { return $c } }
  $cmd = Get-Command brave.exe -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  return $null
}

function Get-BraveDownloadFolder {
  # Brave's download directory for the Default profile: the explicit
  # download.default_directory preference when set, else the profile's
  # Downloads folder (Chromium's own default).
  param([string]$UserDataDir = (Join-Path $env:LOCALAPPDATA 'BraveSoftware\Brave-Browser\User Data'))
  $fallback = Join-Path $env:USERPROFILE 'Downloads'
  $prefsPath = Join-Path $UserDataDir 'Default\Preferences'
  if (Test-Path $prefsPath) {
    try {
      $prefs = Get-Content $prefsPath -Raw | ConvertFrom-Json
      $dir = [string]$prefs.download.default_directory
      if ($dir) { return $dir }
    } catch { }
  }
  return $fallback
}

function Get-WatchSnapshot {
  # Map of CSV file name -> "length|last-write ticks" for one folder.
  param([Parameter(Mandatory = $true)][string]$Folder)
  $map = @{}
  if (Test-Path $Folder) {
    foreach ($f in @(Get-ChildItem -Path $Folder -Filter '*.csv' -File -ErrorAction SilentlyContinue)) {
      $map[$f.Name] = "{0}|{1}" -f $f.Length, $f.LastWriteTimeUtc.Ticks
    }
  }
  return $map
}

function Find-NewCsvCandidates {
  # Names of CSVs that are new since the snapshot or changed in it.
  param([Parameter(Mandatory = $true)][string]$Folder, [Parameter(Mandatory = $true)][hashtable]$Snapshot)
  $now = Get-WatchSnapshot -Folder $Folder
  $out = @()
  foreach ($k in $now.Keys) {
    if (-not $Snapshot.ContainsKey($k) -or $Snapshot[$k] -ne $now[$k]) { $out += $k }
  }
  return $out
}

function Test-FileStable {
  # True when the file exists and its size is unchanged across a wait -
  # a download still being written is never handed to the import.
  param([Parameter(Mandatory = $true)][string]$Path, [int]$WaitSeconds = 2)
  if (-not (Test-Path $Path)) { return $false }
  $a = (Get-Item $Path).Length
  if ($a -le 0) { return $false }
  Start-Sleep -Seconds $WaitSeconds
  if (-not (Test-Path $Path)) { return $false }
  return ((Get-Item $Path).Length -eq $a)
}

function Test-ExportHeaderFormat {
  # 'brave', 'apple', or $null for a file whose header matches no
  # supported export format. Reads the header line only - never a value.
  param([Parameter(Mandatory = $true)][string]$Path)
  if (-not (Get-Command Get-WorfImportFormat -ErrorAction SilentlyContinue)) { return $null }
  try {
    $line = Get-Content -Path $Path -TotalCount 1 -ErrorAction Stop
    if (-not $line) { return $null }
    $fields = @($line -split ',' | ForEach-Object { $_.Trim().Trim('"') })
    return Get-WorfImportFormat -Header $fields
  } catch { return $null }
}

# ------------------------------------------------------- CDP (Brave drive)

$script:JsDeepFind = @'
function __worfDeepFind(pred) {
  function walk(root, depth) {
    if (depth > 20) return null;
    var els;
    try { els = root.querySelectorAll('*'); } catch (e) { return null; }
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (pred(el)) return el;
      if (el.shadowRoot) { var hit = walk(el.shadowRoot, depth + 1); if (hit) return hit; }
    }
    return null;
  }
  return walk(document, 0);
}
'@

$script:JsFindExportButton = "(function () { $($script:JsDeepFind) var el = __worfDeepFind(function (e) { return e.id === 'exportPasswordsButton'; }); return el ? 'FOUND' : 'NOT_FOUND'; })()"
$script:JsClickExportButton = "(function () { $($script:JsDeepFind) var el = __worfDeepFind(function (e) { return e.id === 'exportPasswordsButton'; }); if (!el) return 'NOT_FOUND'; el.click(); return 'CLICKED'; })()"

function Get-CdpTargets {
  param([int]$Port)
  try {
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 -Uri "http://127.0.0.1:$Port/json/list"
    return @($r.Content | ConvertFrom-Json)
  } catch { return @() }
}

function New-CdpTarget {
  param([int]$Port, [string]$Url)
  try {
    $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 15 -Method Put -Uri ("http://127.0.0.1:$Port/json/new?" + [uri]::EscapeDataString($Url))
    return ($r.Content | ConvertFrom-Json)
  } catch { return $null }
}

function Connect-CdpTarget {
  param([Parameter(Mandatory = $true)][string]$WsUrl)
  $ws = New-Object System.Net.WebSockets.ClientWebSocket
  $ws.ConnectAsync([Uri]$WsUrl, [Threading.CancellationToken]::None).GetAwaiter().GetResult() | Out-Null
  return @{ Socket = $ws; NextId = 0 }
}

function Close-CdpTarget {
  param([hashtable]$Session)
  try {
    if ($Session -and $Session.Socket) {
      $Session.Socket.CloseAsync([System.Net.WebSockets.WebSocketCloseStatus]::NormalClosure, 'done', [Threading.CancellationToken]::None).GetAwaiter().GetResult() | Out-Null
      $Session.Socket.Dispose()
    }
  } catch { }
}

function Invoke-Cdp {
  param([Parameter(Mandatory = $true)][hashtable]$Session, [Parameter(Mandatory = $true)][string]$Method, [hashtable]$Params = @{})
  $Session.NextId++
  $id = $Session.NextId
  $msg = @{ id = $id; method = $Method; params = $Params } | ConvertTo-Json -Compress -Depth 10
  $bytes = [Text.Encoding]::UTF8.GetBytes($msg)
  $seg = [System.ArraySegment[byte]]::new($bytes)
  $Session.Socket.SendAsync($seg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, [Threading.CancellationToken]::None).GetAwaiter().GetResult() | Out-Null
  $buffer = New-Object byte[] 4194304
  while ($true) {
    $sb = New-Object System.Text.StringBuilder
    do {
      $rseg = [System.ArraySegment[byte]]::new($buffer)
      $res = $Session.Socket.ReceiveAsync($rseg, [Threading.CancellationToken]::None).GetAwaiter().GetResult()
      if ($res.MessageType -eq [System.Net.WebSockets.WebSocketMessageType]::Close) { throw 'cdp_socket_closed' }
      [void]$sb.Append([Text.Encoding]::UTF8.GetString($buffer, 0, $res.Count))
    } while (-not $res.EndOfMessage)
    $obj = $sb.ToString() | ConvertFrom-Json
    if ($obj.id -eq $id) {
      if ($obj.error) { throw ("cdp_error: " + $obj.error.message) }
      return $obj.result
    }
  }
}

function Invoke-CdpEval {
  param([Parameter(Mandatory = $true)][hashtable]$Session, [Parameter(Mandatory = $true)][string]$Expression)
  $res = Invoke-Cdp -Session $Session -Method 'Runtime.evaluate' -Params @{ expression = $Expression; returnByValue = $true }
  if ($res.exceptionDetails) { return $null }
  return $res.result.value
}

function Bring-BraveWindowToFront {
  try {
    if (-not ('Worf.GuidedWin32' -as [type])) {
      Add-Type -Name GuidedWin32 -Namespace Worf -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetForegroundWindow(System.IntPtr hWnd);
[System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr hWnd, int nCmdShow);
'@
    }
    $p = Get-Process brave -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
    if ($p) {
      [void][Worf.GuidedWin32]::ShowWindow($p.MainWindowHandle, 9)
      [void][Worf.GuidedWin32]::SetForegroundWindow($p.MainWindowHandle)
    }
  } catch { }
}

function Get-PasswordManagerTarget {
  param([int]$Port)
  $targets = Get-CdpTargets -Port $Port
  $target = $targets | Where-Object { $_.type -eq 'page' -and $_.url -match 'password-manager' } | Select-Object -First 1
  return $target
}

function Invoke-WorfBraveLaunch {
  # Open (or reuse) the Password Manager settings tab and prove the
  # export button is present. Returns @{ ok; reason; url }.
  param([int]$Port, [string]$BraveExe)
  $targets = Get-CdpTargets -Port $Port
  if ($targets.Count -eq 0) {
    if (Get-Process brave -ErrorAction SilentlyContinue) { return @{ ok = $false; reason = 'cdp_unavailable'; url = '' } }
    if (-not $BraveExe -or -not (Test-Path $BraveExe)) { return @{ ok = $false; reason = 'brave_not_found'; url = '' } }
    Start-Process $BraveExe -ArgumentList @("--remote-debugging-port=$Port", 'chrome://password-manager/settings') | Out-Null
    for ($i = 0; $i -lt 15; $i++) {
      Start-Sleep -Seconds 2
      $targets = Get-CdpTargets -Port $Port
      if ($targets.Count -gt 0) { break }
    }
    if ($targets.Count -eq 0) { return @{ ok = $false; reason = 'cdp_unavailable'; url = '' } }
  }
  $target = Get-PasswordManagerTarget -Port $Port
  if (-not $target) {
    $target = New-CdpTarget -Port $Port -Url 'chrome://password-manager/settings'
    if (-not $target) { return @{ ok = $false; reason = 'tab_create_failed'; url = '' } }
    Start-Sleep -Seconds 2
  }
  $session = $null
  try {
    $session = Connect-CdpTarget -WsUrl $target.webSocketDebuggerUrl
    try { Invoke-Cdp -Session $session -Method 'Page.bringToFront' | Out-Null } catch { }
    $found = $false
    for ($i = 0; $i -lt 15; $i++) {
      $r = Invoke-CdpEval -Session $session -Expression $script:JsFindExportButton
      if ($r -eq 'FOUND') { $found = $true; break }
      Start-Sleep -Seconds 2
      if ($i -eq 4) {
        # The tab may have settled on the settings root; navigate directly.
        try { Invoke-Cdp -Session $session -Method 'Page.navigate' -Params @{ url = 'chrome://password-manager/settings' } | Out-Null } catch { }
      }
    }
    $url = [string](Invoke-CdpEval -Session $session -Expression 'location.href')
    if (-not $found) { return @{ ok = $false; reason = 'export_button_not_found'; url = $url } }
    Bring-BraveWindowToFront
    return @{ ok = $true; reason = 'ok'; url = $url }
  } catch {
    return @{ ok = $false; reason = 'cdp_error'; url = '' }
  } finally {
    if ($session) { Close-CdpTarget -Session $session }
  }
}

function Invoke-WorfExportClick {
  # Click Download file. This is the click that raises the owner's
  # Windows authentication prompt - the script does nothing further
  # until the export file lands; the prompt itself is never automated.
  param([int]$Port)
  $target = Get-PasswordManagerTarget -Port $Port
  if (-not $target) { return $false }
  $session = $null
  try {
    $session = Connect-CdpTarget -WsUrl $target.webSocketDebuggerUrl
    try { Invoke-Cdp -Session $session -Method 'Page.bringToFront' | Out-Null } catch { }
    $r = Invoke-CdpEval -Session $session -Expression $script:JsClickExportButton
    return ($r -eq 'CLICKED')
  } catch {
    return $false
  } finally {
    if ($session) { Close-CdpTarget -Session $session }
  }
}

if ($LibraryOnly) { return }

# ------------------------------------------------------------------- main

$ErrorActionPreference = 'Stop'

$binDir = $script:GuidedBinDir
$commonFile = Join-Path $binDir 'worf-common.ps1'
if (-not (Test-Path $commonFile)) { $commonFile = Join-Path (Join-Path $Root 'bin') 'worf-common.ps1' }
. $commonFile
$paths = Get-WorfPaths -Root $Root
$importFile = Join-Path $binDir 'worf-import-export.ps1'
if (-not (Test-Path $importFile)) { $importFile = Join-Path (Join-Path $Root 'bin') 'worf-import-export.ps1' }

function Write-GuidedState([hashtable]$Fields) {
  Write-Output ($Fields | ConvertTo-Json -Compress)
}

function Write-GuidedAudit([hashtable]$Fields) {
  try {
    $entry = @{ action = 'guided_export'; requester = 'owner' }
    foreach ($k in $Fields.Keys) { $entry[$k] = $Fields[$k] }
    Write-WorfAudit -AuditLog $paths.AuditLog -Entry $entry
  } catch { }
}

function Invoke-WorfImportRun([string]$CsvPath, [switch]$DryRun) {
  $args = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $importFile, '-Path', $CsvPath, '-Root', $Root)
  if ($DryRun) { $args += '-DryRun' }
  $out = powershell @args 2>&1
  $jsonLine = $out | Where-Object { $_ -match '"receipt"\s*:' } | Select-Object -Last 1
  if (-not $jsonLine) { return $null }
  try { return ($jsonLine | ConvertFrom-Json) } catch { return $null }
}

$audit = @{ launched = $false; file_detected = $false; format = ''; imported = 0; skipped = 0; malformed = 0; file_destroyed = $false; ignored_csv = 0; result = 'blocked'; reason = '' }

$timeoutSec = if ($TimeoutSeconds -gt 0) { $TimeoutSeconds } else { $TimeoutMinutes * 60 }
if (-not $WatchFolder) { $WatchFolder = Get-BraveDownloadFolder }
if (-not $BravePath) { $BravePath = Get-WorfBraveExe }

# The guided export ends in the US-DS-19 import; if the owner has that
# feature off, refuse before opening anything.
if (-not $LaunchOnly -and (Get-Command Test-WorfFeatureEnabled -ErrorAction SilentlyContinue)) {
  if (-not (Test-WorfFeatureEnabled -Root $Root -Feature 'export_import')) {
    $audit.reason = 'feature_disabled'
    Write-GuidedAudit $audit
    Write-GuidedState @{ receipt = 'blocked'; reason = 'feature_disabled'; guided = $true; file_detected = $false; file_destroyed = $false }
    exit 2
  }
}

Write-GuidedState @{ state = 'started'; watch_folder = $WatchFolder; timeout_seconds = $timeoutSec }

# ---- launch: Brave to the export page
if (-not $SkipLaunch) {
  $launch = Invoke-WorfBraveLaunch -Port $CdpPort -BraveExe $BravePath
  if (-not $launch.ok) {
    $audit.reason = $launch.reason
    Write-GuidedAudit $audit
    Write-GuidedState @{ receipt = 'blocked'; reason = $launch.reason; guided = $true; launched = $false; file_detected = $false; file_destroyed = $false }
    exit 2
  }
  $audit.launched = $true

  if ($LaunchOnly) {
    $audit.result = 'done'; $audit.reason = 'launch_only'
    Write-GuidedAudit $audit
    Write-GuidedState @{ state = 'at_export_page'; url = $launch.url }
    Write-GuidedState @{ receipt = 'done'; guided = $true; launched = $true; export_button_present = $true; file_detected = $false; file_destroyed = $false }
    exit 0
  }

  # The next click raises the owner's Windows authentication prompt.
  # Report the waiting state first so an installer/GUI can show it,
  # then click. The prompt is never automated past this point.
  Write-GuidedState @{ state = 'waiting_for_authentication'; message = 'Worf has opened Brave at the export button and is triggering it now. Enter your Windows password or PIN when Brave asks - that step is yours alone and Worf never touches it. If a Save dialog follows, click Save; the file lands in the watched folder.'; automated_steps = @('open Brave at Password Manager settings', 'confirm the Download file button', 'click Download file', 'watch for the export file', 'dry-run the import', 'import and destroy the plaintext file'); manual_steps = @('enter the Windows password or PIN at the authentication prompt', 'click Save if a save dialog appears') }
  $clicked = Invoke-WorfExportClick -Port $CdpPort
  if (-not $clicked) {
    $audit.reason = 'export_click_failed'
    Write-GuidedAudit $audit
    Write-GuidedState @{ receipt = 'blocked'; reason = 'export_click_failed'; guided = $true; launched = $true; file_detected = $false; file_destroyed = $false }
    exit 2
  }
}

# ---- watch: a new CSV whose header the import itself recognises
Write-GuidedState @{ state = 'watching'; watch_folder = $WatchFolder; timeout_seconds = $timeoutSec }
$snapshot = Get-WatchSnapshot -Folder $WatchFolder
$deadline = (Get-Date).AddSeconds($timeoutSec)
$rejected = @{}
$detected = $null

while ((Get-Date) -lt $deadline -and -not $detected) {
  $candidates = @(Find-NewCsvCandidates -Folder $WatchFolder -Snapshot $snapshot)
  foreach ($name in $candidates) {
    $path = Join-Path $WatchFolder $name
    $stamp = $null
    try { $stamp = "{0}|{1}" -f (Get-Item $path).Length, (Get-Item $path).LastWriteTimeUtc.Ticks } catch { }
    if ($stamp -and $rejected.ContainsKey($name) -and $rejected[$name] -eq $stamp) { continue }
    if (-not (Test-FileStable -Path $path -WaitSeconds 2)) { continue }
    $format = Test-ExportHeaderFormat -Path $path
    if ($format) {
      $detected = @{ Name = $name; Path = $path; Format = $format }
      break
    }
    if ($stamp) { $rejected[$name] = $stamp }
    $audit.ignored_csv++
    Write-GuidedState @{ state = 'csv_ignored'; file = $name; reason = 'header_mismatch' }
  }
  if (-not $detected) { Start-Sleep -Seconds $PollSeconds }
}

if (-not $detected) {
  $audit.reason = 'export_timeout'
  Write-GuidedAudit $audit
  Write-GuidedState @{ receipt = 'blocked'; reason = 'export_timeout'; guided = $true; launched = $audit.launched; file_detected = $false; ignored_csv = $audit.ignored_csv; file_destroyed = $false }
  exit 2
}

# ---- hand-off: dry-run, report, then the real US-DS-19 import
$audit.file_detected = $true
$audit.format = $detected.Format
Write-GuidedState @{ state = 'file_detected'; file = $detected.Name; format = $detected.Format }

$dry = Invoke-WorfImportRun -CsvPath $detected.Path -DryRun
if ($dry) {
  Write-GuidedState @{ state = 'dry_run'; format = $dry.format; total_rows = $dry.total_rows; importable = $dry.importable; already_present = $dry.already_present; duplicates = $dry.duplicates; malformed = $dry.malformed }
}

$real = Invoke-WorfImportRun -CsvPath $detected.Path
if (-not $real) {
  $audit.reason = 'import_no_response'
  Write-GuidedAudit $audit
  Write-GuidedState @{ receipt = 'blocked'; reason = 'import_no_response'; guided = $true; launched = $audit.launched; file_detected = $true; format = $detected.Format; file_destroyed = $false }
  exit 3
}

$audit.imported = $real.imported
$audit.skipped = $real.skipped
$audit.malformed = $real.malformed
$audit.file_destroyed = [bool]$real.file_destroyed
$audit.result = $real.receipt
$audit.reason = if ($real.receipt -eq 'done') { 'ok' } else { [string]$real.reason }
Write-GuidedAudit $audit

Write-GuidedState @{ receipt = $real.receipt; reason = $real.reason; guided = $true; launched = $audit.launched; file_detected = $true; format = $real.format; imported = $real.imported; skipped = $real.skipped; malformed = $real.malformed; duplicates = $real.duplicates; verified = $real.verified; file_destroyed = [bool]$real.file_destroyed; ignored_csv = $audit.ignored_csv }
if ($real.receipt -eq 'done') { exit 0 } else { exit 3 }
