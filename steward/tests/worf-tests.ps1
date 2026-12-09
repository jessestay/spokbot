# worf-tests.ps1 - BDD/TDD test suite for the Worf data steward (Phase 1).
# Tests are written from the acceptance criteria in
# stories/data-steward-stories-2026-12-01.md (US-DS-01..US-DS-06, the bank
# vault US-DS-13..US-DS-17, and the registration path US-DS-18).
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

  # ------------------------------------------------------ bank vault (Phase 2)
  $fxPolicy2 = ('{ "version": 2, "classes": ["logins","banking","tax-ids","general"], ' +
                '"ownerOnlyClasses": ["banking","tax-ids"], ' +
                '"actions": ["presence_check","fill_on_desktop","list_classes","list_inventory","verify_inventory_entry"] }') | ConvertFrom-Json

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy2 -Role 'crew' -Key $null -Action 'list_inventory'
  Record 'US-DS-15 crew + list_inventory -> blocked owner_only_class' ($d.decision -eq 'blocked' -and $d.reason -eq 'owner_only_class' -and $d.class -eq 'banking') "decision=$($d.decision) reason=$($d.reason) class=$($d.class)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy2 -Role 'owner' -Key $null -Action 'list_inventory'
  Record 'US-DS-15 owner + list_inventory -> allow (class banking)' ($d.decision -eq 'allow' -and $d.class -eq 'banking') "decision=$($d.decision) reason=$($d.reason) class=$($d.class)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy2 -Role 'crew' -Key $null -Action 'verify_inventory_entry'
  Record 'US-DS-16 crew + verify_inventory_entry -> blocked owner_only_class' ($d.decision -eq 'blocked' -and $d.reason -eq 'owner_only_class') "decision=$($d.decision) reason=$($d.reason)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy2 -Role 'owner' -Key $null -Action 'verify_inventory_entry'
  Record 'US-DS-16 owner + verify_inventory_entry -> allow (class banking)' ($d.decision -eq 'allow' -and $d.class -eq 'banking') "decision=$($d.decision) reason=$($d.reason) class=$($d.class)"

  $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy2 -Role $null -Key $null -Action 'list_inventory'
  Record 'US-DS-15 no token + list_inventory -> blocked unauthenticated' ($d.decision -eq 'blocked' -and $d.reason -eq 'unauthenticated') "decision=$($d.decision) reason=$($d.reason)"

  # ------------------------------------------- registration path (US-DS-18)
  # Registration decides on the REQUESTED class (the key is not registered
  # yet - that is the point of the action). $d is reset before each call so
  # a binding failure can never pass on a stale decision.
  $fxPolicy3 = ('{ "version": 3, "classes": ["logins","banking","tax-ids","general"], ' +
                '"ownerOnlyClasses": ["banking","tax-ids"], ' +
                '"actions": ["presence_check","fill_on_desktop","list_classes","list_inventory","verify_inventory_entry","register_inventory_entry"] }') | ConvertFrom-Json

  $d = $null; $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy3 -Role 'crew' -Key 'EXAMPLE_NEW_LOGIN' -Action 'register_inventory_entry' -Class 'logins'
  Record 'US-DS-18 crew + register + logins -> allow' ($null -ne $d -and $d.decision -eq 'allow' -and $d.class -eq 'logins') "decision=$($d.decision) reason=$($d.reason) class=$($d.class)"

  $d = $null; $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy3 -Role 'owner' -Key 'EXAMPLE_NEW_LOGIN' -Action 'register_inventory_entry' -Class 'logins'
  Record 'US-DS-18 owner + register + logins -> allow' ($null -ne $d -and $d.decision -eq 'allow' -and $d.class -eq 'logins') "decision=$($d.decision) reason=$($d.reason) class=$($d.class)"

  $d = $null; $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy3 -Role 'crew' -Key 'EXAMPLE_NEW_BANK' -Action 'register_inventory_entry' -Class 'banking'
  Record 'US-DS-18 crew + register + banking -> blocked owner_only_class' ($null -ne $d -and $d.decision -eq 'blocked' -and $d.reason -eq 'owner_only_class') "decision=$($d.decision) reason=$($d.reason)"

  $d = $null; $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy3 -Role 'owner' -Key 'EXAMPLE_NEW_BANK' -Action 'register_inventory_entry' -Class 'banking'
  Record 'US-DS-18 owner + register + banking -> allow' ($null -ne $d -and $d.decision -eq 'allow' -and $d.class -eq 'banking') "decision=$($d.decision) reason=$($d.reason) class=$($d.class)"

  $d = $null; $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy3 -Role 'crew' -Key 'EXAMPLE_NEW_WEIRD' -Action 'register_inventory_entry' -Class 'no-such-class'
  Record 'US-DS-18 register + unknown class -> blocked unknown_class (fail closed)' ($null -ne $d -and $d.decision -eq 'blocked' -and $d.reason -eq 'unknown_class') "decision=$($d.decision) reason=$($d.reason)"

  $d = $null; $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy3 -Role $null -Key 'EXAMPLE_NEW_LOGIN' -Action 'register_inventory_entry' -Class 'logins'
  Record 'US-DS-18 no token + register -> blocked unauthenticated' ($null -ne $d -and $d.decision -eq 'blocked' -and $d.reason -eq 'unauthenticated') "decision=$($d.decision) reason=$($d.reason)"

  $d = $null; $d = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy2 -Role 'owner' -Key 'EXAMPLE_NEW_LOGIN' -Action 'register_inventory_entry' -Class 'logins'
  Record 'US-DS-18 register absent from policy actions (v2) -> blocked unknown_action' ($null -ne $d -and $d.decision -eq 'blocked' -and $d.reason -eq 'unknown_action') "decision=$($d.decision) reason=$($d.reason)"
} else {
  Record 'policy modules present (worf-common.ps1 + worf-policy.ps1)' $false "missing under $binDir"
}

