// RAHA Kumanda · Windows yardımcısı (yardimci.exe)
// server.js bunu arka planda çalıştırır. Satır satır komut alır:
//   <id> <base64 JSON dizi: ["komut", arg1, arg2, ...]>
// ve cevap yazar:
//   <id> OK|ERR <base64 sonuç>
// Yalnızca aşağıdaki sabit komutları bilir; dışarıdan kod çalıştırmaz.
// Ayrıca: WhatsApp/Discord bildirimlerini okur (Windows izin verirse), tarayıcıda çalan videonun adresini okur, uyarı sesi çalar.
// "yardimci.exe ritim" ile başlatılırsa PC'den çıkan sesin 16 frekans bandını yazar (müzik ekranı için).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using Windows.Foundation;
using Windows.Media.Control;
using Windows.Storage.Streams;
using Windows.UI.Notifications;
using Windows.UI.Notifications.Management;
using System.Windows.Automation;
using SD = System.Drawing;
using WF = System.Windows.Forms;

// ---------------- Ses (Windows Core Audio) ----------------
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int f(); int g(); int h(); int i();
  int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
  int j();
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int k(); int l(); int m(); int n();
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
  int GetMute(out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid id, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int f(); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }

[Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionManager2 { int a(); int b(); int GetSessionEnumerator(out IAudioSessionEnumerator e); }
[Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionEnumerator { int GetCount(out int n); int GetSession(int i, out IAudioSessionControl2 s); }
[Guid("bfb7ff88-7239-4fc9-8fa2-07c950be9c6d"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioSessionControl2 {
  int GetState(out int state); int a(); int b(); int c(); int d(); int e(); int f(); int g(); int h();
  int i(); int j(); int GetProcessId(out uint pid); int IsSystemSoundsSession();
}
[Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISimpleAudioVolume {
  int SetMasterVolume(float v, ref Guid ctx); int GetMasterVolume(out float v);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid ctx); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
}
[Guid("1CB9AD4C-DBFA-4c32-B178-C2F568A703B2"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioClient {
  int Initialize(int shareMode, int streamFlags, long bufferDuration, long periodicity, IntPtr format, IntPtr sessionGuid);
  int GetBufferSize(out uint frames);
  int GetStreamLatency(out long latency);
  int GetCurrentPadding(out uint padding);
  int IsFormatSupported(int shareMode, IntPtr format, out IntPtr closest);
  int GetMixFormat(out IntPtr format);
  int GetDevicePeriod(out long def, out long min);
  int Start();
  int Stop();
  int Reset();
  int SetEventHandle(IntPtr h);
  int GetService(ref Guid id, [MarshalAs(UnmanagedType.IUnknown)] out object o);
}
[Guid("C8ADBD64-E71E-48a0-A4DE-185C395CD317"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioCaptureClient {
  int GetBuffer(out IntPtr data, out uint frames, out uint flags, out ulong devPos, out ulong qpc);
  int ReleaseBuffer(uint frames);
  int GetNextPacketSize(out uint frames);
}

static class Audio {
  public static IMMDevice Dev(int flow, int role) {
    var en = new MMDeviceEnumeratorComObject() as IMMDeviceEnumerator;
    IMMDevice dev = null;
    Marshal.ThrowExceptionForHR(en.GetDefaultAudioEndpoint(flow, role, out dev));
    return dev;
  }
  public static object Act(IMMDevice dev, Guid id) { object o; Marshal.ThrowExceptionForHR(dev.Activate(ref id, 23, IntPtr.Zero, out o)); return o; }
  static IAudioEndpointVolume Vol() { return (IAudioEndpointVolume)Act(Dev(0, 1), typeof(IAudioEndpointVolume).GUID); }
  static IAudioEndpointVolume MicVol(int role) { return (IAudioEndpointVolume)Act(Dev(1, role), typeof(IAudioEndpointVolume).GUID); }
  public static bool MicMute {
    get { bool m; Marshal.ThrowExceptionForHR(MicVol(0).GetMute(out m)); return m; }
    set { Marshal.ThrowExceptionForHR(MicVol(0).SetMute(value, Guid.Empty)); try { MicVol(2).SetMute(value, Guid.Empty); } catch { } }
  }
  public static bool HasMic { get { try { MicVol(0); return true; } catch { return false; } } }
  public static float Volume {
    get { float v = -1; Marshal.ThrowExceptionForHR(Vol().GetMasterVolumeLevelScalar(out v)); return v; }
    set { Marshal.ThrowExceptionForHR(Vol().SetMasterVolumeLevelScalar(Math.Max(0f, Math.Min(1f, value)), Guid.Empty)); }
  }
  public static bool Mute {
    get { bool m; Marshal.ThrowExceptionForHR(Vol().GetMute(out m)); return m; }
    set { Marshal.ThrowExceptionForHR(Vol().SetMute(value, Guid.Empty)); }
  }

  // Uygulama sesleri: aynı programın tüm oturumları tek satırda toplanır
  static List<KeyValuePair<string, ISimpleAudioVolume>> Sessions() {
    var list = new List<KeyValuePair<string, ISimpleAudioVolume>>();
    var mgr = (IAudioSessionManager2)Act(Dev(0, 1), typeof(IAudioSessionManager2).GUID);
    IAudioSessionEnumerator en; Marshal.ThrowExceptionForHR(mgr.GetSessionEnumerator(out en));
    int n; en.GetCount(out n);
    for (int i = 0; i < n; i++) {
      IAudioSessionControl2 s; if (en.GetSession(i, out s) != 0 || s == null) continue;
      int st; s.GetState(out st); if (st == 2) continue;
      uint pid; s.GetProcessId(out pid);
      string id = "sistem"; // PID 0 = Windows sistem sesleri
      if (pid != 0) {
        try { id = Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant(); } catch { continue; }
      }
      var v = s as ISimpleAudioVolume; if (v != null) list.Add(new KeyValuePair<string, ISimpleAudioVolume>(id, v));
    }
    return list;
  }
  static string Nice(string id) {
    if (id == "sistem") return "Sistem sesleri";
    try {
      foreach (var p in Process.GetProcessesByName(id)) {
        try { var d = p.MainModule.FileVersionInfo.FileDescription; if (!string.IsNullOrWhiteSpace(d)) return d.Trim(); } catch { }
      }
    } catch { }
    return id.Length > 0 ? char.ToUpper(id[0]) + id.Substring(1) : id;
  }
  public static List<Dictionary<string, object>> Apps() {
    var map = new Dictionary<string, Dictionary<string, object>>();
    foreach (var kv in Sessions()) {
      if (map.ContainsKey(kv.Key)) continue;
      float v; bool m; kv.Value.GetMasterVolume(out v); kv.Value.GetMute(out m);
      map[kv.Key] = new Dictionary<string, object> { { "Id", kv.Key }, { "Name", Nice(kv.Key) }, { "Vol", (int)Math.Round(v * 100) }, { "Mute", m } };
    }
    var arr = map.Values.ToList();
    arr.Sort((x, y) => {
      int sx = (string)x["Id"] == "sistem" ? 1 : 0, sy = (string)y["Id"] == "sistem" ? 1 : 0;
      return sx != sy ? sx - sy : string.Compare((string)x["Name"], (string)y["Name"], StringComparison.CurrentCultureIgnoreCase);
    });
    return arr;
  }
  public static int SetApp(string id, float vol, int mute) {
    var g = Guid.Empty; int n = 0;
    foreach (var kv in Sessions()) {
      if (kv.Key != id) continue;
      if (vol >= 0) kv.Value.SetMasterVolume(Math.Max(0f, Math.Min(1f, vol)), ref g);
      if (mute >= 0) kv.Value.SetMute(mute == 1, ref g);
      n++;
    }
    return n;
  }
}

// ---------------- Klavye, fare, kilit ----------------
static class Pc {
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern void mouse_event(uint flags, int dx, int dy, int data, UIntPtr extra);
  [DllImport("user32.dll")] static extern bool LockWorkStation();
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
  static uint Ext(int k) { return ((k >= 0x21 && k <= 0x2E) || k == 0x5B || (k >= 0xA6 && k <= 0xB7)) ? 1u : 0u; }
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int vk);
  public static void Keys(int[] vks) {
    int down = 0;
    try { foreach (var k in vks) { keybd_event((byte)k, 0, Ext(k), UIntPtr.Zero); down++; } }
    finally { for (int i = down - 1; i >= 0; i--) keybd_event((byte)vks[i], 0, Ext(vks[i]) | 2u, UIntPtr.Zero); } // her basılan tuş mutlaka bırakılır
  }
  // Win/Ctrl/Alt/Shift basılı kalmışsa bırakır (yardımcı bir tuş kombinasyonunun ortasında kapanırsa klavye kilitli kalmasın)
  public static void ReleaseModifiers() {
    foreach (int k in new[] { 0x5B, 0x5C, 0xA0, 0xA1, 0xA2, 0xA3, 0xA4, 0xA5 })
      if ((GetAsyncKeyState(k) & 0x8000) != 0) keybd_event((byte)k, 0, Ext(k) | 2u, UIntPtr.Zero);
  }
  public static void Move(int dx, int dy) { mouse_event(0x0001, dx, dy, 0, UIntPtr.Zero); }
  public static void Click(string b) {
    if (b == "right") { mouse_event(0x0008, 0, 0, 0, UIntPtr.Zero); mouse_event(0x0010, 0, 0, 0, UIntPtr.Zero); return; }
    int n = b == "double" ? 2 : 1;
    for (int i = 0; i < n; i++) { mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero); mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero); }
  }
  public static void Scroll(int d) { mouse_event(0x0800, 0, 0, d, UIntPtr.Zero); }
  public static void Lock() { LockWorkStation(); }
  // Ekranı kapatır; fare/klavye hareketiyle geri açılır
  public static void MonitorOff() { PostMessage((IntPtr)0xFFFF, 0x0112, (IntPtr)0xF170, (IntPtr)2); }
}

// ---------------- Başlat menüsü uygulamaları ----------------
static class StartApps {
  static List<KeyValuePair<string, string>> cache; static int cacheAt;
  public static List<KeyValuePair<string, string>> All() { // (ad, AppID)
    if (cache != null && Environment.TickCount - cacheAt < 60000) return cache;
    var list = new List<KeyValuePair<string, string>>();
    var t = Type.GetTypeFromProgID("Shell.Application");
    dynamic sh = Activator.CreateInstance(t);
    dynamic folder = sh.NameSpace("shell:AppsFolder");
    foreach (dynamic it in folder.Items()) { string name = it.Name, path = it.Path; if (!string.IsNullOrEmpty(name)) list.Add(new KeyValuePair<string, string>(name, path)); }
    Marshal.ReleaseComObject(sh);
    cache = list; cacheAt = Environment.TickCount; return list;
  }
  public static string Open(string n) {
    var apps = All(); string q = n.ToLowerInvariant();
    var hit = apps.Where(a => a.Key.ToLowerInvariant() == q).ToList();
    if (hit.Count == 0) hit = apps.Where(a => a.Key.ToLowerInvariant().StartsWith(q)).OrderBy(a => a.Key.Length).ToList();
    if (hit.Count == 0) hit = apps.Where(a => a.Key.ToLowerInvariant().Contains(q)).OrderBy(a => a.Key.Length).ToList();
    if (hit.Count == 0) throw new Exception("Uygulama bulunamadi: " + n);
    Process.Start(new ProcessStartInfo("shell:AppsFolder\\" + hit[0].Value) { UseShellExecute = true });
    return hit[0].Key;
  }
  public static string NameOf(string appId) { foreach (var a in All()) if (a.Value == appId) return a.Key; return null; }
}

// ---------------- Medya (Windows medya oturumları) ----------------
// Tuş göndermediği için tam ekran oyun açıkken de çalışır.
static class Media {
  static GlobalSystemMediaTransportControlsSessionManager gsm;
  static Dictionary<string, string> names = new Dictionary<string, string>();
  public static R Wait<R>(IAsyncOperation<R> op, int ms = 4000) {
    int t0 = Environment.TickCount;
    while (op.Status == AsyncStatus.Started) { if (Environment.TickCount - t0 > ms) throw new TimeoutException("Medya zaman aşımı"); Thread.Sleep(3); }
    if (op.Status != AsyncStatus.Completed) throw new Exception("Medya hatası: " + op.Status);
    return op.GetResults();
  }
  public static GlobalSystemMediaTransportControlsSession Current() { return Pick(); }
  static GlobalSystemMediaTransportControlsSession Pick() {
    if (gsm == null) gsm = Wait(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
    var all = gsm.GetSessions().ToList();
    if (all.Count == 0) return null;
    var s = all.FirstOrDefault(x => x.GetPlaybackInfo().PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing);
    if (s == null) s = gsm.GetCurrentSession();
    if (s == null) s = all[0];
    return s;
  }
  public static string Cmd(string c) {
    var s = Pick(); if (s == null) return "YOK";
    bool playing = s.GetPlaybackInfo().PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;
    IAsyncOperation<bool> op;
    if (c == "play_pause") op = playing ? s.TryPauseAsync() : s.TryPlayAsync();
    else if (c == "pause") { if (!playing) return "PAUSED|"; op = s.TryPauseAsync(); }
    else if (c == "play") { if (playing) return "PLAYING|"; op = s.TryPlayAsync(); }
    else if (c == "next") op = s.TrySkipNextAsync();
    else if (c == "previous") op = s.TrySkipPreviousAsync();
    else throw new Exception("Bilinmeyen medya komutu");
    if (!Wait(op)) return "YOK";
    string t = "";
    try { t = Wait(s.TryGetMediaPropertiesAsync()).Title; } catch { }
    string st = c == "pause" ? "PAUSED" : c == "play" ? "PLAYING" : c == "play_pause" ? (playing ? "PAUSED" : "PLAYING") : "OK";
    return st + "|" + t;
  }
  public static string Info(bool art) {
    var s = Pick(); if (s == null) return "{}";
    var p = Wait(s.TryGetMediaPropertiesAsync());
    string id = s.SourceAppUserModelId ?? "";
    if (!names.ContainsKey(id)) {
      string n = id.Split('!', '\\').Last();
      if (n.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) n = n.Substring(0, n.Length - 4);
      try { var a = StartApps.NameOf(id); if (a != null) n = a; } catch { }
      names[id] = n;
    }
    var tl = s.GetTimelineProperties();
    var o = new Dictionary<string, object> {
      { "title", p.Title ?? "" }, { "artist", p.Artist ?? "" }, { "album", p.AlbumTitle ?? "" },
      { "app", names[id] }, { "status", s.GetPlaybackInfo().PlaybackStatus.ToString() },
      { "pos", tl.Position.TotalSeconds }, { "len", (int)tl.EndTime.TotalSeconds },
      { "upd", tl.LastUpdatedTime.ToUnixTimeMilliseconds() }
    };
    if (art && p.Thumbnail != null) {
      try {
        var st = Wait(p.Thumbnail.OpenReadAsync());
        if (st.Size > 0 && st.Size < 3 * 1024 * 1024) {
          var rd = new DataReader(st.GetInputStreamAt(0));
          uint n = Wait(rd.LoadAsync((uint)st.Size));
          var buf = new byte[n]; rd.ReadBytes(buf);
          o["art"] = Convert.ToBase64String(buf); o["artType"] = st.ContentType;
        }
        st.Dispose();
      } catch { }
    }
    return Program.Json.Serialize(o);
  }
}

// ---------------- Ekran parlaklığı, pil ----------------
static class Wmi {
  public static int GetBright() {
    try { using (var q = new ManagementObjectSearcher("root\\WMI", "SELECT CurrentBrightness FROM WmiMonitorBrightness")) foreach (ManagementObject m in q.Get()) return Convert.ToInt32(m["CurrentBrightness"]); } catch { }
    return -1;
  }
  public static void SetBright(int v) {
    bool any = false;
    try {
      using (var q = new ManagementObjectSearcher("root\\WMI", "SELECT * FROM WmiMonitorBrightnessMethods"))
        foreach (ManagementObject m in q.Get()) { m.InvokeMethod("WmiSetBrightness", new object[] { (uint)0, (byte)v }); any = true; }
    } catch { }
    if (!any) throw new Exception("Bu ekran parlaklik ayarini desteklemiyor (harici monitor olabilir).");
  }
  public static int Battery() {
    try { using (var q = new ManagementObjectSearcher("SELECT EstimatedChargeRemaining FROM Win32_Battery")) foreach (ManagementObject m in q.Get()) return Convert.ToInt32(m["EstimatedChargeRemaining"]); } catch { }
    return -1;
  }
}

// ---------------- Ekran görüntüsü, panoya resim, pil ----------------
static class Ekran {
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  static bool dpi;
  // Ana ekranın küçültülmüş JPEG görüntüsü (base64). Yalnızca tabletten PIN'le istendiğinde çekilir, hiçbir yere kaydedilmez.
  public static string Shot(int maxW, int q) {
    if (!dpi) { try { SetProcessDPIAware(); } catch { } dpi = true; }
    var b = System.Windows.Forms.Screen.PrimaryScreen.Bounds;
    using (var full = new System.Drawing.Bitmap(b.Width, b.Height, System.Drawing.Imaging.PixelFormat.Format24bppRgb)) {
      using (var g = System.Drawing.Graphics.FromImage(full)) g.CopyFromScreen(b.Left, b.Top, 0, 0, b.Size, System.Drawing.CopyPixelOperation.SourceCopy);
      int w = Math.Min(Math.Max(320, maxW), b.Width), h = (int)Math.Round(b.Height * (double)w / b.Width);
      using (var sm = new System.Drawing.Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format24bppRgb)) {
        using (var g = System.Drawing.Graphics.FromImage(sm)) {
          g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.Bilinear;
          g.DrawImage(full, 0, 0, w, h);
        }
        var enc = System.Drawing.Imaging.ImageCodecInfo.GetImageEncoders().First(c => c.MimeType == "image/jpeg");
        var ps = new System.Drawing.Imaging.EncoderParameters(1);
        ps.Param[0] = new System.Drawing.Imaging.EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)Math.Min(90, Math.Max(20, q)));
        using (var ms = new System.IO.MemoryStream()) { sm.Save(ms, enc, ps); return Convert.ToBase64String(ms.ToArray()); }
      }
    }
  }
  // Diskteki resmi panoya koyar (sunucu tabletten gelen fotoğrafı Resimler\RAHA klasörüne kaydeder)
  public static void ClipImage(string file) {
    Exception err = null;
    var th = new Thread(() => {
      try { using (var img = System.Drawing.Image.FromFile(file)) using (var bmp = new System.Drawing.Bitmap(img)) System.Windows.Forms.Clipboard.SetImage(bmp); }
      catch (Exception e) { err = e; }
    });
    th.SetApartmentState(ApartmentState.STA); th.Start(); th.Join(5000);
    if (err != null) throw err;
  }
  public static string Power() {
    var p = System.Windows.Forms.SystemInformation.PowerStatus;
    bool has = (p.BatteryChargeStatus & System.Windows.Forms.BatteryChargeStatus.NoSystemBattery) == 0 && p.BatteryLifePercent <= 1;
    return Program.Json.Serialize(new Dictionary<string, object> {
      { "var", has }, { "yuzde", has ? (int)Math.Round(p.BatteryLifePercent * 100) : -1 },
      { "sarj", p.PowerLineStatus == System.Windows.Forms.PowerLineStatus.Online },
      { "kalanDk", p.BatteryLifeRemaining > 0 ? p.BatteryLifeRemaining / 60 : -1 } });
  }
}

// ---------------- PC ekranı canlı yayın: yardimci.exe akis <genişlik> <kalite> <fps> ----------------
// Ekranı tek GDI çağrısıyla küçülterek kopyalar, JPEG'e çevirir ve stdout'a [4 bayt uzunluk][JPEG] olarak yazar.
// Sunucu kapatınca (stdin kapanır) durur. Hiçbir kare diske yazılmaz.
static class Akis {
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr h);
  [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr h, IntPtr dc);
  [DllImport("gdi32.dll")] static extern bool StretchBlt(IntPtr d, int dx, int dy, int dw, int dh, IntPtr s, int sx, int sy, int sw, int sh, int rop);
  [DllImport("gdi32.dll")] static extern int SetStretchBltMode(IntPtr dc, int m);
  [DllImport("gdi32.dll")] static extern bool SetBrushOrgEx(IntPtr dc, int x, int y, IntPtr p);
  [DllImport("user32.dll")] static extern bool GetCursorPos(out System.Drawing.Point p);
  // Ekranların GERÇEK piksel konumu: ölçekleri farklı ekranlarda (%125 + %100) doğru sonuç için
  // iş parçacığı "ekran başına DPI" moduna alınır ve ekranlar Windows'tan doğrudan okunur.
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll")] static extern bool EnumDisplayMonitors(IntPtr hdc, IntPtr clip, MonEnum cb, IntPtr d);
  delegate bool MonEnum(IntPtr h, IntPtr hdc, ref RECT r, IntPtr d);
  [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] struct MONINFO { public int cb; public RECT mon, work; public int flags; }
  [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr h, ref MONINFO mi);
  static void DpiAc() { try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch { try { SetProcessDPIAware(); } catch { } } }
  static List<Tuple<System.Drawing.Rectangle, bool>> Ekranlar() {
    DpiAc();
    var l = new List<Tuple<System.Drawing.Rectangle, bool>>();
    EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, (IntPtr h, IntPtr hdc, ref RECT r, IntPtr d) => {
      var mi = new MONINFO(); mi.cb = Marshal.SizeOf(mi);
      if (GetMonitorInfo(h, ref mi)) l.Add(Tuple.Create(new System.Drawing.Rectangle(mi.mon.L, mi.mon.T, mi.mon.R - mi.mon.L, mi.mon.B - mi.mon.T), (mi.flags & 1) != 0));
      return true;
    }, IntPtr.Zero);
    return l.OrderBy(x => x.Item2 ? 0 : 1).ThenBy(x => x.Item1.Left).ToList();
  }
  static System.Drawing.Rectangle EkranAl(int no) { var l = Ekranlar(); return l[Math.Max(0, Math.Min(l.Count - 1, no))].Item1; }
  // Tablete dokunma: seçilen ekranda (fx, fy 0..1) fareyi oraya götürür; act: move | click | right | down | up
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern void mouse_event(uint f, int dx, int dy, int d, UIntPtr e);
  public static void Dokun(int no, double fx, double fy, string act) {
    try { SetProcessDPIAware(); } catch { }
    var b = EkranAl(no);
    fx = Math.Max(0, Math.Min(1, fx)); fy = Math.Max(0, Math.Min(1, fy));
    SetCursorPos(b.Left + (int)Math.Round(fx * (b.Width - 1)), b.Top + (int)Math.Round(fy * (b.Height - 1)));
    if (act == "click") { mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero); mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero); }
    else if (act == "right") { mouse_event(0x0008, 0, 0, 0, UIntPtr.Zero); mouse_event(0x0010, 0, 0, 0, UIntPtr.Zero); }
    else if (act == "down") mouse_event(0x0002, 0, 0, 0, UIntPtr.Zero);
    else if (act == "up") mouse_event(0x0004, 0, 0, 0, UIntPtr.Zero);
  }
  // bağlı ekranların listesi (0 = ana ekran önce)
  // ekranın küçük bir örneğinden (her 7. satırda her 5. piksel) değişim izi
  static unsafe long Ornek(System.Drawing.Bitmap bmp) {
    var d = bmp.LockBits(new System.Drawing.Rectangle(0, 0, bmp.Width, bmp.Height), System.Drawing.Imaging.ImageLockMode.ReadOnly, bmp.PixelFormat);
    long h = 1469598103934665603;
    try {
      byte* p0 = (byte*)d.Scan0;
      for (int y = 0; y < d.Height; y += 7) { byte* r = p0 + (long)y * d.Stride; for (int x = 0; x < d.Width * 3; x += 15) h = (h ^ r[x] ^ (r[x + 1] << 8) ^ (r[x + 2] << 16)) * 1099511628211; }
    } finally { bmp.UnlockBits(d); }
    return h;
  }
  public static string Liste() {
    try { SetProcessDPIAware(); } catch { }
    var all = Ekranlar();
    return Program.Json.Serialize(all.Select((x, i) => new Dictionary<string, object> { { "no", i }, { "ana", x.Item2 }, { "w", x.Item1.Width }, { "h", x.Item1.Height } }).ToArray());
  }
  public static void Run(int maxW, int q, int fps, int no) {
    try { SetProcessDPIAware(); } catch { }
    var b = EkranAl(no);
    int w = Math.Min(Math.Max(320, maxW), b.Width), h = (int)Math.Round(b.Height * (double)w / b.Width);
    var enc = System.Drawing.Imaging.ImageCodecInfo.GetImageEncoders().First(c => c.MimeType == "image/jpeg");
    var ps = new System.Drawing.Imaging.EncoderParameters(1);
    ps.Param[0] = new System.Drawing.Imaging.EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)Math.Min(90, Math.Max(20, q)));
    var outp = Console.OpenStandardOutput();
    // sunucu stdin'i kapatınca çık
    new Thread(() => { try { Console.OpenStandardInput().ReadByte(); } catch { } Environment.Exit(0); }) { IsBackground = true }.Start();
    int frameMs = 1000 / Math.Max(1, Math.Min(30, fps));
    using (var bmp = new System.Drawing.Bitmap(w, h, System.Drawing.Imaging.PixelFormat.Format24bppRgb))
    using (var ms = new System.IO.MemoryStream(1 << 18)) {
      var len = new byte[4]; long lastSum = -1; int lastSent = 0;
      while (true) {
        var t0 = Environment.TickCount;
        using (var g = System.Drawing.Graphics.FromImage(bmp)) {
          IntPtr dst = g.GetHdc(), src = GetDC(IntPtr.Zero);
          // küçültme kalitesi: yazılar okunsun diye HALFTONE
          SetStretchBltMode(dst, 4); SetBrushOrgEx(dst, 0, 0, IntPtr.Zero);
          StretchBlt(dst, 0, 0, w, h, src, b.Left, b.Top, b.Width, b.Height, 0x00CC0020 | 0x40000000); // SRCCOPY | CAPTUREBLT
          ReleaseDC(IntPtr.Zero, src); g.ReleaseHdc(dst);
          // fare imleci (küçük beyaz nokta)
          System.Drawing.Point cp;
          if (GetCursorPos(out cp)) {
            float x = (cp.X - b.Left) * (float)w / b.Width, y = (cp.Y - b.Top) * (float)h / b.Height;
            g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            g.FillEllipse(System.Drawing.Brushes.Black, x - 5, y - 5, 10, 10);
            g.FillEllipse(System.Drawing.Brushes.White, x - 3.5f, y - 3.5f, 7, 7);
          }
        }
        // ekran değişmediyse JPEG'e çevirme ve gönderme (işlemciyi boşuna yormaz); 2 sn'de bir yine de gönderilir
        long sum = Ornek(bmp);
        if (sum == lastSum && Environment.TickCount - lastSent < 2000) { int w0 = frameMs - (Environment.TickCount - t0); Thread.Sleep(Math.Max(15, w0)); continue; }
        lastSum = sum; lastSent = Environment.TickCount;
        ms.SetLength(0); bmp.Save(ms, enc, ps);
        int n = (int)ms.Length; len[0] = (byte)n; len[1] = (byte)(n >> 8); len[2] = (byte)(n >> 16); len[3] = (byte)(n >> 24);
        try { outp.Write(len, 0, 4); outp.Write(ms.GetBuffer(), 0, n); outp.Flush(); } catch { return; }
        int wait = frameMs - (Environment.TickCount - t0);
        if (wait > 0) Thread.Sleep(wait);
      }
    }
  }
}

