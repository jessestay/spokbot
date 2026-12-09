# worf-import-export.ps1 - Worf imports a password export the OWNER
# personally produced (US-DS-19). Worf never extracts credentials from
# Brave, iCloud, or any other vault: the owner runs the vault's own
# built-in export himself (Brave: Settings -> Passwords -> Export, gated
# by his in-person Windows authentication) and hands Worf the file.
#
# Behavior (stories/data-steward-stories-2026-12-08.md, US-DS-19):
#   * Formats auto-detected from the header row: Brave/Chromium CSV
#     (name,url,username,password,note) and Apple Passwords CSV
#     (Title,URL,Username,Password,Notes,OTPAuth). Unknown formats are
#     rejected with a clear error; nothing is imported; the file stays.
#   * Values are stored ONLY through the vault's own write path
#     (agent-vault/bin/set-secret.ps1) and registered ONLY through Worf's
#     own intake (worf-init-registry.ps1 -Force, service restart,
#     presence_check proof) - the Register-WorfWyze pattern.
#   * NEVER overwrite: a derived key that already exists in the vault is
#     skipped and counted, its value untouched.
#   * Key naming follows the registry convention (WYZE_PASSWORD,
#     WORDPRESS_ADMIN_PASSWORD): <SITELABEL>_PASSWORD, with
#     _<USERTOKEN> appended for later distinct usernames of one site.
#   * One-time codes (US-DS-22): an Apple row's OTPAuth value is parsed
#     and normalized (secret, digits, period, algorithm) and stored as
#     a canonical otpauth:// URI under <SITELABEL>_TOTP (same username
#     suffix rule), registered under the 'totp' class. A TOTP-only row
#     is a valid entry; an unparseable OTPAuth is counted in
#     totp_malformed while a valid password on the same row still
#     imports. Seeds are values: never printed, never overwritten.
#   * No password value is ever printed - not in output, logs, or errors.
#     Reports carry counts and site names only.
#   * The source CSV is securely destroyed (random overwrite, then
#     delete) ONLY after a fully successful import. Any failure leaves
#     the file in place and reports the partial counts plainly.
#   * Every run appends one metadata-only audit line (no values, no
#     usernames) to Worf's audit log.
#
# Usage:
#   powershell -File worf-import-export.ps1 -Path <export.csv> [-DryRun]
#   . .\worf-import-export.ps1 -LibraryOnly   (functions only, for tests)

param(
  [string]$Path,
  [switch]$DryRun,
  [string]$Root         = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$VaultPath    = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile   = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [string]$SetSecretPath = (Join-Path $env:USERPROFILE 'agent-vault\bin\set-secret.ps1'),
  [switch]$LibraryOnly
)

# ------------------------------------------------------------ pure helpers

function Get-WorfImportFormat {
  # Auto-detect the export format from the header field names.
  # Returns 'brave', 'apple', or $null for an unknown format.
  param([Parameter(Mandatory = $true)][string[]]$Header)
  $h = @($Header | ForEach-Object { $_.Trim().ToLower() })
  if (($h -contains 'name') -and ($h -contains 'url') -and ($h -contains 'username') -and ($h -contains 'password')) { return 'brave' }
  if (($h -contains 'title') -and ($h -contains 'url') -and ($h -contains 'username') -and ($h -contains 'password')) { return 'apple' }
  return $null
}

function Get-WorfSiteLabel {
  # The registry's site token for a URL: the registrable name of the host
  # (www.github.com -> GITHUB, sub.example.co.uk -> EXAMPLE), uppercased,
  # non-alphanumerics stripped.
  param([Parameter(Mandatory = $true)][string]$Url)
  $hostName = $null
  try { $hostName = ([uri]$Url).Host } catch { $hostName = $null }
  if (-not $hostName) {
    $hostName = ($Url -replace '^[a-z]+://', '') -replace '/.*$', ''
  }
  $hostName = $hostName.ToLower() -replace '^www\.', ''
  $parts = @($hostName.Split('.') | Where-Object { $_ -ne '' })
  if ($parts.Count -eq 0) { return 'SITE' }
  $label = $parts[0]
  if ($parts.Count -ge 3 -and $parts[$parts.Count - 2] -in @('co','com','net','org','ac','gov') -and $parts[$parts.Count - 1].Length -le 3) {
    $label = $parts[$parts.Count - 3]
  } elseif ($parts.Count -ge 2) {
    $label = $parts[$parts.Count - 2]
  }
  $label = ($label.ToUpper() -replace '[^A-Z0-9]', '')
  if ($label -eq '') { $label = 'SITE' }
  return $label
}

