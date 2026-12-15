# worf-gui.ps1 - the Worf management GUI (US-DS-21).
#
# A companion process beside the steward service: a localhost web UI,
# bound to 127.0.0.1 ONLY, that rides Worf's existing stack. Reads go
# through the steward service under Worf's token auth (owner token, held
# in memory only, exactly as worf-call.ps1 holds it); writes go through
# the vault's own scripts (agent-vault set-secret / get-secret /
# remove-secret, worf-init-registry.ps1 -Force rebuild, worf-set-class.ps1,
# service restart, presence_check proof - the Register-WorfWyze pattern).
# The GUI never edits secrets.env.age or data-classes.json directly.
#
# Values are masked everywhere. The single exception is an explicit
# per-item reveal: the value is read through get-secret.ps1 inside this
# process and returned once to the owner's own browser on this machine;
# the reveal is audited as metadata only and the value is never logged.
#
# Browser access uses a per-install launch key (age-encrypted at
# state\gui-key.age, like every Worf store); worf-gui-open.ps1 decrypts
# it in the owner's session and opens the page with it. API callers may
# instead present the Worf owner token directly (X-Worf-Token).
#
# Usage:
#   powershell -File worf-gui.ps1 [-Root <dir>] [-Port 23912]
#   . .\worf-gui.ps1 -LibraryOnly   (functions only, for tests)

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [int]   $Port       = 23912,
  [string]$VaultPath  = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key'),
  [switch]$LibraryOnly
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'worf-common.ps1')

$script:WorfGuiPaths = Get-WorfPaths -Root $Root
$script:WorfGuiLog   = Join-Path $Root 'logs\gui.log'
$script:SetSecretPath    = Join-Path $env:USERPROFILE 'agent-vault\bin\set-secret.ps1'
$script:GetSecretPath    = Join-Path $env:USERPROFILE 'agent-vault\bin\get-secret.ps1'
$script:RemoveSecretPath = Join-Path $env:USERPROFILE 'agent-vault\bin\remove-secret.ps1'
$script:InitRegistryPath = Join-Path $PSScriptRoot 'worf-init-registry.ps1'
$script:SetClassPath     = Join-Path $PSScriptRoot 'worf-set-class.ps1'
$script:ImportPath       = Join-Path $PSScriptRoot 'worf-import-export.ps1'
$script:GuidedExportPath = Join-Path $PSScriptRoot 'worf-guided-export.ps1'
$script:GuidedExportOut  = Join-Path $Root 'logs\guided-export-output.txt'
$script:GuidedExportErr  = Join-Path $Root 'logs\guided-export-error.txt'
$script:SetupStatePath   = Join-Path $Root 'state\setup.json'
$script:ClientsPath      = Join-Path $Root 'state\authorized-clients.json'
$script:StewardTaskName  = 'Worf-DataSteward'
$script:StewardPort      = 23911

function Write-GuiLog([string]$Msg) {
  try {
    New-Item -ItemType Directory -Force -Path (Split-Path $script:WorfGuiLog -Parent) | Out-Null
    Add-Content -Path $script:WorfGuiLog -Value ("{0} {1}" -f (Get-Date).ToUniversalTime().ToString('o'), $Msg) -Encoding UTF8
  } catch { }
}

function Write-GuiAudit([string]$Action, [string]$Key, [string]$Result, [string]$Reason, [bool]$Retrieved = $false) {
  $class = $null
  try {
    $reg = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
    if ($null -ne $reg -and $Key -and $reg.ContainsKey($Key)) { $class = [string]$reg[$Key] }
  } catch { }
  $entry = @{ requester = 'owner-gui'; key = $Key; class = $class; action = $Action;
              decision = if ($Result -eq 'blocked') { 'blocked' } else { 'allow' };
              reason = $Reason; result = $Result; retrieved = $Retrieved }
  Write-WorfAudit -AuditLog $script:WorfGuiPaths.AuditLog -Entry $entry
}

# ------------------------------------------------------------ pure helpers

function Test-WorfGuiKeyName([string]$Key) {
  if (-not $Key) { return $false }
  return ($Key -cmatch '^[A-Z][A-Z0-9_]{2,63}$')
}

function Test-WorfGuiTotpEntry([string]$Key, [string]$Class) {
  # A one-time-code seed entry (US-DS-21 TOTP addendum): identified by
  # the 'totp' data class or the seed key convention <LABEL>_TOTP. Seeds
  # are never displayed and never revealed - see the reveal guard and
  # Get-WorfGuiTotpCode.
  if ($Class -eq 'totp') { return $true }
  if ($Key -and $Key -match '_TOTP$') { return $true }
  return $false
}

function Get-WorfClassDrift {
  # Keys present in both maps whose class differs - the set a registry
  # rebuild changed and the caller must restore. Names/classes only.
  param([hashtable]$Before, [hashtable]$After)
  $drift = @()
  if ($null -eq $Before -or $null -eq $After) { return $drift }
  foreach ($k in $Before.Keys) {
    if ($After.ContainsKey($k) -and [string]$After[$k] -ne [string]$Before[$k]) { $drift += $k }
  }
  return $drift
}

function Get-WorfGuiMetadataKey([string]$Key) {
  # The metadata-inventory key that describes a vault key, following the
  # registry's own precedent (WYZE_PASSWORD -> WYZE_LOGIN).
  if ($Key -match '_PASSWORD$') { return ($Key -replace '_PASSWORD$', '_LOGIN') }
  return ($Key + '_LOGIN')
}

# ------------------------------------------------------------ service access

$script:WorfGuiTokens = $null
function Get-WorfGuiTokens {
  if ($null -eq $script:WorfGuiTokens) {
    $script:WorfGuiTokens = Read-AgeEnvFile -Path $script:WorfGuiPaths.TokensAge -KeyFile $AgeKeyFile
  }
  return $script:WorfGuiTokens
}

function Invoke-WorfLoopbackJson([string]$Method, [string]$Url, [string]$Token, [string]$BodyJson, [int]$TimeoutMs) {
  # Raw loopback HTTP with the proxy explicitly disabled. In the
  # scheduled-task session, Invoke-RestMethod's default proxy
  # auto-detection stalls on 127.0.0.1 calls and wedges this GUI's
  # single-threaded request loop (root-caused Dec 8, 2026: the first
  # authenticated API call hung past every client timeout while every
  # handler function answered in milliseconds standalone).
  $req = [System.Net.HttpWebRequest]::Create($Url)
  $req.Method = $Method
  $req.Proxy = $null
  $req.Timeout = $TimeoutMs
  $req.ReadWriteTimeout = $TimeoutMs
  if ($Token) { $req.Headers['X-Worf-Token'] = $Token }
  if ($BodyJson) {
    $bytes = [Text.Encoding]::UTF8.GetBytes($BodyJson)
    $req.ContentType = 'application/json'
    $req.ContentLength = $bytes.Length
    $s = $req.GetRequestStream(); $s.Write($bytes, 0, $bytes.Length); $s.Close()
  }
  try { $resp = $req.GetResponse() }
  catch [System.Net.WebException] {
    $resp = $_.Exception.Response
    if ($null -eq $resp) { throw }
  }
  $sr = New-Object IO.StreamReader($resp.GetResponseStream())
  $raw = $sr.ReadToEnd(); $sr.Close()
  if (-not $raw) { return $null }
  return ($raw | ConvertFrom-Json)
}

function Invoke-WorfServiceRequest([hashtable]$BodyObj) {
  $tokens = Get-WorfGuiTokens
  if ($null -eq $tokens) { return @{ receipt = 'blocked'; reason = 'tokens_unavailable' } }
  $token = [string]$tokens['WORF_OWNER_TOKEN']
  try {
    $resp = Invoke-WorfLoopbackJson 'POST' "http://127.0.0.1:$($script:StewardPort)/request" $token ($BodyObj | ConvertTo-Json -Compress) 60000
    if ($null -eq $resp) { return @{ receipt = 'blocked'; reason = 'service_unreachable' } }
    return $resp
  } catch {
    return @{ receipt = 'blocked'; reason = 'service_unreachable' }
  }
}

function Test-WorfStewardHealth {
  try {
    return Invoke-WorfLoopbackJson 'GET' "http://127.0.0.1:$($script:StewardPort)/health" $null $null 5000
  } catch { return $null }
}

function Restart-WorfStewardService {
  try {
    Stop-ScheduledTask -TaskName $script:StewardTaskName -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    Start-ScheduledTask -TaskName $script:StewardTaskName -ErrorAction Stop
    for ($i = 0; $i -lt 10; $i++) {
      Start-Sleep -Seconds 2
      if ($null -ne (Test-WorfStewardHealth)) { return $true }
    }
    return $false
  } catch { return $false }
}

