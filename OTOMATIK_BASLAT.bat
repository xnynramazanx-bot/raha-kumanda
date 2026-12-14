@echo off
chcp 65001 >nul
rem Windows acilinca RAHA Kumanda'yi arka planda (pencere olmadan) baslatir.
set "VBS=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\RAHA_Kumanda.vbs"
if exist "%VBS%" (
  del "%VBS%"
  echo Otomatik baslatma KAPATILDI.
) else (
  > "%VBS%" echo CreateObject("WScript.Shell"^).Run "cmd /c cd /d ""%~dp0"" && node server.js > kumanda.log 2>&1", 0, False
  echo Otomatik baslatma ACILDI. Windows her acildiginda RAHA Kumanda arka planda calisacak.
  echo Kapatmak icin bu dosyayi tekrar calistir.
)
pause