function Get-WorfUserToken {
  # Username token for suffixed keys: local part before '@', uppercased,
  # non-alphanumerics stripped (same folding as the site label).
  param([Parameter(Mandatory = $true)][string]$Username)
  $local = $Username
  $at = $local.IndexOf('@')
  if ($at -gt 0) { $local = $local.Substring(0, $at) }
  return ($local.ToUpper() -replace '[^A-Z0-9]', '')
}

function Get-WorfImportKey {
  param(
    [Parameter(Mandatory = $true)][string]$SiteLabel,
    [string]$UserToken = ''
  )
  if ($UserToken) { return ("{0}_PASSWORD_{1}" -f $SiteLabel, $UserToken) }
  return ("{0}_PASSWORD" -f $SiteLabel)
}

function Get-WorfImportTotpKey {
  # The TOTP twin of Get-WorfImportKey (US-DS-22): same site label, same
  # username suffix rule, _TOTP in place of _PASSWORD.
  param(
    [Parameter(Mandatory = $true)][string]$SiteLabel,
    [string]$UserToken = ''
  )
  if ($UserToken) { return ("{0}_TOTP_{1}" -f $SiteLabel, $UserToken) }
  return ("{0}_TOTP" -f $SiteLabel)
}

function Get-WorfImportRows {
  # Parse an export file with a real CSV parser and normalize every data
  # row to @{ Site; Url; Username; Password; Format }. Throws on an
  # unknown format. Malformed rows are returned as-is (empty fields);
  # classification is the caller's job.
  param([Parameter(Mandatory = $true)][string]$Path)
  $raw = @(Import-Csv -Path $Path)
  if ($raw.Count -eq 0) { return @() }
  $header = @($raw[0].PSObject.Properties.Name)
  $format = Get-WorfImportFormat -Header $header
  if ($null -eq $format) { throw 'unknown_format' }
  $rows = @()
  foreach ($r in $raw) {
    if ($format -eq 'brave') {
      $rows += @{ Site = [string]$r.name; Url = [string]$r.url; Username = [string]$r.username; Password = [string]$r.password; OtpAuth = ''; Format = $format }
    } else {
      $rows += @{ Site = [string]$r.Title; Url = [string]$r.URL; Username = [string]$r.Username; Password = [string]$r.Password; OtpAuth = [string]$r.OTPAuth; Format = $format }
    }
  }
  return $rows
}

# The OTPAuth parser and the canonical-URI builder live in worf-common.ps1
# (the steward service uses the same code to generate codes). Load it
# beside this script so the library surface is complete for tests; the
# main body below loads the installed copy again, harmlessly.
$worfCommonSibling = Join-Path $PSScriptRoot 'worf-common.ps1'
if (Test-Path $worfCommonSibling) { . $worfCommonSibling }

if ($LibraryOnly) { return }

# ------------------------------------------------------------------- main

$ErrorActionPreference = 'Stop'

if (-not $Path) { Write-Output (@{ receipt = 'blocked'; reason = 'path_required' } | ConvertTo-Json -Compress); exit 2 }
if (-not (Test-Path $Path)) { Write-Output (@{ receipt = 'blocked'; reason = 'file_not_found' } | ConvertTo-Json -Compress); exit 2 }

$binDir  = Join-Path $Root 'bin'
. (Join-Path $binDir 'worf-common.ps1')
$paths   = Get-WorfPaths -Root $Root
$initFile = Join-Path $binDir 'worf-init-registry.ps1'
$callFile = Join-Path $binDir 'worf-call.ps1'

function Write-ImportAudit([hashtable]$Fields) {
  try {
    $entry = @{ action = 'import_export'; requester = 'owner' }
    foreach ($k in $Fields.Keys) { $entry[$k] = $Fields[$k] }
    Write-WorfAudit -AuditLog $paths.AuditLog -Entry $entry
  } catch { }
}

function Remove-SecureFile([string]$FilePath) {
  $len = (Get-Item $FilePath).Length
  if ($len -gt 0) {
    $bytes = New-Object byte[] $len
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    [System.IO.File]::WriteAllBytes($FilePath, $bytes)
  }
  Remove-Item $FilePath -Force
}

