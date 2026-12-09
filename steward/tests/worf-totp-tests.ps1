# worf-totp-tests.ps1 - BDD/TDD suite for US-DS-22: one-time codes
# (TOTP) from an official export. Written from the acceptance criteria in
# stories/data-steward-stories-2026-12-08.md and the scenarios in
# us-ds-22-totp.feature BEFORE the implementation existed.
#
# Two layers, same split as worf-import-tests.ps1:
#   * Unit layer - synthetic fixtures only. The TOTP math is proven
#     against the published RFC 6238 reference vectors at FIXED injected
#     timestamps, never against the wall clock. The reference seed is the
#     RFC's own published test seed (ASCII "12345678901234567890"), not a
#     real credential.
#   * Live layer - imports a fake Apple-format export (.test sites)
#     through the real installed steward, generates codes through the
#     real worf-call action, then removes every test key it created and
#     rebuilds the registry, leaving the machine exactly as it found it.
#
# No seed and no generated code is ever printed: comparisons happen in
# memory and Record details carry lengths, counts, and booleans only.
#
# Usage:  powershell -File worf-totp-tests.ps1 [-Root <install dir>] [-SkipLive]
# Exit code: number of failed tests (0 = all green).

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$VaultPath  = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [switch]$SkipLive
)

$ErrorActionPreference = 'Continue'
$script:pass = 0
$script:fail = 0

function Record([string]$Name, [bool]$Ok, [string]$Detail = '') {
  if ($Ok) { $script:pass++ } else { $script:fail++ }
  $tag = if ($Ok) { 'PASS' } else { 'FAIL' }
  Write-Output ("{0}: {1} {2}" -f $tag, $Name, $Detail)
}

$binDir       = Join-Path $Root 'bin'
$commonFile   = Join-Path $binDir 'worf-common.ps1'
$importFile   = Join-Path $binDir 'worf-import-export.ps1'
$callFile     = Join-Path $binDir 'worf-call.ps1'
$initFile     = Join-Path $binDir 'worf-init-registry.ps1'
$registryFile = Join-Path $Root 'state\data-classes.json'
$auditFile    = Join-Path $Root 'logs\audit.jsonl'
$getSecret    = Join-Path (Split-Path $VaultPath) 'bin\get-secret.ps1'

# RFC 6238 Appendix B reference seeds (published test values, not real
# credentials): SHA1 seed is ASCII "12345678901234567890"; SHA256 seed is
# the 32-byte extension of the same string.
$script:seedSha1   = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
$script:seedSha256 = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZA===='

