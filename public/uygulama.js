'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
// Uygulamada (APK) ayarlar uygulamanın kendi deposunda tutulur; PC'nin IP adresi değişse de PIN ve ayarlar kaybolmaz
const appStore = window.RahaApp && window.RahaApp.storeGet ? window.RahaApp : null;
const store = {
  get(k, d) {
    try {
      let v = appStore ? appStore.storeGet('rk_' + k) : null;
      if (v === null || v === undefined) v = localStorage.getItem('rk_' + k);
      return v === null || v === undefined ? d : JSON.parse(v);
    } catch { return d; }
  },
  set(k, v) {
    const s = JSON.stringify(v);
    try { appStore?.storeSet('rk_' + k, s); } catch {}
    try { localStorage.setItem('rk_' + k, s); } catch {}
  }
};
const drawIcons = (root = document) => root.querySelectorAll('[data-ik]').forEach(el => { if (!el.firstChild) el.innerHTML = ikon(el.dataset.ik); });
drawIcons();
// APK içinde mi? (Android uygulaması RahaApp köprüsünü ekler)
const APP = window.RahaApp || null;
if (APP) document.documentElement.classList.add('apk');
// Dokunma dalgası
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('.quick button,.media button,.seg button,.btn-gold,.keys button'); if (!b) return;
  const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height), w = document.createElement('span');
  w.className = 'ripple'; w.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
  b.appendChild(w); setTimeout(() => w.remove(), 600);
});
// Kaydırıcıların dolu kısmı değeriyle aynı olsun
const rangeFill = el => el.style.setProperty('--p', ((el.value - el.min) / ((el.max - el.min) || 1) * 100) + '%');
document.addEventListener('input', e => { if (e.target.matches?.('input[type=range]')) rangeFill(e.target); });
const stagger = sel => $$(sel).forEach((el, i) => el.style.setProperty('--i', i));

// ================= Renk teması: uygulamanın her yerinde aynı gradyan =================
const TEMALAR = {
  altin: ['Altın', ['#f6dc93', '#e2b04a', '#b07a22']], gece: ['Gece ışığı', ['#f2a7c9', '#b39bf0', '#7f9cf5']],
  okyanus: ['Okyanus', ['#9be7f5', '#5fb3ea', '#3f7fd6']], aurora: ['Aurora', ['#a8f0d1', '#5cc9b0', '#3e9ca6']],
  gunbatimi: ['Gün batımı', ['#ffd0a1', '#f59b8a', '#d4708f']], neon: ['Neon', ['#f5a3e0', '#c3a6ff', '#8fd8ff']],
  ates: ['Ateş', ['#ffd89b', '#f7a35c', '#e0603f']], gokkusagi: ['Gökkuşağı', ['#f59b8a', '#f6d08a', '#9be3c4', '#8fd0f5', '#c3a6ff']]
};
const rgbOf = h => { const n = parseInt(h.slice(1), 16); return `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`; };
const temaRenk = id => (TEMALAR[id] || TEMALAR.altin)[1];
function temaUygula(id) {
  const t = temaRenk(id), r = document.documentElement.style, a = t[0], b = t[Math.floor((t.length - 1) / 2)], c = t[t.length - 1];
  r.setProperty('--g1', a); r.setProperty('--g2', b); r.setProperty('--g3', c);
  r.setProperty('--g1r', rgbOf(a)); r.setProperty('--g2r', rgbOf(b)); r.setProperty('--g3r', rgbOf(c));
  r.setProperty('--tema', `linear-gradient(135deg,${t.join(',')})`);
  const [x, y, z] = rgbOf(b).split(',').map(Number); r.setProperty('--tema-ink', (0.2126 * x + 0.7152 * y + 0.0722 * z) / 255 > .55 ? '#1a1407' : '#ffffff');
  window.markaTema = t;
}
temaUygula(store.get('tema', 'altin'));

// ================= Saat eşitleme =================
// Saat cihazın (tabletin) saatine değil PC'nin saatine ve saat dilimine göre gösterilir.
// Eski tabletlerde tarih/saat ya da saat dilimi yanlış olsa da saat doğru çıkar.
let clockShift = store.get('clockShift', 0);
const simdi = () => new Date(Date.now() + clockShift);
async function syncTime() {
  try {
    const t0 = Date.now(), r = await fetch('/ping', { cache: 'no-store' }), d = await r.json(), t1 = Date.now();
    if (typeof d.now !== 'number') return;
    const pcNow = d.now + (t1 - t0) / 2, skew = pcNow - t1;
    // PC'nin saat dilimiyle cihazınki farklıysa aradaki farkı da ekle
    const tzFix = (new Date(pcNow).getTimezoneOffset() - (typeof d.tz === 'number' ? d.tz : new Date(pcNow).getTimezoneOffset())) * 60000;
    clockShift = Math.round(skew + tzFix); store.set('clockShift', clockShift);
  } catch {}
}
syncTime(); setInterval(syncTime, 10 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncTime(); });

// ================= API =================
let pin = store.get('pin', '');
async function api(path, body, opts = {}) {
  const r = await fetch('/api/' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'x-pin': pin, 'Content-Type': opts.raw ? opts.type : 'application/json' },
    body: body === undefined ? undefined : opts.raw ? body : JSON.stringify(body)
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 || r.status === 429) { if (pin) { pin = ''; store.set('pin', ''); } askPin(d.error); throw new Error('PIN gerekli'); } // yanlış PIN'i tekrar tekrar gönderme
  if (!r.ok) throw new Error(d.error || 'Hata ' + r.status);
  return d;
}
async function tool(name, args = {}, quiet = false) {
  try { const d = await api('action', { tool: name, args }); if (!quiet) toast(d.message); refreshState(); return d; }
  catch (e) { if (e.message !== 'PIN gerekli') toast(e.message, true); }
}
let toastT;
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

function askPin(msg) {
  $('#pinModal').hidden = false; if (msg && msg !== 'PIN hatalı') $('#pinErr').textContent = msg;
}
// PIN tuş takımı (+ bilgisayar klavyesi). 6. rakamda kendiliğinden bağlanır.
function pinTus(k) {
  const i = $('#pinInput'); $('#pinErr').textContent = '';
  if (k === 'sil') i.value = i.value.slice(0, -1);
  else if (/^\d$/.test(k) && i.value.length < 12) i.value += k;
  if (navigator.vibrate) try { navigator.vibrate(12); } catch {}
  if (/^\d$/.test(k) && i.value.length === 6) $('#pinForm').requestSubmit();
}
$('#pinPad').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.k === 'ok') return; pinTus(b.dataset.k || b.textContent.trim()); });
document.addEventListener('keydown', e => {
  if ($('#pinModal').hidden) return;
  if (/^\d$/.test(e.key)) { e.preventDefault(); pinTus(e.key); }
  else if (e.key === 'Backspace') { e.preventDefault(); pinTus('sil'); }
  else if (e.key === 'Enter') { e.preventDefault(); $('#pinForm').requestSubmit(); }
});
$('#pinForm').addEventListener('submit', async e => {
  e.preventDefault(); const yeni = $('#pinInput').value.trim(); if (!yeni) return; pin = yeni; store.set('pin', pin);
  try { await refreshState(true); $('#pinModal').hidden = true; $('#pinErr').textContent = ''; toast('Bağlandı'); }
  catch (er) { if (!$('#pinErr').textContent || er.message !== 'PIN gerekli') $('#pinErr').textContent = 'PIN yanlış ya da PC kapalı.'; $('#pinInput').value = ''; }
});

// ================= Sekmeler + otomatik gizlenen menü =================
const IMM = new Set(['saat', 'muzik', 'sahne', 'video', 'oyun', 'zaman', 'ekran']); // tam ekran olan, ekranı açık tutan sekmeler
let current = 'saat', idleT;
function show(view) {
  if (view === 'raha') view = 'saat'; // RAHA asistanı kaldırıldı
  if (view === 'video') view = 'sahne'; // Video sekmesi kaldırıldı (stok videolar dağıtılmıyor)
  current = view; store.set('tab', view);
  const sec = view === 'video' ? 'sahne' : view; // Video sekmesi sahne ekranını videolarla kullanır
  $$('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + sec));
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  if (view !== 'oyun') gmLeave();
  wake(IMM.has(view));
  if (IMM.has(view)) poke(); else { clearTimeout(idleT); document.body.classList.remove('immersive', 'clk-ui'); }
  document.body.classList.toggle('k-full', view === 'kisayol' && !!store.get('kfull', false));
  if (view === 'kisayol' && store.get('kfull', false)) document.body.classList.add('immersive');
  if (view !== 'kisayol') kpopClose();
  if (view === 'kisayol') { if (typeof iz === 'function') iz('show'); pkSaat(); refreshState(); if (pin) loadMixer(); stagger('#v-kisayol .pk-game, #v-kisayol .pk-app, #v-kisayol .pk-card, #v-kisayol .pk-tile'); loadOyunlar(); loadApps(); }
  if (view === 'saat' && pin && clockCfg.music) pollMedia();
  if (view === 'saat') { pollHava(); pollPc(); ledBaslat(); }
  if (view === 'muzik') { pxLast = {}; if (pin) pollMedia(); updateMusicUI(); }
  pxaStart(view === 'muzik');
  if (view === 'sahne' || view === 'video') { scnMode(view); scnRun(true); if (view === 'video' && pin) scnLoadVideos(); pollHava(); if (pin) pollMedia(); } else scnRun(false);
  if (view === 'oyun') { GM.big = ''; gmDraw(); pollPc(); }
  if (view === 'zaman') tmDraw(true);
  if (view === 'pcvideo') { if (pin) pollMedia(); pcvDraw(); }
  ekrRun(view === 'ekran');
  if (view === 'kisayol') zmPoll();
  if (view === 'pad') stagger('#v-pad .pad, #v-pad .pad-side>*');
  // Yalnızca ekrandaki küre çizilir
}
$$('#tabs button').forEach(b => b.addEventListener('click', () => show(b.dataset.view)));
// Saatte: dokununca menü + araçlar görünür, 5 sn sonra kaybolur
function poke() {
  document.body.classList.remove('immersive'); document.body.classList.add('clk-ui');
  clearTimeout(idleT); idleT = setTimeout(() => { if (IMM.has(current)) document.body.classList.add('immersive'); document.body.classList.remove('clk-ui'); }, 5000);
}
$('#v-saat').addEventListener('click', () => { if (!APP && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); if (document.body.classList.contains('clk-ui')) { clearTimeout(idleT); document.body.classList.add('immersive'); document.body.classList.remove('clk-ui'); } else poke(); });

let wakeLock = null;
async function wake(on) {
  if (on && store.get('keepOn', true) === false) on = false; // Ayarlar: ekran hep açık kalmasın
  try { APP?.keepScreenOn?.(!!on); } catch {}
  try {
    if (on && !wakeLock && navigator.wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); }
    if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && current === 'saat') wake(true); });

// ================= SAAT =================
const FONTS = [
  { id: 'modern', ad: 'Modern', css: '"Segoe UI Variable Display","Segoe UI",Roboto,system-ui,sans-serif', w: 200 },
  { id: 'kalin', ad: 'Kalın', css: 'Roboto,"Segoe UI",system-ui,sans-serif', w: 800 },
  { id: 'dar', ad: 'Dar', css: '"Roboto Condensed","sans-serif-condensed","Bahnschrift SemiCondensed","Arial Narrow",sans-serif', w: 300 },
  { id: 'serif', ad: 'Klasik', css: '"Noto Serif",Georgia,"Times New Roman",serif', w: 400 },
  { id: 'mono', ad: 'Daktilo', css: '"Roboto Mono","Cutive Mono",Consolas,"Courier New",monospace', w: 300 },
  { id: 'el', ad: 'El yazısı', css: '"Dancing Script","Segoe Script","Brush Script MT",cursive', w: 500 },
  { id: 'yuvarlak', ad: 'Yuvarlak', css: '"Coming Soon",casual,"Segoe Print","Comic Sans MS",sans-serif', w: 400 },
  { id: 'led', ad: 'LED', draw: 'seg' },
  { id: 'nokta', ad: 'Nokta', draw: 'dot' }
];
const CLOCK_COLORS = ['#EEB92B', '#eef0f3', '#38d9ff', '#34f5a8', '#ff5d5d', '#b48cff', '#ff9f43', '#ff6bcb'];
const CLOCK_DEFAULT = { style: 'dijital', font: 'modern', weight: 200, size: 100, space: -3, color: '#EEB92B', glow: 40, bg: 'siyah', h24: true, secNum: true, sec: false, date: true, logo: true, music: true, hava: true, pc: true, lights: true, autoNight: false, night: false, grad: 'tema', gradAnim: true, logoRenk: true, ledText: '', ledSpeed: 5 };
const clockCfg = (() => {
  let saved = store.get('clock3', null);
  if (!saved) { // eski ayarları taşı
    const o = store.get('clock2', {}); saved = {};
    if (o.style) saved.style = o.style;
    if (typeof o.sec === 'boolean') saved.sec = o.sec;
    if (typeof o.night === 'boolean') saved.night = o.night;
    if (typeof o.color === 'number') saved.color = ['#EEB92B', '#eef0f3', '#38d9ff'][o.color] || '#EEB92B';
  }
  return Object.assign({}, CLOCK_DEFAULT, saved);
})();
if (!store.get('siyahArka', false)) { clockCfg.bg = 'siyah'; store.set('siyahArka', true); }
// saniye rakamla gösterilir, alttaki saniye çubuğu kapalı (bir kez; Ayarlar'dan değiştirilebilir)
if (!store.get('saniyeRakam', false)) { clockCfg.secNum = true; clockCfg.sec = false; store.set('saniyeRakam', true); }
const curFont = () => FONTS.find(f => f.id === clockCfg.font) || FONTS[0];
const hexA = (hex, a) => { const n = parseInt(String(hex).replace('#', ''), 16) || 0; return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };

// Kendi çizdiğimiz rakamlar: 7 parçalı LED ve 5x7 nokta matris
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
const hSeg = y => `M9 ${y}l6-6h30l6 6-6 6H15z`;
const vSeg = (x, y) => `M${x} ${y}l6 6v24l-6 6-6-6V${y + 6}z`;
const SEGP = { a: hSeg(8), b: vSeg(54, 11), c: vSeg(54, 53), d: hSeg(92), e: vSeg(6, 53), f: vSeg(6, 11), g: hSeg(50) };
const DOT = {
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], 3: ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], 9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100']
};
function glyphFor(f, ch) {
  if (f.draw === 'seg') {
    if (ch === ':') return '<svg class="gl col" viewBox="0 0 20 100"><rect class="on" x="5" y="28" width="10" height="10" rx="2"/><rect class="on" x="5" y="62" width="10" height="10" rx="2"/></svg>';
    const on = SEG[ch] || '';
    return `<svg class="gl seg" viewBox="-2 0 64 100">${Object.entries(SEGP).map(([k, p]) => `<path d="${p}"${on.includes(k) ? ' class="on"' : ''}/>`).join('')}</svg>`;
  }
  if (f.draw === 'dot') {
    if (ch === ':') return '<svg class="gl col" viewBox="0 0 14 70"><circle class="on" cx="7" cy="25" r="4"/><circle class="on" cx="7" cy="45" r="4"/></svg>';
    const rows = DOT[ch] || DOT[0]; let c = '';
    rows.forEach((r, y) => [...r].forEach((b, x) => { c += `<circle cx="${5 + x * 10}" cy="${5 + y * 10}" r="4"${b === '1' ? ' class="on"' : ''}/>`; }));
    return `<svg class="gl dot" viewBox="0 0 50 70">${c}</svg>`;
  }
  return ch;
}
const glyph = ch => glyphFor(curFont(), ch);

// LED ve nokta rakamlar SVG: gradyanı belge içindeki gizli bir <svg> tanımından alır
function clkSvgGrad(t) {
  let d = $('#clkDefs');
  if (!d) { d = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); d.id = 'clkDefs'; d.setAttribute('width', '0'); d.setAttribute('height', '0'); d.style.position = 'absolute'; document.body.appendChild(d); }
  const st = t.map((c, i) => `<stop offset="${(i / (t.length - 1)).toFixed(3)}" stop-color="${c}"/>`).join('');
  d.innerHTML = `<defs><linearGradient id="clkGradS" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="100">${st}</linearGradient><linearGradient id="clkGradD" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="70">${st}</linearGradient></defs>`;
}

// ---- Kayan LED: yazı nokta matrise çevrilir, ekranda sağdan sola akar ----
const LED = { raf: 0, off: 0, last: 0, key: '', cols: 0, rows: 11, bits: null };
function ledMetin() {
  const d = simdi(), H = d.getHours(), saat = (clockCfg.h24 ? pad2(H) : pad2(H % 12 || 12)) + ':' + pad2(d.getMinutes());
  let t = saat;
  if (clockCfg.date) t += '   •   ' + d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).toLocaleUpperCase('tr');
  if ((clockCfg.ledText || '').trim()) t += '   •   ' + clockCfg.ledText.trim();
  return t + '      ';
}
function ledRaster(text) {
  if (LED.key === text) return; LED.key = text;
  const o = document.createElement('canvas'), x = o.getContext('2d', { willReadFrequently: true }), rows = LED.rows;
  x.font = 'bold 11px "Segoe UI",Roboto,Arial,sans-serif';
  const w = Math.ceil(x.measureText(text).width) + 2; o.width = w; o.height = rows;
  x.font = 'bold 11px "Segoe UI",Roboto,Arial,sans-serif'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(text, 1, rows / 2 + .5);
  const px = x.getImageData(0, 0, w, rows).data, bits = new Uint8Array(w * rows);
  for (let i = 0; i < w * rows; i++) bits[i] = px[i * 4 + 3] > 115 ? 1 : 0;
  LED.cols = w; LED.bits = bits;
}
function ledCiz(ts) {
  LED.raf = 0;
  if (current !== 'saat' || clockCfg.style !== 'kayan' || document.hidden) return;
  const cv = $('#ledCv'), dpr = Math.min(devicePixelRatio || 1, 2), W = Math.round(cv.clientWidth * dpr), Hh = Math.round(cv.clientHeight * dpr);
  if (!W || !Hh) { LED.raf = requestAnimationFrame(ledCiz); return; }
  if (cv.width !== W || cv.height !== Hh) { cv.width = W; cv.height = Hh; }
  const dt = LED.last ? Math.min(ts - LED.last, 100) : 0;
  if (LED.last && dt < (isLite() ? 60 : 30)) { LED.raf = requestAnimationFrame(ledCiz); return; } // ~30 kare/sn yeter
  LED.last = ts;
  ledRaster(ledMetin());
  const c = cv.getContext('2d'), rows = LED.rows, p = Hh / rows, r = p * .38, vis = Math.ceil(W / p) + 1;
  LED.off = (LED.off + dt / 1000 * (4 + clockCfg.ledSpeed * 3.2)) % LED.cols;
  c.clearRect(0, 0, W, Hh);
  const gr = clockCfg.grad ? (clockCfg.grad === 'tema' ? temaRenk(store.get('tema', 'altin')) : temaRenk(clockCfg.grad)) : null;
  let fill = clockCfg.color;
  if (gr) { const g = c.createLinearGradient(0, 0, W, 0); gr.forEach((col, i) => g.addColorStop(i / (gr.length - 1), col)); fill = g; }
  const base = Math.floor(LED.off), frac = LED.off - base;
  c.fillStyle = 'rgba(255,255,255,.045)';
  c.beginPath();
  for (let x = 0; x < vis; x++) for (let y = 0; y < rows; y++) { const cx = (x - frac) * p + p / 2, cy = y * p + p / 2; c.moveTo(cx + r, cy); c.arc(cx, cy, r, 0, 6.283); }
  c.fill();
  c.fillStyle = fill;
  if (!isLite() && clockCfg.glow) { c.shadowColor = $('#v-saat').style.getPropertyValue('--clock') || clockCfg.color; c.shadowBlur = p * .9 * clockCfg.glow / 100; }
  c.beginPath();
  for (let x = 0; x < vis; x++) {
    const col = (base + x) % LED.cols;
    for (let y = 0; y < rows; y++) if (LED.bits[y * LED.cols + col]) { const cx = (x - frac) * p + p / 2, cy = y * p + p / 2; c.moveTo(cx + r * 1.08, cy); c.arc(cx, cy, r * 1.08, 0, 6.283); }
  }
  c.fill(); c.shadowBlur = 0;
  LED.raf = requestAnimationFrame(ledCiz);
}
function ledBaslat() { if (!LED.raf && current === 'saat' && clockCfg.style === 'kayan') { LED.last = 0; LED.raf = requestAnimationFrame(ledCiz); } }
document.addEventListener('visibilitychange', ledBaslat);

function isNight() {
  const h = simdi().getHours();
  return clockCfg.night || (clockCfg.autoNight && (h >= 22 || h < 7));
}
function applyClock() {
  const v = $('#v-saat'), f = curFont(), r = document.documentElement.style, g = clockCfg.glow / 100;
  if (!['dijital', 'analog', 'kart', 'kayan'].includes(clockCfg.style)) clockCfg.style = 'dijital';
  v.dataset.style = clockCfg.style; v.dataset.bg = clockCfg.bg; v.dataset.draw = f.draw || 'text';
  // gradyan: seçilen temanın renkleri rakamlara, tarihe ve logoya akar
  const gr = clockCfg.grad ? (clockCfg.grad === 'tema' ? temaRenk(store.get('tema', 'altin')) : temaRenk(clockCfg.grad)) : null;
  v.classList.toggle('clk-grad', !!gr); v.classList.toggle('clk-grad-anim', !!gr && clockCfg.gradAnim);
  v.classList.toggle('logo-renk', !!clockCfg.logoRenk);
  const ana = gr ? gr[Math.floor((gr.length - 1) / 2)] : clockCfg.color;
  r.setProperty('--clock', ana);
  r.setProperty('--clk-grad', gr ? `linear-gradient(90deg,${gr.join(',')},${gr[0]})` : clockCfg.color);
  clkSvgGrad(gr || [clockCfg.color, clockCfg.color]);
  r.setProperty('--clk-font', f.css || FONTS[0].css);
  r.setProperty('--clk-w', f.draw ? 400 : clockCfg.weight);
  r.setProperty('--clk-scale', clockCfg.size / 100);
  r.setProperty('--clk-space', (f.draw ? 0 : clockCfg.space / 100) + 'em');
  r.setProperty('--clk-shadow', g ? `0 0 ${Math.round(12 + 44 * g)}px ${hexA(ana, (.12 + .5 * g).toFixed(2))}` : 'none');
  r.setProperty('--clk-dshadow', g ? `drop-shadow(0 0 ${Math.round(3 + 16 * g)}px ${hexA(ana, (.2 + .5 * g).toFixed(2))})` : 'none');
  v.classList.toggle('no-sec', !clockCfg.sec);
  v.classList.toggle('no-date', !clockCfg.date);
  v.classList.toggle('no-logo', !clockCfg.logo);
  v.classList.toggle('no-lights', !clockCfg.lights);
  v.classList.toggle('no-hava', !clockCfg.hava);
  v.classList.toggle('no-pc', !clockCfg.pc);
  v.classList.toggle('sec-num', clockCfg.secNum);
  $('#cColon').innerHTML = glyph(':');
  document.body.classList.toggle('night', isNight());
  store.set('clock3', clockCfg);
  syncClockSheet();
  updateMusicUI();
  ledBaslat();
}
const STYLES = ['dijital', 'analog', 'kart', 'kayan'], STYLE_NAMES = { dijital: 'Dijital', analog: 'Analog', kart: 'Kart', kayan: 'Kayan LED' };
$$('[data-clock]').forEach(b => b.addEventListener('click', e => {
  e.stopPropagation(); poke();
  const k = b.dataset.clock;
  if (k === 'custom') { openSheet('#clockSheet'); return; }
  if (k === 'style') { clockCfg.style = STYLES[(STYLES.indexOf(clockCfg.style) + 1) % STYLES.length]; toast('Saat stili: ' + STYLE_NAMES[clockCfg.style]); }
  if (k === 'font') { const i = FONTS.indexOf(curFont()), f = FONTS[(i + 1) % FONTS.length]; clockCfg.font = f.id; if (f.w) clockCfg.weight = f.w; toast('Yazı tipi: ' + f.ad); }
  if (k === 'night') { clockCfg.night = !isNight(); if (!clockCfg.night) clockCfg.autoNight = false; toast(clockCfg.night ? 'Gece modu açık' : 'Gece modu kapalı'); }
  if (k === 'full' && APP) { clearTimeout(idleT); document.body.classList.add('immersive'); document.body.classList.remove('clk-ui'); return; }
  if (k === 'full') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().then(() => screen.orientation?.unlock?.()).catch(() => {}); return; }
  applyClock(); tickClock(true);
}));

