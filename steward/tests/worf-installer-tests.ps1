# worf-installer-tests.ps1 - BDD/TDD suite for US-DS-29 (Worf installs
# like a program: installer, Add/Remove Programs, safe uninstall).
# Run on DESKTOP-4U63DES against the installed steward:
#   powershell -ExecutionPolicy Bypass -File worf-installer-tests.ps1
#
# Layers:
#   unit    - installer + uninstaller are installed, parse clean, and
#             carry the required switches and the live-root guard.
#   sandbox - the full cycle against a THROWAWAY root in TEMP with its
#             own task name (Worf-DataSteward-InstallerTest), port
#             (23993), and Add/Remove Programs test entry
#             (WorfInstallerTest): install -> ARP read-back ->
#             idempotent re-install (state untouched, guided export
#             launched only with the switch) -> preserve uninstall ->
#             re-install -> purge uninstall. A stub worf-server.ps1
#             answers /health with version 9.9.9-test so the suite
#             proves DisplayVersion comes from the service itself.
#             The throwaway tree is removed completely afterwards.
#   live    - read-only checks on the real install, plus the refusal:
#             the uninstaller pointed at the live root without
#             -ForceLive must refuse and change nothing. The suite
#             NEVER uninstalls the live install.
#
# Fake data only. No vault value is read or printed anywhere in this
# suite; the live layer checks health and presence by key name only.

param(
  [string]$Root = (Join-Path $env:USERPROFILE 'data-steward'),
  [switch]$SkipLive
)

$script:Pass = 0
$script:Fail = 0
$script:Failures = @()
function Record([string]$Name, [bool]$Ok, [string]$Detail = '') {
  if ($Ok) { $script:Pass++; Write-Output "PASS $Name" }
  else { $script:Fail++; $script:Failures += $Name; Write-Output "FAIL $Name $Detail" }
}

$binDir       = Join-Path $Root 'bin'
$installerBin = Join-Path $binDir 'Install-Worf.ps1'
$uninstallBin = Join-Path $binDir 'Uninstall-Worf.ps1'

function Test-Parse([string]$Path) {
  $tokens = $null; $errors = $null
  [System.Management.Automation.PSParser]::Tokenize((Get-Content $Path -Raw), [ref]$tokens) | Out-Null
  $errs = $null
  $ast = [System.Management.Automation.Language.Parser]::ParseFile($Path, [ref]$tokens, [ref]$errs)
  return ($errs -eq $null -or $errs.Count -eq 0)
}

function Invoke-PsFile([string]$File, [string[]]$ArgList, [string]$OutFile) {
  # NOTE: the parameter must not be named $Args - $args is PowerShell's
  # automatic variable for unbound arguments and shadows the declared
  # parameter inside the function, silently dropping every argument.
  # Raw ProcessStartInfo: Start-Process in PS 5.1 mangles embedded
  # quotes in -ArgumentList, which corrupts values with spaces.
  $argLine = '-NoProfile -ExecutionPolicy Bypass -File "' + $File + '"'
  foreach ($a in $ArgList) { $argLine += ' ' + $a }
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = 'powershell.exe'
  $psi.Arguments = $argLine
  $psi.UseShellExecute = $false
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.CreateNoWindow = $true
  $p = [System.Diagnostics.Process]::Start($psi)
  $so = $p.StandardOutput.ReadToEndAsync()
  $se = $p.StandardError.ReadToEndAsync()
  if (-not $p.WaitForExit(300000)) {
    try { $p.Kill() } catch { }
    $p.WaitForExit()
    $text = [string]$so.Result + [string]$se.Result
    Set-Content -Path $OutFile -Value $text -Encoding UTF8
    return @{ ExitCode = -1; Text = ($text + ' [child timed out after 300s and was killed]') }
  }
  $text = [string]$so.Result + [string]$se.Result
  Set-Content -Path $OutFile -Value $text -Encoding UTF8
  return @{ ExitCode = $p.ExitCode; Text = $text }
}

