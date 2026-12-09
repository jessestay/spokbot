# worf-guided-export-tests.ps1 - BDD/TDD suite for US-DS-23 (Worf runs the
# Brave export; the owner only authenticates). Run on DESKTOP-4U63DES
# against the installed steward:
#   powershell -ExecutionPolicy Bypass -File worf-guided-export-tests.ps1
#
# Layers:
#   unit - download-folder resolution, watch snapshot/candidate logic,
#          header detection (functions only, via -LibraryOnly)
#   live - LAUNCH test: Brave opens at the Password Manager settings page
#          and the Download file button is present (CDP check). It stops
#          there: no test clicks Download file and no test produces a
#          real export of the owner's passwords.
#          WATCH test: a fixture Brave CSV dropped into a temp watch
#          folder mid-run is detected, dry-run counted, imported, proven
#          present, and destroyed. A garbage-header CSV is left in place.
#          A quiet folder times out as a blocked receipt, nothing imported.
# Fake data only (.test sites); test keys are removed and the registry
# rebuilt afterwards, exactly like the US-DS-19 suite.

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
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

$binDir     = Join-Path $Root 'bin'
$guidedFile = Join-Path $binDir 'worf-guided-export.ps1'
$importFile = Join-Path $binDir 'worf-import-export.ps1'
$commonFile = Join-Path $binDir 'worf-common.ps1'
$callFile   = Join-Path $binDir 'worf-call.ps1'
$initFile   = Join-Path $binDir 'worf-init-registry.ps1'
$auditLog   = Join-Path $Root 'logs\audit.jsonl'

# ------------------------------------------------------------- unit layer

Record 'unit: guided-export script is installed' (Test-Path $guidedFile) $guidedFile
Record 'unit: import script (hand-off target) is installed' (Test-Path $importFile) $importFile

. $guidedFile -LibraryOnly

$exe = Get-WorfBraveExe
Record 'unit: Brave executable resolves to a real file' ([bool]($exe -and (Test-Path $exe))) "$exe"

