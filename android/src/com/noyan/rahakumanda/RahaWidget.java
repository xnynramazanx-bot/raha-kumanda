package com.noyan.rahakumanda;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/**
 * Ana ekran widget'ı (telefon ve tablet): çalan şarkı, önceki/oynat/sonraki, ses −/+ ve mikrofon.
 * Düğmeler PC'deki RAHA sunucusuna uygulamanın kayıtlı adresi ve PIN'iyle doğrudan istek atar; uygulama açılmaz.
 * Sertifika, uygulamanın daha önce kaydettiği parmak iziyle doğrulanır (yalnızca yerel ağdaki PC).
 */
public class RahaWidget extends AppWidgetProvider {
    static final String ACT = "com.noyan.rahakumanda.WIDGET";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        draw(ctx, null, null, null);
        run(ctx, null);
    }

    @Override
    public void onReceive(Context ctx, Intent i) {
        super.onReceive(ctx, i);
        if (!ACT.equals(i.getAction())) return;
        run(ctx, i.getStringExtra("k"));
    }

    /** Arka planda: komutu gönder, sonra durumu okuyup widget'ı güncelle. */
    private void run(Context ctx, String k) {
        final PendingResult pr = goAsync();
        final Context app = ctx.getApplicationContext();
        new Thread(() -> {
            try {
                if (k != null) {
                    String body = null;
                    switch (k) {
                        case "prev": body = tool("media", "{\"command\":\"previous\"}"); break;
                        case "play": body = tool("media", "{\"command\":\"play_pause\"}"); break;
                        case "next": body = tool("media", "{\"command\":\"next\"}"); break;
                        case "vdown": body = tool("change_volume", "{\"delta\":-10}"); break;
                        case "vup": body = tool("change_volume", "{\"delta\":10}"); break;
                        case "mic": body = tool("mic_mute", "{}"); break;
                    }
                    if (k.startsWith("sc")) { // kısayol: Kumanda'daki ilk 4 kısayoldan biri
                        org.json.JSONArray a = new org.json.JSONArray(Net.webStore(app, "wkisayol"));
                        JSONObject o = a.getJSONObject(Integer.parseInt(k.substring(2)));
                        body = new JSONObject().put("tool", o.getString("tool")).put("args", o.optJSONObject("args") != null ? o.getJSONObject("args") : new JSONObject()).toString();
                    }
                    if (body != null) req(app, "/api/action", body);
                    Thread.sleep(k.equals("mic") || k.startsWith("v") || k.startsWith("sc") ? 150 : 600);
                }
                JSONObject st = new JSONObject(req(app, "/api/state", null));
                JSONObject md = new JSONObject(req(app, "/api/media", null));
                String title = md.optString("title", ""), artist = md.optString("artist", "");
                String status = md.optString("status", "none");
                String line1 = title.isEmpty() ? "Şu an bir şey çalmıyor" : title;
                String line2 = (artist.isEmpty() ? "" : artist + " · ") + "Ses %" + (st.optBoolean("mute") ? "0 (sessiz)" : st.optInt("vol", 0));
                draw(app, new String[]{line1, line2}, st.optString("mic", "none"), status);
            } catch (Exception e) {
                draw(app, new String[]{"PC'ye bağlanılamadı", "Uygulamayı bir kez açıp PC'ye bağlan"}, null, null);
            } finally {
                pr.finish();
            }
        }).start();
    }

    private static String tool(String name, String args) { return "{\"tool\":\"" + name + "\",\"args\":" + args + "}"; }

    // ---------- görünüm ----------
    private static PendingIntent btn(Context ctx, String k, int code) {
        Intent i = new Intent(ctx, RahaWidget.class).setAction(ACT).putExtra("k", k);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(ctx, code, i, f);
    }

    static void draw(Context ctx, String[] txt, String mic, String status) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int[] ids = m.getAppWidgetIds(new ComponentName(ctx, RahaWidget.class));
        if (ids.length == 0) return;
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.raha_widget);
        if (txt != null) { v.setTextViewText(R.id.w_title, txt[0]); v.setTextViewText(R.id.w_sub, txt[1]); }
        v.setImageViewResource(R.id.w_play, "Playing".equals(status) ? R.drawable.w_duraklat : R.drawable.w_oynat);
        boolean off = "off".equals(mic);
        v.setImageViewResource(R.id.w_mic, off ? R.drawable.w_mic_kapali : R.drawable.w_mic);
        v.setViewVisibility(R.id.w_mic, mic == null || "none".equals(mic) ? android.view.View.GONE : android.view.View.VISIBLE);
        v.setOnClickPendingIntent(R.id.w_prev, btn(ctx, "prev", 1));
        v.setOnClickPendingIntent(R.id.w_play, btn(ctx, "play", 2));
        v.setOnClickPendingIntent(R.id.w_next, btn(ctx, "next", 3));
        v.setOnClickPendingIntent(R.id.w_vdown, btn(ctx, "vdown", 4));
        v.setOnClickPendingIntent(R.id.w_vup, btn(ctx, "vup", 5));
        v.setOnClickPendingIntent(R.id.w_mic, btn(ctx, "mic", 6));
        v.setOnClickPendingIntent(R.id.w_ref, btn(ctx, "ref", 7));
        // kısayollar (Kumanda'da Düzenle ile sıralanan ilk 4)
        int[] sc = {R.id.w_sc0, R.id.w_sc1, R.id.w_sc2, R.id.w_sc3};
        org.json.JSONArray list = null;
        try { String js = Net.webStore(ctx, "wkisayol"); if (js != null) list = new org.json.JSONArray(js); } catch (Exception ignored) { }
        for (int i = 0; i < sc.length; i++) {
            boolean has = list != null && i < list.length();
            v.setViewVisibility(sc[i], has ? android.view.View.VISIBLE : android.view.View.GONE);
            if (has) { v.setTextViewText(sc[i], list.optJSONObject(i).optString("ad", "")); v.setOnClickPendingIntent(sc[i], btn(ctx, "sc" + i, 20 + i)); }
        }
        // dosya gönder: hemen dosya seçici açılır
        Intent snd = new Intent(ctx, GonderActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_MULTIPLE_TASK);
        v.setOnClickPendingIntent(R.id.w_send, PendingIntent.getActivity(ctx, 10, snd, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0)));
        // yazıya dokununca uygulama açılır
        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        v.setOnClickPendingIntent(R.id.w_info, PendingIntent.getActivity(ctx, 9, open, f));
        m.updateAppWidget(ids, v);
    }

    private static String req(Context ctx, String path, String body) throws Exception { return Net.call(ctx, path, body); }
}
