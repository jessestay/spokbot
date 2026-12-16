# worf-retire-store.ps1 - migrate one key out of Worf's custom
# password store (US-DS-38).
#
# The retirement driver, run by the owner on the owner's machine.
# For a key whose registry home kind is os-vault, it moves the value
# from the age-encrypted vault into the operating system's
# credential vault, VERIFIES the OS-vault entry (presence + length,
# in process) before anything is removed, and only then removes the
# key from Worf's store. Browser and token homes end in interactive
# owner steps (the browser fill-and-save; minting a token at the
# service): the tool refuses those by name and the key stays put
# until the step lands. A key with no registered home is refused -
# migration never guesses a destination.
#
# Output names the key and the outcome only. The value moves in
# process memory between the two stores and appears in no output,
# receipt, or log.
#
# Usage:  .\worf-retire-store.ps1 -Name SOME_KEY
# Prints "migrated: NAME -> os-vault" or "refused:  NAME <reason>".

param(
  [Parameter(Mandatory = $true)][string]$Name,
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$VaultPath  = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key')
)
$ErrorActionPreference = 'Stop'

. (Join-Path $PSScriptRoot 'worf-common.ps1')
. (Join-Path $PSScriptRoot 'worf-os-vault.ps1')

$paths = Get-WorfPaths -Root $Root

$vault = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
if ($null -eq $vault) { Write-Output "refused:  $Name vault_unavailable"; exit 1 }
$hasVaultKey = $vault.ContainsKey($Name)

$entry = $null
$inv = Read-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile
if ($null -ne $inv) {
  foreach ($e in @($inv.entries)) { if ($e.key -eq $Name) { $entry = $e; break } }
}

$route = Resolve-WorfRetireTarget -Entry $entry -HasVaultKey $hasVaultKey
if (-not $route.proceed) {
  $vault = $null
  Write-Output "refused:  $Name $($route.reason)"
  exit 1
}

if (-not (Test-WorfOsVaultSupported)) {
  $vault = $null
  Write-Output "refused:  $Name os_vault_unsupported"
  exit 1
}

# Move in process: vault -> OS vault. The value is a local variable
# for the length of this block and is cleared before any output.
$value = [string]$vault[$Name]
$vault = $null
$setOk = Set-OsVaultSecret -Name $Name -Value $value
if (-not $setOk) {
  $value = $null
  Write-Output "refused:  $Name os_vault_write_failed"
  exit 1
}
$back = Get-OsVaultSecret -Name $Name
$verified = ($null -ne $back -and $back.Length -eq $value.Length)
$value = $null
$back = $null
if (-not $verified) {
  Write-Output "refused:  $Name os_vault_verify_failed"
  exit 1
}

$recipientFile = Join-Path (Split-Path $VaultPath -Parent) '.recipient'
$recipient = if (Test-Path $recipientFile) { (Get-Content $recipientFile -Raw).Trim() } else { $null }
$rm = Invoke-WorfVaultRemoveKey -Path $VaultPath -KeyFile $AgeKeyFile -Recipient $recipient -Name $Name
if (-not $rm.ok -or -not $rm.removed) {
  Write-Output "refused:  $Name $($rm.reason)"
  exit 1
}

# Refresh the data-class registry from the vault's remaining key
# names (US-DS-06) so the service's next start agrees with the store.
$initRegistry = Join-Path $PSScriptRoot 'worf-init-registry.ps1'
if (Test-Path $initRegistry) {
  try { & $initRegistry | Out-Null } catch { Write-Output "note:    $Name registry_refresh_failed" }
}

Write-Output "migrated: $Name -> os-vault"
