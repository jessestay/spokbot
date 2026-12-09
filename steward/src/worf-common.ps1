# worf-common.ps1 - shared helpers for the Worf data steward.
#
# Doctrine (see SKILL.md / stories): values exist in process memory only,
# on the desktop only, for the shortest possible time. Nothing in this file
# writes a value to disk, to a log, or to any output stream.

function Get-WorfPaths {
  param([Parameter(Mandatory = $true)][string]$Root)
  return @{
    Root      = $Root
    StateDir  = (Join-Path $Root 'state')
    LogDir    = (Join-Path $Root 'logs')
    Registry  = (Join-Path $Root 'state\data-classes.json')
    Policy    = (Join-Path $Root 'state\policy.json')
    Features  = (Join-Path $Root 'state\features.json')
    TokensAge = (Join-Path $Root 'state\worf-tokens.age')
    BankInventory = (Join-Path $Root 'state\bank-inventory.age')
    MetadataInventory = (Join-Path $Root 'state\metadata-inventory.age')
    AuditLog  = (Join-Path $Root 'logs\audit.jsonl')
    ServerLog = (Join-Path $Root 'logs\server.log')
  }
}

function Get-AgeExe {
  $a = (Get-Command age -ErrorAction SilentlyContinue).Source
  if (-not $a) { $a = Join-Path $env:USERPROFILE 'AppData\Local\Microsoft\WinGet\Links\age.exe' }
  return $a
}

function Read-AgeEnvFile {
  # Decrypt an age-encrypted env-format file in memory.
  # Returns a hashtable of NAME -> value, or $null if unreadable.
  param([string]$Path, [string]$KeyFile)
  if (-not (Test-Path $Path))    { return $null }
  if (-not (Test-Path $KeyFile)) { return $null }
  $age = Get-AgeExe
  if (-not (Test-Path $age)) { return $null }
  $lines = & $age --decrypt -i $KeyFile $Path 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $lines) { return $null }
  $map = @{}
  foreach ($line in @($lines)) {
    $l = ([string]$line).Trim()
    if ($l -eq '' -or $l.StartsWith('#')) { continue }
    $i = $l.IndexOf('=')
    if ($i -lt 1) { continue }
    $map[$l.Substring(0, $i)] = $l.Substring($i + 1)
  }
  return $map
}

function Read-WorfRegistry {
  # Registry JSON maps key NAME -> data class. Names only, never values.
  # Returns a hashtable, or $null if missing/unparseable.
  param([string]$Path)
  if (-not (Test-Path $Path)) { return $null }
  try {
    $obj = Get-Content $Path -Raw | ConvertFrom-Json
    $map = @{}
    foreach ($p in $obj.PSObject.Properties) { $map[$p.Name] = [string]$p.Value }
    return $map
  } catch { return $null }
}

function Write-WorfAudit {
  # Append one metadata-only entry. Callers must never put a value in $Entry.
  param([string]$AuditLog, [hashtable]$Entry)
  $Entry['ts'] = (Get-Date).ToUniversalTime().ToString('o')
  Add-Content -Path $AuditLog -Value ($Entry | ConvertTo-Json -Compress) -Encoding UTF8
}

function Test-TokenEqual {
  # Length-checked, constant-work comparison for token strings.
  param([string]$A, [string]$B)
  if ($null -eq $A -or $null -eq $B) { return $false }
  $ba = [Text.Encoding]::UTF8.GetBytes($A)
  $bb = [Text.Encoding]::UTF8.GetBytes($B)
  if ($ba.Length -ne $bb.Length) { return $false }
  $diff = 0
  for ($i = 0; $i -lt $ba.Length; $i++) { $diff = $diff -bor ($ba[$i] -bxor $bb[$i]) }
  return ($diff -eq 0)
}

