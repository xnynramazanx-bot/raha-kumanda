<p align="center"><img src="public/logo-koyu.png" width="260" alt="RAHA Kumanda logosu"></p>

<h3 align="center">Eski tablet ya da telefonunu bilgisayarının kumandasına ve akıllı masa ekranına çevir.</h3>

<p align="center">Windows · Android · Türkçe · Açık kaynak (MIT)</p>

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

**1. Bilgisayar:** Yukarıdaki dosya listesinden **`RAHA-Kumanda-Kurulum.exe`**'ye tıkla, sağ üstteki **indir (⬇)** düğmesine bas, indirdiğin dosyayı aç ve **Kur**'a bas.

**2. Telefon / tablet:** **`android`** klasörüne gir, **`RAHA-Kumanda.apk`**'ya tıkla, **indir (⬇)**'e bas ve telefonda kur.

**3. Bağlan:** Telefon ve bilgisayar aynı Wi-Fi'de olsun. Uygulamayı aç, **Bağlan**'a dokun ve bilgisayarda saatin yanındaki simgede yazan **6 haneli PIN**'i gir.

> Windows uyarı verirse: **Ek bilgi → Yine de çalıştır**.

Ayrıntılar: [BENIOKU.txt](BENIOKU.txt)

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
| `kurulum/` | Windows kurulum programı |

**Gerekenler:** Windows 10/11, [Node.js](https://nodejs.org) 18+, .NET Framework 4 (Windows'ta hazır gelir).

```powershell
node server.js            # sunucuyu başlat
.\EXE_YAP.bat             # tepsi uygulamasını derle
.\exe\yardimci-derle.bat  # Windows yardımcısını derle
.\APK_YAP.bat             # Android uygulamasını derle (Android SDK araçları gerekir)
.\KURULUM_YAP.bat         # kurulum dosyasını üret
```

- **Oyun modu FPS ölçümü** için Intel [PresentMon](https://github.com/GameTechDev/PresentMon) (MIT) gerekir; `PresentMon.exe`'yi `araclar/` klasörüne koy.
- **Sahne videoları** telif nedeniyle depoda yok; `public/sahne-video/` klasörüne kendi `.mp4` dosyalarını koyabilirsin.
- Android imzalama anahtarı depoda yoktur; ilk derlemede senin için yeni bir anahtar oluşturulur.

## Lisans

[MIT](LICENSE) — dilediğin gibi kullan, değiştir, paylaş.
