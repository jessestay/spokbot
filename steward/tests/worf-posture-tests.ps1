# worf-posture-tests.ps1 - BDD/TDD suite for US-DS-24 (Worf, security
# officer of its ship) and the structural assertions for the per-role skills standard
# (per-role skills). Run on DESKTOP-4U63DES against the installed
# steward:
#   powershell -ExecutionPolicy Bypass -File worf-posture-tests.ps1
#
# Layers:
#   unit - evaluation driven by fixture facts (no host access):
#          verdicts per check, overall roll-up, unknown handling,
#          unexpected-listener detection, spike threshold, and the
#          structural proof that fact data the evaluator does not
#          read (a planted sentinel) never reaches the report.
#   live - the real posture check runs read-only against this host;
#          its receipt must parse, carry all ten checks, and pass
#          the purity scan against every real vault value (values
#          held in memory only, exactly as the US-DS-03 suite does).
#   skills - the per-role skills standard structure: every skill folder named in the
#          manifest exists under steward/skills, every SKILL.md
#          carries name + description frontmatter, and the manifest
#          index matches the folders on disk.
# The live run appends exactly one audit line (the check auditing
# itself, per the story); it changes nothing else on the host.

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$RepoRoot   = (Join-Path $env:USERPROFILE 'data-steward\repo'),
  [string]$VaultPath  = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [switch]$SkipLive
)

$script:Pass = 0
$script:Fail = 0
$script:Failures = @()
function Record([string]$Name, [bool]$Ok, [string]$Detail = '') {
  if ($Ok) { $script:Pass++; Write-Output "PASS $Name" }
  else { $script:Fail++; $script:Failures += $Name; Write-Output "FAIL $Name $Detail" }
}

$binDir      = Join-Path $Root 'bin'
$postureFile = Join-Path $binDir 'worf-posture.ps1'
$commonFile  = Join-Path $binDir 'worf-common.ps1'
$auditLog    = Join-Path $Root 'logs\audit.jsonl'

# ------------------------------------------------------------- unit layer

Record 'unit: posture script is installed' (Test-Path $postureFile) $postureFile
Record 'unit: worf-common is installed' (Test-Path $commonFile) $commonFile

. $postureFile -LibraryOnly

function New-GoodFacts {
  return @{
    updates    = @{ readable = $true; pending_total = 0; pending_security = 0 }
    firewall   = @{ readable = $true; profiles = @(@{ name = 'Domain'; enabled = $true }, @{ name = 'Private'; enabled = $true }, @{ name = 'Public'; enabled = $true }) }
    encryption = @{ readable = $true; volumes = @(@{ id = 'C:'; protection = 'on' }) }
    defender   = @{ readable = $true; rtp_enabled = $true; signature_age_days = 1 }
    accounts   = @{ readable = $true; enabled_count = 2; total_count = 5; admin_count = 1; guest_enabled = $false }
    listeners  = @{ readable = $true; listeners = @(@{ port = 23911; process = 'powershell' }, @{ port = 8123; process = 'VBoxHeadless' }) }
    vault      = @{ readable = $true; file_present = $true; encrypted_header = $true; key_count = 74; registry_key_count = 74; registry_match = $true }
    audit      = @{ readable = $true; leak_count = 0; blocked_total = 3; blocked_by_reason = @{ 'policy' = 3 }; entries = 100 }
    backup     = @{ readable = $true; found = $true; newest_age_days = 2 }
  }
}

$good = ConvertTo-PostureReport -Facts (New-GoodFacts) -HostName 'TESTSHIP'
Record 'unit: all-good fixture yields ten checks' ($good.checks.Count -eq 10) "count=$($good.checks.Count)"
Record 'unit: all-good fixture is overall pass' ($good.overall -eq 'pass') $good.overall
Record 'unit: report names the host' ($good.host -eq 'TESTSHIP') $good.host

$f = New-GoodFacts; $f.firewall.profiles[1].enabled = $false
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
Record 'unit: a disabled firewall profile fails the run' (($r.checks | Where-Object { $_.id -eq 'firewall' }).status -eq 'fail' -and $r.overall -eq 'fail')