function Resolve-WorfRole {
  # Map a presented token to a requester role: 'owner', 'crew', or $null.
  param([string]$Token, [hashtable]$Tokens)
  if (-not $Token -or $null -eq $Tokens) { return $null }
  if ($Tokens.ContainsKey('WORF_OWNER_TOKEN') -and (Test-TokenEqual $Token ([string]$Tokens['WORF_OWNER_TOKEN']))) { return 'owner' }
  if ($Tokens.ContainsKey('WORF_CREW_TOKEN')  -and (Test-TokenEqual $Token ([string]$Tokens['WORF_CREW_TOKEN'])))  { return 'crew' }
  return $null
}

# ------------------------------------------------------------ feature toggles
# Feature state (US-DS-21) lives in state\features.json: a flat JSON object
# of feature name -> bool. It is governance metadata, never a value. An
# absent file or an absent key means ENABLED - the toggles exist so the
# owner can turn a feature off, and Worf's shipped behavior is on. The
# steward service reads this state on every gated request, so a toggle
# takes effect with no restart. Unknown feature names fail closed.

$script:WorfFeatureNames = @('fill_on_desktop', 'export_import', 'register_at_use')

function Get-WorfFeatureState {
  # Returns a pscustomobject with one bool property per known feature.
  param([Parameter(Mandatory = $true)][string]$Root)
  $paths = Get-WorfPaths -Root $Root
  $state = [ordered]@{}
  foreach ($f in $script:WorfFeatureNames) { $state[$f] = $true }
  if (Test-Path $paths.Features) {
    try {
      $raw = Get-Content $paths.Features -Raw | ConvertFrom-Json
      foreach ($f in $script:WorfFeatureNames) {
        if ($raw.PSObject.Properties.Name -contains $f) { $state[$f] = [bool]$raw.$f }
      }
    } catch { }
  }
  return [pscustomobject]$state
}

function Test-WorfFeatureEnabled {
  param([Parameter(Mandatory = $true)][string]$Root, [Parameter(Mandatory = $true)][string]$Feature)
  if ($script:WorfFeatureNames -notcontains $Feature) { return $false }
  $state = Get-WorfFeatureState -Root $Root
  return [bool]$state.$Feature
}

function Set-WorfFeatureEnabled {
  # Persist one toggle atomically. Returns $true on success; $false for an
  # unknown feature name or a write failure. Never touches other keys.
  param([Parameter(Mandatory = $true)][string]$Root, [Parameter(Mandatory = $true)][string]$Feature, [Parameter(Mandatory = $true)][bool]$Enabled)
  if ($script:WorfFeatureNames -notcontains $Feature) { return $false }
  $paths = Get-WorfPaths -Root $Root
  $state = Get-WorfFeatureState -Root $Root
  $state.$Feature = $Enabled
  $tmp = $paths.Features + '.tmp'
  try {
    ($state | ConvertTo-Json) | Set-Content -Path $tmp -Encoding UTF8
    Move-Item -Force $tmp $paths.Features
    return $true
  } catch {
    if (Test-Path $tmp) { Remove-Item $tmp -Force -ErrorAction SilentlyContinue }
    return $false
  }
}

# ------------------------------------------------------- bank inventory store
# The banking inventory (US-DS-13..17) is a SEPARATE store from the login
# vault: institution names, account labels, account types, masked identifiers
# (last-4 only - a full account number can never be represented), the
# vaulting basis for every entry, its jurisdiction, and its verification
# status. It is age-encrypted at rest to the same recipient as the vault.
# Entries are metadata, not values - but the store is banking class, so it is
# only ever opened after an owner-allowed policy decision.

function Get-WorfAgeRecipient {
  # The age recipient public key is recorded in the key file's comments
  # (same derivation worf-setup-tokens.ps1 uses). Returns $null if absent.
  param([string]$KeyFile)
  if (-not (Test-Path $KeyFile)) { return $null }
  $m = Select-String -Path $KeyFile -Pattern 'public key:\s*(age1[0-9a-z]+)'
  if (-not $m) { return $null }
  return $m.Matches[0].Groups[1].Value
}

