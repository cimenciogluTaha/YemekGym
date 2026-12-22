package com.yemekgym.app;

import android.animation.ValueAnimator;
import android.app.Notification;
import android.content.Context;
import android.graphics.drawable.Icon;
import android.widget.RemoteViews;

/** Hatırlatmayı, içinde Filiz'in oynadığı görünümle yeniden kurar. Kareler: tools/filiz-kareleri.py */
final class FilizNote {
    private FilizNote() {}

    /** {küçük, büyük} görünüm; sahne hatırlatmanın konusuna göre seçilir */
    private static int[] scene(int id) {
        if ((id >= 1000 && id <= 1005) || (id >= 2500 && id <= 2599)) return new int[] { R.layout.note_su, R.layout.note_su_big };
        if (id == 2101 || id == 2102 || id == 2402) return new int[] { R.layout.note_ogun, R.layout.note_ogun_big };
        if (id == 2001 || id == 2301) return new int[] { R.layout.note_kaldir, R.layout.note_kaldir_big };
        if (id == 2002) return new int[] { R.layout.note_kos, R.layout.note_kos_big };
        if (id == 2201) return new int[] { R.layout.note_seri, R.layout.note_seri_big };
        return new int[] { R.layout.note_selam, R.layout.note_selam_big };
    }

    /** Animasyonlar telefonda kapalıysa ya da bir sorun çıkarsa bildirim olduğu gibi kalır. */
    static Notification animate(Context c, int id, Notification n) {
        if (!ValueAnimator.areAnimatorsEnabled()) return n;
        try {
            CharSequence title = n.extras.getCharSequence(Notification.EXTRA_TITLE);
            CharSequence text = n.extras.getCharSequence(Notification.EXTRA_TEXT);
            int[] s = scene(id);
            RemoteViews small = views(c, s[0], title, text);
            return Notification.Builder.recoverBuilder(c, n)
                .setStyle(new Notification.DecoratedCustomViewStyle())
                .setLargeIcon((Icon) null)
                .setCustomContentView(small)
                .setCustomHeadsUpContentView(small)
                .setCustomBigContentView(views(c, s[1], title, text))
                .build();
        } catch (RuntimeException e) {
            return n;
        }
    }

    private static RemoteViews views(Context c, int layout, CharSequence title, CharSequence text) {
        RemoteViews v = new RemoteViews(c.getPackageName(), layout);
        v.setTextViewText(R.id.note_title, title);
        v.setTextViewText(R.id.note_text, text);
        return v;
    }
}