// Masaüstü kutusu: pencerelerin üstüne çıkmaz, hep en altta (masaüstünün hemen üstünde) durur ve odak çalmaz
class DropForm : System.Windows.Forms.Form {
  [StructLayout(LayoutKind.Sequential)] struct WINDOWPOS { public IntPtr hwnd, hwndInsertAfter; public int x, y, cx, cy; public uint flags; }
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint f);
  public bool Altta = true;
  protected override System.Windows.Forms.CreateParams CreateParams { get { var cp = base.CreateParams; cp.ExStyle |= 0x80 | 0x08000000; return cp; } } // TOOLWINDOW | NOACTIVATE
  protected override bool ShowWithoutActivation { get { return true; } }
  public void EnAlta() { if (IsHandleCreated) SetWindowPos(Handle, new IntPtr(1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010); }
  protected override void WndProc(ref System.Windows.Forms.Message m) {
    if (m.Msg == 0x0046 && Altta && !TopMost) { // WM_WINDOWPOSCHANGING: her zaman en alta
      var wp = (WINDOWPOS)Marshal.PtrToStructure(m.LParam, typeof(WINDOWPOS));
      wp.hwndInsertAfter = new IntPtr(1); wp.flags &= ~0x0004u;
      Marshal.StructureToPtr(wp, m.LParam, false);
    }
    base.WndProc(ref m);
  }
}