function Invoke-WorfChildScript([string]$Path, [string[]]$ChildArgs) {
  # NOTE: the parameter is $ChildArgs, never $Args - a parameter
  # named $Args collides with PowerShell's automatic $args variable
  # and the caller's arguments silently never reach the child
  # (root-caused Dec 9, 2026: the registry rebuild child ran without
  # its -Force switch while an inline copy of the same code worked).
  # Child-process invocation for scripts that end with exit
  # (worf-init-registry.ps1, worf-set-class.ps1, worf-import-export.ps1),
  # via System.Diagnostics.Process with an explicitly built argument
  # string and async stream reads. Two simpler patterns failed on
  # this machine (root-caused Dec 8-9, 2026): a captured pipeline
  # child can sit idle indefinitely, and Start-Process mangles the
  # argument list (a trailing -Force switch never reached the child,
  # so the registry "rebuild" silently did nothing) and can leave
  # ExitCode $null after the process exits. Bounded by a hard
  # timeout so a stuck child can never wedge the GUI's
  # single-threaded loop forever.
  $argText = '-NoProfile -ExecutionPolicy Bypass -File "' + $Path + '"'
  foreach ($a in $ChildArgs) {
    # Switches and parameter names stay bare: a QUOTED "-Force" is
    # bound by the child as a positional string value (to the first
    # positional parameter), not as the switch - the rebuild child
    # kept reporting "use -Force" while being passed one (root-caused
    # Dec 9, 2026). Only whitespace-bearing values are quoted.
    if ($a -match '\s' -and -not $a.StartsWith('-')) { $argText += ' "' + $a + '"' }
    else { $argText += ' ' + $a }
  }
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = 'powershell'
  $psi.Arguments = $argText
  $psi.UseShellExecute = $false
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.CreateNoWindow = $true
  $p = [System.Diagnostics.Process]::Start($psi)
  $stdoutTask = $p.StandardOutput.ReadToEndAsync()
  $stderrTask = $p.StandardError.ReadToEndAsync()
  if (-not $p.WaitForExit(120000)) {
    try { $p.Kill() } catch { }
    return @{ Output = 'child process timed out'; ExitCode = 124 }
  }
  $p.WaitForExit()
  return @{ Output = ([string]$stdoutTask.Result + [string]$stderrTask.Result); ExitCode = $p.ExitCode }
}

function Invoke-WorfVaultSet([string]$Key, [string]$Value) {
  # In-process, the same pattern worf-import-export.ps1 uses for this
  # script: set-secret.ps1 has no exit statement, and running it as a
  # captured child process stalls on this machine (root-caused
  # Dec 8, 2026 - the child sat idle for minutes while the identical
  # in-process call completes in milliseconds). The steward helpers
  # that DO end with exit (init-registry, set-class, import) stay on
  # the child-process path above.
  $null = & $script:SetSecretPath -Name $Key -Value $Value
  return $true
}

function Invoke-WorfVaultGet([string]$Key) {
  # get-secret.ps1 answers a missing key with a terminating error;
  # caught here and reported as absence.
  try { $v = & $script:GetSecretPath $Key } catch { return $null }
  if ($null -eq $v) { return $null }
  return [string]$v
}

function Rebuild-WorfRegistryPreservingClasses {
  # The proven intake (Register-WorfWyze): rebuild from vault key names,
  # then restore any class the rebuild's defaults changed, through the
  # governed class helper. Returns $true when the rebuild ran.
  $before = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  $r = Invoke-WorfChildScript $script:InitRegistryPath @('-Force')
  if ($r.ExitCode -ne 0) { return $false }
  $after = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  foreach ($k in @(Get-WorfClassDrift -Before $before -After $after)) {
    $null = Invoke-WorfChildScript $script:SetClassPath @('-Key', $k, '-Class', [string]$before[$k])
  }
  return $true
}

# ------------------------------------------------------------ metadata store

function Get-WorfGuiMetadataEntries {
  $resp = Invoke-WorfServiceRequest @{ action = 'list_inventory' }
  if ($resp.receipt -ne 'done') { return @() }
  return @($resp.registered_entries)
}

function Register-WorfGuiMetadata([string]$Key, [string]$Class, [string]$Name, [string]$Account, [string]$Location) {
  $metaKey = Get-WorfGuiMetadataKey $Key
  $loc = if ($Location) { $Location } else { "Desktop agent vault (key $Key)" }
  $resp = Invoke-WorfServiceRequest @{
    action = 'register_inventory_entry'; key = $metaKey; class = $Class
    name = $Name; account = $Account; location = $loc
    basis = 'owner'; basis_subject = 'Jesse Stay'; jurisdiction = 'US'
  }
  return $resp
}

function Update-WorfGuiMetadata([string]$Key, [string]$Name, [string]$Account, [string]$Location) {
  # Update through Worf's own inventory writer (worf-common.ps1), never a
  # hand edit of the store file. Returns 'updated', 'registered', or a
  # blocked reason.
  $metaKey = Get-WorfGuiMetadataKey $Key
  $paths = $script:WorfGuiPaths
  if (-not (Test-Path $paths.MetadataInventory)) {
    $reg0 = Read-WorfRegistry -Path $paths.Registry
    $class0 = if ($null -ne $reg0 -and $reg0.ContainsKey($Key)) { [string]$reg0[$Key] } else { 'logins' }
    $r = Register-WorfGuiMetadata $Key $class0 $Name $Account $Location
    if ($r.receipt -eq 'done') { return 'registered' }
    return [string]$r.reason
  }
  $inv = Read-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile
  if ($null -eq $inv) { return 'metadata_unavailable' }
  $entry = $null
  foreach ($e in @($inv.entries)) { if ($e.key -eq $metaKey -or $e.key -eq $Key) { $entry = $e; break } }
  if ($null -eq $entry) {
    $reg = Read-WorfRegistry -Path $paths.Registry
    $class = if ($null -ne $reg -and $reg.ContainsKey($Key)) { [string]$reg[$Key] } else { 'logins' }
    $r = Register-WorfGuiMetadata $Key $class $Name $Account $Location
    if ($r.receipt -eq 'done') { return 'registered' }
    return [string]$r.reason
  }
  if ($Name)    { $entry.name = $Name }
  if ($Account) { $entry.account = $Account }
  if ($Location) { $entry.location = $Location }
  $w = Write-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile -Inventory $inv
  if ($w.ok) { return 'updated' }
  return [string]$w.reason
}

function Remove-WorfGuiMetadata([string]$Key) {
  $metaKey = Get-WorfGuiMetadataKey $Key
  $paths = $script:WorfGuiPaths
  if (-not (Test-Path $paths.MetadataInventory)) { return $true }
  $inv = Read-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile
  if ($null -eq $inv) { return $false }
  $kept = @($inv.entries | Where-Object { $_.key -ne $metaKey -and $_.key -ne $Key })
  if ($kept.Count -eq @($inv.entries).Count) { return $true }
  $inv.entries = $kept
  $w = Write-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile -Inventory $inv
  return $w.ok
}

# ------------------------------------------------------------ entry operations

function Get-WorfGuiEntries {
  $registry = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  if ($null -eq $registry) { return @{ receipt = 'blocked'; reason = 'registry_unavailable' } }
  $vault = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
  $vaultNames = @{}
  if ($null -ne $vault) { foreach ($k in $vault.Keys) { $vaultNames[$k] = $true }; $vault = $null }
  $metaEntries = @(Get-WorfGuiMetadataEntries)
  $consumed = @{}
  $entries = @()
  foreach ($k in ($registry.Keys | Sort-Object)) {
    $meta = $null
    $metaKey = Get-WorfGuiMetadataKey $k
    foreach ($e in $metaEntries) {
      if (($e.key -eq $metaKey -or $e.key -eq $k) -and -not $consumed.ContainsKey([string]$e.key)) { $meta = $e; $consumed[[string]$e.key] = $true; break }
    }
    $inVault = $vaultNames.ContainsKey($k)
    $entries += [pscustomobject]@{
      key = $k; class = [string]$registry[$k]; invault = $inVault
      totp = (Test-WorfGuiTotpEntry $k ([string]$registry[$k]))
      present = ($inVault -or $null -ne $meta)
      metadata = if ($null -ne $meta) { [pscustomobject]@{ name = $meta.name; account = $meta.account; location = $meta.location; status = $meta.status } } else { $null }
    }
  }
  foreach ($e in $metaEntries) {
    if ($consumed.ContainsKey([string]$e.key)) { continue }
    if ($registry.ContainsKey([string]$e.key)) { continue }
    $entries += [pscustomobject]@{
      key = [string]$e.key; class = [string]$e.class; invault = $false; present = $true
      totp = (Test-WorfGuiTotpEntry ([string]$e.key) ([string]$e.class))
      metadata = [pscustomobject]@{ name = $e.name; account = $e.account; location = $e.location; status = $e.status }
    }
  }
  return @{ receipt = 'done'; entries = $entries }
}

