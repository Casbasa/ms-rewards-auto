@echo off
title Tao Shortcut Desktop
echo ====================================================
echo   Dang tao Shortcut MS Rewards Auto ra Desktop...
echo ====================================================
powershell -ExecutionPolicy Bypass -File "%~dp0src\desktop-shortcut-helper.ps1"
echo.
echo ====================================================
echo   [OK] Da tao thanh cong Shortcut ngoai Desktop!
echo   (Khong tu mo khi khoi dong Windows)
echo ====================================================
echo.
pause
