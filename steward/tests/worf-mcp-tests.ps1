# worf-mcp-tests.ps1 - BDD/TDD test suite for the Worf MCP interface
# (US-DS-25, stories/data-steward-stories-2026-12-08-mcp-interface.md,
# tests/us-ds-24-mcp-interface.feature).
#
# Layers:
#   * Unit - policy decisions for the v5 actions and the authorized-
#     clients store functions, synthetic fixtures in a temp dir (the
#     store itself is exercised against the desktop's age key, following
#     the bank/metadata store test pattern).
#   * Live service - the new steward actions over raw HTTP with tokens
#     read in memory only: fill_totp tiering, client register/list/
#     revoke, identity in the audit, last-used updates.
#   * Live MCP - the Node scenario driver (worf-mcp-driver.mjs) spawns
#     the real server over stdio per credential class: handshake, no
#     auth, wrong token, crew tier, owner tier, client lifecycle,
#     the no-see scan over EVERY tool, and the lockout.
#   * Purity - no test value, seed, generated code, or issued client
#     credential appears in the audit log, the server log, or the MCP
#     audit file.
#
# Fake data only. The suite creates two test vault keys
# (MCPTEST_PASSWORD / MCPTEST_TOTP), registers them, and removes them
# in teardown, restoring the vault and registry to their prior counts.
# The guided-export MCP scenario launches the real guided export once;
# teardown kills any leftover guided-export process.
#
# Usage:  powershell -File worf-mcp-tests.ps1 [-Root <install dir>] [-SkipLive]
# Exit code: number of failed tests (0 = all green).

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [int]   $Port       = 23911,
  [string]$TaskName   = 'Worf-DataSteward',
  [string]$VaultPath  = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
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

$binDir    = Join-Path $Root 'bin'
$commonFile = Join-Path $binDir 'worf-common.ps1'
$policyFile = Join-Path $binDir 'worf-policy.ps1'
$mcpDir     = Join-Path $binDir 'worf-mcp'
$serverJs   = Join-Path $mcpDir 'server.js'
$testsDir   = Join-Path $Root 'tests'
$driverJs   = Join-Path $testsDir 'worf-mcp-driver.mjs'

$TEST_PW_KEY   = 'MCPTEST_PASSWORD'
$TEST_TOTP_KEY = 'MCPTEST_TOTP'
$TEST_PW_VALUE = 'EXAMPLE_MCP_PASSWORD_VALUE_5c1e9a'
$TEST_TOTP_SEED = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'   # RFC 6238 reference seed
$FIXTURE_PW = 'EXAMPLE_FIXTURE_PASSWORD_77aa'