function Add-WorfGuiEntry([string]$Key, [string]$Class, [string]$Value, [string]$Name, [string]$Account, [string]$Location) {
  if (-not (Test-WorfFeatureEnabled -Root $Root -Feature 'register_at_use')) {
    Write-GuiAudit 'gui_add' $Key 'blocked' 'feature_disabled'
    return @{ receipt = 'blocked'; reason = 'feature_disabled'; key = $Key }
  }
  if (-not (Test-WorfGuiKeyName $Key)) {
    Write-GuiAudit 'gui_add' $Key 'blocked' 'invalid_key'
    return @{ receipt = 'blocked'; reason = 'invalid_key'; key = $Key }
  }
  $policy = Get-Content $script:WorfGuiPaths.Policy -Raw | ConvertFrom-Json
  if ($policy.classes -notcontains $Class) {
    Write-GuiAudit 'gui_add' $Key 'blocked' 'unknown_class'
    return @{ receipt = 'blocked'; reason = 'unknown_class'; key = $Key }
  }
  $registry = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  if ($null -ne $registry -and $registry.ContainsKey($Key)) {
    Write-GuiAudit 'gui_add' $Key 'blocked' 'already_registered'
    return @{ receipt = 'blocked'; reason = 'already_registered'; key = $Key }
  }
  $null = Invoke-WorfVaultSet $Key $Value
  $Value = $null
  $rebuilt = Rebuild-WorfRegistryPreservingClasses
  if (-not $rebuilt) {
    # One retry: the rebuild child can lose a file contention race
    # on a busy machine (observed Dec 8-9, 2026 under concurrent
    # builds); a single retry separates a real failure from a race.
    Start-Sleep -Seconds 3
    $rebuilt = Rebuild-WorfRegistryPreservingClasses
  }
  if (-not $rebuilt) {
    Write-GuiAudit 'gui_add' $Key 'blocked' 'registry_rebuild_failed'
    return @{ receipt = 'blocked'; reason = 'registry_rebuild_failed'; key = $Key }
  }
  $after = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  if ($null -eq $after -or -not $after.ContainsKey($Key)) {
    # The vault write can settle after the first rebuild enumerated
    # the vault (observed under load Dec 8, 2026: the key was stored
    # but the first rebuild's registry lacked it). One retry makes
    # the add self-healing instead of reporting a false failure.
    Start-Sleep -Seconds 2
    $null = Rebuild-WorfRegistryPreservingClasses
    $after = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  }
  if ($null -ne $after -and [string]$after[$Key] -ne $Class) {
    $null = Invoke-WorfChildScript $script:SetClassPath @('-Key', $Key, '-Class', $Class)
  }
  if ($Account -or $Location -or $Name) {
    $null = Register-WorfGuiMetadata $Key $Class $Name $Account $Location
  }
  if (-not (Restart-WorfStewardService)) {
    Write-GuiAudit 'gui_add' $Key 'blocked' 'service_restart_failed'
    return @{ receipt = 'blocked'; reason = 'service_restart_failed'; key = $Key }
  }
  $proof = $null
  for ($attempt = 0; $attempt -lt 3; $attempt++) {
    if ($attempt -gt 0) { Start-Sleep -Seconds 3 }
    $proof = Invoke-WorfServiceRequest @{ action = 'presence_check'; key = $Key }
    if ($proof.receipt -eq 'done' -and $proof.present -eq $true) { break }
  }
  if ($proof.receipt -ne 'done' -or $proof.present -ne $true) {
    Write-GuiAudit 'gui_add' $Key 'blocked' 'presence_unproven'
    return @{ receipt = 'blocked'; reason = 'presence_unproven'; key = $Key }
  }
  Write-GuiAudit 'gui_add' $Key 'done' 'ok'
  return @{ receipt = 'done'; key = $Key; class = $Class; present = $true }
}

function Edit-WorfGuiEntryValue([string]$Key, [string]$Value) {
  $registry = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  if ($null -eq $registry -or -not $registry.ContainsKey($Key)) {
    Write-GuiAudit 'gui_edit_value' $Key 'blocked' 'unregistered_key'
    return @{ receipt = 'blocked'; reason = 'unregistered_key'; key = $Key }
  }
  $len = $Value.Length
  $null = Invoke-WorfVaultSet $Key $Value
  $Value = $null
  $readBack = Invoke-WorfVaultGet $Key
  $ok = ($null -ne $readBack -and $readBack.Length -eq $len)
  $readBack = $null
  if (-not $ok) {
    Write-GuiAudit 'gui_edit_value' $Key 'blocked' 'verify_failed'
    return @{ receipt = 'blocked'; reason = 'verify_failed'; key = $Key }
  }
  Write-GuiAudit 'gui_edit_value' $Key 'done' 'ok'
  return @{ receipt = 'done'; key = $Key }
}

function Edit-WorfGuiEntryMeta([string]$Key, [string]$Class, [string]$Name, [string]$Account, [string]$Location) {
  $registry = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  if ($null -eq $registry -or -not $registry.ContainsKey($Key)) {
    Write-GuiAudit 'gui_edit_meta' $Key 'blocked' 'unregistered_key'
    return @{ receipt = 'blocked'; reason = 'unregistered_key'; key = $Key }
  }
  if ($Class) {
    $r = Invoke-WorfChildScript $script:SetClassPath @('-Key', $Key, '-Class', $Class)
    $j = $null; try { $j = $r.Output | ConvertFrom-Json } catch { }
    if ($null -eq $j -or $j.receipt -ne 'done') {
      $reason = if ($null -ne $j) { [string]$j.reason } else { 'class_update_failed' }
      Write-GuiAudit 'gui_edit_meta' $Key 'blocked' $reason
      return @{ receipt = 'blocked'; reason = $reason; key = $Key }
    }
    if (-not (Restart-WorfStewardService)) {
      Write-GuiAudit 'gui_edit_meta' $Key 'blocked' 'service_restart_failed'
      return @{ receipt = 'blocked'; reason = 'service_restart_failed'; key = $Key }
    }
  }
  if ($Name -or $Account -or $Location) {
    $u = Update-WorfGuiMetadata $Key $Name $Account $Location
    if ($u -ne 'updated' -and $u -ne 'registered') {
      Write-GuiAudit 'gui_edit_meta' $Key 'blocked' $u
      return @{ receipt = 'blocked'; reason = $u; key = $Key }
    }
  }
  Write-GuiAudit 'gui_edit_meta' $Key 'done' 'ok'
  return @{ receipt = 'done'; key = $Key }
}

function Remove-WorfGuiEntry([string]$Key, [bool]$Confirm) {
  if (-not $Confirm) {
    Write-GuiAudit 'gui_delete' $Key 'blocked' 'confirmation_required'
    return @{ receipt = 'blocked'; reason = 'confirmation_required'; key = $Key }
  }
  $registry = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  if ($null -eq $registry -or -not $registry.ContainsKey($Key)) {
    Write-GuiAudit 'gui_delete' $Key 'blocked' 'unregistered_key'
    return @{ receipt = 'blocked'; reason = 'unregistered_key'; key = $Key }
  }
  $out = & $script:RemoveSecretPath -Name $Key | Out-String
  if ($out -notmatch 'removed:') {
    Write-GuiAudit 'gui_delete' $Key 'blocked' 'vault_key_absent'
    return @{ receipt = 'blocked'; reason = 'vault_key_absent'; key = $Key }
  }
  $null = Remove-WorfGuiMetadata $Key
  if (-not (Rebuild-WorfRegistryPreservingClasses)) {
    Write-GuiAudit 'gui_delete' $Key 'blocked' 'registry_rebuild_failed'
    return @{ receipt = 'blocked'; reason = 'registry_rebuild_failed'; key = $Key }
  }
  if (-not (Restart-WorfStewardService)) {
    Write-GuiAudit 'gui_delete' $Key 'blocked' 'service_restart_failed'
    return @{ receipt = 'blocked'; reason = 'service_restart_failed'; key = $Key }
  }
  $proof = $null
  for ($attempt = 0; $attempt -lt 3; $attempt++) {
    if ($attempt -gt 0) { Start-Sleep -Seconds 3 }
    $proof = Invoke-WorfServiceRequest @{ action = 'presence_check'; key = $Key }
    if ($proof.present -ne $true) { break }
  }
  if ($proof.present -eq $true) {
    Write-GuiAudit 'gui_delete' $Key 'blocked' 'presence_unproven'
    return @{ receipt = 'blocked'; reason = 'presence_unproven'; key = $Key }
  }
  Write-GuiAudit 'gui_delete' $Key 'done' 'ok'
  return @{ receipt = 'done'; key = $Key }
}

