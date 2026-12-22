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
import android.widget.Toast;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** Ana ekran widget'ı: kalan kalori, su, adım ve protein; tek dokunuşla su ekleme. */
public class TodayWidget extends AppWidgetProvider {
    static final String PREFS = "yemekgym_widget";
    static final String ACTION_ADD_WATER = "com.yemekgym.app.ADD_WATER";
    static final int WATER_STEP = 250;

    /**
     * Widget'taki "+su" düğmesi: uygulamayı açmadan 250 ml ekler. Miktar "pendingWater"da birikir,
     * uygulama açılınca WidgetBridge.takePendingWater ile günlüğe aktarılır.
     */
    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        if (!ACTION_ADD_WATER.equals(intent.getAction())) return;
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        SharedPreferences.Editor e = p.edit();
        if (!today.equals(p.getString("date", ""))) {
            // Yeni gün: widget'taki günlük değerleri sıfırla
            e.putString("date", today).putInt("kcalEaten", 0).putInt("water", 0).putInt("steps", 0).putInt("protein", 0);
        }
        // Bekleyen miktar başka bir güne aitse önce o gün kalır; yeni gün için ayrı sayaç tutulmaz,
        // bu yüzden tarih değiştiyse uygulama bekleyeni o günün kaydına yazar (bkz. JS tarafı).
        String pendingDate = p.getString("pendingDate", "");
        int pending = p.getInt("pendingWater", 0);
        if (pending > 0 && !today.equals(pendingDate)) {
            e.putInt("pendingWaterOld", p.getInt("pendingWaterOld", 0) + pending).putString("pendingDateOld", pendingDate);
            pending = 0;
        }
        int water = (today.equals(p.getString("date", "")) ? p.getInt("water", 0) : 0) + WATER_STEP;
        e.putInt("water", water).putInt("pendingWater", pending + WATER_STEP).putString("pendingDate", today).apply();
        refreshAll(ctx);
        Toast.makeText(ctx, "💧 +" + WATER_STEP + (english(p) ? " ml water added" : " ml su eklendi"), Toast.LENGTH_SHORT).show();
    }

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

    /** Uygulamada seçilen dil (WidgetBridge yazar); yoksa Türkçe */
    private static boolean english(SharedPreferences p) {
        return "en".equals(p.getString("lang", "tr"));
    }

    private static int pct(int v, int goal) {
        if (goal <= 0) return 0;
        return Math.max(0, Math.min(100, Math.round(v * 100f / goal)));
    }

    private static final int[][] FILIZ = {
        { R.drawable.w_selam_1, R.drawable.w_selam_2, R.drawable.w_selam_3, R.drawable.w_selam_4, R.drawable.w_selam_5 },
        { R.drawable.w_susuz_1, R.drawable.w_susuz_2, R.drawable.w_susuz_3, R.drawable.w_susuz_4, R.drawable.w_susuz_5 },
        { R.drawable.w_ac_1, R.drawable.w_ac_2, R.drawable.w_ac_3, R.drawable.w_ac_4, R.drawable.w_ac_5 },
        { R.drawable.w_telas_1, R.drawable.w_telas_2, R.drawable.w_telas_3, R.drawable.w_telas_4, R.drawable.w_telas_5 },
        { R.drawable.w_mutlu_1, R.drawable.w_mutlu_2, R.drawable.w_mutlu_3, R.drawable.w_mutlu_4, R.drawable.w_mutlu_5 },
    };

    /** Filiz'in hâli: 0 normal, 1 susuz, 2 aç, 3 seri tehlikede, 4 su hedefi tamam. Resim durağandır (pil). */
    static int mood(int hour, int eaten, int water, int waterGoal, int streak) {
        if (streak >= 2 && eaten <= 0 && hour >= 20) return 3;
        // 08–22 arasına eşit yayılan su hedefinin yarısından azı içildiyse
        if (waterGoal > 0 && hour >= 11 && water < waterGoal * Math.min(1f, (hour - 8) / 14f) * 0.5f) return 1;
        if (eaten <= 0 && hour >= 13) return 2;
        if (waterGoal > 0 && water >= waterGoal) return 4;
        return 0;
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
        // Seri dünden taşınabilir; gün değişse de gösterilir (bugün kayıt yoksa "koru" uyarısı)
        int streak = p.getInt("streak", 0);

        boolean en = english(p);
        Locale num = en ? Locale.UK : Locale.forLanguageTag("tr");
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_today);
        if (goal > 0) {
            int left = goal - eaten;
            v.setTextViewText(R.id.w_kcal, String.format(num, "%,d", Math.abs(left)));
            v.setTextViewText(R.id.w_kcal_label, left >= 0 ? (en ? "kcal left" : "kcal kaldı") : (en ? "kcal over" : "kcal fazla"));
        } else {
            v.setTextViewText(R.id.w_kcal, "—");
            v.setTextViewText(R.id.w_kcal_label, en ? "Open the app" : "Uygulamayı aç");
        }
        v.setProgressBar(R.id.w_kcal_bar, 100, pct(eaten, goal), false);
        v.setTextViewText(R.id.w_water, String.format(num, "%.1f / %.1f L", water / 1000f, waterGoal / 1000f));
        v.setProgressBar(R.id.w_water_bar, 100, pct(water, waterGoal), false);
        v.setTextViewText(R.id.w_steps, String.format(num, "%,d", steps));
        v.setProgressBar(R.id.w_steps_bar, 100, pct(steps, stepsGoal), false);
        v.setTextViewText(R.id.w_protein, protein + (proteinGoal > 0 ? " / " + proteinGoal + " g" : " g"));
        v.setProgressBar(R.id.w_protein_bar, 100, pct(protein, proteinGoal), false);

        int m = goal > 0 ? mood(Calendar.getInstance().get(Calendar.HOUR_OF_DAY), eaten, water, waterGoal, streak) : 0;
        v.setImageViewResource(R.id.w_filiz, FILIZ[m][Math.max(1, Math.min(5, p.getInt("stage", 1))) - 1]);
        String[] say = en
            ? new String[] { "Filiz", "Filiz is thirsty", "Filiz is waiting for a meal", "Filiz is worried about your streak", "Filiz is happy, water goal met" }
            : new String[] { "Filiz", "Filiz susadı", "Filiz öğün bekliyor", "Filiz serin için telaşlı", "Filiz mutlu, su hedefi tamam" };
        v.setContentDescription(R.id.w_filiz, say[m]);
        v.setTextViewText(R.id.w_title, streak >= 2
            ? (fresh && eaten > 0 ? "YemekGym · 🔥 " + streak + (en ? "-day streak" : " gün seri") : "🔥 " + (en ? "Keep your " + streak + "-day streak" : streak + " günlük seriyi koru"))
            : (en ? "YemekGym · Today" : "YemekGym · Bugün"));
        v.setTextViewText(R.id.w_add_water, en ? "+ Water" : "+ Su");
        v.setTextViewText(R.id.w_add_photo, en ? "Meal" : "Öğün");
        v.setTextViewText(R.id.w_water_label, en ? "Water" : "Su");
        v.setTextViewText(R.id.w_steps_label, en ? "Steps" : "Adım");
        v.setOnClickPendingIntent(R.id.w_root, deepLink(ctx, "dashboard", 1));
        Intent add = new Intent(ctx, TodayWidget.class).setAction(ACTION_ADD_WATER);
        v.setOnClickPendingIntent(R.id.w_add_water,
            PendingIntent.getBroadcast(ctx, 2, add, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        v.setOnClickPendingIntent(R.id.w_add_photo, deepLink(ctx, "photo", 3));
        return v;
    }
}
