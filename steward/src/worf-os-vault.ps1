# worf-os-vault.ps1 - the OS credential vault library (US-DS-35).
#
# One abstraction over the operating system's own credential store:
# Windows Credential Manager, macOS Keychain, Linux Secret Service.
# Non-browser secrets (a Wi-Fi password, a device credential) live
# THERE - never in a Worf-owned store or file format.
#
# Desktop tooling on the owner's machine dot-sources this file and
# fetches a value BY NAME, in process, at the moment of use
# (Get-OsVaultSecret). That is a local library act on the owner's own
# machine. The Worf request API uses only Test-OsVaultSecret
# (presence): NO Worf surface returns a value to any caller, and this
# file is never exposed over the network.
#
# A platform whose route is unavailable fails closed:
# Test-WorfOsVaultSupported returns $false and every operation
# refuses - there is no fallback to any Worf-owned store.

function Get-WorfOsPlatform {
  # 'windows' | 'macos' | 'linux' | 'unknown'. PowerShell 5.1 runs
  # only on Windows; the edition check keeps 7+ honest everywhere.
  if ($PSVersionTable.PSEdition -eq 'Desktop') { return 'windows' }
  if ($IsWindows) { return 'windows' }
  if ($IsMacOS)   { return 'macos' }
  if ($IsLinux)   { return 'linux' }
  return 'unknown'
}

function Test-WorfOsVaultSupported {
  switch (Get-WorfOsPlatform) {
    'windows' { return $true }
    'macos'   { return [bool](Get-Command security -ErrorAction SilentlyContinue) }
    'linux'   { return [bool](Get-Command secret-tool -ErrorAction SilentlyContinue) }
    default   { return $false }
  }
}

# ------------------------------------------------------- Windows route
# Credential Manager via advapi32 (CredReadW / CredWriteW /
# CredDeleteW), generic credentials under the steward's target
# prefix. The blob is read into process memory only.