function Wait-Health([int]$Port, [int]$Seconds = 30) {
  for ($i = 0; $i -lt $Seconds * 2; $i++) {
    try {
      $r = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/health" -TimeoutSec 3
      if ($r.StatusCode -eq 200) { return ($r.Content | ConvertFrom-Json) }
    } catch { }
    Start-Sleep -Milliseconds 500
  }
  return $null
}

# ------------------------------------------------------------- unit layer

Record 'unit: installer is installed'   (Test-Path $installerBin) $installerBin
Record 'unit: uninstaller is installed' (Test-Path $uninstallBin) $uninstallBin

if (Test-Path $installerBin) {
  Record 'unit: installer parses clean' (Test-Parse $installerBin)
  $instText = Get-Content $installerBin -Raw
  Record 'unit: installer exposes -RunGuidedExport' ($instText -match 'RunGuidedExport')
  Record 'unit: installer registers the HKCU uninstall key' ($instText -match 'CurrentVersion\\Uninstall')
}
if (Test-Path $uninstallBin) {
  Record 'unit: uninstaller parses clean' (Test-Parse $uninstallBin)
  $unText = Get-Content $uninstallBin -Raw
  Record 'unit: uninstaller exposes -Purge' ($unText -match '\[switch\]\$Purge')
  Record 'unit: uninstaller carries the live-root guard' ($unText -match 'ForceLive')
}

# ---------------------------------------------------------- sandbox layer

$sbTaskName  = 'Worf-DataSteward-InstallerTest'
$sbArpName   = 'WorfInstallerTest'
$sbDispName  = 'Worf Installer Test'
$sbPort      = 23993
$sbBase      = Join-Path $env:TEMP ('worf-installer-test-' + [guid]::NewGuid().ToString('N'))
$sbSource    = Join-Path $sbBase 'source'
$sbRoot      = Join-Path $sbBase 'install'
$sbVault     = Join-Path $sbBase 'vault'
$sbArpKey    = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\$sbArpName"
$sbShortcut  = Join-Path ([Environment]::GetFolderPath('Programs')) "$sbDispName.lnk"
$sbOut       = Join-Path $sbBase 'run-output.txt'

$canSandbox = (Test-Path $installerBin) -and (Test-Path $uninstallBin)
Record 'sandbox: prerequisites present for the sandbox cycle' $canSandbox

