$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path $here
Add-Type -AssemblyName System.Drawing

# Simge: Android ikonundan çok boyutlu .ico (PNG gömülü)
$src = [System.Drawing.Image]::FromFile((Join-Path $root 'android\ikon\ikon.png'))
$imgs = foreach ($n in 16, 24, 32, 48, 64, 256) {
  $bmp = New-Object System.Drawing.Bitmap $n, $n
  $g = [System.Drawing.Graphics]::FromImage($bmp); $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'; $g.PixelOffsetMode = 'HighQuality'
  $g.DrawImage($src, 0, 0, $n, $n); $g.Dispose()
  $ms = New-Object IO.MemoryStream; $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
  , @($n, $ms.ToArray())
}
$src.Dispose()
$ico = Join-Path $here 'raha.ico'
$fs = [IO.File]::Create($ico); $w = New-Object IO.BinaryWriter $fs
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$imgs.Count)
$off = 6 + 16 * $imgs.Count
foreach ($i in $imgs) {
  $n = $i[0]; $d = $i[1]; $b = [byte]($(if ($n -ge 256) { 0 } else { $n }))
  $w.Write($b); $w.Write($b); $w.Write([byte]0); $w.Write([byte]0); $w.Write([uint16]1); $w.Write([uint16]32); $w.Write([uint32]$d.Length); $w.Write([uint32]$off)
  $off += $d.Length
}
foreach ($i in $imgs) { $w.Write([byte[]]$i[1]) }
$w.Dispose()

$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$out = Join-Path $root 'RAHA Kumanda.exe'
& $csc /nologo /target:winexe /optimize+ /codepage:65001 "/win32icon:$ico" /r:System.Windows.Forms.dll /r:System.Drawing.dll "/out:$out" (Join-Path $here 'tepsi.cs')
if ($LASTEXITCODE -ne 0) { throw "Derleme hatası ($LASTEXITCODE)" }
Write-Host "Hazır: $out"
