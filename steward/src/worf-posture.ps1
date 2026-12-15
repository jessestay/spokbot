# worf-posture.ps1 - Worf, security officer of its ship (US-DS-24).
#
# A read-only host posture check for any machine Worf is installed
# on: OS update state, firewall profiles, disk encryption, endpoint
# protection, local accounts, listening ports vs an expected set,
# vault integrity, audit purity, auth-failure review, and vault
# backup presence. It returns ONE structured receipt (JSON on
# stdout): machine name, one result per check (pass / warn / fail /
# unknown + one line of evidence), and an overall verdict.
#
# Doctrine, same as everything Worf does:
#   - Findings, not fixes. This script changes nothing on the host.
#     Its only write is one metadata-only audit line recording the
#     run (suppressible with -NoAudit).
#   - Metadata and findings only. The report never contains a vault
#     value, an account name, or any personal information. Vault
#     values are read in memory for exactly one purpose - scanning
#     the logs and the finished report for leaks - and are never
#     written anywhere.
#   - A check that cannot read its state reports unknown with the
#     reason. It never guesses and never silently passes.
#
# Usage:
#   powershell -File worf-posture.ps1 [-Root <data-steward root>]
#     [-ExpectedPorts 22,1883,...] [-NoAudit]
#   . .\worf-posture.ps1 -LibraryOnly   (functions only, for tests)

param(
  [string]$Root = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$VaultPath = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [int[]]$ExpectedPorts = @(22, 135, 139, 445, 1883, 5001, 8099, 8123, 8554, 9222, 23911),
  [int]$AuthSpikeThreshold = 20,
  [int]$BackupMaxAgeDays = 35,
  [switch]$NoAudit,
  [switch]$LibraryOnly
)

$script:WorfPostureVersion = '1.0'

# Shared helpers (vault IO, audit writer) live with the steward.
$commonPath = Join-Path $PSScriptRoot 'worf-common.ps1'
if (Test-Path $commonPath) { . $commonPath }

# ---------------------------------------------------------------- probes
# Each probe returns a facts hashtable. Facts carry counts, states,
# port numbers, and process names ONLY - never values, never
# account names. A probe that cannot read its state sets
# readable=$false and a reason; evaluation turns that into unknown.

function Get-UpdateFacts {
  try {
    $session = New-Object -ComObject Microsoft.Update.Session
    $searcher = $session.CreateUpdateSearcher()
    $result = $searcher.Search("IsInstalled=0 and IsHidden=0")
    $sec = 0
    for ($i = 0; $i -lt $result.Updates.Count; $i++) {
      $cats = @($result.Updates.Item($i).Categories | ForEach-Object { $_.Name })
      if ($cats -contains 'Security Updates') { $sec++ }
    }
    return @{ readable = $true; pending_total = $result.Updates.Count; pending_security = $sec }
  } catch {
    return @{ readable = $false; reason = 'Windows Update search unavailable' }
  }
}

function Get-FirewallFacts {
  try {
    $profiles = @(Get-NetFirewallProfile -ErrorAction Stop |
      ForEach-Object { @{ name = [string]$_.Name; enabled = [bool]$_.Enabled } })
    if ($profiles.Count -eq 0) { throw 'no profiles' }
    return @{ readable = $true; profiles = $profiles }
  } catch {
    return @{ readable = $false; reason = 'firewall profile state unreadable' }
  }
}

function Get-EncryptionFacts {
  try {
    $vols = @()
    if (Get-Command Get-BitLockerVolume -ErrorAction SilentlyContinue) {
      foreach ($v in @(Get-BitLockerVolume -ErrorAction Stop)) {
        $vols += @{ id = [string]$v.MountPoint; protection = ([string]$v.ProtectionStatus).ToLower() }
      }
    }
    if ($vols.Count -eq 0) {
      # Fallback: manage-bde on the system volume.
      $out = (& manage-bde -status C: 2>$null | Out-String)
      $prot = 'unknown'
      if ($out -match 'Protection Status:\s*Protection On') { $prot = 'on' }
      elseif ($out -match 'Protection Status:\s*Protection Off') { $prot = 'off' }
      if ($prot -eq 'unknown' -and -not $out) { throw 'no output' }
      $vols += @{ id = 'C:'; protection = $prot }
    }
    return @{ readable = $true; volumes = $vols }
  } catch {
    return @{ readable = $false; reason = 'disk encryption state unreadable (tooling or privilege)' }
  }
}

