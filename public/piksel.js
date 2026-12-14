// RAHA Kumanda · kendi piksel (LED) yazı tipi: her harf 5x7 nokta. İnternetten yazı tipi yüklemez, eski tablette de aynı görünür.
'use strict';
var PIKSEL = (function () {
  var G = {
    A: '.###.|#...#|#...#|#####|#...#|#...#|#...#', B: '####.|#...#|#...#|####.|#...#|#...#|####.',
    C: '.###.|#...#|#....|#....|#....|#...#|.###.', D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
    E: '#####|#....|#....|####.|#....|#....|#####', F: '#####|#....|#....|####.|#....|#....|#....',
    G: '.###.|#...#|#....|#.###|#...#|#...#|.###.', H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
    I: '.###.|..#..|..#..|..#..|..#..|..#..|.###.', J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..',
    K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
    M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#...#|#...#|##..#|#.#.#|#..##|#...#|#...#',
    O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.', P: '####.|#...#|#...#|####.|#....|#....|#....',
    Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
    S: '.####|#....|#....|.###.|....#|....#|####.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
    U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.', V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
    W: '#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
    Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '#####|....#|...#.|..#..|.#...|#....|#####',
    'Ç': '.###.|#...#|#....|#....|#...#|.###.|..#..', 'Ğ': '.###.|.....|.###.|#....|#.###|#...#|.###.',
    'İ': '..#..|.....|#####|..#..|..#..|..#..|#####', 'Ö': '.#.#.|.....|.###.|#...#|#...#|#...#|.###.',
    'Ş': '.####|#....|.###.|....#|....#|####.|..#..', 'Ü': '.#.#.|.....|#...#|#...#|#...#|#...#|.###.',
    0: '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.', 1: '..#..|.##..|..#..|..#..|..#..|..#..|.###.',
    2: '.###.|#...#|....#|...#.|..#..|.#...|#####', 3: '#####|...#.|..#..|...#.|....#|#...#|.###.',
    4: '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.', 5: '#####|#....|####.|....#|....#|#...#|.###.',
    6: '..##.|.#...|#....|####.|#...#|#...#|.###.', 7: '#####|....#|...#.|..#..|.#...|.#...|.#...',
    8: '.###.|#...#|#...#|.###.|#...#|#...#|.###.', 9: '.###.|#...#|#...#|.####|....#|...#.|.##..',
    ' ': '.....|.....|.....|.....|.....|.....|.....', '.': '.....|.....|.....|.....|.....|.##..|.##..',
    ',': '.....|.....|.....|.....|.##..|..#..|.#...', ':': '.....|.##..|.##..|.....|.##..|.##..|.....',
    '/': '....#|....#|...#.|..#..|.#...|#....|#....', '-': '.....|.....|.....|#####|.....|.....|.....',
    "'": '..#..|..#..|.#...|.....|.....|.....|.....', '!': '..#..|..#..|..#..|..#..|..#..|.....|..#..',
    '?': '.###.|#...#|....#|...#.|..#..|.....|..#..', '&': '.##..|#..#.|#.#..|.#...|#.#.#|#..#.|.##.#',
    '(': '...#.|..#..|.#...|.#...|.#...|..#..|...#.', ')': '.#...|..#..|...#.|...#.|...#.|..#..|.#...',
    '+': '.....|..#..|..#..|#####|..#..|..#..|.....', '#': '.#.#.|.#.#.|#####|.#.#.|#####|.#.#.|.#.#.',
    '■': '.....|#####|#####|#####|#####|#####|.....', '▶': '#....|##...|###..|####.|###..|##...|#....',
    '❚': '##.##|##.##|##.##|##.##|##.##|##.##|##.##', '♪': '..###|..#.#|..#..|..#..|###..|###..|.....'
  };
  var cache = {};
  function rows(ch) {
    if (cache[ch]) return cache[ch];
    var g = G[ch];
    if (!g) {
      // é, á, ñ gibi harfleri aksansız hâline çevir; bilinmeyeni boşluk say
      var base = ch.normalize ? ch.normalize('NFD').replace(/[̀-ͯ]/g, '') : ch;
      g = G[base] || (/["“”«»]/.test(ch) ? G["'"] : /[|·•—–_~]/.test(ch) ? G['-'] : G[' ']);
    }
    return (cache[ch] = g.split('|'));
  }
  // Türkçe harf varsa Türkçe kuralla, yoksa İngilizce kuralla büyüt (BOHEMIAN, BOHEMİAN değil)
  function upper(t) { t = String(t || ''); return t.toLocaleUpperCase(/[çğıöşüÇĞİÖŞÜ]/.test(t) ? 'tr' : 'en'); }

  // Yazıyı tuvale dolu, kalın piksellerle çizer (8-bit oyun yazısı gibi). Yükseklik kutunun yüksekliğinden alınır.
  // Kutuya sığmazsa yazı iki kez arka arkaya çizilir ve kayan yazı gibi sürekli sağdan sola akar.
  function draw(canvas, text, opt) {
    opt = opt || {};
    var t = upper(text), box = canvas.parentNode, H = canvas.clientHeight || 14;
    var lite = document.documentElement.classList.contains('lite');
    var dpr = lite ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    var cell = Math.max(1, H / 7), chars = Array.from ? Array.from(t) : t.split('');
    var textW = Math.ceil((chars.length * 6 - 1) * cell), boxW = box ? box.clientWidth : textW;
    var scroll = opt.scroll !== false && textW > boxW + 2;
    var gap = Math.round(cell * 6 * 4); // iki tekrar arası 4 harflik boşluk
    var wCss = scroll ? textW * 2 + gap : Math.max(1, textW);
    canvas.style.width = wCss + 'px';
    canvas.width = Math.round(wCss * dpr); canvas.height = Math.round(H * dpr);
    var x = canvas.getContext('2d'), c = cell * dpr;
    var w = Math.ceil(c * (opt.bold === false ? 1 : 1.3)), h = Math.ceil(c); // kalın: piksel yana biraz taşar
    x.clearRect(0, 0, canvas.width, canvas.height);
    if (!lite && opt.glow) { x.shadowColor = opt.glow; x.shadowBlur = c * 1.4; }
    x.fillStyle = opt.color || '#fff';
    var copies = scroll ? [0, (textW + gap) * dpr] : [0];
    for (var k = 0; k < copies.length; k++) for (var i = 0; i < chars.length; i++) {
      var r = rows(chars[i]), ox = copies[k] + i * 6 * c;
      for (var yy = 0; yy < 7; yy++) for (var xx = 0; xx < 5; xx++) if (r[yy].charAt(xx) === '#') x.fillRect(Math.floor(ox + xx * c), Math.floor(yy * c), w, h);
    }
    canvas.classList.toggle('pk-scroll', scroll);
    if (scroll) {
      // kayma JavaScript ile yapılır (eski Android tarayıcıları CSS değişkenli animasyonu oynatmıyor)
      var prev = moving.get ? moving.get(canvas) : null;
      moving.set(canvas, { shift: textW + gap, speed: cell * 7, start: prev && prev.shift === textW + gap ? prev.start : now() });
      startLoop();
    } else {
      moving['delete'](canvas);
      canvas.style.transform = canvas.style.webkitTransform = '';
    }
    if (box) box.classList.toggle('pk-moving', scroll);
    canvas.dataset.text = text;
  }

  // Kayan yazılar: tek bir döngü hepsini aynı anda kaydırır
  var moving = new Map(), looping = false, lastT = 0;
  function now() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function startLoop() { if (looping) return; looping = true; requestAnimationFrame(tick); }
  function tick(t) {
    if (!moving.size) { looping = false; return; }
    requestAnimationFrame(tick);
    var lite = document.documentElement.classList.contains('lite');
    if (document.hidden || t - lastT < (lite ? 40 : 16)) return; lastT = t;
    moving.forEach(function (m, c) {
      if (!c.isConnected && !document.body.contains(c)) { moving['delete'](c); return; }
      if (!c.offsetParent) return; // ekranda değilse kaydırma
      var off = Math.round(((now() - m.start) / 1000 * m.speed) % m.shift);
      c.style.transform = c.style.webkitTransform = 'translateX(' + (-off) + 'px)';
    });
  }
  return { draw: draw, upper: upper };
})();
