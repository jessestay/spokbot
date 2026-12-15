# worf-mcp-helper.ps1 - the Worf MCP server's feature-toggle bridge (US-DS-25).
#
# Feature toggles (US-DS-21) live in worf-common.ps1 and are read by the
# GUI through those same functions; the Node MCP server cannot call them
# directly, so it shells to this helper. The helper dot-sources
# worf-common.ps1 from the steward bin directory (its own parent folder
# IS bin\worf-mcp, so worf-common.ps1 sits one level up) and speaks one
# JSON line on stdout. It takes no credential and touches no vault: the
# feature file holds booleans only.
#
#   -Mode get           -> { ok: true, features: { name: bool, ... } }
#   -Mode set -Feature <name> -Enabled true|false
#                       -> { ok: true, features: {...} } after the write,
#                          or { ok: false, reason: 'unknown_feature' }
#                          (Set-WorfFeatureEnabled fails closed on an
#                          unknown name and writes nothing).

param(
  [Parameter(Mandatory = $true)][ValidateSet('get', 'set')][string]$Mode,
  [string]$Feature,
  [string]$Enabled,
  [string]$Root = (Join-Path $env:USERPROFILE 'data-steward')
)

$ErrorActionPreference = 'Stop'
. (Join-Path (Split-Path $PSScriptRoot -Parent) 'worf-common.ps1')

try {
  if ($Mode -eq 'get') {
    $state = Get-WorfFeatureState -Root $Root
    @{ ok = $true; features = $state } | ConvertTo-Json -Compress
  } else {
    if (-not $Feature) {
      @{ ok = $false; reason = 'missing_feature' } | ConvertTo-Json -Compress
      exit 0
    }
    $value = ($Enabled -eq 'true')
    # Set-WorfFeatureEnabled returns a plain $true/$false (US-DS-21):
    # $false means an unknown feature name or a write failure. Tell them
    # apart by whether the feature exists in the state object at all.
    $res = Set-WorfFeatureEnabled -Root $Root -Feature $Feature -Enabled $value
    if ($res -ne $true) {
      $known = (Get-WorfFeatureState -Root $Root).PSObject.Properties.Name -contains $Feature
      if (-not $known) {
        @{ ok = $false; reason = 'unknown_feature' } | ConvertTo-Json -Compress
      } else {
        @{ ok = $false; reason = 'write_failed' } | ConvertTo-Json -Compress
      }
      exit 0
    }
    $state = Get-WorfFeatureState -Root $Root
    @{ ok = $true; features = $state } | ConvertTo-Json -Compress
  }
} catch {
  @{ ok = $false; reason = 'helper_error' } | ConvertTo-Json -Compress
}
