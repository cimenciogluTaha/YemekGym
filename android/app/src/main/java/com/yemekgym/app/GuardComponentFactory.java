package com.yemekgym.app;

import android.app.AppComponentFactory;
import android.content.BroadcastReceiver;
import android.content.Intent;
import androidx.annotation.RequiresApi;
import com.capacitorjs.plugins.localnotifications.LocalNotificationRestoreReceiver;
import com.capacitorjs.plugins.localnotifications.TimedNotificationPublisher;

/** Bildirim eklentisinin alıcılarını ReminderGuard ile sarar (Android 9+; daha eskide eklenti olduğu gibi çalışır). */
@RequiresApi(28)
public class GuardComponentFactory extends AppComponentFactory {
    @Override
    public BroadcastReceiver instantiateReceiver(ClassLoader cl, String name, Intent intent)
        throws InstantiationException, IllegalAccessException, ClassNotFoundException {
        BroadcastReceiver r = super.instantiateReceiver(cl, name, intent);
        if (r instanceof TimedNotificationPublisher) return new ReminderGuard.Publisher(r);
        if (r instanceof LocalNotificationRestoreReceiver) return new ReminderGuard.Restore(r);
        return r;
    }
}
