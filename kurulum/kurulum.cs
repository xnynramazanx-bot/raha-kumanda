// RAHA Kumanda — Windows kurulum ve kaldırma programı.
// Kurulum: yönetici izni istemez; %LOCALAPPDATA%\Programs\RAHA Kumanda klasörüne kurar.
// Aynı kaynak /define:KALDIR ile derlenince "Kaldir.exe" olur.
// Derlemek için: KURULUM_YAP.bat
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

public static class Kurulum
{
    const string AD = "RAHA Kumanda";
    const string SURUM = "3.0";
    const string UNINSTALL_KEY = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\RAHAKumanda";
    const string RUN_KEY = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static readonly Color ARKA = Color.FromArgb(28, 30, 34), KART = Color.FromArgb(38, 41, 46), ALTIN = Color.FromArgb(238, 185, 43), YAZI = Color.FromArgb(242, 243, 245), SOLUK = Color.FromArgb(154, 160, 168);

    static string Hedef() { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\RAHA Kumanda"); }
    static string Masaustu() { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), AD + ".lnk"); }
    static string BaslatMenusu() { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), AD + ".lnk"); }

    [STAThread]
    static void Main(string[] args)
    {
        Application.EnableVisualStyles();
#if KALDIR
        Kaldir();
#else
        // test: /test <klasör>  → yalnızca dosyaları açar (kısayol ve kayıt yok)
        if (args.Length == 2 && args[0] == "/test") { try { Ac(args[1], null); File.WriteAllText(Path.Combine(args[1], "test-sonuc.txt"), "OK"); } catch (Exception e) { File.WriteAllText(Path.Combine(Path.GetTempPath(), "raha-test-hata.txt"), e.ToString()); } return; }
        Application.Run(new Pencere());
#endif
    }

    // ---------- çalışan RAHA Kumanda'yı (yalnızca bu klasördekini) kapat ----------
    static void Durdur(string dir)
    {
        string d = Path.GetFullPath(dir).TrimEnd('\\') + "\\";
        foreach (var p in Process.GetProcesses())
        {
            try
            {
                string f = p.MainModule.FileName;
                if (f.StartsWith(d, StringComparison.OrdinalIgnoreCase)) { p.Kill(); p.WaitForExit(3000); }
            }
            catch { }
        }
        try { var lm = Process.Start(new ProcessStartInfo("logman", "stop RAHA_FPS -ets") { CreateNoWindow = true, UseShellExecute = false }); lm.WaitForExit(3000); } catch { }
    }