function Test-WorfBankEntry {
  # Validate one inventory entry. Returns $null when valid, else a reason.
  # Fail closed: an entry without a recorded basis or jurisdiction, or with
  # anything longer than a last-4 as its identifier, is never stored.
  param([psobject]$Entry)
  if ($null -eq $Entry) { return 'invalid_entry' }
  if (-not $Entry.id -or -not $Entry.institution -or -not $Entry.label -or -not $Entry.account_type) { return 'invalid_entry' }
  if ($Entry.basis -notin @('owner', 'dependent', 'delegated-consent')) { return 'invalid_basis' }
  if (-not $Entry.basis_subject) { return 'invalid_basis' }
  if ($Entry.basis -eq 'delegated-consent' -and -not $Entry.consent_source) { return 'invalid_basis' }
  if (-not $Entry.jurisdiction) { return 'invalid_jurisdiction' }
  if ($Entry.masked_id -and ([string]$Entry.masked_id -notmatch '^\d{4}$')) { return 'invalid_masked_id' }
  if ($Entry.identifier_status -notin @('captured', 'not_yet_captured')) { return 'invalid_entry' }
  if ($Entry.masked_id -and $Entry.identifier_status -ne 'captured') { return 'invalid_entry' }
  if (-not $Entry.masked_id -and $Entry.identifier_status -ne 'not_yet_captured') { return 'invalid_entry' }
  if ($Entry.status -notin @('UNVERIFIED', 'VERIFIED')) { return 'invalid_entry' }
  return $null
}

function Read-WorfBankInventory {
  # Decrypt the inventory store in memory. Returns the parsed inventory
  # object, or $null if the store is missing/unreadable/unparseable.
  param([string]$Path, [string]$KeyFile)
  if (-not (Test-Path $Path))    { return $null }
  if (-not (Test-Path $KeyFile)) { return $null }
  $age = Get-AgeExe
  if (-not (Test-Path $age)) { return $null }
  $lines = & $age --decrypt -i $KeyFile $Path 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $lines) { return $null }
  try {
    $inv = (($lines -join "`n") | ConvertFrom-Json)
    if ($null -eq $inv -or $null -eq $inv.entries) { return $null }
    return $inv
  } catch { return $null }
}

function Write-WorfBankInventory {
  # Validate every entry, then encrypt the inventory to the vault recipient
  # and atomically replace the store. Returns @{ ok; reason }.
  param([string]$Path, [string]$KeyFile, [psobject]$Inventory)
  if ($null -eq $Inventory -or $null -eq $Inventory.entries) { return @{ ok = $false; reason = 'invalid_entry' } }
  foreach ($e in @($Inventory.entries)) {
    $bad = Test-WorfBankEntry $e
    if ($bad) { return @{ ok = $false; reason = $bad } }
  }
  $recipient = Get-WorfAgeRecipient -KeyFile $KeyFile
  if (-not $recipient) { return @{ ok = $false; reason = 'recipient_unavailable' } }
  $age = Get-AgeExe
  if (-not (Test-Path $age)) { return @{ ok = $false; reason = 'age_unavailable' } }
  $dir = Split-Path $Path -Parent
  $tmpJson = Join-Path $dir 'bank-inventory.tmp.json'
  $tmpAge  = Join-Path $dir 'bank-inventory.tmp.age'
  try {
    ($Inventory | ConvertTo-Json -Depth 6) | Set-Content -Path $tmpJson -Encoding UTF8
    & $age -r $recipient -o $tmpAge $tmpJson 2>$null
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $tmpAge)) { return @{ ok = $false; reason = 'encryption_failed' } }
    Move-Item -Force $tmpAge $Path
    return @{ ok = $true; reason = 'ok' }
  } finally {
    if (Test-Path $tmpJson) { Remove-Item $tmpJson -Force }
    if (Test-Path $tmpAge)  { Remove-Item $tmpAge -Force }
  }
}

