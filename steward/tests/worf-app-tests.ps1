# worf-app-tests.ps1 - BDD/TDD suite for US-DS-30 (the Worf native
# desktop app). Written from the acceptance criteria in
# stories/data-steward-stories-2026-12-09-native-app.md and the
# scenarios in us-ds-30-native-app.feature BEFORE the implementation
# existed.
#
# Layers, same split as worf-gui-tests.ps1 / worf-installer-tests.ps1:
#   * Unit layer - the app source, build script, and launcher are
#     present and parse; static rails on the source (no reveal route,
#     no direct vault access, no browser launch anywhere); the build
#     script compiles the app from source with the in-box csc.exe.
#   * Sandbox layer - the packaging cycle against a THROWAWAY root
#     in TEMP seeded as a minimal Worf install: the companion app
#     installer (Install-WorfApp.ps1) builds and lays the app down
#     with test shortcut names, a non-Worf root is refused, and the
#     companion app uninstaller removes the app and nothing else.
#     The throwaway tree is removed completely afterwards; the live
#     install is never uninstalled.
#   * Live layer - drives the installed app against the real steward:
#     an unauthenticated self-test must refuse; an authenticated
#     self-test (token read in memory only, exactly as the launcher
#     reads it) adds, edits, and deletes one clearly fake APP_TEST_*
#     entry through the management backend, round-trips a feature
#     toggle and restores it, and fetches a one-time code whose value
#     is never recorded - only its length. The window layer launches
#     the app through its launcher and proves a native window with
#     the Worf title exists, then closes it. The posture layer runs
#     the app's posture mode and requires a verdict with checks.
#     Fake values are generated in memory, compared in memory only,
#     and never printed; the purity layer scans the app log, the
#     audit log, and every suite output for them and for the token.
#
# Usage:  powershell -File worf-app-tests.ps1 [-Root <install dir>] [-SkipLive]
# Exit code: number of failed tests (0 = all green).

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [switch]$SkipLive
)

$ErrorActionPreference = 'Continue'
$script:pass = 0
$script:fail = 0
$script:failures = @()

function Record([string]$Name, [bool]$Ok, [string]$Detail = '') {
  if ($Ok) { $script:pass++ } else { $script:fail++; $script:failures += $Name }
  $tag = if ($Ok) { 'PASS' } else { 'FAIL' }
  Write-Output ("{0}: {1} {2}" -f $tag, $Name, $Detail)
}

$binDir       = Join-Path $Root 'bin'
$appDir       = Join-Path $Root 'app'
$appExe       = Join-Path $binDir 'WorfApp.exe'
$appSource    = Join-Path $appDir 'WorfApp.cs'
$buildScript  = Join-Path $appDir 'build-worf-app.ps1'
$launcher     = Join-Path $binDir 'worf-app-open.ps1'
$commonFile   = Join-Path $binDir 'worf-common.ps1'
$registryFile = Join-Path $Root 'state\data-classes.json'
$auditFile    = Join-Path $Root 'logs\audit.jsonl'
$appLogFile   = Join-Path $Root 'logs\app.log'
$featuresFile = Join-Path $Root 'state\features.json'
$testKey      = 'APP_TEST_ECHO_PASSWORD'

# Fake values: generated per run, held in memory only, never printed.
$fake1 = 'AppTest!' + [guid]::NewGuid().ToString('N').Substring(0, 16)
$fake2 = 'AppTest!' + [guid]::NewGuid().ToString('N').Substring(0, 20)

function Invoke-AppExe([string[]]$AppArgs, [hashtable]$Env, [int]$TimeoutSec, [string]$ResultPath) {
  # Start WorfApp.exe with an explicit environment (token + fake values
  # ride the environment of the child only), wait bounded, and report
  # the exit code. The environment values are never printed here.
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $appExe
  $psi.Arguments = ($AppArgs -join ' ')
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  if ($Env) {
    foreach ($k in $Env.Keys) {
      if ($null -eq $Env[$k]) { $psi.EnvironmentVariables.Remove($k) }
      else { $psi.EnvironmentVariables[$k] = [string]$Env[$k] }
    }
  }
  $p = [System.Diagnostics.Process]::Start($psi)
  if (-not $p.WaitForExit($TimeoutSec * 1000)) {
    try { $p.Kill() } catch { }
    $p.WaitForExit()
    return @{ ExitCode = -1; TimedOut = $true }
  }
  return @{ ExitCode = $p.ExitCode; TimedOut = $false }
}

