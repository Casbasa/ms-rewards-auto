@echo off
title Tat MS Rewards Auto Tool
color 0C
echo ====================================================
echo    Dang tat toan bo MS Rewards Auto Tool...
echo ====================================================

:: Giai phong port 3000 va dong tien trinh Chrome/Edge/headless-shell chay bang profile cua tool
set "PROFILE_DIR=%~dp0profile"
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }; $p = $env:PROFILE_DIR; Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' OR Name='msedge.exe' OR Name='chrome-headless-shell.exe'\" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($p, [System.StringComparison]::OrdinalIgnoreCase) -ge 0 } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" 2>nul

echo.
echo [OK] Da tat toan bo tien trinh cua Tool!
echo Cua so se tu dong dong sau 2 giay...
timeout /t 2 /nobreak >nul

