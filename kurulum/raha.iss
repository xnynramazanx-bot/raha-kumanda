; RAHA Kumanda — Windows kurulumu (Inno Setup 6). derle.ps1 çağırır: ISCC /DKaynak=<paket klasörü> /DCikis=<çıkış klasörü>
; Yönetici izni istemez; kullanıcının kendi program klasörüne kurar.

#define Ad "RAHA Kumanda"
#define Surum "3.0"

[Setup]
AppId=RAHAKumanda
AppName={#Ad}
AppVersion={#Surum}
AppVerName={#Ad} {#Surum}
AppPublisher={#Ad}
AppPublisherURL=https://github.com/xnynramazanx-bot/raha-kumanda
DefaultDirName={autopf}\{#Ad}
PrivilegesRequired=lowest
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
DisableWelcomePage=yes
WizardStyle=modern
SetupIconFile=..\exe\raha.ico
UninstallDisplayIcon={app}\{#Ad}.exe
UninstallDisplayName={#Ad}
OutputDir={#Cikis}
OutputBaseFilename=RAHA Kumanda Kurulum
Compression=lzma2/max
SolidCompression=yes
CloseApplications=no

[Languages]
Name: "tr"; MessagesFile: "compiler:Languages\Turkish.isl"

[Tasks]
Name: "oto"; Description: "Bilgisayar açılınca RAHA Kumanda kendiliğinden başlasın"

[Files]
Source: "{#Kaynak}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Dirs]
Name: "{app}\public\sahne-video"

[Icons]
Name: "{autodesktop}\{#Ad}"; Filename: "{app}\{#Ad}.exe"; WorkingDir: "{app}"
Name: "{autoprograms}\{#Ad}\{#Ad}"; Filename: "{app}\{#Ad}.exe"; WorkingDir: "{app}"
Name: "{autoprograms}\{#Ad}\RAHA Kumanda'yı Kaldır"; Filename: "{uninstallexe}"

[Registry]
; tepsi menüsündeki "Windows açılınca başlat" ile aynı biçim
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "{#Ad}"; ValueData: """{app}\{#Ad}.exe"" /oto"; Tasks: oto; Flags: uninsdeletevalue

[Run]
Filename: "{app}\{#Ad}.exe"; Description: "RAHA Kumanda'yı şimdi aç"; WorkingDir: "{app}"; Flags: nowait postinstall skipifsilent

[UninstallDelete]
; program kendi ürettiği PIN, sertifika ve kayıtları da siler
Type: filesandordirs; Name: "{app}"
Type: filesandordirs; Name: "{localappdata}\{#Ad}"

[Code]
// Açık RAHA Kumanda'yı (yalnızca bu klasördekini) kapat: güncelleme ve kaldırma sırasında dosyalar kilitli kalmasın
procedure Kapat();
var rc: Integer;
begin
  if FileExists(ExpandConstant('{app}\{#Ad}.exe')) then
    Exec(ExpandConstant('{app}\{#Ad}.exe'), '/kapat', '', SW_HIDE, ewWaitUntilTerminated, rc);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Kapat();
  Result := '';
end;

function InitializeUninstall(): Boolean;
begin
  Kapat();
  Result := True;
end;
