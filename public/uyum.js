// Eski Android uyumluluk kontrolü. Bilerek eski JavaScript ile yazıldı ki çok eski WebView'larda da çalışsın.
// Eski/zayıf cihaz mı? (hafif mod otomatik açılsın diye)
(function () {
  var ua = navigator.userAgent, ch = ua.match(/Chrome\/(\d+)/), an = ua.match(/Android (\d+)/);
  var eski = (ch && parseInt(ch[1], 10) < 100) || (an && parseInt(an[1], 10) < 9) ||
    (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 2);
  window.RAHA_ESKI_CIHAZ = !!eski;
  var tercih = null;
  try { tercih = window.RahaApp && window.RahaApp.storeGet ? window.RahaApp.storeGet('rk_perf') : localStorage.getItem('rk_perf'); } catch (e) {}
  if (tercih === '"lite"' || (tercih !== '"full"' && eski)) document.documentElement.className += ' lite';
})();
(function () {
  var m = navigator.userAgent.match(/Chrome\/(\d+)/);
  var v = m ? parseInt(m[1], 10) : 0;
  if (!m || v >= 80) return;
  function goster() {
    var d = document.createElement('div');
    d.setAttribute('style', 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;background:#1c1e22;color:#eef0f3;' +
      'font-family:Roboto,sans-serif;display:block;padding:32px 24px;overflow:auto;line-height:1.55;font-size:17px');
    d.innerHTML =
      '<div style="max-width:560px;margin:0 auto">' +
      '<div style="color:#EEB92B;font-size:13px;letter-spacing:3px;font-weight:bold">RAHA KUMANDA</div>' +
      '<h2 style="margin:10px 0 14px;font-size:24px">Bu cihazın tarayıcı motoru çok eski</h2>' +
      '<p>Tablet uygulamayı açtı ama içindeki <b>Android System WebView</b> sürümü <b>' + v + '</b>. ' +
      'Arayüz için en az <b>80</b> gerekiyor.</p>' +
      '<p style="margin-top:16px"><b style="color:#EEB92B">Çözüm:</b></p>' +
      '<p>1. Tablette <b>Play Store</b>\'u aç.<br>' +
      '2. <b>Android System WebView</b> ara ve <b>Güncelle</b>\'ye bas.<br>' +
      '3. Android 7 ve üstündeysen <b>Google Chrome</b>\'u da güncelle.<br>' +
      '4. RAHA Kumanda\'yı kapatıp yeniden aç.</p>' +
      '<p style="margin-top:16px;color:#9ea3ab;font-size:14px">Ayarlar → Uygulamalar bölümünde WebView devre dışıysa önce etkinleştir.</p>' +
      '</div>';
    document.body.appendChild(d);
  }
  if (document.body) goster(); else document.addEventListener('DOMContentLoaded', goster);
})();
