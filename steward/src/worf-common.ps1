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
    TokensAge = (Join-Path $Root 'state\worf-tokens.age')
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
