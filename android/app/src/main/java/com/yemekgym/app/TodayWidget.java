package com.yemekgym.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Ana ekran widget'ı: kalan kalori, su, adım ve protein; tek dokunuşla su ekleme. */
public class TodayWidget extends AppWidgetProvider {
    static final String PREFS = "yemekgym_widget";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    static void refreshAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, TodayWidget.class));
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    private static PendingIntent deepLink(Context ctx, String action, int req) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("yemekgym://action/" + action));
        i.setPackage(ctx.getPackageName());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static int pct(int v, int goal) {
        if (goal <= 0) return 0;
        return Math.max(0, Math.min(100, Math.round(v * 100f / goal)));
    }

    static RemoteViews build(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        boolean fresh = today.equals(p.getString("date", ""));
        // Gün değiştiyse dünkü değerleri gösterme: hedefler kalır, değerler sıfırlanır
        int eaten = fresh ? p.getInt("kcalEaten", 0) : 0;
        int goal = p.getInt("kcalGoal", 0);
        int water = fresh ? p.getInt("water", 0) : 0;
        int waterGoal = p.getInt("waterGoal", 0);
        int steps = fresh ? p.getInt("steps", 0) : 0;
        int stepsGoal = p.getInt("stepsGoal", 0);
        int protein = fresh ? p.getInt("protein", 0) : 0;
        int proteinGoal = p.getInt("proteinGoal", 0);

        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_today);
        if (goal > 0) {
            int left = goal - eaten;
            v.setTextViewText(R.id.w_kcal, String.format(Locale.forLanguageTag("tr"), "%,d", Math.abs(left)));
            v.setTextViewText(R.id.w_kcal_label, left >= 0 ? "kcal kaldı" : "kcal fazla");
        } else {
            v.setTextViewText(R.id.w_kcal, "—");
            v.setTextViewText(R.id.w_kcal_label, "Uygulamayı aç");
        }
        v.setProgressBar(R.id.w_kcal_bar, 100, pct(eaten, goal), false);
        v.setTextViewText(R.id.w_water, String.format(Locale.US, "%.1f / %.1f L", water / 1000f, waterGoal / 1000f));
        v.setProgressBar(R.id.w_water_bar, 100, pct(water, waterGoal), false);
        v.setTextViewText(R.id.w_steps, String.format(Locale.forLanguageTag("tr"), "%,d", steps));
        v.setProgressBar(R.id.w_steps_bar, 100, pct(steps, stepsGoal), false);
        v.setTextViewText(R.id.w_protein, protein + (proteinGoal > 0 ? " / " + proteinGoal + " g" : " g"));
        v.setProgressBar(R.id.w_protein_bar, 100, pct(protein, proteinGoal), false);

        v.setOnClickPendingIntent(R.id.w_root, deepLink(ctx, "dashboard", 1));
        v.setOnClickPendingIntent(R.id.w_add_water, deepLink(ctx, "water", 2));
        v.setOnClickPendingIntent(R.id.w_add_photo, deepLink(ctx, "photo", 3));
        return v;
    }
}
