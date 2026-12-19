param([string]$TestFolder)
$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
$base='https://raw.githubusercontent.com/xnynramazanx-bot/raha-kumanda/228734126c19ab41a6a341c9124ba364fa5cf8fa'
$dir=Join-Path $env:LOCALAPPDATA 'Programs\RAHA Onyx'
if($TestFolder){$dir=$TestFolder}
$exe=Join-Path $dir 'RAHA Onyx.exe'
if(!(Test-Path -LiteralPath $exe -PathType Leaf)){throw "RAHA Onyx bulunamadi: $dir"}
$node=Join-Path $dir 'node\node.exe'
if(!(Test-Path -LiteralPath $node)){throw 'Onyx node.exe eksik'}
$files=@('server.js','public/onyx.js','public/onyx.css')
$backup=Join-Path $env:LOCALAPPDATA ('RAHA-Onyx-Backup\'+[guid]::NewGuid().ToString())
$stage=Join-Path $backup 'new'
New-Item -ItemType Directory -Path "$backup\public","$stage\public" -Force | Out-Null
Write-Host "Yedek: $backup"
foreach($file in $files){
 $dest=Join-Path $stage $file
 Copy-Item -LiteralPath (Join-Path $dir $file) -Destination (Join-Path $backup $file)
 Write-Host "Indiriliyor: $file"
 Invoke-WebRequest -UseBasicParsing -Uri "$base/$file" -OutFile $dest -TimeoutSec 40
 $s=[IO.File]::ReadAllText($dest)
 if($file -eq 'server.js'){
  if(!$s.Contains('async function onyxLyrics')){throw 'Sunucu surumu hatali'}
  $s=$s.Replace('com.noyan.rahakumanda','com.noyan.rahaonyx').Replace('RAHA Kumanda','RAHA Onyx').Replace('RAHA_Kumanda_Tepsi','RAHA_Onyx_Tepsi').Replace('RAHAKumanda','RAHAOnyx').Replace('RAHA_Kumanda.vbs','RAHA_Onyx.vbs').Replace('RAHA_FPS','RAHA_ONYX_FPS').Replace('8443','8543').Replace('httpPort: 8080','httpPort: 8180')
  [IO.File]::WriteAllText($dest,$s,(New-Object Text.UTF8Encoding($false)))
 }
 if($file -eq 'public/onyx.css' -and !$s.Contains('.watchContent')){throw 'Stil dosyasi hatali'}
 if($file -eq 'public/onyx.js' -and !$s.Contains('function syncWords')){throw 'Arayuz surumu hatali'}
 if($file.EndsWith('.js')){
  & $node --check $dest
  if($LASTEXITCODE -ne 0){throw "Dosya hatali: $file"}
 }
}
$changed=@()
try{
 foreach($file in $files){
  $to=Join-Path $dir $file
  $from=Join-Path $stage $file
  $changed+=$file
  Copy-Item -LiteralPath $from -Destination $to -Force
  if((Get-FileHash -LiteralPath $to).Hash -ne (Get-FileHash -LiteralPath $from).Hash){throw "Kopyalama hatasi: $file"}
 }
}catch{
 foreach($file in $changed){Copy-Item -LiteralPath (Join-Path $backup $file) -Destination (Join-Path $dir $file) -Force -ErrorAction Continue}
 throw
}
Write-Host 'ONYX GUNCELLENDI' -ForegroundColor Green
if(!$TestFolder){
 if(Get-Process -Name 'RAHA Onyx' -ErrorAction SilentlyContinue){
  Write-Host 'Saat yanindaki RAHA Onyx simgesine sag tikla > Yeniden baslat'
 }else{Start-Process -FilePath $exe -WorkingDirectory $dir -WindowStyle Hidden}
}