function Reveal-WorfGuiEntryValue([string]$Key) {
  # The one place a value leaves the vault for the GUI: read through the
  # vault's own read path, returned once to the owner's browser on this
  # machine, audited as metadata only, never logged.
  # TOTP seeds are refused here, before any vault read: a seed is never
  # displayed, anywhere, ever (US-DS-21 TOTP addendum).
  $reg = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  $cls = if ($null -ne $reg -and $reg.ContainsKey($Key)) { [string]$reg[$Key] } else { $null }
  if (Test-WorfGuiTotpEntry $Key $cls) {
    Write-GuiAudit 'gui_reveal' $Key 'blocked' 'totp_seed_not_revealable'
    return @{ receipt = 'blocked'; reason = 'totp_seed_not_revealable'; key = $Key }
  }
  $value = Invoke-WorfVaultGet $Key
  if ([string]::IsNullOrEmpty([string]$value)) {
    Write-GuiAudit 'gui_reveal' $Key 'blocked' 'vault_key_absent'
    return @{ receipt = 'blocked'; reason = 'vault_key_absent'; key = $Key }
  }
  Write-GuiAudit 'gui_reveal' $Key 'done' 'ok' $true
  return @{ receipt = 'done'; key = $Key; value = [string]$value }
}

function Get-WorfGuiTotpCode([string]$Key) {
  # Ask the steward service for the current one-time code (the totp_code
  # action, a separate build). The code is returned to the owner's
  # browser for live display ONLY: it is never written to the audit log,
  # the GUI log, or any file - the audit line below is metadata only.
  $reg = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  $cls = if ($null -ne $reg -and $reg.ContainsKey($Key)) { [string]$reg[$Key] } else { $null }
  if (-not (Test-WorfGuiTotpEntry $Key $cls)) {
    Write-GuiAudit 'gui_totp_code' $Key 'blocked' 'not_totp_entry'
    return @{ receipt = 'blocked'; reason = 'not_totp_entry'; key = $Key }
  }
  $resp = Invoke-WorfServiceRequest @{ action = 'totp_code'; key = $Key }
  if ($resp.receipt -ne 'done') {
    $reason = if ($resp.reason) { [string]$resp.reason } else { 'totp_unavailable' }
    Write-GuiAudit 'gui_totp_code' $Key 'blocked' $reason
    return @{ receipt = 'blocked'; reason = $reason; key = $Key }
  }
  $remaining = $null
  foreach ($f in @('seconds_remaining', 'secondsRemaining', 'remaining')) {
    if ($resp.PSObject.Properties.Name -contains $f) { $remaining = [int]$resp.$f; break }
  }
  Write-GuiAudit 'gui_totp_code' $Key 'done' 'ok'
  return @{ receipt = 'done'; key = $Key; code = [string]$resp.code; seconds_remaining = $remaining }
}

function Invoke-WorfGuiImport([string]$Path, [bool]$DryRun) {
  $action = if ($DryRun) { 'gui_import_dryrun' } else { 'gui_import_run' }
  if (-not (Test-WorfFeatureEnabled -Root $Root -Feature 'export_import')) {
    Write-GuiAudit $action $null 'blocked' 'feature_disabled'
    return @{ receipt = 'blocked'; reason = 'feature_disabled' }
  }
  if (-not $Path -or -not (Test-Path $Path) -or (Test-Path $Path -PathType Container)) {
    Write-GuiAudit $action $null 'blocked' 'file_not_found'
    return @{ receipt = 'blocked'; reason = 'file_not_found' }
  }
  if (-not (Test-Path $script:ImportPath)) {
    Write-GuiAudit $action $null 'blocked' 'import_unavailable'
    return @{ receipt = 'blocked'; reason = 'import_unavailable' }
  }
  $importArgs = @('-Path', $Path)
  if ($DryRun) { $importArgs += '-DryRun' }
  $r = Invoke-WorfChildScript $script:ImportPath $importArgs
  Write-GuiAudit $action $null 'done' 'ok'
  return @{ receipt = 'done'; output = $r.Output.Trim(); exitCode = $r.ExitCode }
}

function Get-WorfGuiGuidedExportState([string[]]$Lines) {
  # Pure state derivation over the guided export's progress lines
  # (US-DS-21 guided-export addendum). The flow's furthest state wins:
  # waiting-for-authentication -> file-detected -> imported -> completed
  # (the plaintext export destroyed).
  if (-not $Lines -or $Lines.Count -eq 0) { return 'not-started' }
  $text = ($Lines -join "`n")
  if ($text -match '(?i)destroyed|shredded') { return 'completed' }
  if ($text -match '(?i)\bimported\b') { return 'imported' }
  if ($text -match '(?i)detected|export file (found|saved)|file saved') { return 'file-detected' }
  if ($text -match '(?i)waiting|authenticat') { return 'waiting-for-authentication' }
  return 'running'
}

function Test-WorfGuiGuidedExportAvailable {
  if (Test-Path $script:GuidedExportPath) { return $true }
  try {
    $policyPath = Join-Path $Root 'state\policy.json'
    if (Test-Path $policyPath) {
      $policy = Get-Content $policyPath -Raw | ConvertFrom-Json
      if (@($policy.actions) -contains 'guided_export') { return $true }
    }
  } catch { }
  return $false
}

function Start-WorfGuiGuidedExport {
  # Invokes the guided Brave export build (separate build): its script
  # when present, detached so the page can poll progress; otherwise the
  # steward service's guided_export action. The GUI never drives Brave
  # itself and never touches the Windows credential prompt - that step
  # is the owner's, by design.
  if (-not (Test-WorfFeatureEnabled -Root $Root -Feature 'export_import')) {
    Write-GuiAudit 'gui_guided_export' $null 'blocked' 'feature_disabled'
    return @{ receipt = 'blocked'; reason = 'feature_disabled' }
  }
  if (Test-Path $script:GuidedExportPath) {
    New-Item -ItemType Directory -Force -Path (Split-Path $script:GuidedExportOut -Parent) | Out-Null
    Remove-Item $script:GuidedExportOut, $script:GuidedExportErr -Force -ErrorAction SilentlyContinue
    $proc = Start-Process powershell -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $script:GuidedExportPath) `
      -RedirectStandardOutput $script:GuidedExportOut -RedirectStandardError $script:GuidedExportErr `
      -WindowStyle Hidden -PassThru
    Write-GuiAudit 'gui_guided_export' $null 'done' 'started'
    return @{ receipt = 'done'; state = 'started'; pid = $proc.Id }
  }
  try {
    $resp = Invoke-WorfServiceRequest @{ action = 'guided_export' }
    if ($resp.receipt -eq 'done') {
      Write-GuiAudit 'gui_guided_export' $null 'done' 'started'
      $st = if ($resp.state) { [string]$resp.state } else { 'started' }
      return @{ receipt = 'done'; state = $st }
    }
  } catch { }
  Write-GuiAudit 'gui_guided_export' $null 'blocked' 'guided_export_unavailable'
  return @{ receipt = 'blocked'; reason = 'guided_export_unavailable' }
}

function Get-WorfGuiGuidedExportStatus {
  $lines = @()
  if (Test-Path $script:GuidedExportOut) { $lines += @(Get-Content $script:GuidedExportOut -Tail 40 | ForEach-Object { [string]$_ }) }
  if (Test-Path $script:GuidedExportErr) { $lines += @(Get-Content $script:GuidedExportErr -Tail 10 | ForEach-Object { [string]$_ }) }
  $available = Test-WorfGuiGuidedExportAvailable
  $state = Get-WorfGuiGuidedExportState $lines
  if ($state -eq 'not-started') { $state = if ($available) { 'ready' } else { 'not-live' } }
  return @{ receipt = 'done'; available = [bool]$available; state = $state; lines = $lines }
}

function Get-WorfGuiSetup {
  $done = $false; $choice = $null
  if (Test-Path $script:SetupStatePath) {
    try {
      $s = Get-Content $script:SetupStatePath -Raw | ConvertFrom-Json
      $done = ($s.completed -eq $true); $choice = $s.guided_export_on_setup
    } catch { }
  }
  return @{ receipt = 'done'; completed = [bool]$done; guided_export_on_setup = $choice;
            guided_export_available = [bool](Test-WorfGuiGuidedExportAvailable) }
}

