param(
  [string]$Version = "1.1.0",
  [string]$OutDir = ""
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$rootDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
if (-not $OutDir) { $OutDir = Join-Path $rootDir "dist" }
if (-not (Test-Path $OutDir)) { New-Item -ItemType Directory -Path $OutDir | Out-Null }

# Generate .ico if missing
& (Join-Path $PSScriptRoot "make-ico.ps1")

# 1. Portable ZIP bundle (works on any Windows 10/11 PC with Node.js)
$stage = Join-Path ([System.IO.Path]::GetTempPath()) ("humanizzer-win-" + [System.Guid]::NewGuid().ToString("N"))
$pkgRoot = Join-Path $stage "Humanizzer-v$Version-windows"
New-Item -ItemType Directory -Path $pkgRoot | Out-Null

foreach ($f in @("index.html", "styles.css", "app.js", "manifest.webmanifest", "sw.js", "package.json", "README.md", "start-humanizzer.bat")) {
  Copy-Item (Join-Path $rootDir $f) -Destination (Join-Path $pkgRoot $f) -Force
}
foreach ($d in @("assets", "bin", "engine")) {
  Copy-Item (Join-Path $rootDir $d) -Destination (Join-Path $pkgRoot $d) -Recurse -Force
}
Copy-Item (Join-Path $PSScriptRoot "Humanizzer.vbs") -Destination (Join-Path $pkgRoot "Humanizzer.vbs") -Force
Copy-Item (Join-Path $PSScriptRoot "humanizzer.ico") -Destination (Join-Path $pkgRoot "humanizzer.ico") -Force
Copy-Item (Join-Path $PSScriptRoot "install-windows.ps1") -Destination (Join-Path $pkgRoot "install-windows.ps1") -Force

$zipPath = Join-Path $OutDir "Humanizzer-v$Version-windows-portable.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
[System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $zipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)
Remove-Item $stage -Recurse -Force
Write-Output "WINDOWS_ZIP_BUILT: $zipPath"

# 2. NSIS GUI Installer (.exe) if makensis is installed (preinstalled on GitHub windows-latest)
$makensis = Get-Command makensis -ErrorAction SilentlyContinue
if (-not $makensis -and (Test-Path "C:\Program Files (x86)\NSIS\makensis.exe")) {
  $makensis = "C:\Program Files (x86)\NSIS\makensis.exe"
}
if ($makensis) {
  $nsiPath = Join-Path $PSScriptRoot "humanizzer.nsi"
  & $makensis "/DAPP_VERSION=$Version" $nsiPath
  $builtExe = Join-Path $PSScriptRoot "Humanizzer-v$Version-windows-setup.exe"
  if (Test-Path $builtExe) {
    Move-Item $builtExe -Destination (Join-Path $OutDir "Humanizzer-v$Version-windows-setup.exe") -Force
    Write-Output "WINDOWS_EXE_BUILT: $(Join-Path $OutDir "Humanizzer-v$Version-windows-setup.exe")"
  }
} else {
  Write-Output "NSIS not present locally; skipping .exe (will build on GitHub Actions windows-latest)."
}
