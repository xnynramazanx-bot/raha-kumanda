# RAHA Kumanda

Telefon, aynı Wi-Fi'deki PC'yi kontrol eder. Arayüz: sarı-antrasit renkler, koyu yan menü, beyaz kartlar. Telefon dik de yatay da kullanılabilir. Yatay tutunca menü sola geçer.

| Sekme | Ne yapar |
| --- | --- |
| **Saat** | Profesyonel masa saati. Stiller: **Dijital**, **Analog** (RAHA kadranlı, tarih pencereli), **Kart** (çevirmeli). Renk: RAHA sarısı, beyaz veya camgöbeği. Gece modu var. Ekran kapanmaz. Menü 5 saniye sonra gizlenir, ekrana dokununca geri gelir. |
| **Kumanda** | Ses ve parlaklık, medya tuşları, rastgele müzik. Kısayollar uygulamaya özel çizilmiş ikonlarla. Güç işlemleri. |
| **Touchpad** | Telefonu fare ve klavye olarak kullanırsın. |
| **RAHA** | R.A.H.A · JARVIS. Dönen küre logo, cari uygulamadaki RAHA ile aynı beyin ve aynı **Charon** sesi. |

## Masa saatini özelleştir
Saate dokun, üstte araçlar çıkar. **Sarı ilk düğme** (Özelleştir) yan paneli açar. Değişiklikler arkadaki saatte anında görünür:
- **Yazı tipi:** Modern, Kalın, Dar, Klasik, Daktilo, El yazısı, Yuvarlak. Ayrıca uygulamaya özel çizilmiş **LED** (7 parçalı) ve **Nokta** (nokta matris) rakamlar.
- **Ayarlanabilenler:** Kalınlık, boyut, harf aralığı.
- **Renk:** 8 hazır renk ya da istediğin özel renk. Parlama miktarını da ayarlayabilirsin.
- **Arka plan:** Degrade, Siyah (gece için ideal), Lacivert, Renkli.
- **Aç/kapat:**
  - 24 saat ya da ÖÖ/ÖS
  - Saniye rakamı ve saniye çizgisi
  - Tarih
  - RAHA Kumanda logosu
  - Çalan müzik
  - Hareketli ışıklar
  - Otomatik gece modu (22:00 – 07:00)
- Üstteki **Aa** düğmesi yazı tipini hızlıca değiştirir.

