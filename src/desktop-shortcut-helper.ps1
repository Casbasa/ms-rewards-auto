$WshShell = New-Object -ComObject WScript.Shell
$DesktopPath = [System.Environment]::GetFolderPath('Desktop')
$CurrentDir = Split-Path -Parent $PSScriptRoot

# 1. Shortcut Chay Tool
$DesktopShortcut = $WshShell.CreateShortcut("$DesktopPath\MS Rewards Auto.lnk")
$DesktopShortcut.TargetPath = "$CurrentDir\start-silent.vbs"
$DesktopShortcut.WorkingDirectory = "$CurrentDir"
$DesktopShortcut.Description = "Chay MS Rewards Auto Tool an ngam"
$DesktopShortcut.Save()

# 2. Shortcut Tat Tool
$ExitShortcut = $WshShell.CreateShortcut("$DesktopPath\Tat MS Rewards.lnk")
$ExitShortcut.TargetPath = "$CurrentDir\Tat-Tool.bat"
$ExitShortcut.WorkingDirectory = "$CurrentDir"
$ExitShortcut.Description = "Tat hoan toan MS Rewards Auto Tool"
$ExitShortcut.Save()

Write-Host "[OK] Da tao Shortcut ngoai Desktop thanh cong!" -ForegroundColor Green