const pad2 = n => String(n).padStart(2, '0');
let lastH = '', lastM = '', lastMin = -1;
function tickClock(force) {
  const d = simdi(), H = d.getHours(), s = d.getSeconds();
  const h = clockCfg.h24 ? pad2(H) : pad2(H % 12 || 12), m = pad2(d.getMinutes());
  setDigits($('#cH'), h, force); setDigits($('#cM'), m, force);
  if (clockCfg.secNum) setDigits($('#cS'), pad2(s), force, true); // saniye animasyonsuz: eski tablette takılmasın
  $('#cAp').textContent = clockCfg.h24 ? '' : (H < 12 ? 'ÖÖ' : 'ÖS');
  if (h !== lastH || force) { $('#fH').innerHTML = [...h].map(glyph).join(''); if (lastH && !force) flip('#fH'); lastH = h; }
  if (m !== lastM || force) { $('#fM').innerHTML = [...m].map(glyph).join(''); if (lastM && !force) flip('#fM'); lastM = m; }
  const bar = $('#cSecBar');
  if (s === 0) { bar.style.transition = 'none'; bar.style.width = '0%'; void bar.offsetWidth; bar.style.transition = ''; }
  else bar.style.width = (s / 59 * 100) + '%';
  $('#cDay').textContent = $('#sDay').textContent = d.toLocaleDateString('tr-TR', { weekday: 'long' }).toLocaleUpperCase('tr');
  $('#cDate').textContent = $('#sDate').textContent = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  if (d.getMinutes() !== lastMin) { lastMin = d.getMinutes(); document.body.classList.toggle('night', isNight()); }
  if (s === 0) $('#clockWrap').style.transform = `translate(${Math.round(Math.random() * 12 - 6)}px,${Math.round(Math.random() * 12 - 6)}px)`; // ekran yanmasına karşı
}
// Rakamlar değişirken yukarıdan bulanık kayarak gelir
function setDigits(el, str, force, sade) {
  const old = el.dataset.v || '';
  if (old === str && !force) return;
  if (el.children.length !== str.length || force) el.innerHTML = [...str].map(() => '<span class="d"></span>').join('');
  [...str].forEach((ch, i) => {
    const sp = el.children[i];
    if (sp.dataset.c !== ch) {
      sp.dataset.c = ch; sp.innerHTML = glyph(ch);
      if (old && !force && !sade) { sp.classList.remove('roll'); void sp.offsetWidth; sp.classList.add('roll'); }
    }
  });
  el.dataset.v = str;
}
function setRing(id, v) {
  const el = $(id); if (!el) return;
  const ok = typeof v === 'number' && v >= 0;
  el.querySelector('b').textContent = ok ? v : '–';
  el.querySelector('.rf').style.strokeDashoffset = ok ? 163.4 * (1 - Math.min(100, v) / 100) : 163.4;
}
function flip(sel) { const c = $(sel).parentElement; c.classList.remove('flip'); void c.offsetWidth; c.classList.add('flip'); }