## Kumanda (tablete göre)
Tablette yatayda üç sütun, dikeyde iki sütun olur. Telefonda tek sütundur.
- **Şu an çalan:** Şarkı/video adı, sanatçı, kapak resmi, ilerleme çubuğu, önceki/oynat/sonraki. Saat ekranında da görünür.
- **Ana ses ve mikrofon:** Mikrofonu tek dokunuşla kapatıp açarsın (oyunda ve Discord'da işe yarar).
- **Uygulama sesleri:** Oyun, Chrome, Spotify, Discord… her birinin sesini ayrı ayarla ya da sessize al.
- **Parlaklık:** Hazır %20, %60 ve %100 düğmeleri. **Ekranı kapat** düğmesi PC ekranını kapatır, fareyi oynatınca geri açılır.
- **Kısayollar → Düzenle:**
  - Dokunarak gizle ya da göster.
  - Basılı tutup sürükleyerek yerini değiştir.
  - **Kısayol ekle** ile kendi kısayolunu ekle: uygulama adı, web adresi ya da dosya yolu yazıp ikon seçersin.
  - Spotify, Discord, Steam, Kopyala, Yapıştır, Geri Al ve Not Defteri hazır ama başta gizli. Düzenle'den açabilirsin.
- **Güç gecikmesi:** Hemen, 30 sn, 5 dk, 30 dk ya da 1 saat sonra kapat veya yeniden başlat. **Kapatmayı İptal** ile vazgeçersin.
- **Ayarlar (dişli):**
  - Açık, koyu ya da otomatik tema (üstteki yarım daire düğmesi de değiştirir)
  - Kısayol boyutu
  - Sadece ikon görünümü
  - Dokununca titreşim
  - Açılışta hangi sekme gelsin
- RAHA'ya şunları da söyleyebilirsin:
  - "Mikrofonu kapat"
  - "Chrome'un sesini yüzde 30 yap"
  - "Şu an ne çalıyor?"

## Başlat
**En kolay yol:** Masaüstündeki RAHA simgeli **RAHA Kumanda** kısayoluna çift tıkla. Sunucu görev çubuğunda küçültülmüş olarak açılır. Telefonla kullanırken onu kapatma.

**Exe hakkında:** `RAHA Kumanda.exe` (`EXE_YAP.bat` ile derlenir), Windows'un **Akıllı Uygulama Denetimi** açıkken çalışmaz. Bu koruma imzasız exe dosyalarını engeller. Bu bilgisayarda o koruma açık, o yüzden BASLAT.bat kullanılıyor.

Elle başlatmak istersen:
1. PC'de `BASLAT.bat` dosyasını çalıştır. Güvenlik Duvarı sorarsa yalnızca **Özel ağlar** için izin ver.
2. Telefonda Chrome ile pencerede yazan `https://...:8443` adresini aç. "Gizli değil" uyarısında **Gelişmiş → Siteye ilerle** de.
3. **6 haneli PIN**'i gir. Sonra **⋮ → Ana ekrana ekle** de.

Sunucuyu iki kez açma (kısayol ve BASLAT.bat aynı şeydir). İkisi aynı portu kullanır, ikincisi açılmaz.

**Oyun açıkken müzik:** Durdur, oynat ve sonraki/önceki komutları Windows'un medya kontrolüne doğrudan gider. Tam ekran oyun açıkken de çalışır. Müziği tarayıcıda (YT Music, YouTube) ya da Spotify'da çalabilirsin.

**Telefonda hızlı açma:** Uygulama ikonuna basılı tut. **RAHA'ya konuş**, **Oynat / Duraklat** ve **Sonraki şarkı** kısayolları çıkar. Bunları ana ekrana da sürükleyebilirsin.

## Android uygulaması (APK)
1. `RAHA-Kumanda.apk` dosyasını telefona at ve kur. Telefon "bilinmeyen kaynak" izni isterse bu dosya için izin ver.
2. Uygulamayı aç. Aynı Wi-Fi'deki PC'yi kendisi bulur ve bağlanır. Bulamazsa PC adresini elle yaz.
3. PIN'i gir. Mikrofon izni sorulunca **İzin ver** de.

Uygulamanın özellikleri:
- Tam ekran açılır, telefonu çevirince yatay/dikey değişir.
- Saat ekranındayken ekran kapanmaz.
- Arayüz PC'den yüklenir. Arayüzdeki güncellemeler için APK'yı yeniden kurman gerekmez.
- Yeniden derlemek için `APK_YAP.bat` dosyasına çift tıkla.
- İmza anahtarı `android\raha-imza.keystore` dosyasında, parolası `android\imza-parola.txt` dosyasında. İkisini de kaybetme ve kimseyle paylaşma. Güncellemeler aynı anahtarla imzalanmalı.

## RAHA'yı tam aç (cari uygulamadaki RAHA ile aynı)
**Kolay yol:** Uygulamada **Kumanda → ⚙ Ayarlar → Gemini anahtarı** kutusuna anahtarı yapıştır ve **Kaydet**'e bas. Anahtar kontrol edilir ve PC'de saklanır.

Anahtarın düz hali gerekir. Google AI Studio'da (aistudio.google.com/apikey) mevcut anahtarını görüp kopyalayabilirsin.

**Ya da:** `ayarlar.json` dosyasındaki `"geminiAnahtari"` satırına anahtarı yaz ve `BASLAT.bat` ile yeniden başlat.

Bu ayarla RAHA:
- Gemini ile düşünür ve PC'de işlem yapar.
- Cari uygulamadaki RAHA ile aynı seslendirme modelini, aynı **Charon** sesini ve aynı okuma talimatını kullanır.
- Konuşmanı telefonun kendi ses tanımasıyla yazıya çevirir.

Notlar:
- Cari uygulama anahtarı Windows'un şifreli deposunda tutuyor. Oradan otomatik okunamaz, bu yüzden bir kez buraya yapıştırman gerekiyor.
- İstersen `openaiAnahtari` da eklenebilir. O zaman ses kaydı OpenAI ile yazıya çevrilir, ses yine Charon kalır.
- Sesi değiştirmek için `"rahaSesi"` satırına başka bir Gemini sesi yazabilirsin (örneğin Kore, Puck, Fenrir).

## Güvenlik
**Eklenen korumalar:**
- **6 haneli PIN.** 5 yanlış denemeden sonra o cihaz **10 dakika engellenir**. Deneme olursa PC penceresine yazılır.
- **Şifreli bağlantı (HTTPS).** Şifresiz `http://` adresi kendiliğinden `https://` adresine yönlenir, PIN ağda açık gitmez.
- **Sadece ev ağı.** İnternetten gelen bağlantılar reddedilir. Yalnızca ev ağı ve Tailscale adresleri kabul edilir.
- Yeni bir cihaz bağlandığında PC penceresine **"Cihaz bağlandı: IP"** yazar.
- Başka siteler bu sayfayı gömemez ve telefonun tarayıcısından gizlice komut gönderemez.
- Telefondan gelen yazılar PC'de komut olarak çalıştırılamaz. Hepsi kodlanarak iletilir.

**Senin dikkat etmen gerekenler:**
- PIN'i kimseyle paylaşma. PIN'i bilen ve aynı Wi-Fi'deki biri PC'yi kontrol edebilir. Değiştirmek için `ayarlar.json` içindeki `pin` satırını değiştir.
- Kafe, otel gibi **ortak Wi-Fi'lerde** `BASLAT.bat` dosyasını açık bırakma. Güvenlik Duvarı'nda yalnızca "Özel ağ" izni verirsen bu ağlarda zaten kapalı kalır.
- `ayarlar.json` dosyasında API anahtarların düz metin olarak durur. Bu klasörü kimseyle paylaşma.
- Telefonuna ekran kilidi koy. Uygulama PIN'i telefonda hatırlar.
- "Gizli değil" uyarısı, sertifikayı kendi PC'nde kendin ürettiğin için çıkar. Ev ağında sorun değildir.

## Ayarlar (`ayarlar.json`)
- `pin`: Bağlanma şifresi.
- `geminiAnahtari`, `openaiAnahtari`: RAHA zekâsı ve sesi için anahtarlar.
- `rahaSesi`: RAHA'nın sesi.
- `muzikListesi`: Rastgele müzik bu listeden seçilir. Kendi YT Music çalma listesi linklerini ekleyebilirsin.
- `ozelKisayollar`: Kumanda sayfasına kendi butonlarını eklersin.
  ```json
  { "ad": "Steam", "ikon": "video", "ac": "Steam" }
  ```
  - `ikon` için kullanılabilecek adlar: pc, whatsapp, tarayici, video, muzik, indir, klasor, kamera, hesap, ayar, kure, yildiz…
  - `ac` alanına program yolu, web adresi ya da Başlat menüsündeki uygulama adı yazılır.
- `kullaniciAdi`: RAHA'nın sana hitap ettiği isim.

## Ev dışından kullanmak
PC'ye ve telefona **Tailscale** kur (ücretsiz). Sonra telefonda Tailscale'in verdiği IP ile `https://100.x.x.x:8443` adresini aç. Bağlantı şifreli olur ve internete açılmaz.
