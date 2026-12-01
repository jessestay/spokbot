# worf-tests.ps1 - BDD/TDD test suite for the Worf data steward (Phase 1).
# Tests are written from the acceptance criteria in
# stories/data-steward-stories-2026-12-01.md (US-DS-01..US-DS-06).
#
# Two layers:
#   * Policy unit tests - in-memory SYNTHETIC fixtures only (no real key names,
#     no real values). These run anywhere.
#   * Live tests - run against the installed steward on this machine: health,
#     presence checks, a dry-run fill, receipt hygiene, and the audit-log
#     purity scan (decrypts the vault in memory and proves no value appears in
#     the audit log, the server log, or any receipt captured during the run).
#
# Usage:  powershell -File worf-tests.ps1 [-Root <install dir>] [-SkipLive]
# Exit code: number of failed tests (0 = all green).

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [int]   $Port       = 23911,
  [string]$VaultPath  = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [switch]$SkipLive
)

$ErrorActionPreference = 'Continue'
$script:pass = 0
$script:fail = 0
$script:receipts = @()

function Record([string]$Name, [bool]$Ok, [string]$Detail = '') {
  if ($Ok) { $script:pass++ } else { $script:fail++ }
  $tag = if ($Ok) { 'PASS' } else { 'FAIL' }
  Write-Output ("{0}: {1} {2}" -f $tag, $Name, $Detail)
}

$binDir = Join-Path $Root 'bin'
$policyFile = Join-Path $binDir 'worf-policy.ps1'
$commonFile = Join-Path $binDir 'worf-common.ps1'
$callFile   = Join-Path $binDir 'worf-call.ps1'

# ---------------------------------------------------------------- policy unit
if ((Test-Path $policyFile) -and (Test-Path $commonFile)) {
  . $commonFile
  . $policyFile

  $fxRegistry = @{
    'EXAMPLE_BANK_ACCT'  = 'banking'
    'EXAMPLE_TAX_ID'     = 'tax-ids'
    'EXAMPLE_SITE_LOGIN' = 'logins'
    'EXAMPLE_NOTE'       = 'general'
    'EXAMPLE_WEIRD'      = 'no-such-class'
  }
  $fxPolicy = ('{ "version": 1, "classes": ["logins","banking","tax-ids","general"], ' +
               '"ownerOnlyClasses": ["banking","tax-ids"], ' +
               '"actions": ["presence_check","fill_on_desktop","list_classes"] }') | ConvertFrom-Json

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'owner' -Key 'EXAMPLE_BANK_ACCT' -Action 'fill_on_desktop'
  Record 'US-DS-02 owner + banking + fill -> allow' ($d.decision -eq 'allow') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_BANK_ACCT' -Action 'fill_on_desktop'
  Record 'US-DS-02 crew + banking + fill -> blocked owner_only_class' ($d.decision -eq 'blocked' -and $d.reason -eq 'owner_only_class') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_TAX_ID' -Action 'presence_check'
  Record 'US-DS-02 crew + tax-ids + presence -> blocked owner_only_class' ($d.decision -eq 'blocked' -and $d.reason -eq 'owner_only_class') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'owner' -Key 'EXAMPLE_TAX_ID' -Action 'presence_check'
  Record 'US-DS-02 owner + tax-ids + presence -> allow' ($d.decision -eq 'allow') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_SITE_LOGIN' -Action 'presence_check'
  Record 'US-DS-01 crew + logins + presence -> allow' ($d.decision -eq 'allow') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role $null -Key 'EXAMPLE_SITE_LOGIN' -Action 'presence_check'
  Record 'US-DS-02 no token -> blocked unauthenticated' ($d.decision -eq 'blocked' -and $d.reason -eq 'unauthenticated') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'intruder' -Key 'EXAMPLE_SITE_LOGIN' -Action 'presence_check'
  Record 'US-DS-02 unknown role -> blocked unauthenticated' ($d.decision -eq 'blocked' -and $d.reason -eq 'unauthenticated') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_WEIRD' -Action 'presence_check'
  Record 'US-DS-02 unknown class -> blocked unknown_class (fail closed)' ($d.decision -eq 'blocked' -and $d.reason -eq 'unknown_class') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_NOT_REGISTERED' -Action 'presence_check'
  Record 'US-DS-01/06 unregistered key -> blocked unregistered_key' ($d.decision -eq 'blocked' -and $d.reason -eq 'unregistered_key') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key $null -Action 'list_classes'
  Record 'US-DS-04 crew + list_classes -> allow' ($d.decision -eq 'allow') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_SITE_LOGIN' -Action 'delete_everything'
  Record 'US-DS-02 unknown action -> blocked unknown_action' ($d.decision -eq 'blocked' -and $d.reason -eq 'unknown_action') "decision=$($d.decision) reason=$($d.reason)"
} else {
  Record 'policy modules present (worf-common.ps1 + worf-policy.ps1)' $false "missing under $binDir"
}