function Complete-WorfGuiSetup([bool]$RunGuidedExport) {
  # First-run setup completion (US-DS-21 setup-checkbox addendum). The
  # guided-export checkbox is OPT-IN and unchecked by default: finishing
  # setup must never surprise the owner with a browser flow that ends in
  # a Windows password prompt he did not just agree to. The "Export from
  # Brave" button stays one click away in the GUI either way.
  $state = @{ completed = $true; guided_export_on_setup = [bool]$RunGuidedExport;
              completed_at = (Get-Date).ToUniversalTime().ToString('o') }
  $tmp = $script:SetupStatePath + '.tmp'
  ($state | ConvertTo-Json) | Set-Content -Path $tmp -Encoding UTF8
  Move-Item -Force $tmp $script:SetupStatePath
  Write-GuiAudit 'gui_setup_complete' $null 'done' 'ok'
  $guided = $null
  if ($RunGuidedExport) { $guided = Start-WorfGuiGuidedExport }
  return @{ receipt = 'done'; completed = $true; guided_export = $guided }
}

function Read-WorfGuiClientsRaw {
  # The authorized-clients store belongs to the MCP build (US-DS-21
  # Authorized AIs addendum): it creates the store and issues each AI's
  # credential from Worf's token store. The GUI reads and updates
  # records in that store; it never creates the store and never
  # handles a credential value. Returns $null when the store is
  # absent or unreadable.
  if (-not (Test-Path $script:ClientsPath)) { return $null }
  try {
    $parsed = Get-Content $script:ClientsPath -Raw | ConvertFrom-Json
    # Comma-wrapped returns: a bare empty array would enumerate to
    # "no output" and callers would mistake an empty store for an
    # absent one.
    if ($parsed -is [System.Array]) { return ,@($parsed) }
    if ($null -ne $parsed.clients) { return ,@($parsed.clients) }
    return ,@()
  } catch { return $null }
}

function Save-WorfGuiClients([object[]]$Clients) {
  $tmp = $script:ClientsPath + '.tmp'
  (@{ clients = $Clients } | ConvertTo-Json -Depth 6) | Set-Content -Path $tmp -Encoding UTF8
  Move-Item -Force $tmp $script:ClientsPath
}

function Protect-WorfGuiClientRecord($Rec) {
  # Project to display-safe fields only: even if a store record ever
  # carries credential material, this panel never forwards it.
  return @{
    id = [string]$Rec.id; name = [string]$Rec.name; tier = [string]$Rec.tier
    status = [string]$Rec.status; issued_at = [string]$Rec.issued_at; last_used = [string]$Rec.last_used
  }
}

function Get-WorfGuiClients {
  $raw = Read-WorfGuiClientsRaw
  if ($null -eq $raw) { return @{ receipt = 'done'; available = $false; clients = @() } }
  return @{ receipt = 'done'; available = $true; clients = @($raw | ForEach-Object { Protect-WorfGuiClientRecord $_ }) }
}

function Add-WorfGuiClient([string]$Name, [string]$Tier) {
  if (-not $Name) { return @{ receipt = 'blocked'; reason = 'name_required' } }
  if (@('standard', 'owner') -notcontains $Tier) { return @{ receipt = 'blocked'; reason = 'unknown_tier' } }
  $raw = Read-WorfGuiClientsRaw
  if ($null -eq $raw) {
    Write-GuiAudit 'gui_client_add' $null 'blocked' 'clients_store_unavailable'
    return @{ receipt = 'blocked'; reason = 'clients_store_unavailable' }
  }
  $id = 'ai-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
  $rec = [pscustomobject]@{ id = $id; name = $Name; tier = $Tier; status = 'active';
                            issued_at = (Get-Date).ToUniversalTime().ToString('o'); last_used = $null }
  Save-WorfGuiClients (@($raw) + @($rec))
  Write-GuiAudit 'gui_client_add' $id 'done' 'ok'
  return @{ receipt = 'done'; client = Protect-WorfGuiClientRecord $rec }
}

function Revoke-WorfGuiClient([string]$Id) {
  $raw = Read-WorfGuiClientsRaw
  if ($null -eq $raw) { return @{ receipt = 'blocked'; reason = 'clients_store_unavailable' } }
  $found = $false
  foreach ($r in $raw) {
    if ([string]$r.id -eq $Id) {
      $r | Add-Member -NotePropertyName status -NotePropertyValue 'revoked' -Force
      $r | Add-Member -NotePropertyName revoked_at -NotePropertyValue (Get-Date).ToUniversalTime().ToString('o') -Force
      $found = $true
    }
  }
  if (-not $found) { return @{ receipt = 'blocked'; reason = 'unknown_client' } }
  Save-WorfGuiClients @($raw)
  Write-GuiAudit 'gui_client_revoke' $Id 'done' 'ok'
  return @{ receipt = 'done'; id = $Id }
}

function Get-WorfGuiStatus {
  $health = Test-WorfStewardHealth
  for ($attempt = 0; $attempt -lt 2 -and $null -eq $health; $attempt++) {
    Start-Sleep -Seconds 2
    $health = Test-WorfStewardHealth
  }
  $registry = Read-WorfRegistry -Path $script:WorfGuiPaths.Registry
  $keyCount = if ($null -ne $registry) { $registry.Count } else { 0 }
  $features = Get-WorfFeatureState -Root $Root
  $auditTail = @()
  if (Test-Path $script:WorfGuiPaths.AuditLog) {
    # Cast to plain strings: Get-Content output objects carry provider
    # properties (PSPath/PSDrive/PSProvider), and ConvertTo-Json on
    # them explodes into the provider object graph and never returns
    # (root-caused Dec 8, 2026 - every authenticated API call hung).
    $auditTail = @(Get-Content $script:WorfGuiPaths.AuditLog -Tail 12 | ForEach-Object { [string]$_ })
  }
  return @{
    receipt = 'done'
    steward = if ($null -ne $health) { @{ status = $health.status; version = $health.version } } else { @{ status = 'unreachable'; version = $null } }
    keyCount = $keyCount
    features = @{ fill_on_desktop = [bool]$features.fill_on_desktop; export_import = [bool]$features.export_import; register_at_use = [bool]$features.register_at_use }
    auditTail = $auditTail
  }
}

# ------------------------------------------------------------ launch key

function Get-WorfGuiKeyPath { return (Join-Path $Root 'state\gui-key.age') }