function Invoke-PsFileCapture([string]$File, [string[]]$ArgList) {
  # Child-process invocation with an explicitly built argument string
  # (the GUI's Invoke-WorfChildScript pattern): Start-Process mangles
  # argument lists on this machine. Bounded by a hard timeout.
  $argText = '-NoProfile -ExecutionPolicy Bypass -File "' + $File + '"'
  foreach ($a in $ArgList) {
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
    return @{ ExitCode = -1; Text = 'child timed out after 300s' }
  }
  return @{ ExitCode = $p.ExitCode; Text = ([string]$so.Result + [string]$se.Result) }
}

function Read-StepResults([string]$Path) {
  $steps = @{}
  if (-not (Test-Path $Path)) { return $steps }
  foreach ($line in @(Get-Content $Path)) {
    if (-not $line.Trim()) { continue }
    try {
      $j = $line | ConvertFrom-Json
      $steps[[string]$j.step] = $j
    } catch { }
  }
  return $steps
}

# ---------------------------------------------------------------- unit layer

Record 'US-DS-30 app source exists'      (Test-Path $appSource)  $appSource
Record 'US-DS-30 build script exists'    (Test-Path $buildScript) $buildScript
Record 'US-DS-30 launcher exists'        (Test-Path $launcher)    $launcher

if (Test-Path $launcher) {
  $lt = $null; $le = $null
  [System.Management.Automation.Language.Parser]::ParseFile($launcher, [ref]$lt, [ref]$le) | Out-Null
  Record 'US-DS-30 launcher parses clean' ($null -eq $le -or $le.Count -eq 0)
  $launcherText = Get-Content $launcher -Raw
  Record 'US-DS-30 launcher reads the existing token store' ($launcherText -match 'Read-AgeEnvFile')
  Record 'US-DS-30 launcher never opens a browser' ($launcherText -notmatch 'Start-Process\s+"http')
}

if (Test-Path $appSource) {
  $src = Get-Content $appSource -Raw
  Record 'US-DS-30 app uses the owner token header' ($src -match 'X-Worf-Token')
  Record 'US-DS-30 app has no reveal route' ($src -notmatch 'entries/reveal')
  Record 'US-DS-30 app never reads the vault directly' (($src -notmatch 'get-secret') -and ($src -notmatch 'secrets\.env'))
  Record 'US-DS-30 app disables loopback proxy (Dec 8 lesson)' ($src -match 'Proxy\s*=\s*null')
  Record 'US-DS-30 app is a WinForms app' ($src -match 'System\.Windows\.Forms')
}

if (Test-Path $buildScript) {
  $bsText = Get-Content $buildScript -Raw
  Record 'US-DS-30 build uses the in-box csc' ($bsText -match 'csc\.exe')
  $tmpOut = Join-Path $env:TEMP ('worf-app-build-test-' + [guid]::NewGuid().ToString('N') + '.exe')
  $build = Invoke-PsFileCapture $buildScript @('-OutFile', $tmpOut)
  Record 'US-DS-30 build compiles from source' ((Test-Path $tmpOut) -and $build.ExitCode -eq 0) $build.Text
  if (Test-Path $tmpOut) {
    $fv = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($tmpOut)
    Record 'US-DS-30 built exe carries the Worf identity' ($fv.ProductName -match 'Worf')
    try {
      $asm = [System.Reflection.Assembly]::LoadFrom($tmpOut)
      $refs = @($asm.GetReferencedAssemblies() | ForEach-Object { $_.Name })
      Record 'US-DS-30 built exe references WinForms' ($refs -contains 'System.Windows.Forms')
    } catch {
      Record 'US-DS-30 built exe references WinForms' $false $_.Exception.Message
    }
    Remove-Item $tmpOut -Force -ErrorAction SilentlyContinue
  }
}