// Analog kadran: akan saniye ibresi, RAHA işareti, tarih penceresi
const mark = new Image(); mark.src = 'logo-isaret.png';
function drawAnalog() {
  requestAnimationFrame(drawAnalog);
  if (current !== 'saat' || clockCfg.style !== 'analog' || document.hidden) return;
  const cv = $('#analog'), box = cv.getBoundingClientRect(); if (!box.width) return;
  const dpr = Math.min(devicePixelRatio || 1, 2), S = Math.round(box.width * dpr);
  if (cv.width !== S) { cv.width = cv.height = S; }
  const c = cv.getContext('2d'), R = S / 2 * .96, col = clockCfg.color, now = simdi(), f = curFont();
  const fam = f.css || FONTS[0].css, fw = f.draw ? 300 : Math.min(clockCfg.weight + 100, 900);
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, S, S); c.translate(S / 2, S / 2);
  const face = c.createRadialGradient(0, -R * .3, R * .1, 0, 0, R);
  face.addColorStop(0, clockCfg.bg === 'siyah' ? '#0d0d0e' : '#24272c'); face.addColorStop(1, clockCfg.bg === 'siyah' ? '#000' : '#111214');
  c.fillStyle = face; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = R * .012; c.stroke();
  c.strokeStyle = col; c.globalAlpha = .55; c.lineWidth = R * .006; c.beginPath(); c.arc(0, 0, R * .93, 0, 7); c.stroke(); c.globalAlpha = 1;
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI / 30, big = i % 5 === 0, r1 = big ? R * .78 : R * .86, r2 = R * .9;
    c.strokeStyle = big ? col : 'rgba(220,222,226,.35)'; c.lineWidth = big ? R * (i % 15 === 0 ? .03 : .018) : R * .006; c.lineCap = 'round';
    c.beginPath(); c.moveTo(Math.sin(a) * r1, -Math.cos(a) * r1); c.lineTo(Math.sin(a) * r2, -Math.cos(a) * r2); c.stroke();
  }
  c.fillStyle = 'rgba(230,232,236,.85)'; c.font = `${fw} ${R * .14}px ${fam}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  [[12, 0], [6, 2], [9, 3]].forEach(([n, q]) => { const a = q * Math.PI / 2, r = R * .64; c.fillText(n, Math.sin(a) * r, -Math.cos(a) * r); });
  if (clockCfg.logo && mark.complete && mark.naturalWidth) { const w = R * .34, h = w * mark.naturalHeight / mark.naturalWidth; c.globalAlpha = .9; c.drawImage(mark, -w / 2, -R * .44 - h / 2, w, h); c.globalAlpha = 1; }
  if (clockCfg.logo) { c.fillStyle = 'rgba(200,203,208,.6)'; c.font = `600 ${R * .045}px "Segoe UI",Roboto,sans-serif`; c.fillText('N O Y A N   E L E K T R İ K', 0, -R * .27); }
  if (clockCfg.date) { // tarih penceresi (3 yönü)
    const bx = R * .5, bw = R * .2, bh = R * .13; c.fillStyle = '#0a0b0c'; c.strokeStyle = col; c.lineWidth = R * .006;
    c.beginPath(); c.roundRect ? c.roundRect(bx, -bh / 2, bw, bh, R * .02) : c.rect(bx, -bh / 2, bw, bh); c.fill(); c.stroke();
    c.fillStyle = col; c.font = `600 ${R * .085}px ${fam}`; c.fillText(now.getDate(), bx + bw / 2, R * .005);
  } else c.fillText(3, R * .64, 0);
  const ms = now.getMilliseconds(), s = now.getSeconds() + ms / 1000, m = now.getMinutes() + s / 60, h = now.getHours() % 12 + m / 60;
  const hand = (ang, len, w, color, tail = .12) => { c.save(); c.rotate(ang); c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowBlur = R * .03; c.shadowOffsetY = R * .01; c.beginPath(); c.moveTo(0, R * tail); c.lineTo(0, -len); c.stroke(); c.restore(); };
  hand(h * Math.PI / 6, R * .5, R * .045, '#e9eaec'); hand(m * Math.PI / 30, R * .74, R * .028, '#e9eaec');
  if (clockCfg.sec) hand(s * Math.PI / 30, R * .84, R * .01, col, .2);
  c.fillStyle = col; c.beginPath(); c.arc(0, 0, R * .035, 0, 7); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(0, 0, R * .013, 0, 7); c.fill();
}

// ---- Saat özelleştirme paneli ----
function openSheet(sel) { $(sel).hidden = false; drawIcons($(sel)); }
document.addEventListener('click', e => {
  const x = e.target.closest('[data-close]'); if (x) { x.closest('.modal').hidden = true; return; }
  if (e.target.classList?.contains('modal') && e.target.id !== 'pinModal') e.target.hidden = true;
});
(function buildClockSheet() {
  const fg = $('#ccFont');
  for (const f of FONTS) {
    const b = document.createElement('button'); b.dataset.v = f.id;
    b.innerHTML = `<span class="fp" style="${f.css ? `font-family:${f.css.replace(/"/g, "'")};font-weight:${f.w}` : ''}">${[...'12:45'].map(ch => glyphFor(f, ch)).join('')}</span><small></small>`;
    b.querySelector('small').textContent = f.ad;
    b.addEventListener('click', () => { clockCfg.font = f.id; if (f.w) clockCfg.weight = f.w; applyClock(); tickClock(true); });
    fg.appendChild(b);
  }
  const sw = $('#ccColor');
  for (const col of CLOCK_COLORS) {
    const b = document.createElement('button'); b.dataset.v = col; b.style.setProperty('--sw', col); b.setAttribute('aria-label', col);
    b.addEventListener('click', () => { clockCfg.color = col; applyClock(); }); sw.appendChild(b);
  }
  const lab = document.createElement('label'); lab.className = 'sw-custom'; lab.title = 'Özel renk';
  lab.innerHTML = '<input type="color" id="ccColorPick">'; sw.appendChild(lab);
  $('#ccColorPick').addEventListener('input', e => { clockCfg.color = e.target.value; applyClock(); });
  const segBind = (sel, key) => $$(sel + ' button').forEach(b => b.addEventListener('click', () => { clockCfg[key] = b.dataset.v; applyClock(); tickClock(true); }));
  segBind('#ccStyle', 'style'); segBind('#ccBg', 'bg');
  const rng = (id, key, fmt) => $(id).addEventListener('input', e => { clockCfg[key] = Number(e.target.value); $(id + 'V').textContent = fmt(clockCfg[key]); applyClock(); });
  rng('#ccWeight', 'weight', v => v); rng('#ccSize', 'size', v => '%' + v); rng('#ccSpace', 'space', v => v); rng('#ccGlow', 'glow', v => '%' + v);
  const chk = (id, key) => $(id).addEventListener('change', e => { clockCfg[key] = e.target.checked; if (key === 'autoNight' && !e.target.checked) clockCfg.night = false; applyClock(); tickClock(true); });
  chk('#ccH24', 'h24'); chk('#ccSecNum', 'secNum'); chk('#ccSec', 'sec'); chk('#ccDate', 'date'); chk('#ccLogo', 'logo'); chk('#ccMusic', 'music'); chk('#ccHava', 'hava'); chk('#ccPc', 'pc'); chk('#ccLights', 'lights'); chk('#ccAutoNight', 'autoNight'); chk('#ccNight', 'night');
  const gb = $('#ccGrad');
  for (const [v, ad, renk] of [['', 'Kapalı', null], ['tema', 'Tema', null], ...Object.entries(TEMALAR).map(([k, [a, t]]) => [k, a, t])]) {
    const b = document.createElement('button'); b.dataset.v = v; b.className = 'tema-b' + (v === '' ? ' yok' : '') + (v === 'tema' ? ' tema' : '');
    if (renk) b.style.setProperty('--tb', `linear-gradient(135deg,${renk.join(',')})`);
    b.innerHTML = '<i></i><small></small>'; b.querySelector('small').textContent = ad;
    b.addEventListener('click', () => { clockCfg.grad = v; applyClock(); tickClock(true); }); gb.appendChild(b);
  }
  $('#ccGradAnim').addEventListener('change', e => { clockCfg.gradAnim = e.target.checked; applyClock(); });
  $('#ccLogoRenk').addEventListener('change', e => { clockCfg.logoRenk = e.target.checked; applyClock(); });
  $('#ccLedText').addEventListener('input', e => { clockCfg.ledText = e.target.value; store.set('clock3', clockCfg); });
  $('#ccLedSpeed').addEventListener('input', e => { clockCfg.ledSpeed = Number(e.target.value); $('#ccLedSpeedV').textContent = clockCfg.ledSpeed; store.set('clock3', clockCfg); });
  $('#ccReset').addEventListener('click', () => { Object.assign(clockCfg, CLOCK_DEFAULT); applyClock(); tickClock(true); toast('Saat varsayılana döndü'); });
})();
function syncClockSheet() {
  const on = (sel, v) => $$(sel + ' button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  on('#ccStyle', clockCfg.style); on('#ccBg', clockCfg.bg); on('#ccFont', clockCfg.font);
  $$('#ccColor button').forEach(b => b.classList.toggle('on', b.dataset.v.toLowerCase() === clockCfg.color.toLowerCase()));
  $('#ccColorPick').value = /^#[0-9a-f]{6}$/i.test(clockCfg.color) ? clockCfg.color : '#eeb92b';
  const set = (id, v, t) => { $(id).value = v; $(id + 'V').textContent = t; };
  set('#ccWeight', clockCfg.weight, clockCfg.weight); set('#ccSize', clockCfg.size, '%' + clockCfg.size); set('#ccSpace', clockCfg.space, clockCfg.space); set('#ccGlow', clockCfg.glow, '%' + clockCfg.glow);
  $('#ccWeight').disabled = $('#ccSpace').disabled = !!curFont().draw;
  $$('#clockSheet input[type=range]').forEach(rangeFill);
  $$('#ccGrad button').forEach(b => b.classList.toggle('on', b.dataset.v === (clockCfg.grad || '')));
  $('#ccGradAnim').checked = !!clockCfg.gradAnim; $('#ccLogoRenk').checked = !!clockCfg.logoRenk;
  if (document.activeElement !== $('#ccLedText')) $('#ccLedText').value = clockCfg.ledText || '';
  $('#ccLedSpeed').value = clockCfg.ledSpeed; $('#ccLedSpeedV').textContent = clockCfg.ledSpeed; rangeFill($('#ccLedSpeed'));
  $('#ccLedBox').hidden = clockCfg.style !== 'kayan';
  for (const [id, k] of [['#ccH24', 'h24'], ['#ccSecNum', 'secNum'], ['#ccSec', 'sec'], ['#ccDate', 'date'], ['#ccLogo', 'logo'], ['#ccMusic', 'music'], ['#ccHava', 'hava'], ['#ccPc', 'pc'], ['#ccLights', 'lights'], ['#ccAutoNight', 'autoNight'], ['#ccNight', 'night']]) $(id).checked = !!clockCfg[k];
}

// ================= SAAT: HAVA DURUMU + PC PANELİ =================
const WMO = c => c === 0 ? ['Açık', 'gunes'] : c === 1 ? ['Az bulutlu', 'parcali'] : c === 2 ? ['Parçalı bulutlu', 'parcali'] : c === 3 ? ['Kapalı', 'bulut']
  : c === 45 || c === 48 ? ['Sisli', 'sis'] : c >= 51 && c <= 57 ? ['Çisenti', 'cise'] : c === 61 ? ['Hafif yağmur', 'yagmur'] : c === 63 ? ['Yağmurlu', 'yagmur']
  : c === 65 ? ['Kuvvetli yağmur', 'yagmur'] : c === 66 || c === 67 ? ['Dondurucu yağmur', 'yagmur'] : c === 71 ? ['Hafif kar', 'kar'] : c === 73 || c === 77 ? ['Karlı', 'kar']
  : c === 75 ? ['Yoğun kar', 'kar'] : c >= 80 && c <= 82 ? ['Sağanak', 'yagmur'] : c === 85 || c === 86 ? ['Kar sağanağı', 'kar'] : c >= 95 ? ['Gök gürültülü', 'firtina'] : ['—', 'bulut'];
function wIcon(kind, day) {
  const sun = '<circle cx="12" cy="12" r="4.2" fill="#ffc94a" stroke="none"/><g stroke="#ffc94a">' + [0, 45, 90, 135, 180, 225, 270, 315].map(a => { const r = a * Math.PI / 180, c = Math.cos(r), n = Math.sin(r); return `<line x1="${(12 + c * 6.6).toFixed(1)}" y1="${(12 + n * 6.6).toFixed(1)}" x2="${(12 + c * 8.8).toFixed(1)}" y2="${(12 + n * 8.8).toFixed(1)}"/>`; }).join('') + '</g>';
  const moon = '<path d="M15.5 3.5a8 8 0 1 0 5 13.6 7 7 0 0 1-5-13.6z" fill="#e8e4cf" stroke="none"/>';
  const cloud = (x, y, f) => `<path transform="translate(${x} ${y})" d="M7 18h10.2a4.3 4.3 0 0 0 .4-8.6 6 6 0 0 0-11.5 1.6A3.5 3.5 0 0 0 7 18z" fill="${f}" stroke="none"/>`;
  const drops = (col, ch) => [7, 11.5, 16].map((x, i) => ch === 'k' ? `<circle cx="${x}" cy="${21 + (i % 2)}" r="1.1" fill="#fff" stroke="none"/>` : `<line x1="${x}" y1="${19.5 + (i % 2)}" x2="${x - 1.2}" y2="${22.5 + (i % 2)}" stroke="${col}"/>`).join('');
  const body = {
    gunes: day ? sun : moon,
    parcali: (day ? '<g transform="translate(-3 -4) scale(.8)">' + sun + '</g>' : '<g transform="translate(-2 -3) scale(.75)">' + moon + '</g>') + cloud(1.5, 2, '#d9dee6'),
    bulut: cloud(-1.5, -2, '#8d95a3') + cloud(1, 1, '#d9dee6'),
    sis: cloud(0, -3, '#aab1bc') + '<g stroke="#aab1bc"><line x1="4" y1="18" x2="20" y2="18"/><line x1="6" y1="21" x2="18" y2="21"/></g>',
    cise: cloud(0, -3, '#c6ccd6') + drops('#7cc4ff'),
    yagmur: cloud(0, -3, '#aeb6c3') + '<g stroke-width="1.8">' + drops('#4fb0ff') + '</g>',
    kar: cloud(0, -3, '#dfe4ec') + drops('', 'k'),
    firtina: cloud(0, -3, '#7f8796') + '<path d="M12.5 14l-3 5h3l-1.5 4 4.5-6h-3l1.5-3z" fill="#ffd23f" stroke="none"/>'
  }[kind] || '';
  return `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.6" stroke-linecap="round">${body}</svg>`;
}
let hava = null, havaAt = 0;
async function pollHava(force) {
  if (!pin || !clockCfg.hava || (!force && Date.now() - havaAt < 10 * 60000)) return;
  havaAt = Date.now();
  try { hava = await api('hava'); } catch { havaAt = Date.now() - 9 * 60000; } // hata olursa 1 dk sonra tekrar dene
  drawHava();
}
function drawHava() {
  const w = hava;
  SAHNE.env({ kod: w && !w.yok ? w.kod : null }); // İstanbul sahnesinde gerçek hava
  if (!w || w.yok) { $('#cwIc').innerHTML = wIcon('parcali', true); $('#cwT').textContent = '--°'; $('#cwD').textContent = w ? 'Şehir seçmek için dokun' : 'Hava durumu'; $('#cwX').textContent = ''; $('#cwHours').innerHTML = ''; return; }
  const [ad, kind] = WMO(w.kod);
  $('#cwIc').innerHTML = wIcon(kind, w.gunduz);
  $('#cwT').textContent = w.derece + '°';
  $('#cwD').textContent = ad + ' · his ' + w.hissedilen + '°';
  $('#cwX').textContent = `${w.sehir} · ${w.max}° / ${w.min}°`;
  $('#cwHours').innerHTML = (w.saatler || []).map(h => `<span><small>${h.saat}:00</small>${wIcon(WMO(h.kod)[1], h.gunduz)}<b>${h.derece}°</b></span>`).join('');
}
drawHava();
setInterval(() => { if ((current === 'saat' || current === 'sahne') && !document.hidden) pollHava(); }, 60000);
$('#cWeather').addEventListener('click', e => {
  if (hava && !hava.yok && !document.body.classList.contains('clk-ui')) return; // menü kapalıyken dokunuş saate gider
  e.stopPropagation(); $('#havaCity').value = hava?.sehir || ''; openSheet('#havaSheet'); setTimeout(() => $('#havaCity').focus(), 200);
});
$('#havaForm').addEventListener('submit', async e => {
  e.preventDefault();
  try { hava = await api('ayar/hava', { sehir: $('#havaCity').value }); havaAt = Date.now(); drawHava(); $('#havaSheet').hidden = true; toast('Hava durumu: ' + hava.sehir); }
  catch (er) { if (er.message !== 'PIN gerekli') toast(er.message, true); }
});

const fmtNet = b => b == null ? '--' : b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + 'M' : Math.round(b / 1024) + 'K';
function pcSet(id, txt, pct, hot) {
  $(id).textContent = txt;
  const bar = $(id + 'B'); if (!bar) return;
  bar.style.width = (pct == null ? 0 : Math.max(2, Math.min(100, pct))) + '%';
  bar.parentElement.parentElement.classList.toggle('hot', !!hot);
}
let pcBusy = false;
async function pollPc() {
  const need = (current === 'saat' && clockCfg.pc) || current === 'oyun' || xOpt.autoGame || xOpt.heat > 0;
  if (pcBusy || !need || !pin || document.hidden) return;
  pcBusy = true;
  try {
    const p = await api('pc'), g = p.gpu;
    pcSet('#pCpu', p.cpu == null ? '--' : p.cpu + '%', p.cpu, p.cpu > 90);
    pcSet('#pRam', p.ram + '%', p.ram, p.ram > 90);
    $('#pGtN').textContent = g ? [g.ad, g.guc != null ? Math.round(g.guc) + ' W' : ''].filter(Boolean).join(' · ') : '';
    pcSet('#pGpu', g?.kullanim == null ? '--' : g.kullanim + '%', g?.kullanim, g?.kullanim > 95);
    pcSet('#pGt', g?.sicaklik == null ? '--' : Math.round(g.sicaklik) + '°', g?.sicaklik, g?.sicaklik >= 85);
    $('#pNet').textContent = p.ag ? fmtNet(p.ag.indirme) : '--';
    $('#pNetU').textContent = p.ag ? 'B/s · yükleme ' + fmtNet(p.ag.yukleme) : '';
    $('#pFps').textContent = p.fps ? Math.round(p.fps.deger) : '--';
    $('#pFpsN').textContent = p.fps ? p.fps.uygulama : p.fpsIzin === 'yok' ? 'izin gerekli' : p.fpsIzin === 'oturum' ? 'oturumu yenile' : 'oyun açınca';
    $('#cPc').classList.add('ok');
    gmFeed(p); pilFeed(p.pil);
  } catch {} finally { pcBusy = false; }
}
setInterval(pollPc, 2000);

// ================= ŞU AN ÇALAN =================
let media = { status: 'none' }, mediaAt = 0, artKey = '', artUrl = '';
async function pollMedia() {
  try { media = await api('media'); mediaAt = Date.now(); } catch { media = { status: 'none' }; }
  if (media.art && media.art !== artKey) {
    artKey = media.art;
    try {
      const r = await fetch('/api/media/art?k=' + artKey, { headers: { 'x-pin': pin } });
      if (r.ok) { if (artUrl) URL.revokeObjectURL(artUrl); artUrl = URL.createObjectURL(await r.blob()); }
    } catch {}
  } else if (!media.art) { artKey = ''; if (artUrl) { URL.revokeObjectURL(artUrl); artUrl = ''; } }
  updateMusicUI();
}
const fmtT = s => Math.floor(s / 60) + ':' + pad2(Math.floor(s % 60));
function updateMusicUI() {
  const has = media.status && media.status !== 'none' && (media.title || media.artist);
  const playing = media.status === 'Playing';
  const title = media.title || 'Çalan bir şey yok', sub = [media.artist, media.app].filter(Boolean).join(' · ');
  $('#npCard').dataset.st = has ? (playing ? 'play' : 'pause') : 'none';
  $('#npTitle').textContent = has ? title : 'Çalan bir şey yok';
  $('#npArtist').textContent = has ? (media.artist || media.album || '') : 'Müzik açınca adı burada görünür';
  $('#npApp').textContent = has ? (media.app || 'ŞU AN ÇALAN').toLocaleUpperCase('tr') : 'ŞU AN ÇALAN';
  $('#npPlay').innerHTML = playing ? '<svg class="ik" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>' : ikon('oynat');
  for (const el of $$('.cm-art,#npArt')) { el.style.backgroundImage = artUrl ? `url("${artUrl}")` : ''; el.classList.toggle('has', !!artUrl); }
  updateProgress();
  for (const id of ['#clkMusic', '#sideMusic']) {
    const el = $(id); el.hidden = !(has && clockCfg.music);
    el.classList.toggle('playing', playing);
    el.querySelector('.cm-txt b').textContent = title; el.querySelector('.cm-txt small').textContent = sub;
  }
  $('#sideMusic .cs-play').innerHTML = $('#npPlay').innerHTML;
  vidBtns();
  updatePx(has, playing);
}

// ================= MÜZİK (masaüstü LED müzik ekranı) =================
for (let i = 0; i < 18; i++) { const b = document.createElement('i'); b.style.setProperty('--d', (Math.random() * .7).toFixed(2)); $('#pxEq').appendChild(b); }
// Müzik ekranının rengi çalan şarkının albüm kapağından alınır (kapak yoksa RAHA sarısı)
const PX_GOLD = [238, 185, 43];
let PXC = PX_GOLD.slice();
const pxHex = (c = PXC) => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const pxLight = () => pxHex(PXC.map(v => v + (255 - v) * .55));
function pxSetColor(c) {
  c = c || PX_GOLD; if (c.join() === PXC.join()) return;
  PXC = c.slice(); const v = $('#v-muzik'); v.style.setProperty('--px', pxHex()); v.style.setProperty('--pxr', PXC.join(','));
  pxLast = {}; if (current === 'muzik') updateMusicUI();
}
// Kapaktaki en baskın canlı rengi bulur; siyah zeminde okunacak kadar açar
function pxDominant(p) {
  const bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]); let tot = 0;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), v = mx / 255, sat = mx ? (mx - mn) / mx : 0;
    if (sat < .28 || v < .22) continue;
    let h = mx === r ? ((g - b) / (mx - mn)) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; h = (h * 60 + 360) % 360;
    const w = sat * sat * v, bn = bins[Math.floor(h / 30) % 12]; bn[0] += r * w; bn[1] += g * w; bn[2] += b * w; bn[3] += w; tot += w;
  }
  let best = bins[0]; for (const bn of bins) if (bn[3] > best[3]) best = bn;
  if (best[3] < 1.5 || best[3] < tot * .12) return null;
  let c = [best[0] / best[3], best[1] / best[3], best[2] / best[3]];
  const mx = Math.max(...c); c = c.map(v => v * 235 / mx);
  const mn = Math.min(...c), sat = (235 - mn) / 235; if (sat < .55) c = c.map(v => 235 - (235 - v) * .55 / sat);
  const lum = (.2126 * c[0] + .7152 * c[1] + .0722 * c[2]) / 255; if (lum < .32) c = c.map(v => v + (255 - v) * Math.min(.6, (.32 - lum) * 1.6));
  return c.map(v => Math.max(0, Math.min(255, Math.round(v))));
}
let pxArtFor = null, pxLast = {};
// Piksel yazıyı yalnızca değişince yeniden çiz
function pk(id, text, color, glow) {
  const c = $(id), k = text + '|' + color + '|' + c.parentNode.clientHeight + '|' + c.parentNode.clientWidth;
  if (pxLast[id] === k) return; pxLast[id] = k;
  PIKSEL.draw(c, text, { color, glow });
}
function updatePx(has, playing) {
  const v = $('#v-muzik');
  v.dataset.st = has ? (playing ? 'play' : 'pause') : 'none';
  if (current !== 'muzik') return;
  pk('#pkTitle', has ? (media.title || '—') : 'Müzik çalmıyor', pxHex(), `rgba(${PXC},.8)`);
  pk('#pkArtist', has ? (media.artist || media.album || media.app || '') : 'Bir şarkı aç', '#d8d8d8');
  $('#pxPlay').innerHTML = playing ? '<svg class="ik" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>' : ikon('oynat');
  if (pxArtFor !== artUrl) { pxArtFor = artUrl; drawPxArt(artUrl); }
  pk('#pkNote', '♪', pxHex(), `rgba(${PXC},.8)`);
  updatePxProgress();
}
function updatePxProgress() {
  const len = media.len || 0; let pos = media.pos || 0;
  if (media.status === 'Playing') pos += (Date.now() - mediaAt) / 1000;
  pos = Math.max(0, Math.min(pos, len || pos));
  $('#pxBar').style.width = len ? (pos / len * 100) + '%' : '0%';
  pk('#pkTime', fmtT(pos) + ' / ' + fmtT(len), '#ffffff');
}
// Kapak 40x40'a küçültülüp renkleri azaltılır, büyütülünce LED panel gibi piksel piksel görünür
function drawPxArt(url) {
  const c = $('#pxArt'), x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height); $('#pxNoArt').classList.toggle('hide', !!url);
  if (!url) { pxSetColor(null); return; }
  const img = new Image();
  img.onload = () => {
    if (pxArtFor !== url) return;
    // Kapak, elle yapılmış piksel sanatı gibi çizilir: 48x48 kare piksel, az ve canlı renk (resmin kendi renklerinden seçilir)
    const N = 48, cell = c.width / N;
    const t = document.createElement('canvas'); t.width = t.height = N * 4; const tx = t.getContext('2d');
    const s = Math.min(img.width, img.height), sx = (img.width - s) / 2, sy = (img.height - s) / 2;
    tx.imageSmoothingEnabled = true; tx.imageSmoothingQuality = 'high'; tx.drawImage(img, sx, sy, s, s, 0, 0, N * 4, N * 4);
    const big = tx.getImageData(0, 0, N * 4, N * 4).data, px = new Float32Array(N * N * 3), dom = new Uint8ClampedArray(N * N * 4);
    for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) { // 4x4 ortalama: keskin ve gürültüsüz
      let r = 0, g = 0, bl = 0;
      for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 4; dx++) { const i = ((yy * 4 + dy) * N * 4 + xx * 4 + dx) * 4; r += big[i]; g += big[i + 1]; bl += big[i + 2]; }
      r /= 16; g /= 16; bl /= 16; const k = yy * N + xx; dom[k * 4] = r; dom[k * 4 + 1] = g; dom[k * 4 + 2] = bl; dom[k * 4 + 3] = 255;
      const m = (r + g + bl) / 3, sat = 1.3, con = 1.12; // piksel sanatı gibi biraz daha canlı
      px[k * 3] = (m + (r - m) * sat - 128) * con + 128; px[k * 3 + 1] = (m + (g - m) * sat - 128) * con + 128; px[k * 3 + 2] = (m + (bl - m) * sat - 128) * con + 128;
    }
    pxSetColor(pxDominant(dom));
    // k-means ile 18 renklik palet
    const K = 18, n = N * N, cen = new Float32Array(K * 3), lab = new Uint8Array(n);
    for (let k = 0; k < K; k++) { const i = Math.floor((k + .5) / K * n) * 3; cen[k * 3] = px[i]; cen[k * 3 + 1] = px[i + 1]; cen[k * 3 + 2] = px[i + 2]; }
    for (let it = 0; it < 8; it++) {
      const sum = new Float32Array(K * 4);
      for (let i = 0; i < n; i++) {
        let best = 0, bd = 1e12; const r = px[i * 3], g = px[i * 3 + 1], bl = px[i * 3 + 2];
        for (let k = 0; k < K; k++) { const dr = r - cen[k * 3], dg = g - cen[k * 3 + 1], db = bl - cen[k * 3 + 2], d = dr * dr * .3 + dg * dg * .59 + db * db * .11; if (d < bd) { bd = d; best = k; } }
        lab[i] = best; sum[best * 4] += r; sum[best * 4 + 1] += g; sum[best * 4 + 2] += bl; sum[best * 4 + 3]++;
      }
      for (let k = 0; k < K; k++) if (sum[k * 4 + 3]) { cen[k * 3] = sum[k * 4] / sum[k * 4 + 3]; cen[k * 3 + 1] = sum[k * 4 + 1] / sum[k * 4 + 3]; cen[k * 3 + 2] = sum[k * 4 + 2] / sum[k * 4 + 3]; }
    }
    const pal = []; for (let k = 0; k < K; k++) pal.push(`rgb(${[0, 1, 2].map(o => Math.max(0, Math.min(255, Math.round(cen[k * 3 + o])))).join(',')})`);
    x.imageSmoothingEnabled = false;
    for (let yy = 0; yy < N; yy++) for (let xx = 0; xx < N; xx++) { x.fillStyle = pal[lab[yy * N + xx]]; x.fillRect(Math.floor(xx * cell), Math.floor(yy * cell), Math.ceil(cell), Math.ceil(cell)); }
  };
  img.onerror = () => { if (pxArtFor === url) $('#pxNoArt').classList.remove('hide'); };
  img.src = url;
}
setInterval(() => { if (current === 'muzik' && !document.hidden) updatePxProgress(); }, 500);
// Piksel animasyon şeridi: müzik çalarken sarı piksel desenler akar, durunca yavaşça söner.
// Desenler 18 sn'de bir değişir: dalga, yağmur, zıplayan çubuklar, ortadan yayılan halka, kayan yıldızlar.
const PXA = { W: 96, H: 12, cell: 5, buf: null, t: 0, mode: 0, modeAt: 0, last: 0, run: false, stars: [] };
PXA.buf = new Float32Array(PXA.W * PXA.H);
(function () { const c = $('#pxAnim'); c.width = PXA.W * PXA.cell; c.height = PXA.H * PXA.cell; })();
function pxaSet(x, y, v) { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= PXA.W || y >= PXA.H) return; const i = y * PXA.W + x; if (v > PXA.buf[i]) PXA.buf[i] = v; }
// ---- Ritim: PC'den çıkan sesin 16 bandı (sunucu ritim.ps1 ile okur) ----
const RIT = { n: new Float32Array(16), lo: new Float32Array(16).fill(30), hi: new Float32Array(16).fill(70), ok: false, at: 0, level: 0, bass: 0, bassAvg: 0, beat: 0, busy: false };
async function pollRitim() {
  if (RIT.busy || (current !== 'muzik' && current !== 'sahne') || !pin || document.hidden || media.status !== 'Playing') return;
  RIT.busy = true;
  try {
    const d = await api('ritim');
    if (d.b) {
      let lv = 0;
      d.b.forEach((v, i) => {
        // her bant kendi seviyesine göre ayarlanır (kısık ses de hareket ettirir)
        RIT.lo[i] += (Math.min(v, RIT.lo[i]) - RIT.lo[i]) * .5 + .15; RIT.hi[i] += (Math.max(v, RIT.hi[i]) - RIT.hi[i]) * .6 - .25;
        if (RIT.hi[i] < RIT.lo[i] + 18) RIT.hi[i] = RIT.lo[i] + 18;
        const n = Math.max(0, Math.min(1, (v - RIT.lo[i]) / (RIT.hi[i] - RIT.lo[i])));
        RIT.n[i] = Math.max(n, RIT.n[i] * .55); lv += RIT.n[i];
      });
      RIT.level = lv / 16;
      const bass = (RIT.n[0] + RIT.n[1] + RIT.n[2]) / 3;
      if (bass > RIT.bassAvg * 1.25 + .08 && bass > .45 && performance.now() - RIT.beatAt > 180) { RIT.beat = 1; RIT.beatAt = performance.now(); SAHNE.kick(1); }
      RIT.bassAvg += (bass - RIT.bassAvg) * .15; RIT.bass = bass;
      RIT.ok = true; RIT.at = Date.now();
    }
  } catch {} finally { RIT.busy = false; }
}
RIT.beatAt = 0;
setInterval(pollRitim, 90);
const ritOk = () => RIT.ok && Date.now() - RIT.at < 1500;
const ritBand = u => { const f = Math.max(0, Math.min(1, u)) * 15, i = Math.floor(f), k = f - i; return RIT.n[i] * (1 - k) + RIT.n[Math.min(15, i + 1)] * k; };
const PXA_MODES = [
  // 1) iki sinüs dalgası: yüksekliği sesin şiddetine, hızı vuruşa göre
  t => { const on = ritOk(), amp = on ? .6 + RIT.level * 5.5 + RIT.beat * 2 : 4; PXA.ph = (PXA.ph || 0) + (on ? .18 + RIT.beat * .5 : .22);
    for (let x = 0; x < PXA.W; x++) { const e = on ? .5 + ritBand(x / PXA.W) : 1; pxaSet(x, 5.5 + Math.sin(x * .18 + PXA.ph) * amp * e * .8, 1); pxaSet(x, 5.5 + Math.sin(x * .11 - PXA.ph * .7 + 2) * amp * .7, .55); } },
  // 2) piksel yağmuru: sesle yoğunlaşır, vuruşta sağanak
  t => { const k = ritOk() ? Math.round(RIT.level * 8 + RIT.beat * 14) : 5; for (let i = 0; i < k; i++) PXA.stars.push({ x: Math.random() * PXA.W, y: -1, v: .5 + Math.random() * .5, s: .35 + Math.random() * .5 + (ritOk() ? RIT.level : 0) }); },
  // 3) ortadan aynalı çubuklar: gerçek frekanslar (ortada bas, kenarlarda tiz)
  t => { const m = PXA.W / 2, on = ritOk(); for (let x = 0; x < m; x += 2) {
    const h = Math.max(1, Math.round((on ? ritBand(x / m) : (Math.sin(x * .45 + t * .3) * .5 + .5) * (Math.sin(t * .11 + x * .07) * .3 + .7)) * PXA.H));
    for (let y = 0; y < h; y++) { const v = y === h - 1 ? 1 : .55; pxaSet(m + x, PXA.H - 1 - y, v); pxaSet(m - 1 - x, PXA.H - 1 - y, v); } } },
  // 4) ortadan yayılan halkalar: her bas vuruşunda yeni halka
  t => { PXA.rings = PXA.rings || []; if (ritOk() ? RIT.beat === 1 : t % 18 === 0) PXA.rings.push({ r: 0, v: ritOk() ? .6 + RIT.bass * .4 : 1 });
    const cx = PXA.W / 2, cy = PXA.H / 2;
    PXA.rings = PXA.rings.filter(g => { g.r += 1.6; for (let a = 0; a < 64; a++) { const an = a / 64 * Math.PI * 2; pxaSet(cx + Math.cos(an) * g.r * 1.6, cy + Math.sin(an) * g.r * .45, g.v * (1 - g.r / 48)); } return g.r < 48; }); },
  // 5) kayan yıldızlar: vuruşta bir demet
  t => { const n = ritOk() ? (RIT.beat === 1 ? 4 : Math.random() < RIT.level * .6 ? 1 : 0) : Math.random() < .35 ? 1 : 0;
    for (let i = 0; i < n; i++) PXA.stars.push({ x: -1 - Math.random() * 6, y: Math.random() * PXA.H, v: 1, s: 0, dx: 1.2 + Math.random() * 1.5 + (ritOk() ? RIT.level * 2 : 0) }); }
];
PXA.mode = 2;
function pxaFrame(now) {
  if (!PXA.run) return; requestAnimationFrame(pxaFrame);
  const lite = document.documentElement.classList.contains('lite');
  if (document.hidden || now - PXA.last < (lite ? 110 : 70)) return; PXA.last = now;
  const playing = media.status === 'Playing', b = PXA.buf;
  for (let i = 0; i < b.length; i++) b[i] *= playing ? .72 : .9; // iz bırakarak söner
  if (playing) {
    if (now - PXA.modeAt > 18000) { PXA.mode = (PXA.mode + 1) % PXA_MODES.length; PXA.modeAt = now; PXA.stars = []; PXA.rings = []; }
    PXA.t++; PXA_MODES[PXA.mode](PXA.t);
  } else if (PXA.t++ % 6 === 0) pxaSet(Math.random() * PXA.W, Math.random() * PXA.H, .35); // durunca arada bir sönük piksel
  // yağmur ve yıldızların hareketi
  PXA.stars = PXA.stars.filter(st => { if (st.dx) st.x += st.dx; else st.y += st.s; pxaSet(st.x, st.y, st.v); return st.x < PXA.W + 1 && st.y < PXA.H + 1; });
  RIT.beat *= .5; if (RIT.beat < .05) RIT.beat = 0;
  const c = $('#pxAnim'), x = c.getContext('2d'), s = PXA.cell, d = s - 1;
  x.fillStyle = '#0d0b05'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = `rgba(${PXC},.07)`; // sönük ızgara
  for (let yy = 0; yy < PXA.H; yy++) for (let xx = 0; xx < PXA.W; xx++) x.fillRect(xx * s, yy * s, d, d);
  const hi = pxLight();
  for (let yy = 0; yy < PXA.H; yy++) for (let xx = 0; xx < PXA.W; xx++) {
    const v = b[yy * PXA.W + xx]; if (v < .06) continue;
    x.fillStyle = v > .85 ? hi : `rgba(${PXC},${v.toFixed(2)})`;
    x.fillRect(xx * s, yy * s, d, d);
  }
}
// ================= SAHNE (piksel duvar kâğıdı) =================
// Sola/sağa kaydırınca sahne değişir; kenardan içeri kaydırınca ya da dokununca menü görünür, 5 sn sonra kaybolur.
// Gerçek görüntüler: PC'de public\sahne-video klasörüne konan videolar (stok görüntü) + piksel sahneler (sahne.js)
const SCN_NAMES = { istanbul: 'İSTANBUL', kapadokya: 'KAPADOKYA', yayla: 'KARADENİZ YAYLASI', somine: 'ŞÖMİNE', yagmur: 'YAĞMURLU PENCERE', kar: 'KARLI GECE', akvaryum: 'AKVARYUM', uzay: 'UZAY' };
SAHNE.init($('#scnCanvas'));
let SCN_VIDS = [];                 // public\sahne-video klasöründeki videolar (Video sekmesi)
let SCN_TAB = 'sahne';             // 'sahne' = piksel sahneler, 'video' = gerçek görüntüler
let SCN_LIST = SAHNE.list.slice();
let scnCur = store.get('sahne', 'somine');
let scnOn = false;
function scnMode(tab) {
  SCN_TAB = tab; SCN_LIST = tab === 'video' ? SCN_VIDS.slice() : SAHNE.list.slice();
  const saved = store.get(tab === 'video' ? 'videoSahne' : 'sahne', '');
  scnCur = SCN_LIST.includes(saved) ? saved : SCN_LIST[0];
  $('#scnEmpty').hidden = !(tab === 'video' && !SCN_LIST.length);
  $('#v-sahne').classList.toggle('vid', tab === 'video'); sesUygula();
  scnDots();
}
const scnVid = $('#scnVid');
const scnReal = id => String(id).startsWith('v:');
function scnRun(on) {
  scnOn = on; if (!SCN_LIST.includes(scnCur)) scnCur = SCN_LIST[0];
  if (!scnCur) { SAHNE.stop(); scnVid.pause(); $('#v-sahne').classList.add('real'); return; }
  const real = scnReal(scnCur);
  $('#v-sahne').classList.toggle('real', real);
  if (!on) { SAHNE.stop(); scnVid.pause(); Ortam.durdur(); return; }
  if (real) {
    SAHNE.stop(); const src = scnCur.slice(2);
    if (scnVid.getAttribute('src') !== src) { scnVid.classList.remove('ready'); scnVid.src = src; }
    sesUygula();
    scnVid.play().catch(() => { if (!scnVid.muted) { scnVid.muted = true; scnVid.play().catch(() => {}); document.addEventListener('pointerdown', () => sesUygula(), { once: true }); } });
  } else { scnVid.pause(); Ortam.durdur(); SAHNE.set(scnCur); SAHNE.start(); }
}
// ---- Video sesi: düğmeyle açılır/kapanır, düzey kaydırıcıdan; ayar bu cihazda saklanır ----
const VSES = Object.assign({ on: false, vol: 60 }, store.get('videoSes', {}));
function sesUygula() {
  const on = VSES.on && SCN_TAB === 'video';
  scnVid.muted = !on; scnVid.volume = VSES.vol / 100;
  // sessiz videolarda tablette üretilen ortam sesi (şömine, dalga, şehir, rüzgâr, akvaryum)
  const amb = on && scnOn && scnCur && scnReal(scnCur) && !document.hidden ? Ortam.turBul(decodeURIComponent(scnCur)) : '';
  if (amb) { try { Ortam.baslat(amb, audioCtx(), VSES.vol / 100); } catch {} } else Ortam.durdur();
  $('#scnSes').classList.toggle('on', VSES.on);
  $('#scnSesB').innerHTML = ikon(VSES.on ? 'ses' : 'sessiz');
  $('#scnSesV').value = VSES.vol;
}
function sesSakla() { store.set('videoSes', { on: VSES.on, vol: VSES.vol }); }
$('#scnSesB').addEventListener('click', e => {
  e.stopPropagation(); buzz(); VSES.on = !VSES.on; sesSakla(); sesUygula(); poke();
  if (VSES.on) {
    scnVid.play().catch(() => {});
    // bazı videolarda ses kanalı yok: 1,5 sn sonra hiç ses çözülmediyse söyle
    setTimeout(() => { if (VSES.on && !scnVid.muted && !Ortam.tur && scnVid.webkitAudioDecodedByteCount === 0) toast('Bu videonun sesi yok'); }, 1500);
  }
});
$('#scnSesV').addEventListener('input', e => { e.stopPropagation(); VSES.vol = +e.target.value; scnVid.volume = VSES.vol / 100; Ortam.ses(VSES.vol / 100); poke(); });
document.addEventListener('visibilitychange', () => sesUygula()); // arka planda ortam sesi susar
$('#scnSesV').addEventListener('change', sesSakla);
['pointerdown', 'click', 'touchstart'].forEach(t => $('#scnSes').addEventListener(t, e => e.stopPropagation(), { passive: true }));
sesUygula();
// sesli oynatma engellenirse (uygulama yeni açıldıysa) sessiz oynat, ilk dokunuşta sesi aç
// video gerçekten oynamaya başlayana kadar gizli: tarayıcının oynat/duraklat simgesi görünmez
scnVid.addEventListener('playing', () => scnVid.classList.add('ready'));
scnVid.addEventListener('emptied', () => scnVid.classList.remove('ready'));
scnVid.addEventListener('error', () => { if (scnOn && scnReal(scnCur)) toast('Video açılamadı: ' + (SCN_NAMES[scnCur] || ''), true); });
function scnDots() { $('#scnDots').innerHTML = SCN_LIST.map(id => `<i class="${scnReal(id) ? 'r' : ''}"></i>`).join(''); scnShow(false); }
async function scnLoadVideos() {
  try {
    const d = await api('sahne-video');
    const vids = (d.list || []).map(v => { const id = 'v:' + v.dosya; SCN_NAMES[id] = v.ad.toLocaleUpperCase('tr-TR'); return id; });
    const was = SCN_VIDS.join(); SCN_VIDS = vids;
    if (current === 'video' && was !== vids.join()) { scnMode('video'); scnRun(true); }
  } catch {}
}
let scnNameT;
function scnShow(name) {
  $$('#scnDots i').forEach((d, i) => d.classList.toggle('on', SCN_LIST[i] === scnCur));
  if (name) { const n = $('#scnName'); n.textContent = SCN_NAMES[scnCur] || ''; n.classList.add('on'); $('#scnDots').classList.add('on'); clearTimeout(scnNameT); scnNameT = setTimeout(() => { n.classList.remove('on'); $('#scnDots').classList.remove('on'); }, 1800); }
}
function scnGo(dir) { const L = SCN_LIST; scnSet(L[(L.indexOf(scnCur) + dir + L.length) % L.length]); }
function scnSet(next) {
  if (!SCN_LIST.includes(next)) return; const v = $('#v-sahne');
  v.classList.add('fade');
  setTimeout(() => { scnCur = next; store.set(SCN_TAB === 'video' ? 'videoSahne' : 'sahne', next); scnRun(scnOn); scnShow(true); v.classList.remove('fade'); }, 250);
}
// Hızlı seçim: tek dokunuşla istenen sahneye geç
const SCN_TINT = { istanbul: '#1f3b73', kapadokya: '#c9773a', yayla: '#3f7a3a', somine: '#a8461d', yagmur: '#2c3a52', kar: '#5d7795', akvaryum: '#126b84', uzay: '#2a1d55' };
function scnMenuOpen() {
  const tile = id => `<button class="scn-tile${id === scnCur ? ' on' : ''}" data-scn="${id}" style="--t:${SCN_TINT[id] || '#333'}"><b>${SCN_NAMES[id] || id}</b></button>`;
  $('#scnMenuBody').innerHTML = SCN_TAB === 'video'
    ? `<h3>Videolar</h3><div class="scn-tiles">${SCN_LIST.map(tile).join('') || '<p class="muted">public\\sahne-video klasörüne .mp4 koy</p>'}</div>`
    : `<h3>Piksel sahneler</h3><div class="scn-tiles">${SCN_LIST.map(tile).join('')}</div>`;
  $('.scn-menu-head b').textContent = SCN_TAB === 'video' ? 'Video seç' : 'Sahne seç';
  $('#scnMenu').hidden = false; clearTimeout(idleT); document.body.classList.remove('immersive'); document.body.classList.add('clk-ui');
}
function scnMenuClose() { $('#scnMenu').hidden = true; poke(); }
$('#scnPick').addEventListener('click', e => { e.stopPropagation(); buzz(); scnMenuOpen(); });
$('#scnMenuX').addEventListener('click', e => { e.stopPropagation(); scnMenuClose(); });
$('#scnMenu').addEventListener('click', e => {
  e.stopPropagation(); const t = e.target.closest('[data-scn]');
  if (t) { buzz(); $('#scnMenu').hidden = true; scnSet(t.dataset.scn); clearTimeout(idleT); document.body.classList.add('immersive'); document.body.classList.remove('clk-ui'); }
  else if (e.target.id === 'scnMenu') scnMenuClose();
});
// noktalara dokunarak da geçilir
$('#scnDots').addEventListener('click', e => { const i = [...$('#scnDots').children].indexOf(e.target); if (i >= 0) { e.stopPropagation(); scnSet(SCN_LIST[i]); } });
// ekranın kenarından içeri kaydırma menüyü açar (sahne değiştirmez)
const scnEdge = (x, y) => { const w = document.documentElement.clientWidth, h = document.documentElement.clientHeight; return w > h ? x < 48 : (y > h - 56 || x < 28); };
scnDots();
if (pin) scnLoadVideos();
$('#scnPick em').textContent = 'Seç';
let scnTouch = null;
const scnEl = $('#v-sahne');
const scnUi = e => !!e.target.closest('.scn-ui, .scn-dots');
let scnTouchAt = 0;
scnEl.addEventListener('touchstart', e => { scnTouchAt = Date.now(); if (scnUi(e)) { scnTouch = null; return; } const p = e.touches[0]; scnTouch = { x: p.clientX, y: p.clientY, t: Date.now(), edge: scnEdge(p.clientX, p.clientY) }; }, { passive: true });
scnEl.addEventListener('touchend', e => {
  if (!scnTouch) return; const p = e.changedTouches[0], dx = p.clientX - scnTouch.x, dy = p.clientY - scnTouch.y, edge = scnTouch.edge; scnTouch = null;
  if (edge && (dx > 25 || dy < -25)) { e.preventDefault(); poke(); return; }
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) { e.preventDefault(); scnGo(dx < 0 ? 1 : -1); return; }
  if (Math.abs(dx) < 10 && Math.abs(dy) < 10) { e.preventDefault(); scnTap(); }
});
// fareyle sürükleyerek de değişir (PC'de denemek için)
let scnMouse = null;
scnEl.addEventListener('mousedown', e => { if (scnUi(e) || Date.now() - scnTouchAt < 900) { scnMouse = null; return; } scnMouse = { x: e.clientX, edge: scnEdge(e.clientX, e.clientY) }; });
scnEl.addEventListener('mouseup', e => { if (scnMouse === null) return; const dx = e.clientX - scnMouse.x, edge = scnMouse.edge; scnMouse = null; if (edge && dx > 25) poke(); else if (Math.abs(dx) > 50) scnGo(dx < 0 ? 1 : -1); else scnTap(); });
scnEl.addEventListener('touchmove', e => { if (scnTouch) e.preventDefault(); }, { passive: false });
function scnTap() {
  if (!APP && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  if (document.body.classList.contains('clk-ui')) { clearTimeout(idleT); document.body.classList.add('immersive'); document.body.classList.remove('clk-ui'); } else { poke(); scnShow(true); }
}
function pxaStart(on) { if (on === PXA.run) return; PXA.run = on; if (on) { PXA.modeAt = performance.now(); requestAnimationFrame(pxaFrame); } }

window.addEventListener('resize', () => { if (current === 'muzik') { pxLast = {}; updateMusicUI(); } });
// Müzik ekranına dokununca menü ve butonlar görünür, 5 sn sonra kaybolur; tarayıcıda tam ekrana geçer
$('#v-muzik').addEventListener('click', e => {
  if (e.target.closest('.px-ctrl')) { poke(); return; }
  if (!APP && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  if (document.body.classList.contains('clk-ui')) { clearTimeout(idleT); document.body.classList.add('immersive'); document.body.classList.remove('clk-ui'); } else poke();
});
function updateProgress() {
  const len = media.len || 0;
  let pos = media.pos || 0;
  if (media.status === 'Playing') pos += (Date.now() - mediaAt) / 1000;
  pos = Math.min(pos, len);
  $('#npCard').classList.toggle('no-time', !len);
  $('#npBar').style.width = len ? (pos / len * 100) + '%' : '0%';
  $('#npPos').textContent = len ? fmtT(pos) : ''; $('#npLen').textContent = len ? fmtT(len) : '';
}
setInterval(() => { if (!document.hidden && pin && (current === 'muzik' || current === 'sahne' || current === 'pcvideo' || (current === 'saat' && clockCfg.music))) pollMedia(); }, 3000);
$('#clkMusic').addEventListener('click', e => { e.stopPropagation(); tool('media', { command: 'play_pause' }, true).then(() => setTimeout(pollMedia, 400)); });
$('#sideMusic').addEventListener('click', e => e.stopPropagation());

applyClock();
// her saniyenin başına hizalı tik: setInterval kayıp saniye atlamasın
(function saatTik() { tickClock(); setTimeout(saatTik, 1000 - (simdi().getMilliseconds()) + 15); })(); tickClock(true);
requestAnimationFrame(drawAnalog);

// ================= KUMANDA =================
// Uygulama kısayolları: PC'de kurulu popüler uygulamalar (sunucu bulur) + işe yarar sistem kısayolları + kullanıcının ekledikleri
const SYS_DEF = [
  ['youtube', 'YouTube', () => tool('pc_shortcut', { name: 'youtube' })],
  ['yt_music', 'YT Music', () => tool('pc_shortcut', { name: 'yt_music' })],
  ['explorer', 'Dosya Gezgini'], ['downloads', 'İndirilenler'], ['this_pc', 'Bu Bilgisayar'],
  ['screenshot', 'Ekran Görüntüsü'], ['snip', 'Ekran Alıntısı'], ['task_manager', 'Görev Yöneticisi'],
  ['show_desktop', 'Masaüstü'], ['task_view', 'Pencereler'], ['calculator', 'Hesap Makinesi'],
  ['settings', 'Ayarlar'], ['monitor_off', 'Ekranı Kapat']
].map(([id, label, run]) => ({ id, key: id, label, run: run || (() => tool('pc_shortcut', { name: id })) }));
const MUZIK_TILE = { id: 'muzik', key: 'muzik', label: 'Rastgele Müzik', wide: true, run: () => kpopOpen('popMuzik') };
let appList = store.get('uygCache', []);
let appsAt = 0;
async function loadApps() {
  if (Date.now() - appsAt < 120000) return; appsAt = Date.now();
  try {
    const yeni = (await api('uygulamalar')).list || [];
    if (JSON.stringify(yeni) === JSON.stringify(appList)) return; // değişmediyse ızgarayı yeniden çizme
    appList = yeni; store.set('uygCache', appList); if (!editing) buildGrid();
  } catch { appsAt = 0; }
}
// Kumanda tam ekran: menü gizlenir, köşedeki küçük düğmeyle geri gelir
function kFull(on) {
  store.set('kfull', on);
  document.body.classList.toggle('k-full', on && current === 'kisayol');
  document.body.classList.toggle('immersive', on && current === 'kisayol');
  if (!APP) { if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); if (!on && document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); }
  toast(on ? 'Tam ekran · menü için sol üstteki düğmeye dokun' : 'Menü geri geldi');
}
$('#pkFull').addEventListener('click', () => { buzz(); kFull(!store.get('kfull', false)); });
$('#pkMenu').addEventListener('click', () => { buzz(); kFull(false); });
// Kumanda başlığındaki küçük saat
function pkSaat() {
  const e = $('#pkSaat'); if (!e) return; const d = new Date();
  e.querySelector('b').textContent = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  e.querySelector('small').textContent = d.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'short' });
}
pkSaat(); setInterval(() => { if (current === 'kisayol' && !document.hidden) pkSaat(); }, 5000);
let customList = [], editing = false;
const kGrid = Object.assign({ order: [], hidden: null }, store.get('kgrid', {}));
if (!Array.isArray(kGrid.hidden) || !store.get('pk1', false)) { kGrid.hidden = ['task_view', 'this_pc']; kGrid.order = []; store.set('pk1', true); store.set('kgrid', kGrid); }
const ICON_CHOICES = ['yildiz', 'oyun', 'sohbet', 'dalga', 'muzik', 'video', 'tarayici', 'klasor', 'gezgin', 'not', 'pc', 'kamera', 'hesap', 'ayar', 'kure', 'whatsapp', 'indir', 'gorev', 'saat', 'kilit', 'mikrofon', 'nota', 'tasi', 'ses'];
function allTiles() {
  const apps = appList.map(x => ({ id: 'a:' + x.key, key: x.key, label: x.ad, run: () => tool('uygulama_ac', { key: x.key }) }));
  const custom = customList.map((c, i) => ({ id: 'c:' + c.ad, key: 'ozel', label: c.ad, custom: c.ad, run: () => tool('custom', { index: i }) }));
  const map = new Map([MUZIK_TILE, ...apps, ...SYS_DEF, ...custom].map(t => [t.id, t]));
  const out = [];
  for (const id of kGrid.order) if (map.has(id)) { out.push(map.get(id)); map.delete(id); }
  return out.concat([...map.values()]);
}
function saveGrid() { store.set('kgrid', kGrid); }
function buildGrid() {
  const g = $('#grid'); g.innerHTML = ''; g.classList.toggle('editing', editing);
  for (const t of allTiles()) {
    const hid = kGrid.hidden.includes(t.id);
    if (hid && !editing) continue;
    const b = document.createElement('button'); b.dataset.id = t.id; b.className = 'pk-app pk-press' + (t.wide ? ' pk-wide' : '') + (hid ? ' hid' : '');
    if (!t.wide && window.markaRenk) { const c = markaRenk(t.key), n = parseInt(c.slice(1), 16); b.style.setProperty('--tc', `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`); }
    b.innerHTML = `<span class="pk-ic">${marka(t.key, t.label)}</span>` + (t.wide ? '<span class="pk-wt"><span class="q-l"></span><small class="pk-sub">tür seç, PC\'de hemen çalsın</small></span>' : '<span class="q-l"></span>') +
      (editing ? `<i class="q-badge">${ikon(hid ? 'gozKapali' : 'goz')}</i>` + (t.custom ? `<i class="q-del" title="Sil">${ikon('cop')}</i>` : '') : '');
    b.querySelector('.q-l').textContent = t.label;
    b.addEventListener('click', e => {
      if (dragged) return;
      if (!editing) { buzz(); pkPop(b); t.run(); return; }
      if (e.target.closest('.q-del')) { delCustom(t.custom); return; }
      const i = kGrid.hidden.indexOf(t.id); if (i >= 0) kGrid.hidden.splice(i, 1); else kGrid.hidden.push(t.id);
      saveGrid(); buildGrid();
    });
    g.appendChild(b);
  }
  // ana ekran widget'ı için ilk 4 kısayol (sıralamayı Kumanda'daki Düzenle belirler)
  if (!editing) try {
    const w = allTiles().filter(t => !kGrid.hidden.includes(t.id) && t.id !== 'muzik').slice(0, 4).map(t => t.custom ? { ad: t.label, tool: 'custom', args: { index: customList.findIndex(c => c.ad === t.custom) } } : t.id.startsWith('a:') ? { ad: t.label, tool: 'uygulama_ac', args: { key: t.key } } : { ad: t.label, tool: 'pc_shortcut', args: { name: t.id } });
    store.set('wkisayol', w);
  } catch {}
  if (editing) {
    const add = document.createElement('button'); add.className = 'q-add';
    add.className = 'pk-app pk-press q-add';
    add.innerHTML = `<span class="pk-ic pk-ic-add">${ikon('arti')}</span><span class="q-l">Kısayol ekle</span>`;
    add.addEventListener('click', openAdd); g.appendChild(add);
  }
  if (typeof pkYenidenSigdir === 'function') { iz('grid'); pkYenidenSigdir(); }
}
// Tablette uygulamaları kaydırmadan tek ekrana sığdır: sütun sayısını ve kutu boyunu boş alana göre seç
// Görünüm: "Büyük" = büyük kutular, kaydırılır · "Sığdır" = hepsi tek ekrana sığar (kutu boyu boş alana göre)
const kMod = () => store.get('kmod', 'sigdir');
function pkModCiz() { $$('#pkMod button').forEach(b => b.classList.toggle('on', b.dataset.m === kMod())); }
$$('#pkMod button').forEach(b => b.addEventListener('click', () => { buzz(); store.set('kmod', b.dataset.m); pkModCiz(); pkFit(); toast(b.dataset.m === 'sigdir' ? 'Kısayollar ekrana sığdırıldı' : 'Büyük kutular · aşağı kaydırabilirsin'); }));
pkModCiz();
function pkHesap(g, m, n) {
  const gap = 12, W = g.clientWidth, mr = m.getBoundingClientRect();
  const H = mr.bottom - (g.getBoundingClientRect().top + m.scrollTop) - 20;
  let en = null;
  for (let c = 4; c <= 14; c++) {
    const w = (W - gap * (c - 1)) / c, r = Math.ceil(n / c), h = Math.min((H - gap * (r - 1)) / r, w * 1.1, 150);
    if (!en || h > en.h) en = { c, h };
  }
  return en;
}
const pkIz = []; let pkIzGonder = 0;
function iz(t) { pkIz.push((performance.now() / 1000).toFixed(1) + ' ' + t); if (pkIz.length > 60) pkIz.shift(); pkIzGonder = 1; }
let pkSonAnahtar = '';
let pkEkranSon = '';
function pkEkranBildir(en) { // sığdırmayı farklı tabletlere göre iyileştirmek için: yalnızca ekran ölçüsü PC'ye yazılır
  const k = { w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1, yon: innerWidth > innerHeight ? 'yatay' : 'dikey', sigdi: !!en && en.h >= 44, kutu: en ? Math.round(en.h) : 0, tarayici: (navigator.userAgent.match(/Chrome\/[\d.]+/) || [''])[0], ar: CSS.supports('aspect-ratio', '1/1'), tam: document.body.classList.contains('k-full') };
  const a = JSON.stringify(k); if (a === pkEkranSon || !pin) return; pkEkranSon = a; api('ekran', k).catch(() => {});
}
function pkFit() {
  const g = $('#grid'), m = $('#v-kisayol .pk-main'), v = $('#v-kisayol'); if (!g || !m) return;
  // aynı ekran ölçüsü ve aynı içerik için yeniden hesaplama yok: kutular kendi kendine oynamasın
  const anahtar = [current, editing, kMod(), document.body.classList.contains('k-full'), Math.round(m.clientWidth), g.children.length, $('#oyunlar').children.length, innerWidth, innerHeight].join('|'); // alan yüksekliği bilerek yok: sığdırmanın kendi değişikliği yeniden hesaplatmasın
  if (anahtar === pkSonAnahtar) return;
  pkSonAnahtar = anahtar; iz('fit ' + anahtar);
  g.classList.remove('pk-fit', 'pk-kucuk', 'pk-mn', 'pk-mn2'); v.classList.remove('pk-sikis', 'pk-sikis2');
  if (current === 'kisayol' && !editing) pkEkranBildir(null);
  if (current !== 'kisayol' || editing || kMod() !== 'sigdir' || !matchMedia('(orientation:landscape) and (min-width:700px)').matches) return;
  const n = [...g.children].reduce((t, b) => t + (b.classList.contains('pk-wide') ? 2 : 1), 0); if (!n) return;
  let en = pkHesap(g, m, n);
  if (en.h < 88) { v.classList.add('pk-sikis'); en = pkHesap(g, m, n); } // oyun kartlarını küçült, yer aç
  if (en.h < 64) { v.classList.add('pk-sikis2'); en = pkHesap(g, m, n); } // daha da sık: başlıklar küçük, oyunlar ince şerit
  pkEkranBildir(en);
  if (en.h < 44) { v.classList.remove('pk-sikis', 'pk-sikis2'); return; } // okunmayacak kadar küçükse kaydırma kalsın
  g.style.setProperty('--pk-cols', en.c); g.style.setProperty('--pk-h', Math.floor(en.h) + 'px');
  g.classList.add('pk-fit'); g.classList.toggle('pk-kucuk', en.h < 112); g.classList.toggle('pk-mn', en.h < 70); g.classList.toggle('pk-mn2', en.h < 56);
  if (m.scrollHeight > m.clientHeight + 2) m.scrollTop = 0;
  iz('sonuc ' + en.c + 'x' + Math.floor(en.h) + ' ' + v.className.replace('view light pk on', '').trim());
}
let pkFitT; const pkFitSonra = () => { cancelAnimationFrame(pkFitT); pkFitT = requestAnimationFrame(pkFit); };
const pkYenidenSigdir = () => { pkSonAnahtar = ''; pkFitSonra(); };
if (window.ResizeObserver) { const ro = new ResizeObserver(pkFitSonra); ro.observe($('#v-kisayol .pk-main')); }
window.addEventListener('resize', () => { iz('resize ' + innerWidth + 'x' + innerHeight); pkFitSonra(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(pkYenidenSigdir);
let pkKonumSon = null; // tablette bir kutu yer değiştirirse hangisi olduğunu kaydet
setInterval(() => {
  if (current !== 'kisayol' || document.hidden) { pkKonumSon = null; return; }
  const el = [...document.querySelectorAll('#grid > *, #v-kisayol .pk-card, #v-kisayol .pk-tile, #oyunlar > *, #v-kisayol .pk-main, #v-kisayol .pk-side')];
  const k = el.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(','); });
  k.push('kaydir ' + $('#v-kisayol .pk-main').scrollTop + ',' + $('#v-kisayol .pk-side').scrollTop + ',' + $('#oyunlar').scrollLeft);
  if (pkKonumSon && pkKonumSon.length === k.length) {
    const fark = k.map((x, i) => x !== pkKonumSon[i] ? i : -1).filter(i => i >= 0);
    if (fark.length) iz('kayma ' + fark.length + ' oge: ' + fark.slice(0, 4).map(i => (el[i] ? (el[i].className || el[i].id).toString().split(' ')[0] : 'kaydir') + ' ' + pkKonumSon[i] + '>' + k[i]).join(' | '));
  }
  pkKonumSon = k;
}, 700);
setInterval(() => { // iz kaydını PC'ye yaz (yalnızca ekran/yerleşim olayları)
  if (!pkIzGonder || !pin) return; pkIzGonder = 0;
  api('ekran', { w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1, yon: innerWidth > innerHeight ? 'yatay' : 'dikey', sigdi: $('#grid').classList.contains('pk-fit'), kutu: parseInt($('#grid').style.getPropertyValue('--pk-h')) || 0, tarayici: (navigator.userAgent.match(/Chrome\/[\d.]+/) || [''])[0], ar: true, tam: document.body.classList.contains('k-full'), iz: pkIz.slice(-60) }).catch(() => {});
}, 5000);

// Düzenleme modunda sürükleyerek sıralama
let drag = null, dragged = false;
$('#grid').addEventListener('pointerdown', e => {
  if (!editing) return; const b = e.target.closest('button[data-id]'); if (!b) return;
  drag = { b, x: e.clientX, y: e.clientY, on: false }; dragged = false;
});
window.addEventListener('pointermove', e => {
  if (!drag) return;
  if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) { drag.on = true; dragged = true; drag.b.classList.add('drag'); }
  if (!drag.on) return;
  e.preventDefault();
  const over = document.elementFromPoint(e.clientX, e.clientY)?.closest('#grid button[data-id]');
  if (over && over !== drag.b) {
    const list = [...$('#grid').children], a = list.indexOf(drag.b), o = list.indexOf(over);
    over.parentNode.insertBefore(drag.b, a < o ? over.nextSibling : over);
  }
}, { passive: false });
window.addEventListener('pointerup', () => {
  if (!drag) return;
  if (drag.on) { drag.b.classList.remove('drag'); kGrid.order = [...$('#grid').children].map(x => x.dataset.id).filter(Boolean); saveGrid(); }
  drag = null; setTimeout(() => { dragged = false; }, 50);
});
$('#editBtn').addEventListener('click', () => {
  editing = !editing; buildGrid();
  $('#editBtn').classList.toggle('on', editing); $('#editBtn em').textContent = editing ? 'Bitti' : 'Düzenle'; $('#editHint').hidden = !editing;
});
// Kısayol ekle / sil (PC'de ayarlar.json içine kaydedilir)
let addIcon = 'yildiz';
function openAdd() {
  $('#addIcons').innerHTML = ICON_CHOICES.map(n => `<button type="button" data-v="${n}" class="${n === addIcon ? 'on' : ''}">${ikon(n)}</button>`).join('');
  $('#addErr').textContent = ''; openSheet('#addSheet'); setTimeout(() => $('#addName').focus(), 60);
}
$('#addIcons').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; addIcon = b.dataset.v; $$('#addIcons button').forEach(x => x.classList.toggle('on', x === b)); });
$('#addForm').addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const d = await api('kisayol', { islem: 'ekle', ad: $('#addName').value, ac: $('#addTarget').value, ikon: addIcon });
    customList = d.custom; $('#addName').value = $('#addTarget').value = ''; $('#addSheet').hidden = true; buildGrid(); toast('Kısayol eklendi');
  } catch (er) { $('#addErr').textContent = er.message; }
});
async function delCustom(ad) {
  if (!confirm(`"${ad}" kısayolu silinsin mi?`)) return;
  try { const d = await api('kisayol', { islem: 'sil', ad }); customList = d.custom; buildGrid(); toast('Kısayol silindi'); } catch (er) { toast(er.message, true); }
}
buildGrid();

