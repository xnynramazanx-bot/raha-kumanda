package com.noyan.rahakumanda;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.Uri;
import android.net.http.SslCertificate;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.Gravity;
import android.view.View;
import android.widget.TextView;
import android.graphics.drawable.GradientDrawable;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.Inet4Address;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/**
 * RAHA Kumanda — PC'deki RAHA Kumanda sunucusuna bağlanan tam ekran uygulama.
 * Güvenlik: yalnızca ev ağı adreslerine bağlanır; PC'nin kendi ürettiği sertifikayı ilk bağlantıda
 * hatırlar (parmak izi) ve sonradan değişirse bağlanmayı reddeder.
 */
public class MainActivity extends Activity {
    private static final int PORT = 8443;
    private static final String SETUP = "file:///android_asset/baglan.html";
    private WebView web;
    private SharedPreferences prefs;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private String server; // ör. https://192.168.1.107:8443
    private String pendingK;          // ikon kısayolu: sayfa açılınca çalıştırılacak
    private long pausedAt;            // arka plana alındığı an
    private int reloads;              // sayfa düzgün açılmazsa yalnızca bir kez yeniden yüklenir
    private final Runnable watchdog = () -> { if (isServerUrl(web.getUrl()) || web.getProgress() < 100) unreachable(); };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = getSharedPreferences("raha", MODE_PRIVATE);
        int bg = Color.parseColor("#1c1e22");
        if (Build.VERSION.SDK_INT >= 21) { // Android 4.4'te bu çağrılar yok
            getWindow().setStatusBarColor(bg);
            getWindow().setNavigationBarColor(bg);
        }
        getWindow().getDecorView().setBackgroundColor(bg);

        root = new FrameLayout(this);
        setContentView(root);
        makeWeb();

        if (!hasMic()) askMic();

