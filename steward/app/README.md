# WorfApp — the Worf native desktop app (US-DS-30)

A native Windows desktop application for configuring and running
Worf, so managing the vault never requires a browser. The web GUI
(US-DS-21) remains available beside it.

## What it is

- `WorfApp.cs` — the whole app: one C# WinForms source file, .NET
  Framework, no external packages. It is a front-end to Worf's
  existing localhost stack — the steward service (127.0.0.1:23911)
  and the management backend the web GUI serves (127.0.0.1:23912) —
  under the owner token. It implements no vault logic of its own.
- `build-worf-app.ps1` — compiles `WorfApp.cs` with the C#
  compiler that ships inside the .NET Framework
  (`%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`). No SDK
  download, no package restore: reproducible from this source alone.
  The built `WorfApp.exe` is never committed; the installer builds it
  on the target machine.
- Launched by `src\worf-app-open.ps1` (installed to `bin\`), which
  ensures the steward service and the management backend are running,
  decrypts the owner token from Worf's existing token store in
  memory, and starts the exe with the token in the child process's
  environment only. Desktop and Start Menu shortcuts created by the
  installer point at the launcher.

## Rails

- The token is held in memory only — never written to disk, logged,
  or displayed. Started without the launcher, the app shows an
  unauthenticated state with every action disabled.
- No feature returns or displays a stored password value; there is
  deliberately no reveal path in the app. A generated one-time code
  is shown in the app window only and is never logged or filed.
  TOTP seeds are never displayed.
- The app log (`logs\app.log`) is metadata only: timestamp, action,
  key name, receipt (US-DS-28).

## Headless checks

The app carries the hooks its suite (tests\worf-app-tests.ps1) drives:

- `WorfApp.exe --selftest <result.jsonl>` — exercises health, status,
  entries, an add/edit/delete cycle for one caller-named key, a
  feature-toggle round-trip (restored), a TOTP code fetch (records
  the code's length only, never the code), and the clients read;
  writes one metadata-only JSON line per step. Exit 0 = all steps ok,
  1 = a step failed, 2 = no token in the environment.
- `WorfApp.exe --posture <result.json>` — runs `bin\worf-posture.ps1`
  and records only the overall verdict and the check count.
