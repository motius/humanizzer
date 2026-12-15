@echo off
cd /d "%~dp0"
node bin\humanizzer.mjs --app
if %errorlevel% neq 0 (
  echo Node.js 22+ is required to run the local Humanizzer app launcher.
  pause
)
