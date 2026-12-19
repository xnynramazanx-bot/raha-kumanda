// RAHA Kumanda - telefondan PC kontrol sunucusu (ek paket gerekmez, Node 22+)
'use strict';
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const zlib = require('zlib');
const gzCache = new Map();
const { spawn, execFile, execFileSync } = require('child_process');

const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
const CFG_FILE = path.join(ROOT, 'ayarlar.json');
const PFX_FILE = path.join(ROOT, 'sertifika.pfx');
const PFX_PASS = 'raha-kumanda';

// ---------- Ayarlar ----------
function loadConfig() {
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(CFG_FILE, 'utf8')); } catch {}
  const jarvisExe = path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'JARVIS', 'JARVIS.exe');
  const defaults = {
    pin: String(crypto.randomInt(100000, 1000000)),
    httpPort: 8080,
    httpsPort: 8443,
    kullaniciAdi: '',
    muzikListesi: [
      { ad: 'YouTube Music Supermix', url: 'https://music.youtube.com/watch?list=RDTMAK5uy_kset8DisdE7LSD4TNjEVvrKRTmG7a56sY' }
    ],
    ozelKisayollar: fs.existsSync(jarvisExe) ? [{ ad: 'JARVIS (PC)', ikon: '🤖', ac: jarvisExe }] : [],
    bildirimUygulamalari: ['whatsapp', 'discord'] // tablete gönderilen bildirimler (uygulama adında geçen kelime)
  };
  cfg = { ...defaults, ...cfg };
  const renewed = String(cfg.pin).length < 6; // eski kısa PIN'i güçlendir
  if (renewed) cfg.pin = defaults.pin;
  fs.writeFileSync(CFG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  return Object.assign(cfg, { _pinYenilendi: renewed });
}
const config = loadConfig();

// ---------- Windows yardımcısı (yardimci.exe; kaynak: exe/yardimci.cs) ----------
const HELPER_EXE = path.join(ROOT, 'yardimci.exe');
class PS {
  constructor(name) { this.name = name; this.q = new Map(); this.n = 0; this.start(); }
  start() {
    if (!fs.existsSync(HELPER_EXE)) { if (!this.warned) console.error(`[${this.name}] yardimci.exe bulunamadı. exe\\yardimci-derle.bat ile derle.`); this.warned = true; setTimeout(() => this.start(), 5000); this.p = null; return; }
    this.warned = false;
    this.p = spawn(HELPER_EXE, [], { windowsHide: true });
    let buf = '';
    this.p.stdout.on('data', d => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
        const [id, st, b] = line.split(' ');
        const job = this.q.get(id); if (!job) continue;
        this.q.delete(id);
        const txt = b ? Buffer.from(b, 'base64').toString('utf8') : '';
        st === 'OK' ? job.res(txt) : job.rej(new Error(txt));
      }
    });
    this.p.stderr.on('data', d => console.error(`[${this.name}]`, d.toString().trim()));
    this.p.on('exit', () => {
      for (const j of this.q.values()) j.rej(new Error('Windows yardımcısı yeniden başlatılıyor.'));
      this.q.clear();
      setTimeout(() => this.start(), 1000);
    });
  }
  run(cmd, timeout = 20000) { // cmd: ['komut', arg1, ...]
    return new Promise((res, rej) => {
      if (!this.p) return rej(new Error('Windows yardımcısı çalışmıyor.'));
      const id = 'j' + (++this.n);
      const t = setTimeout(() => { if (this.q.delete(id)) rej(new Error('Zaman aşımı')); }, timeout);
      this.q.set(id, { res: v => { clearTimeout(t); res(v); }, rej: e => { clearTimeout(t); rej(e); } });
      this.p.stdin.write(id + ' ' + Buffer.from(JSON.stringify(cmd), 'utf8').toString('base64') + '\n');
    });
  }
}
const fast = new PS('hizli'); // tuş, fare, ses
const slow = new PS('yavas'); // uygulama açma, parlaklık, durum
// PC ekranı tablette: ayrı yardımcı, ilk istekte açılır (ekran görüntüsü diğer komutları bekletmesin)
let ekranPS = null;
const ekranH = () => ekranPS || (ekranPS = new PS('ekran'));

// ---------- PC ekranı canlı yayın (MJPEG): yardimci.exe akis kareleri üretir, izleyen yoksa kapanır ----------
// Tarayıcıdaki <img> başlık gönderemediği için PIN'le alınan, 30 sn geçerli, tek kullanımlık bilet kullanılır.
const akisBilet = new Map(); // bilet -> son geçerlilik
const akislar = new Map();   // "w|q|fps" -> { p, clients:Set, last:Buffer, t }
function akisAc(w, q, fps, m) {
  const key = `${w}|${q}|${fps}|${m}`;
  let a = akislar.get(key);
  if (a) { clearTimeout(a.t); return a; }
  a = { clients: new Set(), last: null, t: null };
  a.p = spawn(HELPER_EXE, ['akis', String(w), String(q), String(fps), String(m)], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = Buffer.alloc(0);
  a.p.stdout.on('data', d => {
    buf = buf.length ? Buffer.concat([buf, d]) : d;
    while (buf.length >= 4) {
      const n = buf.readUInt32LE(0); if (buf.length < 4 + n) break;
      const jpg = buf.subarray(4, 4 + n); buf = buf.subarray(4 + n);
      a.last = jpg;
      for (const res of a.clients) {
        if (res.writableLength > 600000) { // yavaş bağlantı: kare atla, gecikme birikmesin
          if (!res.tikali) res.tikali = Date.now();
          else if (Date.now() - res.tikali > 15000) { try { res.destroy(); } catch {} } // 15 sn hiç okumadı: cihaz uyudu/koptu
          continue;
        }
        res.tikali = 0;
        res.write(`--kare\r\nContent-Type: image/jpeg\r\nContent-Length: ${n}\r\n\r\n`); res.write(jpg); res.write('\r\n');
      }
    }
  });
  a.p.on('exit', () => { akislar.delete(key); for (const res of a.clients) try { res.end(); } catch {} });
  akislar.set(key, a);
  return a;
}
function akisBirak(w, q, fps, m, res) {
  const key = `${w}|${q}|${fps}|${m}`, a = akislar.get(key); if (!a) return;
  a.clients.delete(res);
  if (!a.clients.size) a.t = setTimeout(() => { try { a.p.stdin.end(); a.p.kill(); } catch {} akislar.delete(key); if (m >= 1) ikinciKapatSonra(); }, 3000);
}
process.on('exit', () => { for (const a of akislar.values()) try { a.p.kill(); } catch {} });

// ---------- Tablet ikinci ekranı: yayın başlayınca Windows ekranı genişletir, bitince yalnızca PC ekranına döner ----------
// (pencereler kapalı sanal ekranda kalmasın). Başka bir monitör de takılıysa (3+ ekran) hiçbir şeye dokunulmaz.
const ikinci = { t: null, acik: false };
const IKINCI_IZ = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'RAHA Kumanda', 'ikinci-ekran-acik');
function ikinciIz(acik) { try { if (acik) { fs.mkdirSync(path.dirname(IKINCI_IZ), { recursive: true }); fs.writeFileSync(IKINCI_IZ, '1'); } else fs.rmSync(IKINCI_IZ, { force: true }); } catch {} }
const ekranListe = async () => JSON.parse((await execOut(HELPER_EXE, ['ekranlar'])) || '[]');
async function ikinciAc() {
  clearTimeout(ikinci.t); ikinci.t = null;
  let l = await ekranListe();
  if (l.length < 2) {
    execFile('DisplaySwitch.exe', ['/extend'], { windowsHide: true }, () => {});
    ikinciIz(true);
    for (let i = 0; i < 12 && l.length < 2; i++) { await new Promise(r => setTimeout(r, 400)); l = await ekranListe(); }
  }
  ikinci.acik = l.length === 2;
  if (![...akislar.keys()].some(k => +k.split('|')[3] >= 1)) ikinciKapatSonra(); // yayın hiç başlamazsa da kapanır
  return l;
}
function ikinciKapatSonra() {
  clearTimeout(ikinci.t);
  ikinci.t = setTimeout(async () => {
    ikinci.t = null;
    if ([...akislar.keys()].some(k => +k.split('|')[3] >= 1)) return; // hâlâ izleyen var
    const l = await ekranListe();
    if (l.length === 2 && fs.existsSync(IKINCI_IZ)) execFile('DisplaySwitch.exe', ['/internal'], { windowsHide: true }, () => {});
    ikinci.acik = false; ikinciIz(false);
  }, 15000); // kısa kopmalarda (kalite değiştirme, Wi-Fi) ekran kapanıp açılmasın
}
// tablet "PC Ekranı"ndan çıkınca: o cihazın yayınlarını hemen kes (ikinci ekran 15 sn sonra kapanır)
function akisBirakCihaz(ip) {
  for (const a of akislar.values()) for (const res of [...a.clients]) if (res.socket && res.socket.remoteAddress === ip) try { res.destroy(); } catch {}
}
// RAHA kapanırken açık kalmış ikinci ekran: yeniden açılınca kapatılır
if (fs.existsSync(IKINCI_IZ)) setTimeout(ikinciKapatSonra, 5000);

// ---------- Pil (laptop): 20 sn'de bir okunur ----------
let pil = { at: 0, v: null, busy: false };
function pilInfo() {
  if (!pil.busy && Date.now() - pil.at > 20000) {
    pil.busy = true;
    slow.run(['power'], 8000).then(t => { pil.v = JSON.parse(t); }).catch(() => {}).finally(() => { pil.at = Date.now(); pil.busy = false; });
  }
  return pil.v;
}

// ---------- PC'den telefona dosya: masaüstü penceresine bırakılan dosyalar 24 saat burada bekler ----------
const GIDEN_DIR = path.join(os.tmpdir(), 'raha-giden');
const giden = { n: 0, list: [] }; // { id, ad, boyut, at, file, hedef: [ip] | null, alan: Set<ip> }
// RAHA açık telefon/tabletler: her 4 sn'de bir /api/gelen'e sorar; masaüstü penceresi bunları hedef olarak gösterir
const cihazlar = new Map(); // ip -> { ad, al, at }
const yerelIp = ip => /^(::1|127\.|::ffff:127\.)/.test(String(ip));
function cihazAd(ip) {
  const c = cihazlar.get(ip); if (!c) return 'Cihaz';
  const ayni = [...cihazlar.entries()].filter(([i, x]) => i !== ip && x.ad === c.ad && Date.now() - x.at < 12000).length;
  return ayni ? `${c.ad} (${String(ip).split(/[.:]/).pop()})` : c.ad;
}
try { fs.rmSync(GIDEN_DIR, { recursive: true, force: true }); } catch {}
fs.mkdirSync(GIDEN_DIR, { recursive: true });
setInterval(() => {
  const eski = Date.now() - 24 * 3600000;
  for (const g of giden.list.filter(x => x.at < eski)) { try { fs.unlinkSync(g.file); } catch {} }
  giden.list = giden.list.filter(x => x.at >= eski);
}, 600000);
// Masaüstü bırakma penceresi (yardimci.exe birak). Kapatılırsa yeniden açılmaz; ayarlar.json'da "masaustuPencere": false ile hiç açılmaz.
let birakProc = null;
function birakAc() {
  if (birakProc || config.masaustuPencere === false || !fs.existsSync(HELPER_EXE)) return;
  birakProc = spawn(HELPER_EXE, ['birak', String(config.httpPort)], { windowsHide: true, stdio: 'ignore', env: { ...process.env, RAHA_PIN: String(config.pin) } });
  birakProc.on('exit', () => { birakProc = null; });
}
process.on('exit', () => { try { birakProc && birakProc.kill(); } catch {} });
setTimeout(birakAc, 1500);

