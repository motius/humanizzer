@echo off
setlocal enabledelayedexpansion
title Humanizzer Installer
color 0A

echo.
echo  ============================================
echo   Humanizzer - Auto Installer for Windows
echo  ============================================
echo.

:: Check for Node.js
where node >nul 2>nul
if %ERRORLEVEL% neq 0 (
  echo  [ERROR] Node.js 22+ is required but not found.
  echo  Download free from: https://nodejs.org/
  echo.
  pause
  exit /b 1
)

:: Check Node version
for /f "tokens=*" %%v in ('node -v') do set NODE_VER=%%v
echo  [OK] Found Node.js !NODE_VER!

:: Install directory
set "INSTALL_DIR=%LOCALAPPDATA%\Humanizzer"
set "ZIP_URL=https://github.com/motius/humanizzer/archive/refs/heads/main.zip"
set "TMP_ZIP=%TEMP%\humanizzer-install.zip"

echo.
echo  Installing to: %INSTALL_DIR%
echo  Downloading Humanizzer...

:: Create install directory
if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"

:: Download via PowerShell
powershell -NoProfile -Command "try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -Uri '%ZIP_URL%' -OutFile '%TMP_ZIP%' -UseBasicParsing } catch { Write-Host 'DOWNLOAD_FAILED'; exit 1 }"
if %ERRORLEVEL% neq 0 (
  echo  [ERROR] Download failed. Check your internet connection.
  pause
  exit /b 1
)

echo  [OK] Downloaded. Extracting...

:: Extract via PowerShell
powershell -NoProfile -Command "Expand-Archive -Path '%TMP_ZIP%' -DestinationPath '%TEMP%\humanizzer-extract' -Force"
if %ERRORLEVEL% neq 0 (
  echo  [ERROR] Extraction failed.
  pause
  exit /b 1
)

:: Move files (strip the humanizzer-main subfolder)
xcopy /E /I /Y /Q "%TEMP%\humanizzer-extract\humanizzer-main\*" "%INSTALL_DIR%\" >nul
rd /S /Q "%TEMP%\humanizzer-extract" 2>nul
del "%TMP_ZIP%" 2>nul

echo  [OK] Extracted to %INSTALL_DIR%

:: Install npm global command
echo  Installing global 'humanizzer' command...
cd /d "%INSTALL_DIR%"
call npm install -g . 2>nul
if %ERRORLEVEL% neq 0 (
  echo  [NOTE] Global npm install skipped. You can run 'npm install -g .' manually later.
)

:: Create Desktop shortcut
echo  Creating Desktop shortcut...
set "SHORTCUT=%USERPROFILE%\Desktop\Humanizzer.lnk"
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut('%SHORTCUT%'); $sc.TargetPath = 'node'; $sc.Arguments = '"%INSTALL_DIR%\bin\humanizzer.mjs" --app'; $sc.WorkingDirectory = '%INSTALL_DIR%'; $sc.IconLocation = '%INSTALL_DIR%\assets\icon-512.png'; $sc.Description = 'Humanizzer - AI Text Humanizer and File Cleaner'; $sc.Save()"

:: Create Start Menu shortcut
set "STARTMENU=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Humanizzer.lnk"
powershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut('%STARTMENU%'); $sc.TargetPath = 'node'; $sc.Arguments = '"%INSTALL_DIR%\bin\humanizzer.mjs" --app'; $sc.WorkingDirectory = '%INSTALL_DIR%'; $sc.IconLocation = '%INSTALL_DIR%\assets\icon-512.png'; $sc.Description = 'Humanizzer - AI Text Humanizer and File Cleaner'; $sc.Save()"

echo  [OK] Shortcuts created on Desktop and Start Menu.

echo.
echo  ============================================
echo   Installation complete!
echo  ============================================
echo.
echo  Launch Humanizzer by:
echo    - Double-clicking "Humanizzer" on your Desktop
echo    - Or typing: humanizzer
echo    - Or processing a file: humanizzer essay.docx --write
echo.
echo  Enjoy! 100%% offline, zero limits.
echo.
pause