# ---------------------------------------------------------------- unit layer
if (-not ((Test-Path $commonFile) -and (Test-Path $importFile))) {
  Record 'US-DS-22 unit prerequisites' $false 'installed steward files missing'
} else {
  . $commonFile
  . $importFile -LibraryOnly

  # ---- RFC 6238 vectors, fixed injected times (SHA1, 8 digits)
  $r = Get-WorfTotpCode -Secret $script:seedSha1 -Digits 8 -Period 30 -Algorithm 'SHA1' -UnixTime 59
  Record 'US-DS-22 RFC vector T=59 8-digit' ($null -ne $r -and $r.code -eq '94287082') "remaining=$($r.seconds_remaining)"
  Record 'US-DS-22 RFC vector T=59 seconds remaining' ($null -ne $r -and $r.seconds_remaining -eq 1) "remaining=$($r.seconds_remaining)"

  $r = Get-WorfTotpCode -Secret $script:seedSha1 -Digits 6 -Period 30 -Algorithm 'SHA1' -UnixTime 59
  Record 'US-DS-22 RFC vector T=59 6-digit' ($null -ne $r -and $r.code -eq '287082') ''

  $r = Get-WorfTotpCode -Secret $script:seedSha1 -Digits 8 -Period 30 -Algorithm 'SHA1' -UnixTime 1111111109
  Record 'US-DS-22 RFC vector T=1111111109' ($null -ne $r -and $r.code -eq '07081804') ''

  $r = Get-WorfTotpCode -Secret $script:seedSha1 -Digits 8 -Period 30 -Algorithm 'SHA1' -UnixTime 1234567890
  Record 'US-DS-22 RFC vector T=1234567890' ($null -ne $r -and $r.code -eq '89005924') ''

  $r = Get-WorfTotpCode -Secret $script:seedSha1 -Digits 8 -Period 30 -Algorithm 'SHA1' -UnixTime 2000000000
  Record 'US-DS-22 RFC vector T=2000000000' ($null -ne $r -and $r.code -eq '69279037') ''

  # ---- RFC 6238 vector, SHA256
  $r = Get-WorfTotpCode -Secret $script:seedSha256 -Digits 8 -Period 30 -Algorithm 'SHA256' -UnixTime 59
  Record 'US-DS-22 RFC vector SHA256 T=59' ($null -ne $r -and $r.code -eq '46119246') ''

  # ---- otpauth parsing
  $p = ConvertFrom-WorfOtpAuth -Value ("otpauth://totp/RFC:jesse.test?secret={0}&digits=8&period=60&algorithm=SHA256" -f $script:seedSha1)
  Record 'US-DS-22 URI parse extracts parameters' ($null -ne $p -and $p.Digits -eq 8 -and $p.Period -eq 60 -and $p.Algorithm -eq 'SHA256') "digits=$($p.Digits) period=$($p.Period) algo=$($p.Algorithm)"
  Record 'US-DS-22 URI parse extracts the secret' ($null -ne $p -and $p.Secret -eq $script:seedSha1) "secret_match=$($null -ne $p -and $p.Secret -eq $script:seedSha1)"
  $p = $null

  $p = ConvertFrom-WorfOtpAuth -Value $script:seedSha1
  Record 'US-DS-22 raw base32 accepted with defaults' ($null -ne $p -and $p.Digits -eq 6 -and $p.Period -eq 30 -and $p.Algorithm -eq 'SHA1' -and $p.Secret -eq $script:seedSha1) "digits=$($p.Digits) period=$($p.Period) algo=$($p.Algorithm)"
  $p = $null

  $p = ConvertFrom-WorfOtpAuth -Value 'gezd gnbv gy3t qojq gezd gnbv gy3t qojq'
  Record 'US-DS-22 lowercase spaced base32 normalized' ($null -ne $p -and $p.Secret -eq $script:seedSha1) "normalized=$($null -ne $p -and $p.Secret -eq $script:seedSha1)"
  $p = $null

  $p = ConvertFrom-WorfOtpAuth -Value 'not-a-uri!!!'
  Record 'US-DS-22 garbage OTPAuth rejected' ($null -eq $p) ''
  $p = ConvertFrom-WorfOtpAuth -Value 'otpauth://totp/X?digits=8'
  Record 'US-DS-22 URI without a secret rejected' ($null -eq $p) ''
  $p = ConvertFrom-WorfOtpAuth -Value 'otpauth://totp/X?secret=NOT!BASE32'
  Record 'US-DS-22 URI with a non-base32 secret rejected' ($null -eq $p) ''

  # ---- canonical rebuild round-trips
  $u = ConvertTo-WorfOtpAuth -Secret $script:seedSha1 -Digits 8 -Period 30 -Algorithm 'SHA1' -Label 'RFCTEST'
  $p = ConvertFrom-WorfOtpAuth -Value $u
  Record 'US-DS-22 canonical URI round-trips' ($null -ne $p -and $p.Secret -eq $script:seedSha1 -and $p.Digits -eq 8 -and $p.Period -eq 30 -and $p.Algorithm -eq 'SHA1') ''
  $p = $null; $u = $null

  # ---- TOTP key derivation follows the login convention
  $k = Get-WorfImportTotpKey -SiteLabel 'EXAMPLEONE' -UserToken ''
  Record 'US-DS-22 plain TOTP key derivation' ($k -eq 'EXAMPLEONE_TOTP') "key=$k"
  $k = Get-WorfImportTotpKey -SiteLabel 'EXAMPLEONE' -UserToken 'DAVETEST'
  Record 'US-DS-22 suffixed TOTP key derivation' ($k -eq 'EXAMPLEONE_TOTP_DAVETEST') "key=$k"

  # ---- Apple rows carry their OTPAuth through the parser
  $tmpCsv = Join-Path $env:TEMP ("worf-totp-unit-" + [guid]::NewGuid().ToString() + ".csv")
  try {
    @(
      [pscustomobject]@{ Title='RFC Test'; URL='https://rfc-test.test/'; Username='jesse.test'; Password=''; Notes=''; OTPAuth=$script:seedSha1 }
    ) | Export-Csv -Path $tmpCsv -NoTypeInformation -Encoding UTF8
    $rows = @(Get-WorfImportRows -Path $tmpCsv)
    Record 'US-DS-22 apple row carries OTPAuth' ($rows.Count -eq 1 -and $rows[0].OtpAuth -eq $script:seedSha1) "rows=$($rows.Count) carried=$($rows.Count -eq 1 -and $rows[0].OtpAuth -eq $script:seedSha1)"
    Record 'US-DS-22 apple row reports apple format' ($rows[0].Format -eq 'apple') "format=$($rows[0].Format)"
  } finally {
    if (Test-Path $tmpCsv) { Remove-Item $tmpCsv -Force }
  }
}