# ------------------------------------------------------------------ live tests
if (-not $SkipLive) {
  # Health (US-DS-04): metadata only, fixed field set.
  try {
    $h = Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 5
    $names = @($h.PSObject.Properties.Name)
    $onlyMeta = (@($names | Where-Object { $_ -notin @('status','service','version') }).Count -eq 0)
    Record 'US-DS-04 health returns ok + metadata fields only' ($h.status -eq 'ok' -and $onlyMeta) "fields=$($names -join ',')"
    $script:receipts += ($h | ConvertTo-Json -Compress)
  } catch {
    Record 'US-DS-04 health returns ok + metadata fields only' $false "error: $($_.Exception.Message)"
  }

  if (Test-Path $callFile) {
    function Call-Worf([string]$Action, [string]$Key, [string]$Target, [switch]$AsOwner) {
      $args = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $callFile, '-Action', $Action, '-Root', $Root, '-Port', $Port, '-AgeKeyFile', $AgeKeyFile)
      if ($Key)    { $args += @('-Key', $Key) }
      if ($Target) { $args += @('-Target', $Target) }
      if ($AsOwner){ $args += '-AsOwner' }
      $raw = & powershell @args 2>$null
      $script:receipts += ($raw -join "`n")
      try { return (($raw -join "`n") | ConvertFrom-Json) } catch { return $null }
    }

    $r = Call-Worf -Action 'presence_check' -Key 'VAULT_SELFTEST'
    Record 'US-DS-01 live presence_check VAULT_SELFTEST -> done, present=true' ($null -ne $r -and $r.receipt -eq 'done' -and $r.present -eq $true) "receipt=$($r.receipt) present=$($r.present)"

    $r = Call-Worf -Action 'presence_check' -Key 'WORF_TEST_ABSENT_KEY'
    Record 'US-DS-01 live presence_check absent key -> done, present=false' ($null -ne $r -and $r.receipt -eq 'done' -and $r.present -eq $false) "receipt=$($r.receipt) present=$($r.present)"

    $r = Call-Worf -Action 'presence_check' -Key 'DESKTOP_AGENT_TOKEN'
    Record 'US-DS-01 live presence_check DESKTOP_AGENT_TOKEN -> well-formed receipt' ($null -ne $r -and $r.receipt -eq 'done') "receipt=$($r.receipt) present=$($r.present)"

    $r = Call-Worf -Action 'presence_check' -Key 'WORF_NOT_A_REAL_KEY'
    Record 'US-DS-01 live presence_check unregistered key -> blocked unregistered_key' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'unregistered_key') "receipt=$($r.receipt) reason=$($r.reason)"

    $r = Call-Worf -Action 'fill_on_desktop' -Key 'VAULT_SELFTEST' -Target 'dry-run'
    Record 'US-DS-05 live fill dry-run -> done, dryRun receipt only' ($null -ne $r -and $r.receipt -eq 'done' -and $r.dryRun -eq $true -and $r.filled -eq $false) "receipt=$($r.receipt) dryRun=$($r.dryRun)"

    $r = Call-Worf -Action 'list_classes'
    Record 'US-DS-06 live list_classes -> classes incl. logins, names only' ($null -ne $r -and $r.receipt -eq 'done' -and $null -ne $r.classes.logins) "receipt=$($r.receipt)"

    # Unauthenticated request must be blocked at the API layer (US-DS-02).
    try {
      $body = @{ action = 'presence_check'; key = 'VAULT_SELFTEST' } | ConvertTo-Json -Compress
      $resp = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$Port/request" -ContentType 'application/json' -Body $body -TimeoutSec 5
      $script:receipts += ($resp | ConvertTo-Json -Compress)
      Record 'US-DS-02 live request without token -> blocked unauthenticated' ($resp.receipt -eq 'blocked' -and $resp.reason -eq 'unauthenticated') "receipt=$($resp.receipt) reason=$($resp.reason)"
    } catch {
      Record 'US-DS-02 live request without token -> blocked unauthenticated' $false "error: $($_.Exception.Message)"
    }
  } else {
    Record 'worf-call.ps1 present for live tests' $false "missing: $callFile"
  }

  # Audit-log purity (US-DS-03): no vault value may appear in the audit log,
  # the server log, or any receipt captured during this run.
  if (Test-Path $commonFile) {
    . $commonFile
    $paths = Get-WorfPaths -Root $Root
    $vault = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
    if ($null -ne $vault) {
      $haystacks = @()
      foreach ($f in @($paths.AuditLog, $paths.ServerLog)) {
        if (Test-Path $f) { $haystacks += (Get-Content $f -Raw) }
      }
      $haystacks += ($script:receipts -join "`n")
      $hay = $haystacks -join "`n"
      # Exclusion, by design: list_classes returns key NAMES as metadata
      # (US-DS-06). If a stored value happens to be identical to some entry's
      # key name, a substring scan cannot distinguish "name emitted as name"
      # from "value emitted as value". Such collisions are counted and
      # reported, and every other value is still scanned in full.
      $nameSet = @($vault.Keys)
      $leaks = 0; $checked = 0; $collisions = 0
      foreach ($k in $vault.Keys) {
        $v = [string]$vault[$k]
        if ($v.Length -lt 4) { continue }
        if ($nameSet -contains $v) { $collisions++; continue }
        $checked++; if ($hay.Contains($v)) { $leaks++ }
      }
      Record 'US-DS-03 audit purity: zero vault values in audit log, server log, receipts' ($leaks -eq 0) "values_checked=$checked leaks=$leaks name_collisions_excluded=$collisions"

      $auditExists = Test-Path $paths.AuditLog
      $entryOk = $false
      if ($auditExists) {
        $last = Get-Content $paths.AuditLog -Tail 1 | ConvertFrom-Json
        $fields = @($last.PSObject.Properties.Name)
        $entryOk = (@($fields | Where-Object { $_ -notin @('ts','requester','key','class','action','decision','reason','result','retrieved') }).Count -eq 0)
      }
      Record 'US-DS-03 audit entries carry metadata fields only' ($auditExists -and $entryOk) "audit_exists=$auditExists fields_ok=$entryOk"
    } else {
      Record 'US-DS-03 audit purity scan could run (vault readable)' $false 'vault unreadable from test process'
    }
  }
}

Write-Output ("TESTS: {0} passed, {1} failed" -f $script:pass, $script:fail)
exit $script:fail
