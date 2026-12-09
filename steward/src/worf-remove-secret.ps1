# remove-secret.ps1 - remove one secret from the age vault (US-DS-21).
#
# The removal counterpart of set-secret.ps1, following its exact write
# pattern: decrypt to memory only, drop the one NAME line, re-encrypt to
# the vault recipient, and overwrite the temp file before deleting it.
# Deployed beside set-secret.ps1 in agent-vault\bin. The value is never
# printed; the output names only the key and whether it was there.
#
# Usage:  .\remove-secret.ps1 -Name SOME_KEY
# Prints "removed: NAME" or "absent:  NAME".

param(
  [Parameter(Mandatory = $true)][string]$Name
)
$ErrorActionPreference = 'Stop'

$KeyFile   = "C:\Users\stay\.config\age\agent-vault.key"
$Vault     = "C:\Users\stay\agent-vault\secrets.env.age"
$Recipient = (Get-Content "C:\Users\stay\agent-vault\.recipient" -Raw).Trim()

$age = (Get-Command age -ErrorAction SilentlyContinue).Source
if (-not $age) { $age = "C:\Users\stay\AppData\Local\Microsoft\WinGet\Links\age.exe" }

if (-not (Test-Path $Vault)) { Write-Output "absent:  $Name"; return }

$lines = (& $age --decrypt -i $KeyFile $Vault) -split "`n" | ForEach-Object { $_.TrimEnd("`r") }

$out = @(); $found = $false
foreach ($l in $lines) {
  if ($l.Trim() -eq '') { continue }
  $i = $l.IndexOf('=')
  if ($i -gt 0 -and $l.Substring(0, $i) -eq $Name) { $found = $true; continue }
  $out += $l
}
if (-not $found) { Write-Output "absent:  $Name"; return }

$tmp = Join-Path $env:TEMP ("vault_" + [guid]::NewGuid().ToString() + ".tmp")
try {
  Set-Content -Path $tmp -Value ($out -join "`n") -NoNewline -Encoding ascii
  & $age --encrypt -r $Recipient -o $Vault $tmp
  Write-Output "removed: $Name"
} finally {
  if (Test-Path $tmp) {
    Set-Content -Path $tmp -Value ('0' * 4096) -NoNewline -Encoding ascii
    Remove-Item $tmp -Force
  }
}
