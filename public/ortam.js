// RAHA Kumanda — sessiz sahne videoları için ortam sesleri.
// Hiçbir ses dosyası yok: hepsi tablette Web Audio ile anlık üretilir (gürültü + süzgeç + rastgele olaylar).
// Kullanım: Ortam.baslat('somine', ctx, 0.6) · Ortam.ses(0.4) · Ortam.durdur()
(function () {
  let ctx = null, ana = null, tur = '', parcalar = [], zamanlayici = null, noiseBuf = {};

  // 4 sn'lik döngüsel gürültü (beyaz / pembe / kahverengi)
  function gurultu(tip) {
    if (noiseBuf[tip]) return noiseBuf[tip];
    const n = ctx.sampleRate * 4, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, son = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (tip === 'beyaz') d[i] = w * .5;
      else if (tip === 'pembe') {
        b0 = .99886 * b0 + w * .0555179; b1 = .99332 * b1 + w * .0750759; b2 = .969 * b2 + w * .153852;
        b3 = .8665 * b3 + w * .3104856; b4 = .55 * b4 + w * .5329522; b5 = -.7616 * b5 - w * .016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * .5362) * .11; b6 = w * .115926;
      } else { son = (son + .02 * w) / 1.02; d[i] = son * 3.5; }
    }
    // döngü dikişi duyulmasın diye uçlar yumuşatılır
    const k = 2000; for (let i = 0; i < k; i++) { const t = i / k; d[n - k + i] = d[n - k + i] * (1 - t) + d[i] * t; }
    return (noiseBuf[tip] = b);
  }
  function kaynak(tip) { const s = ctx.createBufferSource(); s.buffer = gurultu(tip); s.loop = true; s.loopStart = Math.random(); s.start(); parcalar.push(s); return s; }
  function suzgec(t, f, q) { const x = ctx.createBiquadFilter(); x.type = t; x.frequency.value = f; if (q) x.Q.value = q; return x; }
  function kazanc(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
  function zincir(...n) { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; }
  // yavaşça dalgalanan ses düzeyi (rüzgâr, dalga)
  function salinim(param, alt, ust, sure) {
    const t = ctx.currentTime; param.cancelScheduledValues(t);
    let at = t; param.setValueAtTime(param.value, t);
    for (let i = 0; i < 40; i++) { at += sure * (.7 + Math.random() * .6); param.linearRampToValueAtTime(alt + Math.random() * (ust - alt), at); }
  }
  // kısa olay: süzgeçten geçen gürültü patlaması (çıtırtı, damla)
  function patlama(t, f, q, sure, v, tip = 'beyaz') {
    const s = ctx.createBufferSource(); s.buffer = gurultu(tip); const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .002); g.gain.exponentialRampToValueAtTime(.0005, t + sure);
    zincir(s, suzgec('bandpass', f, q), g, ana); s.start(t, Math.random() * 3, sure + .05);
  }
  // kabarcık: yukarı kayan kısa ton
  function kabarcik(t) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = 250 + Math.random() * 500, s = .03 + Math.random() * .05;
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (2 + Math.random()), t + s);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05 + Math.random() * .05, t + .005); g.gain.exponentialRampToValueAtTime(.0005, t + s);
    zincir(o, g, ana); o.start(t); o.stop(t + s + .02);
  }
  // uzak kuş cıvıltısı
  function kus(t) {
    const n = 2 + Math.floor(Math.random() * 4), f = 2600 + Math.random() * 1500;
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), a = t + i * (.09 + Math.random() * .05);
      o.frequency.setValueAtTime(f, a); o.frequency.exponentialRampToValueAtTime(f * (1.2 + Math.random() * .4), a + .06);
      g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.012, a + .01); g.gain.exponentialRampToValueAtTime(.0003, a + .08);
      zincir(o, g, ana); o.start(a); o.stop(a + .1);
    }
  }
  // geçen araba: yükselip alçalan uğultu
  function araba(t) {
    const s = ctx.createBufferSource(); s.buffer = gurultu('kahve'); const g = ctx.createGain(), f = suzgec('lowpass', 300 + Math.random() * 400), d = 3 + Math.random() * 3;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.18 + Math.random() * .15, t + d * .5); g.gain.linearRampToValueAtTime(0, t + d);
    zincir(s, f, g, ana); s.start(t, Math.random() * 2, d + .1);
  }

  // türlerin ses düzeyini birbirine eşitler (ölçülen ortalama düzeye göre)
  const DUZEY = { somine: 1.3, deniz: 2.6, sehir: 1.6, ruzgar: 6, akvaryum: 2.3 };
  const TURLER = {
    somine() { // alçak alev uğultusu + çıtırtılar + ara sıra patlama
      zincir(kaynak('kahve'), suzgec('lowpass', 380), kazanc(.55), ana);
      zincir(kaynak('pembe'), suzgec('bandpass', 1200, .7), kazanc(.025), ana);
      return () => {
        const t = ctx.currentTime + .05;
        for (let i = 0; i < 3; i++) if (Math.random() < .55) patlama(t + Math.random() * .1, 1800 + Math.random() * 4000, 1.5, .01 + Math.random() * .03, .25 + Math.random() * .35);
        if (Math.random() < .03) patlama(t, 600 + Math.random() * 600, .8, .08, .6);
      };
    },
    deniz() { // dalga: yavaş kabarıp çekilen gürültü + köpük hışırtısı
      const g = kazanc(.2), g2 = kazanc(.02);
      zincir(kaynak('pembe'), suzgec('lowpass', 900), g, ana); salinim(g.gain, .06, .55, 3.5);
      zincir(kaynak('beyaz'), suzgec('highpass', 3000), g2, ana); salinim(g2.gain, 0, .05, 3.5);
      return () => { if (ctx.currentTime % 120 < .2) { salinim(g.gain, .06, .55, 3.5); salinim(g2.gain, 0, .05, 3.5); } };
    },
    sehir() { // gece şehir: uzak trafik uğultusu + geçen arabalar
      zincir(kaynak('kahve'), suzgec('lowpass', 220), kazanc(.45), ana);
      zincir(kaynak('pembe'), suzgec('bandpass', 700, .5), kazanc(.02), ana);
      return () => { if (Math.random() < .012) araba(ctx.currentTime + .05); };
    },
    ruzgar() { // açık arazide rüzgâr + uzaktan kuşlar
      const g = kazanc(.15), f = suzgec('bandpass', 500, .6);
      zincir(kaynak('pembe'), f, g, ana); salinim(g.gain, .04, .3, 4); salinim(f.frequency, 250, 900, 5);
      return () => {
        if (Math.random() < .006) kus(ctx.currentTime + .05);
        if (ctx.currentTime % 150 < .2) { salinim(g.gain, .04, .3, 4); salinim(f.frequency, 250, 900, 5); }
      };
    },
    akvaryum() { // pompa uğultusu + su şırıltısı + kabarcıklar
      zincir(kaynak('kahve'), suzgec('lowpass', 140), kazanc(.35), ana);
      zincir(kaynak('beyaz'), suzgec('bandpass', 2200, .8), kazanc(.03), ana);
      return () => { const t = ctx.currentTime + .05; for (let i = 0; i < 2; i++) if (Math.random() < .5) kabarcik(t + Math.random() * .1); };
    },
  };

  function durdur() {
    clearInterval(zamanlayici); zamanlayici = null;
    parcalar.forEach(p => { try { p.stop(); } catch {} }); parcalar = [];
    if (ana) { const g = ana; try { g.gain.setTargetAtTime(0, ctx.currentTime, .15); } catch {} setTimeout(() => { try { g.disconnect(); } catch {} }, 600); }
    ana = null; tur = '';
  }
  function baslat(yeni, actx, vol) {
    if (!TURLER[yeni]) { durdur(); return false; }
    if (tur === yeni && ana && ctx === actx) { ses(vol); return true; }
    durdur(); ctx = actx; tur = yeni;
    ana = ctx.createGain(); ana.gain.value = 0; ana.connect(ctx.destination);
    const adim = TURLER[yeni]();
    ana.gain.setTargetAtTime(vol * DUZEY[yeni], ctx.currentTime, .6); // yumuşak giriş
    zamanlayici = setInterval(() => { if (ana && !document.hidden) adim(); }, 100);
    return true;
  }
  function ses(v) { if (ana) ana.gain.setTargetAtTime(v * (DUZEY[tur] || 1), ctx.currentTime, .1); }
  // video adından ortam türü
  function turBul(ad) {
    ad = String(ad || '').toLocaleLowerCase('tr');
    if (/şömine|somine|ateş|kamp/.test(ad)) return 'somine';
    if (/deniz|sahil|dalga|okyanus/.test(ad)) return 'deniz';
    if (/istanbul|şehir|sehir|gece/.test(ad)) return 'sehir';
    if (/kapadokya|rüzgar|rüzgâr|dağ|çöl/.test(ad)) return 'ruzgar';
    if (/akvaryum|balık|sualtı/.test(ad)) return 'akvaryum';
    return '';
  }
  window.Ortam = { baslat, durdur, ses, turBul, get tur() { return tur; } };
})();
