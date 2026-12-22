package com.yemekgym.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Öğün hatırlatmasındaki "Yemedim": uygulamayı açmadan bildirimi kapatır ve günü saklar
 * (uygulama açılınca WidgetBridge.takeMealSkips ile alınır). Dışa kapalıdır; yalnızca kendi bildirimimiz çağırır.
 */
public class MealSkipReceiver extends BroadcastReceiver {
    private static final String ID = "id";
    private static final String DAY = "day";
    private static final String KEY = "mealSkips";

    static boolean isMeal(int id) { return id == 2101 || id == 2102; }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("reminder_guard", Context.MODE_PRIVATE);
    }

    static synchronized String take(Context c) {
        String s = prefs(c).getString(KEY, "");
        if (!s.isEmpty()) prefs(c).edit().remove(KEY).apply();
        return s;
    }

    private static synchronized void add(Context c, int id, String day) {
        String s = prefs(c).getString(KEY, "") + id + ":" + day + ",";
        prefs(c).edit().putString(KEY, s.length() > 600 ? s.substring(s.indexOf(',', s.length() - 600) + 1) : s).apply();
    }

    /** Eklentinin "uygulamayı aç" eylemini yerinde çalışan eylemle değiştirir; yazısı (seçili dil) aynı kalır. */
    static Notification attach(Context c, int id, Notification n) {
        if (!isMeal(id) || n.actions == null || n.actions.length != 1) return n;
        // Bildirimin geldiği gün: gece yarısından sonra basılırsa atlama ertesi güne yazılmaz
        String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        PendingIntent pi = PendingIntent.getBroadcast(c, id, new Intent(c, MealSkipReceiver.class).putExtra(ID, id).putExtra(DAY, day),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return Notification.Builder.recoverBuilder(c, n)
            .setActions(new Notification.Action.Builder(n.actions[0].getIcon(), n.actions[0].title, pi).build())
            .build();
    }

    @Override
    public void onReceive(Context c, Intent i) {
        int id = i.getIntExtra(ID, 0);
        String day = i.getStringExtra(DAY);
        if (!isMeal(id) || day == null || !day.matches("\\d{4}-\\d{2}-\\d{2}")) return;
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(id);
        add(c, id, day);
    }
}
