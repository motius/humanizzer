!define APP_NAME "Humanizzer"
!ifndef APP_VERSION
  !define APP_VERSION "1.1.0"
!endif
!define APP_PUBLISHER "Motius"
!define APP_URL "https://github.com/motius/humanizzer"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "Humanizzer-v${APP_VERSION}-windows-setup.exe"
InstallDir "$LOCALAPPDATA\${APP_NAME}"
RequestExecutionLevel user
SetCompressor /SOLID lzma

Page directory
Page instfiles
UninstPage confirm
UninstPage instfiles

Section "Install Humanizzer"
  SetOutPath "$INSTDIR"
  File "..\..\index.html"
  File "..\..\styles.css"
  File "..\..\app.js"
  File "..\..\manifest.webmanifest"
  File "..\..\sw.js"
  File "..\..\package.json"
  File "..\..\README.md"
  File "..\..\start-humanizzer.bat"
  File "Humanizzer.vbs"
  File "humanizzer.ico"

  SetOutPath "$INSTDIR\assets"
  File /r "..\..\assets\*.*"

  SetOutPath "$INSTDIR\bin"
  File /r "..\..\bin\*.*"

  SetOutPath "$INSTDIR\engine"
  File /r "..\..\engine\*.*"

  SetOutPath "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "wscript.exe" '"$INSTDIR\Humanizzer.vbs"' "$INSTDIR\humanizzer.ico" 0
  CreateShortCut "$SMPROGRAMS\${APP_NAME}\Uninstall ${APP_NAME}.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\${APP_NAME}.lnk" "wscript.exe" '"$INSTDIR\Humanizzer.vbs"' "$INSTDIR\humanizzer.ico" 0

  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayIcon" "$INSTDIR\humanizzer.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}" "URLInfoAbout" "${APP_URL}"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\${APP_NAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APP_NAME}"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP_NAME}"
SectionEnd
