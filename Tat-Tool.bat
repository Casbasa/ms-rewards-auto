@echo off
title Tat MS Rewards Auto Tool
color 0C
echo ====================================================
echo    Dang tat toan bo MS Rewards Auto Tool...
echo ====================================================

:: Giai phong port 3000 va dong tien trinh Chrome/Edge chay bang profile cua tool
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }; Get-CimInstance Win32_Process -Filter \"Name='chrome.exe' OR Name='msedge.exe'\" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -like '*ms-rewards-auto*profile*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" 2>nul

echo.
echo [OK] Da tat toan bo tien trinh cua Tool!
echo Cua so se tu dong dong sau 2 giay...
timeout /t 2 /nobreak >nul

