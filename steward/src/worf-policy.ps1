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
    [string]   $Action,
    [string]   $Class       # requested class (register_inventory_entry only)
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
  if ($Action -eq 'list_clients') {
    # Authorized-clients metadata (US-DS-25): names, tiers, and activity
    # timestamps only - never a credential. Any authenticated role.
    return @{ decision = 'allow'; reason = 'ok'; class = $null }
  }
  if ($Action -in @('register_client', 'revoke_client')) {
    # Client administration (US-DS-25) issues and revokes credentials:
    # owner-only, decided before any key or class logic.
    if ($Role -ne 'owner') {
      return @{ decision = 'blocked'; reason = 'owner_required'; class = $null }
    }
    return @{ decision = 'allow'; reason = 'ok'; class = $null }
  }
  if ($Action -eq 'list_inventory' -or $Action -eq 'verify_inventory_entry') {
    # Banking inventory actions (US-DS-15/16): the class is banking by
    # definition - owner-only, including listing. No registry key is
    # involved; the inventory store is only opened after an allow.
    if ($Policy.classes -notcontains 'banking') {
      return @{ decision = 'blocked'; reason = 'unknown_class'; class = 'banking' }
    }
    if ($Role -ne 'owner') {
      return @{ decision = 'blocked'; reason = 'owner_only_class'; class = 'banking' }
    }
    return @{ decision = 'allow'; reason = 'ok'; class = 'banking' }
  }
  if ($Action -eq 'register_inventory_entry') {
    # Registration (US-DS-18): the key is not registered yet - that is the
    # point of the action - so the decision is made on the REQUESTED class.
    # The class must exist in policy, and owner-only classes require the
    # owner, exactly as for every other action (US-DS-02). Registering a
    # metadata entry never edits policy, the class list, or owner-only
    # designations (skill rule 9).
    if (-not $Class) {
      return @{ decision = 'blocked'; reason = 'invalid_entry'; class = $null }
    }
    if ($Policy.classes -notcontains $Class) {
      return @{ decision = 'blocked'; reason = 'unknown_class'; class = $Class }
    }
    if (($Policy.ownerOnlyClasses -contains $Class) -and ($Role -ne 'owner')) {
      return @{ decision = 'blocked'; reason = 'owner_only_class'; class = $Class }
    }
    return @{ decision = 'allow'; reason = 'ok'; class = $Class }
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
  if ($Action -in @('fill_totp', 'browser_signin', 'report_credential_rejected') -and $Role -ne 'owner') {
    # fill_totp (US-DS-25) generates a one-time code and types it in
    # place. browser_signin (US-DS-33) puts a credential to use by
    # delegation, and report_credential_rejected (US-DS-32) can end a
    # credential's life. Using - or retiring - credential material is
    # owner-tier on every surface, so a crew caller is refused even
    # though no value is ever returned to anyone.
    return @{ decision = 'blocked'; reason = 'owner_required'; class = $class }
  }
  return @{ decision = 'allow'; reason = 'ok'; class = $class }
}
