@echo off
setlocal
echo ===================================================
echo   WinCrypt/88 - Local Crypto & Typography Suite
echo ===================================================

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [ERROR] Node.js 20+ is required. Please install Node.js and reopen VS Code.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
  if %errorlevel% neq 0 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

echo Starting WinCrypt/88 at http://localhost:3000 ...
start "" "http://localhost:3000"
call npm run dev