function Get-DefenderFacts {
  try {
    $s = Get-MpComputerStatus -ErrorAction Stop
    $sigAge = -1
    if ($s.AntivirusSignatureLastUpdated) {
      $sigAge = [int]((Get-Date) - $s.AntivirusSignatureLastUpdated).TotalDays
    }
    return @{ readable = $true; rtp_enabled = [bool]$s.RealTimeProtectionEnabled; signature_age_days = $sigAge }
  } catch {
    return @{ readable = $false; reason = 'endpoint protection status unreadable' }
  }
}

function Get-AccountFacts {
  try {
    $users = @(Get-LocalUser -ErrorAction Stop)
    $enabled = @($users | Where-Object { $_.Enabled })
    $admins = @(Get-LocalGroupMember -Group 'Administrators' -ErrorAction Stop)
    $guest = $users | Where-Object { $_.Name -eq 'Guest' } | Select-Object -First 1
    return @{
      readable      = $true
      enabled_count = $enabled.Count
      total_count   = $users.Count
      admin_count   = $admins.Count
      guest_enabled = [bool]($guest -and $guest.Enabled)
    }
  } catch {
    return @{ readable = $false; reason = 'local account state unreadable' }
  }
}

function Get-ListenerFacts {
  try {
    $rows = @(Get-NetTCPConnection -State Listen -ErrorAction Stop)
    $seen = @{}
    $listeners = @()
    foreach ($r in $rows) {
      $key = "$($r.LocalPort)/$($r.OwningProcess)"
      if ($seen.ContainsKey($key)) { continue }
      $seen[$key] = $true
      $pname = 'unknown'
      try { $pname = (Get-Process -Id $r.OwningProcess -ErrorAction Stop).ProcessName } catch {}
      $listeners += @{ port = [int]$r.LocalPort; process = $pname }
    }
    return @{ readable = $true; listeners = $listeners }
  } catch {
    return @{ readable = $false; reason = 'listener state unreadable' }
  }
}

function Get-VaultFacts {
  param([string]$Path, [string]$KeyFile, [string]$RegistryPath)
  $facts = @{ readable = $true; file_present = $false; encrypted_header = $false; key_count = 0; registry_key_count = -1; registry_match = $false }
  if (-not (Test-Path $Path)) { return $facts }
  $facts.file_present = $true
  try {
    $bytes = [System.IO.File]::ReadAllBytes($Path)
    $head = [System.Text.Encoding]::ASCII.GetString($bytes[0..([Math]::Min(63, $bytes.Length - 1))])
    $facts.encrypted_header = ($head -match 'age-encryption\.org' -or $head -match 'BEGIN AGE ENCRYPTED FILE')
  } catch {}
  $map = Read-AgeEnvFile -Path $Path -KeyFile $KeyFile
  if ($null -eq $map) { $facts.readable = $false; $facts.reason = 'vault could not be decrypted for the integrity count'; return $facts }
  $facts.key_count = $map.Count
  $reg = Read-WorfRegistry -Path $RegistryPath
  if ($null -ne $reg) {
    $facts.registry_key_count = $reg.Count
    $facts.registry_match = ($reg.Count -eq $map.Count) -and (@($reg.Keys | Where-Object { -not $map.ContainsKey($_) }).Count -eq 0)
  }
  return $facts
}

