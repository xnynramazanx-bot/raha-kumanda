@echo off
chcp 65001 >nul
rem RAHA Kumanda - Windows yardımcısını (yardimci.exe) derler. Windows'un kendi C# derleyicisini kullanır.
rem İsteğe bağlı: derle.bat <çıkış yolu>  (verilmezse ana klasördeki yardimci.exe)
cd /d "%~dp0"
set OUT=%~1
if "%OUT%"=="" set OUT=..\yardimci.exe
set F=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319
set W=%WINDIR%\System32\WinMetadata
"%F%\csc.exe" /nologo /optimize+ /codepage:65001 /target:exe /platform:x64 /unsafe "/out:%OUT%" ^
  "/r:%W%\Windows.Media.winmd" "/r:%W%\Windows.Foundation.winmd" "/r:%W%\Windows.Storage.winmd" "/r:%W%\Windows.UI.winmd" "/r:%W%\Windows.ApplicationModel.winmd" ^
  "/r:%F%\System.Runtime.dll" /r:System.Management.dll /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:Microsoft.CSharp.dll /r:System.Core.dll "/r:%F%\WPF\UIAutomationClient.dll" "/r:%F%\WPF\UIAutomationTypes.dll" ^
  yardimci.cs
if errorlevel 1 (echo Derleme hatasi. & exit /b 1)
echo Hazir: %OUT%