# ---- parse + classify
try {
  $rows = @(Get-WorfImportRows -Path $Path)
} catch {
  Write-Output 'error: unknown export format (header matches neither Brave/Chromium nor Apple Passwords); nothing imported, file left in place'
  Write-ImportAudit @{ format = 'unknown'; imported = 0; skipped = 0; malformed = 0; duplicates = 0; totp_imported = 0; totp_skipped = 0; totp_malformed = 0; verified = 0; file_destroyed = $false; result = 'blocked'; reason = 'unknown_format' }
  Write-Output (@{ receipt = 'blocked'; reason = 'unknown_format'; format = 'unknown'; imported = 0; skipped = 0; malformed = 0; duplicates = 0; totp_imported = 0; totp_skipped = 0; totp_malformed = 0; verified = 0; file_destroyed = $false } | ConvertTo-Json -Compress)
  exit 2
}
$format = if ($rows.Count -gt 0) { $rows[0].Format } else { 'brave' }

# ---- classify each row into a password part and a TOTP part
# (US-DS-22). A row is malformed when it yields neither a valid password
# entry nor a valid TOTP entry; an unparseable OTPAuth is counted in
# totp_malformed instead (its password part, if valid, still imports).
$malformed = 0
$totpMalformed = 0
$pwRows = @()
$totpRows = @()
foreach ($r in $rows) {
  $otp = $null
  $otpState = 'none'
  if (-not [string]::IsNullOrWhiteSpace($r.OtpAuth)) {
    $otp = ConvertFrom-WorfOtpAuth -Value $r.OtpAuth
    if ($null -eq $otp) { $otpState = 'invalid'; $totpMalformed++ } else { $otpState = 'ok' }
  }
  $pwValid = -not ([string]::IsNullOrWhiteSpace($r.Url) -or [string]::IsNullOrWhiteSpace($r.Username) -or [string]::IsNullOrWhiteSpace($r.Password))
  $totpValid = (-not [string]::IsNullOrWhiteSpace($r.Url)) -and $otpState -eq 'ok'
  if ($pwValid) { $pwRows += $r }
  if ($totpValid) { $totpRows += @{ Row = $r; Otp = $otp } }
  if ((-not $pwValid) -and (-not $totpValid) -and $otpState -ne 'invalid') { $malformed++ }
  $r.OtpAuth = $null
}

# ---- derive keys deterministically: first distinct username of a site
# takes the plain key; later distinct usernames take the suffixed key;
# a repeated (site, username) is an in-file duplicate.
$entries = @()
$seenPair = @{}
$siteUsers = @{}
$duplicates = 0
foreach ($r in $pwRows) {
  $label = Get-WorfSiteLabel -Url $r.Url
  $pairId = "{0}|{1}" -f $label, $r.Username.ToLower()
  if ($seenPair.ContainsKey($pairId)) { $duplicates++; continue }
  $seenPair[$pairId] = $true
  if (-not $siteUsers.ContainsKey($label)) {
    $siteUsers[$label] = @($r.Username)
    $key = Get-WorfImportKey -SiteLabel $label
  } else {
    $siteUsers[$label] += $r.Username
    $key = Get-WorfImportKey -SiteLabel $label -UserToken (Get-WorfUserToken -Username $r.Username)
  }
  $entries += @{ Key = $key; Kind = 'password'; Site = $r.Site; Url = $r.Url; Username = $r.Username; Value = $r.Password }
}

# ---- the same derivation for TOTP entries (US-DS-22): the stored value
# is the canonical otpauth:// URI built from the normalized parameters.
$totpEntries = @()
$seenTotpPair = @{}
$siteTotpUsers = @{}
$totpDuplicates = 0
foreach ($t in $totpRows) {
  $r = $t.Row
  $label = Get-WorfSiteLabel -Url $r.Url
  $pairId = "{0}|{1}" -f $label, $r.Username.ToLower()
  if ($seenTotpPair.ContainsKey($pairId)) { $totpDuplicates++; continue }
  $seenTotpPair[$pairId] = $true
  if (-not $siteTotpUsers.ContainsKey($label)) {
    $siteTotpUsers[$label] = @($r.Username)
    $key = Get-WorfImportTotpKey -SiteLabel $label
  } else {
    $siteTotpUsers[$label] += $r.Username
    $key = Get-WorfImportTotpKey -SiteLabel $label -UserToken (Get-WorfUserToken -Username $r.Username)
  }
  $value = ConvertTo-WorfOtpAuth -Secret $t.Otp.Secret -Digits $t.Otp.Digits -Period $t.Otp.Period -Algorithm $t.Otp.Algorithm -Label $label
  $totpEntries += @{ Key = $key; Kind = 'totp'; Site = $r.Site; Url = $r.Url; Username = $r.Username; Value = $value }
}
$allEntries = @($entries) + @($totpEntries)

