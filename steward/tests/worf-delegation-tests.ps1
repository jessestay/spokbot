# worf-delegation-tests.ps1 - BDD/TDD suite for the credential
# delegation stories US-DS-33..US-DS-38 (Dec 15, 2026).
#
# Unit layer only: in-memory SYNTHETIC fixtures (no real key names, no
# real values), dot-sourcing the steward's worf-common.ps1 and
# worf-policy.ps1. Runs anywhere PowerShell runs. The live desktop
# behavior (real OS vault, real browser) is exercised by the desktop
# migration record, not by this suite.
#
# Usage:  pwsh -File worf-delegation-tests.ps1 [-Src <steward src dir>]
# Exit code: number of failed tests (0 = all green).

param(
  [string]$Src = (Join-Path (Split-Path $PSScriptRoot -Parent) 'src')
)

$ErrorActionPreference = 'Continue'
$script:pass = 0
$script:fail = 0

function Record([string]$Name, [bool]$Ok, [string]$Detail = '') {
  if ($Ok) { $script:pass++ } else { $script:fail++ }
  $tag = if ($Ok) { 'PASS' } else { 'FAIL' }
  Write-Output ("{0}: {1} {2}" -f $tag, $Name, $Detail)
}

$commonFile = Join-Path $Src 'worf-common.ps1'
$policyFile = Join-Path $Src 'worf-policy.ps1'
if (-not (Test-Path $commonFile) -or -not (Test-Path $policyFile)) {
  Write-Output "FAIL: steward src not found under $Src"
  exit 1
}
. $commonFile
. $policyFile

# ------------------------------------------------------------ fixtures
$fxPolicy = [pscustomobject]@{
  actions          = @('presence_check', 'fill_on_desktop', 'list_classes',
                       'list_inventory', 'verify_inventory_entry',
                       'register_inventory_entry', 'totp_code', 'fill_totp',
                       'list_clients', 'register_client', 'revoke_client',
                       'browser_signin', 'os_vault_presence',
                       'report_credential_rejected')
  classes          = @('logins', 'banking', 'tax-ids', 'general', 'totp')
  ownerOnlyClasses = @('banking', 'tax-ids')
  version          = 6
}
$fxRegistry = @{
  'EXAMPLE_SITE_LOGIN' = 'logins'
  'EXAMPLE_WIFI'       = 'general'
  'EXAMPLE_HA'         = 'general'
}

function New-FxEntry([string]$Kind, [string]$Key = 'EXAMPLE_SITE_LOGIN') {
  $e = [pscustomobject]@{
    id = 'example-entry'; key = $Key; name = 'Example'; class = 'logins'
    account = 'example-user'; location = 'somewhere named'
    basis = 'owner'; basis_subject = 'the owner'; consent_source = $null
    jurisdiction = 'US'; status = 'UNVERIFIED'
    registered_at = '2026-12-15T00:00:00Z'; verified_at = $null
  }
  if ($Kind) { $e | Add-Member -NotePropertyName 'location_kind' -NotePropertyValue $Kind }
  return $e
}

# --------------------------------------- US-DS-37: registration homes
$body = [pscustomobject]@{ action = 'register_inventory_entry'; key = 'EXAMPLE_NEW'; class = 'logins'; location = 'the browser'; location_kind = 'browser'; basis = 'owner'; basis_subject = 'the owner'; jurisdiction = 'US' }
Record 'US-DS-37 payload with location_kind=browser is accepted' ($null -eq (Test-WorfRegistrationPayload -Body $body))

$bodyBad = [pscustomobject]@{ action = 'register_inventory_entry'; key = 'EXAMPLE_NEW'; class = 'logins'; location_kind = 'browser'; password = 'synthetic' }
Record 'US-DS-37 payload carrying a value-like field is still refused' ((Test-WorfRegistrationPayload -Body $bodyBad) -eq 'value_field_rejected')

Record 'US-DS-37 entry with location_kind=browser validates' ($null -eq (Test-WorfMetadataEntry -Entry (New-FxEntry 'browser')))
Record 'US-DS-37 entry with an unknown home kind is refused' ((Test-WorfMetadataEntry -Entry (New-FxEntry 'moon')) -eq 'invalid_location_kind')
Record 'US-DS-37 legacy entry without a home kind validates' ($null -eq (Test-WorfMetadataEntry -Entry (New-FxEntry $null)))
Record 'US-DS-37 legacy entry reads back as home kind external' ((Get-WorfLocationKind -Entry (New-FxEntry $null)) -eq 'external')
Record 'US-DS-37 entry reads back its recorded home kind' ((Get-WorfLocationKind -Entry (New-FxEntry 'os-vault')) -eq 'os-vault')

