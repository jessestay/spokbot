# worf-policy.ps1 - the Worf policy skeleton (Phase 1).
#
# Deterministic decisions over: requester role x data class x action.
# Phase 3 grows this into the full engine (data class x purpose x
# requester-is-owner, governing-law checks). The contract never changes:
# same inputs -> same decision, fail closed, decision cites its reason,
# and policy ALWAYS runs before any value is retrieved.

function Get-WorfPolicyDecision {
  param(
    [hashtable]$Registry,   # key NAME -> data class
    [psobject] $Policy,     # parsed policy file: classes, ownerOnlyClasses, actions
    [string]   $Role,       # 'owner' | 'crew' | anything else / $null
    [string]   $Key,        # registry key name (not required for list_classes)
    [string]   $Action
  )

  if ($Role -ne 'owner' -and $Role -ne 'crew') {
    return @{ decision = 'blocked'; reason = 'unauthenticated'; class = $null }
  }
  if ($Policy.actions -notcontains $Action) {
    return @{ decision = 'blocked'; reason = 'unknown_action'; class = $null }
  }
  if ($Action -eq 'list_classes') {
    return @{ decision = 'allow'; reason = 'ok'; class = $null }
  }
  if (-not $Key -or $null -eq $Registry -or -not $Registry.ContainsKey($Key)) {
    return @{ decision = 'blocked'; reason = 'unregistered_key'; class = $null }
  }
  $class = [string]$Registry[$Key]
  if ($Policy.classes -notcontains $class) {
    return @{ decision = 'blocked'; reason = 'unknown_class'; class = $class }
  }
  if (($Policy.ownerOnlyClasses -contains $class) -and ($Role -ne 'owner')) {
    return @{ decision = 'blocked'; reason = 'owner_only_class'; class = $class }
  }
  return @{ decision = 'allow'; reason = 'ok'; class = $class }
}
