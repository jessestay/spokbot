# worf-call.ps1 - desktop-side client for the Worf steward.
#
# Reads Worf's tokens from the age-encrypted token file (in memory only),
# calls the local steward API, and prints the receipt. Tokens never leave
# this machine and are never printed. Crew tooling on this desktop uses this
# helper; owner-class requests add -AsOwner, which is itself gated by having
# access to the owner's desktop session.

param(
  [Parameter(Mandatory = $true)][string]$Action,
  [string]$Key,
  [string]$Target,
  [string]$Entry,
  [string]$MaskedId,
  [string]$Class,
  [string]$Name,
  [string]$Account,
  [string]$Location,
  [string]$Basis,
  [string]$BasisSubject,
  [string]$ConsentSource,
  [string]$Jurisdiction,
  [string]$Client,
  [string]$Tier,
  [string]$LocationKind,
  [string]$Probe,
  [string]$RejectionClass,
  [switch]$AsOwner,
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [int]   $Port       = 23911,
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key')
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'worf-common.ps1')

$paths  = Get-WorfPaths -Root $Root
$tokens = Read-AgeEnvFile -Path $paths.TokensAge -KeyFile $AgeKeyFile
if ($null -eq $tokens) { Write-Output (@{ receipt = 'blocked'; reason = 'tokens_unavailable' } | ConvertTo-Json -Compress); exit 2 }

$token = if ($AsOwner) { [string]$tokens['WORF_OWNER_TOKEN'] } else { [string]$tokens['WORF_CREW_TOKEN'] }
$bodyObj = @{ action = $Action }
if ($Key)      { $bodyObj['key'] = $Key }
if ($Target)   { $bodyObj['target'] = $Target }
if ($Entry)    { $bodyObj['entry'] = $Entry }
if ($MaskedId) { $bodyObj['masked_id'] = $MaskedId }
if ($Class)    { $bodyObj['class'] = $Class }
if ($Name)     { $bodyObj['name'] = $Name }
if ($Account)  { $bodyObj['account'] = $Account }
if ($Location) { $bodyObj['location'] = $Location }
if ($Basis)         { $bodyObj['basis'] = $Basis }
if ($BasisSubject)  { $bodyObj['basis_subject'] = $BasisSubject }
if ($ConsentSource) { $bodyObj['consent_source'] = $ConsentSource }
if ($Jurisdiction)  { $bodyObj['jurisdiction'] = $Jurisdiction }
# Client administration (US-DS-25): the client id to revoke, and the
# tier to register (the display name rides the existing -Name field).
if ($Client) { $bodyObj['client'] = $Client }
if ($Tier)   { $bodyObj['tier'] = $Tier }
# Delegation fields (US-DS-33/US-DS-37/US-DS-38): the recorded home
# kind at registration, the browser-reported probe state for a
# delegated sign-in, and the rejection class for a rejection report.
# All three are metadata words, never credential material.
if ($LocationKind)  { $bodyObj['location_kind'] = $LocationKind }
if ($Probe)         { $bodyObj['probe'] = $Probe }
if ($RejectionClass) { $bodyObj['rejection_class'] = $RejectionClass }
$body = $bodyObj | ConvertTo-Json -Compress

try {
  $resp = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$Port/request" `
            -Headers @{ 'X-Worf-Token' = $token } -ContentType 'application/json' -Body $body -TimeoutSec 10
  $resp | ConvertTo-Json -Compress
} catch {
  Write-Output (@{ receipt = 'blocked'; reason = 'service_unreachable' } | ConvertTo-Json -Compress)
  exit 3
} finally {
  $token = $null
  $tokens = $null
}
