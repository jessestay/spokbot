# worf-set-class.ps1 - set one registry key's data class (US-DS-21).
#
# The governed way to change data-classes.json: the class is validated
# against the policy file's class list, the registry is read through
# worf-common.ps1, and the file is replaced atomically. Used by the Worf
# GUI (and the owner) instead of any direct edit of the registry file.
# Names and classes only - this script never touches a value.
#
# Usage: powershell -File worf-set-class.ps1 -Key <KEY> -Class <class>
# Prints one JSON receipt line. Exit 0 = done, 2 = blocked.

param(
  [Parameter(Mandatory = $true)][string]$Key,
  [Parameter(Mandatory = $true)][string]$Class,
  [string]$Root = (Join-Path $env:USERPROFILE 'data-steward')
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'worf-common.ps1')
$paths = Get-WorfPaths -Root $Root

function Receipt([string]$R, [string]$Reason) {
  @{ receipt = $R; reason = $Reason; key = $Key; class = $Class } | ConvertTo-Json -Compress
}

if (-not (Test-Path $paths.Policy)) { Write-Output (Receipt 'blocked' 'policy_unavailable'); exit 2 }
$policy = Get-Content $paths.Policy -Raw | ConvertFrom-Json
if ($policy.classes -notcontains $Class) { Write-Output (Receipt 'blocked' 'unknown_class'); exit 2 }

$registry = Read-WorfRegistry -Path $paths.Registry
if ($null -eq $registry) { Write-Output (Receipt 'blocked' 'registry_unavailable'); exit 2 }

$registry[$Key] = $Class
$ordered = [ordered]@{}
foreach ($k in ($registry.Keys | Sort-Object)) { $ordered[$k] = [string]$registry[$k] }
$tmp = $paths.Registry + '.tmp'
try {
  ($ordered | ConvertTo-Json) | Set-Content -Path $tmp -Encoding UTF8
  Move-Item -Force $tmp $paths.Registry
} catch {
  if (Test-Path $tmp) { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }
  Write-Output (Receipt 'blocked' 'registry_write_failed'); exit 2
}
Write-Output (Receipt 'done' 'ok')
exit 0
