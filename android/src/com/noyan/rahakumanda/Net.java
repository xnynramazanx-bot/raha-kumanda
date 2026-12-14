package com.noyan.rahakumanda;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/** Widget ve dosya gönderme için PC'ye bağlantı: uygulamanın kayıtlı adresi + PIN, sertifika parmak iziyle doğrulanır. */
final class Net {
    private Net() { }

    static String pin(Context ctx) {
        String raw = ctx.getSharedPreferences("web", Context.MODE_PRIVATE).getString("rk_pin", null);
        if (raw == null) return "";
        try { return new org.json.JSONTokener(raw).nextValue().toString(); } catch (Exception e) { return raw; }
    }

    static String webStore(Context ctx, String key) { return ctx.getSharedPreferences("web", Context.MODE_PRIVATE).getString("rk_" + key, null); }

    /** Bağlantıyı açar (henüz istek göndermez). */
    static HttpURLConnection open(Context ctx, String path) throws Exception {
        SharedPreferences p = ctx.getSharedPreferences("raha", Context.MODE_PRIVATE);
        String server = p.getString("server", null);
        if (server == null) throw new Exception("Önce uygulamayı açıp PC'ye bağlan");
        final String host = Uri.parse(server).getHost();
        if (!MainActivity.isPrivate(host)) throw new Exception("Yalnızca yerel ağdaki PC");
        final String saved = p.getString("fp_" + host, null);
        HttpURLConnection c = (HttpURLConnection) new URL(server + path).openConnection();
        if (c instanceof HttpsURLConnection) {
            SSLContext tls = SSLContext.getInstance("TLS");
            tls.init(null, new TrustManager[]{new X509TrustManager() {
                public void checkClientTrusted(X509Certificate[] ch, String a) { }
                public void checkServerTrusted(X509Certificate[] ch, String a) throws CertificateException {
                    if (saved == null) return; // eski Android: uygulama da parmak izi kaydedemiyor
                    try {
                        byte[] d = MessageDigest.getInstance("SHA-256").digest(ch[0].getEncoded());
                        StringBuilder sb = new StringBuilder(); for (byte b : d) sb.append(String.format("%02x", b));
                        if (!saved.equals(sb.toString())) throw new CertificateException("PC'nin sertifikası değişmiş");
                    } catch (java.security.NoSuchAlgorithmException e) { throw new CertificateException(e); }
                }
                public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
            }}, null);
            ((HttpsURLConnection) c).setSSLSocketFactory(Tls.wrap(tls.getSocketFactory()));
            ((HttpsURLConnection) c).setHostnameVerifier((h, s) -> h.equals(host));
        }
        c.setConnectTimeout(4000);
        c.setRequestProperty("x-pin", pin(ctx));
        return c;
    }

    static String read(HttpURLConnection c) throws Exception {
        int code = c.getResponseCode();
        InputStream in = code < 400 ? c.getInputStream() : c.getErrorStream();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        if (in != null) { byte[] buf = new byte[4096]; int r; while ((r = in.read(buf)) > 0 && out.size() < 65536) out.write(buf, 0, r); }
        c.disconnect();
        String s = out.toString("UTF-8");
        if (code == 401 || code == 429) throw new Exception("PIN hatalı — uygulamayı açıp PIN'i gir");
        if (code >= 400) {
            String m = "Hata " + code;
            try { m = new org.json.JSONObject(s).optString("error", m); } catch (Exception ignored) { }
            throw new Exception(m);
        }
        return s;
    }

    /** Kısa JSON isteği (body null ise GET). */
    static String call(Context ctx, String path, String body) throws Exception {
        HttpURLConnection c = open(ctx, path);
        c.setReadTimeout(8000);
        if (body != null) {
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            byte[] b = body.getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(b.length);
            try (OutputStream o = c.getOutputStream()) { o.write(b); }
        }
        return read(c);
    }
}
