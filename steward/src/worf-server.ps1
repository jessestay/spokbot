# worf-server.ps1 - the Worf steward service (Phase 1).
#
# A minimal HTTP service over raw TcpListener (no URL-ACL/admin requirement),
# bound ONLY to 127.0.0.1 and this machine's tailnet IPv4 address (100.x).
# It is never bound to LAN or public interfaces, and it never transmits a
# secret value: every response is a receipt (done / blocked / needs-you)
# plus metadata.
#
# Endpoints:
#   GET  /health   -> { status, service, version }            (no auth)
#   POST /request  -> header X-Worf-Token, JSON body:
#        { action: 'presence_check' | 'fill_on_desktop' | 'list_classes' |
#                  'list_inventory' | 'verify_inventory_entry',
#          key: '<registry key name>', target: 'dry-run' | 'focused-window',
#          entry: '<inventory entry id>', masked_id: '<last-4, owner verify>' }
#
# Runs as a scheduled task in the owner's interactive session (same pattern
# as the existing desktop agent), so the focused-window fill can reach the
# owner's desktop.

param(
  [string]$Root       = (Join-Path $env:USERPROFILE 'data-steward'),
  [int]   $Port       = 23911,
  [string]$VaultPath  = (Join-Path $env:USERPROFILE 'agent-vault\secrets.env.age'),
  [string]$AgeKeyFile = (Join-Path $env:USERPROFILE '.config\age\agent-vault.key')
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'worf-common.ps1')
. (Join-Path $PSScriptRoot 'worf-policy.ps1')

$paths = Get-WorfPaths -Root $Root
New-Item -ItemType Directory -Force -Path $paths.StateDir | Out-Null
New-Item -ItemType Directory -Force -Path $paths.LogDir   | Out-Null

function Write-ServerLog([string]$Msg) {
  Add-Content -Path $paths.ServerLog -Value ("{0} {1}" -f (Get-Date).ToUniversalTime().ToString('o'), $Msg) -Encoding UTF8
}

$tokens = Read-AgeEnvFile -Path $paths.TokensAge -KeyFile $AgeKeyFile
if ($null -eq $tokens) { Write-ServerLog 'FATAL worf tokens unavailable; not starting'; exit 2 }

$registry = Read-WorfRegistry -Path $paths.Registry
if ($null -eq $registry) { Write-ServerLog 'FATAL registry unreadable; not starting'; exit 2 }

if (-not (Test-Path $paths.Policy)) { Write-ServerLog 'FATAL policy file missing; not starting'; exit 2 }
$policy = Get-Content $paths.Policy -Raw | ConvertFrom-Json

try { Add-Type -AssemblyName System.Windows.Forms } catch { Write-ServerLog 'WARN System.Windows.Forms unavailable; focused-window fills will return needs-you' }

function ConvertTo-SendKeysText([string]$s) {
  $sb = New-Object System.Text.StringBuilder
  foreach ($ch in $s.ToCharArray()) {
    if ('+^%~(){}[]'.Contains([string]$ch)) { [void]$sb.Append('{'); [void]$sb.Append($ch); [void]$sb.Append('}') }
    else { [void]$sb.Append($ch) }
  }
  return $sb.ToString()
}

function Send-JsonResponse($Stream, [int]$Code, [hashtable]$Obj) {
  $json = $Obj | ConvertTo-Json -Compress -Depth 8
  $bytes = [Text.Encoding]::UTF8.GetBytes($json)
  $head = "HTTP/1.1 $Code OK`r`nContent-Type: application/json`r`nContent-Length: $($bytes.Length)`r`nConnection: close`r`n`r`n"
  $hb = [Text.Encoding]::ASCII.GetBytes($head)
  $Stream.Write($hb, 0, $hb.Length)
  $Stream.Write($bytes, 0, $bytes.Length)
  $Stream.Flush()
}