function Ensure-WorfGuiLaunchKey {
  # The launch key lives age-encrypted like every Worf store; the opener
  # script decrypts it in the owner's session. Generated once, in memory
  # here, never printed or logged.
  $path = Get-WorfGuiKeyPath
  if (-not (Test-Path $path)) {
    $recipient = Get-WorfAgeRecipient -KeyFile $AgeKeyFile
    if (-not $recipient) { return $null }
    $bytes = New-Object byte[] 24
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $key = ($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
    $age = Get-AgeExe
    $tmp = Join-Path $env:TEMP ('worf-gui-key-' + [guid]::NewGuid().ToString('N') + '.tmp')
    try {
      Set-Content -Path $tmp -Value "WORF_GUI_KEY=$key" -NoNewline -Encoding ascii
      & $age -r $recipient -o $path $tmp 2>$null
      if ($LASTEXITCODE -ne 0) { return $null }
    } finally {
      if (Test-Path $tmp) { Set-Content -Path $tmp -Value ('0' * 256) -NoNewline -Encoding ascii; Remove-Item $tmp -Force }
    }
  }
  $map = Read-AgeEnvFile -Path $path -KeyFile $AgeKeyFile
  if ($null -eq $map -or -not $map.ContainsKey('WORF_GUI_KEY')) { return $null }
  return [string]$map['WORF_GUI_KEY']
}

# ------------------------------------------------------------ HTTP plumbing

function Send-WorfGuiResponse($Stream, [int]$Code, [string]$ContentType, [string]$BodyText) {
  $reason = @{ 200 = 'OK'; 400 = 'Bad Request'; 401 = 'Unauthorized'; 404 = 'Not Found' }[$Code]
  if (-not $reason) { $reason = 'OK' }
  $bytes = [Text.Encoding]::UTF8.GetBytes($BodyText)
  $head = "HTTP/1.1 $Code $reason`r`nContent-Type: $ContentType`r`nContent-Length: $($bytes.Length)`r`nConnection: close`r`n`r`n"
  $hb = [Text.Encoding]::ASCII.GetBytes($head)
  $Stream.Write($hb, 0, $hb.Length)
  $Stream.Write($bytes, 0, $bytes.Length)
  $Stream.Flush()
}

function Send-WorfGuiJson($Stream, [int]$Code, $Obj) {
  Send-WorfGuiResponse $Stream $Code 'application/json' ($Obj | ConvertTo-Json -Compress -Depth 8)
}

function Read-WorfGuiRequest($Client) {
  $stream = $Client.GetStream()
  $stream.ReadTimeout = 5000
  $buf = New-Object byte[] 8192
  $ms = New-Object System.IO.MemoryStream
  $headerEnd = -1
  $total = 0
  while ($headerEnd -lt 0 -and $total -lt 262144) {
    $n = $stream.Read($buf, 0, $buf.Length)
    if ($n -le 0) { break }
    $ms.Write($buf, 0, $n)
    $total += $n
    $data = $ms.ToArray()
    for ($i = 0; $i -le $data.Length - 4; $i++) {
      if ($data[$i] -eq 13 -and $data[$i+1] -eq 10 -and $data[$i+2] -eq 13 -and $data[$i+3] -eq 10) { $headerEnd = $i + 4; break }
    }
  }
  if ($headerEnd -lt 0) { return $null }
  $data = $ms.ToArray()
  $headText = [Text.Encoding]::ASCII.GetString($data, 0, $headerEnd)
  $lines = $headText -split "`r`n"
  $parts = $lines[0] -split ' '
  $headers = @{}
  $contentLength = 0
  foreach ($line in $lines[1..($lines.Length - 1)]) {
    $c = $line.IndexOf(':')
    if ($c -gt 0) {
      $k = $line.Substring(0, $c).Trim().ToLower()
      $v = $line.Substring($c + 1).Trim()
      $headers[$k] = $v
      if ($k -eq 'content-length') { $contentLength = [int]$v }
    }
  }
  $bodyBytes = @()
  if ($contentLength -gt 0) {
    $have = $data.Length - $headerEnd
    if ($have -gt 0) { $bodyBytes = $data[$headerEnd..($data.Length - 1)] }
    while ($bodyBytes.Count -lt $contentLength) {
      $n = $stream.Read($buf, 0, [Math]::Min($buf.Length, $contentLength - $bodyBytes.Count))
      if ($n -le 0) { break }
      $bodyBytes += $buf[0..($n - 1)]
    }
  }
  $bodyText = ''
  if ($bodyBytes.Count -gt 0) { $bodyText = [Text.Encoding]::UTF8.GetString([byte[]]$bodyBytes) }
  $pathOnly = ([string]$parts[1]) -split '\?' | Select-Object -First 1
  return @{ Method = $parts[0]; Path = $pathOnly; Headers = $headers; Body = $bodyText; Stream = $stream }
}

function Test-WorfGuiAuth($Req) {
  if ($Req.Headers.ContainsKey('x-worf-token')) {
    $tokens = Get-WorfGuiTokens
    $role = Resolve-WorfRole -Token $Req.Headers['x-worf-token'] -Tokens $tokens
    return ($role -eq 'owner')
  }
  if ($Req.Headers.ContainsKey('x-worf-gui-key') -and $script:WorfGuiLaunchKey) {
    return (Test-TokenEqual $Req.Headers['x-worf-gui-key'] $script:WorfGuiLaunchKey)
  }
  return $false
}

function Get-BodyField($Body, [string]$Name) {
  if ($null -ne $Body -and $Body.PSObject.Properties.Name -contains $Name) { return $Body.$Name }
  return $null
}

function Invoke-WorfGuiRequest($Req) {
  $stream = $Req.Stream
  if ($Req.Method -eq 'GET' -and ($Req.Path -eq '/' -or $Req.Path -eq '/index.html')) {
    Send-WorfGuiResponse $stream 200 'text/html; charset=utf-8' (Get-WorfGuiPageHtml)
    return
  }
  if ($Req.Path -notlike '/api/*') {
    Send-WorfGuiJson $stream 404 @{ receipt = 'blocked'; reason = 'unknown_route' }
    return
  }
  if (-not (Test-WorfGuiAuth $Req)) {
    Send-WorfGuiJson $stream 401 @{ receipt = 'blocked'; reason = 'unauthenticated' }
    return
  }
  $body = $null
  if ($Req.Method -eq 'POST') {
    try { $body = $Req.Body | ConvertFrom-Json } catch { $body = $null }
    if ($null -eq $body) { Send-WorfGuiJson $stream 400 @{ receipt = 'blocked'; reason = 'malformed_request' }; return }
  }
  switch ("$($Req.Method) $($Req.Path)") {
    'GET /api/status'  { Send-WorfGuiJson $stream 200 (Get-WorfGuiStatus); return }
    'GET /api/entries' { Send-WorfGuiJson $stream 200 (Get-WorfGuiEntries); return }
    'POST /api/entries' {
      $r = Add-WorfGuiEntry ([string](Get-BodyField $body 'key')) ([string](Get-BodyField $body 'class')) `
             ([string](Get-BodyField $body 'value')) ([string](Get-BodyField $body 'name')) `
             ([string](Get-BodyField $body 'account')) ([string](Get-BodyField $body 'location'))
      Send-WorfGuiJson $stream 200 $r; return
    }
    'POST /api/entries/edit-value' {
      $r = Edit-WorfGuiEntryValue ([string](Get-BodyField $body 'key')) ([string](Get-BodyField $body 'value'))
      Send-WorfGuiJson $stream 200 $r; return
    }
    'POST /api/entries/edit-meta' {
      $r = Edit-WorfGuiEntryMeta ([string](Get-BodyField $body 'key')) ([string](Get-BodyField $body 'class')) `
             ([string](Get-BodyField $body 'name')) ([string](Get-BodyField $body 'account')) ([string](Get-BodyField $body 'location'))
      Send-WorfGuiJson $stream 200 $r; return
    }
    'POST /api/entries/delete' {
      $confirm = (Get-BodyField $body 'confirm') -eq $true
      $r = Remove-WorfGuiEntry ([string](Get-BodyField $body 'key')) $confirm
      Send-WorfGuiJson $stream 200 $r; return
    }
    'POST /api/entries/reveal' {
      $r = Reveal-WorfGuiEntryValue ([string](Get-BodyField $body 'key'))
      Send-WorfGuiJson $stream 200 $r; return
    }
    'POST /api/entries/totp-code' {
      $r = Get-WorfGuiTotpCode ([string](Get-BodyField $body 'key'))
      Send-WorfGuiJson $stream 200 $r; return
    }
    'POST /api/import/dryrun' {
      $r = Invoke-WorfGuiImport ([string](Get-BodyField $body 'path')) $true
      Send-WorfGuiJson $stream 200 $r; return
    }
    'POST /api/import/run' {
      $r = Invoke-WorfGuiImport ([string](Get-BodyField $body 'path')) $false
      Send-WorfGuiJson $stream 200 $r; return
    }
    'POST /api/import/guided-export' {
      $r = Start-WorfGuiGuidedExport
      Send-WorfGuiJson $stream 200 $r; return
    }
    'GET /api/import/guided-export/status' { Send-WorfGuiJson $stream 200 (Get-WorfGuiGuidedExportStatus); return }
    'GET /api/setup' { Send-WorfGuiJson $stream 200 (Get-WorfGuiSetup); return }
    'POST /api/setup/complete' {
      $r = Complete-WorfGuiSetup ((Get-BodyField $body 'runGuidedExport') -eq $true)
      Send-WorfGuiJson $stream 200 $r; return
    }
    'GET /api/clients' { Send-WorfGuiJson $stream 200 (Get-WorfGuiClients); return }
    'POST /api/clients' {
      $r = Add-WorfGuiClient ([string](Get-BodyField $body 'name')) ([string](Get-BodyField $body 'tier'))
      Send-WorfGuiJson $stream 200 $r; return
    }
    'POST /api/clients/revoke' {
      $r = Revoke-WorfGuiClient ([string](Get-BodyField $body 'id'))
      Send-WorfGuiJson $stream 200 $r; return
    }
    'POST /api/features' {
      $feature = [string](Get-BodyField $body 'feature')
      $enabled = (Get-BodyField $body 'enabled') -eq $true
      if (Set-WorfFeatureEnabled -Root $Root -Feature $feature -Enabled $enabled) {
        Write-GuiAudit 'gui_feature_toggle' $feature 'done' 'ok'
        $st = Get-WorfFeatureState -Root $Root
        Send-WorfGuiJson $stream 200 @{ receipt = 'done'; features = @{ fill_on_desktop = [bool]$st.fill_on_desktop; export_import = [bool]$st.export_import; register_at_use = [bool]$st.register_at_use } }
      } else {
        Send-WorfGuiJson $stream 200 @{ receipt = 'blocked'; reason = 'unknown_feature' }
      }
      return
    }
  }
  Send-WorfGuiJson $stream 404 @{ receipt = 'blocked'; reason = 'unknown_route' }
}

# ------------------------------------------------------------ the page

function Get-WorfGuiPageHtml {
  return @'
<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<title>Worf — Data Steward</title>
<style>
 body{font-family:Segoe UI,Arial,sans-serif;background:#101418;color:#e8ecf1;margin:0;padding:20px}
 h1{font-size:22px;margin:0 0 2px} h2{font-size:16px;margin:22px 0 8px;color:#9fd0ff}
 .sub{color:#8a94a6;font-size:13px} .cards{display:flex;gap:12px;flex-wrap:wrap;margin-top:12px}
 .card{background:#1a212b;border:1px solid #2b3644;border-radius:8px;padding:12px 16px;min-width:150px}
 .card b{font-size:20px;display:block} table{border-collapse:collapse;width:100%;background:#1a212b}
 th,td{border:1px solid #2b3644;padding:6px 8px;font-size:13px;text-align:left;vertical-align:top}
 th{background:#141a21;color:#9fd0ff} button{background:#2456a6;color:#fff;border:0;border-radius:5px;padding:4px 10px;cursor:pointer;font-size:12px}
 button:hover{background:#2f6bd0} button.danger{background:#a63232} button.gray{background:#3a4656}
 input,select{background:#0d1117;color:#e8ecf1;border:1px solid #2b3644;border-radius:5px;padding:6px;font-size:13px}
 .masked{letter-spacing:2px;color:#8a94a6} .ok{color:#5fd35f} .bad{color:#ff7b7b}
 pre{background:#0d1117;border:1px solid #2b3644;border-radius:6px;padding:10px;white-space:pre-wrap;font-size:12px}
 .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center} label{font-size:13px;color:#c6cfdb}
 .val{font-family:Consolas,monospace;background:#0d1117;padding:2px 6px;border-radius:4px}
</style></head><body>
<h1>Worf — Data Steward</h1>
<div class="sub">Local management console. This page runs on this machine only (127.0.0.1). Values stay masked unless you reveal one item at a time.</div>
<div class="cards">
 <div class="card">Steward service<b id="stStatus">…</b><span class="sub" id="stVersion"></span></div>
 <div class="card">Registered keys<b id="stKeys">…</b><span class="sub">in Worf's registry</span></div>
 <div class="card">Features<b id="stFeat">…</b><span class="sub">toggle below</span></div>
</div>

<h2>Features</h2>
<div class="row" id="features"></div>

<h2>Entries</h2>
<table><thead><tr><th>Key</th><th>Class</th><th>Present</th><th>Account</th><th>Location</th><th>Value</th><th>Actions</th></tr></thead>
<tbody id="entries"><tr><td colspan="7">Loading…</td></tr></tbody></table>

<h2>Add an entry</h2>
<div class="row">
 <input id="addKey" placeholder="KEY_NAME_PASSWORD" size="26">
 <select id="addClass"><option>logins</option><option>general</option><option>totp</option><option>banking</option><option>tax-ids</option></select>
 <input id="addValue" type="password" placeholder="value (hidden)" size="26">
 <input id="addAccount" placeholder="account (optional)" size="20">
 <input id="addLocation" placeholder="location (optional)" size="22">
 <button onclick="addEntry()">Add + register</button>
</div>
<div class="sub" id="addMsg"></div>

<h2>Import a password export</h2>
<div class="sub">You produce the export yourself (Brave: Settings → Passwords → Export). Worf imports the file, verifies every entry, and destroys the plaintext file on success.</div>
<div class="row" style="margin-top:8px">
 <input id="impPath" placeholder="C:\path\to\export.csv" size="52">
 <button onclick="importRun(true)">Dry run</button>
 <button class="danger" onclick="importRun(false)">Import</button>
</div>
<pre id="impOut" style="display:none"></pre>
<div class="row" style="margin-top:8px">
 <button onclick="guidedExportStart()">Export from Brave (guided)</button>
 <span class="sub">Worf opens Brave at the passwords page and walks the export to the Windows sign-in prompt. That password step is yours alone. Worf then imports the file, verifies it, and destroys the plaintext.</span>
</div>
<div class="sub" id="geState"></div>
<pre id="geOut" style="display:none"></pre>

<div id="setupPanel" style="display:none">
<h2>Finish setup</h2>
<div class="row">
 <label><input type="checkbox" id="setupGuided"> Run the Brave passwords export when setup finishes (you will be asked for your Windows password once, by Brave)</label>
</div>
<div class="sub">Left unchecked, setup simply finishes. The guided export stays available any time from the "Export from Brave" button above.</div>
<div class="row" style="margin-top:8px"><button onclick="setupComplete()">Finish setup</button></div>
<div class="sub" id="setupMsg"></div>
</div>

<h2>Authorized AIs</h2>
<div class="sub">Worf serves only AIs you approve, each with its own issued credential that can be revoked on its own. AIs hand secure data handling to Worf and never see the data. Credentials are issued from Worf's token store by the MCP service and are never shown here.</div>
<table><thead><tr><th>Name</th><th>Tier</th><th>Status</th><th>Issued</th><th>Last used</th><th></th></tr></thead>
<tbody id="clients"><tr><td colspan="6">Loading…</td></tr></tbody></table>
<div class="row" style="margin-top:8px">
 <input id="clientName" placeholder="AI client name" size="26">
 <select id="clientTier"><option>standard</option><option>owner</option></select>
 <button onclick="addClient()">Approve AI</button>
</div>
<div class="sub" id="clientMsg"></div>

<h2>Recent audit events</h2>
<pre id="audit">Loading…</pre>

<script>
var KEY = sessionStorage.getItem('worfGuiKey') || '';
if (location.hash.indexOf('#k=') === 0) { KEY = location.hash.substring(3); sessionStorage.setItem('worfGuiKey', KEY); history.replaceState(null,'','/'); }
function api(method, path, body) {
  var opts = { method: method, headers: { 'X-Worf-Gui-Key': KEY, 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  return fetch(path, opts).then(function(r){ return r.json().then(function(j){ return { status: r.status, json: j }; }); });
}
function esc(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;'); }
function loadStatus() {
  api('GET','/api/status').then(function(r){
    if (r.status !== 200) { document.getElementById('stStatus').textContent = 'locked — open Worf via the desktop shortcut'; return; }
    document.getElementById('stStatus').textContent = r.json.steward.status;
    document.getElementById('stVersion').textContent = 'version ' + (r.json.steward.version || '?');
    document.getElementById('stKeys').textContent = r.json.keyCount;
    var f = r.json.features, on = ['fill_on_desktop','export_import','register_at_use'].filter(function(k){return f[k];}).length;
    document.getElementById('stFeat').textContent = on + ' / 3 on';
    var fh = '';
    [['fill_on_desktop','Fill on desktop'],['export_import','Export import'],['register_at_use','Register at use']].forEach(function(pair){
      fh += '<label><input type="checkbox" ' + (f[pair[0]] ? 'checked' : '') + ' onchange="toggleFeature(\'' + pair[0] + '\', this.checked)"> ' + pair[1] + '</label>';
    });
    document.getElementById('features').innerHTML = fh;
    document.getElementById('audit').textContent = (r.json.auditTail || []).join('\n');
  });
}
function toggleFeature(name, enabled) {
  api('POST','/api/features',{ feature: name, enabled: enabled }).then(function(){ loadStatus(); });
}
function loadEntries() {
  api('GET','/api/entries').then(function(r){
    var tb = document.getElementById('entries');
    if (r.status !== 200) { tb.innerHTML = '<tr><td colspan="7">Locked.</td></tr>'; return; }
    var h = '';
    r.json.entries.forEach(function(e, i){
      var m = e.metadata || {};
      var valueCell, actions;
      if (e.totp) {
        valueCell = '<span class="sub">seed — never shown</span> <span class="val" id="code' + i + '"></span>';
        actions = '<button class="gray" onclick="getCode(' + i + ',\'' + e.key + '\')">Get code</button> ';
      } else {
        valueCell = '<span class="masked" id="val' + i + '">••••••••</span>';
        actions = '<button class="gray" onclick="reveal(' + i + ',\'' + e.key + '\')">Reveal</button> ';
      }
      h += '<tr><td>' + esc(e.key) + '</td><td>' + esc(e.class) + '</td><td>' + (e.present ? '<span class="ok">yes</span>' : '<span class="bad">no</span>') +
        '</td><td>' + esc(m.account) + '</td><td>' + esc(m.location) + '</td>' +
        '<td>' + valueCell + '</td>' +
        '<td>' + actions +
        '<button class="gray" onclick="editRow(' + i + ',\'' + e.key + '\',\'' + esc(e.class) + '\')">Edit</button> ' +
        '<button class="danger" onclick="delEntry(\'' + e.key + '\')">Delete</button>' +
        '<div id="edit' + i + '"></div></td></tr>';
    });
    tb.innerHTML = h || '<tr><td colspan="7">No entries.</td></tr>';
  });
}
function reveal(i, key) {
  api('POST','/api/entries/reveal',{ key: key }).then(function(r){
    var el = document.getElementById('val' + i);
    if (r.json.receipt === 'done') {
      el.innerHTML = '<span class="val">' + esc(r.json.value) + '</span>';
      setTimeout(function(){ el.textContent = '••••••••'; }, 30000);
    } else { el.textContent = '(' + esc(r.json.reason) + ')'; }
  });
}
function getCode(i, key) {
  api('POST','/api/entries/totp-code',{ key: key }).then(function(r){
    var el = document.getElementById('code' + i);
    if (r.json.receipt === 'done') {
      var left = (typeof r.json.seconds_remaining === 'number') ? r.json.seconds_remaining : null;
      el.textContent = r.json.code + (left !== null ? ' (' + left + 's)' : '');
      if (left !== null) {
        var iv = setInterval(function(){
          left--;
          if (left <= 0) { el.textContent = ''; clearInterval(iv); }
          else { el.textContent = r.json.code + ' (' + left + 's)'; }
        }, 1000);
      }
    } else { el.textContent = '(' + esc(r.json.reason) + ')'; }
  });
}
function editRow(i, key, cls) {
  var d = document.getElementById('edit' + i);
  d.innerHTML = '<div class="row" style="margin-top:6px"><input type="password" id="ev' + i + '" placeholder="new value (blank = keep)" size="20">' +
    '<select id="ec' + i + '"><option>logins</option><option>general</option><option>totp</option><option>banking</option><option>tax-ids</option></select>' +
    '<input id="ea' + i + '" placeholder="account" size="16"><input id="el' + i + '" placeholder="location" size="16">' +
    '<button onclick="saveEdit(' + i + ',\'' + key + '\')">Save</button></div>';
  document.getElementById('ec' + i).value = cls;
}
function saveEdit(i, key) {
  var v = document.getElementById('ev' + i).value;
  var done = function(){ loadEntries(); loadStatus(); };
  var meta = { key: key, 'class': document.getElementById('ec' + i).value, account: document.getElementById('ea' + i).value, location: document.getElementById('el' + i).value };
  var chain = api('POST','/api/entries/edit-meta', meta);
  if (v) { chain = chain.then(function(){ return api('POST','/api/entries/edit-value',{ key: key, value: v }); }); }
  chain.then(done);
}
function delEntry(key) {
  if (!confirm('Delete ' + key + ' from the vault and registry? This cannot be undone.')) return;
  api('POST','/api/entries/delete',{ key: key, confirm: true }).then(function(){ loadEntries(); loadStatus(); });
}
function addEntry() {
  var body = { key: document.getElementById('addKey').value, 'class': document.getElementById('addClass').value,
    value: document.getElementById('addValue').value, account: document.getElementById('addAccount').value,
    location: document.getElementById('addLocation').value };
  api('POST','/api/entries', body).then(function(r){
    document.getElementById('addMsg').textContent = r.json.receipt === 'done' ? 'Added and proven present.' : ('Blocked: ' + r.json.reason);
    if (r.json.receipt === 'done') { document.getElementById('addValue').value=''; loadEntries(); loadStatus(); }
  });
}
function importRun(dry) {
  var p = document.getElementById('impPath').value;
  api('POST', dry ? '/api/import/dryrun' : '/api/import/run', { path: p }).then(function(r){
    var out = document.getElementById('impOut'); out.style.display = 'block';
    out.textContent = r.json.receipt === 'done' ? r.json.output : ('Blocked: ' + r.json.reason);
    loadEntries(); loadStatus();
  });
}
var geTimer = null;
function guidedExportPoll() {
  api('GET','/api/import/guided-export/status').then(function(r){
    var j = r.json, out = document.getElementById('geOut');
    document.getElementById('geState').textContent = 'Guided export: ' + j.state + (j.available ? '' : ' (the guided-export build is not live yet)');
    if (j.lines && j.lines.length) { out.style.display = 'block'; out.textContent = j.lines.join('\n'); }
    if (j.state === 'completed' || j.state === 'not-live') { if (geTimer) { clearInterval(geTimer); geTimer = null; } loadEntries(); loadStatus(); }
  });
}
function guidedExportStart() {
  api('POST','/api/import/guided-export', {}).then(function(r){
    var j = r.json;
    document.getElementById('geState').textContent = j.receipt === 'done' ? 'Guided export: started' : ('Guided export blocked: ' + j.reason);
    if (j.receipt === 'done' && !geTimer) { geTimer = setInterval(guidedExportPoll, 3000); guidedExportPoll(); }
  });
}
function loadSetup() {
  api('GET','/api/setup').then(function(r){
    if (r.json && r.json.completed === false) { document.getElementById('setupPanel').style.display = 'block'; }
  });
}
function setupComplete() {
  var run = document.getElementById('setupGuided').checked;
  api('POST','/api/setup/complete', { runGuidedExport: run }).then(function(r){
    var j = r.json;
    document.getElementById('setupMsg').textContent = j.receipt === 'done' ? 'Setup complete.' : ('Blocked: ' + j.reason);
    if (j.receipt === 'done') {
      document.getElementById('setupPanel').style.display = 'none';
      if (run && j.guided_export && j.guided_export.receipt === 'done' && !geTimer) { geTimer = setInterval(guidedExportPoll, 3000); guidedExportPoll(); }
      loadStatus();
    }
  });
}
function loadClients() {
  api('GET','/api/clients').then(function(r){
    var tb = document.getElementById('clients'), j = r.json;
    if (!j || j.receipt !== 'done') { tb.innerHTML = '<tr><td colspan="6">Unavailable</td></tr>'; return; }
    if (j.available === false) { tb.innerHTML = '<tr><td colspan="6">The authorized-clients store is not live yet (the MCP build creates it).</td></tr>'; return; }
    if (!j.clients.length) { tb.innerHTML = '<tr><td colspan="6">No authorized AIs yet.</td></tr>'; return; }
    tb.innerHTML = j.clients.map(function(c){
      var btn = c.status === 'active' ? '<button class="danger" onclick="revokeClient(\'' + c.id + '\')">Revoke</button>' : '';
      return '<tr><td>' + esc(c.name) + '</td><td>' + esc(c.tier) + '</td><td>' + esc(c.status) + '</td><td>' + esc(c.issued_at) + '</td><td>' + esc(c.last_used || 'never') + '</td><td>' + btn + '</td></tr>';
    }).join('');
  });
}
function addClient() {
  var body = { name: document.getElementById('clientName').value, tier: document.getElementById('clientTier').value };
  api('POST','/api/clients', body).then(function(r){
    document.getElementById('clientMsg').textContent = r.json.receipt === 'done' ? 'AI approved. Its credential is issued from the token store by the MCP service.' : ('Blocked: ' + r.json.reason);
    if (r.json.receipt === 'done') { document.getElementById('clientName').value = ''; loadClients(); loadStatus(); }
  });
}
function revokeClient(id) {
  if (!confirm('Revoke this AI client? Its credential stops working.')) return;
  api('POST','/api/clients/revoke', { id: id }).then(function(r){
    document.getElementById('clientMsg').textContent = r.json.receipt === 'done' ? 'Revoked.' : ('Blocked: ' + r.json.reason);
    loadClients(); loadStatus();
  });
}
loadStatus(); loadEntries(); loadSetup(); loadClients();
</script>
</body></html>
'@
}

# ------------------------------------------------------------ main

if ($LibraryOnly) { return }

$script:WorfGuiLaunchKey = Ensure-WorfGuiLaunchKey
if (-not $script:WorfGuiLaunchKey) { Write-GuiLog 'FATAL gui launch key unavailable; not starting'; exit 2 }
$tokensAtStart = Get-WorfGuiTokens
if ($null -eq $tokensAtStart) { Write-GuiLog 'FATAL worf tokens unavailable; not starting'; exit 2 }

New-Item -ItemType Directory -Force -Path (Join-Path $Root 'state') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $Root 'logs')  | Out-Null

# Bind 127.0.0.1 ONLY - never the tailnet, never LAN (stricter than the
# steward service by design: the GUI can reveal values to its own page).
$listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Parse('127.0.0.1'), $Port)
$listener.Start()
Write-GuiLog "worf gui listening 127.0.0.1:$Port"

while ($true) {
  if ($listener.Pending()) {
    $client = $listener.AcceptTcpClient()
    try {
      $req = Read-WorfGuiRequest $client
      if ($null -ne $req) { Invoke-WorfGuiRequest $req }
    } catch {
      Write-GuiLog ("request error: " + $_.Exception.GetType().Name)
    } finally {
      $client.Close()
    }
  } else {
    Start-Sleep -Milliseconds 50
  }
}
