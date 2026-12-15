Add-Type -AssemblyName System.Drawing

$assetsDir = Join-Path $PSScriptRoot "..\assets"
if (-not (Test-Path $assetsDir)) {
  New-Item -ItemType Directory -Path $assetsDir | Out-Null
}

function New-RoundedRectPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function Save-AppIcon([int]$size, [string]$outPath) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.Clear([System.Drawing.Color]::Transparent)

  $pad = [float]($size * 0.04)
  $rectSize = [float]($size - $pad * 2)
  $radius = [float]($size * 0.22)
  $bgPath = New-RoundedRectPath $pad $pad $rectSize $rectSize $radius

  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    [System.Drawing.PointF]::new(0, 0),
    [System.Drawing.PointF]::new($size, $size),
    [System.Drawing.Color]::FromArgb(255, 17, 22, 29),
    [System.Drawing.Color]::FromArgb(255, 11, 14, 18)
  )
  $g.FillPath($bgBrush, $bgPath)

  $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(95, 124, 227, 139), [Math]::Max(1.5, $size * 0.025))
  $g.DrawPath($borderPen, $bgPath)

  # Subtle top-left glow
  $glowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(30, 124, 227, 139))
  $g.FillEllipse($glowBrush, [float]($size * 0.12), [float]($size * 0.10), [float]($size * 0.65), [float]($size * 0.45))

  # Monogram "H"
  $fontSize = [float]($size * 0.50)
  $font = New-Object System.Drawing.Font("Segoe UI", $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
  $textBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 124, 227, 139))
  $g.DrawString("H", $font, $textBrush, [System.Drawing.RectangleF]::new(0, [float]($size * 0.03), $size, $size), $sf)

  # Fizzy soda accent dot
  $dotSize = [float]($size * 0.12)
  $dotBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 122, 89))
  $g.FillEllipse($dotBrush, [float]($size * 0.72), [float]($size * 0.18), $dotSize, $dotSize)

  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)

  $dotBrush.Dispose()
  $textBrush.Dispose()
  $sf.Dispose()
  $font.Dispose()
  $glowBrush.Dispose()
  $borderPen.Dispose()
  $bgBrush.Dispose()
  $bgPath.Dispose()
  $g.Dispose()
  $bmp.Dispose()
}

Save-AppIcon 512 (Join-Path $assetsDir "icon-512.png")
Save-AppIcon 192 (Join-Path $assetsDir "icon-192.png")
Save-AppIcon 180 (Join-Path $assetsDir "apple-touch-icon.png")
Save-AppIcon 32  (Join-Path $assetsDir "favicon-32.png")
Write-Output "ICONS_GENERATED"