// ---------------- Masaüstü dosya penceresi: dosyayı üstüne sürükle → seçilen telefona/tablete iner ----------------
// yardimci.exe birak <port> ile açılır (sunucu başlatır). PIN, RAHA_PIN ortam değişkeniyle gelir.
// Açık cihazlar altta çip olarak görünür; tıklanan çip hedef olur. Dosya cihaza inince "✓ İndi" yazar.
static class Birak {
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
  [DllImport("user32.dll")] static extern bool ReleaseCapture();
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, int m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
  class Cihaz { public string ip, ad; public bool al; }
  static DropForm f;
  static string durum = "Dosyayı buraya bırak", alt = "";
  static int yuzde = -1, nesil = 0; static bool uzerinde, mesgul, bosta = true, basari;
  static string port, pin, veri, konumDosya, hedefDosya, hedef = "hepsi";
  static List<Cihaz> cihazlar = new List<Cihaz>();
  static List<KeyValuePair<SD.Rectangle, string>> cipler = new List<KeyValuePair<SD.Rectangle, string>>();
  static float k = 1;
  static SD.Image logo;
  static readonly SD.Color ALTIN = SD.Color.FromArgb(226, 176, 74), ALTIN_ACIK = SD.Color.FromArgb(246, 220, 147),
    MUREKKEP = SD.Color.FromArgb(26, 20, 7), GRI = SD.Color.FromArgb(150, 154, 162), YESIL = SD.Color.FromArgb(104, 214, 140);
  static int S(float v) { return (int)Math.Round(v * k); }