$f = New-GoodFacts; $f.updates.pending_security = 2; $f.updates.pending_total = 5
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
Record 'unit: pending security updates warn' (($r.checks | Where-Object { $_.id -eq 'os_updates' }).status -eq 'warn' -and $r.overall -eq 'warn')

$f = New-GoodFacts; $f.encryption.volumes[0].protection = 'off'
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
Record 'unit: encryption off fails' (($r.checks | Where-Object { $_.id -eq 'disk_encryption' }).status -eq 'fail')

$f = New-GoodFacts; $f.defender.rtp_enabled = $false
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
Record 'unit: real-time protection off fails' (($r.checks | Where-Object { $_.id -eq 'endpoint_protection' }).status -eq 'fail')

$f = New-GoodFacts; $f.accounts.guest_enabled = $true
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
$acct = $r.checks | Where-Object { $_.id -eq 'local_accounts' }
Record 'unit: guest enabled warns, evidence carries counts' ($acct.status -eq 'warn' -and $acct.evidence -match 'enabled of')

$f = New-GoodFacts; $f.listeners.listeners += @{ port = 31337; process = 'mystery' }
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
$ports = $r.checks | Where-Object { $_.id -eq 'listening_ports' }
Record 'unit: unexpected listener warns and names port + process' ($ports.status -eq 'warn' -and $ports.evidence -match '31337/mystery') $ports.evidence

$f = New-GoodFacts; $f.vault.encrypted_header = $false
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
Record 'unit: vault without an age header fails' (($r.checks | Where-Object { $_.id -eq 'vault_integrity' }).status -eq 'fail')

$f = New-GoodFacts; $f.audit.leak_count = 1
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
Record 'unit: a leaked value in the logs fails purity' (($r.checks | Where-Object { $_.id -eq 'audit_purity' }).status -eq 'fail' -and $r.overall -eq 'fail')

$f = New-GoodFacts; $f.audit.blocked_total = 25
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
Record 'unit: blocked-decision spike warns' (($r.checks | Where-Object { $_.id -eq 'auth_failures' }).status -eq 'warn')

$f = New-GoodFacts; $f.backup.found = $false; $f.backup.newest_age_days = -1
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
Record 'unit: no vault backup warns' (($r.checks | Where-Object { $_.id -eq 'vault_backup' }).status -eq 'warn')

$f = New-GoodFacts; $f.updates = @{ readable = $false; reason = 'Windows Update search unavailable' }
$r = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP'
$up = $r.checks | Where-Object { $_.id -eq 'os_updates' }
Record 'unit: unreadable check reports unknown with its reason' ($up.status -eq 'unknown' -and $up.evidence -match 'unavailable' -and $r.overall -eq 'warn')

# The evaluator reads only named fact fields: a sentinel planted in
# an unread field must never reach the serialized report.
$f = New-GoodFacts; $f.vault['unread_note'] = 'SENTINEL-VALUE-9876'
$json = ConvertTo-PostureReport -Facts $f -HostName 'TESTSHIP' | ConvertTo-Json -Depth 6
Record 'unit: planted sentinel in an unread fact field never reaches the report' (-not $json.Contains('SENTINEL-VALUE-9876'))

Record 'unit: purity counter finds a planted value' ((Test-PostureTextPurity -Text 'prefix PLANTED-VALUE-1234 suffix' -Values @('PLANTED-VALUE-1234', 'absent-value')) -eq 1)
Record 'unit: purity counter ignores short strings' ((Test-PostureTextPurity -Text 'abc abc' -Values @('abc')) -eq 0)

# ----------------------------------------------------------- skills layer
# the per-role skills standard structure, checked against the repo copy deployed beside
# the steward (or the repo checkout the suite is pointed at).