// ---- Oyunlar şeridi: PC'deki oyunlar kendi kapaklarıyla, soldan sağa ----
const kapakUrl = new Map();
let oyunList = store.get('oyunCache', []), oyunYuklendi = 0;
function oyunKart(o) {
  const b = document.createElement('button'); b.className = 'pk-game pk-press'; b.dataset.oyun = o.id; b.setAttribute('aria-label', o.ad + ' oyna'); b.title = o.ad;
  const harf = o.ad.split(/\s+/).filter(w => /^[\p{L}\d]/u.test(w)).slice(0, 3).map(w => w[0]).join('').toUpperCase();
  b.innerHTML = `<span class="pk-cover"><span class="pk-mono">${harf}</span></span><span class="pk-shine"></span><span class="pk-gname"><b></b><small></small></span><span class="pk-play">${ikon('oynat')}</span>`;
  b.querySelector('b').textContent = o.ad; b.querySelector('small').textContent = o.kaynak === 'PC' ? 'Oyna' : o.kaynak;
  b.addEventListener('click', () => { buzz(); pkPop(b); oyunBaslat(o, b); });
  kapakYukle(o, b);
  return b;
}
async function kapakYukle(o, b) {
  let u = kapakUrl.get(o.id);
  if (u === undefined) {
    kapakUrl.set(o.id, null);
    try { const r = await fetch('/api/oyun/kapak?id=' + o.id, { headers: { 'x-pin': pin } }); u = r.ok ? URL.createObjectURL(await r.blob()) : null; } catch { u = null; }
    kapakUrl.set(o.id, u);
  }
  if (u) { const c = b.querySelector('.pk-cover'); c.style.backgroundImage = `url("${u}")`; c.classList.add('has'); b.classList.add('kapakli'); }
}
function oyunKaydirIpucu() { // sağda/solda gizli oyun varsa kenarda yumuşak geçiş göster
  const box = $('#oyunlar'), w = box.parentElement; if (!w) return;
  w.classList.toggle('pk-gsag', box.scrollLeft + box.clientWidth < box.scrollWidth - 4);
  w.classList.toggle('pk-gsol', box.scrollLeft > 4);
}
$('#oyunlar').addEventListener('scroll', oyunKaydirIpucu, { passive: true });
window.addEventListener('resize', () => requestAnimationFrame(oyunKaydirIpucu));
function oyunCiz() {
  if (typeof pkYenidenSigdir === 'function') { iz('oyun'); setTimeout(pkYenidenSigdir, 0); }
  const box = $('#oyunlar'); box.innerHTML = '';
  $('#oyunSay').textContent = oyunList.length ? oyunList.length + ' oyun bulundu' : 'oyun bulunamadı';
  if (!oyunList.length) { box.innerHTML = '<div class="pk-empty">PC\'de oyun bulunamadı. Steam, Epic, EA, Ubisoft ve Xbox oyunları kendiliğinden burada görünür.</div>'; return; }
  oyunList.forEach((o, i) => { const k = oyunKart(o); k.style.setProperty('--i', i); box.appendChild(k); });
  requestAnimationFrame(oyunKaydirIpucu);
}
async function loadOyunlar(yenile) {
  if (!pin) return;
  if (!yenile && Date.now() - oyunYuklendi < 60000) return;
  if (oyunList.length && !$('#oyunlar .pk-game[data-oyun]')) oyunCiz();
  try {
    const d = await api('oyunlar' + (yenile ? '?yenile=1' : ''));
    oyunYuklendi = Date.now();
    const yeni = JSON.stringify(d.list) !== JSON.stringify(oyunList);
    oyunList = d.list || []; store.set('oyunCache', oyunList);
    if (yeni || yenile || !$('#oyunlar .pk-game[data-oyun]')) oyunCiz();
    if (yenile) toast(oyunList.length + ' oyun bulundu');
  } catch (e) { if (!oyunList.length) $('#oyunSay').textContent = 'aranamadı'; }
}
$('#oyunYenile').addEventListener('click', e => { const b = e.currentTarget; b.classList.add('spin'); loadOyunlar(true).finally(() => setTimeout(() => b.classList.remove('spin'), 400)); });
let launchT;
function oyunBaslat(o, kart) {
  const L = $('#pkLaunch'), img = $('#pkLaunchImg'), u = kapakUrl.get(o.id);
  img.style.backgroundImage = u ? `url("${u}")` : ''; img.classList.toggle('has', !!u);
  img.textContent = u ? '' : kart.querySelector('.pk-mono').textContent;
  $('#pkLaunchAd').textContent = o.ad;
  L.hidden = false; L.classList.remove('out'); void L.offsetWidth; L.classList.add('in');
  clearTimeout(launchT); launchT = setTimeout(() => { L.classList.add('out'); setTimeout(() => { L.hidden = true; L.classList.remove('in', 'out'); }, 380); }, 2200);
  tool('oyun_ac', { id: o.id });
}
$('#pkLaunch').addEventListener('click', () => { clearTimeout(launchT); $('#pkLaunch').hidden = true; });

