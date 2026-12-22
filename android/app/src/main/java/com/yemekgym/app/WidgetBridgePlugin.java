package com.yemekgym.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Web tarafından gelen günlük özeti saklar ve widget'ı yeniler; üst/alt sistem çubuklarını temaya uydurur. */
@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridgePlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences.Editor e = ctx.getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE).edit();
        e.putString("date", call.getString("date", ""));
        e.putInt("kcalEaten", call.getInt("kcalEaten", 0));
        e.putInt("kcalGoal", call.getInt("kcalGoal", 0));
        e.putInt("water", call.getInt("water", 0));
        e.putInt("waterGoal", call.getInt("waterGoal", 0));
        e.putInt("steps", call.getInt("steps", 0));
        e.putInt("stepsGoal", call.getInt("stepsGoal", 0));
        e.putInt("protein", call.getInt("protein", 0));
        e.putInt("proteinGoal", call.getInt("proteinGoal", 0));
        e.putInt("streak", call.getInt("streak", 0));
        e.putInt("stage", call.getInt("stage", 1));
        e.putString("lang", call.getString("lang", "tr"));
        e.apply();
        TodayWidget.refreshAll(ctx);
        call.resolve(new JSObject());
    }

    /** Widget'tan uygulama kapalıyken eklenen suyu verir ve sıfırlar: { ml, date, oldMl, oldDate } */
    @PluginMethod
    public void takePendingWater(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(TodayWidget.PREFS, Context.MODE_PRIVATE);
        JSObject r = new JSObject();
        r.put("ml", p.getInt("pendingWater", 0));
        r.put("date", p.getString("pendingDate", ""));
        r.put("oldMl", p.getInt("pendingWaterOld", 0));
        r.put("oldDate", p.getString("pendingDateOld", ""));
        p.edit().putInt("pendingWater", 0).putInt("pendingWaterOld", 0).apply();
        call.resolve(r);
    }

    /** Sessiz saatler (0–23): geç kalan hatırlatma bu aralığa denk gelirse gösterilmez */
    @PluginMethod
    public void setQuietHours(PluginCall call) {
        ReminderGuard.setQuiet(getContext(), call.getInt("from", 0), call.getInt("to", 0));
        call.resolve();
    }

    /** Bildirimdeki "Yemedim" düğmesine uygulama kapalıyken basılanlar: "2102:2026-12-23,..." (alınca silinir) */
    @PluginMethod
    public void takeMealSkips(PluginCall call) {
        JSObject r = new JSObject();
        r.put("skips", MealSkipReceiver.take(getContext()));
        call.resolve(r);
    }

    /** Canlı antrenmanda ekran açık kalsın (yalnızca uygulama öndeyken etkili; izin gerektirmez). */
    @PluginMethod
    public void setKeepAwake(PluginCall call) {
        final boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            if (on) window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else window.clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            call.resolve(new JSObject());
        });
    }

    /** Tema değişince sistem çubuklarının arka planı ve simge rengi (Android 15+ dahil). */
    @PluginMethod
    public void setSystemBars(PluginCall call) {
        final String hex = call.getString("color", "#FFFFFF");
        final boolean lightBars = Boolean.TRUE.equals(call.getBoolean("light", true));
        getActivity().runOnUiThread(() -> {
            try {
                int color = Color.parseColor(hex);
                Window window = getActivity().getWindow();
                View decor = window.getDecorView();
                decor.setBackgroundColor(color);
                if (Build.VERSION.SDK_INT < 35) {
                    window.setStatusBarColor(color);
                    window.setNavigationBarColor(color);
                }
                WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(window, decor);
                ctrl.setAppearanceLightStatusBars(lightBars);
                ctrl.setAppearanceLightNavigationBars(lightBars);
                call.resolve(new JSObject());
            } catch (Exception ex) {
                call.reject(ex.getMessage());
            }
        });
    }
}
