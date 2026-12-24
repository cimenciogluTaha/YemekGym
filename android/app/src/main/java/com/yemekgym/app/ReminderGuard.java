package com.yemekgym.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.content.SharedPreferences;
import android.os.UserManager;
import com.capacitorjs.plugins.localnotifications.DateMatch;
import com.capacitorjs.plugins.localnotifications.LocalNotification;
import com.capacitorjs.plugins.localnotifications.LocalNotificationManager;
import com.capacitorjs.plugins.localnotifications.LocalNotificationSchedule;
import com.capacitorjs.plugins.localnotifications.NotificationStorage;
import com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * Hatırlatmalar üst üste gelmesin. Telefon kapalıyken/uykudayken saati geçen alarmlar açılışta toplu çalar;
 * burada geç kalanlar gösterilmez, kısa aralıkla gelenlerden yalnızca biri gösterilir.
 * Eklentinin alıcılarını sarar (bkz. GuardComponentFactory). Kimlikler src/utils/reminders.ts ile aynıdır.
 */
final class ReminderGuard {
    private static final long MIN = 60_000L;
    private static final long GAP = 45 * MIN;
    private static final String LAST = "lastReminderAt";
    /** Su dışındaki son hatırlatma: su saatini kişi seçer, öğün/protein/seri hatırlatmasını susturamaz */
    private static final String LAST_MAIN = "lastMainReminderAt";

    private ReminderGuard() {}

    private static boolean isWater(int id) { return (id >= 1000 && id <= 1005) || (id >= 2500 && id <= 2599); } // ikinci aralık: Ramazan planı

    /** Bu kadar gecikince artık anlamı kalmaz; -1: karışılmaz. */
    private static long maxLate(int id) {
        if (isWater(id) || (id >= 2001 && id <= 2299) || id == 2402 || (id >= 2600 && id <= 2699)) return 75 * MIN; // Android kendisi 60 dk geciktirebilir; son aralık: sahur/iftar
        if (id == 2301) return 5 * MIN; // set arası dinlenme
        if (id == 2401 || id == 3001) return 12 * 60 * MIN; // kiler, haftalık rapor: gün içinde hâlâ işe yarar
        return -1;
    }