// ---- Premium dokunuş (tüm uygulama): basınca yaylanır, parmağın değdiği yerden ışık halkası yayılır ----
function pkPop(el) { el.classList.remove('pk-pop'); void el.offsetWidth; el.classList.add('pk-pop'); }
const FX_SEL = 'button, .pk-press, [role=button], label.opt, .scn-tile';
const FX_DISLA = '.pad, #v-sahne canvas, .px-bars, .kpop, input, textarea, select';
function fxHalka(el, x, y) {
  const cs = getComputedStyle(el);
  if (cs.position === 'static') el.style.position = 'relative';
  let w = el.querySelector(':scope > .fx-w');
  if (!w) { w = document.createElement('span'); w.className = 'fx-w'; el.appendChild(w); }
  const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
  const rp = document.createElement('i'); rp.className = 'fx-rip';
  rp.style.cssText = `width:${d}px;height:${d}px;left:${x - r.left - d / 2}px;top:${y - r.top - d / 2}px`;
  w.appendChild(rp); setTimeout(() => rp.remove(), 650);
}
let fxEl = null;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest(FX_SEL); if (!el || el.disabled || (el.closest(FX_DISLA) && !el.closest('.kpop-box button'))) return;
  if (isLite()) return;
  fxHalka(el, e.clientX, e.clientY);
  if (el.classList.contains('pk-press')) return; // Kumanda kartlarının kendi yaylanması var
  if (el.closest('#grid.editing')) return;
  fxEl = el; el.classList.remove('fx-pop'); el.classList.add('fx-down');
}, { passive: true });
function fxBirak() {
  const el = fxEl; if (!el) return; fxEl = null;
  el.classList.remove('fx-down');
  if (getComputedStyle(el).animationName === 'none') { void el.offsetWidth; el.classList.add('fx-pop'); setTimeout(() => el.classList.remove('fx-pop'), 560); }
}
document.addEventListener('pointerup', fxBirak, { passive: true });
document.addEventListener('pointercancel', fxBirak, { passive: true });
document.addEventListener('click', e => { const el = e.target.closest('.pk-press:not(.pk-app):not(.pk-game)'); if (el) pkPop(el); }, true);

// Kumanda görünüm ayarları
const kOpt = Object.assign({ theme: 'dark', tile: 'm', labels: 'on', vibe: true, start: 'last', delay: 30 }, store.get('kopt', {}));
// OLED: Kumanda bir kez koyu (tam siyah) temaya geçer; istenirse üstteki ◐ düğmesiyle açık temaya dönülür
if (!store.get('oled', false)) { kOpt.theme = 'dark'; store.set('oled', true); store.set('kopt', kOpt); }
const darkMq = matchMedia('(prefers-color-scheme: dark)');
// Hafif mod: eski tabletlerde bulanıklık, hareketli ışıklar ve ağır animasyonlar kapanır, küre daha az kare çizer
let perf = store.get('perf', 'auto');
const isLite = () => perf === 'lite' || (perf === 'auto' && !!window.RAHA_ESKI_CIHAZ);
function applyPerf() {
  const lite = isLite();
  document.documentElement.classList.toggle('lite', lite);
  $$('#optPerf button').forEach(b => b.classList.toggle('on', b.dataset.v === perf));
  $('#perfInfo').textContent = 'Şu an: ' + (lite ? 'Hafif mod (animasyonlar azaltıldı, eski cihazlarda hızlı)' : 'Tam mod (tüm efektler açık)') +
    (perf === 'auto' ? (window.RAHA_ESKI_CIHAZ ? ' · bu cihaz eski olarak algılandı' : ' · bu cihaz güçlü olarak algılandı') : '');
}
$$('#optPerf button').forEach(b => b.addEventListener('click', () => { perf = b.dataset.v; store.set('perf', perf); applyPerf(); }));
applyPerf();
function applyKOpt() {
  const dark = kOpt.theme === 'dark' || (kOpt.theme === 'auto' && (darkMq.matches || isNight()));
  document.body.classList.toggle('k-dark', dark);
  $('#v-kisayol').dataset.tile = kOpt.tile; $('#v-kisayol').classList.toggle('no-labels', kOpt.labels === 'off');
  for (const [sel, v] of [['#optTheme', kOpt.theme], ['#optTile', kOpt.tile], ['#optLabels', kOpt.labels]]) $$(sel + ' button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  $$('#powerDelay button').forEach(b => b.classList.toggle('on', Number(b.dataset.d) === kOpt.delay));
  $('#optVibe').checked = kOpt.vibe; $('#optStart').value = kOpt.start;
  store.set('kopt', kOpt);
}
for (const [sel, key] of [['#optTheme', 'theme'], ['#optTile', 'tile'], ['#optLabels', 'labels']]) $$(sel + ' button').forEach(b => b.addEventListener('click', () => { kOpt[key] = b.dataset.v; applyKOpt(); }));
$('#optVibe').addEventListener('change', e => { kOpt.vibe = e.target.checked; applyKOpt(); });
$('#optStart').addEventListener('change', e => { kOpt.start = e.target.value; applyKOpt(); });
$('#themeBtn').addEventListener('click', () => { kOpt.theme = document.body.classList.contains('k-dark') ? 'light' : 'dark'; applyKOpt(); });
darkMq.addEventListener?.('change', applyKOpt);
$$('#powerDelay button').forEach(b => b.addEventListener('click', () => { kOpt.delay = Number(b.dataset.d); applyKOpt(); }));
const buzz = () => { if (kOpt.vibe) try { navigator.vibrate?.(12); } catch {} };
const delayText = d => d === 0 ? 'hemen' : d < 60 ? `${d} saniye sonra` : d < 3600 ? `${d / 60} dakika sonra` : `${d / 3600} saat sonra`;
applyKOpt();

document.addEventListener('click', e => {
  const b = e.target.closest('[data-tool],[data-sc],[data-power]'); if (!b) return;
  if (b.dataset.power) {
    const act = b.dataset.power, word = act === 'restart' ? 'yeniden başlasın' : 'kapansın';
    if (!confirm(`Bilgisayar ${delayText(kOpt.delay)} ${word} mı?`)) return;
    buzz(); return tool('power', { action: act, delay_seconds: kOpt.delay });
  }
  if (b.dataset.confirm && !confirm(b.dataset.confirm)) return;
  buzz();
  if (b.dataset.sc) return tool('pc_shortcut', { name: b.dataset.sc });
  const p = tool(b.dataset.tool, JSON.parse(b.dataset.args || '{}'));
  if (b.dataset.tool === 'media') p.then(() => setTimeout(pollMedia, 500));
});

function setSlider(el, v) { el.value = v; el.style.setProperty('--p', v + '%'); }
function sliderSender(el, onValue, send) {
  let timer = null, pending = null, sliding = false;
  el.addEventListener('input', () => {
    sliding = true; setSlider(el, el.value); onValue(Number(el.value)); pending = Number(el.value);
    if (!timer) timer = setTimeout(async function go() { const v = pending; pending = null; await send(v); timer = pending !== null ? setTimeout(go, 120) : null; }, 120);
  });
  el.addEventListener('change', () => { sliding = false; });
  return () => sliding;
}
const volSliding = sliderSender($('#vol'), v => { $('#volVal').textContent = v + '%'; }, v => tool('set_volume', { level: v }, true));
const brSliding = sliderSender($('#br'), v => { $('#brVal').textContent = v + '%'; }, v => tool('set_brightness', { level: v }, true));

// Uygulama sesleri (oyun, Chrome, Spotify, Discord… ayrı ayrı)
let mixSliding = false;
async function loadMixer() {
  if (mixSliding) return;
  let apps;
  try { apps = (await api('apps')).apps || []; } catch { return; }
  const box = $('#mixer');
  $('#mixSum').textContent = apps.length ? apps.length + ' uygulama · ' + apps.slice(0, 3).map(a => a.Name).join(', ') + (apps.length > 3 ? '…' : '') : 'Şu an ses çıkaran uygulama yok';
  if (!apps.length) { box.innerHTML = '<p class="muted">Şu an ses çıkaran uygulama yok.</p>'; box.dataset.ids = ''; return; }
  const ids = apps.map(a => a.Id).join(',');
  if (box.dataset.ids !== ids) {
    box.dataset.ids = ids; box.innerHTML = '';
    for (const a of apps) {
      const row = document.createElement('div'); row.className = 'mx'; row.dataset.id = a.Id;
      row.innerHTML = `<button class="mx-m" aria-label="Sessiz">${ikon('ses')}</button><span class="mx-n"><b></b><small></small></span><input type="range" min="0" max="100">`;
      row.querySelector('b').textContent = a.Name;
      const inp = row.querySelector('input');
      const isSliding = sliderSender(inp, v => { row.querySelector('small').textContent = v + '%'; mixSliding = true; }, async v => { await api('app-volume', { id: a.Id, level: v }).catch(e => toast(e.message, true)); });
      inp.addEventListener('change', () => { mixSliding = false; });
      row.querySelector('.mx-m').addEventListener('click', async () => {
        buzz(); const m = !row.classList.contains('muted');
        await api('app-volume', { id: a.Id, mute: m }).catch(e => toast(e.message, true)); loadMixer();
      });
      row._sl = isSliding; box.appendChild(row);
    }
  }
  for (const a of apps) {
    const row = box.querySelector(`.mx[data-id="${CSS.escape(a.Id)}"]`); if (!row || row._sl()) continue;
    setSlider(row.querySelector('input'), a.Vol); row.querySelector('small').textContent = a.Mute ? 'sessiz' : a.Vol + '%';
    row.classList.toggle('muted', a.Mute); row.querySelector('.mx-m').innerHTML = ikon(a.Mute ? 'sessiz' : 'ses');
  }
}
$('#mixRefresh').addEventListener('click', () => { $('#mixer').dataset.ids = ''; loadMixer(); });
// Kumanda: az kullanılanlar küçük pencerede açılır, ekran kaydırmadan tek sayfaya sığar
function kpopOpen(id) { $$('.kpop').forEach(p => { p.hidden = p.id !== id; }); if (id === 'popMix') { $('#mixer').dataset.ids = ''; loadMixer(); } }
function kpopClose() { $$('.kpop').forEach(p => { p.hidden = true; }); }
document.addEventListener('click', e => {
  const o = e.target.closest('[data-pop]'); if (o) { buzz(); kpopOpen(o.dataset.pop); return; }
  if (e.target.closest('[data-popclose]') || e.target.classList.contains('kpop')) { kpopClose(); return; }
  // müzik türü ya da güç komutu seçilince pencere kapanır (gecikme seçimi hariç)
  if (e.target.closest('#popMuzik [data-tool], #popGuc .quick button')) setTimeout(kpopClose, 150);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') kpopClose(); });
setInterval(() => { if (!document.hidden && current === 'kisayol' && pin) loadMixer(); }, 12000); // pencere kapalıyken de özet güncel kalır

async function refreshState(throwIt) {
  try {
    const s = await api('state');
    $('#pcName').textContent = s.host + ' · bağlı'; $('#pcName').className = 'badge ok';
    if (!volSliding() && s.vol >= 0) { setSlider($('#vol'), s.vol); $('#volVal').textContent = s.mute ? 'Sessiz' : s.vol + '%'; }
    $('#muteBtn').classList.toggle('on', !!s.mute);
    if (s.bright >= 0) { if (!brSliding()) setSlider($('#br'), s.bright); $('#brVal').textContent = s.bright + '%'; $('#br').disabled = false; }
    else { $('#br').disabled = true; $('#brVal').textContent = 'desteklenmiyor'; }
    micDraw(s.mic || 'none');
    $('#micBtnPc').hidden = !s.mic || s.mic === 'none';
    $('#micBtnPc').classList.toggle('off', s.mic === 'off');
    $('#micState').textContent = s.mic === 'off' ? 'kapalı — karşı taraf seni duymaz' : 'açık';
    const micIc = $('#micBtnPc .p-ic');
    if (micIc) { micIc.className = 'p-ic ' + (s.mic === 'off' ? 't-red' : 't-green'); micIc.innerHTML = ikon(s.mic === 'off' ? 'mikrofonKapali' : 'mikrofon'); }
    const cl = JSON.stringify(s.custom || []);
    if (cl !== JSON.stringify(customList)) { customList = s.custom || []; buildGrid(); }
    $('#cHost').querySelector('b').textContent = s.host; $('#cHost .led').classList.add('ok');
    $('#cVol').hidden = false; $('#cVol').textContent = 'SES ' + (s.mute ? 'KAPALI' : s.vol + '%');
    $('#cBat').hidden = !(s.battery >= 0); $('#cBat').textContent = 'PİL ' + s.battery + '%';
    setRing('#rVol', s.mute ? 0 : s.vol); setRing('#rBat', s.battery); setRing('#rBr', s.bright);
  } catch (e) {
    $('#pcName').textContent = 'PC\'ye ulaşılamıyor'; $('#pcName').className = 'badge bad';
    $('#cHost').querySelector('b').textContent = 'Bağlantı yok'; $('#cHost .led').classList.remove('ok');
    if (throwIt) throw e;
  }
}
setInterval(() => { if (!document.hidden && (current === 'kisayol' || current === 'saat')) refreshState(); }, 8000);

// ================= TOUCHPAD =================
let sens = store.get('sens', 2.5);
$('#sens').value = sens;
$('#sens').addEventListener('input', e => { sens = Number(e.target.value); store.set('sens', sens); });
let acc = { x: 0, y: 0, sc: 0 }, inFlight = false;
async function pump() {
  if (inFlight) return; inFlight = true;
  while (acc.x || acc.y || acc.sc) {
    const body = {};
    if (Math.abs(acc.x) >= 1 || Math.abs(acc.y) >= 1) body.move = [Math.trunc(acc.x), Math.trunc(acc.y)];
    if (Math.abs(acc.sc) >= 1) body.scroll = Math.round(acc.sc);
    acc = { x: acc.x - (body.move ? body.move[0] : 0), y: acc.y - (body.move ? body.move[1] : 0), sc: 0 };
    if (!body.move && !body.scroll) { acc = { x: 0, y: 0, sc: 0 }; break; }
    try { await api('mouse', body); } catch { acc = { x: 0, y: 0, sc: 0 }; }
  }
  inFlight = false;
}
const padEl = $('#pad');
let tStart = null;
padEl.addEventListener('touchstart', e => {
  e.preventDefault(); padEl.classList.add('touch');
  const pts = [...e.touches].map(t => [t.clientX, t.clientY]);
  if (!tStart || e.touches.length > tStart.max) tStart = { time: tStart?.time || Date.now(), max: e.touches.length, moved: 0 };
  tStart.last = pts;
}, { passive: false });
padEl.addEventListener('touchmove', e => {
  e.preventDefault(); if (!tStart) return;
  const pts = [...e.touches].map(t => [t.clientX, t.clientY]);
  if (pts.length !== tStart.last.length) { tStart.last = pts; return; }
  const dx = pts.reduce((s, p, i) => s + p[0] - tStart.last[i][0], 0) / pts.length;
  const dy = pts.reduce((s, p, i) => s + p[1] - tStart.last[i][1], 0) / pts.length;
  tStart.moved += Math.abs(dx) + Math.abs(dy); tStart.last = pts;
  if (pts.length === 1) { const f = sens * (1 + Math.min(Math.hypot(dx, dy) / 12, 1.5)); acc.x += dx * f; acc.y += dy * f; }
  else acc.sc += -dy * 6;
  pump();
}, { passive: false });
padEl.addEventListener('touchend', e => {
  e.preventDefault();
  if (e.touches.length === 0 && tStart) {
    padEl.classList.remove('touch');
    if (tStart.moved < 8 && Date.now() - tStart.time < 280) api('mouse', { click: tStart.max >= 2 ? 'right' : 'left' }).catch(() => {});
    tStart = null;
  }
}, { passive: false });
let mDown = null;
padEl.addEventListener('mousedown', e => { mDown = [e.clientX, e.clientY, 0, Date.now()]; });
window.addEventListener('mousemove', e => { if (!mDown) return; const dx = e.clientX - mDown[0], dy = e.clientY - mDown[1]; mDown[0] = e.clientX; mDown[1] = e.clientY; mDown[2] += Math.abs(dx) + Math.abs(dy); acc.x += dx * sens; acc.y += dy * sens; pump(); });
window.addEventListener('mouseup', () => { if (mDown && mDown[2] < 5 && Date.now() - mDown[3] < 280) api('mouse', { click: 'left' }).catch(() => {}); mDown = null; });
$$('[data-click]').forEach(b => b.addEventListener('click', () => api('mouse', { click: b.dataset.click }).catch(e => toast(e.message, true))));
$$('[data-key]').forEach(b => b.addEventListener('click', () => tool('press_key', { key: b.dataset.key }, true)));
$('#typeForm').addEventListener('submit', e => { e.preventDefault(); const v = $('#typeText').value; if (!v) return; tool('type_text', { text: v }, true); $('#typeText').value = ''; });

let actx = null;
function audioCtx() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); return actx; }

// ================= Ayarlar =================
$('#openSettings').addEventListener('click', () => { $('#settingsModal').hidden = false; });
(function temaSecimi() {
  const box = $('#optTema'); if (!box) return;
  for (const [k, [ad, t]] of Object.entries(TEMALAR)) {
    const b = document.createElement('button'); b.className = 'tema-b'; b.dataset.v = k; b.style.setProperty('--tb', `linear-gradient(135deg,${t.join(',')})`);
    b.innerHTML = '<i></i><small></small>'; b.querySelector('small').textContent = ad;
    b.addEventListener('click', () => {
      store.set('tema', k); temaUygula(k); $$('#optTema button').forEach(x => x.classList.toggle('on', x === b));
      buildGrid(); applyClock(); toast('Renk teması: ' + ad);
    });
    box.appendChild(b);
  }
  $$('#optTema button').forEach(x => x.classList.toggle('on', x.dataset.v === store.get('tema', 'altin')));
})();
$('#closeSettings').addEventListener('click', () => { $('#settingsModal').hidden = true; });
$('#changePin').addEventListener('click', () => { $('#settingsModal').hidden = true; askPin(); });
$('#optKeepOn').checked = store.get('keepOn', true);
$('#optKeepOn').addEventListener('change', e => { store.set('keepOn', e.target.checked); wake(IMM.has(current)); });
// Hakkında: uygulama sürümü + bağlı PC adı (ayarlar açılınca güncellenir)
$('#openSettings').addEventListener('click', async () => {
  let v = ''; try { v = APP?.appVersion?.() || ''; } catch {}
  $('#surumBilgi').textContent = 'Ön sürüm' + (v ? ' · uygulama v' + v : '');
  const el = $('#pcAd');
  try { const r = await fetch('/ping', { cache: 'no-store' }); const d = await r.json(); el.textContent = d.host || location.hostname; el.classList.remove('yok'); }
  catch { el.textContent = 'Bağlantı yok'; el.classList.add('yok'); }
});
if (APP) { const b = document.createElement('button'); b.className = 'btn-line'; b.textContent = 'Farklı bir PC\'ye bağlan'; b.onclick = () => { try { APP.changeServer(); } catch {} }; $('#closeSettings').before(b); }

// ================= Hızlı kısayollar (uygulama ikonuna basılı tutunca) =================
window.rahaKisayol = async k => {
  if (k === 'raha') { show('saat'); return; } // RAHA asistanı kaldırıldı
  if (!['play_pause', 'next', 'previous'].includes(k) || !pin) return;
  const d = await tool('media', { command: k });
  if (d && APP?.back) setTimeout(() => { try { APP.back(); } catch {} }, 900);
};

// ================= AYARLAR: oyun modu, ısı alarmı, bildirimler =================
const xOpt = Object.assign({ autoGame: false, heat: 85, notif: true, notifText: true }, store.get('xopt', {}));
// oyun ekranına kendiliğinden geçiş artık varsayılan kapalı: eski kurulumlarda da bir kez kapatılır (Ayarlar'dan açılabilir)
if (!store.get('oyunGecisV2', false)) { xOpt.autoGame = false; store.set('oyunGecisV2', true); }
function applyXOpt() {
  $('#optAutoGame').checked = xOpt.autoGame; $('#optHeat').value = String(xOpt.heat);
  $('#optNotif').checked = xOpt.notif; $('#optNotifText').checked = xOpt.notifText; $('#optNotifText').disabled = !xOpt.notif;
  store.set('xopt', xOpt);
}
$('#optAutoGame').addEventListener('change', e => { xOpt.autoGame = e.target.checked; applyXOpt(); });
$('#optHeat').addEventListener('change', e => { xOpt.heat = Number(e.target.value); applyXOpt(); heatShow(false); });
$('#optNotif').addEventListener('change', e => { xOpt.notif = e.target.checked; NTF.last = -1; applyXOpt(); });
$('#optNotifText').addEventListener('change', e => { xOpt.notifText = e.target.checked; applyXOpt(); });
applyXOpt();

// Tablette kısa piksel-oyun tarzı bip (kare dalga)
function beep(pattern, vol = .22) {
  try {
    const c = audioCtx(); let at = c.currentTime + .03;
    for (const [f, d] of pattern) {
      if (f) { const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.001, at + d); o.connect(g).connect(c.destination); o.start(at); o.stop(at + d + .02); }
      at += d;
    }
  } catch {}
}
const BEEP_ALARM = [[988, .14], [0, .06], [988, .14], [0, .06], [988, .14], [0, .2], [1319, .4]];
const BEEP_HOT = [[660, .25], [0, .1], [440, .25], [0, .1], [660, .25], [0, .1], [440, .35]];
// Dokunulduğunda ses izni açılsın (tarayıcılar ilk dokunuştan önce ses çaldırmaz)
document.addEventListener('pointerdown', () => { try { audioCtx(); } catch {} }, { once: true });