  public static void Run(string p) {
    port = p; pin = Environment.GetEnvironmentVariable("RAHA_PIN") ?? "";
    var cw = GetConsoleWindow(); if (cw != IntPtr.Zero) ShowWindow(cw, 0);
    try { SetProcessDPIAware(); } catch { } // %125-150 ölçekte bulanık durmasın
    using (var g0 = SD.Graphics.FromHwnd(IntPtr.Zero)) k = Math.Max(1f, g0.DpiX / 96f);
    veri = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RAHA Kumanda");
    konumDosya = System.IO.Path.Combine(veri, "birak-konum.txt"); hedefDosya = System.IO.Path.Combine(veri, "birak-hedef.txt");
    try { var h = System.IO.File.ReadAllText(hedefDosya).Trim(); if (h.Length > 0) hedef = h; } catch { }
    try { logo = SD.Image.FromFile(System.IO.Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "public", "logo-isaret-k.png")); } catch { }
    WF.Application.EnableVisualStyles();
    f = new DropForm {
      FormBorderStyle = WF.FormBorderStyle.None, ShowInTaskbar = false, TopMost = false,
      StartPosition = WF.FormStartPosition.Manual, Size = new SD.Size(S(264), S(178)),
      BackColor = SD.Color.FromArgb(18, 18, 21), AllowDrop = true, Text = "RAHA · Dosya gönder"
    };
    var wa = WF.Screen.PrimaryScreen.WorkingArea;
    var loc = new SD.Point(wa.Right - f.Width - S(20), wa.Bottom - f.Height - S(20));
    try {
      var t = System.IO.File.ReadAllText(konumDosya).Split(',');
      var q = new SD.Point(int.Parse(t[0]), int.Parse(t[1]));
      if (WF.Screen.AllScreens.Any(s => s.WorkingArea.Contains(q) && s.WorkingArea.Contains(q.X + f.Width - 1, q.Y + f.Height - 1))) loc = q;
    } catch { }
    f.Location = loc;
    typeof(WF.Control).GetProperty("DoubleBuffered", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic).SetValue(f, true, null);
    f.Paint += (o, e) => Ciz(e.Graphics);
    f.Resize += (o, e) => Yuvarla();
    f.MouseDown += (o, e) => {
      if (e.Button != WF.MouseButtons.Left) return;
      foreach (var c in cipler) if (c.Key.Contains(e.Location)) { // çipe tıklandı: hedef bu
        hedef = c.Value;
        try { System.IO.Directory.CreateDirectory(veri); System.IO.File.WriteAllText(hedefDosya, hedef); } catch { }
        f.Invalidate(); return;
      }
      ReleaseCapture(); SendMessage(f.Handle, 0xA1, (IntPtr)2, IntPtr.Zero); Kaydet(); // sürükleyerek taşı, konumu hatırla
    };
    f.MouseMove += (o, e) => { f.Cursor = cipler.Any(c => c.Key.Contains(e.Location)) ? WF.Cursors.Hand : WF.Cursors.Default; };
    f.DragEnter += (o, e) => { if (!mesgul && e.Data.GetDataPresent(WF.DataFormats.FileDrop)) { e.Effect = WF.DragDropEffects.Copy; uzerinde = true; f.Invalidate(); } };
    f.DragLeave += (o, e) => { uzerinde = false; f.Invalidate(); };
    f.DragDrop += (o, e) => {
      uzerinde = false; f.Invalidate();
      var files = ((string[])e.Data.GetData(WF.DataFormats.FileDrop)).Where(System.IO.File.Exists).ToArray();
      if (files.Length == 0) { Sonuc("Klasör gönderilemez", "Klasörü önce zip yap", false); return; }
      new Thread(() => Gonder(files)) { IsBackground = true }.Start();
    };
    var menu = new WF.ContextMenuStrip();
    var ust = new WF.ToolStripMenuItem("Pencerelerin üstünde dur") { Checked = false, CheckOnClick = true };
    ust.CheckedChanged += (o, e) => { f.TopMost = ust.Checked; if (!ust.Checked) f.EnAlta(); };
    menu.Items.Add(ust);
    menu.Items.Add("Telefondan gelenler klasörünü aç", null, (o, e) => Process.Start("explorer.exe", "\"" + System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), "Downloads", "RAHA") + "\""));
    menu.Items.Add(new WF.ToolStripSeparator());
    menu.Items.Add("Kapat", null, (o, e) => f.Close());
    f.ContextMenuStrip = menu;
    f.Shown += (o, e) => { ShowWindow(f.Handle, 4); Yuvarla(); f.EnAlta(); new Thread(CihazDongu) { IsBackground = true }.Start(); };
    WF.Application.Run(f);
  }

  static void Kaydet() { try { System.IO.Directory.CreateDirectory(veri); System.IO.File.WriteAllText(konumDosya, f.Left + "," + f.Top); } catch { } }
  static SD.Drawing2D.GraphicsPath Yol(SD.RectangleF r, float cap) {
    float d = Math.Min(cap, Math.Min(r.Width, r.Height));
    var gp = new SD.Drawing2D.GraphicsPath();
    gp.AddArc(r.X, r.Y, d, d, 180, 90); gp.AddArc(r.Right - d, r.Y, d, d, 270, 90);
    gp.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90); gp.AddArc(r.X, r.Bottom - d, d, d, 90, 90); gp.CloseFigure();
    return gp;
  }
  static void Yuvarla() { f.Region = new SD.Region(Yol(new SD.RectangleF(0, 0, f.Width, f.Height), S(32))); }
  static void Yenile() { try { f.BeginInvoke((Action)(() => f.Invalidate())); } catch { } }
  static void Yaz(string d, string a, int y) { durum = d; alt = a; yuzde = y; bosta = false; Yenile(); }
  static void Bosa() { durum = "Dosyayı buraya bırak"; alt = ""; yuzde = -1; basari = false; bosta = true; Yenile(); }
  // sonucu birkaç saniye gösterip boşa döner (yeni gönderim başladıysa dokunmaz)
  static void Sonuc(string d, string a, bool ok) {
    int n = ++nesil; basari = ok; Yaz(d, a, -1);
    new Thread(() => { Thread.Sleep(7000); if (n == nesil && !mesgul) Bosa(); }) { IsBackground = true }.Start();
  }

  static string Istek(string yol) {
    var req = (System.Net.HttpWebRequest)System.Net.WebRequest.Create("http://127.0.0.1:" + port + yol);
    req.Headers["x-pin"] = pin; req.Proxy = null; req.Timeout = 4000; req.ReadWriteTimeout = 4000;
    using (var res = req.GetResponse()) using (var rd = new System.IO.StreamReader(res.GetResponseStream(), Encoding.UTF8)) return rd.ReadToEnd();
  }
  static List<string> Liste(object o) { var l = new List<string>(); var e = o as System.Collections.IEnumerable; if (e != null) foreach (var x in e) l.Add(Convert.ToString(x)); return l; }
  // RAHA'sı açık cihazlar (3 sn'de bir)
  static void CihazDongu() {
    while (true) {
      try {
        var d = Program.Json.Deserialize<Dictionary<string, object>>(Istek("/api/cihazlar"));
        var l = new List<Cihaz>();
        foreach (var o in (System.Collections.IEnumerable)d["list"]) {
          var x = (Dictionary<string, object>)o;
          l.Add(new Cihaz { ip = Convert.ToString(x["ip"]), ad = Convert.ToString(x["ad"]), al = x.ContainsKey("al") && x["al"] is bool && (bool)x["al"] });
        }
        bool degisti = l.Count != cihazlar.Count || l.Where((c, i) => c.ip != cihazlar[i].ip || c.ad != cihazlar[i].ad || c.al != cihazlar[i].al).Any();
        cihazlar = l; if (degisti) Yenile();
      } catch { }
      Thread.Sleep(3000);
    }
  }
  // seçili cihaz açıksa o; "Tümü"de "dosya al" açık olanlar, hiçbiri açık değilse açık olan herkes
  static List<Cihaz> Hedefler() {
    var l = cihazlar;
    var sec = l.Where(c => c.ip == hedef).ToList(); if (sec.Count > 0) return sec;
    var alan = l.Where(c => c.al).ToList();
    return alan.Count > 0 ? alan : l.ToList();
  }
  static string Adlar(List<Cihaz> l) { return l.Count == 0 ? "" : l.Count <= 2 ? string.Join(", ", l.Select(c => c.ad)) : l.Count + " cihaz"; }

  static void Ciz(SD.Graphics g) {
    g.SmoothingMode = SD.Drawing2D.SmoothingMode.AntiAlias;
    g.TextRenderingHint = SD.Text.TextRenderingHint.ClearTypeGridFit;
    int w = f.Width, h = f.Height;
    using (var br = new SD.Drawing2D.LinearGradientBrush(new SD.Rectangle(0, 0, w, h), SD.Color.FromArgb(34, 34, 40), SD.Color.FromArgb(17, 17, 20), 90f)) g.FillRectangle(br, 0, 0, w, h);
    using (var gp = Yol(new SD.RectangleF(0.5f, 0.5f, w - 1.5f, h - 1.5f), S(32))) using (var pen = new SD.Pen(SD.Color.FromArgb(34, 255, 255, 255), 1)) g.DrawPath(pen, gp);
    var sol = new SD.StringFormat { Trimming = SD.StringTrimming.EllipsisCharacter, FormatFlags = SD.StringFormatFlags.NoWrap, LineAlignment = SD.StringAlignment.Center };
    var orta = new SD.StringFormat { Alignment = SD.StringAlignment.Center, LineAlignment = SD.StringAlignment.Center, Trimming = SD.StringTrimming.EllipsisCharacter, FormatFlags = SD.StringFormatFlags.NoWrap };

    // başlık: RAHA işareti + "Dosya gönder", sağda açık cihaz sayısı
    int x = S(16), y = S(12), bh = S(22);
    if (logo != null) { g.InterpolationMode = SD.Drawing2D.InterpolationMode.HighQualityBicubic; g.DrawImage(logo, new SD.Rectangle(x, y + (bh - S(15)) / 2, S(25), S(15))); }
    using (var f1 = new SD.Font("Segoe UI Semibold", 10f)) g.DrawString("Dosya gönder", f1, SD.Brushes.White, new SD.RectangleF(x + S(32), y, S(120), bh), sol);
    string cs = cihazlar.Count == 0 ? "cihaz yok" : cihazlar.Count + " cihaz açık";
    using (var f3 = new SD.Font("Segoe UI", 8f)) {
      float tw = g.MeasureString(cs, f3).Width, tx = w - S(16) - tw;
      using (var gb = new SD.SolidBrush(GRI)) g.DrawString(cs, f3, gb, new SD.RectangleF(tx, y, tw + S(4), bh), sol);
      using (var nb = new SD.SolidBrush(cihazlar.Count > 0 ? YESIL : SD.Color.FromArgb(110, 112, 120))) g.FillEllipse(nb, tx - S(10), y + bh / 2 - S(3), S(6), S(6));
    }

    // bırakma alanı
    var zr = new SD.Rectangle(S(12), S(42), w - S(24), S(88));
    using (var gp = Yol(zr, S(24))) {
      using (var fb = new SD.SolidBrush(uzerinde ? SD.Color.FromArgb(40, ALTIN) : SD.Color.FromArgb(9, 255, 255, 255))) g.FillPath(fb, gp);
      using (var pen = new SD.Pen(uzerinde ? ALTIN : SD.Color.FromArgb(58, 255, 255, 255), uzerinde ? 2f * k : Math.Max(1f, k)) { DashStyle = uzerinde ? SD.Drawing2D.DashStyle.Solid : SD.Drawing2D.DashStyle.Dash }) g.DrawPath(pen, gp);
    }
    int cx = w / 2, cy = zr.Top + S(26);
    bool hata = !bosta && !basari && yuzde < 0 && !mesgul;
    var renk = basari ? YESIL : hata ? SD.Color.FromArgb(240, 120, 110) : ALTIN_ACIK;
    using (var cb = new SD.SolidBrush(SD.Color.FromArgb(38, renk))) g.FillEllipse(cb, cx - S(15), cy - S(15), S(30), S(30));
    using (var pen = new SD.Pen(renk, 2f * k) { StartCap = SD.Drawing2D.LineCap.Round, EndCap = SD.Drawing2D.LineCap.Round, LineJoin = SD.Drawing2D.LineJoin.Round }) {
      if (basari) g.DrawLines(pen, new[] { new SD.PointF(cx - S(6), cy), new SD.PointF(cx - S(1.5f), cy + S(4.5f)), new SD.PointF(cx + S(6.5f), cy - S(4.5f)) });
      else if (hata) { g.DrawLine(pen, cx, cy - S(6), cx, cy + S(1)); g.DrawLine(pen, cx, cy + S(5.5f), cx, cy + S(5.6f)); }
      else { g.DrawLine(pen, cx, cy + S(6.5f), cx, cy - S(6.5f)); g.DrawLines(pen, new[] { new SD.PointF(cx - S(5.5f), cy - S(1)), new SD.PointF(cx, cy - S(6.5f)), new SD.PointF(cx + S(5.5f), cy - S(1)) }); }
    }
    string a = alt;
    if (bosta) { var hd = Hedefler(); a = hd.Count == 0 ? "Telefonda ya da tablette RAHA'yı aç" : "→ " + Adlar(hd); }
    using (var f1 = new SD.Font("Segoe UI Semibold", 9.5f)) g.DrawString(durum, f1, SD.Brushes.White, new SD.RectangleF(zr.Left + S(10), zr.Top + S(44), zr.Width - S(20), S(20)), orta);
    using (var f2 = new SD.Font("Segoe UI", 8f)) using (var gb = new SD.SolidBrush(GRI)) g.DrawString(a, f2, gb, new SD.RectangleF(zr.Left + S(10), zr.Top + S(63), zr.Width - S(20), S(17)), orta);
    if (yuzde >= 0 && !basari) {
      var pr = new SD.RectangleF(zr.Left + S(18), zr.Bottom - S(7), zr.Width - S(36), S(3));
      using (var bg = new SD.SolidBrush(SD.Color.FromArgb(36, 255, 255, 255))) g.FillRectangle(bg, pr);
      using (var fg = new SD.SolidBrush(ALTIN)) g.FillRectangle(fg, pr.X, pr.Y, pr.Width * Math.Min(100, yuzde) / 100f, pr.Height);
    }

    // hedef çipleri
    cipler.Clear();
    float px = S(12); int py = h - S(38), ch = S(26);
    using (var f4 = new SD.Font("Segoe UI Semibold", 8.5f)) {
      if (cihazlar.Count == 0) {
        using (var gb = new SD.SolidBrush(SD.Color.FromArgb(110, 114, 122))) g.DrawString("Açık cihaz görününce buradan seçersin", f4, gb, new SD.RectangleF(px + S(4), py, w - S(32), ch), sol);
      } else {
        bool tumu = !cihazlar.Any(c => c.ip == hedef);
        var liste = new List<KeyValuePair<string, string>>();
        if (cihazlar.Count > 1) liste.Add(new KeyValuePair<string, string>("hepsi", "Tümü"));
        foreach (var c in cihazlar) liste.Add(new KeyValuePair<string, string>(c.ip, c.ad));
        foreach (var it in liste) {
          bool on = cihazlar.Count == 1 || (it.Key == "hepsi" ? tumu : it.Key == hedef);
          float cwid = Math.Min(g.MeasureString(it.Value, f4).Width + S(22), w - S(12) - px);
          if (cwid < S(44)) break;
          var r = new SD.Rectangle((int)px, py, (int)cwid, ch);
          using (var gp = Yol(r, ch)) {
            using (var b = new SD.SolidBrush(on ? ALTIN : SD.Color.FromArgb(14, 255, 255, 255))) g.FillPath(b, gp);
            if (!on) using (var pen = new SD.Pen(SD.Color.FromArgb(34, 255, 255, 255), 1)) g.DrawPath(pen, gp);
          }
          using (var tb = new SD.SolidBrush(on ? MUREKKEP : SD.Color.FromArgb(206, 210, 216))) g.DrawString(it.Value, f4, tb, new SD.RectangleF(r.X + S(4), r.Y, r.Width - S(8), r.Height), orta);
          cipler.Add(new KeyValuePair<SD.Rectangle, string>(r, it.Key));
          px += cwid + S(6);
        }
      }
    }
  }

  static string Boyut(long b) { return b < 1048576 ? (b / 1024) + " KB" : (b / 1048576.0).ToString("0.0") + " MB"; }
  static void Gonder(string[] files) {
    mesgul = true; basari = false; int n = ++nesil;
    var hed = Hedefler(); string hq = string.Join(",", hed.Select(c => c.ip)), hAd = Adlar(hed);
    var ids = new List<string>(); string hata = null;
    for (int i = 0; i < files.Length; i++) {
      var fi = new System.IO.FileInfo(files[i]);
      string bas = files.Length > 1 ? "Gönderiliyor " + (i + 1) + "/" + files.Length : "Gönderiliyor";
      Yaz(bas, fi.Name, 0);
      try {
        var req = (System.Net.HttpWebRequest)System.Net.WebRequest.Create("http://127.0.0.1:" + port + "/api/giden?ad=" + Uri.EscapeDataString(fi.Name) + "&hedef=" + Uri.EscapeDataString(hq));
        req.Method = "POST"; req.Headers["x-pin"] = pin; req.ContentType = "application/octet-stream";
        req.ContentLength = fi.Length; req.AllowWriteStreamBuffering = false; req.Timeout = System.Threading.Timeout.Infinite; req.ReadWriteTimeout = 120000; req.Proxy = null;
        using (var src = fi.OpenRead()) using (var dst = req.GetRequestStream()) {
          var buf = new byte[1 << 18]; int r; long sent = 0;
          while ((r = src.Read(buf, 0, buf.Length)) > 0) { dst.Write(buf, 0, r); sent += r; if (fi.Length > 0) Yaz(bas, Boyut(sent) + " / " + Boyut(fi.Length), (int)(sent * 100 / fi.Length)); }
        }
        using (var res = req.GetResponse()) using (var rd = new System.IO.StreamReader(res.GetResponseStream(), Encoding.UTF8)) {
          var d = Program.Json.Deserialize<Dictionary<string, object>>(rd.ReadToEnd());
          if (d != null && d.ContainsKey("id")) ids.Add(Convert.ToString(d["id"]));
        }
      } catch (System.Net.WebException e) {
        hata = e.Message;
        try { using (var rs = new System.IO.StreamReader(e.Response.GetResponseStream())) { var t = rs.ReadToEnd(); var m = System.Text.RegularExpressions.Regex.Match(t, "\"error\":\"([^\"]+)\""); if (m.Success) hata = System.Text.RegularExpressions.Regex.Unescape(m.Groups[1].Value); } } catch { }
      } catch (Exception e) { hata = e.Message; }
    }
    mesgul = false;
    if (ids.Count == 0) { Sonuc("Gönderilemedi", hata ?? "", false); return; }
    string ne = ids.Count > 1 ? ids.Count + " dosya" : "Dosya";
    if (hed.Count == 0) { Sonuc(ne + " hazır", "RAHA açılınca cihaza iner", true); return; }
    // cihaz gerçekten indirene kadar izle (en çok 2 dk)
    Yaz(ne + " gönderildi", hAd + " indiriyor…", 100);
    var t0 = DateTime.Now;
    while ((DateTime.Now - t0).TotalSeconds < 120) {
      Thread.Sleep(1000);
      if (n != nesil) return; // yeni dosya bırakıldı
      int inen = 0; var kim = new List<string>();
      foreach (var id in ids) {
        try { var d = Program.Json.Deserialize<Dictionary<string, object>>(Istek("/api/giden/durum?id=" + id)); var l = Liste(d["alan"]); if (l.Count > 0) { inen++; foreach (var a in l) if (!kim.Contains(a)) kim.Add(a); } } catch { }
      }
      if (inen == ids.Count) { Sonuc("İndi", string.Join(", ", kim) + " › İndirilenler", true); return; }
      if ((DateTime.Now - t0).TotalSeconds > 15) Yaz(ne + " gönderildi", "Bekliyor: cihazda RAHA açık olmalı", 100);
    }
    Sonuc("Henüz inmedi", "Cihazda RAHA açılınca iner", false);
  }
}

