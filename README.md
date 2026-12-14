<p align="center"><img src="public/logo-koyu.png" width="260" alt="RAHA Kumanda logosu"></p>

<h3 align="center">Eski tablet ya da telefonunu bilgisayarının kumandasına ve akıllı masa ekranına çevir.</h3>

<p align="center">Windows · Android · Türkçe · Açık kaynak (MIT)</p>

<h2 align="center">⬇️ İNDİR</h2>

<p align="center">
  <a href="../../raw/main/RAHA-Kumanda.zip"><b>💻 Bilgisayar için indir</b></a> (RAHA-Kumanda.zip, 38 MB)
  <br><br>
  <a href="../../raw/main/android/RAHA-Kumanda.apk"><b>📱 Telefon / tablet için indir</b></a> (RAHA-Kumanda.apk)
</p>

---

## Neler yapar?

| | |
|---|---|
| 🕒 **Masa saati** | Yazı tipi, renk, arka plan, gece modu… tamamen özelleştirilebilir. |
| 🎛️ **Kumanda** | Ses, uygulama sesleri, mikrofon, parlaklık, kısayollar, kapatma zamanlayıcı. |
| 🎵 **Müzik** | Çalan şarkı kapak resmiyle dev ekranda; geç, durdur, tür seç. |
| 🌆 **Sahneler** | Müzikle oynayan piksel manzaralar. |
| 🎮 **Oyun modu** | Anlık FPS, ekran kartı sıcaklığı ve kullanımı. |
| 🖥️ **PC ekranı** | Tablet ikinci ekran olur, dokunarak kontrol edilir. |
| 🖱️ **Touchpad** | Telefon fare ve klavye olur. |
| 📁 **Dosya** | Telefondan PC'ye, PC'den telefona dosya gönder. |

## Kurulum

1. **Bilgisayar:** **💻 Bilgisayar için indir**'e bas. ZIP'e sağ tıkla → **Tümünü ayıkla**. Açılan klasörde **RAHA Kumanda**'ya çift tıkla; ekranda PIN çıkar.
2. **Telefon / tablet:** **📱 Telefon / tablet için indir**'e bas ve inen dosyayı kur.
3. **Bağlan:** Aynı Wi-Fi'de uygulamayı aç, **Bağlan**'a dokun, PIN'i gir.

> Windows uyarı verirse: **Ek bilgi → Yine de çalıştır**. Kaldırmak için klasördeki **RAHA Kumanda'yı Kaldır**'a çift tıkla.

## Güvenlik

- Yalnızca yerel ağda çalışır, internete açılmaz, bulut hesabı yoktur.
- Bağlantı HTTPS ile şifrelenir; her kurulum kendi sertifikasını ve 6 haneli PIN'ini üretir.
- Yanlış PIN denemeleri sınırlıdır.

## Geliştiriciler için

| Klasör | İçerik |
|---|---|
| `server.js` | Node.js sunucusu (ek paket gerektirmez) |
| `public/` | Telefonda açılan arayüz (HTML/CSS/JS) |
| `exe/` | Tepsi uygulaması ve Windows yardımcısı (C#) |
| `android/` | Android WebView uygulaması (Gradle'sız derleme) |
| `kurulum/` | Dağıtım ZIP'i ve kaldırma programı |

**Gerekenler:** Windows 10/11, [Node.js](https://nodejs.org) 18+, .NET Framework 4 (Windows'ta hazır gelir).

```powershell
node server.js            # sunucuyu başlat
.\EXE_YAP.bat             # tepsi uygulamasını derle
.\exe\yardimci-derle.bat  # Windows yardımcısını derle
.\APK_YAP.bat             # Android uygulamasını derle (Android SDK araçları gerekir)
.\KURULUM_YAP.bat         # dağıtım ZIP'ini üret (RAHA-Kumanda.zip)
```

- **Oyun modu FPS ölçümü** için Intel [PresentMon](https://github.com/GameTechDev/PresentMon) (MIT) gerekir; `PresentMon.exe`'yi `araclar/` klasörüne koy.
- Android imzalama anahtarı depoda yoktur; ilk derlemede senin için yeni bir anahtar oluşturulur.

## Lisans

[MIT](LICENSE) — dilediğin gibi kullan, değiştir, paylaş.