# ---------------------------------------------------------------- live layer
if (-not $SkipLive) {
  if (-not ((Test-Path $commonFile) -and (Test-Path $importFile) -and (Test-Path $callFile))) {
    Record 'US-DS-22 live layer prerequisites' $false 'installed steward files missing'
  } else {
    . $commonFile
    $paths = Get-WorfPaths -Root $Root

    $testKeys = @('RFCTEST_TOTP','RFCTEST_TOTP_OTHERTEST','COMBOTEST_TOTP','COMBOTEST_PASSWORD')

    function Get-VaultKeyNames {
      $m = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
      if ($null -eq $m) { return $null }
      $names = @($m.Keys)
      $m = $null
      return $names
    }

    function Remove-TestKeys {
      $age = Get-AgeExe
      $recipient = (Get-Content (Join-Path (Split-Path $VaultPath) '.recipient') -Raw).Trim()
      $lines = (& $age --decrypt -i $AgeKeyFile $VaultPath) -split "`n" | ForEach-Object { $_.TrimEnd("`r") }
      $kept = @()
      foreach ($l in $lines) {
        if ($l.Trim() -eq '') { continue }
        $i = $l.IndexOf('=')
        if ($i -gt 0 -and ($testKeys -contains $l.Substring(0, $i))) { continue }
        $kept += $l
      }
      $tmp = Join-Path $env:TEMP ("vault_" + [guid]::NewGuid().ToString() + ".tmp")
      try {
        Set-Content -Path $tmp -Value ($kept -join "`n") -NoNewline -Encoding ascii
        & $age --encrypt -r $recipient -o $VaultPath $tmp | Out-Null
      } finally {
        if (Test-Path $tmp) { Set-Content -Path $tmp -Value ('0' * 4096) -NoNewline -Encoding ascii; Remove-Item $tmp -Force }
      }
    }

    function Restart-Steward {
      Stop-ScheduledTask -TaskName 'Worf-DataSteward' -ErrorAction SilentlyContinue
      Start-Sleep -Seconds 2
      Start-ScheduledTask -TaskName 'Worf-DataSteward' -ErrorAction SilentlyContinue
      for ($i = 0; $i -lt 10; $i++) {
        Start-Sleep -Seconds 2
        $r = powershell -NoProfile -ExecutionPolicy Bypass -File $callFile -Action presence_check -Key 'VAULT_SELFTEST' 2>$null
        if ($r -match '"present"') { return $true }
      }
      return $false
    }

    function Test-Present([string]$Key) {
      $r = powershell -NoProfile -ExecutionPolicy Bypass -File $callFile -Action presence_check -Key $Key 2>$null
      return ($r -match '"present":true')
    }

    function Invoke-Import([string]$CsvPath, [switch]$DryRun) {
      $args = @('-NoProfile','-ExecutionPolicy','Bypass','-File', $importFile, '-Path', $CsvPath, '-Root', $Root)
      if ($DryRun) { $args += '-DryRun' }
      $out = powershell @args 2>&1
      $jsonLine = $out | Where-Object { $_ -match '"receipt"\s*:' } | Select-Object -Last 1
      if (-not $jsonLine) { return $null }
      try { return ($jsonLine | ConvertFrom-Json) } catch { return $null }
    }

    function Invoke-TotpCode([string]$Key) {
      $out = powershell -NoProfile -ExecutionPolicy Bypass -File $callFile -Action totp_code -Key $Key 2>$null
      $jsonLine = $out | Where-Object { $_ -match '"receipt"\s*:' } | Select-Object -Last 1
      if (-not $jsonLine) { return $null }
      try { return ($jsonLine | ConvertFrom-Json) } catch { return $null }
    }

    $beforeNames = Get-VaultKeyNames
    Record 'US-DS-22 live vault readable' ($null -ne $beforeNames) ''
    $beforeCount = if ($beforeNames) { $beforeNames.Count } else { -1 }

    if ($beforeNames -and (@($testKeys | Where-Object { $beforeNames -contains $_ }).Count -gt 0)) {
      Remove-TestKeys
      powershell -NoProfile -ExecutionPolicy Bypass -File $initFile -Force | Out-Null
      Restart-Steward | Out-Null
      $beforeNames = Get-VaultKeyNames
      $beforeCount = $beforeNames.Count
    }

    # Fixture: a TOTP-only row (URI form, 8 digits), a second username for
    # the same site (raw base32), a password+OTPAuth row, and a row whose
    # OTPAuth is garbage. All .test sites, all fake.
    $uriForm = "otpauth://totp/RFC:jesse.test?secret={0}&digits=8&period=30&algorithm=SHA1" -f $script:seedSha1
    $fixture = @(
      [pscustomobject]@{ Title='RFC Test';   URL='https://rfc-test.test/';   Username='jesse.test'; Password='';                 Notes=''; OTPAuth=$uriForm }
      [pscustomobject]@{ Title='RFC Test';   URL='https://rfc-test.test/';   Username='other.test'; Password='';                 Notes=''; OTPAuth=$script:seedSha1 }
      [pscustomobject]@{ Title='Combo Test'; URL='https://combo-test.test/'; Username='jesse.test'; Password='TestPass-Combo!234'; Notes=''; OTPAuth=$script:seedSha1 }
      [pscustomobject]@{ Title='Broken OTP'; URL='https://broken-otp.test/'; Username='erin.test';  Password='';                 Notes=''; OTPAuth='not-a-uri!!!' }
    )
    $master = Join-Path $env:TEMP ("worf-totp-fixture-" + [guid]::NewGuid().ToString() + ".csv")
    $fixture | Export-Csv -Path $master -NoTypeInformation -Encoding UTF8

    try {
      # ---- dry run
      $copyA = "$master.a.csv"; Copy-Item $master $copyA
      $s = Invoke-Import $copyA -DryRun
      Record 'US-DS-22 dry-run summary returned' ($null -ne $s) ''
      if ($s) {
        Record 'US-DS-22 dry-run format apple' ($s.format -eq 'apple') "format=$($s.format)"
        Record 'US-DS-22 dry-run TOTP counts' ($s.totp_importable -eq 3 -and $s.totp_already_present -eq 0 -and $s.totp_malformed -eq 1) "importable=$($s.totp_importable) present=$($s.totp_already_present) totp_malformed=$($s.totp_malformed)"
        Record 'US-DS-22 dry-run password counts' ($s.importable -eq 1 -and $s.malformed -eq 0) "importable=$($s.importable) malformed=$($s.malformed)"
      }
      Record 'US-DS-22 dry-run leaves the file in place' (Test-Path $copyA) ''
      $namesAfterDry = Get-VaultKeyNames
      Record 'US-DS-22 dry-run writes nothing to the vault' ($namesAfterDry.Count -eq $beforeCount) "before=$beforeCount after=$($namesAfterDry.Count)"

      # ---- real import
      $s = Invoke-Import $copyA
      Record 'US-DS-22 import summary returned' ($null -ne $s) ''
      if ($s) {
        Record 'US-DS-22 import counts' ($s.imported -eq 1 -and $s.totp_imported -eq 3 -and $s.totp_malformed -eq 1 -and $s.malformed -eq 0 -and $s.verified -eq 4) "imported=$($s.imported) totp_imported=$($s.totp_imported) totp_malformed=$($s.totp_malformed) verified=$($s.verified)"
        Record 'US-DS-22 import reports file destroyed' ($s.file_destroyed -eq $true) "destroyed=$($s.file_destroyed)"
      }
      Record 'US-DS-22 source file destroyed after success' (-not (Test-Path $copyA)) ''

      foreach ($k in $testKeys) {
        Record "US-DS-22 presence_check $k" (Test-Present $k) ''
      }

      # ---- registry classes: seeds under totp, the password under logins
      $reg = Get-Content $registryFile -Raw | ConvertFrom-Json
      Record 'US-DS-22 TOTP key registered as totp' ($reg.RFCTEST_TOTP -eq 'totp') "class=$($reg.RFCTEST_TOTP)"
      Record 'US-DS-22 suffixed TOTP key registered as totp' ($reg.RFCTEST_TOTP_OTHERTEST -eq 'totp') "class=$($reg.RFCTEST_TOTP_OTHERTEST)"
      Record 'US-DS-22 combo TOTP key registered as totp' ($reg.COMBOTEST_TOTP -eq 'totp') "class=$($reg.COMBOTEST_TOTP)"
      Record 'US-DS-22 combo password key registered as logins' ($reg.COMBOTEST_PASSWORD -eq 'logins') "class=$($reg.COMBOTEST_PASSWORD)"

      # ---- stored value is the canonical URI (compared in memory only)
      $stored = & $getSecret 'RFCTEST_TOTP'
      $sp = if ($stored) { ConvertFrom-WorfOtpAuth -Value $stored } else { $null }
      Record 'US-DS-22 stored seed parses back with its parameters' ($null -ne $sp -and $sp.Secret -eq $script:seedSha1 -and $sp.Digits -eq 8 -and $sp.Period -eq 30 -and $sp.Algorithm -eq 'SHA1') "parsed=$($null -ne $sp)"
      $stored = $null; $sp = $null

      # ---- code generation through the real action
      $gen = Invoke-TotpCode 'RFCTEST_TOTP'
      Record 'US-DS-22 totp_code returns a code' ($null -ne $gen -and $gen.receipt -eq 'done' -and ([string]$gen.code -match '^\d{8}$')) "receipt=$($gen.receipt) len=$(([string]$gen.code).Length)"
      Record 'US-DS-22 totp_code reports its window' ($null -ne $gen -and $gen.seconds_remaining -ge 1 -and $gen.seconds_remaining -le 30) "remaining=$($gen.seconds_remaining)"
      if ($gen -and $gen.receipt -eq 'done') {
        # The server's code must be the code the stored seed produces for
        # the current counter (the adjacent counters cover a boundary).
        $stored = & $getSecret 'RFCTEST_TOTP'
        $sp = ConvertFrom-WorfOtpAuth -Value $stored
        $now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
        $match = $false
        foreach ($t in @(($now - 30), $now, ($now + 30))) {
          $exp = Get-WorfTotpCode -Secret $sp.Secret -Digits $sp.Digits -Period $sp.Period -Algorithm $sp.Algorithm -UnixTime $t
          if ($exp -and $exp.code -eq [string]$gen.code) { $match = $true }
        }
        Record 'US-DS-22 server code matches the stored seed' $match ''
        $script:genCode = [string]$gen.code
        $stored = $null; $sp = $null; $exp = $null
      }

      $gen6 = Invoke-TotpCode 'COMBOTEST_TOTP'
      Record 'US-DS-22 totp_code honors default 6 digits' ($null -ne $gen6 -and $gen6.receipt -eq 'done' -and ([string]$gen6.code -match '^\d{6}$')) "receipt=$($gen6.receipt) len=$(([string]$gen6.code).Length)"
      $gen6 = $null

      # ---- refusals
      $no = Invoke-TotpCode 'COMBOTEST_PASSWORD'
      Record 'US-DS-22 password key refused for totp_code' ($null -ne $no -and $no.receipt -eq 'blocked' -and $no.reason -eq 'not_a_totp_key') "receipt=$($no.receipt) reason=$($no.reason)"
      $no = Invoke-TotpCode 'UNREGISTERED_TEST_KEY'
      Record 'US-DS-22 unregistered key refused for totp_code' ($null -ne $no -and $no.receipt -eq 'blocked' -and $no.reason -eq 'unregistered_key') "receipt=$($no.receipt) reason=$($no.reason)"

      # ---- audit purity: generations recorded by key name, no values
      $auditRaw = Get-Content $auditFile -Raw
      Record 'US-DS-22 audit log contains no seed' (-not $auditRaw.Contains($script:seedSha1)) ''
      $genLines = @(Get-Content $auditFile -Tail 60 | Where-Object { $_ -match '"action":"totp_code"' -and $_ -match 'RFCTEST_TOTP' })
      Record 'US-DS-22 audit records the generation by key name' ($genLines.Count -ge 1) "lines=$($genLines.Count)"
      if ($genLines.Count -ge 1 -and $script:genCode) {
        Record 'US-DS-22 audit line contains no generated code' (-not ($genLines[0].Contains($script:genCode))) ''
      }

      # ---- audit line for the import carries the TOTP counts only
      $auditTail = Get-Content $auditFile -Tail 60 | Where-Object { $_ -match '"action":"import_export"' } | Select-Object -Last 1
      if ($auditTail) {
        $a = $auditTail | ConvertFrom-Json
        Record 'US-DS-22 import audit line carries TOTP counts' ($a.totp_imported -eq 3 -and $a.totp_malformed -eq 1) "totp_imported=$($a.totp_imported) totp_malformed=$($a.totp_malformed)"
      } else {
        Record 'US-DS-22 import audit line carries TOTP counts' $false 'no import audit line found'
      }

      # ---- re-import a fresh copy: TOTP entries skip, nothing overwrites
      $copyB = "$master.b.csv"; Copy-Item $master $copyB
      $s = Invoke-Import $copyB
      Record 'US-DS-22 re-import skips TOTP entries' ($null -ne $s -and $s.totp_imported -eq 0 -and $s.totp_skipped -eq 3 -and $s.imported -eq 0 -and $s.skipped -eq 1) "totp_imported=$($s.totp_imported) totp_skipped=$($s.totp_skipped) skipped=$($s.skipped)"
    } finally {
      Remove-TestKeys
      powershell -NoProfile -ExecutionPolicy Bypass -File $initFile -Force | Out-Null
      Restart-Steward | Out-Null
      $afterNames = Get-VaultKeyNames
      Record 'CLEANUP vault key count restored' ($afterNames.Count -eq $beforeCount) "before=$beforeCount after=$($afterNames.Count)"
      Record 'CLEANUP TOTP test key no longer present' (-not (Test-Present 'RFCTEST_TOTP')) ''
      foreach ($f in @($master, "$master.a.csv", "$master.b.csv")) {
        if (Test-Path $f) { Set-Content -Path $f -Value ('0' * 1024) -NoNewline -Encoding ascii; Remove-Item $f -Force }
      }
    }
  }
}

Write-Output ("SUITE-COMPLETE pass={0} fail={1}" -f $script:pass, $script:fail)
exit $script:fail
