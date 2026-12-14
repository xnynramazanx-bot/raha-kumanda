# RAHA Kumanda APK derleme (Gradle gerekmez). Çıktı: ..\RAHA-Kumanda.apk
$ErrorActionPreference = 'Stop'
$root  = Split-Path -Parent $MyInvocation.MyCommand.Path
$tools = Join-Path $HOME 'AndroidBuild'
$env:JAVA_HOME = Join-Path $tools 'jdk'
$env:Path = "$env:JAVA_HOME\bin;$env:Path"
$bt  = Join-Path $tools 'sdk\build-tools\34.0.0'
$jar = Join-Path $tools 'sdk\platforms\android-34\android.jar'
if (-not (Test-Path $jar)) { throw "Android SDK bulunamadı: $tools" }
$b = Join-Path $root 'build'
if (Test-Path $b) { Remove-Item $b -Recurse -Force }
New-Item -ItemType Directory -Force "$b\res", "$b\assets", "$b\gen", "$b\obj", "$b\dex" | Out-Null
function Run($exe) { & $exe @args; if ($LASTEXITCODE -ne 0) { throw "$([IO.Path]::GetFileName($exe)) hata verdi ($LASTEXITCODE)" } }

Write-Host '1/6 Kaynaklar hazırlanıyor...'
Copy-Item "$root\res\*" "$b\res" -Recurse
Copy-Item "$root\assets\*" "$b\assets" -Recurse
Copy-Item "$root\..\public\uyum.js", "$root\..\public\logo-koyu.png" "$b\assets\"
Add-Type -AssemblyName System.Drawing
function Resize($src, $dst, $size) {
  $img = [System.Drawing.Image]::FromFile($src); $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp); $g.InterpolationMode = 'HighQualityBicubic'; $g.SmoothingMode = 'HighQuality'
  $g.DrawImage($img, 0, 0, $size, $size); $g.Dispose(); $img.Dispose()
  New-Item -ItemType Directory -Force (Split-Path $dst) | Out-Null; $bmp.Save($dst, [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose()
}
Resize "$root\ikon\ikon.png"    "$b\res\mipmap-xxxhdpi\ic_launcher.png" 192
Resize "$root\ikon\ikon-on.png" "$b\res\mipmap-xxxhdpi\ic_launcher_fg.png" 432

Write-Host '2/6 Kaynaklar derleniyor (aapt2)...'
Run "$bt\aapt2.exe" compile --dir "$b\res" -o "$b\res.zip"
Run "$bt\aapt2.exe" link -o "$b\base.apk" -I $jar --manifest "$root\AndroidManifest.xml" -A "$b\assets" --java "$b\gen" --min-sdk-version 21 --target-sdk-version 34 "$b\res.zip"

Write-Host '3/6 Java derleniyor...'
$srcs = Get-ChildItem "$root\src", "$b\gen" -Recurse -Filter *.java | ForEach-Object FullName
Run "$env:JAVA_HOME\bin\javac.exe" -nowarn -encoding UTF-8 -source 11 -target 11 -classpath $jar -d "$b\obj" @srcs

Write-Host '4/6 DEX oluşturuluyor (d8)...'
$classes = Get-ChildItem "$b\obj" -Recurse -Filter *.class | ForEach-Object FullName
Run "$bt\d8.bat" --release --min-api 21 --lib $jar --output "$b\dex" @classes
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open("$b\base.apk", 'Update')
[System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, "$b\dex\classes.dex", 'classes.dex') | Out-Null
$zip.Dispose()

Write-Host '5/6 Hizalanıyor (zipalign)...'
Run "$bt\zipalign.exe" -p -f 4 "$b\base.apk" "$b\aligned.apk"

Write-Host '6/6 İmzalanıyor...'
$ks = "$root\raha-imza.keystore"; $pwFile = "$root\imza-parola.txt"
if (-not (Test-Path $ks)) {
  $pw = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 24 | ForEach-Object { [char]$_ })
  Set-Content -Path $pwFile -Value $pw -Encoding ascii -NoNewline
  Run "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -keystore $ks -alias raha -keyalg RSA -keysize 2048 -validity 10000 -storepass $pw -keypass $pw -dname "CN=RAHA Kumanda, O=RAHA Kumanda, C=TR" | Out-Null
}
$pw = (Get-Content $pwFile -Raw).Trim()
$out = Join-Path (Split-Path $root) 'RAHA-Kumanda.apk'
Run "$bt\apksigner.bat" sign --ks $ks --ks-key-alias raha --ks-pass "pass:$pw" --key-pass "pass:$pw" --out $out "$b\aligned.apk"
Run "$bt\apksigner.bat" verify $out
Remove-Item "$out.idsig" -ErrorAction SilentlyContinue
Copy-Item $out (Join-Path $root 'RAHA-Kumanda.apk') -Force  # GitHub'da android klasöründen indirilir
Write-Host ("`nHazır: $out  (" + [math]::Round((Get-Item $out).Length / 1KB) + " KB)")