if ($canSandbox) {
  try {
    # ---- fixture source tree (the sandbox "repo")
    New-Item -ItemType Directory -Force -Path (Join-Path $sbSource 'src'), (Join-Path $sbSource 'config'),
      (Join-Path $sbSource 'stories'), (Join-Path $sbSource 'tests'), $sbVault | Out-Null

    $stubServer = @'
param([string]$Root = '', [int]$Port = 23911)
$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Parse('127.0.0.1'), $Port)
$listener.Start()
try {
  while ($true) {
    if (-not $listener.Pending()) { Start-Sleep -Milliseconds 100; continue }
    $client = $listener.AcceptTcpClient()
    try {
      $stream = $client.GetStream()
      $reader = [System.IO.StreamReader]::new($stream)
      $null = $reader.ReadLine()
      while ($line = $reader.ReadLine()) { if ($line -eq '') { break } }
      $body = '{"status":"ok","service":"worf","version":"9.9.9-test"}'
      $bytes = [System.Text.Encoding]::UTF8.GetBytes($body)
      $head = "HTTP/1.1 200 OK`r`nContent-Type: application/json`r`nContent-Length: $($bytes.Length)`r`nConnection: close`r`n`r`n"
      $hb = [System.Text.Encoding]::ASCII.GetBytes($head)
      $stream.Write($hb, 0, $hb.Length); $stream.Write($bytes, 0, $bytes.Length); $stream.Flush()
    } finally { $client.Close() }
  }
} finally { $listener.Stop() }
'@
    Set-Content -Path (Join-Path $sbSource 'src\worf-server.ps1') -Value $stubServer -Encoding UTF8
    Set-Content -Path (Join-Path $sbSource 'src\worf-gui-open.ps1') -Value '# stub gui opener for installer tests' -Encoding UTF8
    $stubGuided = @'
$marker = Join-Path (Split-Path $PSScriptRoot -Parent) 'guided-export-ran.txt'
Set-Content -Path $marker -Value 'ran' -Encoding ASCII
'@
    Set-Content -Path (Join-Path $sbSource 'src\worf-guided-export.ps1') -Value $stubGuided -Encoding UTF8
    Set-Content -Path (Join-Path $sbSource 'src\worf-call.ps1')   -Value '# stub' -Encoding UTF8
    Set-Content -Path (Join-Path $sbSource 'src\worf-common.ps1') -Value '# stub' -Encoding UTF8
    Copy-Item $installerBin (Join-Path $sbSource 'src\Install-Worf.ps1')
    Copy-Item $uninstallBin (Join-Path $sbSource 'src\Uninstall-Worf.ps1')
    Set-Content -Path (Join-Path $sbSource 'config\policy.example.json') -Value '{"version":4,"fixture":true}' -Encoding UTF8
    Set-Content -Path (Join-Path $sbSource 'stories\fixture-story.md') -Value '# fixture' -Encoding UTF8
    Set-Content -Path (Join-Path $sbSource 'tests\fixture-tests.ps1')  -Value '# fixture' -Encoding UTF8

    $instArgs = @('-Root', $sbRoot, '-SourceRoot', $sbSource, '-TaskName', $sbTaskName,
                  '-ArpKeyName', $sbArpName, '-DisplayName', "`"$sbDispName`"", '-ShortcutName', "`"$sbDispName`"",
                  '-Port', "$sbPort", '-VaultRoot', $sbVault)
    $sbInstaller = Join-Path $sbSource 'src\Install-Worf.ps1'

    # ---- install #1 (no guided export)
    $r1 = Invoke-PsFile $sbInstaller $instArgs $sbOut
    Record 'sandbox: install exits 0' ($r1.ExitCode -eq 0) "exit=$($r1.ExitCode) $($r1.Text)"
    Record 'sandbox: install receipt names the sandbox root' ($r1.Text.Contains($sbRoot.Replace('\', '\\'))) $r1.Text
    Record 'sandbox: program files landed in bin' (Test-Path (Join-Path $sbRoot 'bin\worf-server.ps1'))
    Record 'sandbox: installer and uninstaller deployed' ((Test-Path (Join-Path $sbRoot 'bin\Install-Worf.ps1')) -and (Test-Path (Join-Path $sbRoot 'bin\Uninstall-Worf.ps1')))
    Record 'sandbox: state seeded from the example policy' (Test-Path (Join-Path $sbRoot 'state\policy.json'))
    $task = Get-ScheduledTask -TaskName $sbTaskName -ErrorAction SilentlyContinue
    Record 'sandbox: scheduled task registered' ($null -ne $task)
    $health = Wait-Health $sbPort 30
    Record 'sandbox: service answers health' ($null -ne $health)
    if ($health) { Record 'sandbox: health reports the stub version' ($health.version -eq '9.9.9-test') "$($health.version)" }

    # ---- ARP read-back
    $arp = $null
    if (Test-Path $sbArpKey) { $arp = Get-ItemProperty $sbArpKey }
    Record 'sandbox: ARP entry exists' ($null -ne $arp)
    if ($arp) {
      Record 'sandbox: ARP DisplayName' ($arp.DisplayName -eq $sbDispName) "$($arp.DisplayName)"
      Record 'sandbox: ARP DisplayVersion comes from the service' ($arp.DisplayVersion -eq '9.9.9-test') "$($arp.DisplayVersion)"
      Record 'sandbox: ARP Publisher' ($arp.Publisher -eq 'Stay N Alive') "$($arp.Publisher)"
      Record 'sandbox: ARP InstallLocation is the sandbox root' ($arp.InstallLocation -eq $sbRoot) "$($arp.InstallLocation)"
      Record 'sandbox: ARP UninstallString points at the installed uninstaller' ($arp.UninstallString -match 'Uninstall-Worf\.ps1' -and $arp.UninstallString -match [regex]::Escape($sbRoot)) "$($arp.UninstallString)"
      Record 'sandbox: ARP QuietUninstallString carries -Quiet' ($arp.QuietUninstallString -match '-Quiet') "$($arp.QuietUninstallString)"
      Record 'sandbox: ARP NoModify and NoRepair set' (($arp.NoModify -eq 1) -and ($arp.NoRepair -eq 1))
    }
    Record 'sandbox: GUI shortcut created' (Test-Path $sbShortcut) $sbShortcut
    Record 'sandbox: guided export NOT launched without the switch' (-not (Test-Path (Join-Path $sbRoot 'guided-export-ran.txt')))

    # ---- install #2: idempotent upgrade, state preserved, switch launches guided export
    $policyPath = Join-Path $sbRoot 'state\policy.json'
    Add-Content -Path $policyPath -Value "`nowner-edit-sentinel" -Encoding UTF8
    Set-Content -Path (Join-Path $sbRoot 'state\sentinel.txt') -Value 'keep-me' -Encoding ASCII
    $policyHashBefore = (Get-FileHash $policyPath -Algorithm SHA256).Hash
    $r2 = Invoke-PsFile $sbInstaller ($instArgs + '-RunGuidedExport') $sbOut
    Record 'sandbox: re-install exits 0' ($r2.ExitCode -eq 0) "exit=$($r2.ExitCode)"
    Record 'sandbox: re-install leaves state byte-for-byte alone' ((Test-Path $policyPath) -and ((Get-FileHash $policyPath -Algorithm SHA256).Hash -eq $policyHashBefore))
    Record 'sandbox: state sentinel survives the upgrade' (Test-Path (Join-Path $sbRoot 'state\sentinel.txt'))
    $health2 = Wait-Health $sbPort 30
    Record 'sandbox: service healthy after the upgrade' ($null -ne $health2)
    $markerSeen = $false
    for ($i = 0; $i -lt 120 -and -not $markerSeen; $i++) {
      $markerSeen = Test-Path (Join-Path $sbRoot 'guided-export-ran.txt')
      if (-not $markerSeen) { Start-Sleep -Milliseconds 500 }
    }
    Record 'sandbox: guided export launched with -RunGuidedExport' $markerSeen

    # ---- uninstall (preserve)
    Set-Content -Path (Join-Path $sbVault 'sentinel.txt') -Value 'vault-keep-me' -Encoding ASCII
    $sbUninstaller = Join-Path $sbRoot 'bin\Uninstall-Worf.ps1'
    $unArgs = @('-Root', $sbRoot, '-TaskName', $sbTaskName, '-ArpKeyName', $sbArpName,
                '-ShortcutName', "`"$sbDispName`"", '-Port', "$sbPort", '-VaultRoot', $sbVault)
    $u1 = Invoke-PsFile $sbUninstaller $unArgs $sbOut
    Record 'sandbox: preserve uninstall exits 0' ($u1.ExitCode -eq 0) "exit=$($u1.ExitCode) $($u1.Text)"
    Record 'sandbox: preserve uninstall states its mode plainly' ($u1.Text -match 'PRESERVE') $u1.Text
    Record 'sandbox: task removed' ($null -eq (Get-ScheduledTask -TaskName $sbTaskName -ErrorAction SilentlyContinue))
    Record 'sandbox: ARP entry removed' (-not (Test-Path $sbArpKey))
    Record 'sandbox: shortcut removed' (-not (Test-Path $sbShortcut))
    Record 'sandbox: program files removed' (-not (Test-Path (Join-Path $sbRoot 'bin')))
    Record 'sandbox: state preserved by default uninstall' (Test-Path (Join-Path $sbRoot 'state\sentinel.txt'))
    Record 'sandbox: vault preserved by default uninstall' (Test-Path (Join-Path $sbVault 'sentinel.txt'))

    # ---- install #3 + purge uninstall
    $r3 = Invoke-PsFile $sbInstaller $instArgs $sbOut
    Record 'sandbox: third install exits 0' ($r3.ExitCode -eq 0) "exit=$($r3.ExitCode)"
    $u2 = Invoke-PsFile $sbUninstaller ($unArgs + '-Purge') $sbOut
    Record 'sandbox: purge uninstall exits 0' ($u2.ExitCode -eq 0) "exit=$($u2.ExitCode) $($u2.Text)"
    Record 'sandbox: purge uninstall states its mode plainly' ($u2.Text -match 'PURGE') $u2.Text
    Record 'sandbox: purge removes the install root' (-not (Test-Path $sbRoot))
    Record 'sandbox: purge removes the vault' (-not (Test-Path $sbVault))
    Record 'sandbox: purge removes the ARP entry' (-not (Test-Path $sbArpKey))
  } catch {
    Record 'sandbox: cycle completed without an exception' $false $_.Exception.Message
  } finally {
    # complete cleanup of the throwaway world, whatever happened above
    Stop-ScheduledTask -TaskName $sbTaskName -ErrorAction SilentlyContinue
    Unregister-ScheduledTask -TaskName $sbTaskName -Confirm:$false -ErrorAction SilentlyContinue
    try {
      $conns = Get-NetTCPConnection -State Listen -LocalPort $sbPort -ErrorAction SilentlyContinue
      foreach ($c in $conns) {
        $proc = Get-CimInstance Win32_Process -Filter "ProcessId = $($c.OwningProcess)" -ErrorAction SilentlyContinue
        if ($proc -and $proc.CommandLine -match 'worf-server\.ps1') { Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue }
      }
    } catch { }
    Remove-Item $sbArpKey -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item $sbShortcut -Force -ErrorAction SilentlyContinue
    Remove-Item $sbBase -Recurse -Force -ErrorAction SilentlyContinue
    Record 'sandbox: throwaway tree cleaned up' (-not (Test-Path $sbBase))
  }
}

# ------------------------------------------------------------- live layer

if (-not $SkipLive) {
  $liveHealth = Wait-Health 23911 10
  Record 'live: steward answers health' ($null -ne $liveHealth)
  if ($liveHealth) { Record 'live: steward reports version 0.3.0' ($liveHealth.version -eq '0.3.0') "$($liveHealth.version)" }
  Record 'live: Worf-DataSteward task exists' ($null -ne (Get-ScheduledTask -TaskName 'Worf-DataSteward' -ErrorAction SilentlyContinue))

  if (Test-Path $uninstallBin) {
    $liveOut = Join-Path $env:TEMP 'worf-installer-live-refusal.txt'
    $refusal = Invoke-PsFile $uninstallBin @('-Root', $Root) $liveOut
    Record 'live: uninstaller refuses the live root without -ForceLive' ($refusal.ExitCode -eq 2 -and $refusal.Text -match 'blocked') "exit=$($refusal.ExitCode) $($refusal.Text)"
    $afterHealth = Wait-Health 23911 10
    Record 'live: steward still healthy after the refusal' ($null -ne $afterHealth)
    Remove-Item $liveOut, "$liveOut.err" -Force -ErrorAction SilentlyContinue
  }
}

Write-Output ''
Write-Output ("RESULT: {0} passed, {1} failed" -f $script:Pass, $script:Fail)
if ($script:Fail -gt 0) { Write-Output ("FAILURES: " + ($script:Failures -join '; ')); exit 1 }
exit 0
