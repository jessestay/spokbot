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
#        { action: 'presence_check' | 'fill_on_desktop' | 'totp_code' |
#                  'fill_totp' | 'list_classes' | 'list_inventory' |
#                  'verify_inventory_entry' | 'register_inventory_entry' |
#                  'list_clients' | 'register_client' | 'revoke_client' |
#                  'browser_signin' | 'os_vault_presence' |
#                  'report_credential_rejected',
#          key: '<registry key name>', target: 'dry-run' | 'focused-window',
#          entry: '<inventory entry id>', masked_id: '<last-4, owner verify>',
#          class / name / account / location / location_kind /
#          basis / basis_subject / consent_source / jurisdiction:
#                  '<registration metadata, US-DS-18/US-DS-37>',
#          probe: '<browser-reported sign-in state, US-DS-33>',
#          rejection_class: '<rejection class, US-DS-32/US-DS-38>',
#          client: '<authorized client id>', tier: 'crew' | 'owner'
#                  '<client administration, US-DS-25>' }
#
# Credential delegation (US-DS-33..US-DS-38, Dec 15, 2026): the agent
# never holds passwords. browser_signin classifies a sign-in the
# caller's browser tooling performed with the browser's own native
# autofill - Worf directs and decides, and never reads, types, or
# stores the value. os_vault_presence answers presence for a secret
# whose home is the operating system's credential vault; no action
# returns an OS-vault value. report_credential_rejected carries the
# US-DS-32 rule as reconciled by US-DS-38: a definitive rejection
# deletes only what Worf's own store still holds; an externally-held
# credential is flagged in the registry instead.
#
# Authorized clients (US-DS-25): beside the steward's own crew/owner
# tokens, the service accepts per-AI credentials from the encrypted
# authorized-clients store (state\clients.age). The store is read FRESH
# on every request - no cached identity outlives a revocation - and the
# audit requester names the client id, never its credential. register_
# client returns a newly issued credential exactly once, in its receipt
# to the owner-tier caller; list_clients returns metadata only.
#
# fill_totp (US-DS-25) generates the current code for a 'totp' class key
# and types it in place, exactly like fill_on_desktop types a stored
# value: the response carries the outcome and the seconds left in the
# code's window, never the code. It exists so MCP clients can hand a
# one-time-code step to Worf without ever seeing the code.
#
# totp_code (US-DS-22) generates the current one-time code for a key in
# the 'totp' class from its stored seed, read in-process only. The
# response carries the code and the seconds left in its window; the seed
# is never transmitted, and neither seed nor code is ever logged.
#
# register_inventory_entry records METADATA ONLY for an item whose value
# lives outside the desktop vault: key name, class, account identifier, and
# a location descriptor for where the value lives. The payload is screened
# by field name; any value-like field is refused and never stored.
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
# OS credential vault library (US-DS-35). Optional at startup: where
# the library is absent the platform simply has no OS-vault route,
# and os_vault_presence fails closed with os_vault_unsupported.
$script:WorfOsVaultLoaded = $false
$osVaultLib = Join-Path $PSScriptRoot 'worf-os-vault.ps1'
if (Test-Path $osVaultLib) { . $osVaultLib; $script:WorfOsVaultLoaded = $true }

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

# Registration path (US-DS-18): keys whose values live outside the desktop
# vault are registered as metadata entries in their own encrypted store.
# Their key names merge into the in-memory registry - the registry FILE
# stays the owner-managed list of vault keys (US-DS-06) - so list_classes
# shows them and presence_check can answer for them.
$metadataKeys = @{}
if (Test-Path $paths.MetadataInventory) {
  $metaAtStart = Read-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile
  if ($null -ne $metaAtStart) {
    foreach ($e in @($metaAtStart.entries)) {
      if (-not $registry.ContainsKey([string]$e.key)) { $registry[[string]$e.key] = [string]$e.class }
      $metadataKeys[[string]$e.key] = $true
    }
  } else {
    Write-ServerLog 'WARN metadata inventory unreadable; registered keys unavailable this run'
  }
}