$skillsDir = Join-Path $RepoRoot 'steward\skills'
$manifest  = Join-Path $RepoRoot 'steward\security\SKILLS-MANIFEST.md'
Record 'skills: skills directory exists' (Test-Path $skillsDir) $skillsDir
Record 'skills: manifest exists' (Test-Path $manifest) $manifest
if ((Test-Path $skillsDir) -and (Test-Path $manifest)) {
  $folders = @(Get-ChildItem $skillsDir -Directory)
  $manifestText = Get-Content $manifest -Raw
  $missing = @($folders | Where-Object { $manifestText -notmatch [regex]::Escape($_.Name) })
  Record 'skills: every skill folder is indexed in the manifest' ($missing.Count -eq 0) ($missing.Name -join ',')
  $badFront = @()
  foreach ($d in $folders) {
    $sm = Join-Path $d.FullName 'SKILL.md'
    if (-not (Test-Path $sm)) { $badFront += "$($d.Name):no-file"; continue }
    $head = (Get-Content $sm -TotalCount 12) -join "`n"
    if ($head -notmatch '(?m)^name:\s*\S+' -or $head -notmatch '(?m)^description:\s*\S+') { $badFront += "$($d.Name):frontmatter" }
  }
  Record 'skills: every SKILL.md carries name + description frontmatter' ($badFront.Count -eq 0) ($badFront -join ',')
  Record 'skills: at least twenty skills are bound' ($folders.Count -ge 20) "count=$($folders.Count)"
}

# ------------------------------------------------------------- live layer

if (-not $SkipLive) {
  # The story: the posture run records ITSELF with exactly one
  # audit line. Other crew activity may add unrelated lines during
  # the window (this ship is busy), so count posture_check lines,
  # not total lines.
  function Count-PostureAuditLines {
    if (-not (Test-Path $auditLog)) { return 0 }
    $n = 0
    foreach ($line in @(Get-Content $auditLog)) {
      try { if (($line | ConvertFrom-Json).action -eq 'posture_check') { $n++ } } catch {}
    }
    return $n
  }
  $auditBefore = Count-PostureAuditLines
  $out = & powershell -NoProfile -ExecutionPolicy Bypass -File $postureFile -Root $Root 2>$null
  $live = $null
  try { $live = ($out | Out-String) | ConvertFrom-Json } catch {}
  Record 'live: posture run returns a parseable receipt' ($null -ne $live)
  if ($live) {
    Record 'live: receipt carries all ten checks' (@($live.checks).Count -eq 10) "count=$(@($live.checks).Count)"
    $ids = @($live.checks | ForEach-Object { $_.id })
    $want = @('os_updates', 'firewall', 'disk_encryption', 'endpoint_protection', 'local_accounts', 'listening_ports', 'vault_integrity', 'audit_purity', 'auth_failures', 'vault_backup')
    Record 'live: check ids match the story' (@($want | Where-Object { $ids -notcontains $_ }).Count -eq 0) ($ids -join ',')
    $badStatus = @($live.checks | Where-Object { @('pass', 'warn', 'fail', 'unknown') -notcontains $_.status })
    Record 'live: every status is in the allowed set' ($badStatus.Count -eq 0)
    Record 'live: overall verdict present' (@('pass', 'warn', 'fail') -contains $live.overall) $live.overall

    # Purity against the real vault: values in memory only.
    . $commonFile
    $map = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
    if ($null -ne $map) {
      $vals = @($map.Values | ForEach-Object { [string]$_ })
      $leaks = Test-PostureTextPurity -Text ($out | Out-String) -Values $vals
      Record 'live: the posture receipt contains no vault value' ($leaks -eq 0) "leaks=$leaks"
    } else {
      Record 'live: the posture receipt contains no vault value' $false 'vault unreadable in the test'
    }
  }
  $auditAfter = Count-PostureAuditLines
  Record 'live: the run appended exactly one posture_check audit line' (($auditAfter - $auditBefore) -eq 1) "delta=$($auditAfter - $auditBefore)"
}

Write-Output "RESULT pass=$script:Pass fail=$script:Fail"
if ($script:Failures.Count -gt 0) { Write-Output ("FAILURES: " + ($script:Failures -join '; ')) }
if ($script:Fail -gt 0) { exit 1 }
