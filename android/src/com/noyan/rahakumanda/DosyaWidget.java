package com.noyan.rahakumanda;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.widget.RemoteViews;

/** 1x1 widget: dokununca dosya seçici açılır, seçilenler PC'ye gider. */
public class DosyaWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.dosya_widget);
        Intent i = new Intent(ctx, GonderActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_MULTIPLE_TASK);
        v.setOnClickPendingIntent(R.id.d_btn, PendingIntent.getActivity(ctx, 11, i, PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0)));
        m.updateAppWidget(ids, v);
    }
}