#if !KALDIR
    /// <summary>Gömülü paketi klasöre açar. Kişisel dosyalar (ayarlar.json, sertifika.pfx) pakette yoktur, varsa korunur.</summary>
    static void Ac(string dir, Action<int> ilerleme)
    {
        Directory.CreateDirectory(dir);
        using (var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("paket.zip"))
        using (var z = new ZipArchive(s, ZipArchiveMode.Read))
        {
            int n = 0, top = z.Entries.Count;
            string kok = Path.GetFullPath(dir).TrimEnd('\\') + "\\";
            foreach (var e in z.Entries)
            {
                string yol = Path.GetFullPath(Path.Combine(dir, e.FullName));
                if (!yol.StartsWith(kok, StringComparison.OrdinalIgnoreCase)) continue; // paket dışına yazma
                if (e.Name.Length == 0) Directory.CreateDirectory(yol); // klasör kaydı ("a/" ya da .NET Framework'ün yazdığı "a\\")
                else { Directory.CreateDirectory(Path.GetDirectoryName(yol)); e.ExtractToFile(yol, true); }
                if (ilerleme != null) ilerleme(++n * 100 / top);
            }
        }
    }

    static void Kisayol(string lnk, string hedef, string klasor, string aciklama)
    {
        Type t = Type.GetTypeFromProgID("WScript.Shell");
        dynamic sh = Activator.CreateInstance(t);
        dynamic k = sh.CreateShortcut(lnk);
        k.TargetPath = hedef; k.WorkingDirectory = klasor; k.Description = aciklama; k.IconLocation = hedef + ",0";
        k.Save();
    }

    static long Boyut(string dir)
    {
        long b = 0;
        foreach (var f in Directory.GetFiles(dir, "*", SearchOption.AllDirectories)) { try { b += new FileInfo(f).Length; } catch { } }
        return b;
    }

    class Pencere : Form
    {
        CheckBox cMasa, cOto, cBaslat;
        Button kur;
        ProgressBar bar;
        Label durum;

        public Pencere()
        {
            Text = AD + " Kurulumu"; ClientSize = new Size(520, 470); FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen; BackColor = ARKA; ForeColor = YAZI; Font = new Font("Segoe UI", 10f);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            var logo = new PictureBox { SizeMode = PictureBoxSizeMode.Zoom, Bounds = new Rectangle(160, 18, 200, 140) };
            try { logo.Image = Image.FromStream(Assembly.GetExecutingAssembly().GetManifestResourceStream("logo.png")); } catch { }
            Controls.Add(logo);
            Controls.Add(new Label { Text = "Eski tablet ya da telefonunu bilgisayarının kumandasına ve\nakıllı masa ekranına çevirir.  Sürüm " + SURUM + " · ön sürüm", ForeColor = SOLUK, TextAlign = ContentAlignment.MiddleCenter, Bounds = new Rectangle(20, 165, 480, 44) });

            var kutu = new Panel { BackColor = KART, Bounds = new Rectangle(30, 220, 460, 132) };
            Controls.Add(kutu);
            kutu.Controls.Add(new Label { Text = "Kurulacağı yer:  " + Hedef(), ForeColor = SOLUK, Font = new Font("Segoe UI", 8.5f), Bounds = new Rectangle(14, 10, 440, 20), AutoEllipsis = true });
            cMasa = Kutu(kutu, "Masaüstüne kısayol koy", 36);
            cOto = Kutu(kutu, "Windows açılınca kendiliğinden başlasın", 66);
            cBaslat = Kutu(kutu, "Kurulum bitince RAHA Kumanda'yı aç", 96);

            bar = new ProgressBar { Bounds = new Rectangle(30, 368, 460, 8), Visible = false };
            Controls.Add(bar);
            durum = new Label { ForeColor = SOLUK, TextAlign = ContentAlignment.MiddleCenter, Bounds = new Rectangle(20, 380, 480, 22) };
            Controls.Add(durum);
            kur = new Button { Text = "Kur", Bounds = new Rectangle(160, 408, 200, 44), FlatStyle = FlatStyle.Flat, BackColor = ALTIN, ForeColor = ARKA, Font = new Font("Segoe UI", 11f, FontStyle.Bold), Cursor = Cursors.Hand };
            kur.FlatAppearance.BorderSize = 0;
            kur.Click += delegate { Basla(); };
            Controls.Add(kur);
            AcceptButton = kur;
        }

        static CheckBox Kutu(Control ust, string yazi, int y)
        {
            var c = new CheckBox { Text = yazi, Checked = true, ForeColor = YAZI, Bounds = new Rectangle(14, y, 430, 26), FlatStyle = FlatStyle.Flat };
            ust.Controls.Add(c); return c;
        }

        void Basla()
        {
            if (kur.Text == "Kapat") { Close(); return; }
            kur.Enabled = false; cMasa.Enabled = cOto.Enabled = cBaslat.Enabled = false; bar.Visible = true;
            bool masa = cMasa.Checked, oto = cOto.Checked, baslat = cBaslat.Checked;
            string dir = Hedef(), exe = Path.Combine(dir, AD + ".exe");
            new Thread(() =>
            {
                try
                {
                    Yaz("Açık RAHA Kumanda kapatılıyor…");
                    Durdur(dir);
                    Yaz("Dosyalar kopyalanıyor…");
                    Ac(dir, p => BeginInvoke((MethodInvoker)delegate { bar.Value = p; }));
                    Yaz("Kısayollar oluşturuluyor…");
                    Kisayol(BaslatMenusu(), exe, dir, AD);
                    if (masa) Kisayol(Masaustu(), exe, dir, AD); else if (File.Exists(Masaustu())) File.Delete(Masaustu());
                    using (var k = Registry.CurrentUser.CreateSubKey(RUN_KEY))
                    {
                        if (oto) k.SetValue(AD, "\"" + exe + "\" /oto"); // tepsi menüsündeki "Windows açılınca başlat" ile aynı biçim
                        else if (k.GetValue(AD) as string != null && ((string)k.GetValue(AD)).IndexOf(dir, StringComparison.OrdinalIgnoreCase) >= 0) k.DeleteValue(AD, false);
                    }
                    using (var k = Registry.CurrentUser.CreateSubKey(UNINSTALL_KEY))
                    {
                        k.SetValue("DisplayName", AD); k.SetValue("DisplayVersion", SURUM); k.SetValue("Publisher", AD);
                        k.SetValue("DisplayIcon", exe); k.SetValue("InstallLocation", dir);
                        k.SetValue("UninstallString", "\"" + Path.Combine(dir, "Kaldir.exe") + "\"");
                        k.SetValue("NoModify", 1, RegistryValueKind.DWord); k.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                        k.SetValue("EstimatedSize", (int)(Boyut(dir) / 1024), RegistryValueKind.DWord);
                    }
                    if (baslat) Process.Start(new ProcessStartInfo(exe) { WorkingDirectory = dir });
                    BeginInvoke((MethodInvoker)delegate
                    {
                        bar.Value = 100;
                        durum.ForeColor = ALTIN;
                        durum.Text = "Kurulum tamamlandı! Simgesi saatin yanında görünür.";
                        kur.Text = "Kapat"; kur.Enabled = true;
                        try { Process.Start("notepad.exe", "\"" + Path.Combine(dir, "BENIOKU.txt") + "\""); } catch { }
                    });
                }
                catch (Exception e)
                {
                    BeginInvoke((MethodInvoker)delegate
                    {
                        durum.ForeColor = Color.FromArgb(255, 122, 107);
                        durum.Text = "Kurulamadı: " + e.Message;
                        kur.Text = "Tekrar dene"; kur.Enabled = true; cMasa.Enabled = cOto.Enabled = cBaslat.Enabled = true;
                    });
                }
            }) { IsBackground = true }.Start();
        }

        void Yaz(string t) { BeginInvoke((MethodInvoker)delegate { durum.Text = t; }); }
    }