function Get-MetadataInventoryState {
  # @{ ok; inventory }: a missing store is an empty inventory (nothing
  # registered yet); an existing but unreadable store is an error - fail
  # closed rather than overwrite what cannot be read.
  if (-not (Test-Path $paths.MetadataInventory)) {
    return @{ ok = $true; inventory = [pscustomobject]@{ version = 1; entries = @() } }
  }
  $inv = Read-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile
  if ($null -eq $inv) { return @{ ok = $false; inventory = $null } }
  return @{ ok = $true; inventory = $inv }
}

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
    Send-JsonResponse $stream 200 @{ status = 'ok'; service = 'worf'; version = '0.3.0' }
    return
  }
  if (-not ($Req.Method -eq 'POST' -and $Req.Path -eq '/request')) {
    Send-JsonResponse $stream 404 @{ receipt = 'blocked'; reason = 'unknown_route' }
    return
  }

  $token = $null
  if ($Req.Headers.ContainsKey('x-worf-token')) { $token = $Req.Headers['x-worf-token'] }
  # Authorized clients (US-DS-25): the clients store is read FRESH on
  # every request, so a revocation takes effect on the very next call -
  # there is no cached "logged in" state anywhere in the service.
  $clientsStore = Read-WorfClients -Path $paths.Clients -KeyFile $AgeKeyFile
  $who = Resolve-WorfRequester -Token $token -Tokens $tokens -Clients $clientsStore
  $role = $who.role
  $requester = $who.requester
  $clientEntry = $who.client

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
  # Registration metadata (US-DS-18). Only these allowlisted fields are ever
  # read out of the body; the register case screens the raw body's field
  # NAMES before anything is built from them.
  $bodyClass     = if ($body.PSObject.Properties.Name -contains 'class')          { [string]$body.class }          else { $null }
  $regName       = if ($body.PSObject.Properties.Name -contains 'name')           { [string]$body.name }           else { $null }
  $regAccount    = if ($body.PSObject.Properties.Name -contains 'account')        { [string]$body.account }        else { $null }
  $regLocation   = if ($body.PSObject.Properties.Name -contains 'location')       { [string]$body.location }       else { $null }
  $regLocKind    = if ($body.PSObject.Properties.Name -contains 'location_kind')  { [string]$body.location_kind }  else { $null }
  # Delegation fields (US-DS-33/US-DS-38): the browser-reported probe
  # state and the rejection class. Both are metadata - a probe outcome
  # word and a class name - never credential material.
  $probe         = if ($body.PSObject.Properties.Name -contains 'probe')           { [string]$body.probe }           else { $null }
  $rejectionClass = if ($body.PSObject.Properties.Name -contains 'rejection_class') { [string]$body.rejection_class } else { $null }
  $regBasis      = if ($body.PSObject.Properties.Name -contains 'basis')          { [string]$body.basis }          else { $null }
  $regBasisSubj  = if ($body.PSObject.Properties.Name -contains 'basis_subject')  { [string]$body.basis_subject }  else { $null }
  $regConsent    = if ($body.PSObject.Properties.Name -contains 'consent_source') { [string]$body.consent_source } else { $null }
  $regJurisdict  = if ($body.PSObject.Properties.Name -contains 'jurisdiction')   { [string]$body.jurisdiction }   else { $null }
  # Client administration (US-DS-25): the client id to revoke, and the
  # display name + tier to register. Metadata only - a credential is
  # never accepted from a request body; it is generated server-side.
  $clientIdField = if ($body.PSObject.Properties.Name -contains 'client') { [string]$body.client } else { $null }
  $clientTier    = if ($body.PSObject.Properties.Name -contains 'tier')   { [string]$body.tier }   else { $null }

  $decision = Get-WorfPolicyDecision -Registry $registry -Policy $policy -Role $role -Key $key -Action $action -Class $bodyClass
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

  # Authorized-client activity (US-DS-25): stamp last_used_at on the
  # freshly read store, throttled to one write per minute per client. A
  # failed stamp never fails the request - the audit log is the system
  # of record; this field is a convenience for the owner's review.
  if ($null -ne $clientEntry -and $null -ne $clientsStore) {
    try {
      $touch = $true
      if ($clientEntry.last_used_at) {
        $lastTouch = [DateTime]::MinValue
        if ([DateTime]::TryParse([string]$clientEntry.last_used_at, [ref]$lastTouch)) {
          if (((Get-Date).ToUniversalTime() - $lastTouch.ToUniversalTime()).TotalSeconds -lt 60) { $touch = $false }
        }
      }
      if ($touch) {
        $clientEntry.last_used_at = (Get-Date).ToUniversalTime().ToString('o')
        [void](Write-WorfClients -Path $paths.Clients -KeyFile $AgeKeyFile -Store $clientsStore)
      }
    } catch { }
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
    'list_clients' {
      # Authorized-clients metadata (US-DS-25): id, display name, tier,
      # and timestamps only. The credential field is never copied into
      # a response - this list is how the owner reviews who may ask.
      if ($null -eq $clientsStore) {
        $audit.result = 'blocked'; $audit.reason = 'clients_unavailable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'clients_unavailable'; action = $action }
        return
      }
      $clientMeta = @()
      foreach ($e in @($clientsStore.clients)) {
        $clientMeta += [pscustomobject]@{
          id = [string]$e.id; name = [string]$e.name; tier = [string]$e.tier
          created_at = $e.created_at; revoked = [bool]$e.revoked
          revoked_at = $e.revoked_at; last_used_at = $e.last_used_at
        }
      }
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; clients = $clientMeta }
    }
    'register_client' {
      # Issue a new per-AI credential (US-DS-25). Owner-only by policy.
      # The credential is generated here, persisted encrypted, and
      # returned ONCE in this receipt to the owner-tier caller who
      # issued it; if the store write fails, the credential is dropped
      # with the request and never leaves the service.
      if ($null -eq $clientsStore) {
        $audit.result = 'blocked'; $audit.reason = 'clients_unavailable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'clients_unavailable'; action = $action }
        return
      }
      $reg = Invoke-WorfClientRegister -Store $clientsStore -Name $regName -Tier $clientTier
      if (-not $reg.ok) {
        $audit.result = 'blocked'; $audit.reason = $reg.reason; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = $reg.reason; action = $action }
        return
      }
      $w = Write-WorfClients -Path $paths.Clients -KeyFile $AgeKeyFile -Store $clientsStore
      if (-not $w.ok) {
        $audit.result = 'blocked'; $audit.reason = 'clients_write_failed'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'clients_write_failed'; action = $action }
        return
      }
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; client = [string]$reg.entry.id; name = [string]$reg.entry.name; tier = [string]$reg.entry.tier; token = [string]$reg.entry.token }
      $reg.entry.token = $null
    }
    'revoke_client' {
      # Revoke one client's credential (US-DS-25). Owner-only by policy.
      # The entry stays in the store, flagged revoked, so past audit
      # lines keep their meaning; the credential stops resolving on the
      # very next request because the store is read fresh per request.
      if ($null -eq $clientsStore) {
        $audit.result = 'blocked'; $audit.reason = 'clients_unavailable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'clients_unavailable'; action = $action }
        return
      }
      $rev = Invoke-WorfClientRevoke -Store $clientsStore -ClientId $clientIdField
      if (-not $rev.ok) {
        $audit.result = 'blocked'; $audit.reason = $rev.reason; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = $rev.reason; action = $action }
        return
      }
      if ($rev.changed) {
        $w = Write-WorfClients -Path $paths.Clients -KeyFile $AgeKeyFile -Store $clientsStore
        if (-not $w.ok) {
          $audit.result = 'blocked'; $audit.reason = 'clients_write_failed'; $audit.decision = 'blocked'
          Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
          Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'clients_write_failed'; action = $action }
          return
        }
      }
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; client = $clientIdField; revoked = $true }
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
      # Registered metadata entries (US-DS-18) ride along under their own
      # field; the banking entries shape is unchanged.
      $metaState = Get-MetadataInventoryState
      $registered = @()
      if ($metaState.ok) { $registered = @($metaState.inventory.entries) }
      else { Write-ServerLog 'WARN metadata inventory unreadable during list_inventory' }
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; class = $class; entries = @($inv.entries); registered_entries = $registered }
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
      if ((-not $v.ok) -and $v.reason -eq 'entry_not_found') {
        # Not a banking entry - it may be a registered metadata entry
        # (US-DS-18), which verifies through its own store, with the same
        # receipts. (An id present in both stores resolves to the banking
        # entry: it is checked first, deterministically.)
        $metaState = Get-MetadataInventoryState
        if ($metaState.ok) {
          $mv = Invoke-WorfMetadataVerify -Inventory $metaState.inventory -EntryId $entryId -MaskedId $maskedId
          if ($mv.ok) {
            $mw = Write-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile -Inventory $metaState.inventory
            if ($mw.ok) {
              $audit.result = 'done'
              Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
              Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; class = $class; entry = $entryId; status = 'VERIFIED' }
              return
            }
            $v = @{ ok = $false; reason = 'inventory_write_failed' }
          } else {
            $v = $mv
          }
        }
      }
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
      # A registered metadata entry (US-DS-18) also proves presence: the
      # item exists under Worf's governance, its value lives elsewhere.
      if (-not $present -and $metadataKeys.ContainsKey($key)) { $present = $true }
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; present = $present }
    }
    'totp_code' {
      # One-time code generation (US-DS-22). Policy has already allowed
      # the request and resolved the key's class; only a 'totp' class key
      # can produce a code. The seed is read in-process, the code is
      # computed per RFC 6238, and only the code plus the seconds left in
      # its window leave the service - in this response only. The audit
      # records the key name and that a value was retrieved, never the
      # seed and never the code.
      if ($class -ne 'totp') {
        $audit.result = 'blocked'; $audit.reason = 'not_a_totp_key'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'not_a_totp_key'; action = $action; key = $key; class = $class }
        return
      }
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
      $seedRecord = [string]$vault[$key]
      $vault = $null
      $audit.retrieved = $true
      $otp = ConvertFrom-WorfOtpAuth -Value $seedRecord
      $seedRecord = $null
      if ($null -eq $otp) {
        $audit.result = 'blocked'; $audit.reason = 'totp_seed_unreadable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'totp_seed_unreadable'; action = $action; key = $key; class = $class }
        return
      }
      $gen = Get-WorfTotpCode -Secret $otp.Secret -Digits $otp.Digits -Period $otp.Period -Algorithm $otp.Algorithm
      $otp = $null
      if ($null -eq $gen) {
        $audit.result = 'blocked'; $audit.reason = 'totp_seed_unreadable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'totp_seed_unreadable'; action = $action; key = $key; class = $class }
        return
      }
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; code = $gen.code; seconds_remaining = $gen.seconds_remaining }
    }
    'fill_totp' {
      # In-place one-time code fill (US-DS-25). The no-see principle:
      # the code is generated in-process and typed into the desktop
      # target exactly like fill_on_desktop types a stored value. The
      # response carries the outcome and the seconds left in the code's
      # window - never the code. Gated on the same feature toggle as
      # fill_on_desktop, and owner-only by policy.
      if (-not (Test-WorfFeatureEnabled -Root $Root -Feature 'fill_on_desktop')) {
        $audit.result = 'blocked'; $audit.reason = 'feature_disabled'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'feature_disabled'; action = $action; key = $key; class = $class }
        return
      }
      if ($class -ne 'totp') {
        $audit.result = 'blocked'; $audit.reason = 'not_a_totp_key'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'not_a_totp_key'; action = $action; key = $key; class = $class }
        return
      }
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
      $seedRecord = [string]$vault[$key]
      $vault = $null
      $audit.retrieved = $true
      $otp = ConvertFrom-WorfOtpAuth -Value $seedRecord
      $seedRecord = $null
      if ($null -eq $otp) {
        $audit.result = 'blocked'; $audit.reason = 'totp_seed_unreadable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'totp_seed_unreadable'; action = $action; key = $key; class = $class }
        return
      }
      $gen = Get-WorfTotpCode -Secret $otp.Secret -Digits $otp.Digits -Period $otp.Period -Algorithm $otp.Algorithm
      $otp = $null
      if ($null -eq $gen) {
        $audit.result = 'blocked'; $audit.reason = 'totp_seed_unreadable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'totp_seed_unreadable'; action = $action; key = $key; class = $class }
        return
      }
      $codeText = [string]$gen.code
      try {
        if ($target -eq 'dry-run') {
          $audit.result = 'done'
          Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
          Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; target = 'dry-run'; dryRun = $true; filled = $false; seconds_remaining = $gen.seconds_remaining }
        } elseif ($target -eq 'focused-window') {
          [System.Windows.Forms.SendKeys]::SendWait((ConvertTo-SendKeysText $codeText))
          $audit.result = 'done'
          Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
          Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; target = 'focused-window'; filled = $true; seconds_remaining = $gen.seconds_remaining }
        } else {
          $audit.result = 'needs-you'; $audit.reason = 'target_unavailable'
          Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
          Send-JsonResponse $stream 200 @{ receipt = 'needs-you'; reason = 'target_unavailable'; action = $action; key = $key; class = $class; target = $target; filled = $false; seconds_remaining = $gen.seconds_remaining }
        }
      } finally {
        $codeText = $null
        $gen = $null
      }
    }
    'fill_on_desktop' {
      # Feature toggle (US-DS-21): a disabled fill feature is refused
      # before the vault is opened, exactly like a policy block.
      if (-not (Test-WorfFeatureEnabled -Root $Root -Feature 'fill_on_desktop')) {
        $audit.result = 'blocked'; $audit.reason = 'feature_disabled'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'feature_disabled'; action = $action; key = $key; class = $class }
        return
      }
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
    'register_inventory_entry' {
      # Metadata-only registration (US-DS-18). The payload is screened by
      # field NAME before anything is built: a value-like field ends the
      # request here, and the submitted value is never read into a
      # variable, stored, or logged. The entry is then built field by
      # field from the metadata allowlist only, and always starts
      # UNVERIFIED - verification is the owner's separate act.
      $screen = Test-WorfRegistrationPayload -Body $body
      if ($screen) {
        $audit.result = 'blocked'; $audit.reason = $screen; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = $screen; action = $action; key = $key; class = $class }
        return
      }
      if (-not $key) {
        $audit.result = 'blocked'; $audit.reason = 'invalid_entry'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'invalid_entry'; action = $action; key = $key; class = $class }
        return
      }
      if ($registry.ContainsKey($key)) {
        $audit.result = 'blocked'; $audit.reason = 'already_registered'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'already_registered'; action = $action; key = $key; class = $class }
        return
      }
      $metaState = Get-MetadataInventoryState
      if (-not $metaState.ok) {
        $audit.result = 'blocked'; $audit.reason = 'metadata_unavailable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'metadata_unavailable'; action = $action; key = $key; class = $class }
        return
      }
      $entry = [pscustomobject]@{
        id             = ($key.ToLower() -replace '_', '-')
        key            = $key
        name           = $regName
        class          = $class
        account        = $regAccount
        location       = $regLocation
        basis          = $regBasis
        basis_subject  = $regBasisSubj
        consent_source = $regConsent
        jurisdiction   = $regJurisdict
        status         = 'UNVERIFIED'
        registered_at  = (Get-Date).ToUniversalTime().ToString('o')
        verified_at    = $null
      }
      # Home kind (US-DS-37): recorded only when the caller names one;
      # its validity is judged by Test-WorfMetadataEntry inside the
      # register mutation, so an unknown kind stores nothing.
      if ($regLocKind) { $entry | Add-Member -NotePropertyName 'location_kind' -NotePropertyValue $regLocKind }
      $rg = Invoke-WorfMetadataRegister -Inventory $metaState.inventory -Entry $entry
      if (-not $rg.ok) {
        $audit.result = 'blocked'; $audit.reason = $rg.reason; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = $rg.reason; action = $action; key = $key; class = $class }
        return
      }
      $w = Write-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile -Inventory $metaState.inventory
      if (-not $w.ok) {
        $audit.result = 'blocked'; $audit.reason = 'inventory_write_failed'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'inventory_write_failed'; action = $action; key = $key; class = $class }
        return
      }
      $registry[$key] = $class
      $metadataKeys[$key] = $true
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; entry = $entry.id; status = 'UNVERIFIED' }
    }
    'browser_signin' {
      # Autofill delegation (US-DS-33/US-DS-34). The caller's browser
      # tooling navigated to the login page and gave the browser's own
      # native autofill its window; the body carries only the probe
      # outcome it observed. Worf contributes the registry home check
      # and the stop decision - policy already ran, and no value
      # exists anywhere in this path to retrieve, type, or leak.
      $metaState = Get-MetadataInventoryState
      if (-not $metaState.ok) {
        $audit.result = 'blocked'; $audit.reason = 'metadata_unavailable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'metadata_unavailable'; action = $action; key = $key; class = $class }
        return
      }
      $entry = $null
      foreach ($e in @($metaState.inventory.entries)) { if ($e.key -eq $key) { $entry = $e; break } }
      $verdict = Resolve-WorfBrowserSignin -Entry $entry -Probe $probe
      $audit.result = $verdict.result; $audit.reason = $verdict.reason
      if ($verdict.result -eq 'blocked') { $audit.decision = 'blocked' }
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = $verdict.result; reason = $verdict.reason; action = $action; key = $key; class = $class }
    }
    'os_vault_presence' {
      # OS-vault presence (US-DS-35): metadata-tier. The entry must be
      # registered with home kind os-vault; the answer is a boolean.
      # The library reads the OS vault in process and discards the
      # value unread by any response path - presence only.
      $metaState = Get-MetadataInventoryState
      if (-not $metaState.ok) {
        $audit.result = 'blocked'; $audit.reason = 'metadata_unavailable'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'metadata_unavailable'; action = $action; key = $key; class = $class }
        return
      }
      $entry = $null
      foreach ($e in @($metaState.inventory.entries)) { if ($e.key -eq $key) { $entry = $e; break } }
      if ($null -eq $entry -or (Get-WorfLocationKind -Entry $entry) -ne 'os-vault') {
        $audit.result = 'blocked'; $audit.reason = 'wrong_home'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'wrong_home'; action = $action; key = $key; class = $class }
        return
      }
      if (-not $script:WorfOsVaultLoaded -or -not (Test-WorfOsVaultSupported)) {
        $audit.result = 'blocked'; $audit.reason = 'os_vault_unsupported'; $audit.decision = 'blocked'
        Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
        Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'os_vault_unsupported'; action = $action; key = $key; class = $class }
        return
      }
      $present = Test-OsVaultSecret -Name $key
      $audit.result = 'done'
      Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
      Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; present = [bool]$present }
    }
    'report_credential_rejected' {
      # Rejection routing (US-DS-32 as reconciled by US-DS-38).
      # Policy (owner-tier) already ran. A definitive rejection
      # deletes only a key Worf's own store still holds; an
      # externally-held credential is flagged in the registry; an
      # ambiguous class keeps everything and is audit-logged as such.
      $vault = Read-AgeEnvFile -Path $VaultPath -KeyFile $AgeKeyFile
      $hasVaultKey = ($null -ne $vault -and $vault.ContainsKey($key))
      $vault = $null
      $metaState = Get-MetadataInventoryState
      $entry = $null
      if ($metaState.ok) {
        foreach ($e in @($metaState.inventory.entries)) { if ($e.key -eq $key) { $entry = $e; break } }
      }
      $route = Resolve-WorfRejectedCredential -Entry $entry -HasVaultKey $hasVaultKey -RejectionClass $rejectionClass
      switch ($route.outcome) {
        'delete' {
          $recipientFile = Join-Path (Split-Path $VaultPath -Parent) '.recipient'
          $recipient = if (Test-Path $recipientFile) { (Get-Content $recipientFile -Raw).Trim() } else { $null }
          $rm = Invoke-WorfVaultRemoveKey -Path $VaultPath -KeyFile $AgeKeyFile -Recipient $recipient -Name $key
          if (-not $rm.ok) {
            $audit.result = 'blocked'; $audit.reason = $rm.reason; $audit.decision = 'blocked'
            Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
            Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = $rm.reason; action = $action; key = $key; class = $class }
            return
          }
          # The registry FILE is rebuilt from vault key names by
          # worf-init-registry.ps1 (US-DS-06); drop the key from this
          # run's in-memory registry so the deletion is effective now.
          if ($rm.removed -and $registry.ContainsKey($key)) { $registry.Remove($key) }
          $audit.result = 'done'; $audit.reason = 'definitive_rejection'
          Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
          Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; deleted = [bool]$rm.removed }
        }
        'flag' {
          if (-not $metaState.ok) {
            $audit.result = 'blocked'; $audit.reason = 'metadata_unavailable'; $audit.decision = 'blocked'
            Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
            Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'metadata_unavailable'; action = $action; key = $key; class = $class }
            return
          }
          $fr = Invoke-WorfMetadataFlagRejection -Inventory $metaState.inventory -Key $key -RejectionClass $rejectionClass
          if (-not $fr.ok) {
            $audit.result = 'blocked'; $audit.reason = $fr.reason; $audit.decision = 'blocked'
            Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
            Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = $fr.reason; action = $action; key = $key; class = $class }
            return
          }
          $w = Write-WorfMetadataInventory -Path $paths.MetadataInventory -KeyFile $AgeKeyFile -Inventory $metaState.inventory
          if (-not $w.ok) {
            $audit.result = 'blocked'; $audit.reason = 'inventory_write_failed'; $audit.decision = 'blocked'
            Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
            Send-JsonResponse $stream 200 @{ receipt = 'blocked'; reason = 'inventory_write_failed'; action = $action; key = $key; class = $class }
            return
          }
          $audit.result = 'done'; $audit.reason = 'definitive_rejection'
          Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
          Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; flagged = $true }
        }
        default {
          $audit.result = 'done'; $audit.reason = $route.reason
          Write-WorfAudit -AuditLog $paths.AuditLog -Entry $audit
          Send-JsonResponse $stream 200 @{ receipt = 'done'; action = $action; key = $key; class = $class; kept = $true; reason = $route.reason }
        }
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