function Get-AuditFacts {
  # Blocked-decision review + the purity scan. $Values lives in this
  # function's scope only and is used solely to COUNT matches; the
  # count is the only thing that leaves.
  param([string]$LogDir, [string[]]$Values)
  $facts = @{ readable = $true; leak_count = 0; blocked_total = 0; blocked_by_reason = @{}; entries = 0 }
  $auditPath = Join-Path $LogDir 'audit.jsonl'
  if (-not (Test-Path $auditPath)) { $facts.readable = $false; $facts.reason = 'audit log not found'; return $facts }
  $cutoff = (Get-Date).ToUniversalTime().AddDays(-7)
  $texts = @()
  foreach ($f in @('audit.jsonl', 'server.log')) {
    $p = Join-Path $LogDir $f
    if (Test-Path $p) { $texts += (Get-Content $p -Raw -ErrorAction SilentlyContinue) }
  }
  foreach ($line in @(Get-Content $auditPath -ErrorAction SilentlyContinue)) {
    if (-not $line.Trim()) { continue }
    $facts.entries++
    try {
      $e = $line | ConvertFrom-Json
      if ($e.decision -eq 'blocked') {
        $when = [datetime]::MinValue
        try { $when = [datetime]$e.ts } catch {}
        if ($when -ge $cutoff) {
          $facts.blocked_total++
          $r = if ($e.reason) { [string]$e.reason } else { 'unspecified' }
          if (-not $facts.blocked_by_reason.ContainsKey($r)) { $facts.blocked_by_reason[$r] = 0 }
          $facts.blocked_by_reason[$r]++
        }
      }
    } catch {}
  }
  $needles = @($Values | Where-Object { $_ -and $_.Length -ge 4 } | Select-Object -Unique)
  foreach ($t in $texts) {
    if (-not $t) { continue }
    foreach ($n in $needles) { if ($t.Contains($n)) { $facts.leak_count++ } }
  }
  return $facts
}

function Get-BackupFacts {
  param([string]$VaultFile, [string]$Root)
  $facts = @{ readable = $true; found = $false; newest_age_days = -1 }
  $dirs = @()
  $vaultDir = Split-Path $VaultFile -Parent
  if ($vaultDir) { $dirs += $vaultDir; $dirs += (Join-Path $vaultDir 'backups') }
  $dirs += (Join-Path $Root 'state'); $dirs += (Join-Path $Root 'backups')
  $newest = $null
  foreach ($d in $dirs) {
    if (-not (Test-Path $d)) { continue }
    foreach ($f in @(Get-ChildItem $d -File -ErrorAction SilentlyContinue)) {
      if ($f.Name -match '\.age\.' -or $f.Name -match '\.bak$' -or $f.Name -match 'backup') {
        if ($f.FullName -eq $VaultFile) { continue }
        if (-not $newest -or $f.LastWriteTime -gt $newest) { $newest = $f.LastWriteTime }
      }
    }
  }
  if ($newest) { $facts.found = $true; $facts.newest_age_days = [int]((Get-Date) - $newest).TotalDays }
  return $facts
}

# ------------------------------------------------------------ evaluation
# Pure: facts in, report out. No IO, no host access - the tests drive
# this layer with fixtures. Evidence strings are built ONLY from the
# fact fields below (counts, states, ports, process names), so a
# value can never ride into the report through this layer.