function Invoke-WorfInventoryVerify {
  # In-memory verification mutation (US-DS-16). Confirms an entry; may record
  # a last-4 the owner supplies; never overwrites a different recorded last-4.
  # Returns @{ ok; reason }. The caller persists on ok.
  param([psobject]$Inventory, [string]$EntryId, [string]$MaskedId)
  $entry = $null
  foreach ($e in @($Inventory.entries)) { if ($e.id -eq $EntryId) { $entry = $e; break } }
  if ($null -eq $entry) { return @{ ok = $false; reason = 'entry_not_found' } }
  if ($MaskedId) {
    if ($MaskedId -notmatch '^\d{4}$') { return @{ ok = $false; reason = 'invalid_masked_id' } }
    if ($entry.masked_id -and ([string]$entry.masked_id -ne $MaskedId)) { return @{ ok = $false; reason = 'identifier_mismatch' } }
    $entry.masked_id = $MaskedId
    $entry.identifier_status = 'captured'
  }
  $entry.status = 'VERIFIED'
  $stamp = (Get-Date).ToUniversalTime().ToString('o')
  if ($entry.PSObject.Properties.Name -contains 'verified_at') { $entry.verified_at = $stamp }
  else { $entry | Add-Member -NotePropertyName 'verified_at' -NotePropertyValue $stamp }
  return @{ ok = $true; reason = 'ok' }
}

# ------------------------------------------------- metadata registration store
# The metadata inventory (US-DS-18) is the registration path for items whose
# values live OUTSIDE the desktop vault (e.g. a login held only in Muse's
# Secure Vault). An entry records that the item exists, its data class, the
# account identifier (metadata), and a LOCATION descriptor for where the
# value lives - never the value. It is a separate age-encrypted store beside
# the banking inventory, written with the same pattern. Entries start
# UNVERIFIED; verification is the owner's separate act, as with the banking
# inventory.

function Test-WorfValueFieldName {
  # True when a field NAME could carry a secret value. Registration is
  # metadata-only: such a field is refused by name, sight unseen - the
  # submitted value is never read, stored, or logged.
  param([string]$Name)
  if (-not $Name) { return $false }
  $n = $Name.ToLower()
  if ($n -match 'password|passwd|secret|token|credential|account_?number|card_?number|private_?key|ssn') { return $true }
  if ($n -match '(^|_)(pin|cvv|value)($|_)') { return $true }
  return $false
}

function Test-WorfRegistrationPayload {
  # Screen a register_inventory_entry request body (US-DS-18). Metadata
  # fields only: a value-like field name is refused as value_field_rejected,
  # any other field outside the allowlist as unexpected_field. Returns $null
  # when the payload is clean. Only field NAMES are inspected.
  param([psobject]$Body)
  if ($null -eq $Body) { return 'invalid_entry' }
  $allowed = @('action', 'key', 'name', 'class', 'account', 'location', 'basis', 'basis_subject', 'consent_source', 'jurisdiction')
  foreach ($p in $Body.PSObject.Properties) {
    if (Test-WorfValueFieldName $p.Name) { return 'value_field_rejected' }
    if ($allowed -notcontains $p.Name.ToLower()) { return 'unexpected_field' }
  }
  return $null
}

function Test-WorfMetadataEntry {
  # Validate one metadata-inventory entry. Returns $null when valid, else a
  # reason. Fail closed: an entry with any property outside the metadata
  # schema - above all a value-like one - or without a recorded basis,
  # jurisdiction, or location descriptor, is never stored.
  param([psobject]$Entry)
  if ($null -eq $Entry) { return 'invalid_entry' }
  $allowed = @('id', 'key', 'name', 'class', 'account', 'location', 'basis', 'basis_subject', 'consent_source', 'jurisdiction', 'status', 'registered_at', 'verified_at')
  foreach ($p in $Entry.PSObject.Properties) {
    if (Test-WorfValueFieldName $p.Name) { return 'value_field_rejected' }
    if ($allowed -notcontains $p.Name.ToLower()) { return 'invalid_entry' }
  }
  if (-not $Entry.id -or -not $Entry.key -or -not $Entry.class -or -not $Entry.location) { return 'invalid_entry' }
  if ($Entry.basis -notin @('owner', 'dependent', 'delegated-consent')) { return 'invalid_basis' }
  if (-not $Entry.basis_subject) { return 'invalid_basis' }
  if ($Entry.basis -eq 'delegated-consent' -and -not $Entry.consent_source) { return 'invalid_basis' }
  if (-not $Entry.jurisdiction) { return 'invalid_jurisdiction' }
  if ($Entry.status -notin @('UNVERIFIED', 'VERIFIED')) { return 'invalid_entry' }
  if (-not $Entry.registered_at) { return 'invalid_entry' }
  return $null
}