// ---------------- Bildirimler (WhatsApp, Discord...) ----------------
// Windows'un bildirim okuma izniyle çalışır (Ayarlar > Gizlilik > Bildirimler). Yalnızca istenen uygulamaların bildirimleri döner.
static class Notifs {
  public static string Get(long since, string[] apps) {
    var l = UserNotificationListener.Current;
    var acc = l.GetAccessStatus();
    if (acc != UserNotificationListenerAccessStatus.Allowed) {
      try { acc = Media.Wait(l.RequestAccessAsync()); } catch { }
      if (acc != UserNotificationListenerAccessStatus.Allowed) throw new Exception("IZIN_YOK");
    }
    var list = Media.Wait(l.GetNotificationsAsync(NotificationKinds.Toast), 6000);
    var outp = new List<Dictionary<string, object>>();
    long max = since;
    foreach (var n in list) {
      if (n.Id > max) max = n.Id;
      if (n.Id <= since) continue;
      string app = ""; try { app = n.AppInfo.DisplayInfo.DisplayName ?? ""; } catch { }
      string aid = ""; try { aid = n.AppInfo.AppUserModelId ?? ""; } catch { }
      string key = (app + " " + aid).ToLowerInvariant();
      if (!apps.Any(x => key.Contains(x))) continue;
      var b = n.Notification.Visual.GetBinding(KnownNotificationBindings.ToastGeneric);
      var tx = b == null ? new List<string>() : b.GetTextElements().Select(e => e.Text ?? "").Where(e => e.Length > 0).ToList();
      outp.Add(new Dictionary<string, object> {
        { "id", n.Id }, { "app", app }, { "title", tx.Count > 0 ? tx[0] : app },
        { "text", string.Join(" · ", tx.Skip(1)) }, { "time", n.CreationTime.ToUnixTimeMilliseconds() }
      });
    }
    outp.Sort((x, y) => ((long)(uint)x["id"]).CompareTo((long)(uint)y["id"]));
    return Program.Json.Serialize(new Dictionary<string, object> { { "last", max }, { "list", outp } });
  }
}