// ---------- Uyku zamanlayıcısı: süre dolunca PC kapanır ya da uyur; tablette geri sayım görünür ----------
const zaman = { at: 0, tur: '', t: null };
const ZTUR = { kapat: 'kapanacak', uyku: 'uyuyacak' };
function zamanKur(dk, tur) {
  if (!ZTUR[tur]) throw new Error('Bilinmeyen işlem');
  dk = clamp(dk, 1, 600);
  clearTimeout(zaman.t);
  zaman.at = Date.now() + dk * 60000; zaman.tur = tur;
  zaman.t = setTimeout(() => {
    zaman.at = 0;
    if (tur === 'kapat') start('shutdown.exe', '/s /t 30').catch(() => {}); // Windows 30 sn önceden uyarır
    else start('rundll32.exe', 'powrprof.dll,SetSuspendState 0,1,0').catch(() => {});
  }, dk * 60000);
  console.log(`[Zamanlayıcı] PC ${dk} dk sonra ${ZTUR[tur]}.`);
}
function zamanIptal() { clearTimeout(zaman.t); zaman.at = 0; zaman.tur = ''; }
const zamanDurum = () => ({ at: zaman.at, tur: zaman.tur, kalan: zaman.at ? Math.max(0, zaman.at - Date.now()) : 0 });

const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, Math.round(Number(v) || 0)));

const K = { BACK: 0x08, TAB: 0x09, ENTER: 0x0D, SHIFT: 0x10, CTRL: 0x11, ALT: 0x12, ESC: 0x1B, SPACE: 0x20, LEFT: 0x25, UP: 0x26, RIGHT: 0x27, DOWN: 0x28, PRT: 0x2C, C: 0x43, D: 0x44, S: 0x53, V: 0x56, Z: 0x5A, WIN: 0x5B, F4: 0x73, F11: 0x7A, MUTE: 0xAD, NEXT: 0xB0, PREV: 0xB1, PLAY: 0xB3 };
const keys = (...k) => fast.run(['keys', k]);
const start = (file, args) => slow.run(['start', String(file), args ? String(args) : '']);
const openApp = name => slow.run(['openApp', String(name)]);
const openUrl = url => { if (!/^https?:\/\//i.test(url)) throw new Error('Geçersiz adres'); return start(url); };

async function getState() {
  const [a, b] = await Promise.all([
    fast.run(['stateFast']).catch(() => '{}'),
    slow.run(['stateSlow']).catch(() => '{}')
  ]);
  return { ...JSON.parse(a || '{}'), ...JSON.parse(b || '{}'), host: os.hostname() };
}

// ---------- PC durumu (saat ekranındaki panel) ----------
let cpuPrev = null, netPrev = null, gpuCache = { at: 0, v: null }, pcCache = { at: 0, v: null };
function cpuPct() {
  let idle = 0, tot = 0;
  for (const c of os.cpus()) { for (const k in c.times) tot += c.times[k]; idle += c.times.idle; }
  const p = cpuPrev; cpuPrev = { idle, tot };
  if (!p || tot <= p.tot) return null;
  return Math.max(0, Math.min(100, Math.round(100 * (1 - (idle - p.idle) / (tot - p.tot)))));
}
const execOut = (f, a, ms = 2500) => new Promise(r => execFile(f, a, { windowsHide: true, timeout: ms }, (e, out) => r(e ? '' : String(out))));
async function gpuInfo() {
  if (Date.now() - gpuCache.at < 1500) return gpuCache.v;
  gpuCache.at = Date.now();
  const o = await execOut('nvidia-smi', ['--query-gpu=name,temperature.gpu,utilization.gpu,memory.used,memory.total,power.draw', '--format=csv,noheader,nounits']);
  const f = o.split(/\r?\n/)[0]?.split(',').map(x => x.trim());
  const n = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : null; };
  gpuCache.v = f && f.length >= 6 ? { ad: f[0].replace(/^NVIDIA\s+(GeForce\s+)?/i, '').replace(/\s+Laptop GPU$/i, ''), sicaklik: n(f[1]), kullanim: n(f[2]), vram: n(f[3]), vramToplam: n(f[4]), guc: n(f[5]) } : null;
  return gpuCache.v;
}
async function netRate() {
  const m = (await execOut('netstat', ['-e'])).match(/^\S+\s+(\d+)\s+(\d+)\s*$/m);
  if (!m) return null;
  const now = Date.now(), rx = Number(m[1]), tx = Number(m[2]), p = netPrev; netPrev = { now, rx, tx };
  if (!p || now - p.now < 300) return null;
  const sec = (now - p.now) / 1000;
  return { indirme: Math.max(0, (rx - p.rx) / sec), yukleme: Math.max(0, (tx - p.tx) / sec) };
}
// FPS: Intel PresentMon (araclar/PresentMon.exe). Yalnızca panel açıkken çalışır, 30 sn istek gelmezse kapanır.
const PM_EXE = path.join(ROOT, 'araclar', 'PresentMon.exe');
const PM_SKIP = new Set(['blender.exe', 'obs64.exe', 'vlc.exe', 'steam.exe', 'EpicGamesLauncher.exe', 'Launcher.exe', 'Battle.net.exe', 'EADesktop.exe', 'ArmouryCrate.exe', 'NVIDIA app.exe', 'Telegram.exe', 'Notion.exe', 'Slack.exe', 'Zoom.exe', 'olk.exe', 'Widgets.exe', 'PhoneExperienceHost.exe', 'Photoshop.exe', 'ChatGPT.exe', 'Copilot.exe', 'dwm.exe', 'claude.exe', 'explorer.exe', 'chrome.exe', 'msedge.exe', 'firefox.exe', 'opera.exe', 'brave.exe', 'Discord.exe', 'Spotify.exe', 'Code.exe', 'ms-teams.exe', 'WhatsApp.exe', 'WhatsApp.Root.exe', 'steamwebhelper.exe', 'TextInputHost.exe', 'SearchHost.exe', 'StartMenuExperienceHost.exe', 'ShellExperienceHost.exe', 'ApplicationFrameHost.exe', 'LockApp.exe', 'SystemSettings.exe', 'Taskmgr.exe', 'NVIDIA Overlay.exe', 'msedgewebview2.exe', 'WindowsTerminal.exe', 'Teams.exe', 'Photos.exe', 'Microsoft.Photos.exe', 'Video.UI.exe', 'PotPlayerMini64.exe', 'mpc-hc64.exe', 'wallpaper32.exe', 'wallpaper64.exe', 'Lively.exe', 'RAHA Kumanda.exe', 'yardimci.exe', 'PresentMon.exe', 'Codex.exe', 'Cursor.exe', 'Figma.exe', 'Acrobat.exe', 'WINWORD.EXE', 'EXCEL.EXE', 'POWERPNT.EXE', 'OUTLOOK.EXE', 'mspaint.exe', 'Notepad.exe', 'CalculatorApp.exe', 'GameBar.exe', 'XboxPcApp.exe'].map(x => x.toLowerCase()));
const pm = { proc: null, want: 0, apps: new Map(), timer: null, seen: [], izinYok: 0, istendi: false };
// işlem numarası -> ad (tasklist, FPS ölçümü açıkken 10 sn'de bir)
const pmAdlar = new Map(); let pmAdAt = 0;
function pmAdYenile() {
  if (Date.now() - pmAdAt < 10000) return; pmAdAt = Date.now();
  execFile('tasklist', ['/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000, maxBuffer: 4 << 20 }, (e, out) => {
    if (e) return; pmAdlar.clear();
    for (const ln of String(out).split(/\r?\n/)) { const m = ln.match(/^"([^"]+)","(\d+)"/); if (m) pmAdlar.set(+m[2], m[1]); }
  });
}
function pmStart() {
  pm.want = Date.now();
  if (pm.proc || !fs.existsSync(PM_EXE)) return;
  // izin yoksa her saniye yeniden denenmez (dakikada bir)
  if (pm.izinYok && Date.now() - pm.izinYok < 60000) return;
  const args = ['--output_stdout', '--no_console_stats', '--session_name', 'RAHA_FPS', '--stop_existing_session', '--v1_metrics', '--no_track_input', '--no_track_gpu'];
  const p = spawn(PM_EXE, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  pm.proc = p; pm.apps.clear(); let buf = '', col = null, hata = '';
  // Yönetici değilse ve "Performance Log Users" grubunda değilse PresentMon kayıt oturumunu açamaz ve kapanır
  p.stderr.on('data', d => { hata += d; if (/failed to start trace session/i.test(hata)) { if (!pm.izinYok) console.log('[FPS] PresentMon izin bekliyor (Performance Log Users grubu)'); pm.izinYok = Date.now(); } });
  p.stdout.on('data', d => {
    buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const ln of lines) {
      const f = ln.split(',');
      if (!col) { if (f[0] === 'Application') col = { app: 0, pid: f.findIndex(x => x.toLowerCase() === 'processid'), ms: f.findIndex(x => x.toLowerCase() === 'msbetweenpresents') }; continue; }
      pm.izinYok = 0;
      const ms = parseFloat(f[col.ms]); if (!(ms > 0 && ms < 1000)) continue;
      // yönetici izni olmadan PresentMon bazı uygulamaları <unknown> yazar: adı işlem numarasından bulunur
      const ad = f[0] === '<unknown>' && col.pid >= 0 ? (pmAdlar.get(+f[col.pid]) || '<unknown>') : f[0];
      let a = pm.apps.get(ad); if (!a) { pm.apps.set(ad, a = []); if (!PM_SKIP.has(ad.toLowerCase())) console.log('[FPS] Kare çizen uygulama: ' + ad); }
      a.push([Date.now(), ms]); if (a.length > 600) a.splice(0, a.length - 600);
    }
  });
  p.on('exit', () => { if (pm.proc === p) pm.proc = null; });
  clearInterval(pm.timer);
  pm.timer = setInterval(() => { if (Date.now() - pm.want > 30000) pmStop(); }, 5000);
}
function pmStop() { clearInterval(pm.timer); if (pm.proc) { try { pm.proc.kill(); } catch {} pm.proc = null; execFile('logman', ['stop', 'RAHA_FPS', '-ets'], { windowsHide: true }, () => {}); } pm.apps.clear(); }
process.on('exit', pmStop);
// Önceki çalışmadan (zorla kapatma, elektrik kesilmesi) açık kalan FPS kayıt oturumları ölçümü bozar: açılışta kapatılır
for (const ad of ['RAHA_FPS', 'RAHA_FPS2']) execFile('logman', ['stop', ad, '-ets'], { windowsHide: true }, () => {});
function pmFps() {
  pmAdYenile();
  const cut = Date.now() - 1500; let best = null; pm.seen = [];
  for (const [ad, a] of pm.apps) {
    while (a.length && a[0][0] < cut) a.shift();
    if (a.length) pm.seen.push(ad + ' ' + a.length);
    if (a.length < 8 || PM_SKIP.has(ad.toLowerCase())) continue;
    const avg = a.reduce((t, x) => t + x[1], 0) / a.length;
    if (!best || a.length > best.n) best = { n: a.length, deger: Math.round(1000 / avg), uygulama: ad === '<unknown>' ? 'Oyun' : ad.replace(/\.exe$/i, ''), oyun: ad !== '<unknown>' };
  }
  // oyun: adı bilinen ve listede olmayan bir uygulama (adı bulunamayan kare çizici oyun moduna geçirmez)
  return best && { deger: best.deger, uygulama: best.uygulama, oyun: best.oyun };
}
// FPS izni: kullanıcıyı "Performance Log Users" grubuna ekler (SID ile; grup adı Windows diline göre değişir).
// Bilgisayarda Windows onay penceresi (UAC) açılır; üyelik yeni oturumda geçerli olur.
function fpsIzinVer() {
  const kul = (process.env.USERDOMAIN ? process.env.USERDOMAIN + '\\' : '') + os.userInfo().username;
  const ic = `try { Add-LocalGroupMember -SID S-1-5-32-559 -Member '${kul.replace(/'/g, "''")}' -ErrorAction Stop; exit 0 } catch { if ("$_" -match 'already|zaten' -or $_.FullyQualifiedErrorId -match 'MemberExists') { exit 0 }; exit 3 }`;
  const kod = Buffer.from(ic, 'utf16le').toString('base64');
  const dis = `try { $p = Start-Process powershell -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList '-NoProfile -EncodedCommand ${kod}' -ErrorAction Stop; exit $p.ExitCode } catch { exit 2 }`;
  return new Promise(res => execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', dis], { windowsHide: true, timeout: 180000 }, e => {
    const c = e ? (typeof e.code === 'number' ? e.code : 1) : 0;
    if (c === 0) pm.istendi = true;
    res(c === 0 ? { ok: true, mesaj: 'İzin verildi. Bilgisayarda oturumu kapatıp açınca FPS görünecek.' } : c === 2 ? { ok: false, mesaj: 'Bilgisayardaki onay penceresi kapatıldı.' } : { ok: false, mesaj: 'İzin verilemedi. Bu hesapta yönetici yetkisi gerekiyor.' });
  }));
}
async function pcInfo() {
  if (Date.now() - pcCache.at < 900) return pcCache.v;
  const [gpu, ag] = await Promise.all([gpuInfo(), netRate()]);
  const tot = os.totalmem(), used = tot - os.freemem();
  pmStart();
  pcCache = { at: Date.now(), v: { cpu: cpuPct(), ram: Math.round(used / tot * 100), ramGB: +(used / 1073741824).toFixed(1), ramToplam: Math.round(tot / 1073741824), gpu, ag, fps: pmFps(), fpsVar: fs.existsSync(PM_EXE), fpsCalisiyor: !!pm.proc, fpsGorulen: pm.seen, fpsIzin: pm.izinYok ? (pm.istendi ? 'oturum' : 'yok') : 'ok' } };
  return pcCache.v;
}

