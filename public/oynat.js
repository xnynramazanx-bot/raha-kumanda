// RAHA · PC'de tarayıcıda çalan videoyu tablette ayrı, tam ekran bir sayfada oynatır.
// YouTube'un kendi düğmeleri ve yazıları gizli (controls=0); kontroller bizim: dokununca görünür, 3 sn sonra kaybolur.
'use strict';
const $ = s => document.querySelector(s);
const APP = window.RahaApp || null;
const getPin = () => { try { const v = (APP && APP.storeGet && APP.storeGet('rk_pin')) || localStorage.getItem('rk_pin'); return v ? JSON.parse(v) : ''; } catch (e) { return ''; } };
const QS = [360, 480, 720]; let Q = +localStorage.getItem('rk_vq') || 480;
const S = { yt: null, url: '', dur: 0, cur: 0, playing: false, frame: null, hideT: null };
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
function msg(t, ms) { let m = $('#msg'); if (!m) { m = document.createElement('div'); m.id = 'msg'; document.body.appendChild(m); } m.textContent = t; clearTimeout(m._t); if (ms !== 0) m._t = setTimeout(() => m.remove(), ms || 3500); }
async function api(path, body) {
  const r = await fetch('/api/' + path, { method: 'POST', headers: { 'x-pin': getPin(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Hata ' + r.status);
  return d;
}
function goBack() { if (history.length > 1) history.back(); else location.href = '/'; }
function cmd(func, args) { try { S.frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: args || [] }), '*'); } catch (e) {} }
function showUi() { $('#ui').classList.add('on'); clearTimeout(S.hideT); S.hideT = setTimeout(() => $('#ui').classList.remove('on'), 3200); }
function ppIcon() { $('#ppIc').innerHTML = S.playing ? '<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>' : '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>'; }
function draw() { $('#cur').textContent = fmt(S.cur); $('#dur').textContent = fmt(S.dur); $('#fill').style.width = (S.dur ? Math.min(100, S.cur / S.dur * 100) : 0) + '%'; }
// YouTube oynatıcısından gelen durum bilgisi (süre, konum, oynuyor mu)
window.addEventListener('message', e => {
  if (!/youtube(-nocookie)?\.com$/.test(new URL(e.origin).hostname)) return;
  let d; try { d = JSON.parse(e.data); } catch (er) { return; }
  const i = d.info || {};
  if (d.event === 'onReady') $('#wait').classList.add('off');
  if (typeof i.currentTime === 'number') S.cur = i.currentTime;
  if (typeof i.duration === 'number' && i.duration) S.dur = i.duration;
  if (typeof i.playerState === 'number') { S.playing = i.playerState === 1; if (i.playerState === 1) $('#wait').classList.add('off'); ppIcon(); }
  // gömülü oynatıcı açamazsa: uygulamanın içinde YouTube'un kendi sayfasında aç (APK 1.6)
  if (d.event === 'onError' && APP && APP.playYoutube) { if (!S.inApp) { S.inApp = true; $('#wait').classList.add('off'); msg('YouTube sayfası açılıyor… (hata ' + d.info + ')', 0); APP.playYoutube(S.yt, Math.floor(S.cur)); } return; }
  if (d.event === 'onError' && !S.alt) { S.alt = true; openYt({ yt: S.yt, url: S.url, title: $('#title').textContent, start: S.cur }); return; } // bir kez de youtube.com oynatıcısıyla dene
  if (d.event === 'onError') { $('#wait').classList.add('off'); msg((i === 150 || i === 101 || d.info === 150 || d.info === 101) ? 'Bu videonun sahibi başka yerde oynatılmasına izin vermiyor (hata ' + d.info + '). Tablete RAHA Kumanda 1.6\'yı kurarsan uygulamanın içinde açılır.' : 'YouTube oynatıcısı bu videoyu açamadı (hata ' + d.info + '). Tablete RAHA Kumanda 1.6\'yı kur.', 0); $('#out').hidden = false; showUi(); }
  draw();
});
function openYt(d) {
  S.yt = d.yt; S.url = d.url; $('#title').textContent = d.title || 'YouTube';
  const start = Math.max(0, Math.floor(d.start || 0));
  const f = document.createElement('iframe');
  f.src = 'https://' + (S.alt ? 'www.youtube.com' : 'www.youtube-nocookie.com') + '/embed/' + encodeURIComponent(d.yt) + '?autoplay=1&start=' + start + '&controls=0&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0&cc_load_policy=0&enablejsapi=1&origin=' + encodeURIComponent(location.origin) + '&widget_referrer=' + encodeURIComponent(location.origin + '/');
  f.allow = 'autoplay; encrypted-media; picture-in-picture'; f.referrerPolicy = 'strict-origin'; f.setAttribute('referrerpolicy', 'strict-origin');
  f.addEventListener('load', () => {
    // oynatıcıdan durum bilgisi iste
    try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); } catch (e) {}
    setTimeout(() => $('#wait').classList.add('off'), 2500);
  });
  $('#box').replaceChildren(f); S.frame = f; S.cur = start; draw(); fit();
}
// iframe'i seçilen kaliteye göre küçük tut, ekrana sığacak kadar büyüt
function fit() {
  const f = S.frame; if (!f) return;
  const h = Q, w = Math.round(h * 16 / 9), k = Math.min(innerWidth / w, innerHeight / h);
  f.style.width = w + 'px'; f.style.height = h + 'px';
  f.style.transform = `translate(-50%,-50%) scale(${k})`;
  $('#q').textContent = Q + 'p';
}
addEventListener('resize', fit);
$('#q').addEventListener('click', () => {
  Q = QS[(QS.indexOf(Q) + 1) % QS.length]; localStorage.setItem('rk_vq', Q);
  if (!S.yt) { $('#q').textContent = Q + 'p'; return; }
  // kalite değişince oynatıcı kaldığı saniyeden yeniden açılır
  openYt({ yt: S.yt, url: S.url, title: $('#title').textContent, start: S.cur }); showUi(); msg(Q + 'p');
});
async function start() {
  if (APP && APP.keepScreenOn) try { APP.keepScreenOn(true); } catch (e) {}
  let d;
  try { d = await api('video', { islem: 'al' }); }
  catch (e) { $('#waitTxt').textContent = e.message || 'Video alınamadı'; $('#wait i').style.display = 'none'; document.body.classList.add('err'); showUi(); return; }
  if (d.yt) return openYt(d);
  // YouTube değilse: telefonun kendi uygulamasında/tarayıcıda aç
  S.url = d.url; $('#title').textContent = d.title || d.url;
  if (APP && APP.openUrl) { try { APP.openUrl(d.url); } catch (e) {} setTimeout(goBack, 400); return; }
  if (!APP) { location.replace(d.url); return; }
  $('#waitTxt').textContent = 'Bu site uygulamanın içinde açılamıyor. Tablete RAHA Kumanda 1.5\'i kur.'; $('#wait i').style.display = 'none'; document.body.classList.add('err'); showUi();
}
// dokununca kontroller görünür; tarayıcıda ilk dokunuşta tam ekran olur
$('#tap').addEventListener('click', () => {
  if (!APP && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  if ($('#ui').classList.contains('on')) { $('#ui').classList.remove('on'); clearTimeout(S.hideT); } else showUi();
});
$('#ui').addEventListener('click', e => { if (e.target === $('#ui')) $('#ui').classList.remove('on'); });
$('#pp').addEventListener('click', () => { cmd(S.playing ? 'pauseVideo' : 'playVideo'); S.playing = !S.playing; ppIcon(); showUi(); });
$('#rw').addEventListener('click', () => { S.cur = Math.max(0, S.cur - 10); cmd('seekTo', [S.cur, true]); draw(); showUi(); });
$('#ff').addEventListener('click', () => { S.cur = S.dur ? Math.min(S.dur - 1, S.cur + 10) : S.cur + 10; cmd('seekTo', [S.cur, true]); draw(); showUi(); });
$('#bar').addEventListener('click', e => { if (!S.dur) return; const r = $('#bar').getBoundingClientRect(); S.cur = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * S.dur; cmd('seekTo', [S.cur, true]); draw(); showUi(); });
$('#back').addEventListener('click', () => { cmd('pauseVideo'); goBack(); });
$('#pc').addEventListener('click', async () => {
  cmd('pauseVideo'); msg('PC\'de devam ediyor…');
  try { await api('video', { islem: 'devam', konum: Math.floor(S.cur) }); } catch (e) { msg(e.message); return; }
  setTimeout(goBack, 300);
});
$('#out').addEventListener('click', () => { const u = S.yt ? 'https://www.youtube.com/watch?v=' + S.yt + '&t=' + Math.floor(S.cur) + 's' : S.url; if (APP && APP.openUrl) APP.openUrl(u); else window.open(u, '_blank'); });
if (APP && !APP.openUrl) $('#out').hidden = true;
start();