# ---------------------------------------------------------------- unit layer
if ((Test-Path $commonFile) -and (Test-Path $policyFile)) {
  . $commonFile
  . $policyFile

  $fxRegistry = @{ 'EXAMPLE_LOGIN' = 'logins'; 'EXAMPLE_TOTP' = 'totp'; 'EXAMPLE_BANK' = 'banking' }
  $fxPolicy = ('{ "version": 5, "classes": ["logins","banking","tax-ids","general","totp"], ' +
               '"ownerOnlyClasses": ["banking","tax-ids"], ' +
               '"actions": ["presence_check","fill_on_desktop","list_classes","list_inventory","verify_inventory_entry","register_inventory_entry","totp_code","fill_totp","list_clients","register_client","revoke_client"] }') | ConvertFrom-Json

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_TOTP' -Action 'fill_totp'
  Record 'US-DS-25 policy crew + fill_totp -> blocked owner_required' ($d.decision -eq 'blocked' -and $d.reason -eq 'owner_required') "decision=$($d.decision) reason=$($d.reason)"
  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'owner' -Key 'EXAMPLE_TOTP' -Action 'fill_totp'
  Record 'US-DS-25 policy owner + fill_totp -> allow (class totp)' ($d.decision -eq 'allow' -and $d.class -eq 'totp') "decision=$($d.decision) reason=$($d.reason)"
  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key $null -Action 'list_clients'
  Record 'US-DS-25 policy crew + list_clients -> allow' ($d.decision -eq 'allow') "decision=$($d.decision) reason=$($d.reason)"
  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'owner' -Key $null -Action 'list_clients'
  Record 'US-DS-25 policy owner + list_clients -> allow' ($d.decision -eq 'allow') "decision=$($d.decision) reason=$($d.reason)"
  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key $null -Action 'register_client'
  Record 'US-DS-25 policy crew + register_client -> blocked owner_required' ($d.decision -eq 'blocked' -and $d.reason -eq 'owner_required') "decision=$($d.decision) reason=$($d.reason)"
  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'owner' -Key $null -Action 'register_client'
  Record 'US-DS-25 policy owner + register_client -> allow' ($d.decision -eq 'allow') "decision=$($d.decision) reason=$($d.reason)"
  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key $null -Action 'revoke_client'
  Record 'US-DS-25 policy crew + revoke_client -> blocked owner_required' ($d.decision -eq 'blocked' -and $d.reason -eq 'owner_required') "decision=$($d.decision) reason=$($d.reason)"
  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role $null -Key $null -Action 'list_clients'
  Record 'US-DS-25 policy no role + list_clients -> blocked unauthenticated' ($d.decision -eq 'blocked' -and $d.reason -eq 'unauthenticated') "decision=$($d.decision) reason=$($d.reason)"
  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_MISSING' -Action 'fill_totp'
  Record 'US-DS-25 policy fill_totp unregistered key -> blocked unregistered_key' ($d.decision -eq 'blocked' -and $d.reason -eq 'unregistered_key') "decision=$($d.decision) reason=$($d.reason)"

  # ------------------------------------------------ clients store functions
  if (Test-Path $AgeKeyFile) {
    $tmpDir = Join-Path ([IO.Path]::GetTempPath()) ('worf-clients-test-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
    $storePath = Join-Path $tmpDir 'clients.age'
    try {
      $empty = Read-WorfClients -Path $storePath -KeyFile $AgeKeyFile
      Record 'US-DS-25 clients store: missing store reads as empty allowlist' ($null -ne $empty -and @($empty.clients).Count -eq 0) "clients=$(@($empty.clients).Count)"

      $store = [pscustomobject]@{ version = 1; clients = @() }
      $r1 = Invoke-WorfClientRegister -Store $store -Name 'Example Client One' -Tier 'crew'
      $e1 = $r1.entry
      Record 'US-DS-25 register mutation: entry shape (id slug, tier, credential >= 40 chars, not revoked)' ($r1.ok -eq $true -and $null -ne $e1 -and $e1.id -match '^[a-z0-9][a-z0-9\-]{1,60}$' -and $e1.tier -eq 'crew' -and ([string]$e1.token).Length -ge 40 -and $e1.revoked -eq $false) "ok=$($r1.ok) id=$($e1.id)"

      $r2 = Invoke-WorfClientRegister -Store $store -Name 'Example Client One' -Tier 'owner'
      Record 'US-DS-25 register mutation: same display name gets a distinct id + credential' ($r2.ok -eq $true -and $r2.entry.id -ne $e1.id -and $r2.entry.token -ne $e1.token) "ok=$($r2.ok)"

      $badTier = Invoke-WorfClientRegister -Store $store -Name 'Example Bad' -Tier 'superuser'
      Record 'US-DS-25 register mutation: unknown tier -> refused invalid_client' ($badTier.ok -eq $false -and $badTier.reason -eq 'invalid_client') "ok=$($badTier.ok) reason=$($badTier.reason)"

      $w = Write-WorfClients -Path $storePath -KeyFile $AgeKeyFile -Store $store
      Record 'US-DS-25 clients store write -> ok, age-encrypted file exists' ($w.ok -eq $true -and (Test-Path $storePath)) "ok=$($w.ok) reason=$($w.reason)"
      $rawStore = if (Test-Path $storePath) { [IO.File]::ReadAllText($storePath) } else { '' }
      Record 'US-DS-25 clients store on disk is ciphertext (no credential, no client name in plaintext)' ((-not $rawStore.Contains([string]$e1.token)) -and (-not $rawStore.Contains('Example Client One'))) "ciphertext_only=$((-not $rawStore.Contains([string]$e1.token)))"

      $back = Read-WorfClients -Path $storePath -KeyFile $AgeKeyFile
      Record 'US-DS-25 clients store read-back: 2 clients with ids, tiers, timestamps' ($null -ne $back -and @($back.clients).Count -eq 2 -and $null -ne $back.clients[0].created_at) "clients=$(@($back.clients).Count)"

      $hit = Resolve-WorfClient -Token ([string]$e1.token) -Store $back
      Record 'US-DS-25 resolve: issued credential resolves to its client' ($null -ne $hit -and $hit.id -eq $e1.id -and $hit.tier -eq 'crew') "id=$($hit.id)"
      $miss = Resolve-WorfClient -Token 'EXAMPLE_NOT_A_TOKEN_000000000000000000000000' -Store $back
      Record 'US-DS-25 resolve: unknown credential resolves to nothing' ($null -eq $miss) "resolved=$($null -ne $miss)"

      $who = Resolve-WorfRequester -Token ([string]$e1.token) -Tokens @{ WORF_OWNER_TOKEN = 'EXAMPLE_OWNER_TOK'; WORF_CREW_TOKEN = 'EXAMPLE_CREW_TOK' } -Clients $back
      Record 'US-DS-25 requester: client credential -> role=tier, requester=client id' ($who.role -eq 'crew' -and $who.requester -eq $e1.id) "role=$($who.role) requester=$($who.requester)"
      $who = Resolve-WorfRequester -Token 'EXAMPLE_OWNER_TOK' -Tokens @{ WORF_OWNER_TOKEN = 'EXAMPLE_OWNER_TOK'; WORF_CREW_TOKEN = 'EXAMPLE_CREW_TOK' } -Clients $back
      Record 'US-DS-25 requester: legacy owner token -> owner/owner (unchanged)' ($who.role -eq 'owner' -and $who.requester -eq 'owner') "role=$($who.role) requester=$($who.requester)"
      $who = Resolve-WorfRequester -Token 'EXAMPLE_NOPE' -Tokens @{ WORF_OWNER_TOKEN = 'EXAMPLE_OWNER_TOK' } -Clients $back
      Record 'US-DS-25 requester: unknown credential -> anonymous' ($null -eq $who.role -and $who.requester -eq 'anonymous') "requester=$($who.requester)"

      $rv = Invoke-WorfClientRevoke -Store $back -ClientId $e1.id
      Record 'US-DS-25 revoke mutation: ok, entry marked revoked with timestamp' ($rv.ok -eq $true -and $rv.entry.revoked -eq $true -and $null -ne $rv.entry.revoked_at) "ok=$($rv.ok)"
      $afterRevoke = Resolve-WorfClient -Token ([string]$e1.token) -Store $back
      Record 'US-DS-25 resolve after revoke: credential resolves to nothing' ($null -eq $afterRevoke) "resolved=$($null -ne $afterRevoke)"
      $rv2 = Invoke-WorfClientRevoke -Store $back -ClientId 'no-such-client'
      Record 'US-DS-25 revoke mutation: unknown id -> client_not_found' ($rv2.ok -eq $false -and $rv2.reason -eq 'client_not_found') "ok=$($rv2.ok) reason=$($rv2.reason)"

      $poison = [pscustomobject]@{ version = 1; clients = @([pscustomobject]@{ id = 'bad-client'; name = 'Bad'; tier = 'superuser'; token = 'EXAMPLE_TOKEN_VALUE_0123456789abcdef0123456789'; created_at = '2026-12-08T00:00:00.0000000Z'; revoked = $false; revoked_at = $null; last_used_at = $null }) }
      $wBad = Write-WorfClients -Path (Join-Path $tmpDir 'poison.age') -KeyFile $AgeKeyFile -Store $poison
      Record 'US-DS-25 clients store write refuses an entry with an unknown tier' ($wBad.ok -eq $false) "ok=$($wBad.ok) reason=$($wBad.reason)"
    } catch {
      Record 'US-DS-25 clients store function tests run' $false "error: $($_.Exception.GetType().Name): $($_.Exception.Message)"
    } finally {
      Remove-Item $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
    }
  } else {
    Record 'US-DS-25 clients store tests could run (age key present)' $false "keyfile=$AgeKeyFile"
  }
} else {
  Record 'US-DS-25 policy/common modules present' $false "missing under $binDir"
}

Record 'US-DS-25 MCP server file present (bin\worf-mcp\server.js)' (Test-Path $serverJs) "path=$serverJs"
Record 'US-DS-25 MCP helper present (bin\worf-mcp\worf-mcp-helper.ps1)' (Test-Path (Join-Path $mcpDir 'worf-mcp-helper.ps1')) "path=$mcpDir"

# ------------------------------------------------------------------ live layer
if (-not $SkipLive) {
  . $commonFile
  $paths = Get-WorfPaths -Root $Root
  $setSecret    = Join-Path $env:USERPROFILE 'agent-vault\bin\set-secret.ps1'
  $removeSecret = Join-Path $env:USERPROFILE 'agent-vault\bin\remove-secret.ps1'
  $initRegistry = Join-Path $binDir 'worf-init-registry.ps1'
  $issuedClientToken = $null
  $liveClientId = $null

  function Restart-Steward {
    Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    try {
      $conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
      foreach ($cn in @($conns)) { Stop-Process -Id $cn.OwningProcess -Force -ErrorAction SilentlyContinue }
    } catch { }
    Start-Sleep -Seconds 1
    Start-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
    for ($i = 0; $i -lt 30; $i++) {
      Start-Sleep -Seconds 1
      try { $h = Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 3; if ($h.status -eq 'ok') { return $true } } catch { }
    }
    return $false
  }

  function Raw-Worf([string]$Token, [hashtable]$BodyObj) {
    $headers = @{}
    if ($Token) { $headers['X-Worf-Token'] = $Token }
    $body = $BodyObj | ConvertTo-Json -Compress
    try {
      return Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$Port/request" -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 45
    } catch { return $null }
  }

  function Get-VaultCount {
    $v = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
    if ($null -eq $v) { return -1 }
    $n = $v.Keys.Count
    $v = $null
    return $n
  }

  $tokens = Read-AgeEnvFile -Path $paths.TokensAge -KeyFile $AgeKeyFile
  if ($null -eq $tokens) {
    Record 'US-DS-25 live layer could run (worf tokens readable)' $false 'tokens unavailable'
  } else {
    $crewTok  = [string]$tokens['WORF_CREW_TOKEN']
    $ownerTok = [string]$tokens['WORF_OWNER_TOKEN']
    $tokens = $null

    $vaultBefore = Get-VaultCount
    $featuresExisted = Test-Path $paths.Features
    $featuresBackup = $null
    if ($featuresExisted) { $featuresBackup = Get-Content $paths.Features -Raw }

    $fixtureDir = Join-Path ([IO.Path]::GetTempPath()) ('worf-mcp-fixture-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force -Path $fixtureDir | Out-Null
    $fixtureCsv = Join-Path $fixtureDir 'fixture-export.csv'
    @(
      'name,url,username,password,note'
      "MCP Fixture One,https://mcpone.example.com,mcpuser1,$FIXTURE_PW,"
      'MCP Fixture Two,https://mcptwo.example.com,mcpuser2,EXAMPLE_FIXTURE_PASSWORD_88bb,'
    ) | Set-Content -Path $fixtureCsv -Encoding UTF8

    try {
      # ---- setup: two fake vault keys, registered, steward restarted
      & $setSecret -Name $TEST_PW_KEY -Value $TEST_PW_VALUE | Out-Null
      $totpUri = ConvertTo-WorfOtpAuth -Secret $TEST_TOTP_SEED -Label 'MCPTEST'
      & $setSecret -Name $TEST_TOTP_KEY -Value $totpUri | Out-Null
      & powershell -NoProfile -ExecutionPolicy Bypass -File $initRegistry -Root $Root -Force 2>$null | Out-Null
      $up = Restart-Steward
      $vaultSetupNames = @()
      $vSetup = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
      if ($null -ne $vSetup) { $vaultSetupNames = @($vSetup.Keys); $vSetup = $null }
      Record 'US-DS-25 live setup: test keys stored + registered, steward healthy' ($up -and ($vaultSetupNames -contains $TEST_PW_KEY) -and ($vaultSetupNames -contains $TEST_TOTP_KEY)) "vault_before=$vaultBefore vault_now=$(Get-VaultCount)"

      $reg = Read-WorfRegistry -Path $paths.Registry
      Record 'US-DS-25 live setup: registry classes for test keys (logins / totp)' ($reg[$TEST_PW_KEY] -eq 'logins' -and $reg[$TEST_TOTP_KEY] -eq 'totp') "pw=$($reg[$TEST_PW_KEY]) totp=$($reg[$TEST_TOTP_KEY])"

      # ---- service-level: fill_totp tiering + shape
      $r = Raw-Worf $crewTok @{ action = 'fill_totp'; key = $TEST_TOTP_KEY; target = 'dry-run' }
      Record 'US-DS-25 live steward crew fill_totp -> blocked owner_required' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'owner_required') "receipt=$($r.receipt) reason=$($r.reason)"

      $r = Raw-Worf $ownerTok @{ action = 'fill_totp'; key = $TEST_TOTP_KEY; target = 'dry-run' }
      $rJson = if ($null -ne $r) { $r | ConvertTo-Json -Compress } else { '' }
      Record 'US-DS-25 live steward owner fill_totp dry-run -> done, seconds_remaining, NO code field' ($null -ne $r -and $r.receipt -eq 'done' -and $r.filled -eq $false -and ($r.PSObject.Properties.Name -contains 'seconds_remaining') -and ($r.PSObject.Properties.Name -notcontains 'code')) "receipt=$($r.receipt) fields=$($r.PSObject.Properties.Name -join ',')"

      $r = Raw-Worf $ownerTok @{ action = 'fill_totp'; key = $TEST_PW_KEY; target = 'dry-run' }
      Record 'US-DS-25 live steward fill_totp on password key -> blocked not_a_totp_key' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'not_a_totp_key') "receipt=$($r.receipt) reason=$($r.reason)"

      # ---- service-level: client administration
      $r = Raw-Worf $crewTok @{ action = 'register_client'; name = 'MCP Suite Live Client'; tier = 'crew' }
      Record 'US-DS-25 live steward crew register_client -> blocked owner_required' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'owner_required') "receipt=$($r.receipt) reason=$($r.reason)"

      $r = Raw-Worf $ownerTok @{ action = 'register_client'; name = 'MCP Suite Live Client'; tier = 'crew' }
      if ($null -ne $r -and $r.receipt -eq 'done') { $liveClientId = [string]$r.client; $issuedClientToken = [string]$r.token }
      Record 'US-DS-25 live steward owner register_client -> done, credential issued once' ($null -ne $liveClientId -and $liveClientId -ne '' -and $null -ne $issuedClientToken -and $issuedClientToken.Length -ge 40) "client=$liveClientId"

      $r = Raw-Worf $crewTok @{ action = 'list_clients' }
      $entry = $null
      if ($null -ne $r -and $null -ne $r.clients) { $entry = @($r.clients | Where-Object { $_.id -eq $liveClientId })[0] }
      $listJson = if ($null -ne $r) { $r | ConvertTo-Json -Compress -Depth 6 } else { '' }
      Record 'US-DS-25 live steward list_clients -> client metadata, credential nowhere in the response' ($null -ne $entry -and $entry.name -eq 'MCP Suite Live Client' -and $entry.tier -eq 'crew' -and $entry.revoked -eq $false -and ($null -eq $issuedClientToken -or -not $listJson.Contains($issuedClientToken))) "found=$($null -ne $entry)"

      if ($issuedClientToken) {
        $r = Raw-Worf $issuedClientToken @{ action = 'presence_check'; key = $TEST_PW_KEY }
        Record 'US-DS-25 live steward client credential presence_check -> done present=true' ($null -ne $r -and $r.receipt -eq 'done' -and $r.present -eq $true) "receipt=$($r.receipt) present=$($r.present)"

        $auditTail = (Get-Content $paths.AuditLog -Tail 60) -join "`n"
        Record 'US-DS-25 live steward audit names the client id as requester' ($auditTail.Contains(('"requester":"' + $liveClientId + '"'))) "client=$liveClientId"

        $r = Raw-Worf $crewTok @{ action = 'list_clients' }
        $entry2 = $null
        if ($null -ne $r -and $null -ne $r.clients) { $entry2 = @($r.clients | Where-Object { $_.id -eq $liveClientId })[0] }
        Record 'US-DS-25 live steward last_used_at recorded after client use' ($null -ne $entry2 -and $null -ne $entry2.last_used_at -and $entry2.last_used_at -ne '') "last_used=$($entry2.last_used_at)"

        $r = Raw-Worf $ownerTok @{ action = 'revoke_client'; client = $liveClientId }
        Record 'US-DS-25 live steward owner revoke_client -> done revoked=true' ($null -ne $r -and $r.receipt -eq 'done' -and $r.revoked -eq $true) "receipt=$($r.receipt) revoked=$($r.revoked)"

        $r = Raw-Worf $issuedClientToken @{ action = 'presence_check'; key = $TEST_PW_KEY }
        Record 'US-DS-25 live steward revoked client credential -> blocked unauthenticated' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'unauthenticated') "receipt=$($r.receipt) reason=$($r.reason)"

        $r = Raw-Worf $ownerTok @{ action = 'revoke_client'; client = 'definitely-not-a-client' }
        Record 'US-DS-25 live steward revoke unknown client -> blocked client_not_found' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'client_not_found') "receipt=$($r.receipt) reason=$($r.reason)"
      } else {
        Record 'US-DS-25 live client lifecycle could run (registration issued a credential)' $false 'no credential captured'
      }

      # ---- MCP layer: Node scenario driver
      $node = (Get-Command node -ErrorAction SilentlyContinue).Source
      if (-not $node) { $node = 'C:\nvm4w\nodejs\node.exe' }
      if ((Test-Path $node) -and (Test-Path $driverJs) -and (Test-Path $serverJs)) {
        # Current code (and next window's) for the no-see scan, computed
        # through the owner's own totp_code action, held in memory only.
        $codeNow = $null; $codeNext = $null
        $rc = Raw-Worf $ownerTok @{ action = 'totp_code'; key = $TEST_TOTP_KEY }
        if ($null -ne $rc -and $rc.receipt -eq 'done') { $codeNow = [string]$rc.code }
        $otp = ConvertFrom-WorfOtpAuth -Value $totpUri
        if ($null -ne $otp) {
          $nowUnix = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
          $g = Get-WorfTotpCode -Secret $otp.Secret -Digits $otp.Digits -Period $otp.Period -Algorithm $otp.Algorithm -UnixTime ($nowUnix + 35)
          if ($null -ne $g) { $codeNext = [string]$g.code }
          $otp = $null
        }

        $env:WORF_MCP_SERVER = $serverJs
        $env:WORF_ROOT = $Root
        $env:WORF_API_PORT = [string]$Port
        $env:TOK_CREW = $crewTok
        $env:TOK_OWNER = $ownerTok
        $env:TEST_PW_KEY = $TEST_PW_KEY
        $env:TEST_TOTP_KEY = $TEST_TOTP_KEY
        $env:FIXTURE_CSV = $fixtureCsv
        $env:FORBID_PW = $TEST_PW_VALUE
        $env:FORBID_SEED = $totpUri
        $env:FORBID_CODE_A = $codeNow
        $env:FORBID_CODE_B = $codeNext

        foreach ($sc in @('handshake', 'noauth', 'wrongtoken', 'crew', 'owner', 'lifecycle', 'nosee', 'lockout')) {
          $out = & $node $driverJs $sc 2>$null
          $lines = @($out | Where-Object { $_ -match '^(PASS|FAIL):' })
          if ($lines.Count -eq 0) {
            Record "US-DS-25 MCP scenario '$sc' produced results" $false "exit=$LASTEXITCODE (driver error or server missing)"
          } else {
            foreach ($ln in $lines) {
              if ($ln -match '^PASS: (.*)$') { Record $Matches[1] $true }
              elseif ($ln -match '^FAIL: (.*)$') { Record $Matches[1] $false }
            }
          }
        }
        $codeNow = $null; $codeNext = $null
      } else {
        Record 'US-DS-25 MCP scenario driver could run (node + driver + server present)' $false "node=$node driver=$driverJs server=$serverJs"
      }

      # ---- purity: logs carry no test value, seed, code, or issued credential
      $hay = ''
      foreach ($f in @($paths.AuditLog, $paths.ServerLog, (Join-Path $paths.LogDir 'worf-mcp-audit.jsonl'))) {
        if (Test-Path $f) { $hay += (Get-Content $f -Raw) + "`n" }
      }
      $leaks = 0
      foreach ($s in @($TEST_PW_VALUE, $totpUri, $FIXTURE_PW)) { if ($s -and $hay.Contains($s)) { $leaks++ } }
      if ($issuedClientToken -and $hay.Contains($issuedClientToken)) { $leaks++ }
      Record 'US-DS-25 purity: no test value, seed, fixture value, or issued credential in audit/server/MCP logs' ($leaks -eq 0) "leaks=$leaks"
    } finally {
      # ---- teardown: kill guided-export leftovers, remove test keys,
      # rebuild the registry, restart, restore feature state.
      try {
        Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
          Where-Object { $_.CommandLine -match 'worf-guided-export' } |
          ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
      } catch { }
      # Clear the MCP guided-run pointer + state logs so the next run's
      # start is not shadowed by this run's (now killed) export.
      Remove-Item (Join-Path $paths.LogDir 'worf-mcp-guided-current.txt') -Force -ErrorAction SilentlyContinue
      Remove-Item (Join-Path $paths.LogDir 'worf-mcp-guided-*.jsonl*') -Force -ErrorAction SilentlyContinue
      if ($liveClientId) {
        $null = Raw-Worf $ownerTok @{ action = 'revoke_client'; client = $liveClientId }
      }
      & $removeSecret -Name $TEST_PW_KEY | Out-Null
      & $removeSecret -Name $TEST_TOTP_KEY | Out-Null
      & powershell -NoProfile -ExecutionPolicy Bypass -File $initRegistry -Root $Root -Force 2>$null | Out-Null
      $null = Restart-Steward
      if ($featuresExisted) { $featuresBackup | Set-Content -Path $paths.Features -Encoding UTF8 }
      elseif (Test-Path $paths.Features) { Remove-Item $paths.Features -Force -ErrorAction SilentlyContinue }
      Remove-Item $fixtureDir -Recurse -Force -ErrorAction SilentlyContinue
      $crewTok = $null; $ownerTok = $null; $issuedClientToken = $null

      $regAfter = Read-WorfRegistry -Path $paths.Registry
      # Name-based restore proof: this suite's two test keys are gone
      # from BOTH the vault and the registry. (A raw count comparison
      # is not used: other Worf suites running the same night create
      # and remove their own test keys in the shared vault, so the
      # total moves for reasons outside this suite. What this suite
      # guarantees is that ITS keys never survive teardown.)
      $vaultAfterNames = @()
      $vAfter = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
      if ($null -ne $vAfter) { $vaultAfterNames = @($vAfter.Keys); $vAfter = $null }
      Record 'US-DS-25 teardown: test keys removed from vault + registry (counts informational)' ((-not ($vaultAfterNames -contains $TEST_PW_KEY)) -and (-not ($vaultAfterNames -contains $TEST_TOTP_KEY)) -and -not $regAfter.ContainsKey($TEST_PW_KEY) -and -not $regAfter.ContainsKey($TEST_TOTP_KEY)) "vault_after=$(Get-VaultCount) vault_before=$vaultBefore"
    }
  }
}

Write-Output ("TESTS: {0} passed, {1} failed" -f $script:pass, $script:fail)
exit $script:fail
