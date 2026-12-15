# worf-import-tests.ps1 - BDD/TDD suite for Worf credential intake:
# US-DS-19 (import from an official password export) and US-DS-20
# (register a credential at the moment of use). Written from the
# acceptance criteria in stories/data-steward-stories-2026-12-08.md and
# the scenarios in us-ds-19-export-import.feature and
# us-ds-20-register-at-use.feature BEFORE the implementation existed.
#
# Two layers, same split as worf-tests.ps1:
#   * Unit layer - synthetic fixtures only; dot-sources the import
#     script's functions. Runs anywhere the script is present.
#   * Live layer - runs the real import against the installed steward
#     and the real vault using clearly-fake .test entries, then removes
#     every test key it created and rebuilds the registry, leaving the
#     machine exactly as it found it. Fake values are compared in memory
#     only and never printed.
#
# Usage:  powershell -File worf-import-tests.ps1 [-Root <install dir>] [-SkipLive]
# Exit code: number of failed tests (0 = all green).

param(
  [string]$Root          = (Join-Path $env:USERPROFILE 'data-steward'),
  [string]$VaultPath     = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile    = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [string]$CaptureScript = (Join-Path $env:USERPROFILE 'wyze-capture.ps1'),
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

$binDir      = Join-Path $Root 'bin'
$importFile  = Join-Path $binDir 'worf-import-export.ps1'
$commonFile  = Join-Path $binDir 'worf-common.ps1'
$callFile    = Join-Path $binDir 'worf-call.ps1'
$initFile    = Join-Path $binDir 'worf-init-registry.ps1'
$registryFile = Join-Path $Root 'state\data-classes.json'
$auditFile    = Join-Path $Root 'logs\audit.jsonl'

# ---------------------------------------------------------------- unit layer
if (-not (Test-Path $importFile)) {
  Record 'US-DS-19 import script exists' $false "missing: $importFile"
} else {
  . $importFile -LibraryOnly

  $fmt = Get-WorfImportFormat -Header @('name','url','username','password','note')
  Record 'US-DS-19 brave header detected' ($fmt -eq 'brave') "format=$fmt"

  $fmt = Get-WorfImportFormat -Header @('Title','URL','Username','Password','Notes','OTPAuth')
  Record 'US-DS-19 apple header detected' ($fmt -eq 'apple') "format=$fmt"

  $fmt = Get-WorfImportFormat -Header @('foo','bar','baz')
  Record 'US-DS-19 unknown header rejected' ($null -eq $fmt) "format=$fmt"

  $label = Get-WorfSiteLabel -Url 'https://www.github.com/login'
  Record 'US-DS-19 site label from host' ($label -eq 'GITHUB') "label=$label"

  $label = Get-WorfSiteLabel -Url 'https://sub.example.co.uk/signin'
  Record 'US-DS-19 site label strips subdomain' ($label -eq 'EXAMPLE') "label=$label"

  $label = Get-WorfSiteLabel -Url 'https://www.example-one.test/'
  Record 'US-DS-19 site label folds hyphens' ($label -eq 'EXAMPLEONE') "label=$label"

  $tok = Get-WorfUserToken -Username 'dave.test@example-one.test'
  Record 'US-DS-19 user token from local part' ($tok -eq 'DAVETEST') "token=$tok"

  $key = Get-WorfImportKey -SiteLabel 'EXAMPLEONE' -UserToken ''
  Record 'US-DS-19 plain key derivation' ($key -eq 'EXAMPLEONE_PASSWORD') "key=$key"

  $key = Get-WorfImportKey -SiteLabel 'EXAMPLEONE' -UserToken 'DAVETEST'
  Record 'US-DS-19 suffixed key derivation' ($key -eq 'EXAMPLEONE_PASSWORD_DAVETEST') "key=$key"

  # CSV parsing: quoted field containing a comma and a quote must round-trip.
  $tmpCsv = Join-Path $env:TEMP ("worf-unit-" + [guid]::NewGuid().ToString() + ".csv")
  try {
    @(
      [pscustomobject]@{ name='Tricky'; url='https://tricky.test/'; username='unit.test'; password='p@ss,"word'; note='' }
    ) | Export-Csv -Path $tmpCsv -NoTypeInformation -Encoding UTF8
    $rows = @(Get-WorfImportRows -Path $tmpCsv)
    Record 'US-DS-19 quoted comma/quote field parses exactly' ($rows.Count -eq 1 -and $rows[0].Password -eq 'p@ss,"word') "rows=$($rows.Count)"
    Record 'US-DS-19 parser reports brave format' ($rows[0].Format -eq 'brave') "format=$($rows[0].Format)"
  } finally {
    if (Test-Path $tmpCsv) { Remove-Item $tmpCsv -Force }
  }
}

# --------------------------------------- US-DS-20 static shape of the shipped
# register-at-use step (behavioral proof is the live layer below).
if (Test-Path $CaptureScript) {
  $cap = Get-Content $CaptureScript -Raw
  Record 'US-DS-20 capture tool has a registration step' ($cap -match 'function Register-Worf') ''
  Record 'US-DS-20 registration rebuilds the registry' ($cap -match 'worf-init-registry') ''
  Record 'US-DS-20 registration restarts the steward task' ($cap -match 'Start-ScheduledTask') ''
  Record 'US-DS-20 registration proves with presence_check' ($cap -match 'presence_check') ''
} else {
  Record 'US-DS-20 capture tool present' $false "missing: $CaptureScript"
}

# ---------------------------------------------------------------- live layer
if (-not $SkipLive) {
  if (-not ((Test-Path $importFile) -and (Test-Path $commonFile) -and (Test-Path $callFile))) {
    Record 'US-DS-19 live layer prerequisites' $false 'installed steward files missing'
  } else {
    . $commonFile
    $paths = Get-WorfPaths -Root $Root

    $testKeys = @('EXAMPLEONE_PASSWORD','EXAMPLETWO_PASSWORD','EXAMPLETHREE_PASSWORD','EXAMPLEONE_PASSWORD_DAVETEST')
    $trickyPw = 'p@ss,"word'

    function Get-VaultKeyNames {
      $m = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
      if ($null -eq $m) { return $null }
      $names = @($m.Keys)
      $m = $null
      return $names
    }

    function Remove-TestKeys {
      # Drop the test keys from the vault: decrypt in memory, filter the
      # lines, re-encrypt. Values are never printed or written in plaintext
      # except inside the vault's own temp pattern, which is wiped after.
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

    $beforeNames = Get-VaultKeyNames
    Record 'US-DS-19 live vault readable' ($null -ne $beforeNames) ''
    $beforeCount = if ($beforeNames) { $beforeNames.Count } else { -1 }

    # Clean slate if a previous aborted run left test keys behind.
    if ($beforeNames -and (@($testKeys | Where-Object { $beforeNames -contains $_ }).Count -gt 0)) {
      Remove-TestKeys
      powershell -NoProfile -ExecutionPolicy Bypass -File $initFile -Force | Out-Null
      Restart-Steward | Out-Null
      $beforeNames = Get-VaultKeyNames
      $beforeCount = $beforeNames.Count
    }

    # Fixture: 4 unique valid entries (one site twice with different
    # usernames, one tricky password), 1 exact duplicate, 1 malformed row.
    $fixture = @(
      [pscustomobject]@{ name='Example One';        url='https://www.example-one.test/login';   username='alice.test@example-one.test'; password='TestPass-One!234';   note='' }
      [pscustomobject]@{ name='Example Two';        url='https://example-two.test/';            username='bob.test';                    password='p@ss,"word';        note='tricky' }
      [pscustomobject]@{ name='Example Three';      url='https://app.example-three.test/signin'; username='carol.test';                 password='TestPass-Three!234'; note='' }
      [pscustomobject]@{ name='Example One';        url='https://www.example-one.test/login';   username='alice.test@example-one.test'; password='TestPass-One!234';   note='' }
      [pscustomobject]@{ name='Example One second'; url='https://www.example-one.test/login';   username='dave.test@example-one.test';  password='TestPass-Dave!234';  note='' }
      [pscustomobject]@{ name='Broken Row';         url='https://broken.test/';                 username='erin.test';                   password='';                   note='' }
    )
    $master = Join-Path $env:TEMP ("worf-fixture-" + [guid]::NewGuid().ToString() + ".csv")
    $fixture | Export-Csv -Path $master -NoTypeInformation -Encoding UTF8

    try {
      # ---- dry run
      $copyA = "$master.a.csv"; Copy-Item $master $copyA
      $s = Invoke-Import $copyA -DryRun
      Record 'US-DS-19 dry-run summary returned' ($null -ne $s) ''
      if ($s) {
        Record 'US-DS-19 dry-run counts' ($s.total_rows -eq 6 -and $s.unique_entries -eq 4 -and $s.duplicates -eq 1 -and $s.malformed -eq 1 -and $s.already_present -eq 0 -and $s.importable -eq 4) "total=$($s.total_rows) unique=$($s.unique_entries) dup=$($s.duplicates) malformed=$($s.malformed) present=$($s.already_present) importable=$($s.importable)"
        Record 'US-DS-19 dry-run format brave' ($s.format -eq 'brave') "format=$($s.format)"
      }
      Record 'US-DS-19 dry-run leaves the file in place' (Test-Path $copyA) ''
      $namesAfterDry = Get-VaultKeyNames
      Record 'US-DS-19 dry-run writes nothing to the vault' ($namesAfterDry.Count -eq $beforeCount) "before=$beforeCount after=$($namesAfterDry.Count)"

      # ---- real import
      $s = Invoke-Import $copyA
      Record 'US-DS-19 import summary returned' ($null -ne $s) ''
      if ($s) {
        Record 'US-DS-19 import counts' ($s.imported -eq 4 -and $s.skipped -eq 1 -and $s.malformed -eq 1 -and $s.verified -eq 4) "imported=$($s.imported) skipped=$($s.skipped) malformed=$($s.malformed) verified=$($s.verified)"
        Record 'US-DS-19 import reports file destroyed' ($s.file_destroyed -eq $true) "destroyed=$($s.file_destroyed)"
      }
      Record 'US-DS-19 source file destroyed after success' (-not (Test-Path $copyA)) ''

      foreach ($k in $testKeys) {
        Record "US-DS-19 presence_check $k" (Test-Present $k) ''
      }

      # tricky password stored exactly (compared in memory, never printed)
      $got = & (Join-Path (Split-Path $VaultPath) 'bin\get-secret.ps1') 'EXAMPLETWO_PASSWORD'
      Record 'US-DS-19 tricky password stored exactly' ($got -eq $trickyPw) "length_match=$($got.Length -eq $trickyPw.Length)"
      $got = $null

      # ---- re-import a fresh copy: everything skips, nothing overwrites
      $copyB = "$master.b.csv"; Copy-Item $master $copyB
      $lenBefore = (& (Join-Path (Split-Path $VaultPath) 'bin\get-secret.ps1') 'EXAMPLEONE_PASSWORD').Length
      $s = Invoke-Import $copyB
      Record 'US-DS-19 re-import skips everything' ($null -ne $s -and $s.imported -eq 0 -and $s.skipped -eq 5 -and $s.malformed -eq 1) "imported=$($s.imported) skipped=$($s.skipped)"
      $lenAfter = (& (Join-Path (Split-Path $VaultPath) 'bin\get-secret.ps1') 'EXAMPLEONE_PASSWORD').Length
      Record 'US-DS-19 re-import overwrites nothing' ($lenBefore -eq $lenAfter) "len $lenBefore -> $lenAfter"

      # ---- audit line + purity
      $auditTail = Get-Content $auditFile -Tail 40 | Where-Object { $_ -match '"action":"import_export"' } | Select-Object -Last 1
      Record 'US-DS-19 audit line written' ($null -ne $auditTail) ''
      if ($auditTail) {
        $a = $auditTail | ConvertFrom-Json
        Record 'US-DS-19 audit line carries counts only' ($a.imported -eq 0 -and $a.skipped -eq 5 -and $a.file_destroyed -eq $true -and $a.format -eq 'brave') "imported=$($a.imported) skipped=$($a.skipped)"
      }
      $auditRaw = Get-Content $auditFile -Raw
      Record 'US-DS-19 audit log contains no test values' (-not ($auditRaw.Contains('TestPass-One!234') -or $auditRaw.Contains('p@ss'))) ''

      # ---- US-DS-20 live: registration state + idempotent re-registration
      $reg = Get-Content $registryFile -Raw | ConvertFrom-Json
      Record 'US-DS-20 imported key registered as logins' ($reg.EXAMPLEONE_PASSWORD -eq 'logins') "class=$($reg.EXAMPLEONE_PASSWORD)"
      $lenB = (& (Join-Path (Split-Path $VaultPath) 'bin\get-secret.ps1') 'EXAMPLEONE_PASSWORD').Length
      powershell -NoProfile -ExecutionPolicy Bypass -File $initFile -Force | Out-Null
      $up = Restart-Steward
      Record 'US-DS-20 re-registration restarts the steward' ($up -eq $true) ''
      Record 'US-DS-20 re-registration keeps the presence proof' (Test-Present 'EXAMPLEONE_PASSWORD') ''
      $lenA = (& (Join-Path (Split-Path $VaultPath) 'bin\get-secret.ps1') 'EXAMPLEONE_PASSWORD').Length
      Record 'US-DS-20 re-registration changes no value' ($lenB -eq $lenA) "len $lenB -> $lenA"
    } finally {
      # ---- cleanup: remove every test key, rebuild, prove absence
      Remove-TestKeys
      powershell -NoProfile -ExecutionPolicy Bypass -File $initFile -Force | Out-Null
      Restart-Steward | Out-Null
      $afterNames = Get-VaultKeyNames
      Record 'CLEANUP vault key count restored' ($afterNames.Count -eq $beforeCount) "before=$beforeCount after=$($afterNames.Count)"
      Record 'CLEANUP test key no longer present' (-not (Test-Present 'EXAMPLEONE_PASSWORD')) ''
      foreach ($f in @($master, "$master.a.csv", "$master.b.csv")) {
        if (Test-Path $f) { Set-Content -Path $f -Value ('0' * 1024) -NoNewline -Encoding ascii; Remove-Item $f -Force }
      }
    }
  }
}

Write-Output ("SUITE-COMPLETE pass={0} fail={1}" -f $script:pass, $script:fail)
exit $script:fail