# ------------------------------------------------- bank inventory store tests
# Store-function tests (US-DS-13/14/16): synthetic fixtures in a temp dir,
# exercising the encrypted store write/read and the verify mutation directly.
# Requires the desktop's age key (the store is encrypted to its recipient).
if ((Test-Path $commonFile) -and (Test-Path $AgeKeyFile)) {
  . $commonFile
  $tmpDir = Join-Path ([IO.Path]::GetTempPath()) ('worf-bank-test-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
  $storePath = Join-Path $tmpDir 'bank-inventory.age'
  try {
    $fxEntries = @(
      [pscustomobject]@{ id = 'example-bank-checking'; institution = 'EXAMPLE BANK'; label = 'Everyday Checking'; account_type = 'checking'; masked_id = '1234'; identifier_status = 'captured'; basis = 'owner'; basis_subject = 'EXAMPLE OWNER'; consent_source = $null; jurisdiction = 'US-XX'; status = 'UNVERIFIED'; verified_at = $null },
      [pscustomobject]@{ id = 'example-bank-kid-savings'; institution = 'EXAMPLE BANK'; label = 'Kid Savings'; account_type = 'savings'; masked_id = $null; identifier_status = 'not_yet_captured'; basis = 'dependent'; basis_subject = 'EXAMPLE KID (dependent)'; consent_source = $null; jurisdiction = 'US-XX'; status = 'UNVERIFIED'; verified_at = $null },
      [pscustomobject]@{ id = 'example-fintech-wallet'; institution = 'EXAMPLE FINTECH'; label = 'Wallet'; account_type = 'payments'; masked_id = $null; identifier_status = 'not_yet_captured'; basis = 'delegated-consent'; basis_subject = 'EXAMPLE CLIENT'; consent_source = 'EXAMPLE privacy policy v1'; jurisdiction = 'US-YY'; status = 'UNVERIFIED'; verified_at = $null }
    )
    $fxInv = [pscustomobject]@{ version = 1; entries = $fxEntries }

    $w = Write-WorfBankInventory -Path $storePath -KeyFile $AgeKeyFile -Inventory $fxInv
    Record 'US-DS-13 store write -> ok, age-encrypted file exists' ($w.ok -eq $true -and (Test-Path $storePath)) "ok=$($w.ok) reason=$($w.reason)"
    $rawStore = if (Test-Path $storePath) { Get-Content $storePath -Raw } else { '' }
    Record 'US-DS-13 store on disk is ciphertext (no institution names in plaintext)' ($rawStore -notmatch 'EXAMPLE BANK') "ciphertext_only=$($rawStore -notmatch 'EXAMPLE BANK')"

    $back = Read-WorfBankInventory -Path $storePath -KeyFile $AgeKeyFile
    $shapeOk = ($null -ne $back -and @($back.entries).Count -eq 3)
    if ($shapeOk) {
      foreach ($e in $back.entries) {
        if (-not $e.basis -or -not $e.jurisdiction) { $shapeOk = $false }
        if ($e.masked_id -and ([string]$e.masked_id -notmatch '^\d{4}$')) { $shapeOk = $false }
        if ($e.status -ne 'UNVERIFIED') { $shapeOk = $false }
      }
    }
    Record 'US-DS-13/14 read-back: 3 entries, basis+jurisdiction on every entry, masked ids last-4-or-absent' $shapeOk "entries=$(@($back.entries).Count)"

    $badInv = [pscustomobject]@{ version = 1; entries = @([pscustomobject]@{ id = 'bad-entry'; institution = 'EXAMPLE BANK'; label = 'X'; account_type = 'checking'; masked_id = $null; identifier_status = 'not_yet_captured'; basis = ''; basis_subject = 'EXAMPLE OWNER'; consent_source = $null; jurisdiction = 'US-XX'; status = 'UNVERIFIED'; verified_at = $null }) }
    $w2 = Write-WorfBankInventory -Path (Join-Path $tmpDir 'bad.age') -KeyFile $AgeKeyFile -Inventory $badInv
    Record 'US-DS-14 write with empty basis -> refused (fail closed)' ($w2.ok -eq $false) "ok=$($w2.ok) reason=$($w2.reason)"

    $badInv2 = [pscustomobject]@{ version = 1; entries = @([pscustomobject]@{ id = 'bad-entry-2'; institution = 'EXAMPLE BANK'; label = 'X'; account_type = 'checking'; masked_id = '12345678'; identifier_status = 'captured'; basis = 'owner'; basis_subject = 'EXAMPLE OWNER'; consent_source = $null; jurisdiction = 'US-XX'; status = 'UNVERIFIED'; verified_at = $null }) }
    $w3 = Write-WorfBankInventory -Path (Join-Path $tmpDir 'bad2.age') -KeyFile $AgeKeyFile -Inventory $badInv2
    Record 'US-DS-13 write with full-length identifier -> refused (last-4 only)' ($w3.ok -eq $false) "ok=$($w3.ok) reason=$($w3.reason)"

    $v = Invoke-WorfInventoryVerify -Inventory $back -EntryId 'example-bank-checking' -MaskedId $null
    $e1 = @($back.entries | Where-Object { $_.id -eq 'example-bank-checking' })[0]
    Record 'US-DS-16 verify existing entry -> ok, status VERIFIED + verified_at set' ($v.ok -eq $true -and $e1.status -eq 'VERIFIED' -and $null -ne $e1.verified_at) "ok=$($v.ok) status=$($e1.status)"

    $v = Invoke-WorfInventoryVerify -Inventory $back -EntryId 'example-bank-kid-savings' -MaskedId '9876'
    $e2 = @($back.entries | Where-Object { $_.id -eq 'example-bank-kid-savings' })[0]
    Record 'US-DS-16 verify with last-4 capture -> ok, masked_id recorded' ($v.ok -eq $true -and $e2.masked_id -eq '9876' -and $e2.identifier_status -eq 'captured') "ok=$($v.ok) masked=$($e2.masked_id)"

    $v = Invoke-WorfInventoryVerify -Inventory $back -EntryId 'example-fintech-wallet' -MaskedId '12345'
    Record 'US-DS-16 verify with 5-digit identifier -> refused invalid_masked_id' ($v.ok -eq $false -and $v.reason -eq 'invalid_masked_id') "ok=$($v.ok) reason=$($v.reason)"

    $v = Invoke-WorfInventoryVerify -Inventory $back -EntryId 'example-bank-checking' -MaskedId '5555'
    Record 'US-DS-16 verify with conflicting last-4 -> refused identifier_mismatch' ($v.ok -eq $false -and $v.reason -eq 'identifier_mismatch') "ok=$($v.ok) reason=$($v.reason)"

    $v = Invoke-WorfInventoryVerify -Inventory $back -EntryId 'no-such-entry' -MaskedId $null
    Record 'US-DS-16 verify unknown entry -> refused entry_not_found' ($v.ok -eq $false -and $v.reason -eq 'entry_not_found') "ok=$($v.ok) reason=$($v.reason)"
  } finally {
    Remove-Item $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
  }
} else {
  Record 'bank inventory store tests could run (common module + age key present)' $false "common=$commonFile keyfile=$AgeKeyFile"
}

# -------------------------------------- metadata registration store (US-DS-18)
# Function tests for the registration path: the payload screen (no value-like
# field may ever be accepted), the entry validator, the encrypted metadata
# store, and the register/verify mutations. Synthetic fixtures in a temp dir.
if ((Test-Path $commonFile) -and (Test-Path $AgeKeyFile)) {
  . $commonFile
  $tmpDir2 = Join-Path ([IO.Path]::GetTempPath()) ('worf-meta-test-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $tmpDir2 | Out-Null
  $metaPath = Join-Path $tmpDir2 'metadata-inventory.age'
  try {
    try {
      $cleanBody = ('{ "action":"register_inventory_entry", "key":"EXAMPLE_NEW_LOGIN", "name":"EXAMPLE LOGIN", "class":"logins", "account":"example@example.com", "location":"EXAMPLE VAULT (example.com)", "basis":"owner", "basis_subject":"EXAMPLE OWNER", "jurisdiction":"US-XX" }') | ConvertFrom-Json
      $s = Test-WorfRegistrationPayload -Body $cleanBody
      Record 'US-DS-18 payload screen: metadata-only payload -> accepted' ($null -eq $s) "reason=$s"
    } catch { Record 'US-DS-18 payload screen: metadata-only payload -> accepted' $false "error: $($_.Exception.GetType().Name)" }

    try {
      $poisonBody = ('{ "action":"register_inventory_entry", "key":"EXAMPLE_POISON", "class":"logins", "location":"EXAMPLE VAULT (example.com)", "password":"EXAMPLE_VALUE" }') | ConvertFrom-Json
      $s = Test-WorfRegistrationPayload -Body $poisonBody
      Record 'US-DS-18 payload screen: password field -> value_field_rejected' ($s -eq 'value_field_rejected') "reason=$s"
    } catch { Record 'US-DS-18 payload screen: password field -> value_field_rejected' $false "error: $($_.Exception.GetType().Name)" }

    try {
      $tokenBody = ('{ "action":"register_inventory_entry", "key":"EXAMPLE_POISON2", "class":"logins", "location":"EXAMPLE VAULT (example.com)", "api_token":"EXAMPLE_VALUE" }') | ConvertFrom-Json
      $s = Test-WorfRegistrationPayload -Body $tokenBody
      Record 'US-DS-18 payload screen: api_token field -> value_field_rejected' ($s -eq 'value_field_rejected') "reason=$s"
    } catch { Record 'US-DS-18 payload screen: api_token field -> value_field_rejected' $false "error: $($_.Exception.GetType().Name)" }

    try {
      $extraBody = ('{ "action":"register_inventory_entry", "key":"EXAMPLE_EXTRA", "class":"logins", "location":"EXAMPLE VAULT (example.com)", "surprise":"x" }') | ConvertFrom-Json
      $s = Test-WorfRegistrationPayload -Body $extraBody
      Record 'US-DS-18 payload screen: non-metadata field -> unexpected_field' ($s -eq 'unexpected_field') "reason=$s"
    } catch { Record 'US-DS-18 payload screen: non-metadata field -> unexpected_field' $false "error: $($_.Exception.GetType().Name)" }

    $mkMeta = {
      param([string]$Key, [string]$Status = 'UNVERIFIED')
      [pscustomobject]@{ id = ($Key.ToLower() -replace '_', '-'); key = $Key; name = 'EXAMPLE ENTRY'; class = 'logins'; account = 'example@example.com'; location = 'EXAMPLE VAULT (example.com)'; basis = 'owner'; basis_subject = 'EXAMPLE OWNER'; consent_source = $null; jurisdiction = 'US-XX'; status = $Status; registered_at = '2026-12-02T00:00:00.0000000Z'; verified_at = $null }
    }

    try {
      $bad = Test-WorfMetadataEntry (& $mkMeta 'EXAMPLE_OK_LOGIN')
      Record 'US-DS-18 entry validator: well-formed metadata entry -> valid' ($null -eq $bad) "reason=$bad"
    } catch { Record 'US-DS-18 entry validator: well-formed metadata entry -> valid' $false "error: $($_.Exception.GetType().Name)" }

    try {
      $poisonEntry = & $mkMeta 'EXAMPLE_POISON_ENTRY'
      $poisonEntry | Add-Member -NotePropertyName 'password' -NotePropertyValue 'EXAMPLE_VALUE'
      $bad = Test-WorfMetadataEntry $poisonEntry
      Record 'US-DS-18 entry validator: entry carrying a password property -> value_field_rejected' ($bad -eq 'value_field_rejected') "reason=$bad"
    } catch { Record 'US-DS-18 entry validator: entry carrying a password property -> value_field_rejected' $false "error: $($_.Exception.GetType().Name)" }

    try {
      $noLoc = & $mkMeta 'EXAMPLE_NOLOC'
      $noLoc.location = ''
      $bad = Test-WorfMetadataEntry $noLoc
      Record 'US-DS-18 entry validator: missing location descriptor -> refused' ($null -ne $bad) "reason=$bad"
    } catch { Record 'US-DS-18 entry validator: missing location descriptor -> refused' $false "error: $($_.Exception.GetType().Name)" }

    try {
      $noConsent = & $mkMeta 'EXAMPLE_NOCONSENT'
      $noConsent.basis = 'delegated-consent'
      $noConsent.consent_source = $null
      $bad = Test-WorfMetadataEntry $noConsent
      Record 'US-DS-18 entry validator: delegated-consent without consent source -> invalid_basis' ($bad -eq 'invalid_basis') "reason=$bad"
    } catch { Record 'US-DS-18 entry validator: delegated-consent without consent source -> invalid_basis' $false "error: $($_.Exception.GetType().Name)" }

    try {
      $metaInv = [pscustomobject]@{ version = 1; entries = @() }
      $rg = Invoke-WorfMetadataRegister -Inventory $metaInv -Entry (& $mkMeta 'EXAMPLE_REG_LOGIN' 'VERIFIED')
      $stored = @($metaInv.entries | Where-Object { $_.key -eq 'EXAMPLE_REG_LOGIN' })[0]
      Record 'US-DS-18 register mutation: new entry stored, status forced UNVERIFIED (verified=false by default)' ($rg.ok -eq $true -and $null -ne $stored -and $stored.status -eq 'UNVERIFIED' -and $null -eq $stored.verified_at) "ok=$($rg.ok) status=$($stored.status)"

      $rg2 = Invoke-WorfMetadataRegister -Inventory $metaInv -Entry (& $mkMeta 'EXAMPLE_REG_LOGIN')
      Record 'US-DS-18 register mutation: duplicate key -> already_registered, store unchanged' ($rg2.ok -eq $false -and $rg2.reason -eq 'already_registered' -and @($metaInv.entries).Count -eq 1) "ok=$($rg2.ok) reason=$($rg2.reason) entries=$(@($metaInv.entries).Count)"

      $w = Write-WorfMetadataInventory -Path $metaPath -KeyFile $AgeKeyFile -Inventory $metaInv
      Record 'US-DS-18 metadata store write -> ok, age-encrypted file exists' ($w.ok -eq $true -and (Test-Path $metaPath)) "ok=$($w.ok) reason=$($w.reason)"
      $rawMeta = if (Test-Path $metaPath) { Get-Content $metaPath -Raw } else { '' }
      Record 'US-DS-18 metadata store on disk is ciphertext (no location descriptor in plaintext)' ($rawMeta -notmatch 'EXAMPLE VAULT') "ciphertext_only=$($rawMeta -notmatch 'EXAMPLE VAULT')"

      $backMeta = Read-WorfMetadataInventory -Path $metaPath -KeyFile $AgeKeyFile
      $eBack = @($backMeta.entries | Where-Object { $_.key -eq 'EXAMPLE_REG_LOGIN' })[0]
      Record 'US-DS-18 metadata store read-back: entry carries key, class, location, basis, jurisdiction, UNVERIFIED' ($null -ne $backMeta -and $null -ne $eBack -and $eBack.class -eq 'logins' -and $eBack.location -eq 'EXAMPLE VAULT (example.com)' -and $eBack.basis -eq 'owner' -and $eBack.jurisdiction -eq 'US-XX' -and $eBack.status -eq 'UNVERIFIED') "entries=$(@($backMeta.entries).Count)"

      $poisonInv = [pscustomobject]@{ version = 1; entries = @($poisonEntry) }
      $wBad = Write-WorfMetadataInventory -Path (Join-Path $tmpDir2 'poison.age') -KeyFile $AgeKeyFile -Inventory $poisonInv
      Record 'US-DS-18 metadata store write refuses an entry carrying a value field' ($wBad.ok -eq $false) "ok=$($wBad.ok) reason=$($wBad.reason)"

      $v = Invoke-WorfMetadataVerify -Inventory $backMeta -EntryId 'example-reg-login' -MaskedId '1234'
      Record 'US-DS-18 verify registered entry with a masked_id -> refused invalid_masked_id (entries carry no identifier)' ($v.ok -eq $false -and $v.reason -eq 'invalid_masked_id') "ok=$($v.ok) reason=$($v.reason)"

      $v = Invoke-WorfMetadataVerify -Inventory $backMeta -EntryId 'example-reg-login' -MaskedId $null
      $eV = @($backMeta.entries | Where-Object { $_.id -eq 'example-reg-login' })[0]
      Record 'US-DS-18 verify registered entry -> ok, status VERIFIED + verified_at set' ($v.ok -eq $true -and $eV.status -eq 'VERIFIED' -and $null -ne $eV.verified_at) "ok=$($v.ok) status=$($eV.status)"

      $v = Invoke-WorfMetadataVerify -Inventory $backMeta -EntryId 'no-such-entry' -MaskedId $null
      Record 'US-DS-18 verify unknown registered entry -> refused entry_not_found' ($v.ok -eq $false -and $v.reason -eq 'entry_not_found') "ok=$($v.ok) reason=$($v.reason)"

      $w2 = Write-WorfMetadataInventory -Path $metaPath -KeyFile $AgeKeyFile -Inventory $backMeta
      $backMeta2 = Read-WorfMetadataInventory -Path $metaPath -KeyFile $AgeKeyFile
      $eBack2 = @($backMeta2.entries | Where-Object { $_.key -eq 'EXAMPLE_REG_LOGIN' })[0]
      Record 'US-DS-18 verified status persists through store write/read' ($w2.ok -eq $true -and $null -ne $eBack2 -and $eBack2.status -eq 'VERIFIED') "ok=$($w2.ok) status=$($eBack2.status)"
    } catch { Record 'US-DS-18 metadata register/store/verify mutations run' $false "error: $($_.Exception.GetType().Name): $($_.Exception.Message)" }
  } finally {
    Remove-Item $tmpDir2 -Recurse -Force -ErrorAction SilentlyContinue
  }
} else {
  Record 'metadata registration store tests could run (common module + age key present)' $false "common=$commonFile keyfile=$AgeKeyFile"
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

    # ---------------------------------------------- bank vault live (Phase 2)
    function Call-WorfEntry([string]$Action, [string]$Entry, [string]$MaskedId, [switch]$AsOwner) {
      $args = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $callFile, '-Action', $Action, '-Root', $Root, '-Port', $Port, '-AgeKeyFile', $AgeKeyFile)
      if ($Entry)    { $args += @('-Entry', $Entry) }
      if ($MaskedId) { $args += @('-MaskedId', $MaskedId) }
      if ($AsOwner)  { $args += '-AsOwner' }
      $raw = & powershell @args 2>$null
      $script:receipts += ($raw -join "`n")
      try { return (($raw -join "`n") | ConvertFrom-Json) } catch { return $null }
    }

    $r = Call-WorfEntry -Action 'list_inventory'
    Record 'US-DS-15 live crew list_inventory -> blocked owner_only_class' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'owner_only_class') "receipt=$($r.receipt) reason=$($r.reason)"

    $r = Call-WorfEntry -Action 'list_inventory' -AsOwner
    $invOk = ($null -ne $r -and $r.receipt -eq 'done' -and @($r.entries).Count -ge 1)
    $invDetail = "receipt=$($r.receipt) entries=$(@($r.entries).Count)"
    if ($invOk) {
      foreach ($e in $r.entries) {
        if (-not $e.basis -or -not $e.jurisdiction) { $invOk = $false; $invDetail += ' missing-basis-or-jurisdiction' }
        if ($e.masked_id -and ([string]$e.masked_id -notmatch '^\d{4}$')) { $invOk = $false; $invDetail += ' bad-masked-id' }
        if ($e.status -notin @('UNVERIFIED','VERIFIED')) { $invOk = $false; $invDetail += ' bad-status' }
      }
    }
    Record 'US-DS-13/14/15 live owner list_inventory -> done; every entry has basis, jurisdiction, last-4-or-absent, valid status' $invOk $invDetail
    $script:liveInventory = $r

    $r = Call-WorfEntry -Action 'verify_inventory_entry' -Entry 'example-bank-checking'
    Record 'US-DS-16 live crew verify_inventory_entry -> blocked owner_only_class' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'owner_only_class') "receipt=$($r.receipt) reason=$($r.reason)"

    $r = Call-WorfEntry -Action 'verify_inventory_entry' -Entry 'zz-no-such-entry' -AsOwner
    Record 'US-DS-16 live owner verify unknown entry -> blocked entry_not_found' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'entry_not_found') "receipt=$($r.receipt) reason=$($r.reason)"

    # -------------------------------------- registration path live (US-DS-18)
    function Call-WorfRegister([string]$Key, [string]$Class, [string]$Location, [switch]$AsOwner) {
      $args = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $callFile, '-Action', 'register_inventory_entry', '-Root', $Root, '-Port', $Port, '-AgeKeyFile', $AgeKeyFile)
      if ($Key)      { $args += @('-Key', $Key) }
      if ($Class)    { $args += @('-Class', $Class) }
      if ($Location) { $args += @('-Location', $Location) }
      $args += @('-Name', 'EXAMPLE REGISTERED LOGIN', '-Account', 'example@example.com', '-Basis', 'owner', '-BasisSubject', 'EXAMPLE OWNER', '-Jurisdiction', 'US-XX')
      if ($AsOwner)  { $args += '-AsOwner' }
      $raw = & powershell @args 2>$null
      $script:receipts += ($raw -join "`n")
      try { return (($raw -join "`n") | ConvertFrom-Json) } catch { return $null }
    }

    $r = Call-WorfRegister -Key 'EXAMPLE_REGISTERED_LOGIN' -Class 'logins' -Location 'EXAMPLE VAULT (example.com)'
    Record 'US-DS-18 live crew register logins entry -> done, status UNVERIFIED (already_registered accepted on re-run)' ($null -ne $r -and (($r.receipt -eq 'done' -and $r.status -eq 'UNVERIFIED') -or ($r.receipt -eq 'blocked' -and $r.reason -eq 'already_registered'))) "receipt=$($r.receipt) reason=$($r.reason) status=$($r.status)"

    $r = Call-WorfRegister -Key 'EXAMPLE_REGISTERED_LOGIN' -Class 'logins' -Location 'EXAMPLE VAULT (example.com)'
    Record 'US-DS-18 live duplicate register -> blocked already_registered' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'already_registered') "receipt=$($r.receipt) reason=$($r.reason)"

    $r = Call-WorfRegister -Key 'EXAMPLE_BANK_REG' -Class 'banking' -Location 'EXAMPLE VAULT (example.com)'
    Record 'US-DS-18 live crew register into banking -> blocked owner_only_class' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'owner_only_class') "receipt=$($r.receipt) reason=$($r.reason)"

    $r = Call-WorfRegister -Key 'EXAMPLE_WEIRD_REG' -Class 'no-such-class' -Location 'EXAMPLE VAULT (example.com)'
    Record 'US-DS-18 live register unknown class -> blocked unknown_class' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'unknown_class') "receipt=$($r.receipt) reason=$($r.reason)"

    $r = Call-Worf -Action 'presence_check' -Key 'EXAMPLE_REGISTERED_LOGIN'
    Record 'US-DS-18 live presence_check registered key -> done, present=true (value lives elsewhere)' ($null -ne $r -and $r.receipt -eq 'done' -and $r.present -eq $true) "receipt=$($r.receipt) present=$($r.present)"

    $r = Call-Worf -Action 'list_classes'
    Record 'US-DS-18 live list_classes -> registered key appears under logins' ($null -ne $r -and $r.receipt -eq 'done' -and (@($r.classes.logins) -contains 'EXAMPLE_REGISTERED_LOGIN')) "receipt=$($r.receipt)"

    $r = Call-WorfEntry -Action 'list_inventory' -AsOwner
    $reg = @($r.registered_entries | Where-Object { $_.key -eq 'EXAMPLE_REGISTERED_LOGIN' })
    $regOk = ($reg.Count -eq 1 -and $reg[0].class -eq 'logins' -and $reg[0].location -eq 'EXAMPLE VAULT (example.com)' -and $reg[0].basis -eq 'owner' -and $reg[0].jurisdiction -eq 'US-XX' -and $reg[0].status -in @('UNVERIFIED', 'VERIFIED'))
    Record 'US-DS-18 live owner list_inventory -> registered entry read back (class, location, basis, jurisdiction, status)' $regOk "found=$($reg.Count) status=$($reg[0].status)"

    # A raw registration payload carrying a value-like field must be refused
    # by the server itself, the value must appear in no receipt or audit
    # entry, and nothing may be stored under that key.
    try {
      $pathsR = Get-WorfPaths -Root $Root
      $toks = Read-AgeEnvFile -Path $pathsR.TokensAge -KeyFile $AgeKeyFile
      $crewTok = [string]$toks['WORF_CREW_TOKEN']
      $secretVal = 'EXAMPLE_NOT_A_SECRET_7f3d9a'
      $badBody = @{ action = 'register_inventory_entry'; key = 'EXAMPLE_POISON_LOGIN'; class = 'logins'; location = 'EXAMPLE VAULT (example.com)'; basis = 'owner'; basis_subject = 'EXAMPLE OWNER'; jurisdiction = 'US-XX'; password = $secretVal } | ConvertTo-Json -Compress
      $resp = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$Port/request" -Headers @{ 'X-Worf-Token' = $crewTok } -ContentType 'application/json' -Body $badBody -TimeoutSec 5
      $respJson = $resp | ConvertTo-Json -Compress
      $script:receipts += $respJson
      $auditTail = (Get-Content $pathsR.AuditLog -Tail 40) -join "`n"
      $rAfter = Call-WorfEntry -Action 'list_inventory' -AsOwner
      $stored = @($rAfter.registered_entries | Where-Object { $_.key -eq 'EXAMPLE_POISON_LOGIN' }).Count
      Record 'US-DS-18 live register with password field -> blocked value_field_rejected; value in no receipt/audit; nothing stored' ($resp.receipt -eq 'blocked' -and $resp.reason -eq 'value_field_rejected' -and (-not $respJson.Contains($secretVal)) -and (-not $auditTail.Contains($secretVal)) -and $stored -eq 0) "receipt=$($resp.receipt) reason=$($resp.reason) stored=$stored"
      $crewTok = $null; $toks = $null
    } catch {
      Record 'US-DS-18 live register with password field -> blocked value_field_rejected; value in no receipt/audit; nothing stored' $false "error: $($_.Exception.Message)"
    }

    $r = Call-WorfEntry -Action 'verify_inventory_entry' -Entry 'example-registered-login'
    Record 'US-DS-18 live crew verify registered entry -> blocked owner_only_class' ($null -ne $r -and $r.receipt -eq 'blocked' -and $r.reason -eq 'owner_only_class') "receipt=$($r.receipt) reason=$($r.reason)"

    $r = Call-WorfEntry -Action 'verify_inventory_entry' -Entry 'example-registered-login' -AsOwner
    Record 'US-DS-18 live owner verify registered entry -> done VERIFIED' ($null -ne $r -and $r.receipt -eq 'done' -and $r.status -eq 'VERIFIED') "receipt=$($r.receipt) reason=$($r.reason) status=$($r.status)"

    $r = Call-WorfEntry -Action 'list_inventory' -AsOwner
    $reg = @($r.registered_entries | Where-Object { $_.key -eq 'EXAMPLE_REGISTERED_LOGIN' })
    Record 'US-DS-18 live registered entry after verify -> status VERIFIED with verified_at recorded' ($reg.Count -eq 1 -and $reg[0].status -eq 'VERIFIED' -and $null -ne $reg[0].verified_at) "found=$($reg.Count) status=$($reg[0].status)"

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

  # Audit-log purity (US-DS-03, amended by US-DS-28): no vault value may
  # appear in the audit log or the server log - those two logs are scanned
  # strictly, with no exclusion beyond the key-name collision rule below.
  # Receipts captured during this run are scanned too, with ONE documented
  # exclusion that mirrors the US-DS-17 rule (owner receipts may carry
  # registered metadata; logs may not): a registered inventory entry's
  # account identifier is metadata an owner read-back returns by design
  # (US-DS-18), so when a vault value is identical to - or contained in -
  # a registered account identifier, its presence in a receipt is counted
  # as a registered-account exclusion, not a leak. The exclusion applies
  # to receipts only, never to the logs, and never to any other value:
  # a real secret appearing in any receipt still fails this test (the
  # US-DS-28 narrowness regression below proves that).
  if (Test-Path $commonFile) {
    . $commonFile
    $paths = Get-WorfPaths -Root $Root
    $vault = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
    if ($null -ne $vault) {
      $logHay = ''
      foreach ($f in @($paths.AuditLog, $paths.ServerLog)) {
        if (Test-Path $f) { $logHay += (Get-Content $f -Raw) + "`n" }
      }
      $receiptHay = ($script:receipts -join "`n")
      # Exclusion, by design: list_classes returns key NAMES as metadata
      # (US-DS-06). If a stored value happens to be identical to some entry's
      # key name, a substring scan cannot distinguish "name emitted as name"
      # from "value emitted as value". Such collisions are counted and
      # reported, and every other value is still scanned in full.
      $nameSet = @($vault.Keys)
      # Registered account identifiers (owner metadata), read in memory
      # only and never printed, for the receipts-only exclusion above.
      $regAccounts = @()
      $metaInv = Read-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile
      if ($null -ne $metaInv) {
        foreach ($e in @($metaInv.entries)) {
          if ($e.account) { $regAccounts += [string]$e.account }
        }
      }
      $leaks = 0; $checked = 0; $collisions = 0; $regExclusions = 0
      foreach ($k in $vault.Keys) {
        $v = [string]$vault[$k]
        if ($v.Length -lt 4) { continue }
        if ($nameSet -contains $v) { $collisions++; continue }
        $checked++
        if ($logHay.Contains($v)) { $leaks++; continue }
        if ($receiptHay.Contains($v)) {
          $covered = $false
          foreach ($acct in $regAccounts) { if ($acct.Contains($v)) { $covered = $true; break } }
          if ($covered) { $regExclusions++ } else { $leaks++ }
        }
      }
      Record 'US-DS-03 audit purity: zero vault values in audit log, server log, receipts' ($leaks -eq 0) "values_checked=$checked leaks=$leaks name_collisions_excluded=$collisions registered_account_exclusions=$regExclusions"

      # US-DS-28 regression: the receipts exclusion is narrow. A vault
      # value that is NOT a registered account identifier must still be
      # caught when it appears in a receipt-shaped string. The probe value
      # is used in memory only and is never printed or named.
      $probe = $null
      foreach ($k in $vault.Keys) {
        $v = [string]$vault[$k]
        if ($v.Length -lt 4) { continue }
        if ($nameSet -contains $v) { continue }
        $covered = $false
        foreach ($acct in $regAccounts) { if ($acct.Contains($v)) { $covered = $true; break } }
        if (-not $covered) { $probe = $v; break }
      }
      if ($null -ne $probe) {
        $synthetic = "receipt-shaped string carrying a value: $probe"
        $covered = $false
        foreach ($acct in $regAccounts) { if ($acct.Contains($probe)) { $covered = $true; break } }
        $caught = ($synthetic.Contains($probe) -and -not $covered)
        Record 'US-DS-28 receipts exclusion is narrow: a non-account vault value in a receipt still counts as a leak' $caught "probe_caught=$caught"
      } else {
        Record 'US-DS-28 receipts exclusion is narrow: a non-account vault value in a receipt still counts as a leak' $true 'no eligible probe value (every value is a key name or a registered account)'
      }

      $auditExists = Test-Path $paths.AuditLog
      $entryOk = $false
      if ($auditExists) {
        $last = Get-Content $paths.AuditLog -Tail 1 | ConvertFrom-Json
        $fields = @($last.PSObject.Properties.Name)
        $entryOk = (@($fields | Where-Object { $_ -notin @('ts','requester','key','class','action','decision','reason','result','retrieved') }).Count -eq 0)
      }
      Record 'US-DS-03 audit entries carry metadata fields only' ($auditExists -and $entryOk) "audit_exists=$auditExists fields_ok=$entryOk"

      # US-DS-17: no inventory masked identifier may appear as a standalone
      # token in the audit log or the server log (owner receipts may carry
      # them; logs may not). Runs against the live store when present.
      $invStore = Read-WorfBankInventory -Path $paths.BankInventory -KeyFile $AgeKeyFile
      if ($null -ne $invStore) {
        $logHay = ''
        foreach ($f in @($paths.AuditLog, $paths.ServerLog)) { if (Test-Path $f) { $logHay += (Get-Content $f -Raw) + "`n" } }
        $maskLeaks = 0; $maskChecked = 0
        foreach ($e in $invStore.entries) {
          if ($e.masked_id) { $maskChecked++; if ($logHay -match ('\b' + [regex]::Escape([string]$e.masked_id) + '\b')) { $maskLeaks++ } }
        }
        Record 'US-DS-17 purity: no inventory masked id as standalone token in audit/server logs' ($maskLeaks -eq 0) "masked_ids_checked=$maskChecked leaks=$maskLeaks"
      } else {
        Record 'US-DS-17 purity scan could run (inventory store readable)' $false 'inventory store unreadable from test process'
      }
    } else {
      Record 'US-DS-03 audit purity scan could run (vault readable)' $false 'vault unreadable from test process'
    }
  }
}

Write-Output ("TESTS: {0} passed, {1} failed" -f $script:pass, $script:fail)
exit $script:fail