// ---------- Bildirimler: WhatsApp ve Discord (yardimci.exe Windows bildirimlerini okur; hiçbir yere kaydedilmez) ----------
const ntf = { at: 0, last: -1, list: [], busy: null, izinYok: false };
async function bildirimler(since) {
  if (Date.now() - ntf.at > 2500 && !ntf.busy) {
    ntf.busy = (async () => {
      try {
        const apps = (Array.isArray(config.bildirimUygulamalari) ? config.bildirimUygulamalari : ['whatsapp', 'discord']).map(String);
        const r = JSON.parse(await slow.run(['notifs', Math.max(0, ntf.last), apps], 8000));
        ntf.izinYok = false;
        if (ntf.last >= 0) for (const n of r.list) ntf.list.push(n);
        ntf.last = r.last; if (ntf.list.length > 40) ntf.list.splice(0, ntf.list.length - 40);
      } catch (e) { if (/IZIN_YOK/.test(e.message)) ntf.izinYok = true; }
      ntf.at = Date.now(); ntf.busy = null;
    })();
  }
  if (ntf.busy) await ntf.busy;
  if (ntf.izinYok) return { izinYok: true };
  if (!(since >= 0)) return { last: ntf.last, list: [] };
  return { last: ntf.last, list: ntf.list.filter(n => n.id > since) };
}