function ConvertTo-PostureReport {
  param(
    [Parameter(Mandatory = $true)][hashtable]$Facts,
    [Parameter(Mandatory = $true)][string]$HostName,
    [int[]]$ExpectedPorts = @(22, 135, 139, 445, 1883, 5001, 8099, 8123, 8554, 9222, 23911),
    [int]$AuthSpikeThreshold = 20,
    [int]$BackupMaxAgeDays = 35
  )
  $checks = @()

  $u = $Facts.updates
  if (-not $u.readable) { $checks += @{ id = 'os_updates'; status = 'unknown'; evidence = [string]$u.reason } }
  elseif ($u.pending_security -gt 0) { $checks += @{ id = 'os_updates'; status = 'warn'; evidence = "$($u.pending_security) security update(s) pending of $($u.pending_total) total" } }
  elseif ($u.pending_total -gt 0) { $checks += @{ id = 'os_updates'; status = 'warn'; evidence = "$($u.pending_total) update(s) pending, none classified security" } }
  else { $checks += @{ id = 'os_updates'; status = 'pass'; evidence = 'no updates pending' } }

  $f = $Facts.firewall
  if (-not $f.readable) { $checks += @{ id = 'firewall'; status = 'unknown'; evidence = [string]$f.reason } }
  else {
    $off = @($f.profiles | Where-Object { -not $_.enabled } | ForEach-Object { $_.name })
    if ($off.Count -gt 0) { $checks += @{ id = 'firewall'; status = 'fail'; evidence = "profile(s) disabled: $($off -join ', ')" } }
    else { $checks += @{ id = 'firewall'; status = 'pass'; evidence = "all $($f.profiles.Count) profiles enabled" } }
  }

  $e = $Facts.encryption
  if (-not $e.readable) { $checks += @{ id = 'disk_encryption'; status = 'unknown'; evidence = [string]$e.reason } }
  else {
    $offV = @($e.volumes | Where-Object { $_.protection -eq 'off' } | ForEach-Object { $_.id })
    $unkV = @($e.volumes | Where-Object { $_.protection -ne 'on' -and $_.protection -ne 'off' } | ForEach-Object { $_.id })
    if ($offV.Count -gt 0) { $checks += @{ id = 'disk_encryption'; status = 'fail'; evidence = "protection OFF on: $($offV -join ', ')" } }
    elseif ($unkV.Count -gt 0) { $checks += @{ id = 'disk_encryption'; status = 'warn'; evidence = "protection state unclear on: $($unkV -join ', ')" } }
    else { $checks += @{ id = 'disk_encryption'; status = 'pass'; evidence = "protection on for $($e.volumes.Count) volume(s)" } }
  }

  $d = $Facts.defender
  if (-not $d.readable) { $checks += @{ id = 'endpoint_protection'; status = 'unknown'; evidence = [string]$d.reason } }
  elseif (-not $d.rtp_enabled) { $checks += @{ id = 'endpoint_protection'; status = 'fail'; evidence = 'real-time protection is OFF' } }
  elseif ($d.signature_age_days -gt 7) { $checks += @{ id = 'endpoint_protection'; status = 'warn'; evidence = "signatures $($d.signature_age_days) day(s) old" } }
  elseif ($d.signature_age_days -lt 0) { $checks += @{ id = 'endpoint_protection'; status = 'warn'; evidence = 'real-time protection on; signature age unreadable' } }
  else { $checks += @{ id = 'endpoint_protection'; status = 'pass'; evidence = "real-time protection on; signatures $($d.signature_age_days) day(s) old" } }

  $a = $Facts.accounts
  if (-not $a.readable) { $checks += @{ id = 'local_accounts'; status = 'unknown'; evidence = [string]$a.reason } }
  elseif ($a.guest_enabled) { $checks += @{ id = 'local_accounts'; status = 'warn'; evidence = "$($a.enabled_count) enabled of $($a.total_count) accounts, $($a.admin_count) administrator(s); guest account ENABLED" } }
  else { $checks += @{ id = 'local_accounts'; status = 'pass'; evidence = "$($a.enabled_count) enabled of $($a.total_count) accounts, $($a.admin_count) administrator(s); guest disabled" } }

  $l = $Facts.listeners
  if (-not $l.readable) { $checks += @{ id = 'listening_ports'; status = 'unknown'; evidence = [string]$l.reason } }
  else {
    $unexpected = @($l.listeners | Where-Object { $ExpectedPorts -notcontains $_.port })
    if ($unexpected.Count -gt 0) {
      $desc = ($unexpected | Sort-Object port | ForEach-Object { "$($_.port)/$($_.process)" }) -join ', '
      $checks += @{ id = 'listening_ports'; status = 'warn'; evidence = "unexpected listener(s): $desc" }
    } else { $checks += @{ id = 'listening_ports'; status = 'pass'; evidence = "all $($l.listeners.Count) listener(s) inside the expected set" } }
  }

  $v = $Facts.vault
  if (-not $v.file_present) { $checks += @{ id = 'vault_integrity'; status = 'fail'; evidence = 'vault file not found' } }
  elseif (-not $v.encrypted_header) { $checks += @{ id = 'vault_integrity'; status = 'fail'; evidence = 'vault file present but does not carry an age encryption header' } }
  elseif (-not $v.readable) { $checks += @{ id = 'vault_integrity'; status = 'unknown'; evidence = [string]$v.reason } }
  elseif ($v.registry_key_count -ge 0 -and -not $v.registry_match) { $checks += @{ id = 'vault_integrity'; status = 'warn'; evidence = "vault holds $($v.key_count) keys; registry names $($v.registry_key_count) and does not match exactly" } }
  else { $checks += @{ id = 'vault_integrity'; status = 'pass'; evidence = "age-encrypted vault, $($v.key_count) keys, registry in agreement" } }

  $au = $Facts.audit
  if (-not $au.readable) { $checks += @{ id = 'audit_purity'; status = 'unknown'; evidence = [string]$au.reason } }
  elseif ($au.leak_count -gt 0) { $checks += @{ id = 'audit_purity'; status = 'fail'; evidence = "$($au.leak_count) vault value(s) found in steward logs" } }
  else { $checks += @{ id = 'audit_purity'; status = 'pass'; evidence = "no vault value in steward logs ($($au.entries) audit entries scanned)" } }

  if (-not $au.readable) { $checks += @{ id = 'auth_failures'; status = 'unknown'; evidence = [string]$au.reason } }
  elseif ($au.blocked_total -gt $AuthSpikeThreshold) { $checks += @{ id = 'auth_failures'; status = 'warn'; evidence = "$($au.blocked_total) blocked decision(s) in the last 7 days (spike threshold $AuthSpikeThreshold)" } }
  else { $checks += @{ id = 'auth_failures'; status = 'pass'; evidence = "$($au.blocked_total) blocked decision(s) in the last 7 days" } }

  $b = $Facts.backup
  if (-not $b.found) { $checks += @{ id = 'vault_backup'; status = 'warn'; evidence = 'no vault backup found in the expected locations' } }
  elseif ($b.newest_age_days -gt $BackupMaxAgeDays) { $checks += @{ id = 'vault_backup'; status = 'warn'; evidence = "newest vault backup is $($b.newest_age_days) day(s) old (limit $BackupMaxAgeDays)" } }
  else { $checks += @{ id = 'vault_backup'; status = 'pass'; evidence = "vault backup present, $($b.newest_age_days) day(s) old" } }

  $overall = 'pass'
  foreach ($c in $checks) {
    if ($c.status -eq 'fail') { $overall = 'fail'; break }
    if ($c.status -eq 'warn' -or $c.status -eq 'unknown') { $overall = 'warn' }
  }

  return [ordered]@{
    service      = 'worf-posture'
    version      = $script:WorfPostureVersion
    host         = $HostName
    generated_at = (Get-Date).ToUniversalTime().ToString('o')
    overall      = $overall
    checks       = $checks
  }
}