// ---------------- Tarayıcıda çalan video ----------------
// Medya oturumu bir tarayıcıdaysa o pencerenin adres çubuğunu okur (Windows erişilebilirlik arayüzüyle).
static class Browser {
  delegate bool EW(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EW f, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  static readonly string[][] KNOWN = { new[] { "msedge", "msedge" }, new[] { "chrome", "chrome" }, new[] { "brave", "brave" }, new[] { "opera", "opera" }, new[] { "vivaldi", "vivaldi" }, new[] { "firefox", "firefox" }, new[] { "308046b0af4a39cb", "firefox" } };
  static string Url(IntPtr h) {
    var ed = AutomationElement.FromHandle(h).FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit));
    object vp; if (ed == null || !ed.TryGetCurrentPattern(ValuePattern.Pattern, out vp)) return null;
    string v = (((ValuePattern)vp).Current.Value ?? "").Trim();
    if (v.Length == 0 || v.Contains(" ")) return null;
    if (!v.StartsWith("http://") && !v.StartsWith("https://")) v = "https://" + v;
    return v;
  }
  public static string Video() {
    var s = Media.Current(); if (s == null) throw new Exception("PC'de çalan bir video yok.");
    string id = (s.SourceAppUserModelId ?? "").ToLowerInvariant(), proc = null;
    foreach (var k in KNOWN) if (id.Contains(k[0])) { proc = k[1]; break; }
    if (proc == null) throw new Exception("Video bir tarayıcıda çalmıyor.");
    string title = ""; try { title = Media.Wait(s.TryGetMediaPropertiesAsync()).Title ?? ""; } catch { }
    var tl = s.GetTimelineProperties(); double pos = tl.Position.TotalSeconds;
    if (s.GetPlaybackInfo().PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing)
      pos += (DateTimeOffset.Now - tl.LastUpdatedTime).TotalSeconds;
    var pids = new HashSet<uint>(Process.GetProcessesByName(proc).Select(p => (uint)p.Id));
    var wins = new List<KeyValuePair<IntPtr, string>>();
    EnumWindows((h, l) => { uint pid; GetWindowThreadProcessId(h, out pid); if (pids.Contains(pid) && IsWindowVisible(h)) { var sb = new StringBuilder(512); GetWindowText(h, sb, 512); if (sb.Length > 0) wins.Add(new KeyValuePair<IntPtr, string>(h, sb.ToString())); } return true; }, IntPtr.Zero);
    if (wins.Count == 0) throw new Exception("Tarayıcı penceresi bulunamadı.");
    // önce başlığında video adı geçen pencere, sonra video sitesi açık olan, en son ilk pencere
    string url = null; bool match = false;
    var t = title.ToLowerInvariant();
    if (t.Length > 0) foreach (var w in wins) if (w.Value.ToLowerInvariant().Contains(t)) { url = Url(w.Key); if (url != null) { match = true; break; } }
    if (url == null) foreach (var w in wins) { var u = Url(w.Key); if (u == null) continue; if (url == null) url = u; if (u.Contains("youtube.com/watch") || u.Contains("youtu.be/")) { url = u; match = true; break; } }
    if (url == null) throw new Exception("Tarayıcının adres çubuğu okunamadı.");
    return Program.Json.Serialize(new Dictionary<string, object> { { "url", url }, { "title", title }, { "pos", Math.Max(0, pos) }, { "match", match } });
  }
}