// ---------- PC'de tarayıcıda çalan videoyu tablete al ----------
function ytId(u) {
  try {
    const x = new URL(u);
    if (/(^|\.)youtube\.com$/.test(x.hostname)) {
      if (x.pathname === '/watch') return x.searchParams.get('v');
      const m = x.pathname.match(/^\/(shorts|live|embed)\/([\w-]{6,})/); if (m) return m[2];
    }
    if (x.hostname === 'youtu.be') return x.pathname.slice(1).split('/')[0];
  } catch {}
  return null;
}
async function videoTablete() {
  const v = JSON.parse(await fast.run(['browserVideo'], 10000));
  if (!/^https?:\/\//i.test(v.url || '')) throw new Error('Videonun adresi okunamadı.');
  let id = ytId(v.url); if (!/^[\w-]{6,20}$/.test(id || '')) id = null;
  const start = Math.max(0, Math.floor(v.pos || 0));
  const url = id ? `https://www.youtube.com/watch?v=${id}&t=${start}s` : v.url;
  fast.run(['mediaCmd', 'pause'], 8000).catch(() => {}); // beklemeden: tablet videoyu hemen açar
  return { url, yt: id, start, title: v.title || '', eslesti: !!v.match };
}
const SESLER = { alarm: 'Alarm02', zil: 'Ring06', bitti: 'Alarm01' }; // C:\Windows\Media içindeki sesler

// ---------- Ritim: PC'den çıkan sesin 16 frekans bandı (yardimci.exe ritim, yalnızca müzik ekranı açıkken) ----------
const rt = { proc: null, want: 0, last: null, max: null, timer: null };
function rtStart() {
  rt.want = Date.now();
  if (rt.proc) return;
  if (!fs.existsSync(HELPER_EXE)) return;
  const p = spawn(HELPER_EXE, ['ritim'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  rt.proc = p; let buf = '';
  p.stdout.on('data', d => {
    buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const ln of lines) {
      if (ln[0] !== 'b') continue;
      const v = ln.slice(2).split(' ').map(Number); if (v.length !== 16) continue;
      rt.last = v; rt.max = rt.max ? rt.max.map((m, i) => Math.max(m, v[i])) : v;
    }
  });
  p.on('exit', () => { if (rt.proc === p) { rt.proc = null; rt.last = rt.max = null; } });
  clearInterval(rt.timer);
  rt.timer = setInterval(() => { if (Date.now() - rt.want > 10000) rtStop(); }, 3000);
}
function rtStop() { clearInterval(rt.timer); if (rt.proc) { try { rt.proc.kill(); } catch {} rt.proc = null; } rt.last = rt.max = null; }
process.on('exit', rtStop);
function ritim() { rtStart(); const b = rt.max || rt.last; rt.max = null; return { b }; }

// ---------- Hava durumu (Open-Meteo; anahtar gerekmez, yalnızca şehrin koordinatı gönderilir) ----------
let havaCache = { at: 0, key: '', v: null };
async function havaBul(ad) {
  const q = String(ad || '').trim().slice(0, 60);
  if (!q) throw new Error('Şehir adı yaz.');
  const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=tr&format=json&name=' + encodeURIComponent(q), { signal: AbortSignal.timeout(10000) }).catch(() => null);
  if (!r || !r.ok) throw new Error('Şehir aranamadı; PC\'nin internetini kontrol et.');
  const g = (await r.json()).results?.[0];
  if (!g) throw new Error(`"${q}" bulunamadı.`);
  config.havaKonum = { ad: g.name, bolge: g.admin1 || g.country || '', lat: +g.latitude.toFixed(3), lon: +g.longitude.toFixed(3) };
  const { _pinYenilendi, ...save } = config;
  fs.writeFileSync(CFG_FILE, JSON.stringify(save, null, 2), 'utf8');
  havaCache.at = 0;
}
async function havaInfo() {
  const c = config.havaKonum;
  if (!c) return { yok: true };
  const key = c.lat + ',' + c.lon;
  if (havaCache.v && havaCache.key === key && Date.now() - havaCache.at < 10 * 60000) return havaCache.v;
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m&hourly=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&forecast_days=2&timezone=auto`;
  const r = await fetch(u, { signal: AbortSignal.timeout(10000) }).catch(() => null);
  if (!r || !r.ok) { if (havaCache.v) return havaCache.v; throw new Error('Hava durumu alınamadı.'); }
  const j = await r.json(), cu = j.current, h = j.hourly;
  let i = h.time.findIndex(t => t > cu.time); if (i < 0) i = 0;
  const saatler = [];
  for (let k = i; k < h.time.length && saatler.length < 5; k++) saatler.push({ saat: h.time[k].slice(11, 13), derece: Math.round(h.temperature_2m[k]), kod: h.weather_code[k], gunduz: !!h.is_day[k] });
  havaCache = { at: Date.now(), key, v: { sehir: c.ad, bolge: c.bolge, derece: Math.round(cu.temperature_2m), hissedilen: Math.round(cu.apparent_temperature), nem: cu.relative_humidity_2m, ruzgar: Math.round(cu.wind_speed_10m), kod: cu.weather_code, gunduz: !!cu.is_day, max: Math.round(j.daily.temperature_2m_max[0]), min: Math.round(j.daily.temperature_2m_min[0]), saatler } };
  return havaCache.v;
}

let shutdownPending = false;
const SHORTCUTS = {
  this_pc: ['Bu Bilgisayar açıldı.', () => start('explorer.exe', 'shell:MyComputerFolder')],
  downloads: ['İndirilenler açıldı.', () => start('explorer.exe', 'shell:Downloads')],
  documents: ['Belgeler açıldı.', () => start('explorer.exe', 'shell:Personal')],
  show_desktop: ['Masaüstü gösterildi.', () => keys(K.WIN, K.D)],
  screenshot: ['Ekran görüntüsü Resimler > Ekran Görüntüleri klasörüne kaydedildi.', () => keys(K.WIN, K.PRT)],
  snip: ['Ekran alıntısı aracı açıldı.', () => keys(K.WIN, K.SHIFT, K.S)],
  task_manager: ['Görev Yöneticisi açıldı.', () => keys(K.CTRL, K.SHIFT, K.ESC)],
  alt_tab: ['Pencere değiştirildi.', () => keys(K.ALT, K.TAB)],
  close_window: ['Aktif pencere kapatıldı.', () => keys(K.ALT, K.F4)],
  calculator: ['Hesap makinesi açıldı.', () => start('calc.exe')],
  settings: ['Ayarlar açıldı.', () => start('ms-settings:')],
  fullscreen: ['Tam ekran tuşu (F11) gönderildi.', () => keys(K.F11)],
  space: ['Boşluk tuşu gönderildi.', () => keys(K.SPACE)],
  lock: ['Bilgisayar kilitlendi.', () => fast.run(['lock'])],
  sleep: ['Bilgisayar uyku moduna alınıyor.', () => start('rundll32.exe', 'powrprof.dll,SetSuspendState 0,1,0')],
  whatsapp: ['WhatsApp açıldı.', () => openApp('WhatsApp').catch(() => openUrl('https://web.whatsapp.com'))],
  chrome: ['Chrome açıldı.', () => openApp('Google Chrome').catch(() => openApp('Chrome'))],
  youtube: ['YouTube açıldı.', () => openUrl('https://www.youtube.com')],
  yt_music: ['YouTube Music açıldı.', () => openUrl('https://music.youtube.com')],
  explorer: ['Dosya Gezgini açıldı.', () => start('explorer.exe')],
  notepad: ['Not Defteri açıldı.', () => start('notepad.exe')],
  task_view: ['Görev görünümü açıldı.', () => keys(K.WIN, K.TAB)],
  copy: ['Kopyalandı.', () => keys(K.CTRL, K.C)],
  paste: ['Yapıştırıldı.', () => keys(K.CTRL, K.V)],
  undo: ['Geri alındı.', () => keys(K.CTRL, K.Z)],
  monitor_off: ['Ekran kapatıldı. Fareyi oynatınca açılır.', () => fast.run(['monitorOff'])],
  spotify: ['Spotify açıldı.', () => openApp('Spotify')],
  discord: ['Discord açıldı.', () => openApp('Discord')],
  steam: ['Steam açıldı.', () => openApp('Steam')]
};

// ---------- Oyunlar ve popüler uygulamalar (Kumanda'nın üst şeridi) ----------
// Oyunlar Steam/Epic kayıtlarından, Windows'un "Programlar" listesinden ve bilinen oyun klasörlerinden bulunur.
// Kapak resmi oyunun adıyla Steam mağazasından bir kez indirilir ve PC'de saklanır.
const KAPAK_DIR = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'RAHA Kumanda', 'kapak');
const psOut = (cmd, ms = 20000) => execOut('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8;' + cmd], ms);
const oyunId = s => crypto.createHash('sha1').update(String(s).toLowerCase()).digest('hex').slice(0, 12);
const EXE_DISLA = /redist|unins|crash|report|setup|install|launcher|helper|anti-?cheat|_be\.exe$|battleye|dxsetup|cef|update|touchup|cleanup|activation|prereq|vcredist|dotnet|server/i;
const OYUN_DISLA = /redistributable|steamworks|proton|steam linux runtime|steamvr|launcher|\bsdk\b|anti-?cheat|ea app|ubisoft connect|overlay|social club|directx|benchmark|dedicated server/i;
function anaExe(dir, oynat = true) {
  let list = [];
  try { list = fs.readdirSync(dir).filter(f => /\.exe$/i.test(f)).map(f => ({ f, s: fs.statSync(path.join(dir, f)).size })); } catch { return null; }
  const play = oynat && list.find(x => /^play/i.test(x.f)); if (play) return path.join(dir, play.f);
  list = list.filter(x => !EXE_DISLA.test(x.f)).sort((a, b) => b.s - a.s);
  return list[0] ? path.join(dir, list[0].f) : null;
}
async function exeAdlari(exes) {
  if (!exes.length) return {};
  const lst = exes.map(e => "'" + e.replace(/'/g, "''") + "'").join(',');
  const out = await psOut(`$r=@{};foreach($p in @(${lst})){try{$v=(Get-Item -LiteralPath $p).VersionInfo;$n=$v.FileDescription;if(-not $n -or $n -match 'launcher|redirector'){$n=$v.ProductName};$r[$p]=$n}catch{}};$r|ConvertTo-Json -Compress`);
  try { return JSON.parse(out || '{}') || {}; } catch { return {}; }
}
async function steamOyunlari() {
  const out = [];
  const reg = await execOut('reg', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath']);
  const m = reg.match(/SteamPath\s+REG_SZ\s+(.+)/); if (!m) return out;
  const steam = m[1].trim().replace(/\//g, '\\');
  const libs = new Set([steam]);
  try { for (const x of fs.readFileSync(path.join(steam, 'steamapps', 'libraryfolders.vdf'), 'utf8').matchAll(/"path"\s+"([^"]+)"/g)) libs.add(x[1].replace(/\\\\/g, '\\')); } catch {}
  for (const lib of libs) {
    let files = []; try { files = fs.readdirSync(path.join(lib, 'steamapps')).filter(f => /^appmanifest_\d+\.acf$/.test(f)); } catch {}
    for (const f of files) {
      try {
        const t = fs.readFileSync(path.join(lib, 'steamapps', f), 'utf8');
        const appid = (t.match(/"appid"\s+"(\d+)"/) || [])[1], ad = (t.match(/"name"\s+"([^"]+)"/) || [])[1];
        if (!appid || !ad || OYUN_DISLA.test(ad) || appid === '228980') continue;
        out.push({ id: oyunId('steam' + appid), ad, kaynak: 'Steam', steam: appid, ac: 'steam://rungameid/' + appid });
      } catch {}
    }
  }
  return out;
}
function epicOyunlari() {
  const out = [], dir = path.join(process.env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests');
  let files = []; try { files = fs.readdirSync(dir).filter(f => f.endsWith('.item')); } catch { return out; }
  for (const f of files) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (!j.DisplayName || j.bIsApplication === false || OYUN_DISLA.test(j.DisplayName)) continue;
      out.push({ id: oyunId(j.InstallLocation || j.AppName), ad: j.DisplayName, kaynak: 'Epic', klasor: j.InstallLocation,
        ac: `com.epicgames.launcher://apps/${j.CatalogNamespace}%3A${j.CatalogItemId}%3A${j.AppName}?action=launch&silent=true` });
    } catch {}
  }
  return out;
}
async function kayitliOyunlar() {
  const out = await psOut("$k='HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*';" +
    "@(Get-ItemProperty $k -ErrorAction SilentlyContinue | ? { $_.DisplayName -and $_.InstallLocation -and $_.Publisher -match 'Electronic Arts|Rockstar|Ubisoft|Epic Games|Riot|Valve|Activision|Bethesda|Blizzard|CD PROJEKT|Bandai|Capcom|SEGA|Square Enix|Konami|2K|Bungie|Mojang|Wargaming|miHoYo|HoYoverse|Krafton|Garena' } | % { @{ n=$_.DisplayName; l=$_.InstallLocation; i=$_.DisplayIcon } }) | ConvertTo-Json -Compress");
  let list = []; try { list = JSON.parse(out || '[]'); } catch {}
  if (!Array.isArray(list)) list = [list];
  return list.filter(x => x && x.n && !OYUN_DISLA.test(x.n)).map(x => {
    const klasor = String(x.l).replace(/[\\"]+$/, '');
    let exe = String(x.i || '').replace(/"/g, '').replace(/,\s*-?\d+$/, '');
    if (!/\.exe$/i.test(exe) || EXE_DISLA.test(path.basename(exe)) || !fs.existsSync(exe)) exe = anaExe(klasor);
    return exe && fs.existsSync(klasor) ? { id: oyunId(klasor), ad: x.n, kaynak: 'PC', klasor, exe } : null;
  }).filter(Boolean);
}
function klasorOyunlari() {
  const pf = [process.env.ProgramFiles || 'C:\\Program Files', process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'];
  const kokler = [];
  for (const p of pf) kokler.push(path.join(p, 'Epic Games'), path.join(p, 'EA Games'), path.join(p, 'Rockstar Games'), path.join(p, 'Ubisoft', 'Ubisoft Game Launcher', 'games'), path.join(p, 'GOG Galaxy', 'Games'), path.join(p, 'Riot Games'));
  kokler.push('C:\\XboxGames', 'C:\\Games');
  const out = [];
  for (const kok of kokler) {
    let dirs = []; try { dirs = fs.readdirSync(kok, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch { continue; }
    for (const d of dirs) {
      if (/^(launcher|social club|directxredist|gamesave|launcherhelper|riot client|epic online services)$/i.test(d)) continue;
      const klasor = path.join(kok, d);
      let exe = anaExe(klasor);
      if (!exe) exe = anaExe(path.join(klasor, 'Content')) || anaExe(path.join(klasor, 'bin')) || anaExe(path.join(klasor, 'Binaries', 'Win64'));
      if (exe) out.push({ id: oyunId(klasor), ad: d.replace(/([a-z])([A-Z])/g, '$1 $2'), kaynak: 'PC', klasor, exe, adExe: anaExe(path.dirname(exe), false) || exe, tahmin: true });
    }
  }
  return out;
}
let oyunCache = { at: 0, list: null, p: null };
async function oyunlar(yenile) {
  if (oyunCache.list && !yenile && Date.now() - oyunCache.at < 30 * 60000) return oyunCache.list;
  if (oyunCache.p) return oyunCache.p;
  oyunCache.p = (async () => {
    const hepsi = [...await steamOyunlari(), ...epicOyunlari(), ...await kayitliOyunlar(), ...klasorOyunlari()];
    const gorulen = new Set(), list = [];
    for (const o of hepsi) {
      const k = (o.klasor || o.steam || o.id).toLowerCase().replace(/[\\/]+$/, '');
      if (gorulen.has(k) || gorulen.has(o.id)) continue; gorulen.add(k); gorulen.add(o.id); list.push(o);
    }
    // klasör adından tahmin edilen adlar yerine exe'nin kendi adını kullan ("GTAVEnhanced" → "Grand Theft Auto V Enhanced")
    const adlar = await exeAdlari(list.filter(o => o.tahmin).map(o => o.adExe));
    for (const o of list) if (o.tahmin && adlar[o.adExe] && adlar[o.adExe].trim().length > 2 && !/launcher|redirector/i.test(adlar[o.adExe])) o.ad = adlar[o.adExe].trim();
    for (const o of list) o.ad = o.ad.replace(/[™®©]/g, '').replace(/\s+/g, ' ').trim();
    list.sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    oyunCache = { at: Date.now(), list, p: null };
    return list;
  })().catch(e => { oyunCache.p = null; throw e; });
  return oyunCache.p;
}
async function oyunAc(id) {
  const o = (await oyunlar()).find(x => x.id === id); if (!o) throw new Error('Oyun bulunamadı; listeyi yenile.');
  if (o.ac) await start(o.ac);
  else { const p = spawn(o.exe, [], { cwd: path.dirname(o.exe), detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref(); }
  return `${o.ad} başlatılıyor…`;
}
// Kapak: Steam mağazasındaki yatay görsel (460x215). Bulunamazsa uygulama oyunun baş harfleriyle kendi kartını çizer.
const kapakBekleyen = new Map();
async function steamJson(u) { const r = await fetch(u, { signal: AbortSignal.timeout(10000), headers: { 'Accept-Language': 'tr' } }); if (!r.ok) throw new Error('steam ' + r.status); return r.json(); }
async function oyunKapak(id) {
  const o = (await oyunlar()).find(x => x.id === id); if (!o) return null;
  fs.mkdirSync(KAPAK_DIR, { recursive: true });
  const dosya = path.join(KAPAK_DIR, id + '.jpg'), yok = path.join(KAPAK_DIR, id + '.yok');
  if (fs.existsSync(dosya)) return dosya;
  try { if (Date.now() - fs.statSync(yok).mtimeMs < 24 * 3600000) return null; } catch {}
  if (kapakBekleyen.has(id)) return kapakBekleyen.get(id);
  const p = (async () => {
    try {
      let appid = o.steam;
      if (!appid) {
        const ara = o.ad.replace(/\b(enhanced|edition|remastered|definitive)\b/gi, m => m).slice(0, 80);
        const s = await steamJson('https://store.steampowered.com/api/storesearch/?cc=tr&l=turkish&term=' + encodeURIComponent(ara));
        const norm = t => t.toLowerCase().replace(/[™®©:'’\-]/g, '').replace(/\s+/g, ' ').trim();
        const items = s.items || [];
        appid = (items.find(i => norm(i.name) === norm(o.ad)) || items[0] || {}).id;
      }
      if (!appid) throw new Error('yok');
      const d = await steamJson(`https://store.steampowered.com/api/appdetails?filters=basic&appids=${appid}`);
      const img = d?.[appid]?.data?.header_image; if (!img) throw new Error('yok');
      const r = await fetch(img, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('yok');
      fs.writeFileSync(dosya, Buffer.from(await r.arrayBuffer()));
      return dosya;
    } catch { try { fs.writeFileSync(yok, ''); } catch {} return null; }
    finally { kapakBekleyen.delete(id); }
  })();
  kapakBekleyen.set(id, p); return p;
}
// Bilinen popüler uygulamalar: yalnızca PC'de kuruluysa (Windows Başlat listesinde varsa) gösterilir
const POPULER = [
  ['chrome', /^google chrome$/i, 'Chrome'], ['edge', /^microsoft edge$/i, 'Edge'], ['firefox', /^(mozilla )?firefox$/i, 'Firefox'], ['opera', /^opera( gx)?( browser)?$/i, 'Opera'], ['brave', /^brave$/i, 'Brave'],
  ['whatsapp', /^whatsapp$/i, 'WhatsApp'], ['discord', /^discord$/i, 'Discord'], ['telegram', /^telegram( desktop)?$/i, 'Telegram'], ['instagram', /^instagram$/i, 'Instagram'], ['tiktok', /^tiktok$/i, 'TikTok'],
  ['spotify', /^spotify$/i, 'Spotify'], ['netflix', /^netflix$/i, 'Netflix'], ['vlc', /^vlc media player$/i, 'VLC'],
  ['steam', /^steam$/i, 'Steam'], ['epic', /^epic games launcher$/i, 'Epic Games'], ['ea', /^ea$/i, 'EA'], ['rockstar', /^rockstar games launcher$/i, 'Rockstar'], ['ubisoft', /^ubisoft connect$/i, 'Ubisoft'], ['xbox', /^xbox$/i, 'Xbox'], ['battlenet', /^battle\.net$/i, 'Battle.net'], ['riot', /^riot client$/i, 'Riot'],
  ['vscode', /^visual studio code$/i, 'VS Code'], ['obs', /^obs studio/i, 'OBS'], ['word', /^word$/i, 'Word'], ['excel', /^excel$/i, 'Excel'], ['powerpoint', /^powerpoint$/i, 'PowerPoint'],
  ['teams', /^microsoft teams$/i, 'Teams'], ['zoom', /^zoom( workplace)?$/i, 'Zoom'], ['capcut', /^capcut$/i, 'CapCut'], ['photoshop', /photoshop/i, 'Photoshop'], ['chatgpt', /^chatgpt$/i, 'ChatGPT']
];
let uygCache = { at: 0, list: null };
async function populerUygulamalar() {
  if (uygCache.list && Date.now() - uygCache.at < 10 * 60000) return uygCache.list;
  let apps = []; try { apps = JSON.parse(await psOut('@(Get-StartApps | % { @{ n=$_.Name; a=$_.AppID } }) | ConvertTo-Json -Compress') || '[]'); } catch {}
  if (!Array.isArray(apps)) apps = [apps];
  const list = [];
  for (const [key, re, ad] of POPULER) { const a = apps.find(x => x && re.test(String(x.n).trim())); if (a) list.push({ key, ad, appid: a.a }); }
  uygCache = { at: Date.now(), list };
  return list;
}
async function uygulamaAc(key) {
  const a = (await populerUygulamalar()).find(x => x.key === key); if (!a) throw new Error('Uygulama bulunamadı.');
  await start('explorer.exe', 'shell:AppsFolder\\' + a.appid);
  return `${a.ad} açıldı.`;
}

// Şu an çalan parça. Kapak resmi yalnızca parça değişince okunur.
let mediaArt = { key: '', buf: null, type: '' };
// Only requested while the user has enabled the lyrics view.
async function onyxLyrics(url) {
  const get = k => (url.searchParams.get(k)||'').trim().slice(0,180);
  let title=get('title').replace(/\s*[\[(](?:official|lyrics?|audio|video|4k|hd|klip|sözleri)[^\])]*[\])]/gi,'').trim();
  let artist=get('artist').replace(/\s*-\s*Topic$/i,'').trim();
  const split=title.split(/\s+[-–—]\s+/);
  if(split.length===2 && (!artist||split[0].toLowerCase()===artist.toLowerCase()))[artist,title]=split;
  if(!title||!artist)return {};
  const duration=Number(get('len'))||0;
  const q=new URLSearchParams({track_name:title,artist_name:artist});
  const res=await fetch('https://lrclib.net/api/search?'+q,{
    headers:{'User-Agent':'RAHA Onyx/1.1 (https://github.com/xnynramazanx-bot/raha-kumanda)'},
    redirect:'error',signal:AbortSignal.timeout(8000)
  });
  if(!res.ok)throw Error('Lyrics unavailable');
  const norm=s=>String(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu,'');
  const gap=x=>duration&&x.duration?Math.abs(duration-x.duration):0;
  const matches=(await res.json()).filter(x=>norm(x.trackName)===norm(title)&&norm(x.artistName).includes(norm(artist))&&gap(x)<12);
  const score=x=>gap(x)+(x.syncedLyrics?0:3);
  const hit=matches.sort((a,b)=>score(a)-score(b))[0];
  if(!hit)return {};
  return {synced:(gap(hit)<=4&&hit.syncedLyrics||'').slice(0,80000),plain:(hit.plainLyrics||'').slice(0,80000),instrumental:!!hit.instrumental};
}
async function mediaInfo() {
  const j = JSON.parse(await fast.run(['mediaInfo', false], 8000).catch(() => '{}') || '{}');
  if (!j.status) return { status: 'none' };
  const key = [j.app, j.title, j.artist].join('|');
  if (key !== mediaArt.key) mediaArt = { key, buf: null, type: '', tries: 0, at: 0 };
  // Windows kapağı şarkı değişince biraz geç verebilir: yoksa birkaç kez daha dene
  if (!mediaArt.buf && mediaArt.tries < 8 && Date.now() - mediaArt.at > 2500) {
    mediaArt.tries++; mediaArt.at = Date.now();
    try {
      const a = JSON.parse(await fast.run(['mediaInfo', true], 10000));
      if (a.art && [a.app, a.title, a.artist].join('|') === key) Object.assign(mediaArt, { buf: Buffer.from(a.art, 'base64'), type: /^image\/(png|jpeg|gif|webp|bmp)$/.test(a.artType) ? a.artType : 'image/jpeg' });
    } catch {}
  }
  // Tarayıcılar konumu seyrek bildirir: son bildirimden bu yana geçen süreyi ekle
  let pos = Number(j.pos) || 0;
  if (j.status === 'Playing' && j.upd > 0) pos += Math.max(0, Date.now() - j.upd) / 1000;
  if (j.len) pos = Math.min(pos, j.len);
  delete j.upd;
  return { ...j, pos, art: mediaArt.buf ? crypto.createHash('sha1').update(key).digest('hex').slice(0, 12) : '' };
}

// ---------- Ortak araçlar (butonlar, yerel komutlar ve RAHA ajanı aynı fonksiyonları kullanır) ----------
// ---------- Türkçe müzik türleri ----------
// Her tür için birkaç arama; YouTube'dan rastgele bir şarkı seçilip YT Music'te o şarkının radyosu açılır (benzerleriyle devam eder)
const TURLER = {
  pop: { ad: 'Pop', ara: ['türkçe pop şarkılar', 'yeni türkçe pop hit', 'türkçe pop 2025', 'en çok dinlenen türkçe pop'] },
  rap: { ad: 'Rap', ara: ['türkçe rap', 'türkçe rap yeni', 'türkçe rap hit şarkılar', 'türkçe rap şarkıları 2025'] },
  turku: { ad: 'Türkü', ara: ['türkü', 'en güzel türküler', 'trt türkü', 'anadolu türküleri', 'bağlama türkü'] },
  bozlak: { ad: 'Bozlak', ara: ['bozlak', 'bozlak uzun hava', 'kırşehir bozlak', 'neşet ertaş bozlak'] },
  oyun: { ad: 'Oyun Havası', ara: ['oyun havası', 'hareketli oyun havası', 'ankara oyun havası', 'düğün oyun havası'] },
  halay: { ad: 'Halay', ara: ['halay', 'hareketli halay', 'grani halay', 'düğün halayı'] },
  hareketli: { ad: 'Hareketli', ara: ['hareketli türkçe şarkılar', 'türkçe dans şarkıları', 'türkçe parti şarkıları', 'hareketli türkçe pop'] },
  arabesk: { ad: 'Arabesk', ara: ['arabesk', 'arabesk damar', 'müslüm gürses', 'ferdi tayfur', 'orhan gencebay'] },
  damar: { ad: 'Damar', ara: ['damar şarkılar', 'damar arabesk', 'duygusal damar türkçe'] },
  duygusal: { ad: 'Duygusal', ara: ['duygusal türkçe şarkılar', 'türkçe slow şarkılar', 'hüzünlü türkçe şarkılar'] },
  rock: { ad: 'Rock', ara: ['türkçe rock', 'anadolu rock', 'türkçe rock şarkılar'] },
  sanat: { ad: 'Sanat Müziği', ara: ['türk sanat müziği', 'tsm şarkılar', 'zeki müren', 'türk sanat müziği klasikleri'] },
  karadeniz: { ad: 'Karadeniz', ara: ['karadeniz şarkıları', 'kemençe horon', 'karadeniz horon'] },
  nostalji: { ad: "90'lar", ara: ["90'lar türkçe pop", '90lar türkçe şarkılar', 'nostalji türkçe pop', "2000'ler türkçe pop"] },
  akustik: { ad: 'Akustik', ara: ['türkçe akustik', 'akustik türkçe cover', 'türkçe akustik şarkılar'] },
  roman: { ad: 'Roman Havası', ara: ['roman havası', 'roman havası oyun', 'trakya roman havası'] },
  zeybek: { ad: 'Zeybek', ara: ['zeybek', 'ege zeybek', 'harmandalı zeybek'] },
  ilahi: { ad: 'İlahi', ara: ['ilahiler', 'en güzel ilahiler', 'tasavvuf müziği'] }
};
const trKey = s => String(s || '').toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c]).replace(/[^a-z0-9]/g, '');
function turBul(g) {
  const k = trKey(g); if (!k) return null;
  if (/karisik|rastgele|random|mix/.test(k)) return 'karisik';
  if (TURLER[k]) return k;
  for (const [id, t] of Object.entries(TURLER)) if (trKey(t.ad) === k || k.includes(id) || k.includes(trKey(t.ad))) return id;
  if (/oyunhava/.test(k)) return 'oyun';
  if (/90|nostalji|eski/.test(k)) return 'nostalji';
  if (/slow|huzun/.test(k)) return 'duygusal';
  if (/tsm|sanat/.test(k)) return 'sanat';
  return null;
}
function ytGet(u) {
  return new Promise((res, rej) => {
    const r = https.get(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36', 'Accept-Language': 'tr-TR,tr;q=0.9' }, timeout: 8000 }, s => {
      if (s.statusCode !== 200) { s.resume(); return rej(new Error('YouTube ' + s.statusCode)); }
      let d = ''; s.setEncoding('utf8'); s.on('data', c => d += c); s.on('end', () => res(d));
    });
    r.on('timeout', () => r.destroy(new Error('YouTube zaman aşımı'))); r.on('error', rej);
  });
}
const sonCalinan = [];
async function turCal(id) {
  const ids = Object.keys(TURLER);
  if (id === 'karisik') id = ids[crypto.randomInt(ids.length)];
  const t = TURLER[id], q = t.ara[crypto.randomInt(t.ara.length)];
  try {
    const h = await ytGet('https://www.youtube.com/results?search_query=' + encodeURIComponent(q) + '&sp=EgIQAQ%3D%3D');
    const list = [], seen = new Set();
    for (const m of h.matchAll(/"videoRenderer":\{"videoId":"([\w-]{11})"[\s\S]{0,1500}?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g)) {
      if (seen.has(m[1])) continue; seen.add(m[1]);
      let title = m[2]; try { title = JSON.parse('"' + title + '"'); } catch {}
      if (/#shorts|\bbeat\b|instrumental|enstr[üu]mantal|altyap[ıi]|karaoke|nas[ıi]l [çc]al[ıi]n[ıi]r|ders/i.test(title)) continue; // şarkı olmayanları ele
      list.push({ v: m[1], title });
      if (list.length >= 15) break;
    }
    const fresh = list.filter(x => !sonCalinan.includes(x.v)), pool = fresh.length ? fresh : list;
    if (!pool.length) throw new Error('sonuç yok');
    const pick = pool[crypto.randomInt(pool.length)];
    sonCalinan.push(pick.v); if (sonCalinan.length > 30) sonCalinan.shift();
    await openUrl(`https://music.youtube.com/watch?v=${pick.v}&list=RDAMVM${pick.v}`);
    return `${t.ad} açıldı: ${pick.title}`;
  } catch (e) {
    await openUrl('https://music.youtube.com/search?q=' + encodeURIComponent(q));
    return `${t.ad}: YouTube Music'te "${q}" arandı.`;
  }
}

async function executeTool(name, a = {}) {
  switch (name) {
    case 'set_volume': { const v = clamp(a.level); await fast.run(['setVolume', v]); return `Ses yüzde ${v}.`; }
    case 'change_volume': { const d = clamp(a.delta, -100, 100); const r = await fast.run(['changeVolume', d]); return `Ses yüzde ${r}.`; }
    case 'mute': { const r = await fast.run(['mute', a.on === undefined ? null : !!a.on]); return r === 'True' ? 'Ses kapatıldı.' : 'Ses açıldı.'; }
    case 'set_brightness': { const v = clamp(a.level); await slow.run(['setBright', v]); return `Parlaklık yüzde ${v}.`; }
    case 'change_brightness': { const cur = Number(await slow.run(['getBright'])); if (cur < 0) throw new Error('Bu ekran parlaklık ayarını desteklemiyor.'); const v = clamp(cur + clamp(a.delta, -100, 100)); await slow.run(['setBright', v]); return `Parlaklık yüzde ${v}.`; }
    case 'media': {
      const map = { play_pause: [K.PLAY, 'Oynat/duraklat gönderildi.'], next: [K.NEXT, 'Sonraki parçaya geçildi.'], previous: [K.PREV, 'Önceki parçaya dönüldü.'] };
      const m = map[a.command]; if (!m) throw new Error('Bilinmeyen medya komutu');
      // Önce Windows medya oturumu (oyun açıkken de çalışır), olmazsa medya tuşu
      const r = await fast.run(['mediaCmd', String(a.command || '')], 8000).catch(() => 'YOK');
      if (r === 'YOK') { await keys(m[0]); return m[1]; }
      const [st, title] = r.split('|');
      if (st === 'PAUSED') return 'Müzik duraklatıldı.';
      if (st === 'PLAYING') return title ? `Çalıyor: ${title}` : 'Müzik devam ediyor.';
      return m[1];
    }
    case 'play_music': {
      const tur = turBul(a.genre || a.tur);
      if (tur) return turCal(tur);
      if (a.query && String(a.query).trim()) { await openUrl('https://music.youtube.com/search?q=' + encodeURIComponent(a.query)); return `YouTube Music'te "${a.query}" arandı. Tarayıcıda açıldı; çalmak için sonuca dokunmak gerekebilir.`; }
      return turCal('karisik');
    }
    case 'open_app': { const n = String(a.name || '').trim(); if (!n) throw new Error('Uygulama adı yok'); const r = await openApp(n); return `${r} açıldı.`; }
    case 'open_url': { await openUrl(String(a.url)); return 'Adres tarayıcıda açıldı.'; }
    case 'web_search': {
      const q = encodeURIComponent(String(a.query || ''));
      const url = a.site === 'youtube' ? 'https://www.youtube.com/results?search_query=' + q : 'https://www.google.com/search?q=' + q;
      await openUrl(url); return `${a.site === 'youtube' ? 'YouTube' : 'Google'}'da "${a.query}" arandı.`;
    }
    case 'oyun_ac': return oyunAc(String(a.id || ''));
    case 'uygulama_ac': return uygulamaAc(String(a.key || ''));
    case 'pc_shortcut': { const sc = SHORTCUTS[a.name]; if (!sc) throw new Error('Bilinmeyen kısayol'); await sc[1](); return sc[0]; }
    case 'custom': {
      const c = config.ozelKisayollar[Number(a.index)]; if (!c) throw new Error('Kısayol yok');
      if (/^https?:\/\//i.test(c.ac)) await openUrl(c.ac); else if (fs.existsSync(c.ac)) await start(c.ac); else await openApp(c.ac);
      return `${c.ad} açıldı.`;
    }
    case 'power': {
      const delay = clamp(a.delay_seconds ?? 60, 0, 86400);
      if (a.action === 'cancel') { await start('shutdown.exe', '/a').catch(() => {}); shutdownPending = false; return 'Planlanan kapatma iptal edildi.'; }
      if (a.action === 'shutdown') { await start('shutdown.exe', `/s /t ${delay}`); shutdownPending = true; return `Bilgisayar ${delay} saniye sonra kapanacak. İptal için "iptal" de.`; }
      if (a.action === 'restart') { await start('shutdown.exe', `/r /t ${delay}`); shutdownPending = true; return `Bilgisayar ${delay} saniye sonra yeniden başlayacak. İptal için "iptal" de.`; }
      throw new Error('Bilinmeyen güç işlemi');
    }
    case 'type_text': {
      const t = String(a.text || ''); if (!t) throw new Error('Yazı boş');
      await slow.run(['clip', String(t)]); await keys(K.CTRL, K.V);
      if (a.enter) await keys(K.ENTER);
      return 'Yazı aktif pencereye yazıldı.';
    }
    case 'press_key': {
      const map = { enter: [K.ENTER], backspace: [K.BACK], escape: [K.ESC], tab: [K.TAB], left: [K.LEFT], right: [K.RIGHT], up: [K.UP], down: [K.DOWN], space: [K.SPACE] };
      const k = map[a.key]; if (!k) throw new Error('Bilinmeyen tuş'); await keys(...k); return 'Tuş gönderildi.';
    }
    case 'mic_mute': {
      const r = await fast.run(['micMute', a.on === undefined ? null : !!a.on]);
      return r === 'True' ? 'Mikrofon kapatıldı.' : 'Mikrofon açıldı.';
    }
    case 'app_volume': {
      const apps = JSON.parse(await fast.run(['appVols']) || '[]');
      const q = String(a.app || '').toLocaleLowerCase('tr').trim();
      const hit = apps.find(x => x.Id === q) || apps.find(x => x.Name.toLocaleLowerCase('tr').includes(q) || x.Id.includes(q));
      if (!q || !hit) return 'Ses çıkaran uygulamalar: ' + (apps.map(x => `${x.Name} %${x.Vol}${x.Mute ? ' (sessiz)' : ''}`).join(', ') || 'yok') + '.';
      const lvl = a.level === undefined || a.level === null ? -1 : clamp(a.level) / 100;
      const mute = a.mute === undefined || a.mute === null ? -1 : (a.mute ? 1 : 0);
      await fast.run(['setApp', hit.Id, lvl, mute]);
      return `${hit.Name}: ` + (mute === 1 ? 'sessize alındı' : lvl >= 0 ? `ses yüzde ${Math.round(lvl * 100)}` : 'ses açıldı') + '.';
    }
    case 'now_playing': {
      const m = await mediaInfo();
      if (m.status === 'none' || !m.title) return 'Şu an çalan bir şey görünmüyor.';
      return `${m.app}: ${m.title}${m.artist ? ' - ' + m.artist : ''}${m.status === 'Paused' ? ' (duraklatıldı)' : ''}.`;
    }
    case 'pc_status': {
      const st = await getState(); const now = new Date();
      return `Saat ${now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}, ${now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })}. Ses yüzde ${st.vol}${st.mute ? ' (sessiz)' : ''}.` +
        (st.bright >= 0 ? ` Parlaklık yüzde ${st.bright}.` : '') + (st.battery >= 0 ? ` Pil yüzde ${st.battery}.` : '');
    }
  }
  throw new Error('Bilinmeyen araç: ' + name);
}
// ---------- HTTP ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.jpg': 'image/jpeg' };
// Sahne videoları: public\sahne-video klasörüne konan .mp4/.webm dosyaları sahne listesinde çıkar (ad dosya adından gelir)
function sahneVideolari() {
  const dir = path.join(PUB, 'sahne-video');
  try { return fs.readdirSync(dir).filter(f => /\.(mp4|webm)$/i.test(f)).sort().map(f => ({ dosya: 'sahne-video/' + encodeURIComponent(f), ad: f.replace(/\.(mp4|webm)$/i, '').replace(/^\d+[\s._-]*/, '').replace(/[_-]+/g, ' ').trim() })); }
  catch { return []; }
}
function send(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
function readBody(req, limit) {
  return new Promise((ok, fail) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { fail(new Error('Çok büyük')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks))); req.on('error', fail);
  });
}
let mouseAcc = { dx: 0, dy: 0 }, mouseBusy = false;
async function flushMouse() {
  if (mouseBusy) return; mouseBusy = true;
  while (mouseAcc.dx || mouseAcc.dy) { const { dx, dy } = mouseAcc; mouseAcc = { dx: 0, dy: 0 }; await fast.run(['move', Math.round(dx), Math.round(dy)]).catch(() => {}); }
  mouseBusy = false;
}

// ---------- Güvenlik ----------
// Yalnızca ev ağı (özel IP), bu PC ve Tailscale adresleri bağlanabilir.
function isLocalClient(ip) {
  ip = String(ip || '').replace(/^::ffff:/, '');
  if (ip === '::1' || ip.startsWith('127.')) return true;
  if (/^(10\.|192\.168\.|169\.254\.)/.test(ip)) return true;
  let m = ip.match(/^172\.(\d+)\./); if (m && +m[1] >= 16 && +m[1] <= 31) return true;
  m = ip.match(/^100\.(\d+)\./); if (m && +m[1] >= 64 && +m[1] <= 127) return true; // Tailscale
  return /^f[cd]/i.test(ip) || /^fe80/i.test(ip);
}
// Host başlığı yalnızca IP, localhost ya da bu PC'nin adı olabilir: kötü niyetli bir sitenin
// alan adını 127.0.0.1'e çevirip PC'deki tarayıcı üzerinden PIN denemesini (DNS rebinding) engeller.
function hostOk(req) {
  const h = String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  if (!h) return true;
  const pc = os.hostname().toLowerCase();
  if (h === 'localhost' || h === pc || h.startsWith(pc + '.')) return true; // NOYAN, noyan.local, Tailscale adı
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || /^[0-9a-f:]+$/.test(h);
}
// Yanlış PIN sınırı: yalnızca FARKLI yanlış PIN'ler sayılır. Uygulama eski/kayıtlı PIN'le arka arkaya istek
// atınca (saat, müzik, sıcaklık…) aynı PIN tekrar tekrar sayılıp cihaz kilitleniyordu; tahmin etmek ise farklı PIN gerektirir.
const HAK = 10, KILIT_DK = 1;
const genelHata = { pins: new Set(), at: 0 }; // tüm ağ: farklı adreslerden tahmin denemelerine karşı
const fails = new Map(); // ip -> { pins:Set, until }
const knownDevices = new Set();
function checkPin(req) {
  const ip = req.socket.remoteAddress;
  const yerel = /^(::1|(::ffff:)?127\.)/.test(String(ip));
  const f = yerel ? null : fails.get(ip);
  if (f && f.until > Date.now()) return { blocked: Math.ceil((f.until - Date.now()) / 60000) };
  if (Date.now() - genelHata.at > 15 * 60000) genelHata.pins.clear();
  if (genelHata.pins.size >= 50 && !knownDevices.has(ip)) return { blocked: 15 }; // bilinen cihazlar etkilenmez
  const verilen = String(req.headers['x-pin'] || '');
  const given = Buffer.from(verilen.padEnd(32).slice(0, 32));
  const ok = verilen && crypto.timingSafeEqual(given, Buffer.from(String(config.pin).padEnd(32).slice(0, 32)));
  if (ok) {
    fails.delete(ip);
    if (!knownDevices.has(ip)) { knownDevices.add(ip); console.log(`[Güvenlik] Cihaz bağlandı: ${ip.replace(/^::ffff:/, '')}`); }
    return { ok: true };
  }
  if (yerel || !verilen) return { ok: false, left: HAK }; // bu PC'den gelen ya da boş PIN kilitlemez
  const k = crypto.createHash('sha256').update(verilen).digest('hex');
  const kayit = f && f.until <= Date.now() && f.pins.size >= HAK ? null : f; // kilit bittiyse sıfırdan
  const pins = kayit ? kayit.pins : new Set();
  pins.add(k); genelHata.pins.add(k); genelHata.at = Date.now();
  const kilit = pins.size >= HAK;
  fails.set(ip, { pins, until: kilit ? Date.now() + KILIT_DK * 60000 : 0 });
  if (kilit) console.log(`[Güvenlik] ${ip.replace(/^::ffff:/, '')} ${HAK} farklı yanlış PIN denedi, ${KILIT_DK} dakika beklemesi gerekiyor.`);
  return { ok: false, left: Math.max(0, HAK - pins.size) };
}
function securityHeaders(res) {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin'); // YouTube gömülü oynatıcı için yalnızca site kökü gider
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src https://www.youtube-nocookie.com https://www.youtube.com; frame-ancestors 'none'");
}

async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  if (!isLocalClient(req.socket.remoteAddress) || !hostOk(req)) { req.socket.destroy(); return; }
  securityHeaders(res);
  try {
    // APK'nın ağda PC'yi bulması için (bilgi vermez, PIN gerekmez)
    if (url.pathname === '/ping') return send(res, 200, { raha: true, host: os.hostname(), now: Date.now(), tz: new Date().getTimezoneOffset() });
    if (url.pathname === '/ekran-akis' && req.method === 'GET') {
      const b = String(url.searchParams.get('b') || ''), until = akisBilet.get(b);
      akisBilet.delete(b); // tek kullanımlık
      if (!until || until < Date.now()) return send(res, 401, { error: 'Bilet geçersiz' });
      const w = clamp(url.searchParams.get('w') || 1280, 320, 1920), q = clamp(url.searchParams.get('q') || 55, 20, 90), fps = clamp(url.searchParams.get('fps') || 8, 1, 25), m = clamp(url.searchParams.get('m') || 0, 0, 8);
      if (m >= 1) { clearTimeout(ikinci.t); ikinci.t = null; }
      const a = akisAc(w, q, fps, m);
      res.writeHead(200, { 'Content-Type': 'multipart/x-mixed-replace; boundary=kare', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      req.socket.setNoDelay(true);
      a.clients.add(res);
      if (a.last) { res.write(`--kare\r\nContent-Type: image/jpeg\r\nContent-Length: ${a.last.length}\r\n\r\n`); res.write(a.last); res.write('\r\n'); }
      req.on('close', () => akisBirak(w, q, fps, m, res));
      return;
    }
    if (url.pathname.startsWith('/api/')) {
      const auth = checkPin(req);
      if (auth.blocked) return send(res, 429, { error: `Çok fazla yanlış PIN. ${auth.blocked} dakika bekle.` });
      if (!auth.ok) return send(res, 401, { error: auth.left ? `PIN hatalı (${auth.left} hakkın kaldı)` : 'PIN hatalı' });
      if (url.pathname === '/api/state' && req.method === 'GET') return send(res, 200, { ...(await getState()), custom: config.ozelKisayollar.map(c => ({ ad: c.ad, ikon: c.ikon || 'yildiz' })) });
      if (url.pathname === '/api/lyrics' && req.method === 'GET') {
        try { return send(res,200,await onyxLyrics(url)); }
        catch { return send(res,503,{error:'Şarkı sözlerine ulaşılamadı.'}); }
      }
      if (url.pathname === '/api/media' && req.method === 'GET') return send(res, 200, await mediaInfo());
      if (url.pathname === '/api/media/art' && req.method === 'GET') {
        if (!mediaArt.buf) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': mediaArt.type, 'Cache-Control': 'private, max-age=600' }); return res.end(mediaArt.buf);
      }
      if (url.pathname === '/api/ritim' && req.method === 'GET') return send(res, 200, ritim());
      if (url.pathname === '/api/pc' && req.method === 'GET') return send(res, 200, { ...(await pcInfo()), pil: pilInfo() });
      if (url.pathname === '/api/zamanlayici' && req.method === 'GET') return send(res, 200, zamanDurum());
      if (url.pathname === '/api/ekran/ikinci' && req.method === 'POST') return send(res, 200, { list: await ikinciAc() });
      if (url.pathname === '/api/ekran/birak' && req.method === 'POST') { akisBirakCihaz(req.socket.remoteAddress); return send(res, 200, { ok: true }); }
      if (url.pathname === '/api/ekranlar' && req.method === 'GET') return send(res, 200, { list: JSON.parse((await execOut(HELPER_EXE, ['ekranlar'])) || '[]') });
      if (url.pathname === '/api/ekran/bilet' && req.method === 'GET') {
        const b = crypto.randomBytes(18).toString('hex');
        const now = Date.now(); for (const [k, t] of akisBilet) if (t < now) akisBilet.delete(k);
        akisBilet.set(b, now + 30000);
        return send(res, 200, { bilet: b });
      }
      if (url.pathname === '/api/ekran' && req.method === 'GET') {
        const w = clamp(url.searchParams.get('w') || 960, 320, 1920), q = clamp(url.searchParams.get('q') || 55, 20, 90);
        const jpg = Buffer.from(await ekranH().run(['screen', w, q], 8000), 'base64');
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store', 'Content-Length': jpg.length });
        return res.end(jpg);
      }
      if (url.pathname === '/api/giden' && req.method === 'POST') {
        // masaüstü penceresinden: dosya telefona/tablete gitmek üzere sıraya girer
        const ad = path.basename(String(url.searchParams.get('ad') || 'dosya').normalize('NFC')).replace(/[\x00-\x1f]/g, '').slice(0, 180) || 'dosya';
        const hedef = String(url.searchParams.get('hedef') || '').split(',').filter(ip => cihazlar.has(ip)); // boş: "dosya al" açık her cihaz
        const id = ++giden.n, file = path.join(GIDEN_DIR, String(id));
        let size = 0;
        await new Promise((ok, fail) => {
          const out = fs.createWriteStream(file);
          req.on('data', c => { size += c.length; });
          req.on('aborted', () => { out.destroy(); fail(new Error('Yarıda kaldı')); });
          out.on('error', fail); out.on('finish', ok); req.pipe(out);
        }).catch(e => { try { fs.unlinkSync(file); } catch {} throw e; });
        giden.list.push({ id, ad, boyut: size, at: Date.now(), file, hedef: hedef.length ? hedef : null, alan: new Set() });
        console.log(`[Dosya] ${ad} (${(size / 1048576).toFixed(1)} MB) telefona gönderilmek üzere hazır.`);
        return send(res, 200, { ok: true, id });
      }
      if (url.pathname === '/api/gelen' && req.method === 'GET') {
        const since = parseInt(url.searchParams.get('since'), 10), ip = req.socket.remoteAddress, al = url.searchParams.get('al') !== '0';
        if (url.searchParams.has('ad') && !yerelIp(ip)) cihazlar.set(ip, { ad: String(url.searchParams.get('ad')).replace(/[\x00-\x1f<>]/g, '').slice(0, 40) || 'Cihaz', al, at: Date.now() });
        const bana = g => g.hedef ? g.hedef.includes(ip) : al; // seçilerek gönderilen her zaman, "Tümü" yalnızca dosya alan cihazlara
        return send(res, 200, { son: giden.n, list: Number.isFinite(since) ? giden.list.filter(g => g.id > since && bana(g)).map(({ id, ad, boyut, at }) => ({ id, ad, boyut, yas: Date.now() - at })) : [] });
      }
      if (url.pathname === '/api/cihazlar' && req.method === 'GET') {
        return send(res, 200, { list: [...cihazlar.entries()].filter(([, c]) => Date.now() - c.at < 12000).map(([ip, c]) => ({ ip, ad: cihazAd(ip), al: c.al })) });
      }
      if (url.pathname === '/api/giden/durum' && req.method === 'GET') {
        const g = giden.list.find(x => x.id === parseInt(url.searchParams.get('id'), 10));
        if (!g) return send(res, 404, { error: 'Dosya artık yok' });
        return send(res, 200, { alan: [...g.alan].map(cihazAd), hedef: (g.hedef || []).map(cihazAd) });
      }
      if (url.pathname === '/api/gelen/dosya' && req.method === 'GET') {
        const g = giden.list.find(x => x.id === parseInt(url.searchParams.get('id'), 10));
        if (!g || !fs.existsSync(g.file)) return send(res, 404, { error: 'Dosya artık yok' });
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': g.boyut, 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(g.ad)}` });
        const ip = req.socket.remoteAddress; res.on('finish', () => g.alan.add(ip)); // indi: masaüstü penceresi "✓ indi" gösterir
        return fs.createReadStream(g.file).pipe(res);
      }
      if (url.pathname === '/api/birak' && req.method === 'POST') { birakAc(); return send(res, 200, { ok: true }); }
      if (url.pathname === '/api/dosya' && req.method === 'POST') {
        // telefondan/tabletten gelen dosya doğrudan diske akar (bellekte tutulmaz): İndirilenler\RAHA
        const ad0 = String(url.searchParams.get('ad') || 'dosya').normalize('NFC');
        let ad = path.basename(ad0).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^[. ]+|[. ]+$/g, '').slice(0, 180) || 'dosya';
        if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(ad)) ad = '_' + ad;
        const dir = path.join(os.homedir(), 'Downloads', 'RAHA');
        fs.mkdirSync(dir, { recursive: true });
        const ext = path.extname(ad), base = ad.slice(0, ad.length - ext.length);
        let file = path.join(dir, ad), n = 1;
        while (fs.existsSync(file)) file = path.join(dir, `${base} (${++n})${ext}`);
        const LIMIT = 8 * 1024 * 1024 * 1024; let size = 0;
        await new Promise((ok, fail) => {
          const out = fs.createWriteStream(file + '.part');
          req.on('data', c => { size += c.length; if (size > LIMIT) { req.destroy(); out.destroy(); fail(new Error('Dosya 8 GB\'tan büyük')); } });
          req.on('aborted', () => { out.destroy(); fail(new Error('Gönderim yarıda kaldı')); });
          out.on('error', fail); out.on('finish', ok);
          req.pipe(out);
        }).catch(e => { try { fs.unlinkSync(file + '.part'); } catch {} throw e; });
        fs.renameSync(file + '.part', file);
        console.log(`[Dosya] ${path.basename(file)} alındı (${(size / 1048576).toFixed(1)} MB) → İndirilenler\\RAHA`);
        return send(res, 200, { ok: true, dosya: path.basename(file), boyut: size });
      }
      if (url.pathname === '/api/gonder/resim' && req.method === 'POST') {
        // telefondan gelen fotoğraf Resimler\RAHA klasörüne kaydedilir ve PC'nin panosuna konur
        const buf = await readBody(req, 20 * 1024 * 1024);
        const ext = /png/.test(req.headers['content-type'] || '') ? '.png' : /jpe?g/.test(req.headers['content-type'] || '') ? '.jpg' : '';
        if (!ext) throw new Error('Yalnızca JPEG ya da PNG');
        const dir = path.join(os.homedir(), 'Pictures', 'RAHA');
        fs.mkdirSync(dir, { recursive: true });
        const d = new Date(), p2 = n => String(n).padStart(2, '0');
        const file = path.join(dir, `Tabletten ${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}.${p2(d.getMinutes())}.${p2(d.getSeconds())}${ext}`);
        fs.writeFileSync(file, buf);
        await slow.run(['clipImage', file], 10000);
        return send(res, 200, { ok: true, dosya: path.basename(file) });
      }
      if (url.pathname === '/api/oyunlar' && req.method === 'GET') return send(res, 200, { list: (await oyunlar(url.searchParams.get('yenile') === '1')).map(o => ({ id: o.id, ad: o.ad, kaynak: o.kaynak, process: o.exe ? path.basename(o.exe) : "" })) });
      if (url.pathname === '/api/uygulamalar' && req.method === 'GET') return send(res, 200, { list: (await populerUygulamalar()).map(a => ({ key: a.key, ad: a.ad })) });
      if (url.pathname === '/api/oyun/kapak' && req.method === 'GET') {
        const f = await oyunKapak(String(url.searchParams.get('id') || ''));
        if (!f) return send(res, 404, { error: 'kapak yok' });
        res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' }); return res.end(fs.readFileSync(f));
      }
      if (url.pathname === '/api/hava' && req.method === 'GET') return send(res, 200, await havaInfo());
      if (url.pathname === '/api/sahne-video' && req.method === 'GET') return send(res, 200, { list: sahneVideolari() });
      if (url.pathname === '/api/bildirim' && req.method === 'GET') { const sn = parseInt(url.searchParams.get('since'), 10); return send(res, 200, await bildirimler(Number.isFinite(sn) ? sn : -1)); }
      if (url.pathname === '/api/apps' && req.method === 'GET') return send(res, 200, { apps: JSON.parse(await fast.run(['appVols']) || '[]') });
      if (req.method !== 'POST') return send(res, 405, { error: 'POST gerekli' });
      const body = JSON.parse((await readBody(req, 64 * 1024)).toString('utf8') || '{}');
      switch (url.pathname) {
        case '/api/fps-izin': return send(res, 200, await fpsIzinVer());
        case '/api/ekran': { // tabletin ekran ölçüsü: yalnızca sayılar, PC'de saklanır
          const kayit = { w: +body.w || 0, h: +body.h || 0, dpr: +body.dpr || 0, yon: String(body.yon || '').slice(0, 12), sigdi: !!body.sigdi, kutu: +body.kutu || 0, tarayici: String(body.tarayici || '').slice(0, 40), ar: !!body.ar, tam: !!body.tam, iz: Array.isArray(body.iz) ? body.iz.slice(-60).map(x => String(x).slice(0, 160)) : undefined, zaman: new Date().toISOString() };
          try { fs.mkdirSync(path.dirname(KAPAK_DIR), { recursive: true }); fs.writeFileSync(path.join(path.dirname(KAPAK_DIR), kayit.iz ? 'ekran-iz.json' : 'ekran.json'), JSON.stringify(kayit, null, 1)); } catch {}
          return send(res, 200, { ok: true });
        }
        case '/api/action': return send(res, 200, { ok: true, message: await executeTool(body.tool, body.args || {}) });
        case '/api/gonder': {
          const t = String(body.metin || '');
          if (!t.trim()) throw new Error('Boş');
          if (t.length > 20000) throw new Error('Çok uzun');
          await slow.run(['clip', t]);
          if (/^https?:\/\/\S+$/i.test(t.trim()) && body.ac) await openUrl(t.trim());
          return send(res, 200, { ok: true });
        }
        case '/api/zamanlayici': {
          if (body.islem === 'iptal') zamanIptal(); else zamanKur(body.dk, body.tur);
          return send(res, 200, zamanDurum());
        }
        case '/api/ayar/hava': await havaBul(body.sehir); return send(res, 200, await havaInfo());
        case '/api/video': {
          if (body.islem === 'devam') { await fast.run(['mediaCmd', 'play'], 8000); return send(res, 200, { ok: true }); }
          return send(res, 200, await videoTablete());
        }
        case '/api/ses': { const f = SESLER[body.ad]; if (!f) throw new Error('Bilinmeyen ses'); await fast.run(['sound', f]); return send(res, 200, { ok: true }); }
        case '/api/app-volume': {
          const lvl = body.level === undefined ? -1 : clamp(body.level) / 100, mute = body.mute === undefined ? -1 : (body.mute ? 1 : 0);
          await fast.run(['setApp', String(body.id || ''), lvl, mute]);
          return send(res, 200, { ok: true });
        }
        case '/api/kisayol': {
          const list = config.ozelKisayollar;
          if (body.islem === 'ekle') {
            const ad = String(body.ad || '').trim().slice(0, 40), ac = String(body.ac || '').trim().slice(0, 500);
            const ikon = /^[a-zçğıöşü0-9_-]{1,24}$/i.test(body.ikon || '') ? body.ikon : 'yildiz';
            if (!ad || !ac) throw new Error('Ad ve açılacak şey gerekli.');
            if (list.some(c => c.ad === ad)) throw new Error('Bu adla bir kısayol zaten var.');
            list.push({ ad, ikon, ac });
          } else if (body.islem === 'sil') {
            const i = list.findIndex(c => c.ad === body.ad); if (i < 0) throw new Error('Kısayol bulunamadı.');
            list.splice(i, 1);
          } else throw new Error('Bilinmeyen işlem');
          const { _pinYenilendi, ...save } = config;
          fs.writeFileSync(CFG_FILE, JSON.stringify(save, null, 2), 'utf8');
          return send(res, 200, { ok: true, custom: list.map(c => ({ ad: c.ad, ikon: c.ikon || 'yildiz' })) });
        }
        case '/api/ekran/dokun': { // tablete dokunma: PC ekranında fare o noktaya gider
          const act = ['move', 'click', 'right', 'down', 'up'].includes(body.act) ? body.act : 'move';
          const f = v => Math.max(0, Math.min(1, Number(v) || 0));
          await fast.run(['dokun', clamp(body.m, 0, 8), f(body.x), f(body.y), act]);
          return send(res, 200, { ok: true });
        }
        case '/api/mouse': {
          if (body.move) { mouseAcc.dx += clamp(body.move[0], -2000, 2000); mouseAcc.dy += clamp(body.move[1], -2000, 2000); flushMouse(); }
          if (body.click) await fast.run(['click', String(body.click)]);
          if (body.scroll) await fast.run(['scroll', clamp(body.scroll, -2400, 2400)]);
          return send(res, 200, { ok: true });
        }
      }
      return send(res, 404, { error: 'Yok' });
    }
    // statik dosyalar
    let p = decodeURIComponent(url.pathname); if (p === '/') p = '/index.html';
    const file = path.normalize(path.join(PUB, p));
    if (!file.startsWith(PUB + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Yok'); }
    // Değişmeyen dosyalar yeniden gönderilmez (304): eski tablette açılış hızlanır
    const st = fs.statSync(file), etag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache' }); return res.end(); }
    // video: parça parça gönderilir (tablet baştan sona indirmeden oynatır, döngüde takılmaz)
    const rg = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (rg && /^video\//.test(TYPES[path.extname(file)] || '')) {
      let a = rg[1] === '' ? Math.max(0, st.size - Number(rg[2])) : Number(rg[1]), b = rg[1] !== '' && rg[2] !== '' ? Number(rg[2]) : st.size - 1;
      b = Math.min(b, st.size - 1, a + 4 * 1024 * 1024 - 1);
      if (a >= st.size || a > b) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { 'Content-Type': TYPES[path.extname(file)], 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': b - a + 1, 'Cache-Control': 'max-age=86400', ETag: etag });
      return fs.createReadStream(file, { start: a, end: b }).pipe(res);
    }
    // yazı dosyaları (js, css, html) sıkıştırılıp bellekte tutulur: tablete ~4 kat daha az veri gider
    const ext = path.extname(file);
    if (/^\.(js|css|html|svg|webmanifest|json)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
      let z = gzCache.get(file);
      if (!z || z.etag !== etag) { z = { etag, buf: zlib.gzipSync(fs.readFileSync(file), { level: 9 }) }; gzCache.set(file, z); }
      res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': z.buf.length, 'Cache-Control': 'no-cache', ETag: etag });
      return res.end(z.buf);
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: etag });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error('Hata:', e.message);
    send(res, 500, { error: e.message });
  }
}

function localIPs() {
  return Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254')).map(i => i.address);
}
function ensureCert() {
  if (fs.existsSync(PFX_FILE)) return fs.readFileSync(PFX_FILE);
  console.log('HTTPS sertifikası oluşturuluyor (ilk açılışta bir kez)...');
  const san = '2.5.29.17={text}DNS=localhost' + localIPs().map(ip => '&IPAddress=' + ip).join('');
  const q = x => x.replace(/'/g, "''");
  const ps = `$c=New-SelfSignedCertificate -Subject 'CN=RAHA Kumanda' -FriendlyName 'RAHA Kumanda' -TextExtension @('${san}') -CertStoreLocation Cert:\\CurrentUser\\My -KeyExportPolicy Exportable -KeyAlgorithm RSA -KeyLength 2048 -HashAlgorithm SHA256 -NotAfter (Get-Date).AddYears(5);` +
    `$p=ConvertTo-SecureString -String '${PFX_PASS}' -Force -AsPlainText; Export-PfxCertificate -Cert $c -FilePath '${q(PFX_FILE)}' -Password $p -CryptoAlgorithmOption AES256_SHA256 | Out-Null; Remove-Item ('Cert:\\CurrentUser\\My\\'+$c.Thumbprint)`;
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { stdio: 'inherit' });
  return fs.readFileSync(PFX_FILE);
}

const portError = port => e => {
  console.error(e.code === 'EADDRINUSE' ? `\n!! ${port} portu kullanımda. RAHA Kumanda zaten açık olabilir; diğer pencereyi kapatıp tekrar dene.\n` : 'Sunucu hatası: ' + e.message);
  process.exit(1);
};
let httpsOk = false;
try {
  const hs = https.createServer({ pfx: ensureCert(), passphrase: PFX_PASS }, handler);
  hs.requestTimeout = 0; // büyük dosya gönderimi 5 dakikada kesilmesin
  hs.on('error', portError(config.httpsPort)).listen(config.httpsPort, '0.0.0.0');
  httpsOk = true;
} catch (e) { console.error('HTTPS başlatılamadı:', e.message); }
// Şifresiz HTTP yalnızca güvenli adrese yönlendirir (PIN ağda açık gitmesin). Bu PC'den (localhost) erişim doğrudan çalışır.
http.createServer((req, res) => {
  const ip = String(req.socket.remoteAddress || '');
  if (!httpsOk || ip === '::1' || ip.endsWith('127.0.0.1')) return handler(req, res);
  if (!isLocalClient(ip)) { req.socket.destroy(); return; }
  const host = String(req.headers.host || '').replace(/:\d+$/, '').replace(/[^\w.\-\[\]:]/g, '');
  res.writeHead(301, { Location: `https://${host}:${config.httpsPort}${req.url.startsWith('/') ? req.url : '/'}` }); res.end();
}).on('error', portError(config.httpPort)).listen(config.httpPort, '0.0.0.0');

const ips = localIPs();
console.log('\n================  RAHA KUMANDA  ================');
console.log(' Telefonda Chrome ile aç (aynı Wi-Fi):');
for (const ip of ips) console.log(`   https://${ip}:${config.httpsPort}`);
console.log(`\n PIN: ${config.pin}`);
if (config._pinYenilendi) console.log(' (Güvenlik için PIN 6 haneye çıkarıldı - telefonda yeni PIN\'i gir.)');
console.log(' Kapatmak için bu pencereyi kapat.');
console.log('================================================\n');