# --------------------------------------- US-DS-33/34: delegation flow
$d = Resolve-WorfBrowserSignin -Entry (New-FxEntry 'browser') -Probe 'signed_in'
Record 'US-DS-33 signed-in probe completes the delegation' ($d.result -eq 'done' -and $d.reason -eq 'ok')

$d = Resolve-WorfBrowserSignin -Entry (New-FxEntry 'os-vault') -Probe 'signed_in'
Record 'US-DS-33 a non-browser home is refused as wrong_home' ($d.result -eq 'blocked' -and $d.reason -eq 'wrong_home')

$d = Resolve-WorfBrowserSignin -Entry (New-FxEntry 'token') -Probe 'signed_in'
Record 'US-DS-36 a token home is refused as wrong_home for browser_signin' ($d.result -eq 'blocked' -and $d.reason -eq 'wrong_home')

$d = Resolve-WorfBrowserSignin -Entry $null -Probe 'signed_in'
Record 'US-DS-34 an unregistered key stops the delegation' ($d.result -eq 'blocked' -and $d.reason -eq 'not_registered')

$d = Resolve-WorfBrowserSignin -Entry (New-FxEntry 'browser') -Probe 'no_saved_login'
Record 'US-DS-34 no saved login is a needs-you stop' ($d.result -eq 'needs-you' -and $d.reason -eq 'no_saved_login')

$d = Resolve-WorfBrowserSignin -Entry (New-FxEntry 'browser') -Probe 'vault_locked'
Record 'US-DS-34 a locked browser vault is a needs-you stop' ($d.result -eq 'needs-you' -and $d.reason -eq 'autofill_locked')

$d = Resolve-WorfBrowserSignin -Entry (New-FxEntry 'browser') -Probe 'still_on_login'
Record 'US-DS-34 an uncompleted autofill is a needs-you stop' ($d.result -eq 'needs-you' -and $d.reason -eq 'autofill_stalled')

$d = Resolve-WorfBrowserSignin -Entry (New-FxEntry 'browser') -Probe 'something_unexpected'
Record 'US-DS-34 an unknown probe outcome fails safe to a stop' ($d.result -eq 'needs-you')

$flagged = New-FxEntry 'browser'
$flagged | Add-Member -NotePropertyName 'rejection_flag' -NotePropertyValue 'wrong_password'
$d = Resolve-WorfBrowserSignin -Entry $flagged -Probe 'signed_in'
Record 'US-DS-34 a flagged credential is not delegated' ($d.result -eq 'blocked' -and $d.reason -eq 'credential_flagged')

# --------------------------------------- policy gates for new actions
$p = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_SITE_LOGIN' -Action 'browser_signin'
Record 'US-DS-33 crew browser_signin is blocked owner_required' ($p.decision -eq 'blocked' -and $p.reason -eq 'owner_required')

$p = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'owner' -Key 'EXAMPLE_SITE_LOGIN' -Action 'browser_signin'
Record 'US-DS-33 owner browser_signin is allowed' ($p.decision -eq 'allow')

$p = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_WIFI' -Action 'os_vault_presence'
Record 'US-DS-35 crew os_vault_presence (metadata tier) is allowed' ($p.decision -eq 'allow')

$p = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'crew' -Key 'EXAMPLE_SITE_LOGIN' -Action 'report_credential_rejected'
Record 'US-DS-38 crew rejection report is blocked owner_required' ($p.decision -eq 'blocked' -and $p.reason -eq 'owner_required')

$p = Get-WorfPolicyDecision -Registry $fxRegistry -Policy $fxPolicy -Role 'owner' -Key 'EXAMPLE_SITE_LOGIN' -Action 'report_credential_rejected'
Record 'US-DS-38 owner rejection report is allowed' ($p.decision -eq 'allow')

# --------------------------------------- US-DS-38/32: rejection routing
$r = Resolve-WorfRejectedCredential -Entry (New-FxEntry 'worf-store') -HasVaultKey $true -RejectionClass 'wrong_password'
Record 'US-DS-32 definitive rejection of a store-held key deletes' ($r.outcome -eq 'delete')

