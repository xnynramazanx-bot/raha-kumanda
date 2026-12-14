// RAHA Kumanda · piksel sahneler (duvar kâğıdı): İstanbul Boğazı, Kapadokya, Karadeniz yaylası, Şömine, Yağmurlu pencere, Karlı gece, Akvaryum, Uzay.
// İstanbul gerçek saate (sabah, öğle, gün batımı, gece) ve gerçek havaya (yağmur, kar, sis, fırtına) göre değişir. Müzik çalarken sahneler ritme göre hareket eder.
// Düşük çözünürlüklü bir tuvale piksel piksel çizilir, büyütülünce LED panel gibi görünür. Sahneler bu uygulama için çizildi.
'use strict';
var SAHNE = (function () {
  var cv, ctx, img, D, W = 176, H = 99, run = false, last = 0, t = 0, scene = 'istanbul', seed = 1, state = {};
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  function px(x, y, c) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; var i = (y * W + x) * 4; D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = 255; }
  // yarı saydam boyama (ışık, sis, bulut)
  function bl(x, y, c, a) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return; if (a > 1) a = 1; var i = (y * W + x) * 4; D[i] += (c[0] - D[i]) * a; D[i + 1] += (c[1] - D[i + 1]) * a; D[i + 2] += (c[2] - D[i + 2]) * a; D[i + 3] = 255; }
  // ışık ekleme (parlama)
  function ad(x, y, c, a) { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; var i = (y * W + x) * 4; D[i] = Math.min(255, D[i] + c[0] * a); D[i + 1] = Math.min(255, D[i + 1] + c[1] * a); D[i + 2] = Math.min(255, D[i + 2] + c[2] * a); }
  function rect(x, y, w, h, c) { for (var yy = y | 0; yy < y + h; yy++) for (var xx = x | 0; xx < x + w; xx++) px(xx, yy, c); }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function mul(a, k) { return [Math.min(255, a[0] * k), Math.min(255, a[1] * k), Math.min(255, a[2] * k)]; }
  function glow(x, y, r, c, a) { for (var yy = -r; yy <= r; yy++) for (var xx = -r; xx <= r; xx++) { var d = Math.sqrt(xx * xx + yy * yy) / r; if (d < 1) ad(x + xx, y + yy, c, a * (1 - d) * (1 - d)); } }
  function disc(x, y, r, c) { for (var yy = -r; yy <= r; yy++) for (var xx = -r; xx <= r; xx++) if (xx * xx + yy * yy <= r * r + r * .6) px(x + xx, y + yy, c); }
  function hsv(h) { h = ((h % 360) + 360) % 360; var f = function (n) { var k = (n + h / 60) % 6; return 255 * (1 - Math.max(0, Math.min(k, 4 - k, 1))); }; return [f(5), f(3), f(1)]; }
  // 3x5 rakamlar (şöminedeki saat için)
  var DIG = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
  function digit(x, y, n, c) { var g = DIG[n]; for (var i = 0; i < 15; i++) if (g[i] === '1') px(x + i % 3, y + (i / 3 | 0), c); }
  var land = true;
  // ---- dış bilgiler: saat, hava durumu, müzik ritmi (uygulama.js verir) ----
  var env = { kod: null, now: function () { return new Date(); }, hour: null }, musFn = null, mus = null, mL = 0, mB = 0, mb = 0;
  function musStep() {
    var m = null; try { m = musFn && musFn(); } catch (e) { m = null; }
    if (m) { mL += (m.level - mL) * .5; mB += (m.bass - mB) * .5; } else { mL *= .9; mB *= .9; }
    mus = m; mb *= .8; if (mb < .02) mb = 0;
  }
  function band(u) { return mus && mus.band ? mus.band(u) : 0; }
  // WMO hava kodu → sahne havası
  function wx() {
    var k = env.kod; if (k == null) return 'acik';
    if (k >= 95) return 'firtina'; if ((k >= 71 && k <= 77) || k === 85 || k === 86) return 'kar';
    if ((k >= 51 && k <= 67) || (k >= 80 && k <= 82)) return 'yagmur'; if (k === 45 || k === 48) return 'sis';
    if (k === 3) return 'kapali'; if (k === 2) return 'bulut'; return 'acik';
  }
  // uçan kuşlar / martılar
  function flyers(list, max, col, y0, y1) {
    if (list.length < max && rnd() < .01) list.push({ x: -3, y: H * (y0 + rnd() * (y1 - y0)), v: .3 + rnd() * .3, p: rnd() * 6 });
    return list.filter(function (gl) { gl.x += gl.v; gl.y += Math.sin(t * .05 + gl.p) * .15; var up = Math.sin(t * .4 + gl.p) > 0, gx2 = Math.round(gl.x), gy2 = Math.round(gl.y); px(gx2, gy2, col); px(gx2 - 1, gy2 + (up ? -1 : 0), col); px(gx2 + 1, gy2 + (up ? -1 : 0), col); px(gx2 - 2, gy2 + (up ? -1 : 1), mul(col, .9)); px(gx2 + 2, gy2 + (up ? -1 : 1), mul(col, .9)); return gl.x < W + 4; });
  }
  // yağmur, kar, sis, şimşek (gerçek havaya göre)
  function weatherFx(st, kind, seaY, lit) {
    if (!st.wfx) st.wfx = { drops: [], flakes: [], flash: 0 };
    var w = st.wfx, i;
    if (kind === 'yagmur' || kind === 'firtina') {
      var n = Math.round(W * H / (kind === 'firtina' ? 70 : 130));
      while (w.drops.length < n) w.drops.push({ x: rnd() * W * 1.2, y: rnd() * H, v: 1.8 + rnd() * 1.4, e: seaY + rnd() * (H - seaY) });
      var rc = mix([205, 215, 235], [120, 130, 175], lit);
      w.drops.forEach(function (d) {
        d.y += d.v; d.x -= d.v * .22;
        if (d.y >= d.e) { if (d.e < H - 1) { bl(d.x - 1, d.e, rc, .5); bl(d.x + 1, d.e, rc, .5); } d.y = -3 - rnd() * 6; d.x = rnd() * W * 1.2; d.e = seaY + rnd() * (H - seaY); }
        bl(d.x, d.y, rc, .5); bl(d.x + .22, d.y - 1, rc, .32); bl(d.x + .44, d.y - 2, rc, .16);
      });
      if (kind === 'firtina') {
        if (w.flash <= 0 && rnd() < .006) { w.flash = 7; w.bx = rnd() * W; }
        if (w.flash > 0) {
          var fa = w.flash > 5 ? .5 : w.flash * .06;
          for (i = 0; i < D.length; i += 4) { D[i] = Math.min(255, D[i] + 120 * fa); D[i + 1] = Math.min(255, D[i + 1] + 125 * fa); D[i + 2] = Math.min(255, D[i + 2] + 150 * fa); }
          if (w.flash > 4) { var bx = w.bx, by = 0; while (by < seaY * .9) { px(bx, by, [255, 255, 235]); by++; bx += (rnd() - .5) * 2.4; } }
          w.flash--;
        }
      }
    } else if (kind === 'kar') {
      var n2 = Math.round(W * H / 80);
      while (w.flakes.length < n2) w.flakes.push({ x: rnd() * W, y: rnd() * H, s: .12 + rnd() * .4, d: rnd() * 6.28 });
      w.flakes.forEach(function (f) { f.y += f.s; f.x += Math.sin(t * .03 + f.d) * .15; if (f.y >= H) { f.y = -1; f.x = rnd() * W; } bl(f.x, f.y, [255, 255, 255], f.s > .35 ? .95 : .6); });
    } else if (kind === 'sis') {
      var fc = mix([215, 220, 226], [95, 95, 115], lit);
      for (var y = Math.round(seaY * .45); y < H; y++) { var base = .42 * Math.min(1, (y - seaY * .45) / (seaY * .4)); for (var x = 0; x < W; x += 1) bl(x, y, fc, base * (.65 + .35 * Math.sin(x * .06 + t * .012 + y * .25))); }
    }
  }

  // ======================= İSTANBUL BOĞAZI =======================
  // gün içi renkler: gece, şafak, sabah, öğle, ikindi, gün batımı, akşam
  var IST = {
    night: { top: [10, 14, 50], mid: [70, 34, 110], hor: [215, 95, 105], seaA: [60, 34, 90], seaB: [12, 12, 40], eu: [30, 20, 48], as: [34, 24, 54], bld: [40, 28, 60], roof: [46, 34, 56], cloud: [60, 40, 90], lit: 1, star: 1 },
    dawn: { top: [38, 48, 108], mid: [165, 105, 150], hor: [255, 165, 115], seaA: [150, 105, 135], seaB: [32, 40, 82], eu: [62, 46, 76], as: [72, 56, 88], bld: [78, 60, 90], roof: [80, 62, 92], cloud: [235, 160, 165], lit: .55, star: .25 },
    morning: { top: [88, 148, 218], mid: [150, 195, 235], hor: [236, 226, 205], seaA: [110, 165, 205], seaB: [28, 82, 135], eu: [88, 98, 112], as: [104, 114, 128], bld: [150, 145, 140], roof: [100, 110, 125], cloud: [248, 248, 252], lit: .08, star: 0 },
    day: { top: [58, 128, 214], mid: [118, 180, 236], hor: [200, 226, 246], seaA: [78, 150, 206], seaB: [18, 70, 132], eu: [82, 94, 110], as: [98, 110, 124], bld: [160, 155, 150], roof: [95, 105, 120], cloud: [255, 255, 255], lit: .04, star: 0 },
    afternoon: { top: [68, 118, 198], mid: [150, 170, 214], hor: [246, 206, 152], seaA: [110, 142, 182], seaB: [30, 60, 112], eu: [84, 82, 102], as: [98, 94, 114], bld: [160, 140, 120], roof: [100, 95, 110], cloud: [252, 236, 214], lit: .12, star: 0 },
    sunset: { top: [44, 44, 114], mid: [200, 88, 110], hor: [255, 150, 58], seaA: [200, 108, 88], seaB: [40, 30, 80], eu: [52, 32, 62], as: [62, 40, 72], bld: [70, 44, 70], roof: [70, 48, 74], cloud: [255, 150, 118], lit: .6, star: .1 },
    dusk: { top: [20, 24, 76], mid: [96, 50, 120], hor: [232, 110, 100], seaA: [92, 50, 106], seaB: [16, 16, 52], eu: [36, 24, 54], as: [40, 28, 60], bld: [46, 32, 64], roof: [50, 38, 62], cloud: [92, 62, 112], lit: .9, star: .6 }
  };
  var OC = { acik: 0, bulut: .25, kapali: .6, sis: .45, yagmur: .7, firtina: .85, kar: .55 };
  // Türkiye için yaklaşık gün doğumu / batımı (Aralıkta ~08:20 / 16:40, Haziranda ~05:30 / 20:40)
  function sunTimes(d) { var doy = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5, half = 5.85 - 1.75 * Math.cos(2 * Math.PI * (doy + 10) / 365); return [12.58 - half, 12.58 + half]; }
  function lerpPal(A, B, k) { var o = {}; for (var n in A) o[n] = typeof A[n] === 'number' ? A[n] + (B[n] - A[n]) * k : mix(A[n], B[n], k); return o; }
  function istPal() {
    var d = env.now(), hr = env.hour != null ? env.hour : d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
    var st = sunTimes(d), r = st[0], ss = st[1], i;
    var keys = [[r - 1.3, 'night'], [r - .2, 'dawn'], [r + 1.3, 'morning'], [(r + ss) / 2, 'day'], [ss - 1.4, 'afternoon'], [ss + .1, 'sunset'], [ss + .9, 'dusk'], [ss + 1.9, 'night']];
    var hh = hr < keys[0][0] ? hr + 24 : hr, a = keys[keys.length - 1], b = [keys[0][0] + 24, keys[0][1]];
    for (i = 0; i < keys.length - 1; i++) if (hh >= keys[i][0] && hh < keys[i + 1][0]) { a = keys[i]; b = keys[i + 1]; break; }
    var P = lerpPal(IST[a[1]], IST[b[1]], (hh - a[0]) / (b[0] - a[0]));
    P.wx = wx(); P.oc = OC[P.wx] || 0;
    // güneş: doğudan (solda) doğar, batıda (sağda) batar
    if (hr > r - .3 && hr < ss + .3) {
      var u = (hr - r) / (ss - r), sr = Math.max(3, Math.round(Math.min(W, H) * .045));
      P.sun = { x: Math.round(W * (.06 + .88 * u)), y: Math.round(state.sea - state.sea * .82 * Math.sin(Math.PI * Math.max(0, Math.min(1, u)))) + sr, r: sr, c: mix([255, 140, 60], [255, 238, 200], Math.min(1, Math.sin(Math.PI * Math.max(0, Math.min(1, u))) * 2)) };
    }
    var g = mix([150, 158, 170], [38, 38, 50], P.lit), k = P.oc * .85;
    P.top = mix(P.top, g, k); P.mid = mix(P.mid, g, k); P.hor = mix(P.hor, mul(g, 1.08), k);
    P.seaA = mix(P.seaA, mul(g, .8), P.oc * .6); P.seaB = mix(P.seaB, mul(g, .45), P.oc * .5); P.cloud = mix(P.cloud, mul(g, 1.12), P.oc * .55);
    P.star *= 1 - P.oc; P.moon = P.lit > .6 && P.oc < .7; P.lit = Math.min(1, P.lit + P.oc * .25);
    return P;
  }
  function initIst() {
    seed = 21; var s = {}, i, x;
    s.sea = Math.round(H * .66);
    s.stars = []; for (i = 0; i < W * H / 55; i++) s.stars.push({ x: rnd() * W | 0, y: rnd() * H * .5 | 0, p: rnd() * 6.28, b: .3 + rnd() * .7 });
    s.moon = { x: Math.round(W * .84), y: Math.round(H * .15), r: Math.max(3, Math.round(Math.min(W, H) * .05)) };
    s.clouds = []; for (i = 0; i < 10; i++) s.clouds.push({ x: rnd() * W, y: H * (.06 + rnd() * .26), w: W * (.12 + rnd() * .16), h: 2 + rnd() * 3, v: .02 + rnd() * .03 });
    // Avrupa yakası (solda): tarihi yarımada ve Galata tepesi
    s.eu = []; for (x = 0; x < W; x++) s.eu[x] = s.sea;
    var euEnd = Math.round(W * .36);
    for (x = 0; x < euEnd; x++) { var k = x / euEnd; s.eu[x] = Math.round(s.sea - H * (.045 + Math.sin(k * Math.PI * .9 + .2) * .05 + Math.sin(x * .3) * .004)); }
    // Anadolu yakası (sağda): alçak tepeler
    s.as = []; for (x = 0; x < W; x++) s.as[x] = s.sea;
    for (x = Math.round(W * .6); x < W; x++) s.as[x] = Math.round(s.sea - H * (.03 + Math.sin(x * .045) * .015 + (x / W - .6) * .1));
    s.lights = []; // pencereler
    for (i = 0; i < W * H / 26; i++) { x = rnd() * W | 0; var top = Math.min(s.eu[x], s.as[x]); if (top >= s.sea - 1) continue; var warm = rnd(); s.lights.push({ x: x, y: top + 1 + (rnd() * (s.sea - top - 1) | 0), p: rnd() * 6.28, c: warm < .7 ? [255, 196, 110] : warm < .9 ? [255, 235, 190] : [170, 210, 255] }); }
    s.mosques = [{ x: Math.round(W * .07), r: Math.max(3, Math.round(H * .045)), m: 4 }, { x: Math.round(W * .17), r: Math.max(3, Math.round(H * .035)), m: 6 }];
    s.galata = { x: Math.round(W * .27), w: Math.max(3, Math.round(W * .016)), h: Math.round(H * .15) };
    s.br = { a: Math.round(W * .41), b: Math.round(W * .86), deck: s.sea - Math.round(H * .1), top: s.sea - Math.round(H * .38), l: Math.round(W * .3), r: W + 2 };
    s.ort = { x: Math.round(W * .345) };
    s.kiz = { x: Math.round(W * .62), y: s.sea + Math.round(H * .1) };
    s.ferries = [{ x: W * .1, y: s.sea + H * .17, v: .12, d: 1 }, { x: W * .9, y: s.sea + H * .27, v: .09, d: -1 }];
    s.boats = [{ x: W * .5, y: s.sea + H * .06, v: .05, d: -1 }];
    s.gulls = [];
    s.show = 0; s.showAt = 0;
    state = s; seed = (Date.now() >>> 0) || 3;
  }
  function mosque(cx, base, r, mins, col, lit) {
    // ana kubbe, yan yarım kubbeler, gövde ve minareler
    for (var yy = -r; yy <= 0; yy++) for (var xx = -r; xx <= r; xx++) if (xx * xx + yy * yy * 1.2 <= r * r) px(cx + xx, base - r + yy, col);
    var rs = Math.max(2, r * .6 | 0);
    [-r - rs * .6, r + rs * .6].forEach(function (o) { for (var yy = -rs; yy <= 0; yy++) for (var xx = -rs; xx <= rs; xx++) if (xx * xx + yy * yy * 1.3 <= rs * rs) px(cx + o + xx, base - rs * .6 + yy, col); });
    rect(cx - r * 1.8, base - r * .9, r * 3.6, r * .9 + 1, col);
    px(cx, base - r * 2 - 1, lit); px(cx, base - r * 2 - 2, lit);
    var spots = mins === 6 ? [-2.9, -2.2, -1.5, 1.5, 2.2, 2.9] : [-2.6, -1.7, 1.7, 2.6];
    spots.forEach(function (k, i) {
      var mx = Math.round(cx + k * r), mh = Math.round(r * (Math.abs(k) > 2 ? 2.6 : 3.1));
      for (var yy = 0; yy < mh; yy++) px(mx, base - yy, col);
      px(mx, base - mh, lit); px(mx, base - mh - 1, mul(lit, .7));
      if (t % 200 < 190 || i % 2) { px(mx - 1, base - (mh * .65 | 0), mul(lit, .8)); px(mx + 1, base - (mh * .65 | 0), mul(lit, .8)); px(mx - 1, base - (mh * .4 | 0), mul(lit, .6)); px(mx + 1, base - (mh * .4 | 0), mul(lit, .6)); }
    });
    for (var w = -r; w < r; w += 2) px(cx + w, base - 2, lit);
  }
  function drawIst() {
    var s = state, x, y, i, lightsOut = [], P = istPal(), lit = P.lit, bLit = Math.max(lit, mus ? .8 : 0);
    s.hk = (s.hk || 0) + mb * 18; // müzikte köprü renkleri vuruşla kayar
    // gökyüzü: saate ve havaya göre
    for (y = 0; y < s.sea; y++) { var k = y / s.sea, c = k < .55 ? mix(P.top, P.mid, k / .55) : mix(P.mid, P.hor, (k - .55) / .45); for (x = 0; x < W; x++) px(x, y, c); }
    if (P.sun && P.oc < .9) { var su = P.sun; glow(su.x, su.y, su.r * 5, su.c, .4 * (1 - P.oc)); if (P.oc < .6) disc(su.x, su.y, su.r, mix(su.c, [255, 255, 240], .45)); }
    if (P.star > .02) s.stars.forEach(function (st) { var a = st.b * (.5 + .5 * Math.sin(t * .07 + st.p)) * P.star; if (a > .15) bl(st.x, st.y, [255, 245, 255], a); });
    // kayan yıldız
    if (!s.shoot && P.star > .5 && rnd() < .004) s.shoot = { x: rnd() * W * .7, y: rnd() * H * .25, l: 0 };
    if (s.shoot) { var sh = s.shoot; for (i = 0; i < 6; i++) bl(sh.x - i * 1.6, sh.y - i * .5, [255, 255, 255], 1 - i / 6); sh.x += 2.2; sh.y += .7; if (++sh.l > 22) s.shoot = null; }
    if (P.moon) { var m = s.moon; glow(m.x, m.y, m.r * 4, [120, 110, 160], .25); disc(m.x, m.y, m.r, [246, 240, 215]); px(m.x - 1, m.y, [222, 215, 190]); px(m.x + 1, m.y + 1, [228, 220, 195]); }
    // bulutlar süzülür; hava kapalıysa çoğalır
    var nCl = 4 + Math.round(P.oc * 6);
    s.clouds.forEach(function (cl, ci) { cl.x += cl.v; if (cl.x - cl.w > W) cl.x = -cl.w; if (ci >= nCl) return; for (var yy = 0; yy < cl.h; yy++) for (var xx = 0; xx < cl.w; xx++) { var e = Math.abs(xx / cl.w - .5) * 2; if (e < 1 - yy / cl.h * .5) bl(cl.x + xx - cl.w / 2, cl.y + yy, P.cloud, (.55 + P.oc * .3) * (1 - e)); } });
    // Anadolu yakası
    for (x = 0; x < W; x++) for (y = s.as[x]; y < s.sea; y++) px(x, y, P.as);
    // Avrupa yakası: tepe, camiler, Galata
    for (x = 0; x < W; x++) for (y = s.eu[x]; y < s.sea; y++) px(x, y, P.eu);
    var lamp = function (c) { return mix(mul(P.bld, 1.12), c, lit); };
    s.mosques.forEach(function (mq) { mosque(mq.x, s.eu[mq.x], mq.r, mq.m, P.bld, lamp([255, 214, 140])); glow(mq.x, s.eu[mq.x] - mq.r, mq.r * 3, [255, 200, 130], .2 * lit); });
    var g = s.galata, gb = s.eu[g.x], gx = g.x - (g.w >> 1);
    rect(gx, gb - g.h, g.w, g.h, mix(mul(P.bld, .95), [34, 24, 44], lit));
    for (y = gb - g.h + 2; y < gb; y += 3) px(g.x, y, lamp([255, 200, 120]));
    rect(gx - 1, gb - g.h - 2, g.w + 2, 2, lamp([255, 214, 140])); // seyir balkonu
    for (i = 0; i <= g.w + 1; i++) { var hh = Math.round((Math.min(i, g.w + 1 - i) + 1) * 1.4); for (y = 0; y < hh; y++) px(gx - 1 + i, gb - g.h - 3 - y, P.roof); }
    if (t % 40 < 20) px(g.x, gb - g.h - 3 - Math.round(((g.w + 2) / 2 + 1) * 1.4), [255, 90, 80]);
    // pencereler titreşir; gündüz yalnızca birkaçı yanar, müzikte ritimle parlar
    s.lights.forEach(function (l) { var top = Math.min(s.eu[l.x], s.as[l.x]); if (l.y <= top) return; if (l.p / 6.28 > lit + .06) return; var a = (.65 + .35 * Math.sin(t * .03 + l.p)) * (.35 + lit * .65) + mL * .3 + mb * .2; if (a > .3) { px(l.x, l.y, mul(l.c, Math.min(1.2, a))); if (a > .75 && lit > .3) lightsOut.push([l.x, l.y, l.c, .4]); } });
    // Ortaköy Camii, köprünün Avrupa ayağında, suyun kenarında
    var o = s.ort, ob = s.sea - 1, orr = Math.max(2, Math.round(H * .022));
    rect(o.x - orr * 1.6, ob - orr * 1.4, orr * 3.2, orr * 1.4 + 1, [230, 215, 190]);
    for (y = -orr; y <= 0; y++) for (x = -orr; x <= orr; x++) if (x * x + y * y <= orr * orr) px(o.x + x, ob - orr * 1.4 + y, [210, 200, 185]);
    [-orr * 2, orr * 2].forEach(function (dx) { for (y = 0; y < orr * 4; y++) px(o.x + dx, ob - y, [240, 228, 205]); px(o.x + dx, ob - orr * 4, [255, 230, 170]); });
    for (x = -orr; x <= orr; x += 2) px(o.x + x, ob - 1, [255, 200, 120]);
    if (lit > .3) lightsOut.push([o.x, ob, [255, 230, 190], .8 * lit]);
    glow(o.x, ob - orr, orr * 3, [255, 220, 170], .18 * lit);
    // 15 Temmuz Şehitler Köprüsü: iki ayak, asma halat, renk değiştiren ışık gösterisi
    var b = s.br; if (t - s.showAt > 500) { s.show = (s.show + 1) % 4; s.showAt = t; }
    var colAt0 = function (xx, yy) {
      var u = (xx - b.l) / (b.r - b.l);
      if (s.show === 0) return hsv(u * 300 - t * 2.4 + s.hk); // gökkuşağı akışı
      if (s.show === 1) return (Math.floor(u * 24 + t * .15 + s.hk * .05) % 2) ? [255, 40, 50] : [255, 255, 255]; // kırmızı-beyaz
      if (s.show === 2) { var p = .5 + .5 * Math.sin(u * 20 - t * .2); return mix([20, 60, 255], [120, 220, 255], p); } // mavi dalga
      return mix([255, 120, 20], [255, 230, 120], .5 + .5 * Math.sin(u * 10 + t * .1)); // altın
    };
    // gündüz köprü ışıkları kapalı (çelik gri); müzik çalarken yanar, vuruşta parlar
    var colAt = function (xx, yy) { return mix([188, 192, 204], mul(colAt0(xx, yy), 1 + mb * .7 + mL * .2), bLit); };
    var cableY = function (xx) {
      if (xx < b.a) return b.deck - 1 - (b.deck - 1 - b.top) * Math.pow((xx - b.l) / (b.a - b.l), 1.6);
      if (xx > b.b) return b.deck - 1 - (b.deck - 1 - b.top) * Math.pow((b.r - xx) / (b.r - b.b), 1.6);
      var u = (xx - b.a) / (b.b - b.a); return b.top + (b.deck - 3 - b.top) * (1 - Math.pow(2 * u - 1, 2));
    };
    for (x = b.l; x < Math.min(W, b.r); x++) {
      var cy = cableY(x), lc = colAt(x, cy);
      if (x % 3 === 0) for (y = Math.ceil(cy) + 2; y < b.deck; y++) bl(x, y, lc, .3); // askı halatları
      px(x, cy, lc); px(x, cy + 1, mul(lc, .55)); ad(x, cy - 1, lc, .35 * bLit); if (x % 2 === 0 && bLit > .3) lightsOut.push([x, cy, lc, .7 * bLit]);
      px(x, b.deck, mix([150, 150, 160], [70, 60, 90], lit)); px(x, b.deck + 1, mix([110, 110, 122], [44, 38, 60], lit));
      if (x % 2 === 1) { var dc = colAt(x, b.deck); px(x, b.deck - 1, dc); if (bLit > .3) lightsOut.push([x, b.deck - 1, dc, .45 * bLit]); }
      if (x % 5 === 0 && (t + x * 3) % 60 < 30) px(x, b.deck, [255, 240, 200]); // köprüden geçen araçların farları
    }
    [b.a, b.b].forEach(function (tx) {
      var tcol = mix([172, 174, 186], [110, 96, 124], lit); for (y = b.top - 2; y < s.sea; y++) { px(tx - 1, y, tcol); px(tx + 1, y, tcol); }
      [b.top, b.top + (b.deck - b.top) * .45 | 0, b.deck - 2].forEach(function (yy) { px(tx, yy, [80, 70, 90]); });
      var tc = colAt(tx, b.top); for (y = b.top; y < b.deck; y++) { ad(tx - 1, y, tc, .55 * bLit); ad(tx + 1, y, tc, .55 * bLit); } glow(tx, (b.top + b.deck) / 2 | 0, 8, tc, (.12 + mb * .15) * bLit);
      px(tx - 1, b.top - 3, [255, 40, 40]); px(tx + 1, b.top - 3, t % 50 < 25 ? [255, 40, 40] : [90, 20, 20]);
    });
    // deniz
    for (y = s.sea; y < H; y++) { var c2 = mix(P.seaA, P.seaB, Math.pow((y - s.sea) / (H - s.sea), .7)); for (x = 0; x < W; x++) px(x, y, c2); }
    // güneşin denizdeki parıltısı
    if (P.sun && P.oc < .6) for (y = s.sea + 1; y < H; y++) for (i = 0; i < 3; i++) if (rnd() < .5) bl(P.sun.x + Math.round((rnd() - .5) * (4 + (y - s.sea) * .5)), y, mix(P.sun.c, [255, 255, 255], .5), .5 * (1 - P.oc));
    // ışıkların suda titreyen yansımaları
    lightsOut.forEach(function (l) {
      var dist = s.sea - l[1], ry = s.sea + dist * .9;
      for (var j = 0; j < 3; j++) { var yy = ry + j * 1.3, w = Math.round(Math.sin(t * .15 + yy * .9 + l[0]) * 1.3); if (yy < H) bl(l[0] + w, yy, l[2], l[3] * (.55 - j * .15)); }
    });
    var spk = mix([235, 245, 255], [120, 120, 190], lit); for (i = 0; i < W / 4; i++) { var sx = rnd() * W | 0, sy = s.sea + 1 + rnd() * (H - s.sea) | 0; bl(sx, sy, spk, .35); bl(sx + 1, sy, spk, .2); }
    // Kız Kulesi: küçük adacık, kule ve yanıp sönen fener
    var kz = s.kiz, kh = Math.round(H * .075);
    for (x = -5; x <= 5; x++) px(kz.x + x, kz.y + (Math.abs(x) > 3 ? 0 : -1), mix([96, 90, 84], [40, 34, 40], lit));
    rect(kz.x - 4, kz.y - 3, 9, 2, [215, 200, 175]);
    rect(kz.x - 1, kz.y - 3 - kh, 3, kh, [225, 210, 185]);
    for (y = 1; y < kh; y += 3) px(kz.x, kz.y - 3 - y, mix([150, 140, 130], [255, 200, 120], lit));
    px(kz.x, kz.y - 4 - kh, [200, 190, 170]); px(kz.x - 1, kz.y - 3 - kh, [200, 190, 170]); px(kz.x + 1, kz.y - 3 - kh, [200, 190, 170]);
    var beam = lit > .4 && (t % 90) < 12; if (beam) glow(kz.x, kz.y - 5 - kh, 6, [255, 240, 190], .9); px(kz.x, kz.y - 5 - kh, beam ? [255, 255, 230] : [180, 140, 80]);
    glow(kz.x, kz.y - 2, 5, [255, 210, 150], .15 * lit);
    for (i = 0; i < 4; i++) bl(kz.x + Math.round(Math.sin(t * .15 + i) * 1.2), kz.y + 1 + i * 1.4, mix([220, 210, 190], [255, 220, 160], lit), .35 - i * .07);
    // vapurlar: beyaz gövde, sarı pencereler, baca dumanı, arkasında köpük izi
    s.ferries.forEach(function (f) {
      f.x += f.v * f.d; var L = Math.max(10, Math.round(W * .065)); if (f.d > 0 && f.x > W + L) f.x = -L * 2; if (f.d < 0 && f.x < -L * 2) f.x = W + L;
      var fx = Math.round(f.x), fy = Math.round(f.y);
      for (i = 1; i < L * 1.5; i++) if (rnd() < .5) bl(fx - f.d * (L / 2 + i), fy + (rnd() < .5 ? 0 : 1), [200, 210, 240], .5 * (1 - i / (L * 1.5)));
      rect(fx - L / 2, fy - 2, L, 3, [235, 235, 240]); rect(fx - L / 2 + 1, fy + 1, L - 2, 1, [40, 40, 60]);
      rect(fx - L / 2 + 2, fy - 4, L - 4, 2, [225, 225, 232]);
      for (i = -L / 2 + 2; i < L / 2 - 1; i += 2) { px(fx + i, fy - 1, [255, 210, 120]); px(fx + i, fy - 3, [255, 220, 140]); }
      var ch = fx + Math.round(L * .1 * -f.d); rect(ch, fy - 7, 2, 3, [30, 30, 30]); px(ch, fy - 6, [230, 40, 40]); px(ch + 1, fy - 6, [230, 40, 40]);
      for (i = 0; i < 5; i++) bl(ch - f.d * i * 1.5 + Math.sin(t * .1 + i), fy - 8 - i * 1.2, [140, 130, 160], .4 - i * .07);
      px(fx + f.d * L / 2, fy - 2, [80, 255, 120]);
      for (i = 0; i < L; i += 2) bl(fx - L / 2 + i, fy + 3 + (i % 3), [255, 210, 140], .25 * lit);
    });
    s.boats.forEach(function (bt) { bt.x += bt.v * bt.d; if (bt.x < -6) bt.x = W + 6; var bx = Math.round(bt.x), by = Math.round(bt.y); rect(bx - 2, by, 5, 1, [200, 190, 170]); px(bx, by - 1, [220, 210, 190]); px(bx - 2, by - 1, [255, 40, 40]); px(bx + 2, by - 1, [40, 255, 90]); bl(bx, by + 2, [255, 60, 60], .3); });
    // martılar
    if (P.wx !== 'firtina') s.gulls = flyers(s.gulls, lit < .5 ? 5 : 3, [235, 235, 240], .2, .5);
    weatherFx(s, P.wx, s.sea, lit);
  }

  // ======================= ŞÖMİNE =======================
  var FIRE_PAL = (function () {
    var stops = [[0, [7, 4, 3]], [6, [60, 12, 6]], [12, [150, 30, 8]], [18, [215, 75, 10]], [24, [240, 130, 20]], [30, [250, 195, 60]], [36, [255, 245, 200]]], p = [];
    for (var i = 0; i <= 36; i++) for (var s = 0; s < stops.length - 1; s++) if (i >= stops[s][0] && i <= stops[s + 1][0]) { p[i] = mix(stops[s][1], stops[s + 1][1], (i - stops[s][0]) / (stops[s + 1][0] - stops[s][0])); break; }
    return p;
  })();
  function fireStep(s) {
    var fw = s.ow, fh = s.oh, f = s.fire, x, y, cool = .78 - Math.min(.3, mB * .25 + mb * .35); // müzikte alevler yükselir
    for (x = 0; x < fw; x++) f[(fh - 1) * fw + x] = 30 + (rnd() * 7 | 0);
    for (y = 1; y < fh; y++) for (x = 0; x < fw; x++) {
      var src = y * fw + x, r = rnd() * 3 | 0, dst = src - r + 1 - fw;
      if (dst >= 0 && dst < f.length) f[dst] = Math.max(0, f[src] - (r & 1) - (rnd() < cool ? 1 : 0));
    }
  }
  function initSomine() {
    var s = {};
    s.floor = Math.round(H * (land ? .74 : .66));
    s.fw = Math.round(W * (land ? .42 : .78)); s.fh = Math.round(H * (land ? .44 : .3));
    s.x0 = Math.round((W - s.fw) / 2); s.top = s.floor - s.fh;
    s.bw = Math.max(4, Math.round(s.fw * .15)); s.bh = Math.max(4, Math.round(s.fh * .2));
    s.ox = s.x0 + s.bw; s.ow = s.fw - s.bw * 2; s.oy = s.top + s.bh; s.oh = s.floor - s.oy;
    s.fire = new Uint8Array(s.ow * s.oh); s.heat = .8; s.sp = []; s.steam = [];
    s.cat = { x: Math.round(W / 2 + s.fw * .3), y: Math.round(s.floor + (H - s.floor) * .5) };
    state = s;
    for (var k = 0; k < s.oh * 2; k++) fireStep(s);
  }
  function drawSomine() {
    var s = state, fw = s.ow, fh = s.oh, f = s.fire, x, y, i;
    fireStep(s); fireStep(s);
    var sum = 0; for (x = 0; x < fw; x++) sum += f[(fh - 8) * fw + x] || 0;
    s.heat += ((sum / fw / 36) - s.heat) * .3;
    var gl = .6 + s.heat * .5 + (rnd() - .5) * .08 + mb * .18;
    var cx = W / 2, cy = s.oy + s.oh * .6;
    // duvar: desenli duvar kâğıdı, ateşin ışığı ortada
    for (y = 0; y < s.floor; y++) for (x = 0; x < W; x++) {
      var dx = (x - cx) / W, dy = (y - cy) / H, k = Math.max(.1, 1 - Math.sqrt(dx * dx * 1.3 + dy * dy) * 1.5) * gl;
      var pat = ((x + (y >> 2) * 2) % 8 === 0) || (((x >> 2) + (y >> 2)) % 6 === 0 && (x + y) % 2 === 0);
      px(x, y, mul(pat ? [58, 34, 28] : [44, 26, 22], .3 + k));
    }
    rect(0, s.floor - 3, W, 3, mul([70, 44, 30], .4 + gl * .4)); // süpürgelik
    // ahşap zemin
    for (y = s.floor; y < H; y++) for (x = 0; x < W; x++) {
      var dx2 = (x - cx) / W, dy2 = (y - s.floor) / H, k2 = Math.max(.12, 1 - Math.sqrt(dx2 * dx2 + dy2 * dy2 * 2) * 1.6) * gl;
      var plank = (y - s.floor) % 4 === 3 || (x + ((y - s.floor) >> 2) * 11) % 23 === 0;
      px(x, y, mul(plank ? [40, 24, 14] : [96, 60, 34], .25 + k2 * .8));
    }
    // kilim: kırmızı zemin, altın ve krem baklava motifleri
    var rx = Math.round(cx - s.fw * .62), rw = Math.round(s.fw * 1.24), ry = s.floor + 2, rh = Math.max(4, H - s.floor - 3);
    for (y = 0; y < rh; y++) for (x = 0; x < rw; x++) {
      var edge = y === 0 || y === rh - 1 || x === 0 || x === rw - 1, edge2 = y === 1 || y === rh - 2 || x === 1 || x === rw - 2;
      var mx = (x % 10) - 5, my = y - rh / 2, dia = Math.abs(mx) + Math.abs(my) * 1.4;
      var c = edge ? [60, 30, 20] : edge2 ? [210, 160, 70] : dia < 2.2 ? [235, 205, 150] : dia < 3.6 ? [200, 140, 50] : (x + y) % 4 === 0 ? [120, 25, 28] : [150, 32, 34];
      px(rx + x, ry + y, mul(c, .35 + gl * .55));
    }
    for (x = 1; x < rw - 1; x += 2) { px(rx + x, ry - 1, mul([220, 200, 160], .3 + gl * .4)); px(rx + x, ry + rh, mul([220, 200, 160], .3 + gl * .4)); }
    // ocak önü taşı ve tuğla çerçeve
    rect(s.x0 - 3, s.floor - 1, s.fw + 6, 2, mul([90, 80, 74], .45 + gl * .45));
    for (y = s.top; y < s.floor - 1; y++) for (x = s.x0; x < s.x0 + s.fw; x++) {
      var row = (y - s.top) / 3 | 0, off = row % 2 ? 3 : 0, mortar = (y - s.top) % 3 === 2 || (x - s.x0 + off) % 7 === 6;
      var sh = .55 + ((row * 7 + ((x - s.x0 + off) / 7 | 0) * 3) % 5) * .05, near = 1 - Math.min(1, Math.abs(x - cx) / (s.fw * .7));
      px(x, y, mortar ? mul([52, 40, 34], .5 + gl * .35) : mul([150, 60, 40], sh * (.45 + gl * .45 * (.6 + near * .5))));
    }
    // ocak ağzı ve ateş
    for (y = s.oy; y < s.floor - 1; y++) for (x = s.ox; x < s.ox + s.ow; x++) {
      var ry2 = y - s.oy, rx2 = Math.min(x - s.ox, s.ox + s.ow - 1 - x);
      if (ry2 < 3 && rx2 < 3 - ry2) continue;
      var v = f[(y - s.oy) * fw + (x - s.ox)];
      px(x, y, v > 2 ? FIRE_PAL[v] : mul([18, 10, 8], .6 + gl * .4));
    }
    var ly = s.floor - 4, lx = s.ox + 2, lw = s.ow - 4;
    rect(lx, ly, lw, 2, [70, 40, 22]); rect(lx + 2, ly + 1, lw - 4, 1, [52, 28, 16]); rect(lx + 3, ly - 2, lw - 8, 2, [86, 50, 28]);
    for (x = lx; x < lx + lw; x += 3) if (rnd() < .5) px(x, ly - 1 + (rnd() * 2 | 0), FIRE_PAL[26 + (rnd() * 10 | 0)]);
    px(lx, ly, [150, 110, 70]); px(lx + lw - 1, ly, [150, 110, 70]);
    // kıvılcımlar
    if (rnd() < .4) s.sp.push({ x: s.ox + rnd() * s.ow, y: s.oy + s.oh * .5, v: 1 });
    if (mb > .6) for (i = 0; i < 5; i++) s.sp.push({ x: s.ox + rnd() * s.ow, y: s.oy + s.oh * (.4 + rnd() * .3), v: 1 }); // vuruşta kıvılcım
    s.sp = s.sp.filter(function (p) { p.y -= .8; p.x += (rnd() - .5) * .9; p.v -= .035; if (p.y > s.oy) px(p.x, p.y, FIRE_PAL[Math.max(20, 36 * p.v | 0)]); return p.v > 0 && p.y > s.oy; });
    // raf
    var mt = s.top - 4; rect(s.x0 - 5, mt, s.fw + 10, 3, mul([120, 72, 40], .45 + gl * .45)); rect(s.x0 - 4, mt + 3, s.fw + 8, 1, mul([70, 40, 22], .45 + gl * .4));
    // raftaki mumlar
    [s.x0 - 2, s.x0 + s.fw].forEach(function (cx2, ci) {
      var ch = ci ? 6 : 4; rect(cx2, mt - ch, 2, ch, [235, 225, 205]);
      var fl = rnd() < .5 ? 1 : 0; px(cx2 + fl, mt - ch - 1, [255, 215, 100]); if (rnd() < .7) px(cx2 + fl, mt - ch - 2, [255, 150, 40]);
      glow(cx2 + 1, mt - ch - 1, 5, [255, 180, 80], .18);
    });
    // saat: gerçek saati gösterir
    var now = new Date(), hh = now.getHours(), mm = now.getMinutes(), ckx = Math.round(cx - 8), cky = mt - 9;
    rect(ckx - 1, cky - 1, 17, 8, [50, 32, 20]); rect(ckx, cky, 15, 6, [20, 14, 10]);
    var gold = [238, 185, 43]; digit(ckx + 1, cky, hh / 10 | 0, gold); digit(ckx + 4, cky, hh % 10, gold);
    if (now.getSeconds() % 2 === 0) { px(ckx + 7, cky + 1, gold); px(ckx + 7, cky + 3, gold); }
    digit(ckx + 8, cky, mm / 10 | 0, gold); digit(ckx + 11, cky, mm % 10, gold);
    // ince belli çay bardağı ve tabağı, buharı tüter
    var tx = Math.round(cx + s.fw * .3), ty = mt - 1;
    rect(tx - 3, ty, 7, 1, [200, 60, 50]);
    var glass = [[-1, -5], [0, -5], [1, -5], [-1, -4], [0, -4], [1, -4], [0, -3], [0, -2], [-1, -1], [0, -1], [1, -1]];
    glass.forEach(function (p, j) { px(tx + p[0], ty + p[1], j < 6 ? [190, 60, 25] : [160, 45, 20]); });
    px(tx - 2, ty - 5, [230, 230, 240]); px(tx + 2, ty - 5, [230, 230, 240]); px(tx - 2, ty - 6, [240, 240, 250]);
    if (t % 4 === 0) s.steam.push({ x: tx + (rnd() - .5), y: ty - 7, a: .6 });
    s.steam = s.steam.filter(function (p) { p.y -= .35; p.x += Math.sin(t * .1 + p.y) * .25; p.a -= .02; bl(p.x, p.y, [230, 230, 240], p.a); return p.a > 0; });
    // tablo: gün batımında deniz
    var fhd = Math.max(5, Math.round(Math.min(H * .14, mt - 14))), fwd = Math.round(Math.min(s.fw * .5, fhd * 1.8)), fx = Math.round(cx - fwd / 2), fy = mt - 11 - fhd;
    if (fy > 1 && fhd > 5) {
      rect(fx - 1, fy - 1, fwd + 2, fhd + 2, mul([170, 120, 50], .4 + gl * .5));
      for (y = 0; y < fhd; y++) for (x = 0; x < fwd; x++) { var u = y / fhd; px(fx + x, fy + y, mul(u < .6 ? mix([60, 40, 90], [240, 130, 70], u / .6) : mix([40, 50, 90], [20, 25, 50], (u - .6) / .4), .3 + gl * .5)); }
      disc(fx + fwd / 2 | 0, fy + (fhd * .6 | 0), Math.max(1, fhd * .18 | 0), mul([255, 200, 120], .4 + gl * .5));
      rect(fx, fy + (fhd * .6 | 0), fwd, 1, mul([255, 170, 90], .35 + gl * .4));
    }
    // kilimin üstünde kıvrılıp uyuyan kedi: nefes alır, kuyruğunun ucu oynar
    var CAT = ['..d...d.........', '.dbd.dbd........', '.dbbbbbd..dddd..', 'dbebbbebddbbbbd.', 'dbbbnbbbdbbbbbbd', '.dlllllbbbbbbbbd', '.dlllllbbbbbbbbd', '..dlllbbbbbbbbd.', '...dddddddddddd.'];
    var lk = .5 + gl * .5, CC = { d: mul([45, 40, 46], lk), b: mul([150, 138, 128], lk), l: mul([232, 220, 200], lk), e: [40, 34, 40], n: mul([235, 140, 150], lk) };
    var sc = Math.max(1, Math.round(H / 55)), ct = s.cat, cw = CAT[0].length * sc, chh = CAT.length * sc, ox = ct.x - (cw >> 1), oy = ct.y - (chh >> 1);
    var breath = Math.sin(t * .05) > .3;
    for (y = 0; y < CAT.length; y++) for (x = 0; x < CAT[y].length; x++) {
      var ch = CAT[y].charAt(x); if (ch === '.') continue;
      var yy2 = y; if (breath && x >= 9 && y <= 3) yy2 -= .5; // sırtı nefesle kabarır
      rect(ox + x * sc, oy + Math.round(yy2 * sc), sc, sc, CC[ch]);
    }
    var tail = Math.round(Math.sin(t * .07) * 1.2);
    rect(ox + 15 * sc, oy + 7 * sc + tail * sc, sc, sc, CC.d); rect(ox + 16 * sc, oy + 6 * sc + tail * sc, sc, sc, CC.b); rect(ox + 16 * sc, oy + 5 * sc + tail * 2 * sc, sc, sc, CC.d);
    if (t % 140 < 30) { var zz = (t % 140) / 30; bl(ox + 2 * sc, oy - 2 - zz * 5, [240, 240, 255], 1 - zz); bl(ox + 3 * sc, oy - 3 - zz * 5, [240, 240, 255], 1 - zz); } // uyku "z"si
  }

  // ======================= KARLI GECE =======================
  function initKar() {
    seed = 7; var s = { stars: [], flakes: [], houses: [], trees: [] }, i, x;
    for (i = 0; i < W * H / 50; i++) s.stars.push({ x: rnd() * W | 0, y: rnd() * H * .55 | 0, p: rnd() * 6.28, b: .3 + rnd() * .7 });
    s.hillB = []; s.hillF = [];
    for (x = 0; x < W; x++) { s.hillB[x] = H * .6 + Math.sin(x * .04 + 1) * H * .07 + Math.sin(x * .11) * H * .02; s.hillF[x] = H * .78 + Math.sin(x * .03 + 3) * H * .045; }
    var n = Math.max(2, Math.round(W / 55));
    for (i = 0; i < n; i++) s.houses.push({ x: Math.round(W * (i + .5) / n + (rnd() - .5) * 12), w: 11 + (rnd() * 5 | 0), h: 7 + (rnd() * 3 | 0), p: rnd() * 6 });
    for (i = 0; i < W / 7; i++) s.trees.push({ x: rnd() * W | 0, h: 6 + (rnd() * 8 | 0), back: rnd() < .55 });
    for (i = 0; i < W * H / 70; i++) s.flakes.push({ x: rnd() * W, y: rnd() * H, s: .12 + rnd() * .45, d: rnd() * 6.28 });
    s.moon = { x: Math.round(W * .2), y: Math.round(H * .17), r: Math.max(3, Math.round(Math.min(W, H) * .065)) };
    s.clouds = []; for (i = 0; i < 4; i++) s.clouds.push({ x: rnd() * W, y: H * (.06 + rnd() * .25), w: W * (.15 + rnd() * .15), h: 3 + rnd() * 3, v: .03 + rnd() * .04 });
    s.lamp = { x: Math.round(W * .74) }; s.snowman = { x: Math.round(W * .58) };
    s.wind = 0; s.windT = 0; s.smoke = [];
    state = s; seed = (Date.now() >>> 0) || 5;
  }
  function tree(x, base, h, snow, dark) {
    for (var yy = 0; yy < h; yy++) { var w = Math.round((yy % 4 + 1 + yy / 4) * .6); for (var xx = -w; xx <= w; xx++) px(x + xx, base - h + yy, (yy % 4 === 0 && Math.abs(xx) >= w - 1) ? snow : dark); }
    px(x, base - h - 1, snow); px(x, base, [50, 30, 20]);
  }
  function drawKar() {
    var s = state, x, y, i;
    for (y = 0; y < H; y++) { var c = mix([3, 6, 22], [34, 48, 92], Math.pow(y / H, 1.3)); for (x = 0; x < W; x++) px(x, y, c); }
    s.stars.forEach(function (st) { var a = st.b * (.5 + .5 * Math.sin(t * .08 + st.p)); if (a > .15) { bl(st.x, st.y, [255, 250, 230], a); if (a > .85) { bl(st.x - 1, st.y, [150, 160, 210], .4); bl(st.x + 1, st.y, [150, 160, 210], .4); bl(st.x, st.y - 1, [150, 160, 210], .4); bl(st.x, st.y + 1, [150, 160, 210], .4); } } });
    if (!s.shoot && rnd() < .005) s.shoot = { x: W * (.3 + rnd() * .6), y: rnd() * H * .2, l: 0 };
    if (s.shoot) { var sh = s.shoot; for (i = 0; i < 7; i++) bl(sh.x + i * 1.6, sh.y - i * .6, [255, 255, 255], 1 - i / 7); sh.x -= 2.4; sh.y += .9; if (++sh.l > 20) s.shoot = null; }
    var m = s.moon; glow(m.x, m.y, m.r * 4, [150, 170, 230], .25); disc(m.x, m.y, m.r, [245, 244, 228]); px(m.x - 1, m.y - 1, [220, 220, 205]); px(m.x + 2, m.y + 1, [225, 225, 210]); px(m.x, m.y + 2, [228, 228, 212]);
    s.clouds.forEach(function (cl) { cl.x += cl.v + s.wind * .05; if (cl.x - cl.w > W) cl.x = -cl.w; for (var yy = 0; yy < cl.h; yy++) for (var xx = 0; xx < cl.w; xx++) { var e = Math.abs(xx / cl.w - .5) * 2; if (e < 1 - yy / cl.h * .5) bl(cl.x + xx - cl.w / 2, cl.y + yy, [70, 80, 120], .5 * (1 - e)); } });
    // tepeler, ağaçlar
    for (x = 0; x < W; x++) for (y = s.hillB[x] | 0; y < H; y++) px(x, y, y - s.hillB[x] < 1 ? [235, 240, 255] : mix([160, 175, 210], [130, 145, 185], (y - s.hillB[x]) / H * 3));
    s.trees.forEach(function (tr) { if (tr.back) tree(tr.x, s.hillB[tr.x] | 0, tr.h, [225, 232, 250], [18, 46, 42]); });
    for (x = 0; x < W; x++) for (y = s.hillF[x] | 0; y < H; y++) px(x, y, y - s.hillF[x] < 1 ? [255, 255, 255] : mix([220, 228, 246], [175, 188, 222], (y - s.hillF[x]) / (H - s.hillF[x] + 1)));
    // evler: karlı çatı, ışığı açılıp kapanan pencereler, rüzgârda kıvrılan baca dumanı
    s.houses.forEach(function (h, hi) {
      var base = s.hillF[Math.min(W - 1, Math.max(0, h.x + (h.w >> 1)))] | 0, x0 = h.x, y0 = base - h.h;
      rect(x0, y0, h.w, h.h, [70, 46, 38]); for (y = y0 + 1; y < base; y += 2) for (x = x0; x < x0 + h.w; x += 1) if ((x + y) % 5 === 0) px(x, y, [60, 38, 32]);
      for (var r = 0; r <= (h.w >> 1) + 1; r++) for (var xx = x0 - 1 + r; xx <= x0 + h.w - r; xx++) px(xx, y0 - r, r === 0 || xx <= x0 + r || xx >= x0 + h.w - r - 1 ? [250, 252, 255] : [120, 56, 48]);
      var on1 = Math.sin(t * .008 + h.p) > -.6, on2 = Math.sin(t * .006 + h.p * 2) > -.3;
      [[x0 + 2, on1], [x0 + h.w - 4, on2]].forEach(function (w) { rect(w[0], y0 + 2, 2, 2, w[1] ? [255, 205, 110] : [40, 30, 34]); if (w[1]) { glow(w[0] + 1, y0 + 3, 4, [255, 190, 90], .25 + mb * .3); for (var k = 0; k < 4; k++) bl(w[0] + (k % 2), base + 1 + (k >> 1), [255, 210, 140], .3); } });
      rect(x0 + (h.w >> 1) - 1, base - 4, 3, 4, [90, 50, 30]); px(x0 + (h.w >> 1) + 1, base - 2, [220, 180, 80]);
      var chx = x0 + h.w - 3, chy = y0 - (h.w >> 1) + 1; rect(chx, chy, 2, 3, [80, 50, 44]); px(chx, chy - 1, [250, 252, 255]); px(chx + 1, chy - 1, [250, 252, 255]);
      if (t % 5 === hi % 5) s.smoke.push({ x: chx + 1, y: chy - 2, a: .5 });
    });
    s.smoke = s.smoke.filter(function (p) { p.y -= .3; p.x += .15 + s.wind * .25 + Math.sin(t * .05 + p.y) * .15; p.a -= .008; bl(p.x, p.y, [170, 175, 200], p.a); bl(p.x + 1, p.y, [170, 175, 200], p.a * .5); return p.a > 0; });
    s.trees.forEach(function (tr) { if (!tr.back) tree(tr.x, (s.hillF[tr.x] | 0) + 3, tr.h + 3, [245, 248, 255], [14, 40, 34]); });
    // kardan adam: atkı rüzgârda dalgalanır
    var sm = s.snowman, sb = (s.hillF[sm.x] | 0) + 3;
    disc(sm.x, sb - 4, 4, [250, 252, 255]); disc(sm.x, sb - 10, 3, [245, 248, 255]); disc(sm.x, sb - 15, 2, [245, 248, 255]);
    px(sm.x - 1, sb - 16, [20, 20, 30]); px(sm.x + 1, sb - 16, [20, 20, 30]); px(sm.x + 1, sb - 15, [255, 140, 40]); px(sm.x + 2, sb - 15, [255, 140, 40]);
    px(sm.x, sb - 10, [20, 20, 30]); px(sm.x, sb - 8, [20, 20, 30]);
    rect(sm.x - 2, sb - 13, 5, 1, [200, 30, 40]); var sc = Math.sin(t * .2) > 0 ? 1 : 0; px(sm.x - 3, sb - 13 + sc, [200, 30, 40]); px(sm.x - 4, sb - 12 + sc, [200, 30, 40]);
    rect(sm.x - 2, sb - 19, 5, 1, [30, 30, 36]); rect(sm.x - 1, sb - 22, 3, 3, [30, 30, 36]);
    for (i = 0; i < 4; i++) { px(sm.x - 4 - i, sb - 10 - i, [90, 60, 40]); px(sm.x + 4 + i, sb - 10 - i, [90, 60, 40]); }
    // sokak lambası: ışık konisi içinde kar parlar
    var lp = s.lamp, lb = (s.hillF[lp.x] | 0) + 2, lh = Math.round(H * .22);
    for (y = 0; y < lh; y++) px(lp.x, lb - y, [40, 42, 54]);
    rect(lp.x - 1, lb - lh - 1, 3, 2, [50, 52, 64]); px(lp.x, lb - lh + 1, [255, 230, 160]);
    for (y = 0; y < lh; y++) { var wv = y * .45; for (x = -wv; x <= wv; x++) bl(lp.x + x, lb - lh + 2 + y, [255, 220, 150], .12 * (1 - y / lh)); }
    glow(lp.x, lb - lh + 1, 6 + Math.round(mb * 3), [255, 210, 130], .5 + mb * .4);
    // çit
    for (x = 0; x < W * .35; x++) { var fb = (s.hillF[x] | 0) + 4; if (x % 4 === 0) { px(x, fb - 1, [90, 64, 44]); px(x, fb - 2, [90, 64, 44]); px(x, fb - 3, [250, 252, 255]); } px(x, fb - 2, [74, 52, 36]); }
    // rüzgâr ara sıra eser, kar savrulur
    if (t - s.windT > 300) { s.windT = t; s.windTarget = rnd() < .4 ? (rnd() - .3) * 3 : 0; }
    s.wind += ((s.windTarget || 0) - s.wind) * .01;
    s.flakes.forEach(function (fl) {
      fl.y += fl.s * (1 + mL * .7); fl.x += Math.sin(t * .03 + fl.d) * .15 + (s.wind + mb * 1.2) * fl.s;
      if (fl.y >= H) { fl.y = -1; fl.x = rnd() * W; } if (fl.x < 0) fl.x += W; if (fl.x >= W) fl.x -= W;
      var inLight = Math.abs(fl.x - lp.x) < (fl.y - (lb - lh)) * .45 && fl.y > lb - lh && fl.y < lb;
      bl(fl.x, fl.y, inLight ? [255, 235, 180] : [255, 255, 255], fl.s > .4 ? 1 : fl.s > .25 ? .8 : .5);
    });
  }

  // ======================= KAPADOKYA: sabah balonları =======================
  var BAL_COLS = [[[230, 60, 50], [250, 200, 60]], [[40, 110, 220], [245, 245, 250]], [[250, 140, 40], [180, 40, 120]], [[60, 180, 90], [250, 230, 80]], [[200, 50, 150], [90, 60, 200]], [[245, 210, 60], [230, 80, 40]], [[30, 170, 190], [240, 240, 240]], [[150, 60, 200], [250, 150, 60]]];
  function newBal(s, any) {
    var z = .25 + rnd() * .75, c = BAL_COLS[rnd() * BAL_COLS.length | 0];
    return { x: rnd() * W, y: any ? H * (.05 + rnd() * .6) : s.gr + rnd() * (H - s.gr) * .6, z: z, vy: .02 + rnd() * .03, vx: (rnd() - .4) * .04, c1: c[0], c2: c[1], pat: rnd() * 3 | 0, fl: 0 };
  }
  function initKap() {
    seed = 41; var s = { ch: [], bal: [], birds: [] }, i, x;
    s.gr = Math.round(H * (land ? .6 : .64));
    s.mtn = []; s.rid = [];
    for (x = 0; x < W; x++) {
      var u = x / W, pk = Math.max(0, 1 - Math.abs(u - .74) * 3.2);
      s.mtn[x] = Math.round(s.gr - H * (.08 + pk * pk * .22 + Math.sin(x * .07) * .008));
      s.rid[x] = Math.round(s.gr - H * (.04 + Math.sin(x * .05 + 1) * .02 + Math.sin(x * .13) * .008));
    }
    for (i = 0; i < Math.round(W / 8); i++) { var near = rnd(); s.ch.push({ x: rnd() * W | 0, base: Math.round(s.gr + (H - s.gr) * (.05 + near * .95)), h: Math.round(H * (.05 + near * .2) * (.7 + rnd() * .5)), w: Math.round(W * (.01 + near * .028) * (.7 + rnd() * .5)) + 2, cap: rnd() < .75, win: rnd() < .6 ? 1 + (rnd() * 3 | 0) : 0, p: rnd() * 6 }); }
    s.ch.sort(function (a, b) { return a.base - b.base; });
    for (i = 0; i < 8 + W / 25; i++) s.bal.push(newBal(s, true));
    s.sun = { x: Math.round(W * .28), y: s.mtn[Math.round(W * .28)] - 1 };
    state = s; seed = (Date.now() >>> 0) || 9;
  }
  function balloon(b) {
    var r = Math.max(1.5, H * .075 * b.z), cx = Math.round(b.x), cy = Math.round(b.y), yy, xx, top = -Math.round(r), bot = Math.round(r * 1.25);
    for (yy = top; yy <= bot; yy++) {
      var hw = Math.round(yy <= 0 ? Math.sqrt(Math.max(0, r * r - yy * yy)) : r * Math.pow(1 - yy / (bot + 1), .75));
      for (xx = -hw; xx <= hw; xx++) {
        var c, seg = Math.floor((xx / (hw + .5) + 1) * 3);
        if (b.pat === 0) c = seg % 2 ? b.c1 : b.c2;
        else if (b.pat === 1) c = Math.floor((yy - top) / Math.max(1, r * .5)) % 2 ? b.c1 : b.c2;
        else c = Math.abs(xx) < hw * .35 ? b.c2 : b.c1;
        px(cx + xx, cy + yy, mul(c, .7 + .45 * ((xx / (hw + 1)) * .5 + .5))); // güneş sağdan vurur
      }
    }
    var by = cy + bot + Math.max(1, Math.round(r * .4)), bw = Math.max(1, Math.round(r * .28));
    if (r > 3) for (yy = cy + bot; yy < by; yy++) { px(cx - bw, yy, [90, 70, 50]); px(cx + bw, yy, [90, 70, 50]); }
    rect(cx - bw, by, bw * 2 + 1, Math.max(1, Math.round(r * .3)), [120, 80, 45]);
    if (b.fl > 0) { glow(cx, cy + bot, Math.max(2, Math.round(r * .7)), [255, 170, 60], .8 * Math.min(1, b.fl / 6)); px(cx, cy + bot, [255, 240, 180]); }
  }
  function chimney(c) {
    var base = c.base, h = c.h, w = c.w, yy, xx;
    for (yy = 0; yy < h; yy++) {
      var hw = Math.round(w * (.28 + .72 * Math.pow(yy / h, 1.4)));
      for (xx = -hw; xx <= hw; xx++) { var col = mix([176, 130, 98], [240, 208, 168], (xx / (hw + .5)) * .5 + .5); if ((xx + yy * 3 + c.x) % 9 === 0) col = mul(col, .92); px(c.x + xx, base - h + yy, col); }
    }
    if (c.cap) { var cw = Math.max(1, Math.round(w * .5)), chh = Math.max(1, Math.round(w * .3)); for (yy = -chh; yy <= 0; yy++) { var hw2 = Math.round(cw * Math.sqrt(1 - (yy * yy) / ((chh + 1) * (chh + 1)))); for (xx = -hw2; xx <= hw2; xx++) px(c.x + xx, base - h + yy, xx < 0 ? [96, 62, 44] : [132, 88, 62]); } }
    for (var wi = 0; wi < c.win; wi++) { var wy = base - Math.round(h * (.22 + wi * .2)), wx = c.x + (wi % 2 ? 1 : -1) * Math.max(1, Math.round(w * .25)); px(wx, wy, [70, 40, 30]); px(wx, wy - 1, [70, 40, 30]); if (Math.sin(t * .01 + c.p + wi) > .3) bl(wx, wy, [255, 190, 100], .8); }
  }
  function drawKap() {
    var s = state, x, y, i;
    for (y = 0; y < s.gr; y++) { var k = y / s.gr, c = k < .5 ? mix([62, 84, 150], [196, 140, 170], k / .5) : mix([196, 140, 170], [255, 196, 140], (k - .5) / .5); for (x = 0; x < W; x++) px(x, y, c); }
    var su = s.sun, sr = Math.max(3, Math.round(H * .055));
    glow(su.x, su.y, sr * 6, [255, 190, 120], .35 + mL * .3 + mb * .2); disc(su.x, su.y, sr, [255, 236, 190]);
    for (i = 0; i < 3; i++) { var cy2 = H * (.1 + i * .09), off = (t * .03 * (i + 1) + i * 70) % (W + 90) - 45; for (x = 0; x < W * .4; x++) bl(off + x, cy2 + Math.sin(x * .2) * .8, [255, 214, 205], .3 * Math.sin(x / (W * .4) * Math.PI)); }
    // Erciyes (karlı tepe) ve sırtlar
    for (x = 0; x < W; x++) for (y = s.mtn[x]; y < s.gr; y++) px(x, y, y - s.mtn[x] < 2 && s.mtn[x] < s.gr - H * .18 ? [248, 232, 236] : mix([176, 134, 154], [150, 112, 128], (y - s.mtn[x]) / (H * .25)));
    for (x = 0; x < W; x++) for (y = s.rid[x]; y < s.gr + 2; y++) px(x, y, mix([206, 154, 126], [186, 136, 110], (y - s.rid[x]) / 6));
    for (y = s.gr; y < H; y++) { var c3 = mix([216, 168, 122], [168, 116, 82], (y - s.gr) / (H - s.gr)); for (x = 0; x < W; x++) px(x, y, (x * 7 + y * 13) % 29 === 0 ? mul(c3, .9) : c3); }
    // balonlar yükselir; arada brülör yanar, müzikte vuruşla birlikte ateşlenir
    s.bal.forEach(function (b, bi) {
      if (b.fl > 0) b.fl--; else if (rnd() < .006 || (mb > .6 && rnd() < .45)) b.fl = 8 + (rnd() * 8 | 0);
      b.y -= (b.vy + (b.fl > 0 ? .035 : 0)) * b.z * 1.5; b.x += b.vx * b.z * 2 + .008;
      if (b.y < -H * .2 || b.x > W + 12 || b.x < -12) s.bal[bi] = newBal(s, false);
    });
    s.bal.sort(function (a, b) { return a.z - b.z; });
    s.bal.forEach(function (b) { if (b.z < .6) balloon(b); });
    s.ch.forEach(chimney);
    s.bal.forEach(function (b) { if (b.z >= .6) balloon(b); });
    s.birds = flyers(s.birds, 3, [70, 50, 60], .1, .35);
  }

  // ======================= KARADENİZ YAYLASI: sisli sabah =======================
  function initYayla() {
    seed = 81; var s = { lay: [], trees: [], houses: [], flowers: [], fog: [], cows: [], birds: [], smoke: [] }, i, x, L;
    var base = [.36, .47, .58, .7], amp = [.12, .1, .08, .05];
    for (L = 0; L < 4; L++) { var pr = [], ph = rnd() * 6; for (x = 0; x < W; x++) pr[x] = Math.round(H * (base[L] - amp[L] * (.6 * Math.sin(x * (.018 + L * .006) + ph) + .3 * Math.sin(x * (.05 + L * .01) + ph * 2) + .1 * Math.sin(x * .2 + L)))); s.lay.push(pr); }
    for (i = 0; i < W / 2.2; i++) { var lyr = 1 + (rnd() * 3 | 0), tx = rnd() * W | 0; s.trees.push({ l: lyr, x: tx, h: Math.round((3 + rnd() * 4) * (1 + lyr * .35)), dy: Math.round(rnd() * (lyr === 3 ? 4 : 8)) }); }
    s.trees.sort(function (a, b) { return a.l - b.l || a.dy - b.dy; });
    [.2, .34, .56, .68].forEach(function (u, k) { s.houses.push({ x: Math.round(W * u + (rnd() - .5) * 8), w: 9 + (rnd() * 5 | 0), h: 5 + (rnd() * 2 | 0), roof: k % 2 ? [150, 156, 164] : [170, 60, 50] }); });
    s.mead = Math.round(H * .84);
    for (i = 0; i < W * .9; i++) s.flowers.push({ x: rnd() * W, y: s.mead + 2 + rnd() * (H - s.mead - 2), c: [[250, 230, 90], [200, 120, 230], [255, 255, 255], [240, 90, 110]][rnd() * 4 | 0], p: rnd() * 6 });
    for (i = 0; i < 8; i++) s.fog.push({ y: H * (.33 + (i % 4) * .1 + rnd() * .04), x: rnd() * W, w: W * (.4 + rnd() * .4), v: .02 + rnd() * .04, a: .25 + rnd() * .2 });
    for (i = 0; i < 2; i++) s.cows.push({ x: Math.round(W * (.4 + i * .3)), y: Math.round(s.mead + 3 + i * 3), d: i ? -1 : 1, p: rnd() * 6 });
    s.fall = Math.round(W * .86);
    state = s; seed = (Date.now() >>> 0) || 11;
  }
  function pine(x, base, h, c) { for (var yy = 0; yy < h; yy++) { var w = Math.round((yy / h) * h * .32); for (var xx = -w; xx <= w; xx++) px(x + xx, base - h + yy, c); } px(x, base, mul(c, .7)); }
  function drawYayla() {
    var s = state, x, y, i, L;
    var LC = [[132, 160, 170], [92, 132, 118], [62, 112, 78], [52, 104, 58]], FOG = [214, 226, 228];
    for (y = 0; y < H; y++) { var c = mix([150, 182, 206], [222, 232, 232], Math.min(1, y / (H * .5))); for (x = 0; x < W; x++) px(x, y, c); }
    glow(Math.round(W * .24), Math.round(H * .14), Math.round(H * .25), [255, 250, 225], .4 + mL * .2);
    for (L = 0; L < 4; L++) {
      var pr = s.lay[L], fogK = [.45, .28, .12, 0][L];
      for (x = 0; x < W; x++) for (y = pr[x]; y < H; y++) { var col = mix(LC[L], mul(LC[L], .8), Math.min(1, (y - pr[x]) / (H * .3))); px(x, y, mix(col, FOG, fogK)); }
      if (L === 1) {
        // çay bahçesi: yamaçta yeşil sıralar
        for (x = Math.round(W * .04); x < Math.round(W * .38); x++) for (y = pr[x] + 2; y < pr[x] + Math.round(H * .1); y++) { var row = (y - pr[x] + Math.round(x * .15)) % 3; if (row === 0) px(x, y, mix([96, 170, 70], FOG, .2)); else if (row === 1) px(x, y, mix([70, 138, 56], FOG, .2)); }
        // şelale
        var fx = s.fall, ft = pr[fx], fb = s.lay[3][fx];
        for (y = ft; y < fb; y++) for (i = 0; i < 3; i++) px(fx + i, y, ((Math.round(y - t * .9) + i * 2) % 4 + 4) % 4 < 2 ? [235, 245, 250] : [170, 205, 225]);
        glow(fx + 1, fb, 5, [255, 255, 255], .5); for (i = 0; i < 4; i++) bl(fx - 2 + rnd() * 7, fb - rnd() * 3, [255, 255, 255], .6);
      }
      if (L > 0) s.trees.forEach(function (tr) { if (tr.l === L) pine(tr.x, s.lay[L][tr.x] + tr.dy, tr.h, mix([22, 60, 34], FOG, fogK * .9)); });
      if (L === 3) s.houses.forEach(function (hs) {
        // ahşap yayla evi, sac çatı, bacadan duman
        var bse = s.lay[3][Math.min(W - 1, Math.max(0, hs.x + (hs.w >> 1)))] + 2, x0 = hs.x, y0 = bse - hs.h;
        rect(x0, y0, hs.w, hs.h, [96, 60, 38]); for (y = y0 + 1; y < bse; y += 2) for (x = x0; x < x0 + hs.w; x++) px(x, y, [80, 50, 32]);
        for (var r = 0; r <= (hs.w >> 1) + 1; r++) for (var xx = x0 - 2 + r; xx <= x0 + hs.w + 1 - r; xx++) px(xx, y0 - r, r === 0 ? mul(hs.roof, .8) : (xx + r) % 3 === 0 ? mul(hs.roof, 1.12) : hs.roof);
        rect(x0 + 2, y0 + 1, 2, 2, [210, 200, 150]); rect(x0 + hs.w - 4, y0 + 1, 2, 2, [40, 34, 30]); rect(x0 + (hs.w >> 1), bse - 3, 2, 3, [56, 34, 22]);
        var chx = x0 + hs.w - 3, chy = y0 - (hs.w >> 1) + 1; rect(chx, chy, 2, 3, [110, 100, 96]);
        if (t % 6 === 0 || (mb > .6 && t % 2 === 0)) s.smoke.push({ x: chx + 1, y: chy - 1, a: .55 });
      });
      // katmanların arasında sis süzülür
      s.fog.forEach(function (f, fi) { if (fi % 4 !== L) return; f.x += f.v; if (f.x > W + f.w) f.x = -f.w * .2; for (var yy = -3; yy <= 3; yy++) for (var xx = 0; xx < f.w; xx++) bl(f.x - f.w + xx, f.y + yy + Math.sin(xx * .05 + t * .01) * 1.5, FOG, f.a * Math.sin(xx / f.w * Math.PI) * (1 - Math.abs(yy) / 4)); });
    }
    s.smoke = s.smoke.filter(function (p) { p.y -= .25; p.x += .2 + Math.sin(t * .04 + p.y) * .15; p.a -= .007; bl(p.x, p.y, [200, 205, 210], p.a); bl(p.x + 1, p.y, [200, 205, 210], p.a * .5); return p.a > 0; });
    // ön çayır: çimen ve rüzgârda sallanan çiçekler
    for (y = s.mead; y < H; y++) for (x = 0; x < W; x++) px(x, y, mix([86, 156, 70], [58, 120, 50], (y - s.mead) / (H - s.mead)));
    for (x = 0; x < W; x += 2) { var sw = Math.round(Math.sin(t * .05 + x * .3) * (1 + mL)); px(x + sw, s.mead - 1, [100, 170, 76]); px(x, s.mead, [70, 140, 60]); }
    s.flowers.forEach(function (f) { var sw2 = Math.sin(t * .04 + f.p) * (.6 + mL * 1.4); px(f.x + sw2, f.y, f.c); px(f.x, f.y + 1, [60, 120, 50]); });
    s.cows.forEach(function (cw) {
      // otlayan inek: başı iner kalkar, kuyruğu sallanır
      var gz = Math.sin(t * .02 + cw.p) > 0, d = cw.d, x0 = cw.x, y0 = cw.y;
      rect(x0 - 3, y0 - 3, 7, 3, [245, 245, 240]); px(x0 - 1, y0 - 3, [30, 30, 30]); px(x0, y0 - 2, [30, 30, 30]); px(x0 + 2, y0 - 3, [30, 30, 30]); px(x0 - 2, y0 - 1, [30, 30, 30]);
      [-3, -1, 1, 3].forEach(function (lx) { px(x0 + lx, y0, [60, 50, 44]); });
      var hx2 = x0 + d * 4, hy = y0 - (gz ? 1 : 3); px(hx2, hy, [245, 245, 240]); px(hx2 + d, hy, [235, 180, 170]); px(hx2, hy - 1, [60, 50, 44]);
      px(x0 - d * 4, y0 - 3 + (Math.sin(t * .2 + cw.p) > 0 ? 0 : 1), [60, 50, 44]);
    });
    if (mb > .8 && s.birds.length < 8) for (i = 0; i < 3; i++) s.birds.push({ x: -2 - i * 4, y: H * (.12 + rnd() * .15), v: .4 + rnd() * .2, p: rnd() * 6 });
    s.birds = flyers(s.birds, 3, [50, 60, 70], .08, .3);
  }

  // ======================= YAĞMURLU PENCERE =======================
  function initYag() {
    seed = 51; var s = { bok: [], drops: [], slide: [], cars: [], steam: [], bld: [] }, i, x;
    s.x0 = Math.round(W * (land ? .2 : .12)); s.x1 = Math.round(W * (land ? .8 : .88));
    s.y0 = Math.round(H * .07); s.y1 = Math.round(H * (land ? .72 : .66));
    s.mx = Math.round((s.x0 + s.x1) / 2); s.my = Math.round(s.y0 + (s.y1 - s.y0) * .42);
    for (x = s.x0; x < s.x1;) { var bw = 6 + (rnd() * 12 | 0); s.bld.push({ x: x, w: bw, h: Math.round((s.y1 - s.y0) * (.25 + rnd() * .5)), c: 20 + rnd() * 12 }); x += bw; }
    var cs = [[255, 200, 110], [255, 150, 80], [255, 90, 90], [120, 200, 255], [255, 230, 180], [180, 255, 200]];
    for (i = 0; i < 24 + W / 6; i++) s.bok.push({ x: s.x0 + rnd() * (s.x1 - s.x0), y: s.y0 + (s.y1 - s.y0) * (.3 + rnd() * .65), r: 2 + rnd() * 4, c: cs[rnd() * cs.length | 0], p: rnd() * 6, b: rnd() });
    for (i = 0; i < (s.x1 - s.x0) * (s.y1 - s.y0) / 12; i++) s.drops.push({ x: s.x0 + rnd() * (s.x1 - s.x0), y: s.y0 + rnd() * (s.y1 - s.y0), a: .2 + rnd() * .5 });
    s.flash = 0; state = s; seed = (Date.now() >>> 0) || 13;
  }
  function drawYag() {
    var s = state, x, y, i, x0 = s.x0, x1 = s.x1, y0 = s.y0, y1 = s.y1;
    var fl = s.flash > 0 ? (s.flash > 4 ? .55 : s.flash * .1) : 0;
    // oda: sol alttaki masa lambasının sıcak ışığı
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) { var dx = (x - W * .1) / W, dy = (y - H * .9) / H, k = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) * 1.5); px(x, y, mix(mix([30, 32, 46], [90, 95, 125], fl), [140, 92, 56], k * .5)); }
    // dışarısı: yağmurlu gece şehri, bulanık ışıklar (müzikte ritimle parlar)
    for (y = y0; y < y1; y++) { var c = mix(mix([14, 18, 36], [46, 44, 66], (y - y0) / (y1 - y0)), [190, 200, 235], fl); for (x = x0; x < x1; x++) px(x, y, c); }
    s.bld.forEach(function (b) { rect(b.x, y1 - b.h, Math.min(b.w, x1 - b.x), b.h, mix([b.c, b.c, b.c + 10], [130, 135, 165], fl)); });
    s.bok.forEach(function (o) { var bb = mus ? band(o.b) : 0, pulse = .55 + .25 * Math.sin(t * .02 + o.p) + bb * .7; glow(o.x, o.y, Math.round(o.r * (1 + bb * .5)), o.c, .32 * pulse); });
    if (rnd() < .03 + mL * .05) { var right = rnd() < .5; s.cars.push({ x: right ? x0 - 4 : x1 + 4, d: right ? 1 : -1, v: .4 + rnd() * .4, y: y1 - 2 - (right ? 0 : 1) }); }
    s.cars = s.cars.filter(function (cr) { cr.x += cr.d * cr.v * (1 + mL); var col = cr.d > 0 ? [255, 60, 50] : [255, 245, 220]; glow(cr.x, cr.y, 3, col, .5); glow(cr.x - cr.d * 3, cr.y, 3, col, .35); return cr.x > x0 - 6 && cr.x < x1 + 6; });
    for (i = 0; i < (x1 - x0) / 2; i++) { var rx = x0 + rnd() * (x1 - x0), ry = y0 + rnd() * (y1 - y0); bl(rx, ry, [150, 160, 200], .22); bl(rx - .3, ry - 1, [150, 160, 200], .12); }
    // camdaki damlalar ve aşağı kayan damlalar
    s.drops.forEach(function (d) { ad(d.x, d.y, [140, 150, 190], d.a * .32); });
    if (rnd() < .08 + mb * .6) s.slide.push({ x: x0 + 2 + rnd() * (x1 - x0 - 4), y: y0 + rnd() * (y1 - y0) * .5, v: .15 + rnd() * .45, tr: [] });
    s.slide = s.slide.filter(function (d) { d.y += d.v * (.5 + rnd()); d.x += (rnd() - .5) * .3; d.tr.push([d.x, d.y]); if (d.tr.length > 16) d.tr.shift(); d.tr.forEach(function (p, j) { ad(p[0], p[1], [120, 130, 170], .14 * j / d.tr.length); }); ad(d.x, d.y, [210, 220, 255], .55); ad(d.x + 1, d.y, [150, 160, 210], .25); ad(d.x, d.y + 1, [150, 160, 210], .3); return d.y < y1; });
    // ahşap çerçeve, kayıt, perdeler
    var wood = [96, 64, 40], woodL = [130, 88, 54];
    rect(x0 - 3, y0 - 3, x1 - x0 + 6, 3, wood); rect(x0 - 3, y0, 3, y1 - y0, wood); rect(x1, y0, 3, y1 - y0, wood);
    rect(s.mx - 1, y0, 2, y1 - y0, wood); rect(x0, s.my - 1, x1 - x0, 2, wood);
    rect(x0 - 7, y1, x1 - x0 + 14, 3, woodL); rect(x0 - 7, y1 + 3, x1 - x0 + 14, 1, [70, 46, 30]);
    var cw = Math.round(W * .08);
    [x0 - 3 - cw, x1 + 3].forEach(function (cx0) { for (x = 0; x < cw; x++) for (y = 0; y < y1 + 6; y++) { var fold = .75 + .25 * Math.sin((x + Math.sin(y * .05 + t * .01) * 1.2) * 1.1); px(cx0 + x, y, mul([120, 38, 52], fold * (1 + fl * .6))); } });
    // pervazdaki saksı ve buharı tüten kupa
    var pX = x0 + Math.round((x1 - x0) * .15), pY = y1 - 1;
    rect(pX - 3, pY - 4, 7, 4, [176, 92, 60]); rect(pX - 4, pY - 5, 9, 1, [196, 108, 70]);
    for (i = 0; i < 9; i++) { var ang = -Math.PI / 2 + (i - 4) * .33, len = 4 + (i % 3) * 2, sw = Math.sin(t * .03 + i) * .3; for (var r2 = 1; r2 < len; r2++) px(pX + Math.cos(ang + sw * .2) * r2, pY - 5 + Math.sin(ang) * r2, i % 2 ? [70, 150, 70] : [50, 120, 56]); }
    var mX = x1 - Math.round((x1 - x0) * .18), mY = y1 - 1;
    rect(mX - 2, mY - 5, 5, 5, [230, 226, 216]); px(mX + 3, mY - 4, [230, 226, 216]); px(mX + 4, mY - 3, [230, 226, 216]); px(mX + 3, mY - 2, [230, 226, 216]); rect(mX - 1, mY - 5, 3, 1, [90, 54, 30]);
    if (t % 4 === 0) s.steam.push({ x: mX + (rnd() - .5), y: mY - 7, a: .5 });
    s.steam = s.steam.filter(function (p) { p.y -= .3; p.x += Math.sin(t * .1 + p.y) * .25; p.a -= .018; bl(p.x, p.y, [230, 230, 240], p.a); return p.a > 0; });
    glow(Math.round(W * .06), Math.round(H * .86), Math.round(H * .18), [255, 190, 110], .22 + mb * .15);
    if (s.flash <= 0 && rnd() < .0025) s.flash = 7; if (s.flash > 0) s.flash--;
  }

  // ======================= AKVARYUM =======================
  var FISH = [{ c1: [255, 130, 30], c2: [255, 255, 255], st: 1, s: 1 }, { c1: [40, 90, 230], c2: [255, 220, 40], st: 2, s: 1.15 }, { c1: [255, 220, 40], c2: [255, 240, 120], st: 0, s: .95 }, { c1: [220, 225, 235], c2: [30, 30, 40], st: 1, s: 1.2, tall: 1 }, { c1: [240, 90, 140], c2: [255, 200, 220], st: 3, s: .8 }];
  function initAkv() {
    seed = 61; var s = { fish: [], bub: [], weed: [], coral: [], peb: [], neon: [] }, i, x;
    s.sand = []; for (x = 0; x < W; x++) s.sand[x] = Math.round(H * .85 + Math.sin(x * .06) * H * .025 + Math.sin(x * .17) * H * .01);
    for (i = 0; i < W / 9; i++) s.weed.push({ x: rnd() * W | 0, h: Math.round(H * (.18 + rnd() * .35)), p: rnd() * 6, c: rnd() < .5 ? [40, 160, 80] : [100, 175, 60] });
    var cc = [[255, 110, 120], [255, 160, 80], [200, 90, 220]];
    var branch = function (x2, y2, a, len, dep, c) { for (var k = 0; k < len; k++) { x2 += Math.cos(a); y2 += Math.sin(a); s.coral.push([Math.round(x2), Math.round(y2), c]); } if (dep > 0) { branch(x2, y2, a - .5 - rnd() * .3, len * .7, dep - 1, c); branch(x2, y2, a + .5 + rnd() * .3, len * .7, dep - 1, c); } };
    [.12, .45, .9].forEach(function (u, k) { var bx = Math.min(W - 1, Math.round(W * u)); branch(bx, s.sand[bx], -Math.PI / 2, H * .07, 3, cc[k]); });
    for (i = 0; i < W * .6; i++) { x = rnd() * W | 0; s.peb.push([x, s.sand[x] + 1 + (rnd() * (H - s.sand[x]) | 0), [[150, 140, 130], [200, 180, 150], [120, 110, 110], [230, 210, 170]][rnd() * 4 | 0]]); }
    for (i = 0; i < 6; i++) s.fish.push({ k: FISH[i % FISH.length], x: rnd() * W, by: H * (.15 + rnd() * .55), d: rnd() < .5 ? 1 : -1, v: .15 + rnd() * .2, p: rnd() * 6 });
    s.school = { x: W * .3, y: H * .35, d: 1 }; for (i = 0; i < 9; i++) s.neon.push({ ox: (rnd() - .5) * W * .12, oy: (rnd() - .5) * H * .1, p: rnd() * 6 });
    s.chest = { x: Math.round(W * .72), t: 0 }; s.bubbler = Math.round(W * .2); s.crab = { x: W * .55, d: 1 };
    state = s; seed = (Date.now() >>> 0) || 17;
  }
  function fishDraw(cx, cy, L, k, d, p) {
    var hh = Math.max(2, Math.round(L * (k.tall ? .75 : .42))), xx, yy; cx = Math.round(cx); cy = Math.round(cy);
    for (xx = 0; xx < L; xx++) {
      var u = xx / Math.max(1, L - 1), hw = Math.round(hh * .5 * Math.sin(Math.PI * (u * .88 + .1)));
      for (yy = -hw; yy <= hw; yy++) {
        var c = k.c1;
        if (k.st === 1 && (Math.abs(u - .3) < .08 || Math.abs(u - .64) < .08)) c = k.c2;
        if (k.st === 3 && yy > 0) c = k.c2;
        px(cx + d * (L / 2 - xx), cy + yy, mul(c, 1.08 - (yy + hw) / (2 * hw + 1) * .35));
      }
    }
    var tw = Math.round(Math.sin(t * .4 + p)), tl = Math.max(2, Math.round(L * .35)), tc = k.st === 2 ? k.c2 : mul(k.c1, .85);
    for (xx = 0; xx < tl; xx++) { var th = Math.round((xx + 1) * hh * .55 / tl); for (yy = -th; yy <= th; yy++) px(cx - d * (L / 2 + xx), cy + yy + (xx > tl / 2 ? tw : 0), tc); }
    px(cx + d * (L / 2 - Math.max(1, Math.round(L * .18))), cy - (hh >> 2), [20, 20, 30]);
  }
  function drawAkv() {
    var s = state, x, y, ray = .2 + mL * .35;
    for (y = 0; y < H; y++) { var c = mix([44, 150, 196], [8, 38, 80], Math.pow(y / H, .9)); for (x = 0; x < W; x++) { var r = Math.pow(Math.max(0, Math.sin((x + y * .45) * .11 + t * .015 + Math.sin(x * .03) * .6)), 8) * (1 - y / H) * ray; px(x, y, r > .01 ? mix(c, [230, 250, 255], r) : c); } }
    for (x = 0; x < W; x++) { bl(x, 0, [200, 240, 255], .7); if (Math.sin(x * .5 + t * .1) > .3) bl(x, 1, [200, 240, 255], .5); }
    // kum, ışık oyunları, çakıl
    for (x = 0; x < W; x++) for (y = s.sand[x]; y < H; y++) { var c2 = mix([214, 194, 146], [170, 150, 110], (y - s.sand[x]) / (H - s.sand[x] + 1)); if (Math.sin(x * .45 + t * .05) * Math.sin(y * .9 - t * .04) > .72) c2 = mix(c2, [255, 250, 220], .4); px(x, y, c2); }
    s.peb.forEach(function (p) { px(p[0], p[1], p[2]); });
    // yosunlar dalgalanır
    s.weed.forEach(function (w) { var b = s.sand[w.x]; for (var k = 0; k < w.h; k++) { var off = Math.sin(t * .04 + k * .25 + w.p) * k * .12 * (1 + mL * .6); px(w.x + off, b - k, k % 3 ? w.c : mul(w.c, .8)); if (k % 4 === 2) px(w.x + off + 1, b - k, mul(w.c, 1.1)); } });
    s.coral.forEach(function (p) { px(p[0], p[1], p[2]); px(p[0] + 1, p[1], mul(p[2], .8)); });
    // hazine sandığı: arada açılır, kabarcık çıkar
    var ch = s.chest, cb = s.sand[Math.min(W - 1, ch.x)] + 1; ch.t++; var open = (ch.t % 420) > 360 || mb > .85;
    rect(ch.x - 5, cb - 5, 11, 5, [120, 70, 30]); rect(ch.x - 5, cb - 3, 11, 1, [230, 180, 60]); px(ch.x, cb - 2, [255, 220, 90]);
    if (open) { rect(ch.x - 5, cb - 9, 11, 2, [140, 84, 38]); glow(ch.x, cb - 6, 5, [255, 210, 80], .45); if (rnd() < .5) s.bub.push({ x: ch.x + (rnd() - .5) * 8, y: cb - 6, r: rnd() < .3 ? 2 : 1, v: .3 + rnd() * .3, p: rnd() * 6 }); }
    else rect(ch.x - 5, cb - 7, 11, 2, [140, 84, 38]);
    // balıklar; müzik açıkken hızlanır
    s.fish.forEach(function (f) {
      var L = Math.max(5, Math.round(H * .1 * f.k.s)); f.x += f.v * f.d * (1 + mL * 1.2 + mb);
      if ((f.d > 0 && f.x > W + L * 2) || (f.d < 0 && f.x < -L * 2) || rnd() < .0015) { f.d = -f.d; f.by = H * (.15 + rnd() * .55); }
      fishDraw(f.x, f.by + Math.sin(t * .02 + f.p) * H * .03, L, f.k, f.d, f.p);
    });
    var sc = s.school; sc.x += .35 * sc.d * (1 + mL); if (sc.x > W * 1.15) sc.d = -1; if (sc.x < -W * .15) sc.d = 1;
    s.neon.forEach(function (n) { var nx = sc.x + n.ox + Math.sin(t * .05 + n.p) * 1.5, ny = sc.y + n.oy + Math.sin(t * .03 + n.p) * 2; px(nx, ny, [60, 200, 255]); px(nx - sc.d, ny, [230, 60, 70]); px(nx - 2 * sc.d, ny, [200, 50, 60]); });
    // kabarcık makinesi; vuruşta fışkırır
    var bx0 = s.bubbler, by0 = s.sand[bx0]; rect(bx0 - 1, by0 - 2, 3, 2, [80, 80, 90]);
    if (rnd() < .45 + mb * 2) s.bub.push({ x: bx0 + (rnd() - .5) * 2, y: by0 - 3, r: rnd() < .25 ? 2 : 1, v: .35 + rnd() * .35, p: rnd() * 6 });
    s.bub = s.bub.filter(function (b) { b.y -= b.v; b.x += Math.sin(t * .1 + b.p) * .25; if (b.r > 1) { bl(b.x - 1, b.y, [220, 245, 255], .6); bl(b.x + 1, b.y, [220, 245, 255], .6); bl(b.x, b.y - 1, [220, 245, 255], .6); bl(b.x, b.y + 1, [220, 245, 255], .4); px(b.x - 1, b.y - 1, [255, 255, 255]); } else bl(b.x, b.y, [230, 248, 255], .75); return b.y > 1; });
    // kum üstünde yan yan yürüyen yengeç
    var cr = s.crab; cr.x += .08 * cr.d; if (cr.x > W * .9 || cr.x < W * .1 || rnd() < .003) cr.d = -cr.d;
    var crx = Math.round(cr.x), cry = s.sand[Math.max(0, Math.min(W - 1, crx))] - 1, lg = (t >> 2) % 2;
    rect(crx - 2, cry - 2, 5, 2, [220, 60, 40]); px(crx - 1, cry - 3, [30, 30, 30]); px(crx + 1, cry - 3, [30, 30, 30]); px(crx - 3, cry - 3, [240, 80, 50]); px(crx + 3, cry - 3, [240, 80, 50]);
    px(crx - 2 - lg, cry, [200, 50, 30]); px(crx + 2 + lg, cry, [200, 50, 30]);
  }

  // ======================= UZAY =======================
  function noiseField(cell) {
    var gw = Math.ceil(W / cell) + 2, gh = Math.ceil(H / cell) + 2, g = [], f = new Float32Array(W * H), i, x, y;
    for (i = 0; i < gw * gh; i++) g.push(rnd());
    var sm = function (v) { return v * v * (3 - 2 * v); };
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var gx = x / cell, gy = y / cell, ix = gx | 0, iy = gy | 0, fx = sm(gx - ix), fy = sm(gy - iy);
      var a = g[iy * gw + ix], b = g[iy * gw + ix + 1], c = g[(iy + 1) * gw + ix], d = g[(iy + 1) * gw + ix + 1];
      f[y * W + x] = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }
    return f;
  }
  function initUzay() {
    seed = 71; var s = { st: [], gal: [] }, i;
    var n1 = noiseField(28), n2 = noiseField(12), n3 = noiseField(40);
    s.neb = new Float32Array(W * H * 3);
    for (i = 0; i < W * H; i++) {
      var v = Math.max(0, n1[i] * .6 + n2[i] * .4 - .5) * 2.4, h = n3[i];
      var c = h < .5 ? mix([120, 40, 160], [220, 70, 140], h * 2) : mix([220, 70, 140], [30, 150, 170], (h - .5) * 2);
      s.neb[i * 3] = c[0] * v; s.neb[i * 3 + 1] = c[1] * v; s.neb[i * 3 + 2] = c[2] * v;
    }
    [[W * H / 45, .03, .5], [W * H / 110, .09, .75], [W * H / 260, .24, 1]].forEach(function (L) { for (var k = 0; k < L[0]; k++) s.st.push({ x: rnd() * W, y: rnd() * H, v: L[1], b: L[2] * (.5 + rnd() * .5), p: rnd() * 6, c: rnd() < .15 ? [255, 210, 160] : rnd() < .2 ? [170, 200, 255] : [255, 255, 255] }); });
    s.pl = { x: Math.round(W * (land ? .72 : .62)), y: Math.round(H * (land ? .6 : .66)), r: Math.round(Math.min(W, H) * (land ? .26 : .22)) };
    s.gx = W * (land ? .18 : .25); s.gy = H * .22;
    for (i = 0; i < 260; i++) { var arm = i % 2, k2 = rnd(), a = k2 * 7 + arm * Math.PI, rr = k2 * Math.min(W, H) * .12; s.gal.push([s.gx + Math.cos(a) * rr + (rnd() - .5) * 2, s.gy + Math.sin(a) * rr * .45 + (rnd() - .5) * 1.5, (1 - k2) * .7 + .2]); }
    s.comet = null; s.ship = null; state = s; seed = (Date.now() >>> 0) || 19;
  }
  function drawUzay() {
    var s = state, x, y, i, pulse = .8 + .2 * Math.sin(t * .01) + mL * .6 + mb * .3, P = s.pl, R = P.r;
    for (i = 0, y = 0; y < H; y++) for (x = 0; x < W; x++, i++) px(x, y, [4 + s.neb[i * 3] * pulse, 6 + s.neb[i * 3 + 1] * pulse, 16 + s.neb[i * 3 + 2] * pulse]);
    s.gal.forEach(function (g) { bl(g[0], g[1], [230, 220, 255], g[2] * (.7 + .3 * Math.sin(t * .02 + g[0]))); });
    glow(Math.round(s.gx), Math.round(s.gy), 4, [255, 240, 220], .5);
    // yıldızlar: üç katman kayar; vuruşta ışık hızına geçer
    var warp = 1 + mb * 9 + mL * 2;
    s.st.forEach(function (st) {
      st.x -= st.v * warp; if (st.x < 0) { st.x += W; st.y = rnd() * H; }
      var a = st.b * (.65 + .35 * Math.sin(t * .06 + st.p)); bl(st.x, st.y, st.c, a);
      if (warp > 2.5 && st.v > .05) for (var k = 1; k < Math.min(12, st.v * warp * 4); k++) bl(st.x + k, st.y, st.c, a * (1 - k / 12) * .6);
    });
    // halkalı gezegen: arka halka, gezegen, ön halka; ay yörüngede döner
    var tilt = -.22, ca = Math.cos(tilt), sa = Math.sin(tilt);
    var ring = function (front) {
      for (y = Math.round(P.y - R * 1.2); y <= P.y + R * 1.2; y++) for (x = Math.round(P.x - R * 2.2); x <= P.x + R * 2.2; x++) {
        var dx = x - P.x, dy = y - P.y, u = dx * ca + dy * sa, v = -dx * sa + dy * ca, rr = Math.sqrt(u * u + (v / .3) * (v / .3)) / R;
        if (rr < 1.35 || rr > 2.1 || (v >= 0) !== front) continue;
        if (!front && dx * dx + dy * dy < R * R) continue;
        var bnd = .55 + .45 * Math.sin(rr * 38), sp = mus ? band((rr - 1.35) / .75) * .5 : 0;
        bl(x, y, mix([200, 180, 150], [250, 235, 210], bnd), (.55 + sp) * (rr > 1.75 && rr < 1.82 ? .25 : 1));
      }
    };
    var ma = t * .008, mx = P.x + Math.cos(ma) * R * 2.6, my = P.y + Math.sin(ma) * R * .7, behind = Math.sin(ma) < 0, mr = Math.max(2, Math.round(R * .13));
    var moon = function () { for (var yy = -mr; yy <= mr; yy++) for (var xx = -mr; xx <= mr; xx++) if (xx * xx + yy * yy <= mr * mr) px(mx + xx, my + yy, mul([200, 196, 190], Math.max(.25, (-xx * .7 - yy * .3) / mr * .6 + .55))); };
    if (behind) moon();
    ring(false);
    for (y = -R; y <= R; y++) for (x = -R; x <= R; x++) {
      var d2 = x * x + y * y; if (d2 > R * R) continue;
      var nx = x / R, ny = y / R, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), lon = Math.atan2(nx, nz) + t * .004;
      var b2 = Math.sin(ny * 11 + Math.sin(lon * 3 + ny * 4) * .6), col = b2 > .5 ? [232, 200, 160] : b2 > 0 ? [200, 148, 108] : b2 > -.5 ? [176, 112, 82] : [240, 222, 196];
      var sh = Math.max(.07, -nx * .62 - ny * .3 + nz * .72);
      px(P.x + x, P.y + y, mul(col, sh)); if (d2 > R * R * .88) ad(P.x + x, P.y + y, [120, 150, 255], .25 * sh + .05);
    }
    ring(true);
    if (!behind) moon();
    // kuyruklu yıldız ve geçen uzay gemisi
    if (!s.comet && rnd() < .003) s.comet = { x: W + 5, y: rnd() * H * .4, vx: -1.4 - rnd(), vy: .4 + rnd() * .3 };
    if (s.comet) { var cm = s.comet; cm.x += cm.vx; cm.y += cm.vy; for (i = 0; i < 18; i++) bl(cm.x - cm.vx * i * .8, cm.y - cm.vy * i * .8, [180, 230, 255], .8 * (1 - i / 18)); glow(cm.x, cm.y, 3, [220, 245, 255], .8); if (cm.x < -20 || cm.y > H + 10) s.comet = null; }
    if (!s.ship && rnd() < .0015) s.ship = { x: -10, y: H * (.15 + rnd() * .3) };
    if (s.ship) { var sp2 = s.ship; sp2.x += .5; var sx = Math.round(sp2.x), sy = Math.round(sp2.y); rect(sx - 3, sy, 7, 2, [190, 195, 210]); rect(sx - 1, sy - 1, 3, 1, [120, 200, 255]); px(sx + 4, sy, [210, 215, 225]); px(sx - 4, sy - 1, [150, 150, 160]); px(sx - 4, sy + 2, [150, 150, 160]); glow(sx - 5, sy + 1, 3, [255, 140, 60], .6 + rnd() * .3); if (t % 30 < 15) px(sx, sy + 2, [255, 60, 60]); if (sp2.x > W + 10) s.ship = null; }
  }

  var SCENES = { istanbul: [initIst, drawIst, 70], kapadokya: [initKap, drawKap, 70], yayla: [initYayla, drawYayla, 70], somine: [initSomine, drawSomine, 65], yagmur: [initYag, drawYag, 65], kar: [initKar, drawKar, 70], akvaryum: [initAkv, drawAkv, 65], uzay: [initUzay, drawUzay, 65] };

  function size() {
    var box = cv.parentNode, bw = box.clientWidth || innerWidth, bh = box.clientHeight || innerHeight;
    var lite = document.documentElement.classList.contains('lite');
    var cell = Math.max(bw, bh) / (lite ? 150 : 176), nw = Math.max(48, Math.round(bw / cell)), nh = Math.max(48, Math.round(bh / cell));
    land = nw >= nh;
    if (nw !== W || nh !== H || !img) { W = nw; H = nh; cv.width = W; cv.height = H; img = ctx.createImageData(W, H); D = img.data; SCENES[scene][0](); }
    var grid = box.querySelector('.scn-grid'); if (grid) grid.style.backgroundSize = (bw / W) + 'px ' + (bh / H) + 'px';
  }
  function frame() { t++; musStep(); SCENES[scene][1](); ctx.putImageData(img, 0, 0); }
  function loop(now) {
    if (!run) return; requestAnimationFrame(loop);
    var lite = document.documentElement.classList.contains('lite'), step = SCENES[scene][2] * (lite ? 1.5 : 1);
    if (document.hidden || now - last < step) return; last = now; frame();
  }
  return {
    init: function (canvas) { cv = canvas; ctx = cv.getContext('2d'); window.addEventListener('resize', function () { if (run) size(); }); },
    start: function () { if (run) return; run = true; img = null; size(); frame(); requestAnimationFrame(loop); },
    stop: function () { run = false; },
    set: function (name) { if (!SCENES[name]) return; scene = name; img = null; if (run) { size(); frame(); } },
    get: function () { return scene; },
    list: Object.keys(SCENES),
    // saat ve hava: { now: () => Date, kod: WMO hava kodu, hour: deneme için sabit saat }
    env: function (o) { for (var k in o) env[k] = o[k]; },
    // müzik: () => ({ level, bass, band(u) }) ya da null; kick(): bas vuruşu
    music: function (fn) { musFn = fn; },
    kick: function (v) { mb = Math.max(mb, v || 1); },
    _test: function (w, h, name, n) { W = w; H = h; land = w >= h; D = new Uint8ClampedArray(w * h * 4); scene = name; SCENES[name][0](); for (var i = 0; i < n; i++) { t++; musStep(); SCENES[name][1](); } return D; }
  };
})();