$dupTotal = $duplicates + $totpDuplicates

# ---- current vault key names (names only; values stay in the vault)
$vault = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
if ($null -eq $vault) {
  Write-Output 'error: vault unreadable; nothing imported, file left in place'
  Write-ImportAudit @{ format = $format; imported = 0; skipped = 0; malformed = $malformed; duplicates = $dupTotal; totp_imported = 0; totp_skipped = 0; totp_malformed = $totpMalformed; verified = 0; file_destroyed = $false; result = 'blocked'; reason = 'vault_unavailable' }
  Write-Output (@{ receipt = 'blocked'; reason = 'vault_unavailable'; format = $format; imported = 0; skipped = 0; malformed = $malformed; duplicates = $dupTotal; totp_imported = 0; totp_skipped = 0; totp_malformed = $totpMalformed; verified = 0; file_destroyed = $false } | ConvertTo-Json -Compress)
  exit 3
}
$existing = @{}
foreach ($n in $vault.Keys) { $existing[$n] = $true }
$vault = $null

$alreadyPresent = @($entries | Where-Object { $existing.ContainsKey($_.Key) }).Count
$totpAlreadyPresent = @($totpEntries | Where-Object { $existing.ContainsKey($_.Key) }).Count

if ($DryRun) {
  $sites = @($allEntries | ForEach-Object { if ($_.Site) { $_.Site } else { $_.Url } } | Sort-Object -Unique)
  Write-Output ("format: {0}" -f $format)
  Write-Output ("entries: {0} total, {1} unique, {2} duplicates, {3} malformed, {4} already in vault, {5} importable" -f $rows.Count, $entries.Count, $dupTotal, $malformed, $alreadyPresent, ($entries.Count - $alreadyPresent))
  Write-Output ("totp entries: {0} unique, {1} malformed, {2} already in vault, {3} importable" -f $totpEntries.Count, $totpMalformed, $totpAlreadyPresent, ($totpEntries.Count - $totpAlreadyPresent))
  foreach ($s in $sites) { Write-Output ("site: {0}" -f $s) }
  Write-Output 'dry run: nothing written, file left in place'
  Write-Output (@{ receipt = 'done'; dry_run = $true; format = $format; total_rows = $rows.Count; unique_entries = $entries.Count; duplicates = $dupTotal; malformed = $malformed; already_present = $alreadyPresent; importable = ($entries.Count - $alreadyPresent); totp_unique = $totpEntries.Count; totp_malformed = $totpMalformed; totp_already_present = $totpAlreadyPresent; totp_importable = ($totpEntries.Count - $totpAlreadyPresent); file_destroyed = $false } | ConvertTo-Json -Compress)
  exit 0
}

# ---- store new values through the vault's own write path
$imported = 0
$totpImported = 0
$skipped = $duplicates
$totpSkipped = $totpDuplicates
$newKeys = @()
$failed = $null
foreach ($e in $allEntries) {
  if ($existing.ContainsKey($e.Key)) {
    if ($e.Kind -eq 'totp') { $totpSkipped++ } else { $skipped++ }
    continue
  }
  try {
    & $SetSecretPath -Name $e.Key -Value $e.Value | Out-Null
    $existing[$e.Key] = $true
    $newKeys += $e.Key
    if ($e.Kind -eq 'totp') { $totpImported++ } else { $imported++ }
  } catch {
    $failed = "store_failed:$($e.Key)"
    break
  }
  $e.Value = $null
}