function Read-WorfMetadataInventory {
  # Decrypt the metadata inventory store in memory. Returns the parsed
  # inventory object, or $null if the store is missing/unreadable.
  param([string]$Path, [string]$KeyFile)
  if (-not (Test-Path $Path))    { return $null }
  if (-not (Test-Path $KeyFile)) { return $null }
  $age = Get-AgeExe
  if (-not (Test-Path $age)) { return $null }
  $lines = & $age --decrypt -i $KeyFile $Path 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $lines) { return $null }
  try {
    $inv = (($lines -join "`n") | ConvertFrom-Json)
    if ($null -eq $inv -or $null -eq $inv.entries) { return $null }
    return $inv
  } catch { return $null }
}

function Write-WorfMetadataInventory {
  # Validate every entry, then encrypt the inventory to the vault recipient
  # and atomically replace the store. Returns @{ ok; reason }.
  param([string]$Path, [string]$KeyFile, [psobject]$Inventory)
  if ($null -eq $Inventory -or $null -eq $Inventory.entries) { return @{ ok = $false; reason = 'invalid_entry' } }
  foreach ($e in @($Inventory.entries)) {
    $bad = Test-WorfMetadataEntry $e
    if ($bad) { return @{ ok = $false; reason = $bad } }
  }
  $recipient = Get-WorfAgeRecipient -KeyFile $KeyFile
  if (-not $recipient) { return @{ ok = $false; reason = 'recipient_unavailable' } }
  $age = Get-AgeExe
  if (-not (Test-Path $age)) { return @{ ok = $false; reason = 'age_unavailable' } }
  $dir = Split-Path $Path -Parent
  $tmpJson = Join-Path $dir 'metadata-inventory.tmp.json'
  $tmpAge  = Join-Path $dir 'metadata-inventory.tmp.age'
  try {
    ($Inventory | ConvertTo-Json -Depth 6) | Set-Content -Path $tmpJson -Encoding UTF8
    & $age -r $recipient -o $tmpAge $tmpJson 2>$null
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $tmpAge)) { return @{ ok = $false; reason = 'encryption_failed' } }
    Move-Item -Force $tmpAge $Path
    return @{ ok = $true; reason = 'ok' }
  } finally {
    if (Test-Path $tmpJson) { Remove-Item $tmpJson -Force }
    if (Test-Path $tmpAge)  { Remove-Item $tmpAge -Force }
  }
}

function Invoke-WorfMetadataRegister {
  # In-memory registration mutation (US-DS-18). Appends a validated metadata
  # entry; a duplicate id or key is refused - registration never overwrites.
  # The stored entry ALWAYS starts UNVERIFIED with no verification time,
  # whatever the caller claimed: verification is the owner's separate act.
  # Returns @{ ok; reason }. The caller persists on ok.
  param([psobject]$Inventory, [psobject]$Entry)
  if ($null -eq $Inventory -or $null -eq $Inventory.entries -or $null -eq $Entry) { return @{ ok = $false; reason = 'invalid_entry' } }
  foreach ($e in @($Inventory.entries)) {
    if ($e.id -eq $Entry.id -or $e.key -eq $Entry.key) { return @{ ok = $false; reason = 'already_registered' } }
  }
  $bad = Test-WorfMetadataEntry $Entry
  if ($bad) { return @{ ok = $false; reason = $bad } }
  $Entry.status = 'UNVERIFIED'
  $Entry.verified_at = $null
  $Inventory.entries = @($Inventory.entries) + $Entry
  return @{ ok = $true; reason = 'ok' }
}