function Test-PostureTextPurity {
  # Count how many distinct vault values appear in a text. Values are
  # used in memory only; only the count leaves this function.
  param([string]$Text, [string[]]$Values)
  if (-not $Text) { return 0 }
  $hits = 0
  foreach ($n in @($Values | Where-Object { $_ -and $_.Length -ge 4 } | Select-Object -Unique)) {
    if ($Text.Contains($n)) { $hits++ }
  }
  return $hits
}

# ------------------------------------------------------------------- main

if (-not $LibraryOnly) {
  $paths = Get-WorfPaths -Root $Root
  $vaultMap = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
  $values = @()
  if ($null -ne $vaultMap) { $values = @($vaultMap.Values | ForEach-Object { [string]$_ }) }

  $facts = @{
    updates    = Get-UpdateFacts
    firewall   = Get-FirewallFacts
    encryption = Get-EncryptionFacts
    defender   = Get-DefenderFacts
    accounts   = Get-AccountFacts
    listeners  = Get-ListenerFacts
    vault      = Get-VaultFacts -Path $VaultPath -KeyFile $AgeKeyFile -RegistryPath $paths.Registry
    audit      = Get-AuditFacts -LogDir $paths.LogDir -Values $values
    backup     = Get-BackupFacts -VaultFile $VaultPath -Root $Root
  }

  $report = ConvertTo-PostureReport -Facts $facts -HostName $env:COMPUTERNAME `
    -ExpectedPorts $ExpectedPorts -AuthSpikeThreshold $AuthSpikeThreshold -BackupMaxAgeDays $BackupMaxAgeDays
  $json = $report | ConvertTo-Json -Depth 6

  # The report itself is held to the purity standard before it is
  # returned: any vault value in it fails the run closed.
  $reportLeaks = Test-PostureTextPurity -Text $json -Values $values
  if ($reportLeaks -gt 0) {
    [ordered]@{ service = 'worf-posture'; status = 'blocked'; reason = 'posture report failed its own purity scan' } | ConvertTo-Json
    exit 2
  }

  if (-not $NoAudit -and (Get-Command Write-WorfAudit -ErrorAction SilentlyContinue)) {
    $tally = @{}
    foreach ($c in $report.checks) { $tally[$c.id] = $c.status }
    Write-WorfAudit -AuditLog $paths.AuditLog -Entry @{
      requester = 'worf-posture'; action = 'posture_check'; decision = $report.overall
      reason = 'scheduled posture run'; checks = $tally
    }
  }

  Write-Output $json
}
