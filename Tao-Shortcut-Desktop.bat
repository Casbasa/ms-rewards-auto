@echo off
title Tao Shortcut Desktop
echo ====================================================
echo   Dang tao Shortcut MS Rewards Auto ra Desktop...
echo ====================================================
set "TOOL_DIR=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$w=New-Object -ComObject WScript.Shell; $d=[Environment]::GetFolderPath('Desktop'); $c=$env:TOOL_DIR.TrimEnd('\'); $s1=$w.CreateShortcut(\"$d\MS Rewards Auto.lnk\"); $s1.TargetPath=\"$c\start-silent.vbs\"; $s1.WorkingDirectory=$c; $s1.Save(); $s2=$w.CreateShortcut(\"$d\Tat MS Rewards.lnk\"); $s2.TargetPath=\"$c\Tat-Tool.bat\"; $s2.WorkingDirectory=$c; $s2.Save()"
echo.
echo [OK] Da tao thanh cong 2 Shortcut ngoai Desktop!
pause