$script:WorfCredTypeLoaded = $false
function Initialize-WorfCredType {
  if ($script:WorfCredTypeLoaded) { return }
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class WorfCred {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct CREDENTIAL {
    public uint Flags; public uint Type; public string TargetName;
    public string Comment; public long LastWritten; public uint CredentialBlobSize;
    public IntPtr CredentialBlob; public uint Persist; public uint AttributeCount;
    public IntPtr Attributes; public string TargetAlias; public string UserName;
  }
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern bool CredRead(string target, uint type, uint flags, out IntPtr cred);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern bool CredWrite(ref CREDENTIAL cred, uint flags);
  [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  public static extern bool CredDelete(string target, uint type, uint flags);
  [DllImport("advapi32.dll", SetLastError = true)]
  public static extern void CredFree(IntPtr cred);
}
'@
  $script:WorfCredTypeLoaded = $true
}

function Get-WorfOsVaultTarget([string]$Name) { return "Worf/$Name" }

function Test-OsVaultSecret {
  # Presence only: $true when an entry exists under the name. The
  # blob, when read at all, is freed unread by any caller-visible
  # path - this function returns a boolean, nothing else.
  param([Parameter(Mandatory = $true)][string]$Name)
  if (-not (Test-WorfOsVaultName -Name $Name)) { return $false }
  switch (Get-WorfOsPlatform) {
    'windows' {
      Initialize-WorfCredType
      $ptr = [IntPtr]::Zero
      $ok = [WorfCred]::CredRead((Get-WorfOsVaultTarget $Name), 1, 0, [ref]$ptr)
      if ($ptr -ne [IntPtr]::Zero) { [WorfCred]::CredFree($ptr) }
      return $ok
    }
    'macos' {
      & security find-generic-password -a $Name -s 'Worf' 2>$null | Out-Null
      return ($LASTEXITCODE -eq 0)
    }
    'linux' {
      & secret-tool lookup application Worf name $Name 2>$null | Out-Null
      return ($LASTEXITCODE -eq 0)
    }
    default { return $false }
  }
}

function Get-OsVaultSecret {
  # Fetch by name, in process, for desktop tooling on the owner's
  # machine at the moment of use (US-DS-35). Returns the value to the
  # LOCAL caller only. Never wire this to a network surface.
  param([Parameter(Mandatory = $true)][string]$Name)
  if (-not (Test-WorfOsVaultName -Name $Name)) { return $null }
  switch (Get-WorfOsPlatform) {
    'windows' {
      Initialize-WorfCredType
      $ptr = [IntPtr]::Zero
      $ok = [WorfCred]::CredRead((Get-WorfOsVaultTarget $Name), 1, 0, [ref]$ptr)
      if (-not $ok) { return $null }
      try {
        $cred = [Runtime.InteropServices.Marshal]::PtrToStructure($ptr, [type][WorfCred+CREDENTIAL])
        if ($cred.CredentialBlobSize -eq 0) { return '' }
        return [Runtime.InteropServices.Marshal]::PtrToStringUni($cred.CredentialBlob, [int]($cred.CredentialBlobSize / 2))
      } finally {
        [WorfCred]::CredFree($ptr)
      }
    }
    'macos' {
      $v = & security find-generic-password -a $Name -s 'Worf' -w 2>$null
      if ($LASTEXITCODE -ne 0) { return $null }
      return [string]$v
    }
    'linux' {
      $v = & secret-tool lookup application Worf name $Name 2>$null
      if ($LASTEXITCODE -ne 0) { return $null }
      return [string]$v
    }
    default { return $null }
  }
}

function Set-OsVaultSecret {
  # Write a value under a name (migration and owner enrollment).
  # Returns $true on success. The value arrives in process from the
  # caller and is never printed or logged here.
  param([Parameter(Mandatory = $true)][string]$Name, [Parameter(Mandatory = $true)][string]$Value)
  if (-not (Test-WorfOsVaultName -Name $Name)) { return $false }
  switch (Get-WorfOsPlatform) {
    'windows' {
      Initialize-WorfCredType
      $bytes = [Text.Encoding]::Unicode.GetBytes($Value)
      $blob = [Runtime.InteropServices.Marshal]::AllocHGlobal($bytes.Length)
      try {
        [Runtime.InteropServices.Marshal]::Copy($bytes, 0, $blob, $bytes.Length)
        $cred = New-Object WorfCred+CREDENTIAL
        $cred.Type = 1                      # CRED_TYPE_GENERIC
        $cred.TargetName = Get-WorfOsVaultTarget $Name
        $cred.CredentialBlobSize = [uint32]$bytes.Length
        $cred.CredentialBlob = $blob
        $cred.Persist = 2                   # CRED_PERSIST_LOCAL_MACHINE (this user profile)
        $cred.UserName = $Name
        return [WorfCred]::CredWrite([ref]$cred, 0)
      } finally {
        [Runtime.InteropServices.Marshal]::FreeHGlobal($blob)
      }
    }
    'macos' {
      & security add-generic-password -a $Name -s 'Worf' -w $Value -U 2>$null | Out-Null
      return ($LASTEXITCODE -eq 0)
    }
    'linux' {
      $Value | & secret-tool store --label "Worf $Name" application Worf name $Name 2>$null
      return ($LASTEXITCODE -eq 0)
    }
    default { return $false }
  }
}

function Remove-OsVaultSecret {
  param([Parameter(Mandatory = $true)][string]$Name)
  if (-not (Test-WorfOsVaultName -Name $Name)) { return $false }
  switch (Get-WorfOsPlatform) {
    'windows' {
      Initialize-WorfCredType
      return [WorfCred]::CredDelete((Get-WorfOsVaultTarget $Name), 1, 0)
    }
    'macos' {
      & security delete-generic-password -a $Name -s 'Worf' 2>$null | Out-Null
      return ($LASTEXITCODE -eq 0)
    }
    'linux' {
      & secret-tool clear application Worf name $Name 2>$null | Out-Null
      return ($LASTEXITCODE -eq 0)
    }
    default { return $false }
  }
}