#endif

#if KALDIR
    static void Kaldir()
    {
        string dir = Path.GetDirectoryName(Application.ExecutablePath);
        if (MessageBox.Show(AD + " bu bilgisayardan kaldırılsın mı?\n\nTelefon ve tabletteki uygulama kalır; onları ayrıca silebilirsin.", AD + " · Kaldır", MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes) return;
        Durdur(dir);
        try { if (File.Exists(Masaustu())) File.Delete(Masaustu()); } catch { }
        try { if (File.Exists(BaslatMenusu())) File.Delete(BaslatMenusu()); } catch { }
        try
        {
            using (var k = Registry.CurrentUser.OpenSubKey(RUN_KEY, true))
            {
                var v = k == null ? null : k.GetValue(AD) as string;
                if (v != null && v.IndexOf(dir, StringComparison.OrdinalIgnoreCase) >= 0) k.DeleteValue(AD, false);
            }
        }
        catch { }
        try { Registry.CurrentUser.DeleteSubKeyTree(UNINSTALL_KEY, false); } catch { }
        try { Directory.Delete(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), AD), true); } catch { } // kayıt dosyası
        MessageBox.Show(AD + " kaldırıldı.", AD, MessageBoxButtons.OK, MessageBoxIcon.Information);
        // bu program kapandıktan sonra klasörü sil
        Process.Start(new ProcessStartInfo("cmd.exe", "/c ping 127.0.0.1 -n 3 >nul & rmdir /s /q \"" + dir + "\"") { CreateNoWindow = true, UseShellExecute = false });
    }
#endif
}
