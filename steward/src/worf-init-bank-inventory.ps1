# worf-init-bank-inventory.ps1 - one-time population of Worf's banking
# inventory store (US-DS-13).
#
# Reads inventory entries from a JSON file (an array of entry objects, or an
# object with an "entries" array), validates every entry (recorded basis and
# jurisdiction required; masked identifiers are last-4 only), and writes the
# age-encrypted store at state\bank-inventory.age. The store is SEPARATE from
# the login vault, which is never touched.
#
# Entry fields: id, institution, label, account_type, masked_id (4 digits or
# null), identifier_status ('captured' | 'not_yet_captured'), basis ('owner' |
# 'dependent' | 'delegated-consent'), basis_subject, consent_source (required
# for delegated-consent, else null), jurisdiction, status ('UNVERIFIED' |
# 'VERIFIED'), verified_at (null until verified).
#
# Prints counts only - never entry contents. With -DeleteInput, the plaintext
# input file is removed after a successful write, so no plaintext copy of the
# inventory remains on disk.

param(
  [Parameter(Mandatory = $true)][string]$InputJson,
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [switch]$Force,
  [switch]$DeleteInput
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'worf-common.ps1')
$paths = Get-WorfPaths -Root $Root
New-Item -ItemType Directory -Force -Path $paths.StateDir | Out-Null

if ((Test-Path $paths.BankInventory) -and -not $Force) {
  Write-Output 'bank inventory already exists (use -Force to rebuild); nothing changed'
  exit 1
}
if (-not (Test-Path $InputJson)) { Write-Error "input file not found: $InputJson"; exit 2 }

$parsed = Get-Content $InputJson -Raw | ConvertFrom-Json
$entries = if ($parsed -is [array]) { @($parsed) } else { @($parsed.entries) }
$inv = [pscustomobject]@{ version = 1; entries = $entries }

$w = Write-WorfBankInventory -Path $paths.BankInventory -KeyFile $AgeKeyFile -Inventory $inv
if (-not $w.ok) { Write-Error ("bank inventory write refused: " + $w.reason); exit 3 }

$withId = @($entries | Where-Object { $_.masked_id }).Count
Write-Output ("bank inventory written: {0} entries ({1} with masked id, {2} not yet captured)" -f $entries.Count, $withId, ($entries.Count - $withId))

if ($DeleteInput) {
  Remove-Item $InputJson -Force
  Write-Output 'input file deleted (no plaintext inventory remains)'
}
