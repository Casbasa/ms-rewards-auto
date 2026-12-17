@echo off
title MS Rewards Auto Tool v2
color 0A
echo ====================================================
echo    Dang khoi chay MS Rewards Auto Tool v2...
echo ====================================================

cd /d "%~dp0"

:: Kiem tra Node.js da cai dat chua
where node >nul 2>nul
if %errorlevel% neq 0 (
  color 0C
  echo [LOI] Khong tim thay Node.js tren may!
  echo Vui long cai dat Node.js tai: https://nodejs.org
  echo.
  pause
  exit /b
)

:: Tu dong cai thu vien neu chua co node_modules
if not exist "node_modules\" (
  echo [INFO] Lan dau chay: Dang tu dong cai dat thu vien ^(npm install^)...
  call npm install
  if %errorlevel% neq 0 (
    color 0C
    echo [LOI] Khong the cai dat thu vien! Hay kiem tra ket noi mang roi thu lai.
    echo.
    pause
    exit /b
  )
)

if not exist "headless-shell\" (
  echo [INFO] Lan dau chay: Dang tai chrome-headless-shell de chay an sach se...
  call "%~dp0node_modules\.bin\browsers.cmd" install chrome-headless-shell@127.0.6533.88 --path "%~dp0headless-shell"
)

:: Chay Server (Server se tu dong mo trinh duyet khi san sang)
node server.js
pause