// ---------------- Uyarı sesi ----------------
static class Sound {
  static System.Media.SoundPlayer player;
  public static void Play(string name) {
    if (!System.Text.RegularExpressions.Regex.IsMatch(name, "^[A-Za-z0-9 _-]{1,40}$")) throw new Exception("Geçersiz ses adı");
    var f = System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "Media", name + ".wav");
    if (!System.IO.File.Exists(f)) throw new Exception("Ses bulunamadı");
    if (player != null) player.Stop();
    player = new System.Media.SoundPlayer(f); player.Play();
  }
}

// ---------------- Ritim: PC'den çıkan sesin 16 bandı ----------------
// Hoparlöre giden karışımı WASAPI loopback ile dinler; ses kaydetmez, dosyaya yazmaz.
static class Ritim {
  const int N = 1024, BANDS = 16;
  public static void Run() {
    var ac = (IAudioClient)Audio.Act(Audio.Dev(0, 0), typeof(IAudioClient).GUID);
    IntPtr fmt; Marshal.ThrowExceptionForHR(ac.GetMixFormat(out fmt));
    int tag = Marshal.ReadInt16(fmt, 0), ch = Marshal.ReadInt16(fmt, 2), rate = Marshal.ReadInt32(fmt, 4), bits = Marshal.ReadInt16(fmt, 14);
    bool isFloat = tag == 3 || (tag == -2 && Marshal.ReadInt32(fmt, 24) == 3);
    Marshal.ThrowExceptionForHR(ac.Initialize(0, 0x00020000, 2000000, 0, fmt, IntPtr.Zero)); // paylaşımlı, loopback, 200 ms tampon
    Marshal.FreeCoTaskMem(fmt);
    Guid cid = typeof(IAudioCaptureClient).GUID; object c;
    Marshal.ThrowExceptionForHR(ac.GetService(ref cid, out c));
    var cap = (IAudioCaptureClient)c;
    Marshal.ThrowExceptionForHR(ac.Start());
    int bytesPer = bits / 8, use = Math.Min(ch, 2);
    var ring = new float[N]; int pos = 0;
    int[] edge = new int[BANDS + 1];
    for (int b = 0; b <= BANDS; b++) { double f = 40 * Math.Pow(16000.0 / 40, (double)b / BANDS); edge[b] = Math.Max(1, Math.Min(N / 2 - 1, (int)Math.Round(f * N / rate))); }
    for (int b = 1; b <= BANDS; b++) if (edge[b] <= edge[b - 1]) edge[b] = edge[b - 1] + 1;
    double[] win = new double[N]; for (int i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.Cos(2 * Math.PI * i / (N - 1));
    double[] re = new double[N], im = new double[N];
    var outp = Console.Out; int next = Environment.TickCount;
    while (true) {
      uint pk; Marshal.ThrowExceptionForHR(cap.GetNextPacketSize(out pk));
      while (pk > 0) {
        IntPtr data; uint frames, flags; ulong dp, qpc;
        Marshal.ThrowExceptionForHR(cap.GetBuffer(out data, out frames, out flags, out dp, out qpc));
        bool silent = (flags & 2) != 0;
        for (int f = 0; f < frames; f++) {
          double s = 0;
          if (!silent) for (int k = 0; k < use; k++) {
            int off = (f * ch + k) * bytesPer;
            if (isFloat && bits == 32) s += BitConverter.ToSingle(BitConverter.GetBytes(Marshal.ReadInt32(data, off)), 0);
            else if (bits == 16) s += Marshal.ReadInt16(data, off) / 32768.0;
            else if (bits == 32) s += Marshal.ReadInt32(data, off) / 2147483648.0;
          }
          ring[pos] = (float)(s / use); pos = (pos + 1) % N;
        }
        cap.ReleaseBuffer(frames);
        Marshal.ThrowExceptionForHR(cap.GetNextPacketSize(out pk));
      }
      if (Environment.TickCount - next >= 0) {
        next = Environment.TickCount + 30;
        for (int i = 0; i < N; i++) { re[i] = ring[(pos + i) % N] * win[i]; im[i] = 0; }
        Fft(re, im);
        var sb = new StringBuilder("b");
        for (int b = 0; b < BANDS; b++) {
          double m = 0; for (int k = edge[b]; k < edge[b + 1]; k++) m = Math.Max(m, Math.Sqrt(re[k] * re[k] + im[k] * im[k]));
          double db = 20 * Math.Log10(m / (N / 4.0) + 1e-9);
          sb.Append(' ').Append((int)Math.Round(Math.Max(0, Math.Min(100, (db + 70) / 70 * 100))));
        }
        outp.WriteLine(sb.ToString()); outp.Flush();
      }
      Thread.Sleep(10);
    }
  }
  static void Fft(double[] re, double[] im) {
    int n = re.Length;
    for (int i = 1, j = 0; i < n; i++) { int bit = n >> 1; for (; (j & bit) != 0; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { double t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (int len = 2; len <= n; len <<= 1) {
      double a = -2 * Math.PI / len, wr = Math.Cos(a), wi = Math.Sin(a);
      for (int i = 0; i < n; i += len) {
        double cr = 1, ci = 0;
        for (int k = 0; k < len / 2; k++) {
          int p = i + k, q = p + len / 2; double xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
          re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; double t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  }
}

// ---------------- Komut döngüsü ----------------
static class Program {
  public static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 };
  static string B(bool v) { return v ? "True" : "False"; }
  static int I(object o) { return Convert.ToInt32(o); }
  static double D(object o) { return Convert.ToDouble(o, System.Globalization.CultureInfo.InvariantCulture); }
  static string S(object o) { return o == null ? "" : Convert.ToString(o, System.Globalization.CultureInfo.InvariantCulture); }

  static string Do(object[] a) {
    string cmd = S(a[0]);
    Func<int, object> arg = i => i < a.Length ? a[i] : null;
    switch (cmd) {
      case "keys": return Act(() => Pc.Keys(((object[])a[1]).Select(I).ToArray()));
      case "move": return Act(() => Pc.Move(I(a[1]), I(a[2])));
      case "click": return Act(() => Pc.Click(S(a[1])));
      case "scroll": return Act(() => Pc.Scroll(I(a[1])));
      case "lock": return Act(Pc.Lock);
      case "monitorOff": return Act(Pc.MonitorOff);
      case "start": {
        var psi = new ProcessStartInfo(S(a[1])) { UseShellExecute = true };
        if (arg(2) != null && S(a[2]) != "") psi.Arguments = S(a[2]);
        Process.Start(psi); return "";
      }
      case "openApp": return StartApps.Open(S(a[1]));
      case "stateFast": {
        string mic = Audio.HasMic ? (Audio.MicMute ? "off" : "on") : "none";
        return Json.Serialize(new Dictionary<string, object> { { "vol", (int)Math.Round(Audio.Volume * 100) }, { "mute", Audio.Mute }, { "mic", mic } });
      }
      case "stateSlow": return Json.Serialize(new Dictionary<string, object> { { "bright", Wmi.GetBright() }, { "battery", Wmi.Battery() } });
      case "setVolume": Audio.Mute = false; Audio.Volume = (float)(D(a[1]) / 100); return "";
      case "changeVolume": Audio.Mute = false; Audio.Volume = Audio.Volume + (float)(D(a[1]) / 100); return ((int)Math.Round(Audio.Volume * 100)).ToString();
      case "mute": Audio.Mute = arg(1) == null ? !Audio.Mute : (bool)a[1]; return B(Audio.Mute);
      case "micMute":
        if (!Audio.HasMic) throw new Exception("Mikrofon bulunamadı.");
        Audio.MicMute = arg(1) == null ? !Audio.MicMute : (bool)a[1]; return B(Audio.MicMute);
      case "appVols": return Json.Serialize(Audio.Apps());
      case "setApp": return Audio.SetApp(S(a[1]), (float)D(a[2]), I(a[3])).ToString();
      case "getBright": return Wmi.GetBright().ToString();
      case "setBright": Wmi.SetBright(I(a[1])); return S(a[1]);
      case "clip": { // pano için STA iş parçacığı gerekir
        string text = S(a[1]); Exception err = null;
        var th = new Thread(() => { try { System.Windows.Forms.Clipboard.SetText(text); } catch (Exception e) { err = e; } });
        th.SetApartmentState(ApartmentState.STA); th.Start(); th.Join(3000);
        if (err != null) throw err; return "";
      }
      case "mediaInfo": return Media.Info(arg(1) != null && (bool)a[1]);
      case "mediaCmd": return Media.Cmd(S(a[1]));
      case "notifs": return Notifs.Get(Convert.ToInt64(a[1]), ((object[])a[2]).Select(x => S(x).ToLowerInvariant()).ToArray());
      case "browserVideo": return Browser.Video();
      case "screen": return Ekran.Shot(I(a[1]), I(a[2]));
      case "dokun": return Act(() => Akis.Dokun(I(a[1]), D(a[2]), D(a[3]), S(a[4])));
      case "clipImage": Ekran.ClipImage(S(a[1])); return "";
      case "power": return Ekran.Power();
      case "sound": Sound.Play(S(a[1])); return "";
      default: throw new Exception("Bilinmeyen komut: " + cmd);
    }
  }
  static string Act(Action f) { f(); return ""; }

  // MTA: Windows medya çağrılarının tamamlanabilmesi için (pano kendi STA iş parçacığında çalışır)
  [MTAThread]
  static void Main(string[] args) {
    var utf8 = new UTF8Encoding(false);
    Console.OutputEncoding = utf8; Console.InputEncoding = utf8;
    if (args.Length > 0 && args[0] == "ritim") { Ritim.Run(); return; }
    if (args.Length > 3 && args[0] == "akis") { Akis.Run(int.Parse(args[1]), int.Parse(args[2]), int.Parse(args[3]), args.Length > 4 ? int.Parse(args[4]) : 0); return; }
    if (args.Length > 0 && args[0] == "ekranlar") { Console.Write(Akis.Liste()); return; }
    if (args.Length > 1 && args[0] == "birak") { var th = new Thread(() => Birak.Run(args[1])); th.SetApartmentState(ApartmentState.STA); th.Start(); th.Join(); return; }
    var stdin = new System.IO.StreamReader(Console.OpenStandardInput(), utf8);
    var stdout = new System.IO.StreamWriter(Console.OpenStandardOutput(), utf8) { AutoFlush = true };
    Pc.ReleaseModifiers();
    AppDomain.CurrentDomain.ProcessExit += (o, e) => Pc.ReleaseModifiers();
    stdout.WriteLine("READY");
    string line;
    while ((line = stdin.ReadLine()) != null) {
      int sp = line.IndexOf(' '); if (sp < 1) continue;
      string id = line.Substring(0, sp), st, r;
      try {
        var a = Json.Deserialize<object[]>(Encoding.UTF8.GetString(Convert.FromBase64String(line.Substring(sp + 1).Trim())));
        if (a == null || a.Length == 0) throw new Exception("Boş komut");
        r = Do(a) ?? ""; st = "OK";
      } catch (Exception e) {
        while (e.InnerException != null) e = e.InnerException;
        r = e.Message; st = "ERR";
      }
      stdout.WriteLine(id + " " + st + " " + Convert.ToBase64String(Encoding.UTF8.GetBytes(r)));
    }
    Pc.ReleaseModifiers();
  }
}
