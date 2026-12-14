# RAHA Kumanda kurulum dosyası: ..\RAHA-Kumanda-Kurulum.exe
# Pakete kişisel dosyalar (ayarlar.json, sertifika.pfx, kayıtlar) GİRMEZ; her kurulum kendi PIN'ini ve sertifikasını üretir.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path $here
$fw   = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$csc  = Join-Path $fw 'csc.exe'
$tmp  = Join-Path $env:TEMP 'raha-kurulum'
if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
$pk = Join-Path $tmp 'paket'
New-Item -ItemType Directory -Force $pk, "$pk\araclar", "$pk\node" | Out-Null
function Run($exe) { & $exe @args; if ($LASTEXITCODE -ne 0) { throw "$([IO.Path]::GetFileName($exe)) hata verdi ($LASTEXITCODE)" } }
$ref = '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:Microsoft.CSharp.dll', '/r:System.Core.dll', "/r:$fw\System.IO.Compression.dll", "/r:$fw\System.IO.Compression.FileSystem.dll"

Write-Host '1/5 Simge...'
$ico = Join-Path $root 'exe\raha.ico'

Write-Host '2/5 Programlar derleniyor...'
Run $csc /nologo /target:winexe /optimize+ /codepage:65001 "/win32icon:$ico" /r:System.Windows.Forms.dll /r:System.Drawing.dll "/out:$pk\RAHA Kumanda.exe" (Join-Path $root 'exe\tepsi.cs')
Run $csc /nologo /target:winexe /optimize+ /codepage:65001 /define:KALDIR "/win32icon:$ico" @ref "/out:$pk\Kaldir.exe" (Join-Path $here 'kurulum.cs')

Write-Host '3/5 Dosyalar toplanıyor...'
Copy-Item (Join-Path $root 'server.js'), (Join-Path $root 'yardimci.exe') $pk
Copy-Item (Join-Path $root 'public') $pk -Recurse
# sahne videoları stok görüntü: telif nedeniyle dağıtılmaz (kullanıcı kendi videosunu koyabilir)
Get-ChildItem "$pk\public\sahne-video" -File -ErrorAction SilentlyContinue | Remove-Item -Force
Copy-Item (Join-Path $root 'araclar\PresentMon.exe') "$pk\araclar\"
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }
Copy-Item $node "$pk\node\node.exe"
$nodeLic = Join-Path (Split-Path $node) 'LICENSE'
if (Test-Path $nodeLic) { Copy-Item $nodeLic "$pk\node\LICENSE" }
$apk = Join-Path $root 'RAHA-Kumanda.apk'
if (Test-Path $apk) { New-Item -ItemType Directory -Force "$pk\android" | Out-Null; Copy-Item $apk "$pk\android\" }  # BENIOKU ile aynı yer
# BENIOKU: Not Defteri her sürümde Türkçe harfleri doğru göstersin diye UTF-8 BOM ile
$txt = Get-Content (Join-Path $here 'BENIOKU.txt') -Raw -Encoding UTF8
[IO.File]::WriteAllText("$pk\BENIOKU.txt", $txt, (New-Object Text.UTF8Encoding $true))
foreach ($k in 'ayarlar.json', 'sertifika.pfx', 'kumanda.log') { if (Test-Path "$pk\$k") { throw "Kişisel dosya pakete girmiş: $k" } }

Write-Host '4/5 Paket sıkıştırılıyor...'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = Join-Path $tmp 'paket.zip'
[IO.Compression.ZipFile]::CreateFromDirectory($pk, $zip, [IO.Compression.CompressionLevel]::Optimal, $false)
Copy-Item (Join-Path $root 'public\logo-koyu.png') (Join-Path $tmp 'logo.png')

Write-Host '5/5 Kurulum dosyası derleniyor...'
$out = Join-Path $root 'RAHA-Kumanda-Kurulum.exe'
Run $csc /nologo /target:winexe /optimize+ /codepage:65001 "/win32icon:$ico" @ref "/resource:$zip,paket.zip" "/resource:$tmp\logo.png,logo.png" "/out:$out" (Join-Path $here 'kurulum.cs')
Copy-Item "$pk\BENIOKU.txt" (Join-Path $root 'BENIOKU.txt')
Remove-Item $tmp -Recurse -Force
Write-Host ("`nHazır: $out  (" + [math]::Round((Get-Item $out).Length / 1MB) + " MB)")
