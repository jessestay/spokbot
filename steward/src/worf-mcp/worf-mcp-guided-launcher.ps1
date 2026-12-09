# worf-mcp-guided-launcher.ps1 - detached launcher for the guided export (US-DS-25).
#
# The MCP server must start the guided export as a fully independent
# process: it outlives the MCP server (the export waits for the owner to
# authenticate in person) and its JSON state lines stream to a log file
# the server's status action reads. Doing that from Node on Windows is
# a quoting trap - a file descriptor passed as stdio kills the child
# silently, and a -Command string mangles its inner quotes - so the
# server spawns THIS script instead, and Start-Process (PowerShell's
# own process API, with native argument handling) does the real launch
# with output redirection.

param(
  [Parameter(Mandatory = $true)][string]$Script,
  [Parameter(Mandatory = $true)][string]$Log
)

$p = Start-Process -FilePath 'powershell.exe' `
  -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $Script) `
  -RedirectStandardOutput $Log `
  -RedirectStandardError "$Log.err" `
  -WindowStyle Hidden `
  -PassThru
# Record the guided process id beside the log: the MCP server's start
# action treats an earlier run as still in progress only while this
# process is actually alive, so a crashed or killed run never wedges
# every future start behind a stale 'already running'.
Set-Content -Path "$Log.pid" -Value $p.Id -Encoding ASCII