// ================= OYUN MODU =================
// Ayarlar'da açıksa: PC'de bir oyun kare çizmeye başlayınca (PresentMon) tablet bu ekrana geçer, oyun kapanınca geri döner.
const GM = { hist: [], auto: false, prev: 'saat', seenN: 0, missN: 0, dismissed: '', lastApp: '', last: null, big: '', hover: null, hoverT: 0 };
function gmFeed(p) {
  const g = p.gpu || {}, now = Date.now();
  GM.last = p;
  GM.hist.push({ t: now, fps: p.fps ? p.fps.deger : null, temp: g.sicaklik ?? null, cpu: p.cpu ?? null, gpu: g.kullanim ?? null });
  while (GM.hist.length && now - GM.hist[0].t > 300000) GM.hist.shift();
  heatCheck(g.sicaklik);
  gzFeed(p);
  const app = p.fps && p.fps.uygulama;
  if (app) { GM.missN = 0; GM.lastApp = app; GM.seenN = app === GM.dismissed ? 0 : GM.seenN + 1; }
  else {
    GM.seenN = 0;
    if (++GM.missN >= 8) { GM.dismissed = ''; if (GM.auto && current === 'oyun') { GM.auto = false; show(GM.prev); toast('Oyun kapandı'); } }
  }
  if (xOpt.autoGame && GM.seenN >= 5 && p.fps && p.fps.oyun && current !== 'oyun' && !GM.auto && $('#pinModal').hidden) {
    GM.prev = current; GM.auto = true; show('oyun'); toast(app + ' · oyun modu');
  }
  if (current === 'oyun') gmDraw();
}
// ================= OYUN ÖZETİ: oyun kapanınca süre, FPS ve ısı özeti =================
const GZ = { s: null, son: store.get('oyunOzet', null) };
function gzFeed(p) {
  const f = p.fps, g = p.gpu || {}, now = Date.now();
  if (f && f.oyun && f.uygulama) {
    if (GZ.s && GZ.s.app !== f.uygulama) gzBitir();
    if (!GZ.s) GZ.s = { app: f.uygulama, bas: now, son: now, fps: [], tmax: null, cs: 0, cn: 0, gs: 0, gn: 0 };
    const s = GZ.s; s.son = now;
    if (f.deger > 0 && s.fps.length < 20000) s.fps.push(f.deger);
    if (g.sicaklik != null) s.tmax = Math.max(s.tmax == null ? 0 : s.tmax, g.sicaklik);
    if (p.cpu != null) { s.cs += p.cpu; s.cn++; }
    if (g.kullanim != null) { s.gs += g.kullanim; s.gn++; }
  } else if (GZ.s && now - GZ.s.son > 15000) gzBitir();
}
function gzBitir() {
  const s = GZ.s; GZ.s = null;
  if (!s || s.son - s.bas < 60000 || s.fps.length < 10) return; // 1 dakikadan kısa oturumlar özetlenmez
  const sirali = s.fps.slice().sort((a, b) => a - b), ort = s.fps.reduce((a, b) => a + b, 0) / s.fps.length;
  const o = { app: s.app, bas: s.bas, sure: s.son - s.bas, fps: Math.round(ort), low: Math.round(sirali[Math.floor(sirali.length * 0.01)]),
    tmax: s.tmax == null ? null : Math.round(s.tmax), cpu: s.cn ? Math.round(s.cs / s.cn) : null, gpu: s.gn ? Math.round(s.gs / s.gn) : null };
  GZ.son = o; store.set('oyunOzet', o); $('#gmOzetBtn').hidden = false;
  gzGoster(o);
}
function sureYaz(ms) { const dk = Math.round(ms / 60000), sa = Math.floor(dk / 60); return sa ? sa + ' sa ' + (dk % 60) + ' dk' : dk + ' dk'; }
function gzGoster(o) {
  if (!o) return;
  const lim = xOpt.heat || 85, d = new Date(o.bas);
  $('#gzApp').textContent = o.app;
  $('#gzTarih').textContent = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }) + ' · ' + d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  $('#gzSure').textContent = sureYaz(o.sure);
  $('#gzFps').textContent = o.fps; $('#gzLow').textContent = o.low;
  $('#gzTemp').textContent = o.tmax == null ? '--' : o.tmax + '°'; $('#gzTemp').parentElement.classList.toggle('hot', o.tmax >= lim);
  $('#gzGpu').textContent = o.gpu == null ? '--' : o.gpu + '%'; $('#gzCpu').textContent = o.cpu == null ? '--' : o.cpu + '%';
  $('#gzNot').textContent = o.tmax >= lim ? 'Sıcak!' : o.fps >= 120 ? 'Akıcı' : o.fps >= 60 ? 'İyi' : o.fps >= 30 ? 'Oynanır' : 'Zorlandı';
  kpopOpen('popOzet'); wake(true);
}
$('#gmOzetBtn').hidden = !GZ.son;
$('#gmOzetBtn').addEventListener('click', e => { e.stopPropagation(); buzz(); gzGoster(GZ.son); });

function gmLeave() { if (GM.auto) { GM.auto = false; GM.dismissed = GM.lastApp; } }
$('#gmFpsIzin').addEventListener('click', async e => {
  e.stopPropagation(); const b = e.currentTarget; if (b.disabled) return;
  b.disabled = true; b.textContent = 'Bilgisayarda onay bekleniyor…';
  try { const d = await api('fps-izin', {}); toast(d.mesaj, !d.ok); if (d.ok) b.hidden = true; }
  catch (er) { if (er.message !== 'PIN gerekli') toast(er.message, true); }
  finally { b.disabled = false; b.textContent = 'FPS ölçümü için izin ver'; }
});
$('#gmExit').addEventListener('click', e => { e.stopPropagation(); const back = GM.auto ? GM.prev : 'saat'; gmLeave(); GM.dismissed = GM.lastApp; show(back); });
function gmTile(id, val, sub, hot) { const el = $(id); el.querySelector('b').textContent = val; el.querySelector('em').textContent = sub || ''; el.classList.toggle('hot', !!hot); }
function gmDraw() {
  const p = GM.last, v = $('#v-oyun');
  if (!p) return;
  const g = p.gpu || {}, f = p.fps;
  v.dataset.st = f ? 'oyun' : 'bos';
  $('#gmApp').textContent = f ? f.uygulama : 'Oyun bekleniyor';
  const big = f ? String(Math.round(f.deger)) : '--';
  if (big !== GM.big) { GM.big = big; $('#gmFpsBig').textContent = big; }
  const fps = GM.hist.map(h => h.fps).filter(x => x != null);
  $('#gmFpsStat').textContent = fps.length ? `ortalama ${Math.round(fps.reduce((a, b) => a + b, 0) / fps.length)} · en düşük ${Math.min(...fps)} · son 5 dk`
    : p.fpsIzin === 'yok' ? 'FPS ölçümü için bilgisayarda bir kerelik izin gerekli'
    : p.fpsIzin === 'oturum' ? 'İzin verildi: bilgisayarda oturumu kapatıp açınca görünecek'
    : 'Oyun açınca burada görünür';
  $('#gmFpsIzin').hidden = p.fpsIzin !== 'yok';
  const temps = GM.hist.map(h => h.temp).filter(x => x != null), lim = xOpt.heat || 85;
  gmTile('#gtGpuT', g.sicaklik == null ? '--' : Math.round(g.sicaklik) + '°', temps.length ? 'en yüksek ' + Math.round(Math.max(...temps)) + '°' : '', g.sicaklik >= lim);
  gmTile('#gtGpu', g.kullanim == null ? '--' : g.kullanim + '%', g.ad ? g.ad.replace(/NVIDIA GeForce |Laptop GPU/g, '').trim() : '', false);
  gmTile('#gtCpu', p.cpu == null ? '--' : p.cpu + '%', '', p.cpu > 90);
  gmTile('#gtRam', p.ram + '%', p.ramGB + ' / ' + p.ramToplam + ' GB', p.ram > 90);
  gmTile('#gtVram', g.vram == null ? '--' : (g.vram / 1024).toFixed(1), g.vramToplam ? '/ ' + (g.vramToplam / 1024).toFixed(0) + ' GB' : '', g.vram && g.vramToplam && g.vram / g.vramToplam > .92);
  gmTile('#gtPow', g.guc == null ? '--' : Math.round(g.guc) + ' W', '', false);
  gmCharts();
}
function gmCharts() {
  gmChart($('#gcFps'), [{ k: 'fps', c: '#338ced', n: 'FPS', u: '' }], { auto: true });
  gmChart($('#gcTemp'), [{ k: 'temp', c: '#338ced', n: 'Isı', u: '°' }], { min: 30, max: 100, limit: xOpt.heat || 0 });
  gmChart($('#gcUse'), [{ k: 'cpu', c: '#338ced', n: 'CPU', u: '%' }, { k: 'gpu', c: '#e76624', n: 'GPU', u: '%' }], { min: 0, max: 100 });
}
// Çizgi grafik: tek eksen, 2px çizgi, sönük ızgara, sağda son değer; dokununca o anın değerleri
function gmChart(c, series, o) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight;
  if (!w || !h) return;
  if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
  const L = 30, R = 54, T = 8, B = 16, pw = w - L - R, ph = h - T - B, now = Date.now(), t0 = now - 300000;
  let min = o.min || 0, max = o.max || 100;
  if (o.auto) { const vals = GM.hist.map(e => e[series[0].k]).filter(v => v != null); const top = vals.length ? Math.max(...vals) : 60; max = top <= 60 ? 60 : top <= 120 ? 120 : top <= 165 ? 165 : top <= 240 ? 240 : Math.ceil(top / 100) * 100; min = 0; }
  const X = t => L + (t - t0) / 300000 * pw, Y = v => T + ph - (Math.max(min, Math.min(max, v)) - min) / (max - min) * ph;
  x.font = '10px system-ui, sans-serif'; x.textBaseline = 'middle';
  for (let i = 0; i <= 2; i++) { const v = min + (max - min) * i / 2, yy = Math.round(Y(v)) + .5; x.strokeStyle = i ? '#303030' : '#474747'; x.lineWidth = 1; x.beginPath(); x.moveTo(L, yy); x.lineTo(L + pw, yy); x.stroke(); x.fillStyle = '#9c9c9c'; x.textAlign = 'right'; x.fillText(Math.round(v), L - 6, yy); }
  x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = '#9c9c9c'; x.fillText('5 dk önce', L, h - 3); x.textAlign = 'right'; x.fillText('şimdi', L + pw, h - 3);
  if (o.limit && o.limit > min && o.limit < max) { const yy = Math.round(Y(o.limit)) + .5; x.setLineDash([4, 4]); x.strokeStyle = '#dc3c3d'; x.beginPath(); x.moveTo(L, yy); x.lineTo(L + pw, yy); x.stroke(); x.setLineDash([]); x.fillStyle = '#efefef'; x.textAlign = 'left'; x.textBaseline = 'bottom'; x.fillText('alarm ' + o.limit + '°', L + 4, yy - 2); x.textBaseline = 'alphabetic'; }
  const ends = [];
  for (const s of series) {
    x.strokeStyle = s.c; x.lineWidth = 2; x.lineJoin = 'round'; x.lineCap = 'round'; x.beginPath(); let pen = false, lastE = null;
    for (const e of GM.hist) { const v = e[s.k]; if (v == null) { pen = false; continue; } const px2 = X(e.t), py = Y(v); if (pen) x.lineTo(px2, py); else x.moveTo(px2, py); pen = true; lastE = e; }
    x.stroke();
    if (lastE && now - lastE.t < 8000) { const ex = X(lastE.t), ey = Y(lastE[s.k]); x.fillStyle = s.c; x.beginPath(); x.arc(ex, ey, 4, 0, 7); x.fill(); x.strokeStyle = '#191919'; x.lineWidth = 2; x.stroke(); ends.push({ y: ey, s, v: lastE[s.k] }); }
  }
  // sağdaki etiketler çakışmasın
  ends.sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
  x.textAlign = 'left'; x.textBaseline = 'middle'; x.font = '600 11px system-ui, sans-serif';
  for (const e of ends) { x.fillStyle = '#efefef'; x.fillText((series.length > 1 ? e.s.n + ' ' : '') + Math.round(e.v) + e.s.u, L + pw + 8, Math.max(T + 4, Math.min(T + ph, e.y))); }
  // dokunulan an: dikey çizgi ve değerler
  if (GM.hover != null && Date.now() - GM.hoverT < 4000 && GM.hist.length) {
    const tt = t0 + GM.hover * 300000; let best = GM.hist[0]; for (const e of GM.hist) if (Math.abs(e.t - tt) < Math.abs(best.t - tt)) best = e;
    const hx = Math.round(X(best.t)) + .5; x.strokeStyle = '#9c9c9c'; x.lineWidth = 1; x.beginPath(); x.moveTo(hx, T); x.lineTo(hx, T + ph); x.stroke();
    const txt = series.map(s => (series.length > 1 ? s.n + ' ' : '') + (best[s.k] == null ? '--' : Math.round(best[s.k]) + s.u)).join('  ') + '  · ' + Math.round((now - best.t) / 1000) + ' sn önce';
    x.font = '11px system-ui, sans-serif'; const tw = x.measureText(txt).width + 12, bx = Math.max(L, Math.min(L + pw - tw, hx - tw / 2));
    x.fillStyle = 'rgba(11,11,11,.92)'; x.strokeStyle = 'rgba(255,255,255,.1)'; x.beginPath(); x.rect(bx, T, tw, 18); x.fill(); x.stroke();
    x.fillStyle = '#efefef'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText(txt, bx + 6, T + 9);
  }
}
$$('.gm-ch canvas').forEach(c => {
  const at = e => { const r = c.getBoundingClientRect(), p = (e.touches ? e.touches[0] : e).clientX; GM.hover = Math.max(0, Math.min(1, (p - r.left - 30) / (r.width - 84))); GM.hoverT = Date.now(); gmCharts(); };
  c.addEventListener('pointerdown', at); c.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'mouse') at(e); });
  c.addEventListener('pointerleave', () => { GM.hover = null; gmCharts(); });
});
window.addEventListener('resize', () => { if (current === 'oyun') { GM.big = ''; gmDraw(); } });

// ================= ISI ALARMI =================
const HEAT = { on: false, snooze: 0, beepAt: 0 };
function heatShow(on) { if (HEAT.on === on) return; HEAT.on = on; $('#heat').hidden = !on; }
function heatCheck(temp) {
  const lim = xOpt.heat;
  if (!lim || temp == null) return heatShow(false);
  if (temp >= lim && Date.now() > HEAT.snooze) {
    $('#heatT').textContent = 'GPU ' + Math.round(temp) + '°C';
    heatShow(true);
    if (Date.now() - HEAT.beepAt > 20000) { HEAT.beepAt = Date.now(); beep(BEEP_HOT, .25); try { navigator.vibrate?.([300, 150, 300]); } catch {} }
  } else if (temp < lim - 4) heatShow(false);
}
$('#heat').addEventListener('click', () => { HEAT.snooze = Date.now() + 5 * 60000; heatShow(false); toast('Isı alarmı 5 dakika susturuldu'); });

