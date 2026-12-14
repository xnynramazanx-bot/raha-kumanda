// RAHA Kumanda — sistem tepsisi başlatıcısı.
// Sunucuyu (node server.js) pencere açmadan çalıştırır, saatin yanına simge koyar.
// Derlemek için: EXE_YAP.bat
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

public static class Program
{
    const string AD = "RAHA Kumanda";
    static string autoCmd, icoPath;
    const string RUN_KEY = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static NotifyIcon tray;
    static Control inv;
    static Process node;
    static string dir, exe, nodeExe;
    static bool quitting, ready, portBusy, sessizAcilis;
    static readonly List<string> adresler = new List<string>();
    static string pin = "";
    static StreamWriter log;
    static readonly object logLock = new object();
    static DateTime startedAt;
    static int quickFails;
    static ToolStripMenuItem otoItem;

    [STAThread]
    static void Main(string[] args)
    {
        exe = Application.ExecutablePath;
        sessizAcilis = Array.IndexOf(args, "/oto") >= 0; // Windows açılışında balon gösterme
        Start(Path.GetDirectoryName(exe), "\"" + exe + "\"", null);
    }

    /// <summary>PowerShell'den çağrılır (Akıllı Uygulama Denetimi imzasız exe'leri engellediği için).</summary>
    public static void Run(string folder, string launchCmd, string ico) { exe = launchCmd; Start(folder, launchCmd, ico); }

