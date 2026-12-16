# worf-browser-signin.ps1 - the desktop driver for a delegated
# sign-in (US-DS-33/US-DS-34).
#
# The flow, end to end:
#   1. The caller's browser tooling (or -Open, which hands the URL to
#      the operating system's default browser - whichever browser the
#      owner runs, by construction) navigates to the login page.
#   2. The browser's own native default autofill gets its window to
#      act. Nothing in this file - or in Worf - reads, types, or
#      stores the credential; the browser's own store is the only
#      store involved.
#   3. The caller observes the resulting page state and passes it as
#      -Probe: signed_in | no_saved_login | vault_locked |
#      still_on_login | page_unreachable.
#   4. Worf classifies the outcome (registry home check + the stop
#      rules) and returns the receipt this script prints.
#
# A missing -Probe is reported as still_on_login, which Worf treats
# as a stop: an unobserved sign-in is never claimed as done.
#
# Usage:  .\worf-browser-signin.ps1 -Key SOME_LOGIN -Url https://example.test/login -Probe signed_in [-Open]

param(
  [Parameter(Mandatory = $true)][string]$Key,
  [Parameter(Mandatory = $true)][string]$Url,
  [string]$Probe,
  [switch]$Open,
  [string]$Root = (Join-Path $env:USERPROFILE 'data-steward'),
  [int]   $Port = 23911
)
$ErrorActionPreference = 'Stop'

if ($Open) {
  # The OS default browser IS the owner's browser - Brave, Chrome,
  # Firefox, Edge, whatever they run. Worf names no browser and
  # hooks nothing browser-specific; autofill is the browser's own.
  Start-Process $Url
}

if (-not $Probe) { $Probe = 'still_on_login' }

$call = Join-Path $PSScriptRoot 'worf-call.ps1'
& $call -Action 'browser_signin' -Key $Key -Probe $Probe -AsOwner -Root $Root -Port $Port
