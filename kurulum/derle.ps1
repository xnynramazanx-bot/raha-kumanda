# RAHA Kumanda dağıtım paketi: ..\RAHA-Kumanda.zip
#   PC\RAHA Kumanda Kurulum.exe   (Inno Setup 6 ile; https://jrsoftware.org)
#   PC\BENIOKU.txt
#   Android\RAHA-Kumanda.apk
#   Android\BENIOKU.txt
# Pakete kişisel dosyalar (ayarlar.json, sertifika.pfx, kayıtlar) GİRMEZ; her bilgisayar kendi PIN'ini ve sertifikasını üretir.
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path $here
$csc  = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$iscc = @("$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe", "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:ProgramFiles\Inno Setup 6\ISCC.exe") | ? { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw "Inno Setup 6 bulunamadı. Kur: winget install JRSoftware.InnoSetup --scope user" }
$tmp  = Join-Path $env:TEMP 'raha-paket'
if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
$app = Join-Path $tmp 'app'; $zipKok = Join-Path $tmp 'zip'
New-Item -ItemType Directory -Force $app, "$app\araclar", "$app\node", "$zipKok\PC", "$zipKok\Android" | Out-Null
function Run($exe) { & $exe @args; if ($LASTEXITCODE -ne 0) { throw "$([IO.Path]::GetFileName($exe)) hata verdi ($LASTEXITCODE)" } }
function Yaz($kaynak, $hedef) { [IO.File]::WriteAllText($hedef, (Get-Content $kaynak -Raw -Encoding UTF8), (New-Object Text.UTF8Encoding $true)) } # Not Defteri için BOM'lu

Write-Host '1/4 Program derleniyor...'
Run $csc /nologo /target:winexe /optimize+ /codepage:65001 "/win32icon:$root\exe\raha.ico" /r:System.Windows.Forms.dll /r:System.Drawing.dll "/out:$app\RAHA Kumanda.exe" (Join-Path $root 'exe\tepsi.cs')

Write-Host '2/4 Dosyalar toplanıyor...'
Copy-Item (Join-Path $root 'server.js'), (Join-Path $root 'yardimci.exe') $app
Copy-Item (Join-Path $root 'public') $app -Recurse
Get-ChildItem "$app\public\sahne-video" -File -ErrorAction SilentlyContinue | Remove-Item -Force # stok videolar dağıtılmaz (telif)
Copy-Item (Join-Path $root 'araclar\PresentMon.exe') "$app\araclar\"
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = 'C:\Program Files\nodejs\node.exe' }
Copy-Item $node "$app\node\node.exe"
$nodeLic = Join-Path (Split-Path $node) 'LICENSE'
if (Test-Path $nodeLic) { Copy-Item $nodeLic "$app\node\LICENSE" }
foreach ($k in 'ayarlar.json', 'sertifika.pfx', 'kumanda.log') { if (Test-Path "$app\$k") { throw "Kişisel dosya pakete girmiş: $k" } }

Write-Host '3/4 Kurulum dosyası (Inno Setup)...'
Push-Location $here
try { Run $iscc /Q "/DKaynak=$app" "/DCikis=$zipKok\PC" (Join-Path $here 'raha.iss') } finally { Pop-Location }
Yaz (Join-Path $here 'BENIOKU-PC.txt') "$zipKok\PC\BENIOKU.txt"
Copy-Item (Join-Path $root 'RAHA-Kumanda.apk') "$zipKok\Android\"
Yaz (Join-Path $here 'BENIOKU-Android.txt') "$zipKok\Android\BENIOKU.txt"

Write-Host '4/4 ZIP hazırlanıyor...'
# yollar "/" ile yazılır (ZipFile.CreateFromDirectory .NET Framework'te "\" yazıyor)
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$out = Join-Path $root 'RAHA-Kumanda.zip'
if (Test-Path $out) { Remove-Item $out -Force }
$z = [IO.Compression.ZipFile]::Open($out, 'Create')
try {
  foreach ($f in Get-ChildItem $zipKok -Recurse -File) {
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($z, $f.FullName, $f.FullName.Substring($zipKok.Length + 1).Replace('\', '/'), 'Optimal')
  }
} finally { $z.Dispose() }
Copy-Item "$zipKok\PC\RAHA Kumanda Kurulum.exe" (Join-Path $root 'RAHA Kumanda Kurulum.exe') -Force # test için
Remove-Item $tmp -Recurse -Force
Write-Host ("`nHazır: $out  (" + [math]::Round((Get-Item $out).Length / 1MB) + " MB)")
