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
  var an = navigator.userAgent.match(/Android (\d+)/), av = an ? parseInt(an[1], 10) : 0;
  if (location.protocol === 'file:') return; // uygulamanın kendi bağlanma ekranı her sürümde çalışır
  if (m && v >= 80) return;
  var app = window.RahaApp || null;
  function dugme(metin, ana) {
    var b = document.createElement('button');
    b.textContent = metin;
    b.setAttribute('style', 'display:block;width:100%;margin-top:' + (ana ? '22' : '10') + 'px;padding:' + (ana ? '17' : '13') + 'px;border-radius:14px;font-size:' + (ana ? '18' : '15') + 'px;font-weight:bold;font-family:inherit;' +
      (ana ? 'border:0;background:#e2b04a;color:#1a1407' : 'border:1px solid #3a3d44;background:transparent;color:#eef0f3'));
    return b;
  }
  function goster() {
    var d = document.createElement('div');
    d.setAttribute('style', 'position:fixed;top:0;left:0;right:0;bottom:0;z-index:99999;background:#0c0c0e;color:#eef0f3;' +
      'font-family:Roboto,sans-serif;display:block;padding:32px 24px;overflow:auto;line-height:1.55;font-size:16px');
    var ic = document.createElement('div');
    ic.setAttribute('style', 'max-width:520px;margin:0 auto');
    var adres = location.protocol + '//' + location.host + '/';
    if (app && app.openInChrome) {
      ic.innerHTML =
        '<div style="color:#e2b04a;font-size:13px;letter-spacing:3px;font-weight:bold">RAHA KUMANDA</div>' +
        '<h2 style="margin:10px 0 12px;font-size:23px">Bu cihazda RAHA Chrome\'da açılır</h2>' +
        '<p style="margin:0;color:#c9ccd2">Tabletin içindeki tarayıcı motoru' + (v ? ' (sürüm ' + v + ')' : '') + ' bu arayüz için eski' +
        (av && av < 5 ? ' ve Android ' + av + '\'te güncellenemiyor' : '') + '. Aynı arayüzü <b>Chrome</b>\'da kullanabilirsin.</p>';
      var ac = dugme('Chrome\'da aç', true);
      ac.onclick = function () { app.openInChrome(adres); };
      ic.appendChild(ac);
      var not = document.createElement('div');
      not.setAttribute('style', 'margin-top:18px;padding:14px 16px;border-radius:14px;background:#17181c;border:1px solid #2a2c32;font-size:14px;color:#aeb2ba');
      not.innerHTML = '<b style="color:#eef0f3">Chrome "Bağlantınız gizli değil" derse:</b> <b>Gelişmiş</b>\'e, sonra <b>' + location.hostname + ' sitesine ilerle</b>\'ye dokun. ' +
        'Bu uyarı PC\'nin kendi sertifikası yüzünden çıkar, bağlantı yine şifrelidir. Sonra PIN\'ini bir kez gir.' +
        '<br><br>Chrome yüklü değilse düğme seni Play Store\'a götürür. Chrome en az <b>80</b> sürümü olmalı (Android 4.4\'te Chrome 81\'e kadar güncellenir).' +
        (av >= 5 ? '<br><br>Ya da Play Store\'dan <b>Android System WebView</b>\'ı güncelle; o zaman RAHA uygulamanın içinde açılır.' : '');
      ic.appendChild(not);
      if (app.changeServer) { var bs = dugme('Başka PC seç', false); bs.onclick = function () { app.changeServer(); }; ic.appendChild(bs); }
    } else {
      ic.innerHTML =
        '<div style="color:#e2b04a;font-size:13px;letter-spacing:3px;font-weight:bold">RAHA KUMANDA</div>' +
        '<h2 style="margin:10px 0 14px;font-size:23px">Tarayıcın bu arayüz için eski</h2>' +
        '<p>Bu tarayıcının sürümü ' + (v || 'bilinmiyor') + '. RAHA için en az <b>Chrome 80</b> gerekiyor.</p>' +
        '<p><b style="color:#e2b04a">Çözüm:</b> Play Store\'dan <b>Google Chrome</b>\'u güncelle, sonra bu sayfayı yeniden aç. Android 4.4\'te Chrome 81\'e kadar güncellenebilir.</p>';
    }
    d.appendChild(ic);
    document.body.appendChild(d);
  }
  if (document.body) goster(); else document.addEventListener('DOMContentLoaded', goster);
})();
// Chrome 80-85 yamaları: replaceChildren yok, flex kutularında gap (boşluk) çalışmıyor
(function () {
  var m = navigator.userAgent.match(/Chrome\/(\d+)/), v = m ? parseInt(m[1], 10) : 0;
  if (!Element.prototype.replaceChildren) {
    Element.prototype.replaceChildren = function () {
      while (this.firstChild) this.removeChild(this.firstChild);
      for (var i = 0; i < arguments.length; i++) this.appendChild(typeof arguments[i] === 'string' ? document.createTextNode(arguments[i]) : arguments[i]);
    };
  }
  if (!m || v < 80 || v >= 84) return; // flex gap Chrome 84'te geldi
  function px(x) { var n = parseFloat(x); return isNaN(n) ? 0 : n; }
  function kutu(el) {
    var cs = getComputedStyle(el);
    if (cs.display !== 'flex' && cs.display !== 'inline-flex') return;
    var cg = px(cs.columnGap), rg = px(cs.rowGap);
    if (!cg && !rg) return;
    var yon = cs.flexDirection, sar = cs.flexWrap !== 'nowrap', ilk = true;
    // simgeden sonra düz yazı geliyorsa (ör. "🔇 Sessiz") boşluğu simgenin sağına ver
    for (var j = 0; j < el.childNodes.length - 1; j++) {
      var n = el.childNodes[j], s2 = el.childNodes[j + 1];
      if (n.nodeType === 1 && s2.nodeType === 3 && /\S/.test(s2.nodeValue) && !n.hasAttribute('data-gapy')) {
        n.setAttribute('data-gapy', '');
        if (yon.indexOf('column') === 0) n.style.marginBottom = rg + 'px'; else n.style.marginRight = cg + 'px';
      }
    }
    for (var i = 0; i < el.children.length; i++) {
      var k = el.children[i];
      if (k.hasAttribute('data-gap')) { ilk = false; continue; }
      var ks = getComputedStyle(k);
      if (ks.display === 'none' || ks.position === 'absolute' || ks.position === 'fixed') continue;
      k.setAttribute('data-gap', '');
      if (sar) {
        if (cg && !px(ks.marginRight)) k.style.marginRight = cg + 'px';
        if (rg && !px(ks.marginBottom)) k.style.marginBottom = rg + 'px';
        continue;
      }
      if (ilk) { ilk = false; continue; }
      if (yon.indexOf('column') === 0) { if (rg && !px(ks.marginTop) && ks.marginTop !== 'auto') k.style.marginTop = rg + 'px'; }
      else if (yon === 'row-reverse') { if (cg && !px(ks.marginRight)) k.style.marginRight = cg + 'px'; }
      else if (cg && !px(ks.marginLeft) && ks.marginLeft !== 'auto') k.style.marginLeft = cg + 'px';
    }
  }
  function agac(kok) {
    if (!kok || kok.nodeType !== 1) return;
    kutu(kok);
    var l = kok.getElementsByTagName('*');
    for (var i = 0; i < l.length; i++) kutu(l[i]);
  }
  var bekleyen = [], zaman = 0;
  function isle() { zaman = 0; var b = bekleyen; bekleyen = []; for (var i = 0; i < b.length; i++) agac(b[i]); }
  function sira(el) { if (bekleyen.indexOf(el) < 0) bekleyen.push(el); if (!zaman) zaman = setTimeout(isle, 120); }
  function basla() {
    agac(document.body);
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length && ms[i].target.nodeType === 1) sira(ms[i].target);
    }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) basla(); else document.addEventListener('DOMContentLoaded', basla);
})();
