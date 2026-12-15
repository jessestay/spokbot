# build-worf-app.ps1 - build the Worf native desktop app (US-DS-30).
#
# Compiles app\WorfApp.cs into a native Windows executable with the
# C# compiler that ships inside the .NET Framework itself
# (%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe). No SDK is
# downloaded and no package is restored: the build is reproducible
# from the repo source alone on any machine that can run Worf.
#
# The app is a WinForms front-end to Worf's localhost stack. It holds
# no vault logic and no secret; the compiler output is the only
# artifact, and it is never committed to the repo - the installer
# (US-DS-29 + the US-DS-30 app step) builds it on the target machine.
#
# Usage:
#   powershell -File build-worf-app.ps1 [-Source <WorfApp.cs>]
#     [-OutFile <WorfApp.exe>]
# Prints one metadata-only JSON receipt; exit 0 on success.

param(
  [string]$Source  = (Join-Path $PSScriptRoot 'WorfApp.cs'),
  [string]$OutFile = (Join-Path $PSScriptRoot 'WorfApp.exe')
)

$ErrorActionPreference = 'Stop'

function Find-Csc {
  $candidates = @(
    (Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'),
    (Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe')
  )
  foreach ($c in $candidates) { if (Test-Path $c) { return $c } }
  return $null
}

try {
  if (-not (Test-Path $Source)) {
    Write-Output (@{ receipt = 'blocked'; reason = 'source_not_found'; source = $Source } | ConvertTo-Json -Compress)
    exit 2
  }
  $csc = Find-Csc
  if (-not $csc) {
    Write-Output (@{ receipt = 'blocked'; reason = 'csc_not_found' } | ConvertTo-Json -Compress)
    exit 2
  }
  $fx = Split-Path $csc -Parent
  $refs = @('System.dll', 'System.Core.dll', 'System.Drawing.dll',
            'System.Windows.Forms.dll', 'System.Web.Extensions.dll') |
          ForEach-Object { Join-Path $fx $_ }
  foreach ($r in $refs) {
    if (-not (Test-Path $r)) {
      Write-Output (@{ receipt = 'blocked'; reason = 'reference_missing'; reference = (Split-Path $r -Leaf) } | ConvertTo-Json -Compress)
      exit 2
    }
  }
  $outDir = Split-Path $OutFile -Parent
  if ($outDir) { New-Item -ItemType Directory -Force -Path $outDir | Out-Null }
  $cscArgs = @('/nologo', '/target:winexe', '/optimize+', '/platform:anycpu')
  foreach ($r in $refs) { $cscArgs += ("/reference:" + $r) }
  $cscArgs += ("/out:" + $OutFile)
  $cscArgs += $Source
  $output = & $csc $cscArgs 2>&1
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $OutFile)) {
    Write-Output (@{ receipt = 'blocked'; reason = 'compile_failed'; detail = ($output | Out-String).Trim() } | ConvertTo-Json -Compress)
    exit 1
  }
  $info = Get-Item $OutFile
  Write-Output (@{ receipt = 'done'; exe = $info.Name; bytes = $info.Length; compiler = 'csc.exe (in-box .NET Framework)' } | ConvertTo-Json -Compress)
  exit 0
} catch {
  Write-Output (@{ receipt = 'blocked'; reason = 'build_failed'; detail = $_.Exception.Message } | ConvertTo-Json -Compress)
  exit 1
}