function Read-HttpRequest($Client) {
  $stream = $Client.GetStream()
  $stream.ReadTimeout = 5000
  $buf = New-Object byte[] 8192
  $ms = New-Object System.IO.MemoryStream
  $headerEnd = -1
  $total = 0
  while ($headerEnd -lt 0 -and $total -lt 65536) {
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
  return @{ Method = $parts[0]; Path = $parts[1]; Headers = $headers; Body = $bodyText; Stream = $stream }
}

function Invoke-WorfRequest($Req) {
  $stream = $Req.Stream
  if ($Req.Method -eq 'GET' -and $Req.Path -eq '/health') {
    Send-JsonResponse $stream 200 @{ status = 'ok'; service = 'worf'; version = '0.2.0' }
    return
  }
  if (-not ($Req.Method -eq 'POST' -and $Req.Path -eq '/request')) {
    Send-JsonResponse $stream 404 @{ receipt = 'blocked'; reason = 'unknown_route' }
    return
  }

  $token = $null
  if ($Req.Headers.ContainsKey('x-worf-token')) { $token = $Req.Headers['x-worf-token'] }
  $role = Resolve-WorfRole -Token $token -Tokens $tokens
  $requester = if ($role) { $role } else { 'anonymous' }

  $body = $null
  try { $body = $Req.Body | ConvertFrom-Json } catch { $body = $null }
  if ($null -eq $body) {
    Send-JsonResponse $stream 400 @{ receipt = 'blocked'; reason = 'malformed_request' }
    return
  }
  $action = [string]$body.action
  $key    = if ($body.PSObject.Properties.Name -contains 'key')    { [string]$body.key }    else { $null }
  $target = if ($body.PSObject.Properties.Name -contains 'target') { [string]$body.target } else { $null }
  $entryId  = if ($body.PSObject.Properties.Name -contains 'entry')     { [string]$body.entry }     else { $null }
  $maskedId = if ($body.PSObject.Properties.Name -contains 'masked_id') { [string]$body.masked_id } else { $null }

  $decision = Get-WorfPolicyDecision -Registry $registry -Policy $policy -Role $role -Key $key -Action $action
  $class = $decision.class

  # For inventory verification, the audit "key" field carries the entry id
  # (a name, never a value) so decisions stay traceable per entry.
  $auditKey = if ($action -eq 'verify_inventory_entry') { $entryId } else { $key }
  $audit = @{ requester = $requester; key = $auditKey; class = $class; action = $action;
              decision = $decision.decision; reason = $decision.reason; result = ''; retrieved = $false }

  if ($decision.decision -eq 'blocked') {
    $audit.result = 'blocked'
    Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
    Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = $decision.reason; action = $action; key = $key; class = $class }
    return
  }

  switch ($action) {
    'list_classes' {
      $grouped = @{}
      foreach ($k in $registry.Keys) {
        $c = [string]$registry[$k]
        if (-not $grouped.ContainsKey($c)) { $grouped[$c] = @() }
        $grouped[$c] += $k
      }
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; classes = $grouped }
    }
    'list_inventory' {
      # Banking inventory (US-DS-13/14/15): owner-only by policy above; the
      # store is opened only now, after the allow. Entries are metadata -
      # masked identifiers only; no full account number exists to leak.
      $inv = Read-WorfBankInventory -Path $paths.BankInventory -KeyFile $AgeKeyFile
      if ($null -eq $inv) {
        $audit.result = 'blocked'; $audit.reason = 'inventory_unavailable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'inventory_unavailable'; action = $action; class = $class }
        return
      }
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; class = $class; entries = @($inv.entries) }
    }
    'verify_inventory_entry' {
      # Owner verification workflow (US-DS-16): confirm an entry, optionally
      # recording the last-4 the owner supplies on the desktop. A blocked
      # verify never writes the store.
      $inv = Read-WorfBankInventory -Path $paths.BankInventory -KeyFile $AgeKeyFile
      if ($null -eq $inv) {
        $audit.result = 'blocked'; $audit.reason = 'inventory_unavailable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'inventory_unavailable'; action = $action; class = $class; entry = $entryId }
        return
      }
      $v = Invoke-WorfInventoryVerify -Inventory $inv -EntryId $entryId -MaskedId $maskedId
      if (-not $v.ok) {
        $audit.result = 'blocked'; $audit.reason = $v.reason; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = $v.reason; action = $action; class = $class; entry = $entryId }
        return
      }
      $w = Write-WorfBankInventory -Path $paths.BankInventory -KeyFile $AgeKeyFile -Inventory $inv
      if (-not $w.ok) {
        $audit.result = 'blocked'; $audit.reason = 'inventory_write_failed'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'inventory_write_failed'; action = $action; class = $class; entry = $entryId }
        return
      }
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; class = $class; entry = $entryId; status = 'VERIFIED' }
    }
    'presence_check' {
      $vault = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
      if ($null -eq $vault) {
        $audit.result = 'blocked'; $audit.reason = 'vault_unavailable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'vault_unavailable'; action = $action; key = $key; class = $class }
        return
      }
      $present = $vault.ContainsKey($key)
      $vault = $null
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; present = $present }
    }
    'fill_on_desktop' {
      $vault = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
      if ($null -eq $vault) {
        $audit.result = 'blocked'; $audit.reason = 'vault_unavailable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'vault_unavailable'; action = $action; key = $key; class = $class }
        return
      }
      if (-not $vault.ContainsKey($key)) {
        $vault = $null
        $audit.result = 'blocked'; $audit.reason = 'vault_key_absent'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'vault_key_absent'; action = $action; key = $key; class = $class }
        return
      }
      $value = [string]$vault[$key]
      $vault = $null
      $audit.retrieved = $true
      try {
        if ($target -eq 'dry-run') {
          $audit.result = 'done'
          Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
          Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; target = 'dry-run'; dryRun = $true; filled = $false }
        } elseif ($target -eq 'focused-window') {
          if ($value -match "`r|`n") {
            $audit.result = 'needs-you'; $audit.reason = 'value_not_typeable'
            Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
            Send-JsonResponse $stream 200 @{ receipt = 'needs-you'; reason = 'value_not_typeable'; action = $action; key = $key; class = $class; target = 'focused-window'; filled = $false }
          } else {
            [System.Windows.Forms.SendKeys]::SendWait((ConvertTo-SendKeysText $value))
            $audit.result = 'done'
            Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
            Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; target = 'focused-window'; filled = $true }
          }
        } else {
          $audit.result = 'needs-you'; $audit.reason = 'target_unavailable'
          Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
          Send-JsonResponse $stream 200 @{ receipt = 'needs-you'; reason = 'target_unavailable'; action = $action; key = $key; class = $class; target = $target; filled = $false }
        }
      } finally {
        $value = $null
      }
    }
  }
}

# Bind localhost + tailnet IPv4 (100.x) only. Never LAN, never public.
$bindIps = @('127.0.0.1')
$tailnet = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object { $_.IPAddress -like '100.*' } | Select-Object -ExpandProperty IPAddress
foreach ($ip in @($tailnet)) { if ($ip -and $ip -ne '127.0.0.1') { $bindIps += $ip } }

$listeners = @()
foreach ($ipStr in $bindIps) {
  $l = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Parse($ipStr), $Port)
  $l.Start()
  $listeners += $l
  Write-ServerLog "listening ${ipStr}:$Port"
}
Write-ServerLog 'worf steward started'

while ($true) {
  $handled = $false
  foreach ($l in $listeners) {
    if ($l.Pending()) {
      $client = $l.AcceptTcpClient()
      $handled = $true
      try {
        $req = Read-HttpRequest $client
        if ($null -ne $req) { Invoke-WorfRequest $req }
      } catch {
        Write-ServerLog ("request error: " + $_.Exception.GetType().Name)
      } finally {
        $client.Close()
      }
    }
  }
  if (-not $handled) { Start-Sleep -Milliseconds 50 }
}
