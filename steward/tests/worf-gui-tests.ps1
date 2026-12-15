# worf-gui-tests.ps1 - BDD/TDD suite for US-DS-21 (the Worf management
# GUI). Written from the acceptance criteria in
# stories/data-steward-stories-2026-12-08-gui.md and the scenarios in
# us-ds-21-worf-gui.feature BEFORE the implementation existed.
#
# Two layers, same split as worf-tests.ps1 / worf-import-tests.ps1:
#   * Unit layer - synthetic fixtures only; dot-sources the GUI script's
#     functions (-LibraryOnly) and worf-common.ps1. Runs anywhere the
#     scripts are present.
#   * Live layer - drives the real GUI over HTTP on 127.0.0.1:23912
#     against the installed steward and the real vault, using clearly
#     fake GUI_TEST_* entries, then removes every test entry it created
#     and restores every toggle, leaving the machine exactly as found.
#     Fake values are compared in memory only and never printed.
#
# Usage:  powershell -File worf-gui-tests.ps1 [-Root <install dir>] [-SkipLive]
# Exit code: number of failed tests (0 = all green).

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$VaultPath  = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [int]   $GuiPort    = 23912,
  [switch]$SkipLive
)

$ErrorActionPreference = 'Continue'
$script:pass = 0
$script:fail = 0

function Record([string]$Name, [bool]$Ok, [string]$Detail = '') {
  if ($Ok) { $script:pass++ } else { $script:fail++ }
  $tag = if ($Ok) { 'PASS' } else { 'FAIL' }
  Write-Output ("{0}: {1} {2}" -f $tag, $Name, $Detail)
}

$binDir       = Join-Path $Root 'bin'
$guiFile      = Join-Path $binDir 'worf-gui.ps1'
$commonFile   = Join-Path $binDir 'worf-common.ps1'
$callFile     = Join-Path $binDir 'worf-call.ps1'
$registryFile = Join-Path $Root 'state\data-classes.json'
$auditFile    = Join-Path $Root 'logs\audit.jsonl'
$guiLogFile   = Join-Path $Root 'logs\gui.log'
$featuresFile = Join-Path $Root 'state\features.json'
$getSecret    = Join-Path $env:USERPROFILE 'agent-vault\bin\get-secret.ps1'

# Fake values: compared in memory only, never printed by this suite.
$fake1        = 'GuiTest!fake-value-0001'
$fake2        = 'GuiTest!fake-value-0002-longer'
$fakeImportPw = 'GuiTest!fake-import-0003'
$fakeSeed     = 'JBSWY3DPEHPK3PXP'
$keyA         = 'GUI_TEST_ALPHA_PASSWORD'
$keyB         = 'GUI_TEST_BETA_PASSWORD'