$r = Resolve-WorfRejectedCredential -Entry (New-FxEntry 'browser') -HasVaultKey $false -RejectionClass 'credentials_mismatch'
Record 'US-DS-38 definitive rejection of a browser-held credential flags' ($r.outcome -eq 'flag')

$r = Resolve-WorfRejectedCredential -Entry (New-FxEntry 'os-vault') -HasVaultKey $false -RejectionClass 'wrong_password'
Record 'US-DS-38 definitive rejection of an OS-vault credential flags' ($r.outcome -eq 'flag')

$r = Resolve-WorfRejectedCredential -Entry (New-FxEntry 'browser') -HasVaultKey $false -RejectionClass 'captcha'
Record 'US-DS-38 ambiguous rejection never flags' ($r.outcome -eq 'keep')

$r = Resolve-WorfRejectedCredential -Entry (New-FxEntry 'worf-store') -HasVaultKey $true -RejectionClass 'network_error'
Record 'US-DS-32 ambiguous rejection never deletes' ($r.outcome -eq 'keep')

$r = Resolve-WorfRejectedCredential -Entry (New-FxEntry 'browser') -HasVaultKey $false -RejectionClass 'some_new_class'
Record 'US-DS-38 an unknown rejection class fails safe to keep' ($r.outcome -eq 'keep')

# flag mutation: a flagged entry still validates, and the flag is metadata
$entry = New-FxEntry 'browser'
$fr = Invoke-WorfMetadataFlagRejection -Inventory ([pscustomobject]@{ entries = @($entry) }) -Key 'EXAMPLE_SITE_LOGIN' -RejectionClass 'wrong_password'
Record 'US-DS-37 flagging an entry succeeds' ($fr.ok -eq $true)
Record 'US-DS-37 a flagged entry still validates as metadata' ($null -eq (Test-WorfMetadataEntry -Entry $entry))
Record 'US-DS-37 the flag carries class and time' ($entry.rejection_flag -eq 'wrong_password' -and [bool]$entry.rejected_at)

# --------------------------------------- US-DS-35: OS vault name rules
Record 'US-DS-35 a plain key name is a valid OS-vault name' (Test-WorfOsVaultName -Name 'EXAMPLE_WIFI')
Record 'US-DS-35 an empty OS-vault name is refused' (-not (Test-WorfOsVaultName -Name ''))
Record 'US-DS-35 an OS-vault name carrying = is refused' (-not (Test-WorfOsVaultName -Name 'A=B'))
Record 'US-DS-35 an over-long OS-vault name is refused' (-not (Test-WorfOsVaultName -Name ('X' * 200)))

# --------------------------------------- US-DS-38: retirement routing
$t = Resolve-WorfRetireTarget -Entry (New-FxEntry 'os-vault') -HasVaultKey $true
Record 'US-DS-38 an OS-vault home with a store key may migrate' ($t.proceed -eq $true)

$t = Resolve-WorfRetireTarget -Entry $null -HasVaultKey $true
Record 'US-DS-38 migration without a registry entry refuses' ($t.proceed -eq $false -and $t.reason -eq 'no_registered_home')

$t = Resolve-WorfRetireTarget -Entry (New-FxEntry $null) -HasVaultKey $true
Record 'US-DS-38 migration without a home kind refuses' ($t.proceed -eq $false -and $t.reason -eq 'no_registered_home')

$t = Resolve-WorfRetireTarget -Entry (New-FxEntry 'browser') -HasVaultKey $true
Record 'US-DS-38 a browser home needs the interactive step' ($t.proceed -eq $false -and $t.reason -eq 'interactive_step_required')

$t = Resolve-WorfRetireTarget -Entry (New-FxEntry 'token') -HasVaultKey $true
Record 'US-DS-38 a token home needs the interactive step' ($t.proceed -eq $false -and $t.reason -eq 'interactive_step_required')

$t = Resolve-WorfRetireTarget -Entry (New-FxEntry 'os-vault') -HasVaultKey $false
Record 'US-DS-38 migration of an absent key refuses' ($t.proceed -eq $false -and $t.reason -eq 'key_absent')

Write-Output ("`n{0} passed, {1} failed" -f $script:pass, $script:fail)
exit $script:fail