# download-folder resolution: explicit preference wins
$tmpUd = Join-Path $env:TEMP ('worf-ge-ud-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path (Join-Path $tmpUd 'Default') | Out-Null
'{ "download": { "default_directory": "C:\\worf-test-downloads" } }' | Set-Content -Path (Join-Path $tmpUd 'Default\Preferences') -Encoding UTF8
$dirExplicit = Get-BraveDownloadFolder -UserDataDir $tmpUd
Record 'unit: explicit Brave download directory is honoured' ($dirExplicit -eq 'C:\worf-test-downloads') $dirExplicit

# download-folder resolution: no preference -> Downloads fallback
$tmpUd2 = Join-Path $env:TEMP ('worf-ge-ud2-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $tmpUd2 | Out-Null
$dirFallback = Get-BraveDownloadFolder -UserDataDir $tmpUd2
Record 'unit: missing preference falls back to the Downloads folder' ($dirFallback -eq (Join-Path $env:USERPROFILE 'Downloads')) $dirFallback
Remove-Item $tmpUd, $tmpUd2 -Recurse -Force -ErrorAction SilentlyContinue

# watch snapshot + candidate detection
$tmpWatch = Join-Path $env:TEMP ('worf-ge-watch-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force -Path $tmpWatch | Out-Null
$snap0 = Get-WatchSnapshot -Folder $tmpWatch
Record 'unit: empty folder snapshots empty' ($snap0.Count -eq 0) "count=$($snap0.Count)"
"name,url,username,password,note`r`nguided-one,https://guided-one.test/,ge_user,GE-unit-pass-1,`r`n" | Set-Content -Path (Join-Path $tmpWatch 'a.csv') -Encoding UTF8
'not a csv' | Set-Content -Path (Join-Path $tmpWatch 'b.txt') -Encoding UTF8
$cand1 = @(Find-NewCsvCandidates -Folder $tmpWatch -Snapshot $snap0)
Record 'unit: new CSV is a candidate, non-CSV is not' ($cand1.Count -eq 1 -and $cand1[0] -eq 'a.csv') ($cand1 -join ',')
$snap1 = Get-WatchSnapshot -Folder $tmpWatch
Add-Content -Path (Join-Path $tmpWatch 'a.csv') -Value 'extra,row,here,x,' -Encoding UTF8
$cand2 = @(Find-NewCsvCandidates -Folder $tmpWatch -Snapshot $snap1)
Record 'unit: changed CSV is a candidate again' ($cand2.Count -eq 1 -and $cand2[0] -eq 'a.csv') ($cand2 -join ',')
Record 'unit: a settled file reads stable' (Test-FileStable -Path (Join-Path $tmpWatch 'a.csv') -WaitSeconds 1) ''

# header detection is the import's own
$fmtBrave = Test-ExportHeaderFormat -Path (Join-Path $tmpWatch 'a.csv')
Record 'unit: Brave header detected as brave' ($fmtBrave -eq 'brave') "$fmtBrave"
'foo,bar,baz' | Set-Content -Path (Join-Path $tmpWatch 'junk.csv') -Encoding UTF8
$fmtJunk = Test-ExportHeaderFormat -Path (Join-Path $tmpWatch 'junk.csv')
Record 'unit: unknown header detected as no format' ($null -eq $fmtJunk) "$fmtJunk"
'Title,URL,Username,Password,Notes,OTPAuth' | Set-Content -Path (Join-Path $tmpWatch 'apple.csv') -Encoding UTF8
$fmtApple = Test-ExportHeaderFormat -Path (Join-Path $tmpWatch 'apple.csv')
Record 'unit: Apple header detected as apple' ($fmtApple -eq 'apple') "$fmtApple"
Remove-Item $tmpWatch -Recurse -Force -ErrorAction SilentlyContinue

# ------------------------------------------------------------- live layer

if ($SkipLive) {
  Write-Output 'LIVE SKIPPED'
  Write-Output "SUITE-COMPLETE pass=$($script:Pass) fail=$($script:Fail)"
  exit $script:Fail
}

if (-not ((Test-Path $commonFile) -and (Test-Path $callFile) -and (Test-Path $initFile))) {
  Record 'live: prerequisites (common/call/init installed)' $false 'installed steward files missing'
  Write-Output "SUITE-COMPLETE pass=$($script:Pass) fail=$($script:Fail)"
  exit $script:Fail
}

. $commonFile

$testKeys = @('GUIDEDONE_PASSWORD', 'GUIDEDTWO_PASSWORD')

function Get-VaultKeyNames {
  $m = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
  if ($null -eq $m) { return $null }
  $names = @($m.Keys)
  $m = $null
  return $names
}

function Remove-TestKeys {
  # Drop the test keys from the vault: decrypt in memory, filter the
  # lines, re-encrypt (the US-DS-19 suite's own cleanup pattern).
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

$beforeNames = Get-VaultKeyNames
Record 'live: vault readable before the run' ($null -ne $beforeNames) ''
$beforeCount = if ($beforeNames) { $beforeNames.Count } else { -1 }

# Clean slate if a previous aborted run left test keys behind.
if ($beforeNames -and (@($testKeys | Where-Object { $beforeNames -contains $_ }).Count -gt 0)) {
  Remove-TestKeys
  powershell -NoProfile -ExecutionPolicy Bypass -File $initFile -Force | Out-Null
  Restart-Steward | Out-Null
  $beforeNames = Get-VaultKeyNames
  $beforeCount = if ($beforeNames) { $beforeNames.Count } else { -1 }
}

$auditBefore = 0
if (Test-Path $auditLog) { $auditBefore = (Get-Content $auditLog | Measure-Object -Line).Lines }

try {
  # ---- LAUNCH: Brave at the export page, button present, nothing more.
  $launchOut = powershell -NoProfile -ExecutionPolicy Bypass -File $guidedFile -Root $Root -LaunchOnly 2>&1
  $launchExit = $LASTEXITCODE
  $launchLines = @($launchOut | ForEach-Object { try { $_ | ConvertFrom-Json } catch { $null } } | Where-Object { $_ })
  $launchReceipt = $launchLines | Where-Object { $_.receipt } | Select-Object -Last 1
  Record 'live: launch-only run succeeds' ($launchExit -eq 0 -and $launchReceipt -and $launchReceipt.receipt -eq 'done' -and $launchReceipt.export_button_present -eq $true) "exit=$launchExit out=$($launchOut -join ' | ')"
  $atPage = $launchLines | Where-Object { $_.state -eq 'at_export_page' } | Select-Object -Last 1
  Record 'live: launch reports the export page state' ([bool]$atPage) ''
  $pmTarget = $null
  try {
    $list = Invoke-WebRequest -UseBasicParsing -TimeoutSec 10 -Uri 'http://127.0.0.1:9222/json/list'
    $pmTarget = @($list.Content | ConvertFrom-Json) | Where-Object { $_.url -match 'password-manager/settings' } | Select-Object -First 1
  } catch { }
  Record 'live: a password-manager settings tab is open in Brave' ([bool]$pmTarget) ''

  # ---- WATCH + HAND-OFF: fixture CSV dropped mid-run.
  $watchDir = Join-Path $env:TEMP ('worf-ge-live-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $watchDir | Out-Null
  $outFile = Join-Path $watchDir 'guided-out.txt'
  $errFile = Join-Path $watchDir 'guided-err.txt'
  $proc = Start-Process powershell -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $guidedFile, '-Root', $Root, '-SkipLaunch', '-WatchFolder', $watchDir, '-TimeoutSeconds', '150', '-PollSeconds', '2') -RedirectStandardOutput $outFile -RedirectStandardError $errFile -PassThru -WindowStyle Hidden
  Start-Sleep -Seconds 6
  $fixture = Join-Path $watchDir 'Brave Passwords.csv'
  @(
    'name,url,username,password,note',
    'guided-one,https://guided-one.test/,ge_user,GE-fixture-pass-1,',
    'guided-two,https://guided-two.test/,ge_user2,GE-fixture-pass-2,'
  ) | Set-Content -Path $fixture -Encoding UTF8
  $proc.WaitForExit(180000) | Out-Null
  $guidedOut = @()
  if (Test-Path $outFile) { $guidedOut = @(Get-Content $outFile | ForEach-Object { try { $_ | ConvertFrom-Json } catch { $null } } | Where-Object { $_ }) }
  $detectedLine = $guidedOut | Where-Object { $_.state -eq 'file_detected' } | Select-Object -Last 1
  Record 'live: dropped fixture is detected as a Brave export' ([bool]($detectedLine -and $detectedLine.format -eq 'brave')) "states=$(($guidedOut | ForEach-Object { $_.state }) -join ',')"
  $dryLine = $guidedOut | Where-Object { $_.state -eq 'dry_run' } | Select-Object -Last 1
  Record 'live: dry-run reports both fixture rows importable' ([bool]($dryLine -and $dryLine.importable -eq 2)) "dry=$($dryLine | ConvertTo-Json -Compress)"
  $receipt = $guidedOut | Where-Object { $_.receipt } | Select-Object -Last 1
  Record 'live: hand-off import completes' ([bool]($receipt -and $receipt.receipt -eq 'done' -and $receipt.imported -eq 2)) "receipt=$($receipt | ConvertTo-Json -Compress)"
  Record 'live: plaintext fixture is destroyed after import' ([bool]($receipt -and $receipt.file_destroyed -eq $true -and -not (Test-Path $fixture))) ''
  Record 'live: first fixture key is proven present' (Test-Present 'GUIDEDONE_PASSWORD') ''
  Record 'live: second fixture key is proven present' (Test-Present 'GUIDEDTWO_PASSWORD') ''
  Remove-Item $watchDir -Recurse -Force -ErrorAction SilentlyContinue

  # ---- IGNORED CSV: garbage header is left exactly as it was.
  $watchDir2 = Join-Path $env:TEMP ('worf-ge-live2-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $watchDir2 | Out-Null
  $outFile2 = Join-Path $watchDir2 'guided-out.txt'
  $errFile2 = Join-Path $watchDir2 'guided-err.txt'
  $proc2 = Start-Process powershell -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $guidedFile, '-Root', $Root, '-SkipLaunch', '-WatchFolder', $watchDir2, '-TimeoutSeconds', '25', '-PollSeconds', '2') -RedirectStandardOutput $outFile2 -RedirectStandardError $errFile2 -PassThru -WindowStyle Hidden
  Start-Sleep -Seconds 5
  $junkPath = Join-Path $watchDir2 'random.csv'
  "foo,bar,baz`r`n1,2,3`r`n" | Set-Content -Path $junkPath -Encoding UTF8
  $proc2.WaitForExit(60000) | Out-Null
  $guidedOut2 = @()
  if (Test-Path $outFile2) { $guidedOut2 = @(Get-Content $outFile2 | ForEach-Object { try { $_ | ConvertFrom-Json } catch { $null } } | Where-Object { $_ }) }
  $ignoredLine = $guidedOut2 | Where-Object { $_.state -eq 'csv_ignored' } | Select-Object -Last 1
  $receipt2 = $guidedOut2 | Where-Object { $_.receipt } | Select-Object -Last 1
  Record 'live: non-matching CSV is reported as ignored' ([bool]$ignoredLine) ''
  Record 'live: non-matching CSV is left untouched' (Test-Path $junkPath) ''
  Record 'live: run with only a bad CSV imports nothing and times out blocked' ([bool]($receipt2 -and $receipt2.receipt -eq 'blocked' -and $receipt2.reason -eq 'export_timeout' -and $receipt2.ignored_csv -ge 1)) "receipt=$($receipt2 | ConvertTo-Json -Compress)"
  Remove-Item $watchDir2 -Recurse -Force -ErrorAction SilentlyContinue

  # ---- TIMEOUT: an empty folder is a quiet blocked result.
  $watchDir3 = Join-Path $env:TEMP ('worf-ge-live3-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $watchDir3 | Out-Null
  $timeoutOut = powershell -NoProfile -ExecutionPolicy Bypass -File $guidedFile -Root $Root -SkipLaunch -WatchFolder $watchDir3 -TimeoutSeconds 12 -PollSeconds 2 2>&1
  $timeoutExit = $LASTEXITCODE
  $timeoutReceipt = $timeoutOut | ForEach-Object { try { $_ | ConvertFrom-Json } catch { $null } } | Where-Object { $_.receipt } | Select-Object -Last 1
  Record 'live: empty watch times out blocked with exit 2' ($timeoutExit -eq 2 -and $timeoutReceipt -and $timeoutReceipt.receipt -eq 'blocked' -and $timeoutReceipt.reason -eq 'export_timeout' -and $timeoutReceipt.file_detected -eq $false) "exit=$timeoutExit"
  Remove-Item $watchDir3 -Recurse -Force -ErrorAction SilentlyContinue

  # ---- AUDIT: guided_export lines carry counts only.
  $auditLines = @()
  if (Test-Path $auditLog) { $auditLines = @(Get-Content $auditLog | Select-Object -Skip $auditBefore | Where-Object { $_ -match '"guided_export"' }) }
  Record 'live: audit lines were written for the guided runs' ($auditLines.Count -ge 3) "count=$($auditLines.Count)"
  $leak = $auditLines | Where-Object { $_ -match 'GE-fixture|ge_user' }
  Record 'live: audit lines carry no values or usernames' (-not $leak) ''
}
finally {
  # Cleanup mirrors US-DS-19: remove the fixture keys from the vault,
  # rebuild the registry, restart the steward, prove the keys are gone.
  # The count check compares key NAMES, not just totals: other Worf
  # suites may run against the same vault, so the raw total can move
  # for reasons that are not this suite's doing - what must hold is
  # that none of THIS suite's keys survive and no key was added.
  Remove-TestKeys
  powershell -NoProfile -ExecutionPolicy Bypass -File $initFile -Force | Out-Null
  Restart-Steward | Out-Null
  $afterNames = Get-VaultKeyNames
  $afterCount = if ($afterNames) { $afterNames.Count } else { -1 }
  $leftover = @($testKeys | Where-Object { $afterNames -contains $_ })
  $added = @($afterNames | Where-Object { $beforeNames -notcontains $_ })
  Record 'cleanup: fixture keys removed from the vault' ($leftover.Count -eq 0) "leftover=$($leftover -join ',')"
  Record 'cleanup: cleanup added no keys' ($added.Count -eq 0) "added=$($added -join ',') before=$beforeCount after=$afterCount"
  Record 'cleanup: fixture key no longer present' (-not (Test-Present 'GUIDEDONE_PASSWORD')) ''
}

Write-Output "SUITE-COMPLETE pass=$($script:Pass) fail=$($script:Fail)"
if ($script:Failures.Count -gt 0) { Write-Output ("FAILURES: " + ($script:Failures -join '; ')) }
exit $script:Fail