// ================= POMODORO VE ZAMANLAYICI =================
const TM = Object.assign({ mode: 'pomodoro', phase: 'odak', round: 1, run: false, end: 0, left: 1500, total: 1500, set: 5, pomo: [25, 5, 15] }, store.get('timer', {}));
const PH = { odak: ['ODAKLAN', '#EEB92B'], kisa: ['KISA MOLA', '#34f5a8'], uzun: ['UZUN MOLA', '#38d9ff'], sayac: ['ZAMANLAYICI', '#ff9f43'] };
let tmShown = '';
const tmLeft = () => TM.run ? Math.max(0, (TM.end - Date.now()) / 1000) : TM.left;
const tmSave = () => store.set('timer', TM);
function tmSetPhase(ph) { TM.phase = ph; TM.total = TM.left = ph === 'sayac' ? (TM.setS || TM.set * 60) : (ph === 'odak' ? TM.pomo[0] : ph === 'kisa' ? TM.pomo[1] : TM.pomo[2]) * 60; }
function tmStart() { if (TM.left <= 0) tmSetPhase(TM.phase); TM.run = true; TM.end = Date.now() + TM.left * 1000; tmSave(); tmDraw(true); }
function tmPause() { TM.left = tmLeft(); TM.run = false; tmSave(); tmDraw(true); }
function tmReset() { TM.run = false; if (TM.mode === 'pomodoro') { TM.round = 1; tmSetPhase('odak'); } else tmSetPhase('sayac'); tmSave(); tmDraw(true); }
function tmNext(autoStart) {
  if (TM.mode !== 'pomodoro') { TM.run = false; tmSetPhase('sayac'); tmSave(); return tmDraw(true); }
  if (TM.phase === 'odak') tmSetPhase(TM.round % 4 === 0 ? 'uzun' : 'kisa');
  else { TM.round = TM.phase === 'uzun' ? 1 : TM.round + 1; tmSetPhase('odak'); }
  if (autoStart) tmStart(); else { TM.run = false; tmSave(); tmDraw(true); }
}
function tmDone() {
  const ph = TM.phase, msg = TM.mode !== 'pomodoro' ? 'SÜRE DOLDU' : ph === 'odak' ? 'MOLA ZAMANI' : 'ODAK ZAMANI';
  TM.run = false; TM.left = 0;
  tdoneShow(msg, TM.mode === 'pomodoro' ? 'Sıradaki aşama başladı · dokunarak kapat' : 'Dokunarak kapat');
  api('ses', { ad: 'alarm' }).catch(() => {}); // PC'de de çalar
  if (TM.mode === 'pomodoro') tmNext(true); else { tmSetPhase('sayac'); tmSave(); tmDraw(true); }
}
let tdoneT = null, tdoneBeeps = 0;
function tdoneShow(msg, sub) {
  $('#tdone').hidden = false; $('#tdoneSub').textContent = sub;
  $('#tdoneTxt').textContent = msg;
  wake(true); tdoneBeeps = 0; clearInterval(tdoneT);
  const ring = () => { beep(BEEP_ALARM); try { navigator.vibrate?.([200, 100, 200]); } catch {} if (++tdoneBeeps >= 4) clearInterval(tdoneT); };
  ring(); tdoneT = setInterval(ring, 2200);
  setTimeout(tdoneHide, 30000);
}
function tdoneHide() { clearInterval(tdoneT); $('#tdone').hidden = true; wake(IMM.has(current)); }
$('#tdone').addEventListener('click', tdoneHide);
const fmtTm = s => { s = Math.ceil(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return (h ? h + ':' + pad2(m) : pad2(m)) + ':' + pad2(ss); };
function tmPresets() {
  const list = TM.mode === 'pomodoro' ? [[25, 5, 15], [50, 10, 20], [15, 3, 10]] : [1, 3, 5, 10, 15, 20, 30, 45, 60, 90];
  $('#tmPresets').innerHTML = list.map(v => Array.isArray(v) ? `<button data-pomo="${v.join(',')}" class="${v.join() === TM.pomo.join() ? 'on' : ''}">${v[0]} · ${v[1]} dk</button>` : `<button data-min="${v}" class="${!TM.setS && v === TM.set ? 'on' : ''}">${v} dk</button>`).join('');
}
function tmDraw(force) {
  const v = $('#v-zaman'), left = tmLeft(), [name, col] = PH[TM.phase] || PH.sayac, txt = fmtTm(left);
  v.dataset.st = TM.run ? 'run' : 'dur'; v.dataset.draw = curFont().draw || 'text'; v.dataset.ph = TM.phase;
  v.classList.toggle('clk-grad', $('#v-saat').classList.contains('clk-grad')); v.classList.toggle('clk-grad-anim', $('#v-saat').classList.contains('clk-grad-anim'));
  $$('#tmMode button').forEach(b => b.classList.toggle('on', b.dataset.v === TM.mode));
  $('#tmPhase').textContent = TM.mode === 'pomodoro' ? `${name} · ${TM.round}/4` : name;
  if (force || txt !== tmShown) { tmShown = txt; const f = curFont(); if (f.draw) $('#tmBig').innerHTML = [...txt].map(ch => glyphFor(f, ch)).join(''); else $('#tmBig').textContent = txt; }
  $('#tmBar').style.width = (TM.total ? Math.min(100, (1 - left / TM.total) * 100) : 0).toFixed(2) + '%';
  $('#tmGo').innerHTML = TM.run ? '<svg class="ik" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>' : ikon('oynat');
  $('#tmSkip').hidden = TM.mode !== 'pomodoro';
  if (force) { tmPresets(); odakSenk(); odakYaz(); }
}
$('#tmGo').addEventListener('click', () => { buzz(); try { audioCtx(); } catch {} TM.run ? tmPause() : tmStart(); });
$('#tmReset').addEventListener('click', () => { buzz(); tmReset(); });
$('#tmSkip').addEventListener('click', () => { buzz(); tmNext(TM.run); });
$$('#tmMode button').forEach(b => b.addEventListener('click', () => { if (TM.mode === b.dataset.v) return; TM.mode = b.dataset.v; TM.run = false; TM.round = 1; tmSetPhase(TM.mode === 'pomodoro' ? 'odak' : 'sayac'); tmSave(); tmDraw(true); }));
$('#tmPresets').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; buzz();
  if (b.dataset.pomo) { TM.pomo = b.dataset.pomo.split(',').map(Number); if (!TM.run) tmSetPhase(TM.phase); }
  else { TM.set = Number(b.dataset.min); TM.setS = 0; TM.run = false; tmSetPhase('sayac'); }
  tmSave(); tmDraw(true);
});
// ================= ODAK MODU: Pomodoro odak süresinde dikkat dağıtan uygulamalar susar, bildirimler bekler =================
const ODAK_APP = /discord|whatsapp|telegram|slack|teams|signal|messenger|instagram/i;
const ODAK = Object.assign({ on: false, susuk: false, susan: [] }, store.get('odak', {}));
let odakT = null;
async function odakSustur() { // susması gerekenleri susturur; sonradan ses çıkarmaya başlayanlar da yakalanır
  let apps; try { apps = (await api('apps')).apps || []; } catch { return; }
  for (const a of apps) if (ODAK_APP.test(a.Name) && !a.Mute && !ODAK.susan.includes(a.Id)) { try { await api('app-volume', { id: a.Id, mute: true }); ODAK.susan.push(a.Id); } catch {} }
  store.set('odak', ODAK); odakYaz();
}
async function odakAc() { for (const id of ODAK.susan) await api('app-volume', { id, mute: false }).catch(() => {}); ODAK.susan = []; store.set('odak', ODAK); odakYaz(); }
function odakSenk() {
  if (ODAK.on && TM.mode !== 'pomodoro') { ODAK.on = false; store.set('odak', ODAK); }
  const ister = ODAK.on && TM.mode === 'pomodoro' && TM.phase === 'odak';
  if (ister === ODAK.susuk) return;
  ODAK.susuk = ister; store.set('odak', ODAK); clearInterval(odakT);
  if (ister) { if (pin) odakSustur(); odakT = setInterval(() => { if (pin && ODAK.susuk) odakSustur(); }, 30000); }
  else { if (pin) odakAc(); if (NTF.q.length) { toast('Odak sırasında ' + NTF.q.length + ' bildirim geldi'); setTimeout(ntfNext, 1500); } }
}
function odakYaz() {
  const b = $('#tmOdak'); b.classList.toggle('on', ODAK.on);
  $('#tmOdakB').textContent = ODAK.on ? (ODAK.susuk ? 'Odak modu açık' : 'Odak modu · mola') : 'Odak modu';
  $('#tmOdakS').textContent = !ODAK.on ? 'Discord, WhatsApp susar · bildirimler bekler'
    : ODAK.susuk ? (ODAK.susan.length ? ODAK.susan.length + ' uygulama sessizde' : 'Dikkat dağıtanlar susturuldu') + (NTF.q.length ? ' · ' + NTF.q.length + ' bildirim bekliyor' : '') + ' · kapatmak için dokun'
    : 'Molada sesler açık · kapatmak için dokun';
}
$('#tmOdak').addEventListener('click', () => {
  buzz(); try { audioCtx(); } catch {}
  ODAK.on = !ODAK.on; store.set('odak', ODAK);
  if (ODAK.on) {
    if (TM.mode !== 'pomodoro') TM.mode = 'pomodoro';
    TM.round = 1; tmSetPhase('odak'); tmStart();
    toast('Odak modu açık · dikkat dağıtanlar susturuldu');
  } else toast('Odak modu kapandı');
  tmDraw(true);
});
// ---- Süreyi elle ayarla: saat / dakika / saniye (Pomodoro'da odak / kısa / uzun mola) ----
let tmTaslak = [];
function tmPickCiz() {
  const pomo = TM.mode === 'pomodoro';
  const alan = pomo ? [['ODAK', 'dk', 1, 180], ['KISA MOLA', 'dk', 1, 60], ['UZUN MOLA', 'dk', 1, 90]] : [['SAAT', 'sa', 0, 23], ['DAKİKA', 'dk', 0, 59], ['SANİYE', 'sn', 0, 59]];
  $('#tmSetTitle').textContent = pomo ? 'Pomodoro sürelerini ayarla' : 'Süreyi ayarla';
  $('#tmPick').innerHTML = alan.map(([ad, bir], i) => `<div class="tm-col" data-i="${i}"><small>${ad}</small><button class="tm-ar pk-press" data-d="1" aria-label="Artır">${ikon('yukari')}</button><b>${pad2(tmTaslak[i])}</b><em>${bir}</em><button class="tm-ar pk-press" data-d="-1" aria-label="Azalt">${ikon('asagi')}</button></div>`).join('');
  $('#tmPick').dataset.min = alan.map(a => a[2]).join(','); $('#tmPick').dataset.max = alan.map(a => a[3]).join(',');
  $('#tmQuick').innerHTML = pomo ? '' : ['+10 sn', '+1 dk', '+5 dk', '+15 dk', 'Sıfırla'].map(t => `<button class="pk-press" data-q="${t}">${t}</button>`).join('');
}
function tmPickAc() {
  if (TM.mode === 'pomodoro') tmTaslak = [...TM.pomo];
  else { const t = TM.setS || TM.set * 60; tmTaslak = [Math.floor(t / 3600), Math.floor(t % 3600 / 60), t % 60]; }
  tmPickCiz(); kpopOpen('popTm');
}
$('#tmSetBtn').addEventListener('click', () => { buzz(); tmPickAc(); });
$('#tmBig').addEventListener('click', e => { if (!TM.run) { e.stopPropagation(); buzz(); tmPickAc(); } });
let tmTekrar = null;
function tmAdim(btn) {
  const col = btn.closest('.tm-col'), i = +col.dataset.i, d = +btn.dataset.d;
  const mn = $('#tmPick').dataset.min.split(',').map(Number)[i], mx = $('#tmPick').dataset.max.split(',').map(Number)[i];
  let v = tmTaslak[i] + d; if (v > mx) v = mn; if (v < mn) v = mx; tmTaslak[i] = v; col.querySelector('b').textContent = pad2(v);
}
$('#tmPick').addEventListener('pointerdown', e => {
  const b = e.target.closest('.tm-ar'); if (!b) return; buzz(); tmAdim(b);
  clearInterval(tmTekrar); const t0 = setTimeout(() => { tmTekrar = setInterval(() => tmAdim(b), 80); }, 400);
  const bitir = () => { clearTimeout(t0); clearInterval(tmTekrar); window.removeEventListener('pointerup', bitir); window.removeEventListener('pointercancel', bitir); };
  window.addEventListener('pointerup', bitir); window.addEventListener('pointercancel', bitir);
});
$('#tmQuick').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; buzz();
  let t = tmTaslak[0] * 3600 + tmTaslak[1] * 60 + tmTaslak[2];
  t = b.dataset.q === 'Sıfırla' ? 0 : Math.min(t + ({ '+10 sn': 10, '+1 dk': 60, '+5 dk': 300, '+15 dk': 900 })[b.dataset.q], 23 * 3600 + 59 * 60 + 59);
  tmTaslak = [Math.floor(t / 3600), Math.floor(t % 3600 / 60), t % 60]; tmPickCiz();
});
$('#tmOk').addEventListener('click', () => {
  buzz();
  if (TM.mode === 'pomodoro') { TM.pomo = [...tmTaslak]; TM.run = false; tmSetPhase(TM.phase); }
  else {
    const t = tmTaslak[0] * 3600 + tmTaslak[1] * 60 + tmTaslak[2];
    if (!t) { toast('Süre 0 olamaz', true); return; }
    TM.setS = t; TM.run = false; tmSetPhase('sayac');
  }
  tmSave(); tmDraw(true); kpopClose(); toast('Süre ayarlandı: ' + fmtTm(TM.total));
});