        server = prefs.getString("server", null);
        pendingK = shortcut(getIntent());
        start();
        immersive();
        keepImmersive();
    }

    private void makeWeb() {
        int bg = Color.parseColor("#1c1e22");
        web = new WebView(this);
        web.setBackgroundColor(bg);
        root.addView(web, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "RahaApp");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
    }

    /** Açılış: kayıtlı PC varsa önce bağlanma ekranı hızlıca ulaşılabilir mi bakar (siyah ekranda beklemek yok). */
    private void start() {
        if (server == null) showSetup(""); else web.loadUrl(SETUP + "#c:");
    }

    private boolean isServerUrl(String u) { return u != null && server != null && u.startsWith(server); }

    /** PC sayfasını açar; 15 sn içinde yüklenmezse bağlanma ekranına döner. */
    private void loadServer(String url) {
        reloads = 0;
        ui.removeCallbacks(watchdog);
        ui.postDelayed(watchdog, 15000);
        web.loadUrl(url);
    }

    /** Sayfa açıldıktan sonra uygulama gerçekten çalışıyor mu? Değilse bir kez yeniden yükle, yine olmazsa bağlanma ekranı. */
    private void healthCheck() {
        if (!isServerUrl(web.getUrl())) return;
        web.evaluateJavascript("(function(){return document.getElementById('views')?(window.__rahaOk?'ok':'js'):'yok'})()", v -> {
            if (v == null || v.contains("ok") || !isServerUrl(web.getUrl())) return;
            if (reloads++ < 1) { ui.removeCallbacks(watchdog); ui.postDelayed(watchdog, 15000); web.reload(); }
            else if (v.contains("yok")) showSetup("Bilgisayardaki sayfa açılamadı. RAHA Kumanda'yı PC'de yeniden başlatıp tekrar dene.");
        });
    }

    // ---------- ikona basılı tutunca çıkan kısayollar ----------
    private static String shortcut(android.content.Intent i) {
        Uri d = i == null ? null : i.getData();
        if (d == null || !"rahakumanda".equals(d.getScheme())) return null;
        String h = d.getHost();
        return h != null && h.matches("raha|play_pause|next|previous") ? h : null;
    }

    @Override
    protected void onNewIntent(android.content.Intent i) {
        super.onNewIntent(i);
        String k = shortcut(i);
        if (k == null || server == null) return;
        String u = web.getUrl();
        if (u != null && u.startsWith(server)) web.evaluateJavascript("window.rahaKisayol&&rahaKisayol('" + k + "')", null);
        else { pendingK = k; web.loadUrl(SETUP + "#c:"); }
    }

    // Android 6 öncesinde izinler kurulumda verilir
    private boolean hasMic() {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }
    private void askMic() {
        if (Build.VERSION.SDK_INT >= 23) requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1);
    }

    private void showSetup(String msg) {
        web.loadUrl(SETUP + "#" + Uri.encode(msg == null ? "" : msg));
    }

    private void unreachable() {
        ui.removeCallbacks(watchdog);
        String host = serverHost();
        // Aynı PC'yi yeni adreste tanıyabilmek için sertifika parmak izini sakla
        String fp = prefs.getString("fp_" + host, null);
        if (fp != null) prefs.edit().putString("fp_expect", fp).apply();
        web.stopLoading();
        web.loadUrl(SETUP + "#" + Uri.encode("a:" + host + "|PC'ye " + host + " adresinden ulaşılamadı. Adresi değişmiş olabilir, yeniden aranıyor… PC'de RAHA Kumanda açık olmalı."));
    }

    // ---------- tam ekran ----------
    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    /** Kenardan kaydırınca çıkan çubuklar 2 sn sonra yine gizlenir (eski Android sürümlerinde de tam ekran kalır). */
    private void keepImmersive() {
        getWindow().getDecorView().setOnSystemUiVisibilityChangeListener(v -> {
            if ((v & View.SYSTEM_UI_FLAG_FULLSCREEN) == 0) ui.postDelayed(this::immersive, 2000);
        });
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    @Override protected void onResume() {
        super.onResume(); web.onResume(); immersive();
        // uzun süre arka planda kaldıysa sayfa donmuş olabilir: kontrol et
        if (pausedAt > 0 && System.currentTimeMillis() - pausedAt > 60000 && isServerUrl(web.getUrl())) { reloads = 0; healthCheck(); }
        pausedAt = 0;
    }
    @Override protected void onPause() { pausedAt = System.currentTimeMillis(); web.onPause(); if (yt != null) yt.onPause(); super.onPause(); }

    @Override
    public void onBackPressed() {
        if (ytFull != null) { ytChrome.onHideCustomView(); return; }
        if (yt != null) { backFromYt(); return; }
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    // ---------- güvenlik yardımcıları ----------
    static boolean isPrivate(String host) {
        if (host == null) return false;
        String[] p = host.split("\\.");
        if (p.length != 4) return false;
        try {
            int a = Integer.parseInt(p[0]), b = Integer.parseInt(p[1]);
            return a == 10 || (a == 192 && b == 168) || (a == 172 && b >= 16 && b <= 31) || (a == 100 && b >= 64 && b <= 127);
        } catch (NumberFormatException e) { return false; }
    }

    private static String fingerprint(SslCertificate c) {
        if (c == null || Build.VERSION.SDK_INT < 29) return null;
        try {
            X509Certificate x = c.getX509Certificate();
            if (x == null) return null;
            byte[] d = MessageDigest.getInstance("SHA-256").digest(x.getEncoded());
            StringBuilder sb = new StringBuilder();
            for (byte v : d) sb.append(String.format("%02x", v));
            return sb.toString();
        } catch (Exception e) { return null; }
    }

    private String serverHost() { return server == null ? null : Uri.parse(server).getHost(); }

    private class Client extends WebViewClient {
        @Override
        public void onReceivedSslError(WebView v, SslErrorHandler h, SslError e) {
            try {
                String host = new URL(e.getUrl()).getHost();
                if (host.equals(serverHost()) && isPrivate(host)) {
                    String fp = fingerprint(e.getCertificate());
                    if (fp == null) { h.proceed(); return; }
                    String saved = prefs.getString("fp_" + host, null);
                    if (saved == null) { prefs.edit().putString("fp_" + host, fp).apply(); h.proceed(); return; }
                    if (saved.equals(fp)) { h.proceed(); return; }
                    h.cancel();
                    showSetup("Güvenlik uyarısı: Bu adresteki bilgisayarın sertifikası değişmiş. Senin PC'n olduğundan eminsen aşağıdan tekrar bağlan.");
                    return;
                }
            } catch (Exception ignored) { }
            h.cancel();
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            if (!isServerUrl(url)) return;
            ui.removeCallbacks(watchdog);
            ui.postDelayed(MainActivity.this::healthCheck, 6000);
        }

        // Android tarayıcı bileşenini kapatırsa (bellek azlığı vb.) siyah ekranda kalmak yerine yeniden kur
        @Override
        public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) {
            ui.removeCallbacks(watchdog);
            root.removeView(v);
            v.destroy();
            makeWeb();
            start();
            return true;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            String u = r.getUrl().toString();
            if (u.startsWith(SETUP) || (server != null && u.startsWith(server))) return false;
            openExternal(u); // başka siteler (YouTube vb.) kendi uygulamasında ya da tarayıcıda açılır
            return true;
        }

        // PC'ye ulaşılamazsa (kapalı ya da IP adresi değişmiş) bağlan ekranı ağı yeniden tarar ve tek PC bulursa kendisi bağlanır
        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError err) {
            if (r.isForMainFrame() && server != null && r.getUrl().toString().startsWith(server)) unreachable();
        }

        // Android 5 ve 6 yalnızca bu eski sürümü çağırır
        @Override
        @SuppressWarnings("deprecation")
        public void onReceivedError(WebView v, int code, String desc, String url) {
            if (Build.VERSION.SDK_INT < 23 && server != null && url != null && url.startsWith(server)) unreachable();
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(final PermissionRequest r) {
            ui.post(() -> {
                String origin = r.getOrigin() == null ? "" : r.getOrigin().toString();
                boolean ours = server != null && origin.startsWith(server);
                List<String> ok = new ArrayList<>();
                for (String res : r.getResources())
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) ok.add(res);
                if (!ours || ok.isEmpty()) { r.deny(); return; }
                if (!hasMic()) {
                    askMic();
                    r.deny();
                    return;
                }
                r.grant(ok.toArray(new String[0]));
            });
        }
    }

    // ---------- uygulama içinde YouTube ----------
    // Gömülü oynatıcının açamadığı videolar için YouTube'un kendi mobil sayfası ayrı bir WebView'de, tam ekran açılır.
    // Bu WebView'e RahaApp köprüsü verilmez; yalnızca YouTube/Google adreslerine gidebilir. Geri tuşu kapatır.
    private FrameLayout root;
    private WebView yt;
    private View ytFull;
    private WebChromeClient.CustomViewCallback ytFullCb;
    private WebChromeClient ytChrome;
    private TextView ytX;
    private final Runnable ytXHide = () -> { if (ytX != null) ytX.animate().alpha(0f).setDuration(300); };

    /** Videonun üstünde sol üstte kapatma düğmesi: dokununca görünür, 3 sn sonra kaybolur. */
    private void ytCloseBtn() {
        float d = getResources().getDisplayMetrics().density;
        ytX = new TextView(this);
        ytX.setText("\u2715  Kapat");
        ytX.setTextColor(Color.WHITE);
        ytX.setTextSize(16);
        ytX.setGravity(Gravity.CENTER);
        int p = (int) (14 * d);
        ytX.setPadding(p, (int) (9 * d), p, (int) (9 * d));
        GradientDrawable bgd = new GradientDrawable();
        bgd.setColor(0xCC000000); bgd.setCornerRadius(22 * d); bgd.setStroke((int) d, 0x55FFFFFF);
        ytX.setBackground(bgd);
        ytX.setOnClickListener(v -> backFromYt());
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.START);
        lp.setMargins((int) (16 * d), (int) (16 * d), 0, 0);
        root.addView(ytX, lp);
        ytXShow();
    }
    private void ytXShow() {
        if (ytX == null) return;
        ytX.bringToFront(); ytX.animate().cancel(); ytX.setAlpha(1f);
        ui.removeCallbacks(ytXHide); ui.postDelayed(ytXHide, 3000);
    }
    private void backFromYt() {
        closeYt();
        if (web.canGoBack()) web.goBack();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        // geri tuşu video açıkken her zaman videoyu kapatır (WebView tuşu yutmasın)
        if (yt != null && e.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (e.getAction() == KeyEvent.ACTION_UP) { if (ytFull != null) ytChrome.onHideCustomView(); else backFromYt(); }
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent e) {
        if (yt != null && e.getAction() == MotionEvent.ACTION_DOWN) ytXShow();
        return super.dispatchTouchEvent(e);
    }
    // Yalnızca oynatıcı ekranı kaplar; YouTube'un kontrol katmanına dokunulmaz (üstüne siyah gelmesin).
    private static final String YT_CSS =
        "html,body{background:#000!important;overflow:hidden!important}"
      + "#player-container-id{position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;max-height:none!important;margin:0!important;padding:0!important;z-index:2147483640!important;background:#000!important}"
      + "#player-container-id #player,#player-container-id #movie_player,#player-container-id .html5-video-player{width:100%!important;height:100%!important;max-height:none!important;padding:0!important}"
      + "ytm-mobile-topbar-renderer,.mobile-topbar-header{display:none!important}";
    // Stil yalnızca oynatıcı sayfada bulunursa eklenir; 8 sn içinde video oynamazsa stil kaldırılır ve YouTube sayfası olduğu gibi görünür.
    private static final String YT_JS =
        "(function(){if(window.__rk)return;window.__rk=1;var n=0,i=setInterval(function(){n++;"
      + "var pc=document.getElementById('player-container-id'),v=document.querySelector('video');"
      + "if(pc&&!document.getElementById('rkcss')){var s=document.createElement('style');s.id='rkcss';s.textContent=" + org.json.JSONObject.quote(YT_CSS) + ";(document.head||document.documentElement).appendChild(s);}"
      + "if(v&&v.paused&&n<16){try{v.play();}catch(e){}}"
      + "if(v&&!v.paused&&v.currentTime>0){clearInterval(i);}"
      + "if(n>=16){var c=document.getElementById('rkcss');if(c&&(!v||v.paused))c.remove();clearInterval(i);}"
      + "},500);})();";

    private static boolean ytHost(String h) {
        if (h == null) return false;
        return h.equals("youtube.com") || h.endsWith(".youtube.com") || h.endsWith(".google.com") || h.equals("google.com") || h.endsWith(".googlevideo.com") || h.endsWith(".ytimg.com") || h.endsWith(".gstatic.com") || h.endsWith(".youtube-nocookie.com");
    }

    private void openYt(String id, int t) {
        if (id == null || !id.matches("[A-Za-z0-9_-]{6,20}")) return;
        closeYt();
        yt = new WebView(this);
        yt.setBackgroundColor(Color.BLACK);
        WebSettings s = yt.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        // WebView işaretini ("; wv") çıkar: YouTube sayfayı normal mobil tarayıcıya verdiği gibi versin
        s.setUserAgentString(s.getUserAgentString().replace("; wv)", ")"));
        yt.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !ytHost(r.getUrl().getHost()); }
            @Override public void onPageFinished(WebView v, String u) { v.evaluateJavascript(YT_JS, null); }
            @Override public void doUpdateVisitedHistory(WebView v, String u, boolean reload) { v.evaluateJavascript(YT_JS, null); }
        });
        ytChrome = new WebChromeClient() {
            // YouTube'un kendi tam ekran düğmesi
            @Override public void onShowCustomView(View view, CustomViewCallback cb) {
                if (ytFull != null) { cb.onCustomViewHidden(); return; }
                ytFull = view; ytFullCb = cb; view.setBackgroundColor(Color.BLACK);
                root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                immersive(); ytXShow();
            }
            @Override public void onHideCustomView() {
                if (ytFull == null) return;
                root.removeView(ytFull); ytFull = null;
                if (ytFullCb != null) ytFullCb.onCustomViewHidden(); ytFullCb = null;
                immersive();
            }
            @Override public void onProgressChanged(WebView v, int p) { if (p >= 60) v.evaluateJavascript(YT_JS, null); }
        };
        yt.setWebChromeClient(ytChrome);
        root.addView(yt, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        yt.loadUrl("https://m.youtube.com/watch?v=" + id + "&t=" + Math.max(0, t) + "s");
        ytCloseBtn();
        immersive();
    }

    private void closeYt() {
        if (ytFull != null && ytChrome != null) ytChrome.onHideCustomView();
        if (ytX != null) { ui.removeCallbacks(ytXHide); root.removeView(ytX); ytX = null; }
        if (yt == null) return;
        root.removeView(yt);
        yt.loadUrl("about:blank");
        yt.destroy();
        yt = null;
    }

    /** http/https adresini telefonun kendi uygulamasında (YouTube, tarayıcı...) açar. */
    private void openExternal(String u) {
        if (u == null || !(u.startsWith("https://") || u.startsWith("http://"))) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) { }
    }

    // ---------- PC'den gelen dosyalar ----------
    private void indirSonuc(int id, boolean ok, String msg) {
        ui.post(() -> web.evaluateJavascript("window.rahaIndirildi&&rahaIndirildi(" + id + "," + ok + "," + org.json.JSONObject.quote(msg) + ")", null));
    }

    private void indir(int id, String ad) {
        String name = ad == null || ad.isEmpty() ? "dosya" : ad.replaceAll("[\\\\/:*?\"<>|]", "_");
        try {
            java.net.HttpURLConnection c = Net.open(this, "/api/gelen/dosya?id=" + id);
            c.setReadTimeout(60000);
            int code = c.getResponseCode();
            if (code != 200) { Net.read(c); throw new Exception("Hata " + code); }
            java.io.OutputStream out; Uri saved = null; android.content.ContentValues cv = null;
            java.io.File file = null;
            if (Build.VERSION.SDK_INT >= 29) {
                cv = new android.content.ContentValues();
                cv.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, name);
                cv.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS + "/RAHA");
                cv.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1);
                String mime = android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(android.webkit.MimeTypeMap.getFileExtensionFromUrl(Uri.encode(name)).toLowerCase());
                if (mime != null) cv.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mime);
                saved = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                if (saved == null) throw new Exception("Kaydedilemedi");
                out = getContentResolver().openOutputStream(saved);
            } else {
                if (Build.VERSION.SDK_INT >= 23 && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                    ui.post(() -> requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, 2));
                    c.disconnect();
                    throw new Exception("Dosya kaydetme izni gerekiyor — izin verip tekrar dene");
                }
                java.io.File dir = new java.io.File(android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS), "RAHA");
                dir.mkdirs();
                file = new java.io.File(dir, name);
                String base = name, ext = ""; int dot = name.lastIndexOf('.'); if (dot > 0) { base = name.substring(0, dot); ext = name.substring(dot); }
                for (int n = 2; file.exists(); n++) file = new java.io.File(dir, base + " (" + n + ")" + ext);
                out = new java.io.FileOutputStream(file);
            }
            try (java.io.InputStream in = c.getInputStream(); java.io.OutputStream o = out) {
                byte[] buf = new byte[256 * 1024]; int r;
                while ((r = in.read(buf)) > 0) o.write(buf, 0, r);
            }
            c.disconnect();
            if (saved != null) {
                cv.clear(); cv.put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0);
                getContentResolver().update(saved, cv, null, null);
                indirSonuc(id, true, saved.toString());
            } else {
                android.media.MediaScannerConnection.scanFile(this, new String[]{file.getAbsolutePath()}, null, null);
                indirSonuc(id, true, "");
            }
        } catch (Throwable e) { // hiçbir hata uygulamayı kapatmasın
            indirSonuc(id, false, e.getMessage() == null ? "İndirilemedi" : e.getMessage());
        }
    }

    private void chromeAc(String u) {
        if (u == null || !(u.startsWith("https://") || u.startsWith("http://"))) return;
        String host = Uri.parse(u).getHost();
        if (host == null || !isPrivate(host)) return; // yalnızca ev ağındaki PC
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(u)).setPackage("com.android.chrome").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try { startActivity(i); return; } catch (android.content.ActivityNotFoundException ignored) { }
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.android.chrome")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        catch (android.content.ActivityNotFoundException e) {
            try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=com.android.chrome")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
            catch (android.content.ActivityNotFoundException ignored) { }
        }
    }

    // ---------- sayfadan çağrılan köprü ----------
    private class Bridge {
        /** PC'deki videoyu tablette açmak için: adresi YouTube uygulamasında ya da tarayıcıda açar. */
        @JavascriptInterface
        public void openUrl(String u) { ui.post(() -> openExternal(u)); }

        /** Gömülü oynatıcının açamadığı YouTube videosunu uygulamanın içinde, YouTube'un kendi sayfasında tam ekran açar. */
        @JavascriptInterface
        public void playYoutube(String id, int t) { ui.post(() -> openYt(id, t)); }

        @JavascriptInterface
        public void keepScreenOn(boolean on) {
            ui.post(() -> {
                if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void changeServer() { ui.post(() -> showSetup("")); }

        /** Eski WebView'lı cihazlar (Android 4.4) için: arayüzü Chrome'da aç; Chrome yoksa Play Store'u aç. */
        @JavascriptInterface
        public void openInChrome(String u) { ui.post(() -> chromeAc(u)); }

        /** Müzik kısayolundan sonra telefonda önceki ekrana dön. */
        @JavascriptInterface
        public void back() { ui.post(() -> moveTaskToBack(true)); }

        @JavascriptInterface
        public String savedServer() { return server == null ? "" : server; }

        @JavascriptInterface
        public String connect(String addr) {
            String a = addr == null ? "" : addr.trim().replaceAll("^https?://", "").replaceAll("/.*$", "");
            String host = a.contains(":") ? a.substring(0, a.indexOf(':')) : a;
            int port = PORT;
            if (a.contains(":")) {
                try { port = Integer.parseInt(a.substring(a.indexOf(':') + 1)); } catch (NumberFormatException e) { return "Port hatalı."; }
            }
            if (!isPrivate(host)) return "Yalnızca ev ağındaki bir PC adresi girilebilir (ör. 192.168.1.107).";
            final String url = "https://" + host + ":" + port;
            server = url;
            // Kullanıcı bu PC'yi kendisi seçti: sertifikayı yeniden öğren
            prefs.edit().putString("server", url).remove("fp_" + host).remove("fp_expect").apply();
            ui.post(() -> loadServer(url + "/"));
            return "";
        }

        /** Bağlantı koptuktan sonra bulunan PC'ye bağlan: yalnızca sertifikası öncekiyle aynıysa kabul edilir. */
        @JavascriptInterface
        public String reconnect(String ip) {
            String expect = prefs.getString("fp_expect", null);
            if (expect == null) return connect(ip);
            if (!isPrivate(ip)) return "Yalnızca ev ağındaki bir PC adresi girilebilir.";
            final String url = "https://" + ip + ":" + PORT;
            server = url;
            prefs.edit().putString("server", url).putString("fp_" + ip, expect).apply();
            ui.post(() -> loadServer(url + "/"));
            return "";
        }

        // Ayarlar ve PIN uygulamada saklanır; PC'nin adresi değişse de kaybolmaz
        @JavascriptInterface
        public String storeGet(String k) { return getSharedPreferences("web", MODE_PRIVATE).getString(k, null); }

        @JavascriptInterface
        public void storeSet(String k, String v) { getSharedPreferences("web", MODE_PRIVATE).edit().putString(k, v).apply(); }

        /** PC'den gelen dosyayı İndirilenler/RAHA klasörüne indirir; bitince sayfaya rahaIndirildi(id, ok, mesaj) döner. */
        @JavascriptInterface
        public void dosyaIndir(int id, String ad) { new Thread(() -> { try { indir(id, ad); } catch (Throwable t) { indirSonuc(id, false, "İndirilemedi"); } }).start(); }

        /** İndirilen dosyayı uygun uygulamada açar. */
        @JavascriptInterface
        public void dosyaAc(String uri) {
            ui.post(() -> {
                try {
                    Uri u = Uri.parse(uri);
                    String mime = getContentResolver().getType(u);
                    startActivity(new Intent(Intent.ACTION_VIEW).setDataAndType(u, mime != null ? mime : "*/*").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
                } catch (Exception e) { android.widget.Toast.makeText(MainActivity.this, "Açacak uygulama yok", android.widget.Toast.LENGTH_SHORT).show(); }
            });
        }

        @JavascriptInterface
        public void scan() { new Thread(MainActivity.this::doScan).start(); }

        /** Kayıtlı PC'ye kısa zaman aşımıyla ulaşılabiliyor mu? Sonuç: window.onProbe(true/false) */
        @JavascriptInterface
        public void probe() {
            final String sv = server;
            new Thread(() -> {
                boolean ok = false;
                if (sv != null) {
                    Uri u = Uri.parse(sv);
                    int port = u.getPort() > 0 ? u.getPort() : PORT;
                    for (int i = 0; i < 2 && !ok; i++) ok = ping(u.getHost(), port, 2500) != null;
                }
                if (!ok && sv != null) {
                    String fp = prefs.getString("fp_" + Uri.parse(sv).getHost(), null);
                    if (fp != null) prefs.edit().putString("fp_expect", fp).apply();
                }
                final boolean r = ok;
                ui.post(() -> web.evaluateJavascript("window.onProbe&&window.onProbe(" + r + ")", null));
            }).start();
        }

        /** Kayıtlı PC'nin sayfasını aç (varsa bekleyen kısayolla). */
        @JavascriptInterface
        public void openSaved() {
            ui.post(() -> {
                if (server == null) { showSetup(""); return; }
                String k = pendingK; pendingK = null;
                loadServer(server + "/" + (k != null ? "#k=" + k : ""));
            });
        }

        @JavascriptInterface
        public String appVersion() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return ""; }
        }
    }

    // ---------- ağda PC arama ----------
    private void doScan() {
        JSONArray found = new JSONArray();
        try {
            String base = localPrefix();
            if (base != null) {
                List<JSONObject> list = Collections.synchronizedList(new ArrayList<>());
                ExecutorService pool = Executors.newFixedThreadPool(48);
                for (int i = 1; i < 255; i++) {
                    final String ip = base + i;
                    pool.execute(() -> {
                        try (Socket so = new Socket()) {
                            so.connect(new InetSocketAddress(ip, PORT), 400);
                        } catch (Exception e) { return; }
                        String name = ping(ip, PORT, 1500);
                        if (name != null) {
                            try { JSONObject o = new JSONObject(); o.put("ip", ip); o.put("host", name); list.add(o); } catch (Exception ignored) { }
                        }
                    });
                }
                pool.shutdown();
                pool.awaitTermination(15, TimeUnit.SECONDS);
                for (JSONObject o : list) found.put(o);
            }
        } catch (Exception ignored) { }
        final String js = "window.onScan&&window.onScan(" + found.toString() + ")";
        ui.post(() -> web.evaluateJavascript(js, null));
    }

    /** Android 4.4 için: ağ arayüzlerinden yerel IPv4 adresini bul. */
    private static String eskiYerelOnek() {
        try {
            java.util.Enumeration<java.net.NetworkInterface> e = java.net.NetworkInterface.getNetworkInterfaces();
            while (e != null && e.hasMoreElements()) {
                java.net.NetworkInterface ni = e.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                java.util.Enumeration<java.net.InetAddress> a = ni.getInetAddresses();
                while (a.hasMoreElements()) {
                    java.net.InetAddress x = a.nextElement();
                    if (x instanceof Inet4Address) {
                        String ip = x.getHostAddress();
                        if (isPrivate(ip)) return ip.substring(0, ip.lastIndexOf('.') + 1);
                    }
                }
            }
        } catch (Exception ignored) { }
        return null;
    }

    private String localPrefix() {
        if (Build.VERSION.SDK_INT < 21) return eskiYerelOnek(); // Android 4.4: Network API yok
        ConnectivityManager cm = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        if (cm == null) return null;
        // getActiveNetwork Android 6'da geldi; daha eskide tüm ağlara bakılır
        Network[] nets = Build.VERSION.SDK_INT >= 23
                ? new Network[]{cm.getActiveNetwork()} : cm.getAllNetworks();
        for (Network n : nets) {
            LinkProperties lp = n == null ? null : cm.getLinkProperties(n);
            if (lp == null) continue;
            for (LinkAddress la : lp.getLinkAddresses()) {
                if (la.getAddress() instanceof Inet4Address) {
                    String ip = la.getAddress().getHostAddress();
                    if (isPrivate(ip)) return ip.substring(0, ip.lastIndexOf('.') + 1);
                }
            }
        }
        return null;
    }

    /** /ping yalnızca "burada RAHA var mı" sorusunu yanıtlar; PIN veya veri içermez. */
    private static String ping(String ip, int port, int timeout) {
        try {
            SSLContext ctx = SSLContext.getInstance("TLS");
            ctx.init(null, new TrustManager[]{new X509TrustManager() {
                public void checkClientTrusted(X509Certificate[] c, String a) { }
                public void checkServerTrusted(X509Certificate[] c, String a) { }
                public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
            }}, null);
            HttpsURLConnection c = (HttpsURLConnection) new URL("https://" + ip + ":" + port + "/ping").openConnection();
            c.setSSLSocketFactory(Tls.wrap(ctx.getSocketFactory()));
            c.setHostnameVerifier((h, s) -> true);
            c.setConnectTimeout(timeout);
            c.setReadTimeout(timeout);
            if (c.getResponseCode() != 200) return null;
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[1024];
            int r;
            while ((r = in.read(buf)) > 0 && out.size() < 4096) out.write(buf, 0, r);
            JSONObject o = new JSONObject(out.toString("UTF-8"));
            return o.optBoolean("raha") ? o.optString("host", ip) : null;
        } catch (Exception e) { return null; }
    }
}