# ---------------------------------------------------------------- unit layer
if (-not (Test-Path $guiFile)) {
  Record 'US-DS-21 gui script exists' $false "missing: $guiFile"
} else {
  Record 'US-DS-21 gui script exists' $true
  . $commonFile
  . $guiFile -LibraryOnly

  # Feature state defaults: no file -> every feature enabled.
  $tmpRoot = Join-Path $env:TEMP ('worf-gui-unit-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path (Join-Path $tmpRoot 'state') | Out-Null
  $st = Get-WorfFeatureState -Root $tmpRoot
  Record 'US-DS-21 feature defaults all enabled' ($st.fill_on_desktop -and $st.export_import -and $st.register_at_use)

  $set = Set-WorfFeatureEnabled -Root $tmpRoot -Feature 'fill_on_desktop' -Enabled $false
  $st2 = Get-WorfFeatureState -Root $tmpRoot
  Record 'US-DS-21 feature toggle persists' ($set -and (-not $st2.fill_on_desktop) -and $st2.export_import)
  Record 'US-DS-21 Test-WorfFeatureEnabled honors off' (-not (Test-WorfFeatureEnabled -Root $tmpRoot -Feature 'fill_on_desktop'))
  Record 'US-DS-21 Test-WorfFeatureEnabled honors on' (Test-WorfFeatureEnabled -Root $tmpRoot -Feature 'export_import')
  $badSet = Set-WorfFeatureEnabled -Root $tmpRoot -Feature 'nonsense_feature' -Enabled $true
  Record 'US-DS-21 unknown feature refused' (-not $badSet)
  Remove-Item $tmpRoot -Recurse -Force -ErrorAction SilentlyContinue

  # Class-preservation helper: keys whose class a rebuild would change.
  $before = @{ 'AAA' = 'logins'; 'BBB' = 'banking'; 'CCC' = 'logins' }
  $after  = @{ 'AAA' = 'logins'; 'BBB' = 'logins'; 'CCC' = 'logins'; 'DDD' = 'general' }
  $drift = @(Get-WorfClassDrift -Before $before -After $after)
  Record 'US-DS-21 class drift detects only changed keys' ($drift.Count -eq 1 -and $drift[0] -eq 'BBB') "drift=$($drift -join ',')"

  # Key-name validation for the add form.
  Record 'US-DS-21 key validation accepts conventional key' (Test-WorfGuiKeyName 'EXAMPLE_SITE_PASSWORD')
  Record 'US-DS-21 key validation refuses lowercase/space' (-not (Test-WorfGuiKeyName 'bad key'))
  Record 'US-DS-21 key validation refuses empty' (-not (Test-WorfGuiKeyName ''))

  # TOTP detection (US-DS-21 addendum): class 'totp' or the _TOTP key
  # convention marks a seed entry.
  Record 'US-DS-21 totp detected by class' (Test-WorfGuiTotpEntry 'EXAMPLE_PASSWORD' 'totp')
  Record 'US-DS-21 totp detected by key convention' (Test-WorfGuiTotpEntry 'EXAMPLE_TOTP' 'logins')
  Record 'US-DS-21 plain password is not totp' (-not (Test-WorfGuiTotpEntry 'EXAMPLE_PASSWORD' 'logins'))

  # TOTP reveal guard: refused before any vault read (the fake seed key
  # is not in the vault, so a vault read would answer vault_key_absent;
  # the totp reason proves the guard fired first).
  $guard = Reveal-WorfGuiEntryValue 'GUI_TEST_TOTP'
  Record 'US-DS-21 reveal refused for a totp seed' ($guard.receipt -eq 'blocked' -and $guard.reason -eq 'totp_seed_not_revealable') "reason=$($guard.reason)"

  # Mocked totp_code action: the steward action is a separate build and
  # may not be live yet, so the success shape is covered against a stub.
  $script:stubCalls = 0
  function Invoke-WorfServiceRequest([hashtable]$BodyObj) {
    $script:stubCalls++
    if ($BodyObj.action -eq 'totp_code') {
      return [pscustomobject]@{ receipt = 'done'; code = '123456'; seconds_remaining = 17 }
    }
    return [pscustomobject]@{ receipt = 'blocked'; reason = 'unknown_action' }
  }
  $code = Get-WorfGuiTotpCode 'GUI_TEST_TOTP'
  Record 'US-DS-21 totp code passes through (mocked action)' ($code.receipt -eq 'done' -and $code.code -eq '123456' -and $code.seconds_remaining -eq 17)
  $notTotp = Get-WorfGuiTotpCode 'GUI_TEST_PLAIN_PASSWORD'
  Record 'US-DS-21 totp code refused for a non-totp entry' ($notTotp.receipt -eq 'blocked' -and $notTotp.reason -eq 'not_totp_entry')

  # Guided-export state derivation (pure): furthest state wins.
  Record 'US-DS-21 guided state: none yet' ((Get-WorfGuiGuidedExportState @()) -eq 'not-started')
  Record 'US-DS-21 guided state: waiting for authentication' ((Get-WorfGuiGuidedExportState @('Opening Brave', 'Waiting for Windows authentication...')) -eq 'waiting-for-authentication')
  Record 'US-DS-21 guided state: file detected beats waiting' ((Get-WorfGuiGuidedExportState @('Waiting for Windows authentication...', 'Export file detected: Passwords.csv')) -eq 'file-detected')
  Record 'US-DS-21 guided state: imported beats detected' ((Get-WorfGuiGuidedExportState @('Export file detected: Passwords.csv', 'imported: 2 skipped: 1')) -eq 'imported')
  Record 'US-DS-21 guided state: destroyed means completed' ((Get-WorfGuiGuidedExportState @('imported: 2 skipped: 1', 'plaintext export destroyed')) -eq 'completed')

  # Guided export + setup checkbox, exercised against a STAND-IN
  # guided-export script (the real build is a separate agent's): the
  # stand-in prints the flow's progress lines, and the GUI layer must
  # start it, surface its states, and honor the setup checkbox.
  $geRoot = Join-Path $env:TEMP ('worf-gui-guided-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path (Join-Path $geRoot 'logs'), (Join-Path $geRoot 'state') | Out-Null
  $standin = Join-Path $geRoot 'worf-guided-export.ps1'
  @("Write-Output 'Opening Brave at the passwords page'",
    "Write-Output 'Waiting for Windows authentication...'",
    'Start-Sleep -Seconds 2',
    "Write-Output 'Export file detected: Passwords.csv'",
    'Start-Sleep -Milliseconds 600',
    "Write-Output 'imported: 2 skipped: 1'",
    "Write-Output 'plaintext export destroyed'") | Set-Content -Path $standin -Encoding UTF8
  $script:GuidedExportPath = $standin
  $script:GuidedExportOut  = Join-Path $geRoot 'logs\guided-export-output.txt'
  $script:GuidedExportErr  = Join-Path $geRoot 'logs\guided-export-error.txt'
  $script:SetupStatePath   = Join-Path $geRoot 'state\setup.json'

  $setup0 = Get-WorfGuiSetup
  Record 'US-DS-21 setup starts uncompleted' ($setup0.completed -eq $false)
  $setupOff = Complete-WorfGuiSetup $false
  Record 'US-DS-21 setup completes with the box unchecked' ($setupOff.receipt -eq 'done' -and $setupOff.completed -eq $true)
  Record 'US-DS-21 unchecked setup does not invoke the guided export' ($null -eq $setupOff.guided_export)
  $setupSaved = Get-Content $script:SetupStatePath -Raw | ConvertFrom-Json
  Record 'US-DS-21 setup choice persisted as opt-out' ($setupSaved.completed -eq $true -and $setupSaved.guided_export_on_setup -eq $false)
  Remove-Item $script:SetupStatePath -Force

  $setupOn = Complete-WorfGuiSetup $true
  Record 'US-DS-21 checked setup invokes the guided export' ($null -ne $setupOn.guided_export -and $setupOn.guided_export.receipt -eq 'done') "receipt=$($setupOn.guided_export.receipt)"
  $seenWaiting = $false; $finalState = ''
  for ($i = 0; $i -lt 20; $i++) {
    $gs = Get-WorfGuiGuidedExportStatus
    if ($gs.state -eq 'waiting-for-authentication') { $seenWaiting = $true }
    $finalState = $gs.state
    if ($finalState -eq 'completed') { break }
    Start-Sleep -Milliseconds 500
  }
  Record 'US-DS-21 guided progress surfaces the waiting state' $seenWaiting
  Record 'US-DS-21 guided run completes with the file destroyed' ($finalState -eq 'completed') "state=$finalState"
  $gsFinal = Get-WorfGuiGuidedExportStatus
  Record 'US-DS-21 guided status carries the import counts' (($gsFinal.lines -join ' ') -match 'imported: 2 skipped: 1')
  Remove-Item $geRoot -Recurse -Force -ErrorAction SilentlyContinue

  # Regression (root-caused Dec 8, 2026): the status response embeds
  # audit-log lines. Raw Get-Content output objects carry provider
  # properties (PSPath/PSDrive/PSProvider) and ConvertTo-Json on them
  # explodes into the provider object graph - every authenticated API
  # call hung. The GUI casts lines to plain strings; this test drives
  # the real status function (real audit log) through serialization.
  $stObj = Get-WorfGuiStatus
  $stJson = $stObj | ConvertTo-Json -Compress -Depth 8
  Record 'US-DS-21 status serializes clean (no provider graph)' ($stJson.Length -gt 20 -and $stJson -notmatch 'PSPath' -and $stJson -match '"receipt":"done"') "chars=$($stJson.Length)"

  # Authorized AIs (MCP addendum): the store belongs to the MCP build.
  # Exercised against a seeded stand-in store in a temp root; the GUI
  # must refuse to invent the store when it is absent, project only
  # display-safe fields, and honor approve/revoke.
  $clRoot = Join-Path $env:TEMP ('worf-gui-clients-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path (Join-Path $clRoot 'state') | Out-Null
  $script:ClientsPath = Join-Path $clRoot 'state\authorized-clients.json'
  $cl0 = Get-WorfGuiClients
  Record 'US-DS-21 clients list reports store not live' ($cl0.receipt -eq 'done' -and $cl0.available -eq $false -and @($cl0.clients).Count -eq 0)
  $clAddBlocked = Add-WorfGuiClient 'Standin AI' 'standard'
  Record 'US-DS-21 client add refused while the store is absent' ($clAddBlocked.receipt -eq 'blocked' -and $clAddBlocked.reason -eq 'clients_store_unavailable')
  (@{ clients = @() } | ConvertTo-Json) | Set-Content -Path $script:ClientsPath -Encoding UTF8
  $clBadTier = Add-WorfGuiClient 'Standin AI' 'superuser'
  Record 'US-DS-21 client add refuses an unknown tier' ($clBadTier.receipt -eq 'blocked' -and $clBadTier.reason -eq 'unknown_tier')
  $clAdd = Add-WorfGuiClient 'Standin AI' 'standard'
  Record 'US-DS-21 client add returns the safe projection' ($clAdd.receipt -eq 'done' -and $clAdd.client.name -eq 'Standin AI' -and $clAdd.client.status -eq 'active' -and $clAdd.client.id -match '^ai-')
  $clList = Get-WorfGuiClients
  $clJson = $clList | ConvertTo-Json -Compress -Depth 8
  Record 'US-DS-21 clients list shows the approved AI' ($clList.available -eq $true -and @($clList.clients).Count -eq 1)
  Record 'US-DS-21 clients payload carries no credential fields' ($clJson -notmatch '"(token|secret|credential|password|api_key)"\s*:')
  $clRevoke = Revoke-WorfGuiClient $clAdd.client.id
  $clList2 = Get-WorfGuiClients
  Record 'US-DS-21 client revoke lands' ($clRevoke.receipt -eq 'done' -and @($clList2.clients)[0].status -eq 'revoked')
  $clRevokeBad = Revoke-WorfGuiClient 'ai-doesnotexist'
  Record 'US-DS-21 revoke of an unknown client refused' ($clRevokeBad.receipt -eq 'blocked' -and $clRevokeBad.reason -eq 'unknown_client')
  Remove-Item $clRoot -Recurse -Force -ErrorAction SilentlyContinue
}

# The GUI script sets $ErrorActionPreference='Stop' for its own process;
# the suite runs under Continue so one bad call cannot abort the run.
$ErrorActionPreference = 'Continue'

# ---------------------------------------------------------------- live layer
function Invoke-GuiApi {
  param([string]$Method, [string]$Path, [hashtable]$Body, [hashtable]$Headers)
  $req = [System.Net.HttpWebRequest]::Create("http://127.0.0.1:$GuiPort$Path")
  $req.Method = $Method
  # Mutating calls run vault operations + a steward restart on a
  # desktop that is often heavily loaded; they legitimately take
  # minutes. A short client timeout abandons the call mid-operation
  # and wedges the GUI's single-threaded loop for every later test
  # (observed Dec 8, 2026), so the suite waits as long as the work
  # can take.
  $req.Timeout = 300000
  $req.ReadWriteTimeout = 300000
  if ($Headers) { foreach ($h in $Headers.Keys) { $req.Headers[$h] = $Headers[$h] } }
  if ($Body) {
    $bytes = [Text.Encoding]::UTF8.GetBytes(($Body | ConvertTo-Json -Compress))
    $req.ContentType = 'application/json'
    $req.ContentLength = $bytes.Length
    $s = $req.GetRequestStream(); $s.Write($bytes, 0, $bytes.Length); $s.Close()
  }
  try {
    $resp = $req.GetResponse()
    $sr = New-Object IO.StreamReader($resp.GetResponseStream())
    $raw = $sr.ReadToEnd(); $sr.Close()
    $json = $null; try { $json = $raw | ConvertFrom-Json } catch { }
    return @{ Status = [int]$resp.StatusCode; Raw = $raw; Json = $json }
  } catch [System.Net.WebException] {
    $r = $_.Exception.Response
    if ($null -eq $r) { return @{ Status = 0; Raw = ''; Json = $null } }
    $sr = New-Object IO.StreamReader($r.GetResponseStream())
    $raw = $sr.ReadToEnd(); $sr.Close()
    $json = $null; try { $json = $raw | ConvertFrom-Json } catch { }
    return @{ Status = [int]$r.StatusCode; Raw = $raw; Json = $json }
  }
}

function Get-OwnerToken {
  . $commonFile
  $paths = Get-WorfPaths -Root $Root
  $tokens = Read-AgeEnvFile -Path $paths.TokensAge -KeyFile $AgeKeyFile
  if ($null -eq $tokens) { return $null }
  return [string]$tokens['WORF_OWNER_TOKEN']
}

function Get-SecretChild([string]$Key) {
  # get-secret.ps1 answers a missing key with a terminating error, so
  # it is always called as a child process here: a read-back for an
  # absent key must record a result, never kill the suite.
  $out = powershell -NoProfile -ExecutionPolicy Bypass -File $getSecret $Key 2>$null
  if ($LASTEXITCODE -ne 0) { return $null }
  return ($out | Out-String).Trim()
}

function Invoke-WorfCall([string]$Action, [string]$Key, [string]$Target) {
  $args = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $callFile, '-Action', $Action, '-AsOwner')
  if ($Key)    { $args += @('-Key', $Key) }
  if ($Target) { $args += @('-Target', $Target) }
  $out = powershell @args 2>$null
  try { return ($out | ConvertFrom-Json) } catch { return $null }
}

if (-not $SkipLive) {
  # Make sure the GUI is up (start its scheduled task if needed).
  $up = $false
  try { $h = Invoke-GuiApi 'GET' '/' $null $null; $up = ($h.Status -eq 200) } catch { }
  if (-not $up) {
    Start-ScheduledTask -TaskName 'Worf-Gui' -ErrorAction SilentlyContinue
    for ($i = 0; $i -lt 15 -and -not $up; $i++) {
      Start-Sleep -Seconds 2
      try { $h = Invoke-GuiApi 'GET' '/' $null $null; $up = ($h.Status -eq 200) } catch { }
    }
  }
  Record 'US-DS-21 gui page serves' $up
  if ($up) {
    Record 'US-DS-21 gui page names Worf' ($h.Raw -match 'Worf')

    $listeners = @(Get-NetTCPConnection -LocalPort $GuiPort -State Listen -ErrorAction SilentlyContinue)
    $bindOk = ($listeners.Count -ge 1) -and (@($listeners | Where-Object { $_.LocalAddress -ne '127.0.0.1' }).Count -eq 0)
    Record 'US-DS-21 gui binds 127.0.0.1 only' $bindOk ("addrs=" + (($listeners | Select-Object -ExpandProperty LocalAddress) -join ','))

    $noAuth = Invoke-GuiApi 'GET' '/api/status' $null $null
    Record 'US-DS-21 api refuses no credential' ($noAuth.Status -eq 401) "status=$($noAuth.Status)"
    $badAuth = Invoke-GuiApi 'GET' '/api/status' $null @{ 'X-Worf-Token' = 'wrong-token-value' }
    Record 'US-DS-21 api refuses wrong credential' ($badAuth.Status -eq 401) "status=$($badAuth.Status)"

    $ownerToken = Get-OwnerToken
    Record 'US-DS-21 owner token readable for tests' ($null -ne $ownerToken)
    $auth = @{ 'X-Worf-Token' = $ownerToken }

    $status = Invoke-GuiApi 'GET' '/api/status' $null $auth
    Record 'US-DS-21 status ok with owner token' ($status.Status -eq 200 -and $status.Json.receipt -eq 'done') "status=$($status.Status)"
    if ($status.Json) {
      Record 'US-DS-21 status shows steward version' ($status.Json.steward.version -eq '0.3.0') "version=$($status.Json.steward.version)"
      Record 'US-DS-21 status shows key count' ($status.Json.keyCount -ge 70) "count=$($status.Json.keyCount)"
      Record 'US-DS-21 status shows features' ($null -ne $status.Json.features.fill_on_desktop)
    }

    # ---- add entry A through the GUI
    $add = Invoke-GuiApi 'POST' '/api/entries' @{ key = $keyA; class = 'general'; value = $fake1; account = 'gui-test@example.test'; location = 'GUI test fixture' } $auth
    Record 'US-DS-21 gui add returns done' ($add.Status -eq 200 -and $add.Json.receipt -eq 'done') "status=$($add.Status)"
    $pres = Invoke-WorfCall 'presence_check' $keyA $null
    Record 'US-DS-21 added key proven by presence_check' ($null -ne $pres -and $pres.present -eq $true)
    $reg = Get-Content $registryFile -Raw | ConvertFrom-Json
    Record 'US-DS-21 added key registered with chosen class' ($reg.PSObject.Properties.Name -contains $keyA -and [string]$reg.$keyA -eq 'general')

    $entries = Invoke-GuiApi 'GET' '/api/entries' $null $auth
    $entA = @($entries.Json.entries | Where-Object { $_.key -eq $keyA })
    Record 'US-DS-21 entries list shows new key' ($entA.Count -eq 1)
    Record 'US-DS-21 entries list never carries the value' (-not $entries.Raw.Contains($fake1))
    if ($entA.Count -eq 1) {
      Record 'US-DS-21 entries list shows metadata' ($entA[0].metadata.account -eq 'gui-test@example.test')
    }

    # ---- reveal (explicit, per item) + purity
    $rev = Invoke-GuiApi 'POST' '/api/entries/reveal' @{ key = $keyA } $auth
    Record 'US-DS-21 reveal returns the value to the owner' ($rev.Status -eq 200 -and $rev.Json.value -eq $fake1)
    $auditTail = Get-Content $auditFile -Tail 30 | Out-String
    Record 'US-DS-21 reveal audited as metadata' ($auditTail -match 'gui_reveal' -and $auditTail -match $keyA)
    $auditAll = Get-Content $auditFile -Raw
    Record 'US-DS-21 audit log purity (no fake value)' (-not $auditAll.Contains($fake1))
    if (Test-Path $guiLogFile) {
      Record 'US-DS-21 gui log purity (no fake value)' (-not (Get-Content $guiLogFile -Raw).Contains($fake1))
    }

    # ---- edit value
    $edit = Invoke-GuiApi 'POST' '/api/entries/edit-value' @{ key = $keyA; value = $fake2 } $auth
    Record 'US-DS-21 gui edit-value returns done' ($edit.Status -eq 200 -and $edit.Json.receipt -eq 'done')
    $readBack = Get-SecretChild $keyA
    Record 'US-DS-21 edited value reads back (length)' ($null -ne $readBack -and $readBack.Length -eq $fake2.Length -and $readBack -eq $fake2)
    Record 'US-DS-21 old value no longer reads back' ($readBack -ne $fake1)

    # ---- edit metadata: class + account
    $meta = Invoke-GuiApi 'POST' '/api/entries/edit-meta' @{ key = $keyA; class = 'logins'; account = 'gui-test2@example.test' } $auth
    Record 'US-DS-21 gui edit-meta returns done' ($meta.Status -eq 200 -and $meta.Json.receipt -eq 'done')
    $reg2 = Get-Content $registryFile -Raw | ConvertFrom-Json
    Record 'US-DS-21 class edit landed in registry' ([string]$reg2.$keyA -eq 'logins')
    $badMeta = Invoke-GuiApi 'POST' '/api/entries/edit-meta' @{ key = $keyA; class = 'not-a-class' } $auth
    Record 'US-DS-21 invalid class refused' ($badMeta.Json.receipt -eq 'blocked')

    # ---- fill toggle honored by the steward service itself
    $tog = Invoke-GuiApi 'POST' '/api/features' @{ feature = 'fill_on_desktop'; enabled = $false } $auth
    Record 'US-DS-21 toggle off persists' ($tog.Json.receipt -eq 'done' -and $tog.Json.features.fill_on_desktop -eq $false)
    $fillBlocked = Invoke-WorfCall 'fill_on_desktop' 'VAULT_SELFTEST' 'dry-run'
    Record 'US-DS-21 service refuses fill when disabled' ($null -ne $fillBlocked -and $fillBlocked.receipt -eq 'blocked' -and $fillBlocked.reason -eq 'feature_disabled') "reason=$($fillBlocked.reason)"
    $tog2 = Invoke-GuiApi 'POST' '/api/features' @{ feature = 'fill_on_desktop'; enabled = $true } $auth
    $fillOk = Invoke-WorfCall 'fill_on_desktop' 'VAULT_SELFTEST' 'dry-run'
    Record 'US-DS-21 fill works again when re-enabled' ($null -ne $fillOk -and $fillOk.receipt -eq 'done')

    # ---- register-at-use toggle gates the GUI add path
    $tog3 = Invoke-GuiApi 'POST' '/api/features' @{ feature = 'register_at_use'; enabled = $false } $auth
    $addBlocked = Invoke-GuiApi 'POST' '/api/entries' @{ key = $keyB; class = 'logins'; value = $fake1 } $auth
    Record 'US-DS-21 gui add refused when register-at-use off' ($addBlocked.Json.receipt -eq 'blocked' -and $addBlocked.Json.reason -eq 'feature_disabled')
    $tog4 = Invoke-GuiApi 'POST' '/api/features' @{ feature = 'register_at_use'; enabled = $true } $auth
    $addB = Invoke-GuiApi 'POST' '/api/entries' @{ key = $keyB; class = 'logins'; value = $fake1 } $auth
    Record 'US-DS-21 gui add works when register-at-use on' ($addB.Json.receipt -eq 'done')

    # ---- import dry-run through the GUI layer
    $csvPath = Join-Path $env:TEMP 'worf-gui-test-export.csv'
    @('name,url,username,password,note',
      ('GuiTest,https://guitest.example.test/login,gui-tester,' + $fakeImportPw + ',')
    ) | Set-Content -Path $csvPath -Encoding UTF8
    $dry = Invoke-GuiApi 'POST' '/api/import/dryrun' @{ path = $csvPath } $auth
    Record 'US-DS-21 gui import dry-run reports the entry' ($dry.Json.receipt -eq 'done' -and $dry.Json.output -match '1')
    Record 'US-DS-21 gui import dry-run shows no value' (-not $dry.Raw.Contains($fakeImportPw))
    Record 'US-DS-21 dry-run leaves the file in place' (Test-Path $csvPath)
    $presImp = Invoke-WorfCall 'presence_check' 'GUITEST_PASSWORD' $null
    Record 'US-DS-21 dry-run wrote nothing to the vault' ($null -eq $presImp -or $presImp.present -ne $true)
    Remove-Item $csvPath -Force -ErrorAction SilentlyContinue

    # ---- TOTP entries (US-DS-21 addendum): seed never shown, no
    # reveal, current code via the steward's totp_code action. The
    # action is a separate build: if it is not live yet, the GUI route
    # must still pass the service's refusal through plainly, and the
    # unit layer's mocked-action tests carry the success shape.
    $policyNow = Get-Content (Join-Path $Root 'state\policy.json') -Raw | ConvertFrom-Json
    $totpLive = $policyNow.actions -contains 'totp_code'
    if ($totpLive) {
      $totpClass = if ($policyNow.classes -contains 'totp') { 'totp' } else { 'logins' }
      $addT = Invoke-GuiApi 'POST' '/api/entries' @{ key = 'GUI_TEST_TOTP'; class = $totpClass; value = $fakeSeed } $auth
      Record 'US-DS-21 gui add of a totp seed returns done' ($addT.Json.receipt -eq 'done')
      $entriesT = Invoke-GuiApi 'GET' '/api/entries' $null $auth
      $entT = @($entriesT.Json.entries | Where-Object { $_.key -eq 'GUI_TEST_TOTP' })
      Record 'US-DS-21 entries list flags the totp entry' ($entT.Count -eq 1 -and $entT[0].totp -eq $true)
      Record 'US-DS-21 entries list never carries the seed' (-not $entriesT.Raw.Contains($fakeSeed))
      $revT = Invoke-GuiApi 'POST' '/api/entries/reveal' @{ key = 'GUI_TEST_TOTP' } $auth
      Record 'US-DS-21 reveal refused for the totp seed (live)' ($revT.Json.receipt -eq 'blocked' -and $revT.Json.reason -eq 'totp_seed_not_revealable')
      $codeT = Invoke-GuiApi 'POST' '/api/entries/totp-code' @{ key = 'GUI_TEST_TOTP' } $auth
      $codeOk = ($codeT.Json.receipt -eq 'done' -and ([string]$codeT.Json.code -match '^\d{6}$') -and $codeT.Json.seconds_remaining -ge 1 -and $codeT.Json.seconds_remaining -le 30)
      Record 'US-DS-21 totp code returned with seconds remaining' $codeOk "receipt=$($codeT.Json.receipt)"
      if ($codeT.Json.code) {
        $auditNow = Get-Content $auditFile -Raw
        Record 'US-DS-21 totp code written to no log' (-not $auditNow.Contains([string]$codeT.Json.code))
      }
      $delT = Invoke-GuiApi 'POST' '/api/entries/delete' @{ key = 'GUI_TEST_TOTP'; confirm = $true } $auth
      Record 'US-DS-21 cleanup delete of the totp seed' ($delT.Json.receipt -eq 'done')
    } else {
      $codeW = Invoke-GuiApi 'POST' '/api/entries/totp-code' @{ key = 'GUI_TEST_TOTP' } $auth
      Record 'US-DS-21 totp-code route wired (action not live yet; mocked unit coverage)' ($codeW.Json.receipt -eq 'blocked') "reason=$($codeW.Json.reason)"
    }

    # ---- first-run setup + guided Brave export (addenda): the live
    # layer reads setup state and the guided status, and only POSTs a
    # start when the guided build is absent (a blocked refusal starts
    # nothing). It never launches a real guided export - that flow
    # opens Brave on the owner's desktop and waits for his Windows
    # password; the stand-in unit tests above carry the run coverage.
    $setupLive = Invoke-GuiApi 'GET' '/api/setup' $null $auth
    Record 'US-DS-21 setup state readable' ($setupLive.Status -eq 200 -and $setupLive.Json.receipt -eq 'done' -and $null -ne $setupLive.Json.completed) "status=$($setupLive.Status)"
    $geStatus = Invoke-GuiApi 'GET' '/api/import/guided-export/status' $null $auth
    $knownStates = @('not-live', 'ready', 'not-started', 'running', 'waiting-for-authentication', 'file-detected', 'imported', 'completed')
    Record 'US-DS-21 guided-export status wired' ($geStatus.Status -eq 200 -and $geStatus.Json.receipt -eq 'done' -and ($knownStates -contains [string]$geStatus.Json.state)) "state=$($geStatus.Json.state)"
    if ($geStatus.Json.available -eq $true) {
      Record 'US-DS-21 guided export present (not started by tests; owner action)' $true
    } else {
      $geStart = Invoke-GuiApi 'POST' '/api/import/guided-export' @{} $auth
      Record 'US-DS-21 guided-export route wired (build not live yet; stand-in coverage)' ($geStart.Json.receipt -eq 'blocked' -and $geStart.Json.reason -eq 'guided_export_unavailable') "reason=$($geStart.Json.reason)"
    }

    # ---- Authorized AIs panel (MCP addendum): read-only live check.
    # The store is the MCP build's; the live layer never writes it.
    $clientsLive = Invoke-GuiApi 'GET' '/api/clients' $null $auth
    Record 'US-DS-21 clients endpoint answers' ($clientsLive.Status -eq 200 -and $clientsLive.Json.receipt -eq 'done' -and $null -ne $clientsLive.Json.available) "status=$($clientsLive.Status)"
    if ($clientsLive.Json) {
      Record 'US-DS-21 live clients payload carries no credential fields' ($clientsLive.Raw -notmatch '"(token|secret|credential|password|api_key)"\s*:')
    }

    # ---- delete: needs confirmation, then removes everything
    $delNo = Invoke-GuiApi 'POST' '/api/entries/delete' @{ key = $keyA; confirm = $false } $auth
    Record 'US-DS-21 delete without confirmation refused' ($delNo.Json.receipt -eq 'blocked')
    $presStill = Invoke-WorfCall 'presence_check' $keyA $null
    Record 'US-DS-21 unconfirmed delete changed nothing' ($null -ne $presStill -and $presStill.present -eq $true)
    $del = Invoke-GuiApi 'POST' '/api/entries/delete' @{ key = $keyA; confirm = $true } $auth
    Record 'US-DS-21 gui delete returns done' ($del.Json.receipt -eq 'done')
    $presGone = Invoke-WorfCall 'presence_check' $keyA $null
    Record 'US-DS-21 deleted key no longer present' ($null -eq $presGone -or $presGone.present -ne $true)
    $regGone = Get-Content $registryFile -Raw | ConvertFrom-Json
    Record 'US-DS-21 deleted key left the registry' ($regGone.PSObject.Properties.Name -notcontains $keyA)
    $vaultGone = Get-SecretChild $keyA
    Record 'US-DS-21 deleted value left the vault' ([string]::IsNullOrEmpty([string]$vaultGone))

    $delB = Invoke-GuiApi 'POST' '/api/entries/delete' @{ key = $keyB; confirm = $true } $auth
    Record 'US-DS-21 cleanup delete of second test key' ($delB.Json.receipt -eq 'done')

    # ---- final purity + state restoration
    $auditFinal = Get-Content $auditFile -Raw
    $purity = (-not $auditFinal.Contains($fake1)) -and (-not $auditFinal.Contains($fake2)) -and (-not $auditFinal.Contains($fakeImportPw)) -and (-not $auditFinal.Contains($fakeSeed))
    if (Test-Path $guiLogFile) { $purity = $purity -and (-not (Get-Content $guiLogFile -Raw).Contains($fake2)) }
    Record 'US-DS-21 final purity: no fake value in any log' $purity
    $featFinal = Get-Content $featuresFile -Raw | ConvertFrom-Json
    Record 'US-DS-21 features left all enabled' ($featFinal.fill_on_desktop -ne $false -and $featFinal.export_import -ne $false -and $featFinal.register_at_use -ne $false)
  }
}

Write-Output ("RESULT: {0} passed, {1} failed" -f $script:pass, $script:fail)
exit $script:fail
