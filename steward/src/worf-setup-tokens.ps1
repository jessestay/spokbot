# worf-setup-tokens.ps1 - one-time creation of Worf's own API tokens.
#
# Generates a crew token and an owner token, stores them ONLY in an
# age-encrypted file (state\worf-tokens.age) encrypted to the same recipient
# as the owner's existing agent-vault. The existing vault is NOT modified.
# Token values are never printed, logged, or returned.

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [switch]$Force
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'worf-common.ps1')
$paths = Get-WorfPaths -Root $Root
New-Item -ItemType Directory -Force -Path $paths.StateDir | Out-Null

if ((Test-Path $paths.TokensAge) -and -not $Force) {
  Write-Output 'worf tokens already exist (use -Force to rotate); nothing changed'
  exit 0
}

$m = Select-String -Path $AgeKeyFile -Pattern 'public key:\s*(age1[0-9a-z]+)'
if (-not $m) { Write-Error 'could not find recipient public key in the age key file comments'; exit 2 }
$recipient = $m.Matches[0].Groups[1].Value

$rng = New-Object System.Security.Cryptography.RNGCryptoServiceProvider
function New-Token {
  $b = New-Object byte[] 32
  $rng.GetBytes($b)
  return [Convert]::ToBase64String($b)
}

$tmp = Join-Path $paths.StateDir 'worf-tokens.tmp'
try {
  @("WORF_CREW_TOKEN=$(New-Token)", "WORF_OWNER_TOKEN=$(New-Token)") |
    Set-Content -Path $tmp -Encoding ASCII
  $age = Get-AgeExe
  & $age -r $recipient -o $paths.TokensAge $tmp
  if ($LASTEXITCODE -ne 0) { Write-Error 'age encryption failed'; exit 3 }
} finally {
  if (Test-Path $tmp) { Remove-Item $tmp -Force }
  $rng.Dispose()
}
Write-Output 'worf tokens created: WORF_CREW_TOKEN, WORF_OWNER_TOKEN (values not shown)'
