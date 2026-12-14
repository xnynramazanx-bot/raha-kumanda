# RAHA Kumanda dağıtım paketi: ..\RAHA-Kumanda.zip  (içinde "RAHA Kumanda" klasörü)
# Kurulum programı yok: ZIP çıkarılır, "RAHA Kumanda.exe" açılır; ilk açılışta kısayolları kendisi koyar.
# Kaldırma da aynı programda: "RAHA Kumanda.exe /kaldir" (ilk açılışta klasöre "RAHA Kumanda'yı Kaldır" kısayolu konur).
# Pakete kişisel dosyalar (ayarlar.json, sertifika.pfx, kayıtlar) GİRMEZ; her bilgisayar kendi PIN'ini ve sertifikasını üretir.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path $here
$fw   = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$csc  = Join-Path $fw 'csc.exe'
$tmp  = Join-Path $env:TEMP 'raha-paket'
if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
$pk = Join-Path $tmp 'RAHA Kumanda'
New-Item -ItemType Directory -Force $pk, "$pk\araclar", "$pk\node", "$pk\android" | Out-Null
function Run($exe) { & $exe @args; if ($LASTEXITCODE -ne 0) { throw "$([IO.Path]::GetFileName($exe)) hata verdi ($LASTEXITCODE)" } }
$ico = Join-Path $root 'exe\raha.ico'

Write-Host '1/3 Programlar derleniyor...'
Run $csc /nologo /target:winexe /optimize+ /codepage:65001 "/win32icon:$ico" /r:System.Windows.Forms.dll /r:System.Drawing.dll "/out:$pk\RAHA Kumanda.exe" (Join-Path $root 'exe\tepsi.cs')

Write-Host '2/3 Dosyalar toplanıyor...'
Copy-Item (Join-Path $root 'server.js'), (Join-Path $root 'yardimci.exe') $pk
Copy-Item (Join-Path $root 'public') $pk -Recurse
# sahne videoları stok görüntü: telif nedeniyle dağıtılmaz
Get-ChildItem "$pk\public\sahne-video" -File -ErrorAction SilentlyContinue | Remove-Item -Force
Copy-Item (Join-Path $root 'araclar\PresentMon.exe') "$pk\araclar\"
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }
Copy-Item $node "$pk\node\node.exe"
$nodeLic = Join-Path (Split-Path $node) 'LICENSE'
if (Test-Path $nodeLic) { Copy-Item $nodeLic "$pk\node\LICENSE" }
Copy-Item (Join-Path $root 'RAHA-Kumanda.apk') "$pk\android\"
# BENIOKU: Not Defteri Türkçe harfleri doğru göstersin diye UTF-8 BOM ile
$txt = Get-Content (Join-Path $here 'BENIOKU.txt') -Raw -Encoding UTF8
[IO.File]::WriteAllText("$pk\BENIOKU.txt", $txt, (New-Object Text.UTF8Encoding $true))
[IO.File]::WriteAllText((Join-Path $root 'BENIOKU.txt'), $txt, (New-Object Text.UTF8Encoding $true))
foreach ($k in 'ayarlar.json', 'sertifika.pfx', 'kumanda.log') { if (Test-Path "$pk\$k") { throw "Kişisel dosya pakete girmiş: $k" } }

Write-Host '3/3 ZIP hazırlanıyor...'
# ZipFile.CreateFromDirectory (.NET Framework) yolları "\" ile yazar; Gezgin'in doğru açması için "/" ile elle yazılır
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$out = Join-Path $root 'RAHA-Kumanda.zip'
if (Test-Path $out) { Remove-Item $out -Force }
$z = [IO.Compression.ZipFile]::Open($out, 'Create')
try {
  foreach ($f in Get-ChildItem $tmp -Recurse -File) {
    $ad = $f.FullName.Substring($tmp.Length + 1).Replace('\', '/')
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $f.FullName, $ad, 'Optimal')
  }
  [void]$z.CreateEntry('RAHA Kumanda/public/sahne-video/')
} finally { $z.Dispose() }
Remove-Item $tmp -Recurse -Force
Write-Host ("`nHazır: $out  (" + [math]::Round((Get-Item $out).Length / 1MB) + " MB)")
