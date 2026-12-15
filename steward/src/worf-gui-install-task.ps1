# worf-gui-install-task.ps1 - register + start the Worf-Gui scheduled
# task (US-DS-21). Mirrors install-task.ps1 (the Worf-DataSteward
# pattern): interactive logon, limited run level, hidden PowerShell.
$ErrorActionPreference = 'Stop'
$gui = 'C:\Users\stay\data-steward\bin\worf-gui.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$gui`""
$trigger = New-ScheduledTaskTrigger -AtLogOn -User 'stay'
$principal = New-ScheduledTaskPrincipal -UserId 'stay' -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Days 0) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'Worf-Gui' -Action $action -Trigger $trigger `
  -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName 'Worf-Gui'
Start-Sleep -Seconds 3
$t = Get-ScheduledTask -TaskName 'Worf-Gui'
$i = Get-ScheduledTaskInfo -TaskName 'Worf-Gui'
Write-Output ("task state: {0}; last run: {1}; last result: {2}" -f $t.State, $i.LastRunTime, $i.LastTaskResult)
