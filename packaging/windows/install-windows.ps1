$ErrorActionPreference = "Stop"

$srcDir = $PSScriptRoot
$installDir = Join-Path $env:LOCALAPPDATA "Humanizzer"
if (-not (Test-Path $installDir)) { New-Item -ItemType Directory -Path $installDir | Out-Null }

# Copy app files
foreach ($item in @("index.html", "styles.css", "app.js", "manifest.webmanifest", "sw.js", "package.json", "README.md", "start-humanizzer.bat", "Humanizzer.vbs")) {
  $src = Join-Path $srcDir $item
  if (Test-Path $src) { Copy-Item $src -Destination (Join-Path $installDir $item) -Force }
}
foreach ($dir in @("assets", "bin", "engine")) {
  $src = Join-Path $srcDir $dir
  $dst = Join-Path $installDir $dir
  if (Test-Path $src) {
    if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
    Copy-Item $src -Destination $dst -Recurse -Force
  }
}
if (Test-Path (Join-Path $srcDir "humanizzer.ico")) {
  Copy-Item (Join-Path $srcDir "humanizzer.ico") -Destination (Join-Path $installDir "humanizzer.ico") -Force
}

$wsh = New-Object -ComObject WScript.Shell
$iconFile = Join-Path $installDir "humanizzer.ico"
$targetVbs = Join-Path $installDir "Humanizzer.vbs"

$desktopLink = Join-Path ([Environment]::GetFolderPath("Desktop")) "Humanizzer.lnk"
$startMenuDir = Join-Path ([Environment]::GetFolderPath("Programs")) "Humanizzer"
if (-not (Test-Path $startMenuDir)) { New-Item -ItemType Directory -Path $startMenuDir | Out-Null }
$startLink = Join-Path $startMenuDir "Humanizzer.lnk"

foreach ($lnkPath in @($desktopLink, $startLink)) {
  $sc = $wsh.CreateShortcut($lnkPath)
  $sc.TargetPath = "wscript.exe"
  $sc.Arguments = "`"$targetVbs`""
  $sc.WorkingDirectory = $installDir
  if (Test-Path $iconFile) { $sc.IconLocation = "$iconFile,0" }
  $sc.Description = "Humanizzer — AI Text Humanizer & File Cleaner"
  $sc.Save()
}

Write-Host "Humanizzer installed to $installDir with Desktop and Start Menu shortcuts."
