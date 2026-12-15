# worf-init-registry.ps1 - build the data-class registry from the vault's
# key NAMES. Values are decrypted in memory only so their names can be
# enumerated; only names and classes are written to disk.
#
# Default classification: every existing key -> 'logins', except the vault
# self-test key -> 'general' and one-time-code keys (US-DS-22: names with
# a _TOTP segment, e.g. GITHUB_TOTP or GITHUB_TOTP_ALICE) -> 'totp'. A
# deliberately-absent test key is registered under 'general' so the
# presence=false path stays testable. The owner edits classes afterwards
# by hand (owner operation only, per US-DS-06).

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$VaultPath  = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [switch]$Force
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'worf-common.ps1')
$paths = Get-WorfPaths -Root $Root
New-Item -ItemType Directory -Force -Path $paths.StateDir | Out-Null

if ((Test-Path $paths.Registry) -and -not $Force) {
  Write-Output 'registry already exists (use -Force to rebuild); nothing changed'
  exit 0
}

$vault = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
if ($null -eq $vault) { Write-Error 'vault unreadable'; exit 2 }

$reg = [ordered]@{}
foreach ($name in ($vault.Keys | Sort-Object)) {
  $reg[$name] = if ($name -eq 'VAULT_SELFTEST') { 'general' } elseif ($name -match '_TOTP(_|$)') { 'totp' } else { 'logins' }
}
$reg['WORF_TEST_ABSENT_KEY'] = 'general'
$vault = $null

($reg | ConvertTo-Json) | Set-Content -Path $paths.Registry -Encoding UTF8
$counts = $reg.Values | Group-Object | ForEach-Object { "$($_.Name)=$($_.Count)" }
Write-Output ("registry written: {0} keys ({1})" -f $reg.Count, ($counts -join ', '))