if ($failed) {
  Write-Output ("error: import stopped ({0}); {1} imported before the failure and kept; file left in place" -f $failed, ($imported + $totpImported))
  Write-ImportAudit @{ format = $format; imported = $imported; skipped = $skipped; malformed = $malformed; duplicates = $dupTotal; totp_imported = $totpImported; totp_skipped = $totpSkipped; totp_malformed = $totpMalformed; verified = 0; file_destroyed = $false; result = 'blocked'; reason = $failed }
  Write-Output (@{ receipt = 'blocked'; reason = $failed; format = $format; imported = $imported; skipped = $skipped; malformed = $malformed; duplicates = $dupTotal; totp_imported = $totpImported; totp_skipped = $totpSkipped; totp_malformed = $totpMalformed; verified = 0; file_destroyed = $false } | ConvertTo-Json -Compress)
  exit 3
}

# ---- register: rebuild registry once, restart the steward once
$initOut = powershell -NoProfile -ExecutionPolicy Bypass -File $initFile -Force 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-Output ("error: registry rebuild failed; {0} values are stored in the vault but not yet registered; file left in place" -f ($imported + $totpImported))
  Write-ImportAudit @{ format = $format; imported = $imported; skipped = $skipped; malformed = $malformed; duplicates = $dupTotal; totp_imported = $totpImported; totp_skipped = $totpSkipped; totp_malformed = $totpMalformed; verified = 0; file_destroyed = $false; result = 'blocked'; reason = 'registry_rebuild_failed' }
  Write-Output (@{ receipt = 'blocked'; reason = 'registry_rebuild_failed'; format = $format; imported = $imported; skipped = $skipped; malformed = $malformed; duplicates = $dupTotal; totp_imported = $totpImported; totp_skipped = $totpSkipped; totp_malformed = $totpMalformed; verified = 0; file_destroyed = $false } | ConvertTo-Json -Compress)
  exit 3
}
Stop-ScheduledTask -TaskName 'Worf-DataSteward' -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
Start-ScheduledTask -TaskName 'Worf-DataSteward' -ErrorAction SilentlyContinue

# ---- prove every newly added key with a presence_check
$verified = 0
$verifyFailed = $null
foreach ($k in $newKeys) {
  $proof = $null
  for ($i = 0; $i -lt 8; $i++) {
    Start-Sleep -Seconds 2
    $proof = powershell -NoProfile -ExecutionPolicy Bypass -File $callFile -Action presence_check -Key $k 2>$null
    if ($proof -match '"present":true') { break }
    $proof = $null
  }
  if ($proof) { $verified++ } else { $verifyFailed = $k; break }
}

if ($verifyFailed) {
  Write-Output ("error: presence_check did not confirm {0}; imported values stay in the vault; file left in place" -f $verifyFailed)
  Write-ImportAudit @{ format = $format; imported = $imported; skipped = $skipped; malformed = $malformed; duplicates = $dupTotal; totp_imported = $totpImported; totp_skipped = $totpSkipped; totp_malformed = $totpMalformed; verified = $verified; file_destroyed = $false; result = 'blocked'; reason = 'presence_check_failed' }
  Write-Output (@{ receipt = 'blocked'; reason = 'presence_check_failed'; format = $format; imported = $imported; skipped = $skipped; malformed = $malformed; duplicates = $dupTotal; totp_imported = $totpImported; totp_skipped = $totpSkipped; totp_malformed = $totpMalformed; verified = $verified; file_destroyed = $false } | ConvertTo-Json -Compress)
  exit 3
}

# ---- full success: destroy the plaintext export
Remove-SecureFile $Path

Write-Output ("format: {0}" -f $format)
Write-Output ("imported: {0}, skipped: {1} (existing values never overwritten), malformed rows skipped: {2}" -f $imported, $skipped, $malformed)
Write-Output ("totp imported: {0}, totp skipped: {1}, totp malformed: {2}" -f $totpImported, $totpSkipped, $totpMalformed)
Write-Output ("verified: {0}/{1} new keys confirmed by presence_check" -f $verified, $newKeys.Count)
Write-Output 'source file: destroyed'
Write-ImportAudit @{ format = $format; imported = $imported; skipped = $skipped; malformed = $malformed; duplicates = $dupTotal; totp_imported = $totpImported; totp_skipped = $totpSkipped; totp_malformed = $totpMalformed; verified = $verified; file_destroyed = $true; result = 'done'; reason = 'ok' }
Write-Output (@{ receipt = 'done'; format = $format; imported = $imported; skipped = $skipped; malformed = $malformed; duplicates = $dupTotal; totp_imported = $totpImported; totp_skipped = $totpSkipped; totp_malformed = $totpMalformed; verified = $verified; file_destroyed = $true } | ConvertTo-Json -Compress)
exit 0
