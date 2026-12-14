// Kumanda'daki uygulama kısayollarının ikonları (64x64, kendi çizimimiz).
// Oyunlar ikon yerine Steam mağazasındaki kendi kapak resmiyle görünür.
(function () {
  let n = 0;
  const id = () => 'mk' + (++n);
  // ---- Tek renk gradyan tarzı: her ikon kendi renginin açık→koyu geçişi, üstünde beyaz logo ----
  const hex = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const v = parseInt(h, 16); return [v >> 16 & 255, v >> 8 & 255, v & 255]; };
  const karis = (a, b, t) => { const x = hex(a), y = hex(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const parlak = c => { const [r, g, b] = hex(c); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
  const RENK = { chrome: '#2f7cf6', edge: '#1b8ae0', tiktok: '#ff2e63', spotify: '#1db954', netflix: '#e50914', yt_music: '#ff1f3d', photoshop: '#1f8fff', chatgpt: '#10a37f', capcut: '#3d3d46', epic: '#3a4150', obs: '#45455a', steam: '#1b6fb3', monitor_off: '#3f3f46', calculator: '#525c6c', rockstar: '#f5a10a', explorer: '#f5a623', settings: '#64748b', instagram: '#d62976', firefox: '#ff6a1a' };
  let aktifAnahtar = '';
  const anaRenk = (g) => RENK[aktifAnahtar] || g[g.length - 1];
  // logo içindeki renkleri beyaza / oyuk (koyu ton) rengine çevirir; katman değişince ton değişir ki şekiller birbirinden ayrılsın
  function beyazla(ic, g, koyu, beyaz = '#fff') {
    const gs = g.map(c => c.toLowerCase());
    let son = null, cikti = beyaz;
    const sinif = c => { if (c.startsWith('url')) return 'c'; const k = c.toLowerCase(); if (gs.includes(k) || gs.includes(k.length === 4 ? '#' + k.slice(1).split('').map(x => x + x).join('') : k)) return 'h'; const L = parlak(c); return L > .8 ? 'w' : 'c'; };
    return ic.replace(/(fill|stroke)="(#[0-9a-fA-F]{3,6}|url\(#[^)]+\))"/g, (m, a, c) => {
      const s2 = sinif(c);
      if (s2 === 'h') cikti = koyu;
      else if (son !== null && s2 !== son && son !== 'h') cikti = cikti === beyaz ? koyu : beyaz;
      else if (son === 'h') cikti = beyaz;
      son = s2; return `${a}="${cikti}"`;
    });
  }
  const kare = (g, ic, ekstra = '') => {
    const T = window.markaTema, i = id();
    if (T) { // premium: koyu cam zemin, logo temanın gradyanında
      const lg = `url(#${i}g)`, oy = '#15161a';
      const ic2 = aktifAnahtar === 'muzik' ? ic.replace(/fill="#fff"/g, `fill="${lg}"`) : beyazla(ic, g, oy, lg).replace(/color="#fff"/g, `color="${T[0]}"`);
      return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2e2f36"/><stop offset="1" stop-color="#15161a"/></linearGradient><linearGradient id="${i}g" gradientUnits="userSpaceOnUse" x1="12" y1="10" x2="52" y2="54">${T.map((c, k) => `<stop offset="${k / (T.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient>${ekstra}</defs><rect width="64" height="64" rx="16" fill="url(#${i})"/><rect x=".75" y=".75" width="62.5" height="62.5" rx="15.3" fill="none" stroke="rgba(255,255,255,.13)" stroke-width="1.5"/><path d="M16 1h32" stroke="rgba(255,255,255,.22)" stroke-width="1.2" stroke-linecap="round"/>${ic2}</svg>`;
    }
    const b = anaRenk(g), ac = karis(b, '#ffffff', .3), ko = karis(b, '#000000', .28), oy = karis(b, '#000000', .38);
    const ic2 = aktifAnahtar === 'muzik' ? ic : beyazla(ic, g, oy);
    const stops = aktifAnahtar === 'muzik' ? g.map((c, k) => `<stop offset="${k / (g.length - 1)}" stop-color="${c}"/>`).join('') : `<stop offset="0" stop-color="${ac}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${ko}"/>`;
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="${i}" x1="0" y1="0" x2="1" y2="1">${stops}</linearGradient>${ekstra}</defs><rect width="64" height="64" rx="16" fill="url(#${i})"/><rect x="1" y="1" width="62" height="62" rx="15" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="1.5"/>${ic2}</svg>`;
  };
  const harf = (t, s = 30, c = '#fff', w = 900) => `<text x="32" y="${32 + s * .36}" text-anchor="middle" font-family="Montserrat,Segoe UI,sans-serif" font-weight="${w}" font-size="${s}" fill="${c}" letter-spacing="-1">${t}</text>`;
  const dilim = (cx, cy, r, a0, a1, c) => {
    const p = a => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return `<path d="M${cx} ${cy}L${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}Z" fill="${c}"/>`;
  };
  const cizgi = (d, w = 3.4, c = '#fff') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  // sistem kısayolları: ikonlar.js çizgisi, renkli zemin üzerinde beyaz
  const sis = (g, ad) => kare(g, `<g transform="translate(14 14) scale(1.5)" color="#fff">${(typeof IKON !== 'undefined' && IKON[ad]) ? `<g fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${IKON[ad]}</g>` : ''}</g>`);

  const M = {
    chrome: () => kare(['#4285f4', '#1a5fd0'], '<circle cx="32" cy="32" r="19" fill="none" stroke="#fff" stroke-width="3.6"/><circle cx="32" cy="32" r="7" fill="#fff"/>' + cizgi('M32.0 21.8L48.0 21.8M40.8 37.1L32.8 51.0M23.2 37.1L15.2 23.2', 3.6)),
    edge: () => { const i = id(); return kare(['#0b3d6b', '#0a2540'], `<defs><linearGradient id="${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#36c4ff"/><stop offset=".55" stop-color="#1b8ae0"/><stop offset="1" stop-color="#3ddc84"/></linearGradient></defs><circle cx="32" cy="32" r="20" fill="url(#${i})"/><path d="M22 34c0-7 6-12 13-12 6 0 10 4 10 8 0 3-3 4-6 4H27c1 6 7 9 13 7 2-1 4-2 5-3-2 7-8 10-14 10-6 0-9-5-9-14z" fill="#fff" opacity=".92"/>`); },
    firefox: () => kare(['#ff9500', '#e31587'], '<circle cx="32" cy="32" r="19" fill="#fff"/><circle cx="33" cy="33" r="10" fill="#e31587"/><path d="M14 27c3-9 11-14 19-13-5 2-7 6-6 9 3-2 8-2 11 1-7-1-12 3-12 9 0 4 3 8 8 9-9 2-18-3-20-15z" fill="#e31587"/>'),
    opera: () => kare(['#ff1b2d', '#a70014'], '<ellipse cx="32" cy="32" rx="15" ry="18" fill="none" stroke="#fff" stroke-width="7"/>'),
    brave: () => kare(['#ff6a00', '#fb542b'], '<path d="M32 13l12 4 3 8-4 18-11 8-11-8-4-18 3-8z" fill="#fff"/><path d="M26 30l6 4 6-4-2 9-4 3-4-3z" fill="#fb542b"/>'),
    whatsapp: () => kare(['#3ae374', '#1faa52'], '<path d="M32 14a17 17 0 0 0-14.6 25.7L15 49l9.6-2.4A17 17 0 1 0 32 14z" fill="none" stroke="#fff" stroke-width="3.4" stroke-linejoin="round"/><path d="M26 24c-1 0-2 1-2 3 0 5 7 13 13 13 2 0 3-1 3-2l-1-2-3-1-2 2c-2-1-5-4-6-6l2-2-1-3-2-2z" fill="#fff"/>'),
    discord: () => kare(['#7289ff', '#5865F2'], '<path d="M20 22c4-2 7-3 8-3l1 2c2-.3 4-.3 6 0l1-2c1 0 4 1 8 3 3 5 5 11 4 18-3 2-6 4-9 4l-2-3 3-2c-6 3-13 3-19 0l3 2-2 3c-3 0-6-2-9-4-1-7 1-13 4-18z" fill="#fff"/><ellipse cx="26" cy="33" rx="3" ry="3.5" fill="#5865F2"/><ellipse cx="38" cy="33" rx="3" ry="3.5" fill="#5865F2"/>'),
    telegram: () => kare(['#37bbfe', '#007dbb'], '<path d="M14 31l33-13c2-1 3 0 3 2l-6 27c0 2-2 2-3 1l-9-7-5 5c-1 1-2 0-2-1l1-7 16-15-20 12-8-3c-2-1-2-2 0-1z" fill="#fff"/>'),
    instagram: () => kare(['#feda75', '#fa7e1e', '#d62976', '#962fbf', '#4f5bd5'], '<rect x="17" y="17" width="30" height="30" rx="9" fill="none" stroke="#fff" stroke-width="3.6"/><circle cx="32" cy="32" r="7" fill="none" stroke="#fff" stroke-width="3.6"/><circle cx="41" cy="23" r="2.2" fill="#fff"/>'),
    tiktok: () => { const n = 'M35.6 13h6.6c.6 4.8 3.8 8 8.8 8.5v6.8c-3.3 0-6.3-1-8.8-2.8v12.7A11.8 11.8 0 1 1 30.4 26.4v7a5 5 0 1 0 5.2 5z'; return kare(['#ff2e63', '#c2104a'], `<path d="${n}" fill="#c2104a" transform="translate(2 1.6)"/><path d="${n}" fill="#fff"/>`); },
    spotify: () => kare(['#1f1f1f', '#0d0d0d'], '<circle cx="32" cy="32" r="20" fill="#1ED760"/>' + cizgi('M21 26c8-3 16-2 23 2', 4, '#0d0d0d') + cizgi('M22 33c7-2 13-1 19 2', 3.4, '#0d0d0d') + cizgi('M23 39c5-1 10-1 15 2', 2.8, '#0d0d0d')),
    netflix: () => kare(['#1a1a1a', '#000'], '<path d="M22 14h7l7 22V14h6v36h-7l-7-22v22h-6z" fill="#E50914"/>'),
    vlc: () => kare(['#ffb03a', '#f07c00'], '<path d="M32 13l14 34H18z" fill="#fff"/><path d="M24 33h16M21 41h22" stroke="#f07c00" stroke-width="3"/><rect x="15" y="46" width="34" height="5" rx="2" fill="#fff"/>'),
    steam: () => kare(['#2a475e', '#171a21'], '<circle cx="32" cy="32" r="20" fill="#fff"/>' +
      '<path d="M12.6 36.5l11.2 4.6a6.2 6.2 0 0 1 4.4-1.6l5.6-8.1v-.1a8.8 8.8 0 1 1 8.8 8.8h-.2l-8 5.7a6.2 6.2 0 0 1-12.3 1.4l-8.3-3.4z" fill="#171a21"/>' +
      '<circle cx="42.6" cy="31.3" r="5.6" fill="none" stroke="#fff" stroke-width="2.6"/><circle cx="28.2" cy="45.4" r="3.4" fill="#fff"/>'),
    epic: () => kare(['#3a3a3a', '#121212'], '<path d="M18 13h28v30l-14 8-14-8z" fill="none" stroke="#fff" stroke-width="3"/>' + harf('E', 20)),
    ea: () => kare(['#ff5d3a', '#e4002b'], harf('EA', 26, '#fff', 900)),
    rockstar: () => kare(['#fcaf17', '#e08a00'], '<rect x="14" y="14" width="36" height="36" rx="5" fill="#111"/>' + harf('R★', 17, '#fcaf17')),
    ubisoft: () => kare(['#2e6bff', '#0018a8'], '<circle cx="32" cy="32" r="17" fill="none" stroke="#fff" stroke-width="4"/><circle cx="34" cy="32" r="7" fill="#fff"/>'),
    xbox: () => kare(['#1fbb1f', '#0e7a0d'], '<circle cx="32" cy="32" r="18" fill="none" stroke="#fff" stroke-width="3.4"/>' + cizgi('M21 20c6 3 10 9 11 12M43 20c-6 3-10 9-11 12M22 45c3-6 7-10 10-13M42 45c-3-6-7-10-10-13', 3.4)),
    battlenet: () => kare(['#148eff', '#0058b8'], harf('B', 30)),
    riot: () => kare(['#ff4655', '#d13639'], '<path d="M16 22l28-6 4 28h-6l-1-6h-4l1 7h-6l-2-8h-4l1 8h-6z" fill="#fff"/>'),
    vscode: () => kare(['#2aa6f2', '#0065a9'], '<path d="M44 14l-20 18 20 18 6-3V17z" fill="#fff"/><path d="M14 26l6-3 14 11-6 5zM14 38l6 3 8-7" fill="#fff" opacity=".8"/>'),
    obs: () => kare(['#3a3a3f', '#18181b'], '<circle cx="32" cy="32" r="18" fill="none" stroke="#fff" stroke-width="3"/><circle cx="32" cy="22" r="6" fill="#fff"/><circle cx="23.5" cy="37" r="6" fill="#fff"/><circle cx="40.5" cy="37" r="6" fill="#fff"/>'),
    word: () => kare(['#2b7cd3', '#185ABD'], '<rect x="26" y="15" width="24" height="34" rx="3" fill="#fff" opacity=".35"/><rect x="13" y="20" width="26" height="24" rx="4" fill="#0f3f8f"/>' + harf('W', 18).replace('x="32"', 'x="26"').replace(/y="[\d.]+"/, 'y="38.5"')),
    excel: () => kare(['#21a366', '#107C41'], '<rect x="26" y="15" width="24" height="34" rx="3" fill="#fff" opacity=".35"/><rect x="13" y="20" width="26" height="24" rx="4" fill="#0b5a2f"/>' + harf('X', 18).replace('x="32"', 'x="26"').replace(/y="[\d.]+"/, 'y="38.5"')),
    powerpoint: () => kare(['#ed6c47', '#C43E1C'], '<circle cx="38" cy="32" r="14" fill="#fff" opacity=".35"/><rect x="13" y="20" width="26" height="24" rx="4" fill="#8f2a10"/>' + harf('P', 18).replace('x="32"', 'x="26"').replace(/y="[\d.]+"/, 'y="38.5"')),
    teams: () => kare(['#7b83eb', '#4B53BC'], '<circle cx="43" cy="22" r="5" fill="#fff" opacity=".6"/><rect x="13" y="20" width="26" height="24" rx="4" fill="#2f3590"/>' + harf('T', 18).replace('x="32"', 'x="26"').replace(/y="[\d.]+"/, 'y="38.5"')),
    zoom: () => kare(['#4a8cff', '#0b5cff'], '<rect x="13" y="22" width="26" height="20" rx="5" fill="#fff"/><path d="M41 28l10-6v20l-10-6z" fill="#fff"/>'),
    capcut: () => kare(['#2a2a2a', '#000'], '<path d="M16 22l16 9 16-9v6l-11 6 11 6v6l-16-9-16 9v-6l11-6-11-6z" fill="#fff"/>'),
    photoshop: () => kare(['#0f2a4a', '#001e36'], harf('Ps', 26, '#31a8ff')),
    chatgpt: () => kare(['#2b2b2b', '#0f0f0f'], `<g fill="none" stroke="#fff" stroke-width="3">${[0, 60, 120, 180, 240, 300].map(a => `<rect x="25" y="13" width="14" height="22" rx="7" transform="rotate(${a} 32 32)"/>`).join('')}</g>`),
    youtube: () => kare(['#ff3b3b', '#d40000'], '<rect x="12" y="19" width="40" height="27" rx="9" fill="#fff"/><path d="M28 25l11 7.5L28 40z" fill="#e00"/>'),
    yt_music: () => kare(['#2a2a2a', '#0d0d0d'], '<circle cx="32" cy="32" r="19" fill="#ff0000"/><circle cx="32" cy="32" r="11" fill="none" stroke="#fff" stroke-width="2.4"/><path d="M29 27l8 5-8 5z" fill="#fff"/>'),
    // sistem
    explorer: () => kare(['#ffd86b', '#f5a623'], '<path d="M12 22a4 4 0 0 1 4-4h10l4 5h18a4 4 0 0 1 4 4v19a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" fill="#fff4cf"/><path d="M12 29h40v17a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" fill="#fff"/>'),
    downloads: () => kare(['#2ee6c5', '#0f9b8e'], cizgi('M32 15v24M22 30l10 10 10-10', 4.2) + cizgi('M17 47h30', 4.2)),
    this_pc: () => kare(['#5aa9ff', '#2463eb'], '<rect x="13" y="16" width="38" height="25" rx="4" fill="none" stroke="#fff" stroke-width="3.4"/>' + cizgi('M25 48h14M32 41v7', 3.4)),
    settings: () => sis(['#8a94a6', '#4a5263'], 'ayar'),
    task_manager: () => kare(['#36d399', '#0f8a5f'], cizgi('M14 36h8l5-12 7 20 5-11h11', 3.8)),
    snip: () => sis(['#b388ff', '#7c3aed'], 'makas'),
    screenshot: () => sis(['#ff7ab6', '#d6336c'], 'kamera'),
    calculator: () => kare(['#4b5563', '#1f2937'], '<rect x="18" y="13" width="28" height="38" rx="5" fill="none" stroke="#fff" stroke-width="3"/><rect x="23" y="18" width="18" height="8" rx="2" fill="#EEB92B"/>' + [[25, 33], [32, 33], [39, 33], [25, 40], [32, 40], [39, 40], [25, 46], [32, 46]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="#fff"/>`).join('')),
    show_desktop: () => kare(['#60a5fa', '#1d4ed8'], '<rect x="12" y="16" width="40" height="28" rx="4" fill="#fff" opacity=".9"/><rect x="12" y="38" width="40" height="6" fill="#1e3a8a" opacity=".55"/>' + cizgi('M26 50h12', 3.4)),
    task_view: () => kare(['#818cf8', '#4338ca'], '<rect x="12" y="18" width="18" height="13" rx="3" fill="#fff"/><rect x="34" y="18" width="18" height="13" rx="3" fill="#fff" opacity=".7"/><rect x="12" y="35" width="18" height="13" rx="3" fill="#fff" opacity=".7"/><rect x="34" y="35" width="18" height="13" rx="3" fill="#fff"/>'),
    monitor_off: () => kare(['#3f3f46', '#111113'], '<rect x="13" y="16" width="38" height="25" rx="4" fill="none" stroke="#fff" stroke-width="3.4"/>' + cizgi('M25 48h14M32 41v7', 3.4) + '<path d="M28 24.5a7 7 0 1 0 8 0" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round"/>' + cizgi('M32 21.5v6', 2.8)),
    muzik: () => kare(['#ff5f9e', '#8b5cf6', '#3b82f6'], [[16, 20], [24, 30], [32, 14], [40, 26], [48, 22]].map(([x, h], k) => `<rect class="mk-eq mk-eq${k}" x="${x - 3}" y="${46 - h}" width="6" height="${h}" rx="3" fill="#fff"/>`).join('')),
    ozel: (ad = '?') => kare(['#f6d36b', '#d79a12'], harf(String(ad).trim().slice(0, 2).toLocaleUpperCase('tr'), 24, '#1d1206'))
  };
  window.marka = (key, ad) => { aktifAnahtar = M[key] ? key : 'ozel'; try { return (M[key] || M.ozel)(ad); } finally { aktifAnahtar = ''; } };
  // kartın arkasına düşen hafif renk ışığı için ikonun ana rengi
  window.markaRenk = key => { const kaynak = M[key] ? String(M[key]) : ''; const m = kaynak.match(/(?:kare|sis)\(\[\s*'(#[0-9a-fA-F]{3,6})'(?:,\s*'(#[0-9a-fA-F]{3,6})')?/); return RENK[key] || (key === 'muzik' ? '#8b5cf6' : key === 'ozel' || !m ? '#d79a12' : (m[2] || m[1])); };
  window.markaVar = key => !!M[key];
})();