    /** Aralık kuralına giren günlük hatırlatmalar */
    private static boolean spaced(int id) { return isWater(id) || (id >= 2001 && id <= 2299) || id == 2402; }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("reminder_guard", Context.MODE_PRIVATE);
    }

    /** Set arası dinlenme ve sahur/iftar sessiz saatte de gelir */
    private static boolean respectsQuiet(int id) { return id != 2301 && !(id >= 2600 && id <= 2699); }

    static void setQuiet(Context c, int from, int to) {
        if (from < 0 || from > 23 || to < 0 || to > 23) return;
        prefs(c).edit().putInt("quietFrom", from).putInt("quietTo", to).apply();
    }

    private static boolean quietNow(Context c) {
        int from = prefs(c).getInt("quietFrom", 0), to = prefs(c).getInt("quietTo", 0);
        int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        if (from == to) return false;
        return from < to ? h >= from && h < to : h >= from || h < to;
    }

    private static boolean waterGoalMet(Context c) {
        SharedPreferences p = c.getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE);
        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        int goal = p.getInt("waterGoal", 0);
        int ml = today.equals(p.getString("date", "")) ? p.getInt("water", 0) : 0;
        if (today.equals(p.getString("pendingDate", ""))) ml += p.getInt("pendingWater", 0);
        return goal > 0 && ml >= goal;
    }

    private static long dueAt(Context c, Intent i, int id, long now) {
        String cron = i.getStringExtra(TimedNotificationPublisher.CRON_KEY);
        if (cron != null) {
            DateMatch m = DateMatch.Companion.fromMatchString(cron);
            if (m.getHour() == null) return now;
            Calendar d = Calendar.getInstance();
            d.set(Calendar.HOUR_OF_DAY, m.getHour());
            d.set(Calendar.MINUTE, m.getMinute() == null ? 0 : m.getMinute());
            d.set(Calendar.SECOND, 0);
            d.set(Calendar.MILLISECOND, 0);
            if (d.getTimeInMillis() > now) d.add(Calendar.DAY_OF_MONTH, -1);
            return d.getTimeInMillis();
        }
        LocalNotification n = new NotificationStorage(c).getSavedNotification(String.valueOf(id));
        LocalNotificationSchedule s = n == null ? null : n.getSchedule();
        return s == null || s.getAt() == null ? now : s.getAt().getTime();
    }

    /** Gösterilmeyecekse tekrarlı olanın sonraki günü kurulur, tek seferlik olanın kaydı silinir. */
    private static void skip(Context c, Intent i, int id) {
        String cron = i.getStringExtra(TimedNotificationPublisher.CRON_KEY);
        if (cron == null) {
            new NotificationStorage(c).deleteNotification(String.valueOf(id));
            return;
        }
        // Hedef açıkça bizim alıcımız: başka uygulama bu bildirimi ele geçiremesin.
        // MUTABLE eklentiyle aynı kalmalı: farklı olursa eklentinin iptali bu alarmı bulamaz, kapatılan hatırlatma gelmeye devam eder.
        int flags = PendingIntent.FLAG_CANCEL_CURRENT;
        if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
        PendingIntent pi = PendingIntent.getBroadcast(c, id, new Intent(i).setClass(c, TimedNotificationPublisher.class), flags);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        am.set(AlarmManager.RTC, DateMatch.Companion.fromMatchString(cron).nextTrigger(new Date()), pi);
    }

    static final class Publisher extends BroadcastReceiver {
        private final BroadcastReceiver inner;
        Publisher(BroadcastReceiver inner) { this.inner = inner; }

        @Override
        public void onReceive(Context c, Intent i) {
            int id = i.getIntExtra(LocalNotificationManager.NOTIFICATION_INTENT_KEY, Integer.MIN_VALUE);
            long limit = maxLate(id);
            if (limit < 0) { inner.onReceive(c, i); return; }
            long now = System.currentTimeMillis();
            boolean drop = now - dueAt(c, i, id, now) > limit || (isWater(id) && waterGoalMet(c)) || (respectsQuiet(id) && quietNow(c));
            if (!drop && spaced(id)) {
                long since = now - prefs(c).getLong(isWater(id) ? LAST : LAST_MAIN, 0);
                drop = since >= 0 && since < GAP;
            }
            if (drop) { skip(c, i, id); return; }
            if (spaced(id)) {
                // Ekranda tek hatırlatma kalsın: bakılmamış eski su bildirimleri kalkar
                NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
                for (int w = 1000; w <= 1005; w++) if (w != id) nm.cancel(w);
                SharedPreferences.Editor e = prefs(c).edit().putLong(LAST, now);
                if (!isWater(id)) e.putLong(LAST_MAIN, now);
                e.apply();
            }
            Notification n = i.getParcelableExtra(TimedNotificationPublisher.NOTIFICATION_KEY);
            if (n != null) i.putExtra(TimedNotificationPublisher.NOTIFICATION_KEY, FilizNote.animate(c, id, MealSkipReceiver.attach(c, id, n)));
            inner.onReceive(c, i);
        }
    }

    /** Eklenti açılışta kaçırılan bütün bildirimleri 15 sn sonra gösterir; geç kalanlar önce silinir. */
    static final class Restore extends BroadcastReceiver {
        private final BroadcastReceiver inner;
        Restore(BroadcastReceiver inner) { this.inner = inner; }

        @Override
        public void onReceive(Context c, Intent i) {
            UserManager um = c.getSystemService(UserManager.class);
            if (um != null && um.isUserUnlocked()) {
                NotificationStorage st = new NotificationStorage(c);
                long now = System.currentTimeMillis();
                for (String key : st.getSavedNotificationIds()) {
                    long limit;
                    try { limit = maxLate(Integer.parseInt(key)); } catch (NumberFormatException e) { continue; }
                    LocalNotification n = limit < 0 ? null : st.getSavedNotification(key);
                    LocalNotificationSchedule s = n == null ? null : n.getSchedule();
                    if (s != null && s.getAt() != null && now - s.getAt().getTime() > limit) st.deleteNotification(key);
                }
            }
            inner.onReceive(c, i);
        }
    }
}