    static void Start(string folder, string launchCmd, string ico)
    {
        dir = folder; autoCmd = launchCmd; icoPath = ico;
        bool created;
        var mx = new Mutex(true, "RAHA_Kumanda_Tepsi", out created);
        if (!created)
        {
            MessageBox.Show("RAHA Kumanda zaten açık.\nSaatin yanındaki simgeye çift tıklayarak bağlantı bilgisini görebilirsin.", AD, MessageBoxButtons.OK, MessageBoxIcon.Information);
            return;
        }
        Application.EnableVisualStyles();
        if (!File.Exists(Path.Combine(dir, "server.js")))
        {
            MessageBox.Show("server.js bulunamadı.\nBu dosya \"RAHA Kumanda\" klasörünün içinde durmalı.", AD, MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        nodeExe = FindNode();
        if (nodeExe == null)
        {
            if (MessageBox.Show("Node.js bulunamadı. RAHA Kumanda için gerekli.\nİndirme sayfası açılsın mı?", AD, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes)
                Process.Start("https://nodejs.org");
            return;
        }

        inv = new Control();
        inv.CreateControl();

        var menu = new ContextMenuStrip();
        var info = new ToolStripMenuItem("Bağlantı bilgisi (adres + PIN)", null, delegate { ShowInfo(); });
        info.Font = new Font(info.Font, FontStyle.Bold);
        menu.Items.Add(info);
        menu.Items.Add(new ToolStripSeparator());
        otoItem = new ToolStripMenuItem("Windows açılınca başlat", null, delegate { ToggleAuto(); });
        otoItem.Checked = IsAuto();
        menu.Items.Add(otoItem);
        menu.Items.Add(new ToolStripMenuItem("Yeniden başlat", null, delegate { Restart(); }));
        menu.Items.Add(new ToolStripMenuItem("Kayıtları göster", null, delegate { OpenLog(); }));
        menu.Items.Add(new ToolStripMenuItem("Klasörü aç", null, delegate { Process.Start("explorer.exe", "\"" + dir + "\""); }));
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add(new ToolStripMenuItem("Kapat", null, delegate { Quit(); }));

        tray = new NotifyIcon();
        try { tray.Icon = icoPath != null && File.Exists(icoPath) ? new Icon(icoPath, 16, 16) : Icon.ExtractAssociatedIcon(Application.ExecutablePath); }
        catch { tray.Icon = SystemIcons.Application; }
        tray.Text = AD + " · başlatılıyor";
        tray.ContextMenuStrip = menu;
        tray.Visible = true;
        tray.DoubleClick += delegate { ShowInfo(); };
        tray.BalloonTipClicked += delegate { ShowInfo(); };
        Application.ApplicationExit += delegate { quitting = true; KillNode(); tray.Visible = false; };

        StartNode();
        Application.Run();
        GC.KeepAlive(mx);
    }

    static string FindNode()
    {
        var paths = new List<string>();
        paths.Add(Path.Combine(dir, @"node\node.exe")); // kurulumla gelen Node.js önce
        foreach (var p in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'))
            if (p.Trim().Length > 0) paths.Add(Path.Combine(p.Trim().Trim('"'), "node.exe"));
        paths.Add(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"nodejs\node.exe"));
        paths.Add(@"C:\Program Files\nodejs\node.exe");
        foreach (var p in paths) { try { if (File.Exists(p)) return p; } catch { } }
        return null;
    }

    static void StartNode()
    {
        ready = false; portBusy = false; adresler.Clear(); pin = "";
        lock (logLock)
        {
            try { if (log != null) log.Dispose(); } catch { }
            try { log = new StreamWriter(LogFile(), false, new UTF8Encoding(false)); log.AutoFlush = true; } catch { log = null; }
        }
        var psi = new ProcessStartInfo(nodeExe, "server.js");
        psi.WorkingDirectory = dir;
        psi.UseShellExecute = false;
        psi.CreateNoWindow = true;
        psi.RedirectStandardOutput = true;
        psi.RedirectStandardError = true;
        psi.StandardOutputEncoding = Encoding.UTF8;
        psi.StandardErrorEncoding = Encoding.UTF8;
        node = new Process();
        node.StartInfo = psi;
        node.EnableRaisingEvents = true;
        node.OutputDataReceived += (s, e) => { if (e.Data != null) Line(e.Data); };
        node.ErrorDataReceived += (s, e) => { if (e.Data != null) Line(e.Data); };
        var me = node;
        node.Exited += delegate { inv.BeginInvoke((MethodInvoker)delegate { Exited(me); }); };
        startedAt = DateTime.Now;
        node.Start();
        node.BeginOutputReadLine();
        node.BeginErrorReadLine();
    }

    // kayıtlar OneDrive'a gitmesin diye bu PC'nin yerel klasörüne yazılır
    static string LogFile()
    {
        string d = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "RAHA Kumanda");
        try { Directory.CreateDirectory(d); } catch { }
        return Path.Combine(d, "kumanda.log");
    }

    static void Line(string l)
    {
        string kayit = l.TrimStart().StartsWith("PIN:") ? " PIN: ******" : l; // PIN dosyaya yazılmaz
        lock (logLock) { try { if (log != null) log.WriteLine(kayit); } catch { } }
        inv.BeginInvoke((MethodInvoker)delegate { Parse(l); });
    }

    static void Parse(string l)
    {
        string t = l.Trim();
        if (t.StartsWith("https://") && !ready) adresler.Add(t);
        else if (t.StartsWith("PIN:")) pin = t.Substring(4).Trim();
        else if (t.Contains("portu kullanımda")) portBusy = true;
        else if (t.StartsWith("Kapatmak için") && !ready)
        {
            ready = true; quickFails = 0;
            tray.Text = AD + " · çalışıyor";
            if ((DateTime.Now - startedAt).TotalMinutes > 2 || !sessizAcilis) Balloon("RAHA Kumanda çalışıyor", "Adres ve PIN için saatin yanındaki simgeye çift tıkla.", ToolTipIcon.Info);
        }
        else if (t.StartsWith("[Güvenlik]")) Balloon("RAHA Kumanda · Güvenlik", t.Substring(10).Trim(), ToolTipIcon.Warning);
    }

    static void Exited(Process p)
    {
        if (p != node || quitting) return;
        tray.Text = AD + " · durdu";
        if (portBusy)
        {
            Balloon("RAHA Kumanda açılamadı", "Sunucu zaten başka bir pencerede açık (BASLAT.bat?). Onu kapatıp simgeden \"Yeniden başlat\" de.", ToolTipIcon.Error);
            return;
        }
        if ((DateTime.Now - startedAt).TotalSeconds < 15) quickFails++;
        if (quickFails >= 3)
        {
            Balloon("RAHA Kumanda durdu", "Sunucu tekrar tekrar kapandı. Ayrıntı için \"Kayıtları göster\".", ToolTipIcon.Error);
            return;
        }
        var t = new System.Windows.Forms.Timer();
        t.Interval = 2000;
        t.Tick += delegate { t.Stop(); t.Dispose(); if (!quitting) StartNode(); };
        t.Start();
    }

    static void KillNode()
    {
        try { if (node != null && !node.HasExited) { node.Kill(); node.WaitForExit(3000); } } catch { }
        KillHelpers();
    }

    // sunucunun açtığı yardimci.exe'ler (yalnızca bu klasördeki) kapanır
    static void KillHelpers()
    {
        // FPS ölçümü (PresentMon) ve kayıt oturumu da kapanır, yoksa sonraki açılışta ölçüm bozulur
        string pmExe = Path.Combine(dir, @"araclar\PresentMon.exe");
        foreach (var p in Process.GetProcessesByName("PresentMon"))
        {
            try { if (string.Equals(p.MainModule.FileName, pmExe, StringComparison.OrdinalIgnoreCase)) { p.Kill(); p.WaitForExit(2000); } } catch { }
        }
        try { var lm = Process.Start(new ProcessStartInfo("logman", "stop RAHA_FPS -ets") { CreateNoWindow = true, UseShellExecute = false }); lm.WaitForExit(3000); } catch { }
        string me = Path.Combine(dir, "yardimci.exe");
        foreach (var p in Process.GetProcessesByName("yardimci"))
        {
            try { if (string.Equals(p.MainModule.FileName, me, StringComparison.OrdinalIgnoreCase)) { p.Kill(); p.WaitForExit(2000); } } catch { }
        }
    }

    static void Restart()
    {
        var old = node; node = null; quickFails = 0;
        try { if (old != null && !old.HasExited) { old.Kill(); old.WaitForExit(3000); } } catch { }
        KillHelpers();
        tray.Text = AD + " · başlatılıyor";
        StartNode();
    }

    static void Quit()
    {
        quitting = true;
        KillNode();
        tray.Visible = false;
        Application.Exit();
    }

    static void Balloon(string title, string text, ToolTipIcon icon)
    {
        tray.BalloonTipTitle = title;
        tray.BalloonTipText = text.Length > 0 ? text : " ";
        tray.BalloonTipIcon = icon;
        tray.ShowBalloonTip(5000);
    }

    static void ShowInfo()
    {
        string msg;
        if (!ready) msg = "Sunucu henüz hazır değil. Birkaç saniye sonra tekrar dene.\nSorun sürerse menüden \"Kayıtları göster\".";
        else
        {
            var sb = new StringBuilder();
            sb.AppendLine("Telefondaki RAHA Kumanda uygulaması PC'yi kendisi bulur.");
            sb.AppendLine("Bulamazsa şu adreslerden birini yaz:");
            sb.AppendLine();
            foreach (var a in adresler) sb.AppendLine("    " + a);
            sb.AppendLine();
            sb.AppendLine("PIN:  " + pin);
            msg = sb.ToString();
        }
        MessageBox.Show(msg, AD, MessageBoxButtons.OK, MessageBoxIcon.Information);
    }

    static void OpenLog()
    {
        string f = LogFile();
        if (File.Exists(f)) Process.Start("notepad.exe", "\"" + f + "\"");
    }

    // ---------- Windows açılınca başlat (kullanıcının kendi oturumu, HKCU\...\Run) ----------
    static bool IsAuto()
    {
        using (var k = Registry.CurrentUser.OpenSubKey(RUN_KEY))
        {
            var v = k == null ? null : k.GetValue(AD) as string;
            return v != null && string.Equals(v, autoCmd + " /oto", StringComparison.OrdinalIgnoreCase);
        }
    }

    static void ToggleAuto()
    {
        using (var k = Registry.CurrentUser.CreateSubKey(RUN_KEY))
        {
            if (IsAuto()) k.DeleteValue(AD, false);
            else
            {
                k.SetValue(AD, autoCmd + " /oto");
                // Eski yöntemle (OTOMATIK_BASLAT.bat) eklenen başlatıcı varsa ikisi çakışmasın
                try
                {
                    string vbs = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Startup), "RAHA_Kumanda.vbs");
                    if (File.Exists(vbs)) File.Delete(vbs);
                }
                catch { }
            }
        }
        otoItem.Checked = IsAuto();
        Balloon(AD, otoItem.Checked ? "Windows her açıldığında RAHA Kumanda kendiliğinden başlayacak." : "Otomatik başlatma kapatıldı.", ToolTipIcon.Info);
    }
}