# ------------------------------------------------------------- sandbox layer
# Packaging cycle against a throwaway root (the US-DS-29 pattern): the
# fixture root is seeded as a minimal Worf install (bin\worf-server.ps1
# present - the marker the app installer guards on) and the fixture
# source tree carries the app source and launcher, so the sandbox
# proves the companion installer's cycle without ever touching the
# live install.

$appInstallerBin   = Join-Path $binDir 'Install-WorfApp.ps1'
$appUninstallerBin = Join-Path $binDir 'Uninstall-WorfApp.ps1'
$sbDispName   = 'Worf App Test'
$sbBase       = Join-Path $env:TEMP ('worf-app-test-' + [guid]::NewGuid().ToString('N'))
$sbSource     = Join-Path $sbBase 'source'
$sbRoot       = Join-Path $sbBase 'install'
$sbDesktopLnk = Join-Path ([Environment]::GetFolderPath('Desktop')) "$sbDispName.lnk"
$sbMenuLnk    = Join-Path ([Environment]::GetFolderPath('Programs')) "$sbDispName App.lnk"
$canSandbox   = (Test-Path $appInstallerBin) -and (Test-Path $appUninstallerBin) -and (Test-Path $appSource)

Record 'US-DS-30 sandbox prerequisites present' $canSandbox
Record 'US-DS-30 app installer is installed'   (Test-Path $appInstallerBin) $appInstallerBin
Record 'US-DS-30 app uninstaller is installed' (Test-Path $appUninstallerBin) $appUninstallerBin
if (Test-Path $appInstallerBin) {
  $aiText = Get-Content $appInstallerBin -Raw
  Record 'US-DS-30 app installer guards on a Worf install' ($aiText -match 'not_a_worf_install')
  Record 'US-DS-30 app installer builds via the build script' ($aiText -match 'build-worf-app')
}
if (Test-Path $appUninstallerBin) {
  $auText = Get-Content $appUninstallerBin -Raw
  Record 'US-DS-30 app uninstaller never touches state or vault paths' (($auText -notmatch 'Remove-Item[^\n]*state') -and ($auText -notmatch 'Remove-Item[^\n]*agent-vault'))
}

if ($canSandbox) {
  try {
    New-Item -ItemType Directory -Force -Path (Join-Path $sbSource 'src'), (Join-Path $sbSource 'app'), (Join-Path $sbRoot 'bin') | Out-Null
    Copy-Item $launcher (Join-Path $sbSource 'src\worf-app-open.ps1') -Force
    Copy-Item (Join-Path $appDir '*') (Join-Path $sbSource 'app') -Force -Recurse
    # The fixture root is a minimal Worf install: the marker file only.
    Set-Content -Path (Join-Path $sbRoot 'bin\worf-server.ps1') -Value '# fixture marker' -Encoding UTF8

    $inst = Invoke-PsFileCapture $appInstallerBin @('-Root', $sbRoot, '-SourceRoot', $sbSource,
                                                    '-ShortcutName', $sbDispName, '-DisplayName', $sbDispName)
    $instJson = $null
    foreach ($line in ($inst.Text -split "`n")) { try { $j = $line | ConvertFrom-Json; if ($j.receipt) { $instJson = $j } } catch { } }
    Record 'US-DS-30 sandbox install completes' ($inst.ExitCode -eq 0 -and $null -ne $instJson -and $instJson.receipt -eq 'done') $inst.Text
    Record 'US-DS-30 sandbox install reports the app installed' ($null -ne $instJson -and $instJson.app -eq 'installed') "app=$($instJson.app)"
    Record 'US-DS-30 sandbox app exe installed' (Test-Path (Join-Path $sbRoot 'bin\WorfApp.exe'))
    Record 'US-DS-30 sandbox app launcher installed' (Test-Path (Join-Path $sbRoot 'bin\worf-app-open.ps1'))
    Record 'US-DS-30 sandbox app source installed' (Test-Path (Join-Path $sbRoot 'app\WorfApp.cs'))
    Record 'US-DS-30 sandbox desktop shortcut created' (Test-Path $sbDesktopLnk)
    Record 'US-DS-30 sandbox start menu shortcut created' (Test-Path $sbMenuLnk)

    # Refusal: a root that is not a Worf install is refused untouched.
    $bogusRoot = Join-Path $sbBase 'bogus'
    New-Item -ItemType Directory -Force -Path $bogusRoot | Out-Null
    $refuse = Invoke-PsFileCapture $appInstallerBin @('-Root', $bogusRoot, '-SourceRoot', $sbSource)
    Record 'US-DS-30 app installer refuses a non-Worf root' ($refuse.ExitCode -ne 0 -and $refuse.Text -match 'not_a_worf_install') "exit=$($refuse.ExitCode)"

    $un = Invoke-PsFileCapture $appUninstallerBin @('-Root', $sbRoot, '-ShortcutName', $sbDispName, '-DisplayName', $sbDispName)
    Record 'US-DS-30 sandbox app uninstall completes' ($un.ExitCode -eq 0) $un.Text
    Record 'US-DS-30 sandbox uninstall removes the desktop shortcut' (-not (Test-Path $sbDesktopLnk))
    Record 'US-DS-30 sandbox uninstall removes the start menu shortcut' (-not (Test-Path $sbMenuLnk))
    Record 'US-DS-30 sandbox uninstall removes the app exe' (-not (Test-Path (Join-Path $sbRoot 'bin\WorfApp.exe')))
    Record 'US-DS-30 sandbox uninstall removes the app folder' (-not (Test-Path (Join-Path $sbRoot 'app')))
    Record 'US-DS-30 sandbox uninstall leaves the steward marker untouched' (Test-Path (Join-Path $sbRoot 'bin\worf-server.ps1'))
  } finally {
    Remove-Item $sbDesktopLnk, $sbMenuLnk -Force -ErrorAction SilentlyContinue
    Remove-Item $sbBase -Recurse -Force -ErrorAction SilentlyContinue
  }
}

