Add-Type -AssemblyName System.Drawing

$pngPath = Join-Path $PSScriptRoot "..\..\assets\icon-192.png"
$icoPath = Join-Path $PSScriptRoot "humanizzer.ico"

# Write standard PNG-backed ICO (supported since Windows Vista+) for crisp 192x192 icon
$pngBytes = [System.IO.File]::ReadAllBytes($pngPath)
$ms = New-Object System.IO.MemoryStream
$bw = New-Object System.IO.BinaryWriter($ms)

# ICONDIR header (6 bytes)
$bw.Write([UInt16]0)     # Reserved
$bw.Write([UInt16]1)     # Type: 1 = ICO
$bw.Write([UInt16]1)     # Image count

# ICONDIRENTRY (16 bytes)
$bw.Write([Byte]192)     # Width
$bw.Write([Byte]192)     # Height
$bw.Write([Byte]0)       # Color palette
$bw.Write([Byte]0)       # Reserved
$bw.Write([UInt16]1)     # Color planes
$bw.Write([UInt16]32)    # Bits per pixel
$bw.Write([UInt32]$pngBytes.Length)
$bw.Write([UInt32]22)    # Offset = 6 + 16

$bw.Write($pngBytes)
$bw.Flush()
[System.IO.File]::WriteAllBytes($icoPath, $ms.ToArray())
$bw.Dispose()
$ms.Dispose()
Write-Output "ICO_GENERATED: $icoPath"
