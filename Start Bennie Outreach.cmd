@echo off
setlocal
cd /d "%~dp0"
if exist "runtime\node.exe" (
  "runtime\node.exe" scripts\portable-outreach.mjs
  if errorlevel 1 pause
  exit /b
)
where node >nul 2>nul
if errorlevel 1 (
  echo Bennie Outreach needs Node.js 26. Install it once and reopen this file.
  start "" "https://nodejs.org/"
  pause
  exit /b 1
)
node scripts\portable-outreach.mjs
if errorlevel 1 pause