setInterval(() => { if (TM.run && Date.now() >= TM.end) tmDone(); if (current === 'zaman' && !document.hidden) tmDraw(); }, 250);
window.addEventListener('resize', () => { if (current === 'zaman') tmDraw(true); });
for (const id of ['#v-oyun', '#v-zaman']) $(id).addEventListener('click', e => {
  if (e.target.closest('.kpop')) return;
  if (e.target.closest('button,canvas,.seg')) { poke(); return; }
  if (!APP && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  if (document.body.classList.contains('clk-ui')) { clearTimeout(idleT); document.body.classList.add('immersive'); document.body.classList.remove('clk-ui'); } else poke();
});

// ================= BİLDİRİMLER (WhatsApp, Discord) =================
const DISCORD_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M19.3 5.3A16.6 16.6 0 0 0 15.2 4l-.5 1a15.3 15.3 0 0 0-5.4 0L8.8 4a16.6 16.6 0 0 0-4.1 1.3C2.1 9.2 1.4 13 1.7 16.7a16.7 16.7 0 0 0 5 2.6l1.1-1.7a10.8 10.8 0 0 1-1.7-.8l.4-.3a11.9 11.9 0 0 0 11 0l.4.3-1.7.8 1.1 1.7a16.6 16.6 0 0 0 5-2.6c.4-4.3-.7-8-3-11.4zM8.7 14.4c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2z"/></svg>';
const NTF = { last: -1, q: [], busy: false, showing: false, hideT: null };
async function pollNtf() {
  if (NTF.busy || !xOpt.notif || !pin || document.hidden) return;
  NTF.busy = true;
  try {
    const d = await api('bildirim?since=' + NTF.last);
    if (d.izinYok) { $('#notifInfo').textContent = 'Windows bildirimleri okumaya izin vermiyor. PC\'de Ayarlar > Gizlilik ve güvenlik > Bildirimler bölümünde "Uygulamaların bildirimlere erişmesine izin ver"i aç.'; return; }
    $('#notifInfo').textContent = 'Bildirimler PC\'den okunuyor. Mesajlar yalnızca bu tablette görünür, hiçbir yere kaydedilmez.';
    if (NTF.last >= 0) (d.list || []).forEach(n => NTF.q.push(n));
    NTF.last = d.last; ntfNext();
  } catch {} finally { NTF.busy = false; }
}
setInterval(pollNtf, 4000);
function ntfNext() {
  if (NTF.showing || !NTF.q.length) return;
  if (ODAK.susuk) { odakYaz(); return; } // odak süresinde bildirimler bekler, molada gösterilir
  const n = NTF.q.shift(), el = $('#ntf'), app = /discord/i.test(n.app) ? 'discord' : 'whatsapp';
  NTF.showing = true; el.dataset.app = app;
  $('#ntfIc').innerHTML = app === 'discord' ? DISCORD_SVG : ikon('whatsapp');
  $('#ntfApp').textContent = (n.title || n.app) + (n.title && n.title !== n.app ? '' : '');
  $('#ntfMsg').textContent = xOpt.notifText ? (n.text || 'Yeni mesaj') : n.app + ' · yeni mesaj';
  el.hidden = false; el.classList.remove('on', 'roll'); void el.offsetWidth; el.classList.add('on');
  // uzun mesaj şeritte kayarak okunur
  const msg = $('#ntfMsg'), box = msg.parentElement;
  requestAnimationFrame(() => { const over = msg.scrollWidth - box.clientWidth; box.style.setProperty('--roll', over > 0 ? -over - 20 + 'px' : '0px'); box.style.setProperty('--rollT', Math.max(4, over / 40) + 's'); if (over > 0) el.classList.add('roll'); });
  beep([[1046, .07], [0, .04], [1568, .12]], .12);
  clearTimeout(NTF.hideT); NTF.hideT = setTimeout(ntfHide, 8000);
}
function ntfHide() { const el = $('#ntf'); el.classList.remove('on'); setTimeout(() => { el.hidden = true; NTF.showing = false; ntfNext(); }, 450); }
$('#ntf').addEventListener('click', () => { clearTimeout(NTF.hideT); ntfHide(); });

// ================= PC'DEKİ VİDEOYU TABLETTE AÇ =================
const BROWSER_APP = /edge|chrome|brave|opera|vivaldi|firefox/i;
const VP = { url: '' };
function vidBtns() { const ok = !!(media.status && media.status !== 'none' && BROWSER_APP.test(media.app || '')); $$('[data-vidtab]').forEach(b => { if (b.id !== 'pcvGo') b.hidden = !ok; }); pcvDraw(); }
// PC Video sekmesi: tarayıcıda çalan videonun adı ve kapağı, tek dokunuşla tablette açılır
function pcvDraw() {
  const ok = !!(media.status && media.status !== 'none' && BROWSER_APP.test(media.app || '')), v = $('#v-pcvideo');
  v.dataset.st = ok ? 'var' : 'yok';
  $('#pcvTitle').textContent = ok ? (media.title || 'Video') : 'Şu an PC\'de video çalmıyor';
  $('#pcvApp').textContent = ok ? [media.artist, media.app].filter(Boolean).join(' · ') : 'Chrome, Edge ya da başka bir tarayıcıda YouTube açınca burada görünür';
  const a = $('#pcvArt'); a.style.backgroundImage = ok && artUrl ? `url("${artUrl}")` : ''; a.classList.toggle('has', !!(ok && artUrl));
  $('#pcvGo').disabled = !ok;
}
document.addEventListener('click', async e => {
  if (!e.target.closest('[data-vidtab]')) return;
  e.stopPropagation(); buzz();
  // video ayrı, tam ekran bir sayfada açılır (oynat.html); videoyu o sayfa PC'den ister, böylece hemen açılır
  if (APP) location.href = 'oynat.html'; else window.open('oynat.html', 'raha-video');
}, true);
function vpOpen(d) {
  $('#vpTitle').textContent = d.title || 'YouTube';
  const f = document.createElement('iframe');
  f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(d.yt)}?start=${Math.max(0, Math.floor(d.start || 0))}&autoplay=1&playsinline=1&rel=0`;
  f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
  $('#vpBox').replaceChildren(f); VP.url = d.url;
  $('#vpOut').hidden = !(APP?.openUrl || !APP);
  $('#vplay').hidden = false; wake(true);
}
function vpClose() { $('#vpBox').replaceChildren(); $('#vplay').hidden = true; wake(IMM.has(current)); }
$('#vpClose').addEventListener('click', vpClose);
$('#vpPc').addEventListener('click', async () => { vpClose(); try { await api('video', { islem: 'devam' }); toast('PC\'de devam ediyor'); setTimeout(pollMedia, 600); } catch (er) { toast(er.message, true); } });
$('#vpOut').addEventListener('click', () => { if (APP?.openUrl) { try { APP.openUrl(VP.url); } catch {} } else window.open(VP.url, '_blank'); vpClose(); });

// ================= SAHNE: saat, hava ve müzik bağlantısı =================
SAHNE.env({ now: simdi });
SAHNE.music(() => ritOk() && media.status === 'Playing' ? { level: RIT.level, bass: RIT.bass, band: ritBand } : null);

// ================= Başlat =================
const ilkKisayol = (location.hash.match(/k=(\w+)/) || [])[1];
if (ilkKisayol) history.replaceState(null, '', location.pathname);
// ================= PC EKRANI: canlı yayın (MJPEG, saniyede 4–20 kare); yayın açılamazsa tek tek kare çeker =================
const EKR = { fps: +store.get('ekrFps', 12), w: +store.get('ekrW', 1280), no: +store.get('ekrNo', 0), on: false, pause: true, t: null, url: '', busy: false, mod: 'akis', gen: 0, ilk: 0 };
const EKR_HZ = { 4: 'Yavaş', 12: 'Normal', 20: 'Hızlı' };
function ekrSeg() {
  $$('#ekrHiz button').forEach(b => b.classList.toggle('on', +b.dataset.fps === EKR.fps));
  $$('#ekrQ button').forEach(b => b.classList.toggle('on', +b.dataset.w === EKR.w));
  $('#ekrPP').innerHTML = ikon(EKR.pause ? 'oynat' : 'duraklat');
  $('#ekrLive').classList.toggle('off', EKR.pause);
}
function ekrW() { return Math.min(EKR.w, Math.round(innerWidth * (devicePixelRatio || 1)) + 200); }
function ekrQ() { return EKR.w >= 1920 ? 70 : EKR.w <= 800 ? 50 : 60; }
function ekrHata(m) { $('#ekrWait').hidden = false; $('#ekrWait span').textContent = m; }
// canlı yayın: bilet al, <img> doğrudan akışı gösterir (her kare için ayrı istek yok)
async function ekrAkis() {
  const gen = ++EKR.gen, img = $('#ekrImg');
  try {
    if (EKR.no >= 1) await api('ekran/ikinci', {}); // uygulamaya geri dönünce ikinci ekran kapanmışsa yeniden açılır
    const { bilet } = await api('ekran/bilet');
    if (gen !== EKR.gen || !EKR.on || EKR.pause) return;
    EKR.ilk = 0;
    img.onload = () => { if (gen !== EKR.gen) return; EKR.ilk = 1; $('#ekrWait').hidden = true; };
    img.onerror = () => { if (gen !== EKR.gen || !EKR.on || EKR.pause) return; ekrHata('Bağlantı koptu, yeniden bağlanıyor…'); setTimeout(() => { if (gen === EKR.gen) ekrAkis(); }, 1200); };
    img.src = `/ekran-akis?b=${bilet}&w=${ekrW()}&q=${ekrQ()}&fps=${EKR.fps}&m=${EKR.no}`;
    // 5 sn içinde ilk kare gelmezse bu cihaz akışı desteklemiyor: tek tek kare moduna geç
    setTimeout(() => { if (gen === EKR.gen && EKR.on && !EKR.ilk) { EKR.mod = 'kare'; img.removeAttribute('src'); ekrTick(); } }, 5000);
  } catch (e) { if (e.message !== 'PIN gerekli' && gen === EKR.gen) { EKR.mod = 'kare'; ekrTick(); } } // eski sunucu: tek tek kare
}
async function ekrTick() {
  clearTimeout(EKR.t);
  if (!EKR.on || EKR.pause || document.hidden || !pin || EKR.mod !== 'kare' || EKR.busy) return;
  EKR.busy = true; const t0 = Date.now();
  try {
    const r = await fetch('/api/ekran?w=' + ekrW() + '&q=' + ekrQ(), { headers: { 'x-pin': pin } });
    if (!r.ok) throw new Error('Hata ' + r.status);
    const u = URL.createObjectURL(await r.blob()), img = $('#ekrImg');
    await new Promise(ok => { img.onload = ok; img.onerror = ok; img.src = u; });
    if (EKR.url) URL.revokeObjectURL(EKR.url); EKR.url = u; $('#ekrWait').hidden = true;
  } catch (e) { ekrHata('PC ekranı alınamadı: ' + e.message); }
  EKR.busy = false;
  if (EKR.on && !EKR.pause) EKR.t = setTimeout(ekrTick, Math.max(60, 1000 / EKR.fps - (Date.now() - t0)));
}
const BOS_RESIM = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
function ekrStop() { EKR.gen++; clearTimeout(EKR.t); const img = $('#ekrImg'); img.onload = img.onerror = null; img.src = BOS_RESIM; img.removeAttribute('src'); if (EKR.url) { URL.revokeObjectURL(EKR.url); EKR.url = ''; } }
function ekrStart() { ekrStop(); if (!EKR.on || EKR.pause || document.hidden || !pin) return; if (EKR.mod === 'akis') ekrAkis(); else ekrTick(); }
// sekmeye girince yayın açılmaz: "Ekranı başlat"a basınca başlar, sekmeden çıkınca kapanır
// PC'ye "bu cihaz artık izlemiyor" de: yayın hemen kesilir, ikinci ekran 15 sn sonra kapanır
function ekrBirak() { if (pin) api('ekran/birak', {}).catch(() => {}); }
function ekrRun(on) {
  if (EKR.on && !on && !EKR.pause) ekrBirak();
  EKR.on = on; EKR.pause = true; ekrStop(); ekrSeg();
  $('#ekrBasla').hidden = !on; $('#ekrWait').hidden = true;
  if (on && pin) api('ekranlar').then(d => {
    const l = d.list || []; $('#ekrNoW').hidden = false;
    // ikinci ekran kapalıyken de seçilebilir: "Ekranı başlat"a basınca açılır
    $('#ekrNo').innerHTML = l.map(x => `<option value="${x.no}">${x.no ? x.no + 1 + ' · İkinci ekran' : '1 · PC ekranı'} (${x.w}×${x.h})</option>`).join('') + (l.length < 2 ? '<option value="1">2 · İkinci ekran (başlatınca açılır)</option>' : '');
    if (EKR.no >= Math.max(2, l.length)) EKR.no = 0;
    $('#ekrNo').value = EKR.no;
  }).catch(() => {});
}
$('#ekrNo').addEventListener('change', e => { EKR.no = +e.target.value; store.set('ekrNo', EKR.no); });
$('#ekrGo').addEventListener('click', async e => {
  e.stopPropagation(); EKR.pause = false; $('#ekrBasla').hidden = true; $('#ekrWait').hidden = false; ekrSeg();
  if (EKR.no >= 1) { // tablet ikinci ekranı: PC'de ekranı genişlet (yayın bitince kendiliğinden kapanır)
    $('#ekrWait span').textContent = 'İkinci ekran açılıyor…';
    try { const d = await api('ekran/ikinci', {}); if ((d.list || []).length < 2) { toast('İkinci ekran açılamadı', true); EKR.no = 0; } } catch (er) { toast(er.message, true); }
    if (EKR.pause || !EKR.on) return;
  }
  $('#ekrWait span').textContent = 'PC ekranı alınıyor…'; ekrStart();
});
$('#ekrHiz').addEventListener('click', e => { const b = e.target.closest('[data-fps]'); if (!b) return; e.stopPropagation(); EKR.fps = +b.dataset.fps; store.set('ekrFps', EKR.fps); ekrSeg(); ekrStart(); poke(); });
$('#ekrQ').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (!b) return; e.stopPropagation(); EKR.w = +b.dataset.w; store.set('ekrW', EKR.w); ekrSeg(); ekrStart(); poke(); });
$('#ekrPP').addEventListener('click', e => { e.stopPropagation(); EKR.pause = !EKR.pause; ekrSeg(); if (EKR.pause) { ekrStop(); ekrBirak(); $('#ekrBasla').hidden = false; } else ekrStart(); poke(); });
// ---- Dokunarak kontrol: dokun = tık, basılı tut = sağ tık, sürükle = basılı sürükleme ----
const DK = { on: store.get('ekrDokun', true), p: null, t: null, busy: false, next: null, at: 0 };
const imlec = document.createElement('i'); imlec.className = 'ekr-imlec'; $('#v-ekran').appendChild(imlec);
function dkSeg() { $('#ekrDk').classList.toggle('on', DK.on); }
dkSeg();
$('#ekrDk').addEventListener('click', e => { e.stopPropagation(); DK.on = !DK.on; store.set('ekrDokun', DK.on); dkSeg(); toast(DK.on ? 'Dokunarak kontrol açık' : 'Dokunarak kontrol kapalı'); poke(); });
// dokunulan noktanın PC ekranındaki yeri (0..1); görüntünün dışındaysa null
function dkYer(e) {
  const img = $('#ekrImg'), r = img.getBoundingClientRect(), nw = img.naturalWidth, nh = img.naturalHeight;
  if (!nw || !nh) return null;
  const k = Math.min(r.width / nw, r.height / nh), w = nw * k, h = nh * k, ox = r.left + (r.width - w) / 2, oy = r.top + (r.height - h) / 2;
  const x = (e.clientX - ox) / w, y = (e.clientY - oy) / h;
  return x < 0 || y < 0 || x > 1 || y > 1 ? null : { x, y };
}
function dkGonder(act, yer) {
  if (act === 'move') { DK.next = yer; if (DK.busy) return; }
  const go = (a, p) => { DK.busy = true; api('ekran/dokun', { m: EKR.no, x: p.x, y: p.y, act: a }).catch(() => {}).finally(() => { DK.busy = false; if (DK.next) { const n = DK.next; DK.next = null; go('move', n); } }); };
  if (act === 'move') { DK.next = null; go('move', yer); } else { DK.next = null; go(act, yer); }
}
function dkImlec(e, on) { imlec.style.left = e.clientX + 'px'; imlec.style.top = e.clientY + 'px'; imlec.classList.toggle('on', on); }
const vEkr = $('#v-ekran');
vEkr.addEventListener('pointerdown', e => {
  if (!DK.on || EKR.pause || !EKR.on || e.target.closest('.ekr-bar,.ekr-basla,.ekr-menu')) return;
  if (DK.p) { clearTimeout(DK.t); DK.p = null; imlec.classList.remove('on'); DK.at = Date.now(); poke(); return; } // iki parmak: menü açılır
  const yer = dkYer(e); if (!yer) return;
  DK.p = { id: e.pointerId, x: e.clientX, y: e.clientY, yer, drag: false, sag: false };
  dkImlec(e, true);
  DK.t = setTimeout(() => { if (DK.p && !DK.p.drag) { DK.p.sag = true; buzz(); dkGonder('right', DK.p.yer); } }, 550);
});
vEkr.addEventListener('pointermove', e => {
  const p = DK.p; if (!p || p.id !== e.pointerId || p.sag) return;
  const yer = dkYer(e) || p.yer; dkImlec(e, true);
  if (!p.drag && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 12) { p.drag = true; clearTimeout(DK.t); dkGonder('down', p.yer); }
  if (p.drag) { p.yer = yer; dkGonder('move', yer); }
});
const dkBitir = e => {
  const p = DK.p; if (!p || p.id !== e.pointerId) return;
  clearTimeout(DK.t); DK.p = null; imlec.classList.remove('on');
  if (p.drag) dkGonder('up', p.yer); else if (!p.sag) dkGonder('click', p.yer);
  DK.at = Date.now(); // bu dokunuş menüyü açıp kapatmasın
};
vEkr.addEventListener('pointerup', dkBitir);
vEkr.addEventListener('pointercancel', e => { if (DK.p && DK.p.drag) dkGonder('up', DK.p.yer); clearTimeout(DK.t); DK.p = null; imlec.classList.remove('on'); });
vEkr.style.touchAction = 'none';
$('#ekrMenu').addEventListener('click', e => { e.stopPropagation(); DK.at = Date.now(); poke(); });
$('#v-ekran').addEventListener('click', () => { if (Date.now() - DK.at < 400) return; if (document.body.classList.contains('clk-ui')) { clearTimeout(idleT); document.body.classList.add('immersive'); document.body.classList.remove('clk-ui'); } else poke(); });
// uygulama arka plana geçince yayın kapanır (PC boşuna kare üretmesin)
document.addEventListener('visibilitychange', () => { if (!EKR.on) return; if (document.hidden) { ekrStop(); if (!EKR.pause) ekrBirak(); } else ekrStart(); });

// ================= PC'YE GÖNDER: yazı/link/fotoğraf PC'nin panosuna =================
async function gndSend() {
  const t = $('#gndText').value;
  if (!t.trim()) { toast('Önce bir şey yaz ya da yapıştır', true); return; }
  buzz();
  try { await api('gonder', { metin: t, ac: $('#gndOpen').checked }); toast('PC panosuna gitti — PC\'de Ctrl+V'); $('#gndText').value = ''; }
  catch (e) { if (e.message !== 'PIN gerekli') toast(e.message, true); }
}
$('#gndSend').addEventListener('click', gndSend);
$('#gndPaste').addEventListener('click', async () => {
  try { const t = await navigator.clipboard.readText(); if (t) { $('#gndText').value = t; return; } } catch {}
  $('#gndText').focus(); toast('Kutuya basılı tut → Yapıştır');
});
$('#gndFoto').addEventListener('click', () => $('#gndFile').click());
// fotoğraf küçültülüp (en fazla 2560 px) JPEG olarak gönderilir
async function gndImage(file) {
  const bmp = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = URL.createObjectURL(file); });
  const k = Math.min(1, 2560 / Math.max(bmp.naturalWidth, bmp.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.naturalWidth * k); c.height = Math.round(bmp.naturalHeight * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); URL.revokeObjectURL(bmp.src);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', .9));
}
$('#gndFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  toast('Fotoğraf gönderiliyor…');
  try { const b = await gndImage(f); const d = await api('gonder/resim', b, { raw: true, type: 'image/jpeg' }); toast('Fotoğraf PC panosunda · ' + d.dosya); }
  catch (er) { if (er.message !== 'PIN gerekli') toast('Fotoğraf gönderilemedi: ' + (er.message || ''), true); }
});

// ================= BÜYÜK MİKROFON DÜĞMESİ =================
let micSt = 'none';
function micDraw(st) {
  if (st) micSt = st;
  const off = micSt === 'off', none = micSt === 'none';
  $('#micBig').dataset.st = none ? 'none' : off ? 'off' : 'on';
  $('#micBigT').textContent = none ? 'MİKROFON YOK' : off ? 'MİK KAPALI' : 'MİK AÇIK';
  $('#micBigS').textContent = none ? 'PC\'de mikrofon bulunamadı' : off ? 'Karşı taraf seni duymuyor · dokun: aç' : 'Seni duyuyorlar · dokun: kapat';
  $('#micBig .micbig-ic').innerHTML = ikon(off ? 'mikrofonKapali' : 'mikrofon');
  if ($('#micTileSt')) $('#micTileSt').textContent = none ? 'bulunamadı' : off ? 'KAPALI' : 'AÇIK';
  $('#micTileIc').className = 'pk-ci ' + (off ? 'pk-c-red' : 'pk-c-green'); $('#micTileIc').innerHTML = ikon(off ? 'mikrofonKapali' : 'mikrofon');
  $$('.gm-mic').forEach(b => { b.classList.toggle('off', off); b.hidden = none; b.querySelector('span').innerHTML = ikon(off ? 'mikrofonKapali' : 'mikrofon'); });
}
document.addEventListener('click', e => { if (e.target.closest('[data-micbig]')) { e.stopPropagation(); buzz(); $('#micBig').hidden = false; refreshState(); } }, true);
$('#micBigX').addEventListener('click', () => { $('#micBig').hidden = true; });
$('#micBigB').addEventListener('click', async () => {
  if (micSt === 'none') return;
  const want = micSt !== 'off'; micDraw(want ? 'off' : 'on'); buzz(); beep(want ? [[440, .08]] : [[660, .06], [880, .06]], .15);
  try { const d = await api('action', { tool: 'mic_mute', args: { on: want } }); refreshState(); } catch (er) { if (er.message !== 'PIN gerekli') toast(er.message, true); refreshState(); }
});
setInterval(() => { if (!$('#micBig').hidden && !document.hidden) refreshState(); }, 3000);

// ================= UYKU ZAMANLAYICISI =================
let ZM = { at: 0, tur: '', fark: 0 }, zmTur = 'kapat';
function zmSet(d) { ZM = { at: d.at ? Date.now() + d.kalan : 0, tur: d.tur }; zmDraw(); }
function zmDraw() {
  const k = ZM.at ? Math.max(0, ZM.at - Date.now()) : 0, on = k > 0;
  const m = Math.floor(k / 60000), s = Math.floor(k % 60000 / 1000);
  const txt = on ? (m >= 60 ? Math.floor(m / 60) + ' sa ' + (m % 60) + ' dk' : m + ':' + String(s).padStart(2, '0')) : '';
  $('#zmLeft').textContent = on ? (ZM.tur === 'uyku' ? 'Uyku: ' : 'Kapanış: ') + txt : '';
  $('#zmIptal').hidden = !on;
  $('#zmChip').hidden = !on; $('#zmChipT').textContent = txt;
  $('#zmChip').classList.toggle('son', on && k < 60000);
}
async function zmPoll() { if (!pin || document.hidden) return; try { zmSet(await api('zamanlayici')); } catch {} }
$('#zmTur').addEventListener('click', e => { const b = e.target.closest('[data-tur]'); if (!b) return; zmTur = b.dataset.tur; $$('#zmTur button').forEach(x => x.classList.toggle('on', x === b)); });
$('#zmDk').addEventListener('click', async e => {
  const b = e.target.closest('[data-dk]'); if (!b) return; buzz();
  try { zmSet(await api('zamanlayici', { islem: 'kur', dk: +b.dataset.dk, tur: zmTur })); toast('PC ' + b.textContent + ' sonra ' + (zmTur === 'uyku' ? 'uyuyacak' : 'kapanacak')); }
  catch (er) { if (er.message !== 'PIN gerekli') toast(er.message, true); }
});
const zmCancel = async () => { buzz(); try { zmSet(await api('zamanlayici', { islem: 'iptal' })); toast('Zamanlayıcı iptal edildi'); } catch (er) { if (er.message !== 'PIN gerekli') toast(er.message, true); } };
$('#zmIptal').addEventListener('click', zmCancel);
$('#zmChip').addEventListener('click', e => { e.stopPropagation(); show('kisayol'); kpopOpen('popGuc'); });
setInterval(zmDraw, 1000); setInterval(zmPoll, 30000); zmPoll();

// ================= PİL: şarj göstergesi ve %20 uyarısı =================
let pilUyari = false;
function pilFeed(p) {
  if (!p || !p.var) return;
  const r = $('#rBat'); r.classList.toggle('sarj', !!p.sarj); r.classList.toggle('az', !p.sarj && p.yuzde <= 20);
  r.querySelector('small').textContent = p.sarj ? 'ŞARJDA' : 'PİL';
  const gp = $('#gmPil'); if (gp) { gp.hidden = false; gp.classList.toggle('sarj', !!p.sarj); gp.classList.toggle('az', !p.sarj && p.yuzde <= 20); $('#gmPilT').textContent = '%' + p.yuzde + (p.sarj ? ' ⚡' : ''); }
  if (!p.sarj && p.yuzde <= 20 && !pilUyari) { pilUyari = true; toast('Laptop pili %' + p.yuzde + ' — şarja tak', true); beep([[880, .12], [660, .12], [880, .12]], .2); }
  if (p.sarj || p.yuzde > 25) pilUyari = false;
}
setInterval(async () => { if (pin && !document.hidden && !(current === 'saat' && clockCfg.pc) && current !== 'oyun') try { pilFeed((await api('pc')).pil); } catch {} }, 60000);

// ================= PC'DEN GELEN DOSYALAR: masaüstü penceresine bırakılanlar buraya iner (APK 1.9) =================
const GLN = { son: store.get('gelenSon', -1), busy: false, wait: new Map() };
// tablet varsayılan olarak dosya almaz (masadaki ekran), telefon alır; Ayarlar'dan değiştirilir
const dosyaAl = () => store.get('dosyaAl', Math.min(screen.width, screen.height) < 600);
$('#optDosyaAl').checked = dosyaAl();
$('#optDosyaAl').addEventListener('change', e => { store.set('dosyaAl', e.target.checked); if (e.target.checked) { GLN.son = -1; gelenPoll(); } });
// PC'deki pencerede görünen ad: "Tablet · 9026X"
function cihazAdi() {
  const ua = navigator.userAgent, m = ua.match(/Android [\d.]+;(?: [a-z]{2}[-_][a-z]{2};)? ([^;)]+?)(?: Build[/;)]|\))/i);
  const tur = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : !/Android/.test(ua) ? 'Bilgisayar' : Math.min(screen.width, screen.height) < 600 ? 'Telefon' : 'Tablet';
  const model = m ? m[1].trim() : '';
  return model && model !== 'K' && model.length < 24 ? tur + ' · ' + model : tur;
}
const appIndir = () => !!(APP && APP.dosyaIndir);
// uygulama dışında (ör. Android 4.4'te Chrome'da) tarayıcının kendi indirmesiyle
async function tarayiciIndir(id, ad) {
  try {
    const r = await fetch('/api/gelen/dosya?id=' + id, { headers: { 'x-pin': pin } });
    if (!r.ok) throw new Error('Hata ' + r.status);
    const u = URL.createObjectURL(await r.blob()), a = document.createElement('a');
    a.href = u; a.download = ad; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
    window.rahaIndirildi(id, true, '');
  } catch (e) { window.rahaIndirildi(id, false, e.message); }
}
async function gelenPoll() {
  if (!pin || GLN.busy) return;
  GLN.busy = true;
  const ek = '&al=' + (dosyaAl() ? 1 : 0) + '&ad=' + encodeURIComponent(cihazAdi()); // PC bu cihazı "açık" görür
  try {
    const d = await api('gelen?since=' + GLN.son + ek);
    if (GLN.son >= 0 && d.son < GLN.son) GLN.son = -1; // PC yeniden başladı, numaralar sıfırlandı: baştan (son 30 dk) bak
    const ilk = GLN.son < 0;
    if (ilk) { const z = await api('gelen?since=0' + ek); d.list = z.list.filter(g => g.yas == null || g.yas < 30 * 60000); d.son = z.son; } // ilk açılışta yalnızca son 30 dakikadakiler
    if (ilk && !d.list.length) { GLN.son = d.son; store.set('gelenSon', d.son); return; }
    for (const [i, g] of d.list.entries()) {
      GLN.son = Math.max(GLN.son, g.id); store.set('gelenSon', GLN.son);
      if (d.list.slice(i + 1).some(x => x.ad === g.ad && x.boyut === g.boyut)) continue; // aynı dosya tekrar gönderilmiş: yalnızca sonuncusu iner
      GLN.wait.set(g.id, g.ad); toast('PC\'den dosya geliyor: ' + g.ad);
      if (appIndir()) APP.dosyaIndir(g.id, g.ad); else tarayiciIndir(g.id, g.ad);
    }
  } catch {} finally { GLN.busy = false; }
}
window.rahaIndirildi = (id, ok, m) => {
  const ad = GLN.wait.get(id) || 'Dosya'; GLN.wait.delete(id);
  if (!ok) { toast(ad + ' indirilemedi: ' + m, true); return; }
  beep([[660, .06], [990, .08]], .15);
  gelenGoster(ad, m);
};
function gelenGoster(ad, uri) {
  let c = $('#gelenKart');
  if (!c) { c = document.createElement('div'); c.id = 'gelenKart'; c.className = 'gelen-kart'; document.body.appendChild(c); }
  c.innerHTML = `<span class="gk-ic">${ikon('indir')}</span><span class="gk-t"><b></b><small>${appIndir() ? 'İndirilenler › RAHA klasörüne kaydedildi' : 'İndirilenler klasörüne kaydedildi'}</small></span>` + (uri ? '<button class="gk-ac">Aç</button>' : '') + `<button class="gk-x" aria-label="Kapat">${ikon('kapatX')}</button>`;
  c.querySelector('b').textContent = ad;
  c.hidden = false; c.classList.add('on');
  const close = () => { c.classList.remove('on'); setTimeout(() => { c.hidden = true; }, 300); };
  c.querySelector('.gk-x').onclick = close;
  if (uri) c.querySelector('.gk-ac').onclick = () => { APP.dosyaAc(uri); close(); };
  clearTimeout(c._t); c._t = setTimeout(close, 15000);
}
setInterval(gelenPoll, 4000); gelenPoll();

show(kOpt.start !== 'last' ? kOpt.start : store.get('tab', 'saat'));
if (!pin) askPin(); else refreshState();
if (ilkKisayol) rahaKisayol(ilkKisayol);
$$('input[type=range]').forEach(el => { if (!el.style.getPropertyValue('--p')) rangeFill(el); });
window.__rahaOk = true; // Android uygulaması sayfanın düzgün açıldığını buradan anlar
