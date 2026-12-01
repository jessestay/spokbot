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
