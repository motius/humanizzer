Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

$assetsDir = Join-Path $PSScriptRoot "..\assets"
if (-not (Test-Path $assetsDir)) { New-Item -ItemType Directory -Path $assetsDir | Out-Null }

function New-RR([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function Draw-Pill($g, [float]$x, [float]$y, [float]$w, [float]$h, $bgColor, $borderColor, [string]$text, $font, $textColor) {
  $p = New-RR $x $y $w $h ($h / 2)
  $b = New-Object System.Drawing.SolidBrush($bgColor)
  $pen = New-Object System.Drawing.Pen($borderColor, 1.2)
  $g.FillPath($b, $p)
  $g.DrawPath($pen, $p)
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
  $tb = New-Object System.Drawing.SolidBrush($textColor)
  $g.DrawString($text, $font, $tb, [System.Drawing.RectangleF]::new($x, $y, $w, $h), $sf)
  $tb.Dispose(); $sf.Dispose(); $pen.Dispose(); $b.Dispose(); $p.Dispose()
}

function Save-GifFrames($bitmaps, [string]$outPath) {
  $enc = New-Object System.Windows.Media.Imaging.GifBitmapEncoder
  foreach ($bmp in $bitmaps) {
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $ms.Position = 0
    $dec = [System.Windows.Media.Imaging.BitmapDecoder]::Create($ms, [System.Windows.Media.Imaging.BitmapCreateOptions]::PreservePixelFormat, [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad)
    $enc.Frames.Add($dec.Frames[0])
    $ms.Dispose()
  }
  $fs = [System.IO.File]::Open($outPath, [System.IO.FileMode]::Create)
  $enc.Save($fs)
  $fs.Close()
}

# Colors
$cBg       = [System.Drawing.Color]::FromArgb(255, 13, 15, 18)
$cPanel    = [System.Drawing.Color]::FromArgb(255, 23, 28, 36)
$cRaise    = [System.Drawing.Color]::FromArgb(255, 20, 24, 31)
$cLine     = [System.Drawing.Color]::FromArgb(40, 255, 255, 255)
$cInk      = [System.Drawing.Color]::FromArgb(255, 238, 242, 247)
$cSoft     = [System.Drawing.Color]::FromArgb(255, 185, 194, 207)
$cMute     = [System.Drawing.Color]::FromArgb(255, 130, 141, 157)
$cAccent   = [System.Drawing.Color]::FromArgb(255, 124, 227, 139)
$cAccentBg = [System.Drawing.Color]::FromArgb(35, 124, 227, 139)
$cSoda     = [System.Drawing.Color]::FromArgb(255, 255, 122, 89)
$cSodaBg   = [System.Drawing.Color]::FromArgb(38, 255, 122, 89)
$cRed      = [System.Drawing.Color]::FromArgb(255, 255, 123, 114)
$cRedBg    = [System.Drawing.Color]::FromArgb(40, 255, 123, 114)
$cAmber    = [System.Drawing.Color]::FromArgb(255, 242, 204, 96)
$cAmberBg  = [System.Drawing.Color]::FromArgb(40, 242, 204, 96)
$cBlue     = [System.Drawing.Color]::FromArgb(255, 121, 192, 255)
$cBlueBg   = [System.Drawing.Color]::FromArgb(40, 121, 192, 255)

$fTitle = New-Object System.Drawing.Font("Segoe UI", 15, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fSub   = New-Object System.Drawing.Font("Segoe UI", 12, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fBody  = New-Object System.Drawing.Font("Segoe UI", 14, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$fMono  = New-Object System.Drawing.Font("Consolas", 12, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$fSmall = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)

# ============================================================================
# 1. Animated User Screen View (assets/app-screen-demo.gif)
# ============================================================================
$W = 960; $H = 560
$outWords = @(
  "Located", "in", "Austin,", "TerraGrid", "is", "a", "key", "clean-energy", "project.",
  "It", "uses", "open", "standards", "and", "smart", "sensors", "to", "help", "cities",
  "manage", "power", "more", "reliably."
)

$screenFrames = New-Object System.Collections.ArrayList
for ($step = 0; $step -le $outWords.Count; $step++) {
  $bmp = New-Object System.Drawing.Bitmap($W, $H)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.Clear($cBg)

  # Top App Window Bar
  $barBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 18, 22, 29))
  $g.FillRectangle($barBrush, 0, 0, $W, 50)
  $linePen = New-Object System.Drawing.Pen($cLine, 1)
  $g.DrawLine($linePen, 0, 50, $W, 50)

  # Logo badge
  $logoPath = New-RR 20 11 28 28 7
  $accentBrush = New-Object System.Drawing.SolidBrush($cAccent)
  $g.FillPath($accentBrush, $logoPath)
  $darkText = New-Object System.Drawing.SolidBrush($cBg)
  $g.DrawString("H", $fTitle, $darkText, 27, 14)

  $inkBrush = New-Object System.Drawing.SolidBrush($cInk)
  $muteBrush = New-Object System.Drawing.SolidBrush($cMute)
  $softBrush = New-Object System.Drawing.SolidBrush($cSoft)
  $g.DrawString("Humanizzer", $fTitle, $inkBrush, 56, 15)
  Draw-Pill $g 158 13 84 24 $cRaise $cLine "by Motius" $fSmall $cMute

  Draw-Pill $g 698 11 112 28 $cAccentBg $cAccent "Install App" $fSmall $cAccent
  Draw-Pill $g 820 11 120 28 $cSodaBg $cSoda "Buy Me Soda" $fSmall $cSoda

  # Card 1: Inspector (Input & WP:AISIGNS)
  $c1 = New-RR 24 68 912 162 14
  $panelBrush = New-Object System.Drawing.SolidBrush($cPanel)
  $g.FillPath($panelBrush, $c1)
  $g.DrawPath($linePen, $c1)

  $g.DrawString("1. Input & WP:AISIGNS Inspector", $fSub, $inkBrush, 42, 82)
  Draw-Pill $g 716 78 202 24 $cAccentBg $cAccent "essay-draft.docx (Local)" $fSmall $cAccent

  $box1 = New-RR 42 112 876 74 10
  $raiseBrush = New-Object System.Drawing.SolidBrush($cRaise)
  $g.FillPath($raiseBrush, $box1)
  $g.DrawPath($linePen, $box1)

  # Highlighted raw AI text inside Inspector
  Draw-Pill $g 54 122 80 22 $cRedBg $cRed "Certainly!" $fSmall $cRed
  $g.DrawString("Nestled in the heart of Austin,", $fBody, $softBrush, 140, 123)
  Draw-Pill $g 346 122 48 22 $cAccentBg $cAccent "ZWSP" $fMono $cAccent
  $g.DrawString("TerraGrid", $fBody, $softBrush, 400, 123)
  Draw-Pill $g 466 122 140 22 $cBlueBg $cBlue "serves as a pivotal" $fSmall $cBlue
  $g.DrawString("milestone,", $fBody, $softBrush, 612, 123)
  Draw-Pill $g 684 122 214 22 $cAmberBg $cAmber "highlighting its importance" $fSmall $cAmber

  $g.DrawString("Additionally, it utilizes open standards", $fBody, $softBrush, 54, 154)
  Draw-Pill $g 304 153 162 22 $cRedBg $cRed "contentReference[0]" $fMono $cRed
  $g.DrawString("at example.org", $fBody, $softBrush, 474, 154)
  Draw-Pill $g 574 153 182 22 $cRedBg $cRed "?utm_source=chatgpt" $fMono $cRed

  # Chips Row
  Draw-Pill $g 42 196 146 24 $cRedBg $cRed "2 chatbot & citation" $fSmall $cRed
  Draw-Pill $g 196 196 130 24 $cAmberBg $cAmber "3 AI vocab & puff" $fSmall $cAmber
  Draw-Pill $g 334 196 132 24 $cBlueBg $cBlue "1 copula avoidance" $fSmall $cBlue
  Draw-Pill $g 474 196 130 24 $cAccentBg $cAccent "1 invisible char" $fSmall $cAccent
  $g.DrawString("WP:AISIGNS Score:  78/100  ->  4/100", $fSub, $accentBrush, 668, 199)

  # Card 2: Word-by-Word Legible Output
  $c2 = New-RR 24 246 912 292 14
  $g.FillPath($panelBrush, $c2)
  $g.DrawPath($linePen, $c2)

  $g.DrawString("2. Legible Word-by-Word Humanized Output (< 1 Hour Guaranteed)", $fSub, $inkBrush, 42, 260)
  $pct = [int]([Math]::Round(($step / [double]$outWords.Count) * 100))
  $etaSec = [Math]::Max(0, [int]([Math]::Ceiling(($outWords.Count - $step) * 0.35)))
  $telemetry = "Words: $step / $($outWords.Count) ($pct%)  |  160 WPM  |  " + ($(if ($step -eq $outWords.Count) { "Completed in 8s" } else { "Remaining: ${etaSec}s (< 1 hr)" }))
  $g.DrawString($telemetry, $fSmall, $softBrush, 42, 286)

  # Progress Track
  $track = New-RR 42 308 876 8 4
  $g.FillPath($raiseBrush, $track)
  if ($pct -gt 0) {
    $fillW = [Math]::Max(10, [float](876 * ($pct / 100.0)))
    $fill = New-RR 42 308 $fillW 8 4
    $g.FillPath($accentBrush, $fill)
    $fill.Dispose()
  }

  # Typed text surface
  $outBox = New-RR 42 328 876 144 10
  $g.FillPath($raiseBrush, $outBox)
  $g.DrawPath($linePen, $outBox)

  $typedStr = if ($step -gt 0) { ($outWords[0..($step - 1)] -join " ") } else { "" }
  $caret = if ($step -lt $outWords.Count -and ($step % 2 -eq 0)) { "|" } elseif ($step -lt $outWords.Count) { "" } else { "" }
  $displayStr = $typedStr + $caret
  $fOut = New-Object System.Drawing.Font("Segoe UI", 17, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
  $g.DrawString($displayStr, $fOut, $inkBrush, [System.Drawing.RectangleF]::new(60, 346, 840, 112))
  $fOut.Dispose()

  # Bottom Controls Bar
  Draw-Pill $g 42 486 92 34 $cRaise $cLine "Pause" $fSmall $cInk
  Draw-Pill $g 144 486 126 34 $cRaise $cLine "Finish Instantly" $fSmall $cInk
  Draw-Pill $g 648 486 124 34 $cAccent $cAccent "Copy Text" $fSmall $cBg
  Draw-Pill $g 782 486 136 34 $cRaise $cAccent "Download File" $fSmall $cAccent

  $screenFrames.Add($bmp) | Out-Null

  $outBox.Dispose(); $track.Dispose(); $c2.Dispose(); $box1.Dispose(); $c1.Dispose()
  $raiseBrush.Dispose(); $panelBrush.Dispose(); $softBrush.Dispose(); $muteBrush.Dispose()
  $inkBrush.Dispose(); $darkText.Dispose(); $accentBrush.Dispose(); $logoPath.Dispose()
  $linePen.Dispose(); $barBrush.Dispose(); $g.Dispose()
}

Save-GifFrames $screenFrames (Join-Path $assetsDir "app-screen-demo.gif")
foreach ($b in $screenFrames) { $b.Dispose() }

# ============================================================================
# 2. Animated Before & After Comparison (assets/before-after-demo.gif)
# ============================================================================
$W2 = 960; $H2 = 460
$cases = @(
  @{
    rule = "WP:COLLABCOMM & Invisible Unicode (U+200B)"
    before = "Certainly! Here is an overview: Clean[ZWSP]Paste works well. I hope this helps!"
    after  = "CleanPaste works well."
    score  = "Score: 68 -> 0"
  },
  @{
    rule = "WP:AINOCOPULA & WP:AIVOCAB"
    before = "SolarGrid serves as a pivotal tool and utilizes sensors to delve into grid data."
    after  = "SolarGrid is a key tool and uses sensors to look into grid data."
    score  = "Score: 54 -> 0"
  },
  @{
    rule = "WP:AIPUFFERY & WP:SUPERFICIAL"
    before = "Nestled in the heart of Oslo, the lab opened in 2022, highlighting its enduring legacy."
    after  = "Located in Oslo, the lab opened in 2022."
    score  = "Score: 62 -> 0"
  },
  @{
    rule = "WP:AIPARALLEL & WP:UTMSOURCE"
    before = "It is not just fast - it is reliable. Link: example.org/?utm_source=chatgpt.com"
    after  = "It is both fast and reliable. Link: example.org/"
    score  = "Score: 48 -> 0"
  }
)

$baFrames = New-Object System.Collections.ArrayList
for ($ci = 0; $ci -lt $cases.Count; $ci++) {
  $c = $cases[$ci]
  $words = $c.after.Split(" ")
  for ($wi = 0; $wi -le $words.Count; $wi++) {
    # Subsample slightly to keep frame count crisp (~30 frames total)
    if ($wi -lt $words.Count -and ($wi % 2 -eq 1)) { continue }

    $bmp = New-Object System.Drawing.Bitmap($W2, $H2)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.Clear($cBg)

    $inkBrush = New-Object System.Drawing.SolidBrush($cInk)
    $softBrush = New-Object System.Drawing.SolidBrush($cSoft)
    $panelBrush = New-Object System.Drawing.SolidBrush($cPanel)
    $raiseBrush = New-Object System.Drawing.SolidBrush($cRaise)
    $accentBrush = New-Object System.Drawing.SolidBrush($cAccent)
    $redBrush = New-Object System.Drawing.SolidBrush($cRed)
    $linePen = New-Object System.Drawing.Pen($cLine, 1)

    $g.DrawString("Humanizzer — Before & After (Wikipedia WP:AISIGNS)", $fTitle, $inkBrush, 24, 20)
    Draw-Pill $g 710 18 226 28 $cAccentBg $cAccent $c.score $fSmall $cAccent

    # Rule banner
    Draw-Pill $g 24 62 460 30 $cBlueBg $cBlue ("Rule " + ($ci + 1) + "/4: " + $c.rule) $fSmall $cBlue

    # Left Card: BEFORE
    $left = New-RR 24 108 446 324 16
    $g.FillPath($panelBrush, $left)
    $redPen = New-Object System.Drawing.Pen($cRed, 1.2)
    $g.DrawPath($redPen, $left)
    Draw-Pill $g 42 126 168 26 $cRedBg $cRed "BEFORE (AI Output)" $fSmall $cRed
    $fBig = New-Object System.Drawing.Font("Segoe UI", 17, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
    $g.DrawString($c.before, $fBig, $softBrush, [System.Drawing.RectangleF]::new(44, 174, 404, 220))

    # Right Card: AFTER
    $right = New-RR 490 108 446 324 16
    $g.FillPath($panelBrush, $right)
    $accPen = New-Object System.Drawing.Pen($cAccent, 1.2)
    $g.DrawPath($accPen, $right)
    Draw-Pill $g 508 126 196 26 $cAccentBg $cAccent "AFTER (Humanized)" $fSmall $cAccent
    $typed = if ($wi -gt 0) { ($words[0..([Math]::Min($wi, $words.Count) - 1)] -join " ") } else { "" }
    $caret = if ($wi -lt $words.Count) { "|" } else { "" }
    $g.DrawString($typed + $caret, $fBig, $inkBrush, [System.Drawing.RectangleF]::new(510, 174, 404, 220))

    # Footer progress dots
    for ($d = 0; $d -lt $cases.Count; $d++) {
      $db = if ($d -eq $ci) { $accentBrush } else { $raiseBrush }
      $g.FillEllipse($db, 444 + ($d * 20), 442, 10, 10)
    }

    $baFrames.Add($bmp) | Out-Null

    $fBig.Dispose(); $accPen.Dispose(); $right.Dispose(); $redPen.Dispose(); $left.Dispose()
    $linePen.Dispose(); $redBrush.Dispose(); $accentBrush.Dispose(); $raiseBrush.Dispose()
    $panelBrush.Dispose(); $softBrush.Dispose(); $inkBrush.Dispose(); $g.Dispose()
  }
}

Save-GifFrames $baFrames (Join-Path $assetsDir "before-after-demo.gif")
foreach ($b in $baFrames) { $b.Dispose() }

$fTitle.Dispose(); $fSub.Dispose(); $fBody.Dispose(); $fMono.Dispose(); $fSmall.Dispose()
Write-Output "DEMOS_GENERATED"
