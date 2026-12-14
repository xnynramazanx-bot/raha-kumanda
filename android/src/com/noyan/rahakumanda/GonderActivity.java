package com.noyan.rahakumanda;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;

/**
 * PC'ye dosya gönder: widget'tan açılınca hemen dosya seçici gelir (birden fazla seçilebilir);
 * galeriden/dosyalardan "Paylaş → RAHA Kumanda" ile de çalışır. Dosyalar PC'de İndirilenler\RAHA klasörüne gider.
 */
public class GonderActivity extends Activity {
    private static final int PICK = 41;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private TextView title, sub;
    private ProgressBar bar;
    private volatile boolean stop;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        buildUi();
        List<Uri> shared = sharedUris(getIntent());
        if (!shared.isEmpty()) { send(shared); return; }
        if (b != null) return;
        Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { startActivityForResult(pick, PICK); }
        catch (Exception e) {
            try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), PICK); }
            catch (Exception e2) { finish(); }
        }
    }

    private static List<Uri> sharedUris(Intent i) {
        List<Uri> out = new ArrayList<>();
        if (i == null) return out;
        if (Intent.ACTION_SEND.equals(i.getAction())) {
            Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) out.add(u);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(i.getAction())) {
            ArrayList<Uri> l = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (l != null) out.addAll(l);
        }
        return out;
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req != PICK) return;
        if (res != RESULT_OK || data == null) { finish(); return; }
        List<Uri> l = new ArrayList<>();
        ClipData cd = data.getClipData();
        if (cd != null) for (int i = 0; i < cd.getItemCount(); i++) l.add(cd.getItemAt(i).getUri());
        else if (data.getData() != null) l.add(data.getData());
        if (l.isEmpty()) { finish(); return; }
        send(l);
    }

    // ---------- küçük ilerleme kartı ----------
    private void buildUi() {
        float d = getResources().getDisplayMetrics().density;
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0x99000000);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        int p = (int) (22 * d);
        card.setPadding(p, p, p, p);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(0xFF15161A); bg.setCornerRadius(22 * d); bg.setStroke((int) d, 0x22FFFFFF);
        card.setBackground(bg);
        title = new TextView(this); title.setTextColor(Color.WHITE); title.setTextSize(17); title.setText("PC'ye gönder");
        title.setTypeface(null, android.graphics.Typeface.BOLD);
        sub = new TextView(this); sub.setTextColor(0xFF9AA0A8); sub.setTextSize(13); sub.setText("Dosya seç…");
        sub.setPadding(0, (int) (6 * d), 0, (int) (14 * d));
        bar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(1000);
        bar.setProgressTintList(android.content.res.ColorStateList.valueOf(0xFFEEB92B));
        TextView cancel = new TextView(this); cancel.setText("İptal"); cancel.setTextColor(0xFFEEB92B); cancel.setTextSize(15);
        cancel.setPadding(0, (int) (16 * d), 0, 0); cancel.setGravity(Gravity.END);
        cancel.setOnClickListener(v -> { stop = true; finish(); });
        card.addView(title); card.addView(sub); card.addView(bar, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, (int) (8 * d))); card.addView(cancel);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams((int) Math.min(420 * d, getResources().getDisplayMetrics().widthPixels * 0.88), ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.CENTER);
        root.addView(card, lp);
        setContentView(root);
    }

    private void set(String t, String s, int prog) {
        ui.post(() -> { if (t != null) title.setText(t); if (s != null) sub.setText(s); if (prog >= 0) bar.setProgress(prog); });
    }

    private String[] meta(Uri u) {
        String name = null; long size = -1;
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int ni = c.getColumnIndex(OpenableColumns.DISPLAY_NAME), si = c.getColumnIndex(OpenableColumns.SIZE);
                if (ni >= 0) name = c.getString(ni);
                if (si >= 0 && !c.isNull(si)) size = c.getLong(si);
            }
        } catch (Exception ignored) { }
        if (name == null) name = u.getLastPathSegment() != null ? u.getLastPathSegment() : "dosya";
        return new String[]{name, String.valueOf(size)};
    }

    private static String mb(long b) { return b < 0 ? "?" : b < 1048576 ? (b / 1024) + " KB" : String.format(java.util.Locale.US, "%.1f MB", b / 1048576.0); }

    private void send(List<Uri> list) {
        new Thread(() -> {
            int ok = 0; String last = "", err = null;
            for (int i = 0; i < list.size() && !stop; i++) {
                String[] m = meta(list.get(i));
                String name = m[0]; long size = Long.parseLong(m[1]);
                String head = list.size() > 1 ? "Gönderiliyor " + (i + 1) + "/" + list.size() : "Gönderiliyor";
                set(head, name + " · " + mb(size), 0);
                try {
                    HttpURLConnection c = Net.open(this, "/api/dosya?ad=" + URLEncoder.encode(name, "UTF-8"));
                    c.setRequestMethod("POST");
                    c.setDoOutput(true);
                    c.setReadTimeout(60000);
                    c.setRequestProperty("Content-Type", "application/octet-stream");
                    if (size >= 0) c.setFixedLengthStreamingMode(size); else c.setChunkedStreamingMode(256 * 1024);
                    long sent = 0, t0 = System.currentTimeMillis(), lastUi = 0;
                    try (InputStream in = getContentResolver().openInputStream(list.get(i)); OutputStream o = c.getOutputStream()) {
                        byte[] buf = new byte[256 * 1024]; int r;
                        while ((r = in.read(buf)) > 0) {
                            if (stop) throw new Exception("İptal edildi");
                            o.write(buf, 0, r); sent += r;
                            long now = System.currentTimeMillis();
                            if (now - lastUi > 150) {
                                lastUi = now;
                                double sec = Math.max(0.2, (now - t0) / 1000.0);
                                set(null, name + " · " + mb(sent) + " / " + mb(size) + " · " + mb((long) (sent / sec)) + "/sn", size > 0 ? (int) (sent * 1000 / size) : -1);
                            }
                        }
                    }
                    String r = Net.read(c);
                    last = new org.json.JSONObject(r).optString("dosya", name);
                    ok++;
                } catch (Exception e) { err = e.getMessage(); if (stop) break; }
            }
            final int okF = ok; final String lastF = last, errF = err;
            ui.post(() -> {
                if (stop) return;
                bar.setProgress(1000);
                if (okF == list.size()) {
                    title.setText(okF > 1 ? "✓ " + okF + " dosya PC'de" : "✓ PC'ye gönderildi");
                    sub.setText((okF > 1 ? "" : lastF + "\n") + "İndirilenler › RAHA klasöründe");
                    ui.postDelayed(this::finish, 1400);
                } else {
                    title.setText(okF > 0 ? okF + "/" + list.size() + " dosya gönderildi" : "Gönderilemedi");
                    sub.setText(errF != null ? errF : "Bilinmeyen hata");
                }
            });
        }).start();
    }

    @Override
    public void onBackPressed() { stop = true; super.onBackPressed(); }
}