# ---------------------------------------------------------------- live layer

if (-not $SkipLive) {
  Record 'US-DS-30 live app exe deployed' (Test-Path $appExe) $appExe
  $desktopLnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Worf.lnk'
  $menuLnk    = Join-Path ([Environment]::GetFolderPath('Programs')) 'Worf App.lnk'
  Record 'US-DS-30 live desktop shortcut exists' (Test-Path $desktopLnk)
  Record 'US-DS-30 live start menu app shortcut exists' (Test-Path $menuLnk)

  $featuresBefore = if (Test-Path $featuresFile) { Get-Content $featuresFile -Raw } else { $null }

  # Unauthenticated: no token in the environment -> the self-test must
  # refuse before any API step.
  $noAuthResult = Join-Path $env:TEMP ('worf-app-noauth-' + [guid]::NewGuid().ToString('N') + '.jsonl')
  $noAuth = Invoke-AppExe @('--selftest', $noAuthResult) @{ WORF_OWNER_TOKEN = $null } 60 $noAuthResult
  $noAuthSteps = Read-StepResults $noAuthResult
  Record 'US-DS-30 unauthenticated self-test refuses' ($noAuth.ExitCode -eq 2 -and $noAuthSteps.ContainsKey('auth') -and -not $noAuthSteps['auth'].ok) "exit=$($noAuth.ExitCode)"
  Remove-Item $noAuthResult -Force -ErrorAction SilentlyContinue

  # Authenticated: the owner token is read in memory only, the same way
  # the launcher reads it, and handed to the app through its
  # environment. It is never printed and never written by this suite.
  . $commonFile
  $tokens = Read-AgeEnvFile -Path (Join-Path $Root 'state\worf-tokens.age') -KeyFile $AgeKeyFile
  $ownerToken = if ($null -ne $tokens) { [string]$tokens['WORF_OWNER_TOKEN'] } else { $null }
  Record 'US-DS-30 suite could read the owner token in memory' ([bool]$ownerToken)

  if ($ownerToken) {
    $selfResult = Join-Path $env:TEMP ('worf-app-selftest-' + [guid]::NewGuid().ToString('N') + '.jsonl')
    $env = @{ WORF_OWNER_TOKEN = $ownerToken; WORF_ROOT = $Root
              WORF_APP_TEST_KEY = $testKey; WORF_APP_TEST_VALUE = $fake1; WORF_APP_TEST_VALUE2 = $fake2 }
    $run = Invoke-AppExe @('--selftest', $selfResult) $env 600 $selfResult
    $steps = Read-StepResults $selfResult
    foreach ($stepName in @('auth', 'health', 'status', 'entries', 'add', 'entries_contains', 'edit_value', 'delete', 'entries_absent', 'feature_roundtrip', 'totp', 'clients')) {
      $ok = $steps.ContainsKey($stepName) -and [bool]$steps[$stepName].ok
      Record "US-DS-30 self-test step: $stepName" $ok $(if ($steps.ContainsKey($stepName)) { [string]$steps[$stepName].detail } else { 'step missing' })
    }
    Record 'US-DS-30 self-test exit code is clean' ($run.ExitCode -eq 0) "exit=$($run.ExitCode)"

    # Purity: the fake values, and the token, appear in NO artifact.
    $haystacks = @()
    if (Test-Path $selfResult)  { $haystacks += (Get-Content $selfResult -Raw) }
    if (Test-Path $appLogFile)  { $haystacks += (Get-Content $appLogFile -Raw) }
    if (Test-Path $auditFile)   { $haystacks += (Get-Content $auditFile -Raw) }
    $joined = $haystacks -join "`n"
    Record 'US-DS-30 purity: fake value 1 in no log or output' (-not $joined.Contains($fake1))
    Record 'US-DS-30 purity: fake value 2 in no log or output' (-not $joined.Contains($fake2))
    Record 'US-DS-30 purity: owner token in no log or output' (-not $joined.Contains($ownerToken))
    Record 'US-DS-30 purity: self-test reports no code value' ((Get-Content $selfResult -Raw) -notmatch '"code"\s*:\s*"')
    Remove-Item $selfResult -Force -ErrorAction SilentlyContinue
    $ownerToken = $null; $tokens = $null

    # The machine is left as found: fake key gone, toggles restored.
    $reg = Read-WorfRegistry -Path $registryFile
    Record 'US-DS-30 cleanup: fake key removed from the registry' ($null -ne $reg -and -not $reg.ContainsKey($testKey))
    $featuresAfter = if (Test-Path $featuresFile) { Get-Content $featuresFile -Raw } else { $null }
    Record 'US-DS-30 cleanup: feature state restored' ($featuresBefore -eq $featuresAfter)
  }

  # Window: launch through the launcher and prove the native window.
  $launch = Invoke-PsFileCapture $launcher @()
  $winOk = $false; $winTitle = ''
  for ($i = 0; $i -lt 30 -and -not $winOk; $i++) {
    Start-Sleep -Seconds 2
    $proc = Get-Process -Name 'WorfApp' -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($proc -and $proc.MainWindowTitle) { $winOk = ($proc.MainWindowTitle -match 'Worf'); $winTitle = $proc.MainWindowTitle }
  }
  Record 'US-DS-30 launcher opens the native Worf window' $winOk "title=$winTitle"
  Get-Process -Name 'WorfApp' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue

  # Posture through the app: a verdict with checks, findings only.
  $postureResult = Join-Path $env:TEMP ('worf-app-posture-' + [guid]::NewGuid().ToString('N') + '.json')
  $pr = Invoke-AppExe @('--posture', $postureResult) @{ WORF_ROOT = $Root } 600 $postureResult
  $pj = $null
  if (Test-Path $postureResult) { try { $pj = Get-Content $postureResult -Raw | ConvertFrom-Json } catch { } }
  Record 'US-DS-30 posture mode returns a verdict' ($null -ne $pj -and [bool]$pj.ok -and $pj.overall -in @('pass', 'warn', 'fail')) "overall=$($pj.overall)"
  Record 'US-DS-30 posture mode returns checks' ($null -ne $pj -and [int]$pj.checks -ge 5) "checks=$($pj.checks)"
  Remove-Item $postureResult -Force -ErrorAction SilentlyContinue
}

Write-Output ("RESULT: {0} passed, {1} failed" -f $script:pass, $script:fail)
if ($script:failures.Count -gt 0) { Write-Output ("FAILED: " + ($script:failures -join '; ')) }
exit $script:fail