function Invoke-WorfMetadataVerify {
  # In-memory verification of a registered metadata entry (US-DS-18).
  # Registered entries carry no identifier, so a supplied masked_id is a
  # category error and is refused - there is nothing to record it in.
  # Returns @{ ok; reason }. The caller persists on ok.
  param([psobject]$Inventory, [string]$EntryId, [string]$MaskedId)
  $entry = $null
  foreach ($e in @($Inventory.entries)) { if ($e.id -eq $EntryId) { $entry = $e; break } }
  if ($null -eq $entry) { return @{ ok = $false; reason = 'entry_not_found' } }
  if ($MaskedId) { return @{ ok = $false; reason = 'invalid_masked_id' } }
  $entry.status = 'VERIFIED'
  $stamp = (Get-Date).ToUniversalTime().ToString('o')
  if ($entry.PSObject.Properties.Name -contains 'verified_at') { $entry.verified_at = $stamp }
  else { $entry | Add-Member -NotePropertyName 'verified_at' -NotePropertyValue $stamp }
  return @{ ok = $true; reason = 'ok' }
}

# ------------------------------------------------------------ one-time codes
# TOTP support (US-DS-22). A seed is a value under every rule in this
# file: it exists in process memory only, is never written to disk, to a
# log, or to any output stream by these helpers. The parser normalizes an
# otpauth:// URI or a raw base32 secret into @{ Secret; Digits; Period;
# Algorithm }; the builder renders the canonical stored form; the
# generator is pure RFC 6238 over an injected Unix time so tests can pin
# it to the published reference vectors.

function ConvertFrom-Base32 {
  # RFC 4648 base32 decode. Input must already be normalized (uppercase,
  # no spaces, no padding). Returns a byte array, or $null on any
  # character outside the alphabet.
  param([Parameter(Mandatory = $true)][string]$Text)
  $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  $bytes = New-Object System.Collections.Generic.List[byte]
  $buffer = 0
  $bits = 0
  foreach ($ch in $Text.ToCharArray()) {
    $v = $alphabet.IndexOf($ch)
    if ($v -lt 0) { return $null }
    $buffer = ($buffer -shl 5) -bor $v
    $bits += 5
    if ($bits -ge 8) {
      $bits -= 8
      $bytes.Add([byte](($buffer -shr $bits) -band 0xFF))
    }
  }
  return $bytes.ToArray()
}

function ConvertFrom-WorfOtpAuth {
  # Parse an OTPAuth value from an owner-produced export (US-DS-22):
  # either an otpauth://totp/ URI or a raw base32 secret. Returns
  # @{ Secret; Digits; Period; Algorithm } with the secret normalized
  # (uppercase, spaces and padding stripped), or $null when the value
  # parses as neither. Defaults: 6 digits, 30-second period, SHA1.
  param([Parameter(Mandatory = $true)][string]$Value)
  $v = $Value.Trim()
  if ($v -eq '') { return $null }
  $secret = $null
  $digits = 6
  $period = 30
  $algorithm = 'SHA1'
  if ($v -match '^otpauth://') {
    if ($v -notmatch '^otpauth://totp/') { return $null }
    $q = ''
    $qi = $v.IndexOf('?')
    if ($qi -ge 0) { $q = $v.Substring($qi + 1) }
    $params = @{}
    foreach ($pair in ($q -split '&')) {
      if ($pair -eq '') { continue }
      $eq = $pair.IndexOf('=')
      if ($eq -lt 1) { continue }
      $params[[System.Uri]::UnescapeDataString($pair.Substring(0, $eq)).ToLower()] = [System.Uri]::UnescapeDataString($pair.Substring($eq + 1))
    }
    if (-not $params.ContainsKey('secret')) { return $null }
    $secret = $params['secret']
    if ($params.ContainsKey('digits')) {
      $d = 0
      if (-not [int]::TryParse($params['digits'], [ref]$d) -or $d -lt 4 -or $d -gt 10) { return $null }
      $digits = $d
    }
    if ($params.ContainsKey('period')) {
      $p = 0
      if (-not [int]::TryParse($params['period'], [ref]$p) -or $p -lt 5 -or $p -gt 300) { return $null }
      $period = $p
    }
    if ($params.ContainsKey('algorithm')) {
      $algorithm = $params['algorithm'].ToUpper()
      if ($algorithm -notin @('SHA1', 'SHA256', 'SHA512')) { return $null }
    }
  } else {
    $secret = $v
  }
  $normalized = ($secret.ToUpper() -replace '\s', '' -replace '=+$', '')
  if ($normalized -eq '') { return $null }
  if ($null -eq (ConvertFrom-Base32 $normalized)) { return $null }
  return @{ Secret = $normalized; Digits = $digits; Period = $period; Algorithm = $algorithm }
}

function ConvertTo-WorfOtpAuth {
  # The canonical stored form of a TOTP entry: one otpauth:// URI built
  # from the normalized parameters, so the seed and its parameters are a
  # single vault value under a single key.
  param(
    [Parameter(Mandatory = $true)][string]$Secret,
    [int]$Digits = 6,
    [int]$Period = 30,
    [string]$Algorithm = 'SHA1',
    [string]$Label = 'TOTP'
  )
  $esc = [System.Uri]::EscapeDataString($Label)
  return ("otpauth://totp/{0}?secret={1}&digits={2}&period={3}&algorithm={4}" -f $esc, $Secret, $Digits, $Period, $Algorithm)
}

function Get-WorfTotpCode {
  # RFC 6238 TOTP over an injected Unix time (tests pin it to the
  # published vectors; the service omits -UnixTime for "now"). Returns
  # @{ code; seconds_remaining }, or $null when the secret is not valid
  # base32. The code is returned to the caller only - never logged.
  param(
    [Parameter(Mandatory = $true)][string]$Secret,
    [int]$Digits = 6,
    [int]$Period = 30,
    [string]$Algorithm = 'SHA1',
    [long]$UnixTime = -1
  )
  if ($UnixTime -lt 0) { $UnixTime = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() }
  $keyBytes = ConvertFrom-Base32 (($Secret.ToUpper() -replace '\s', '' -replace '=+$', ''))
  if ($null -eq $keyBytes) { return $null }
  $counter = [long][math]::Floor($UnixTime / $Period)
  $counterBytes = New-Object byte[] 8
  for ($i = 7; $i -ge 0; $i--) {
    $counterBytes[$i] = [byte]($counter -band 0xFF)
    $counter = $counter -shr 8
  }
  $hmac = $null
  switch ($Algorithm.ToUpper()) {
    'SHA256' { $hmac = New-Object System.Security.Cryptography.HMACSHA256 }
    'SHA512' { $hmac = New-Object System.Security.Cryptography.HMACSHA512 }
    default  { $hmac = New-Object System.Security.Cryptography.HMACSHA1 }
  }
  try {
    $hmac.Key = $keyBytes
    $hash = $hmac.ComputeHash($counterBytes)
  } finally {
    $hmac.Dispose()
  }
  $offset = $hash[$hash.Length - 1] -band 0x0F
  $binary = (($hash[$offset] -band 0x7F) -shl 24) -bor (($hash[$offset + 1] -band 0xFF) -shl 16) -bor (($hash[$offset + 2] -band 0xFF) -shl 8) -bor ($hash[$offset + 3] -band 0xFF)
  $mod = 1
  for ($i = 0; $i -lt $Digits; $i++) { $mod *= 10 }
  $code = ($binary % $mod).ToString().PadLeft($Digits, '0')
  $remaining = $Period - [int]($UnixTime % $Period)
  return @{ code = $code; seconds_remaining = $remaining }
}
